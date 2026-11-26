// HOGRAZOR (FATBACK) — Jaguar CD prototype 0.9.4
// Main loop: boot -> song-locked process -> whatever comes after.
import { Renderer, W, H, rgb } from "./gfx/renderer.js";
import { Presenter } from "./gfx/present.js";
import { buildTextures, buildSprites } from "./gfx/textures.js";
import { buildModels } from "./gfx/models.js";
import { makeRng, clamp, lerp, hash1 } from "./gfx/math3d.js";
import { drawText } from "./gfx/font.js";
import { AudioEngine } from "./audio/engine.js";
import { createSfx } from "./audio/sfx.js";
import { createVoice } from "./audio/voice.js";
import { createInput } from "./input.js";
import { loadEeprom, saveEeprom } from "./eeprom.js";
import { SCENES, sceneAt, captionAt, SONG_END, BEAT, BEAT_ZERO } from "./timeline.js";
import { drawHud, drawCaption, drawSubtitle, drawStageCard, drawStamp } from "./scenes/common.js";
import bootScene from "./scenes/boot.js";
import titleScene from "./scenes/title.js";
import penScene from "./scenes/pen.js";
import feedScene from "./scenes/feed.js";
import weighScene from "./scenes/weigh.js";
import classScene from "./scenes/classroom.js";
import chuteScene from "./scenes/chute.js";
import inspectScene from "./scenes/inspect.js";
import fatbackScene from "./scenes/fatback.js";
import whiteScene from "./scenes/white.js";
import { createTerminal } from "./scenes/terminal.js";

// ------------------------------------------------------------------ params
const qs = new URLSearchParams(location.search);
const P = {
  t: qs.has("t") ? parseFloat(qs.get("t")) || 0 : 0,
  seed: qs.has("seed") ? parseInt(qs.get("seed"), 10) : (Date.now() ^ (Math.random() * 1e9)) & 0x7fffffff,
  glitch: qs.get("glitch") !== "0",
  noaudio: qs.get("noaudio") === "1",
  speed: parseFloat(qs.get("speed")) || 1,
  autoplay: qs.get("autoplay") === "1",
  skipboot: qs.get("skipboot") === "1" || qs.has("t"),
  crt: qs.get("crt") !== "0",
  voice: qs.get("voice") !== "0",
  power: qs.get("power") === "1" || qs.has("again"),
  debug: qs.get("debug") === "1",
  nocard: qs.get("nocard") === "1",
};

const TRACK_URL = `${import.meta.env.BASE_URL}jaguar/hograzor_fatback-cd.mp3`;

// ------------------------------------------------------------------ setup
const screen = document.getElementById("screen");
const R = new Renderer();
const presenter = new Presenter(screen, { crt: P.crt });
const T = buildTextures();
const S = buildSprites();
const rng = makeRng(P.seed);
const M = buildModels(makeRng(77), T);
const audio = new AudioEngine({ manual: P.noaudio, speed: P.speed });
const sfx = createSfx(audio);
const voice = createVoice(audio, { enabled: P.voice });
const input = createInput();
const eeprom = loadEeprom();
if (qs.has("process")) eeprom.processes = Math.max(0, (parseInt(qs.get("process"), 10) || 1) - 1); // test hook

const HOOKS = (window.__HOG = {
  phase: "landing", t: 0, scene: null, errors: [], frames: 0, fps: 0, params: P, done: false, loaded: false,
  ms: { scene: 0, overlay: 0, present: 0, update: 0 },
});

const SCENE_IMPL = {
  TITLE: titleScene, PEN: penScene, FEED: feedScene, WEIGH: weighScene, CLASS: classScene,
  CHUTE: chuteScene, INSPECT: inspectScene, FATBACK: fatbackScene, WHITE: whiteScene,
};

// ------------------------------------------------------------------ game object
const G = {
  tag: 451 + eeprom.processes * 7,
  mass: 41,
  compliance: 50,
  eaten: 0,
  tagged: false,
  answers: {},
  prods: 0,
  resist: 0,
  squeals: 0,
  lookedAway: 0,
  lowQuality: false,
  weighVerdict: null,
  trembleBoost: 0,
  process: eeprom.processes + 1,
};

const fx = {
  flash: { r: 255, g: 255, b: 255, a: 0, decay: 4 },
  shake: 0,
  shakeDecay: 6,
  echo: 0,
  mirror: false,
  noise: 0,
  hold: 0,
  mouth: 0,
  glitch: { kind: null, frames: 0, seed: 0 },
  invert: 0,
  static: 0,
};

const game = {
  R, M, T, S, audio, sfx, voice, input, rng, P, G, eeprom, fx,
  t: 0, wall: 0, dt: 0, frame: 0,
  levels: { bass: 0, mid: 0, high: 0, all: 0 },
  sceneLabel: "",
  captionsOn: true,
  hudOn: true,
  showDebug: P.debug,
  lookAwayT: 0,
  lookAwayK: 0,
  stamp: null,
  card: null,
  fat() {
    return 1 + clamp((G.mass - 41) / 190, 0, 1.4);
  },
  beat(t = game.t) {
    const b = (t - BEAT_ZERO) / BEAT;
    return { index: Math.floor(b), phase: b - Math.floor(b) };
  },
  flash(r = 255, g = 255, b = 255, a = 1, decay = 4) {
    Object.assign(fx.flash, { r, g, b, a, decay });
  },
  shakeIt(a = 1) {
    fx.shake = Math.max(fx.shake, a);
  },
  shakeRoll() {
    return fx.shake ? Math.sin(game.wall * 80) * fx.shake * 0.02 : 0;
  },
  applyShake() {
    if (!fx.shake) return;
    const c = R.cam;
    R.setCamera({ x: c.x + Math.sin(game.wall * 91) * fx.shake * 0.06, y: c.y + Math.sin(game.wall * 77) * fx.shake * 0.05 });
  },
  lookAwayYaw() {
    return game.lookAwayK * Math.PI * 0.85;
  },
  mouth(frames = 1) {
    fx.mouth = Math.max(fx.mouth, frames);
  },
  glitch(kind, frames = 3) {
    if (!P.glitch && kind !== "forced") return;
    fx.glitch = { kind: kind === "forced" ? "tear" : kind, frames, seed: rng() * 1000 };
  },
  showStamp(text, color = [220, 30, 30], dur = 2.2) {
    game.stamp = { text, color, start: game.wall, dur };
  },
  say(text, opts = {}) {
    voice.say(text, { now: game.wall, speaker: opts.speaker ?? "", ...opts });
  },
  addCompliance(d) {
    G.compliance = clamp(G.compliance + d, 0, 100);
  },
  addMass(d) {
    G.mass = clamp(G.mass + d, 20, 320);
  },
  // keypad-driven hog actions are consumed once, and only while fresh
  takeEvent(kind) {
    const e = game.hogEvent;
    if (!e || e.used || e.kind !== kind || game.wall - e.at > 0.3) return false;
    e.used = true;
    return true;
  },
};

HOOKS.game = game;

// ------------------------------------------------------------------ phases
let phase = "landing"; // landing -> boot -> song -> after -> terminal
let current = null; // current scene descriptor
let curImpl = null;
let sceneEnterWall = 0;
let afterStart = 0;
let paused = false;
let errorOnce = new Set();
let terminal = null;
const prevFrame = new Uint32Array(W * H);
let mouthTransitions = new Set();
{
  // the mouth appears on two transitions, chosen per process
  const keys = SCENES.slice(1).map((s) => s.key);
  while (mouthTransitions.size < 2) mouthTransitions.add(keys[Math.floor(rng() * keys.length)]);
}

function safe(label, fn) {
  try {
    return fn();
  } catch (e) {
    HOOKS.errors.push(`${label}: ${e && e.message}`);
    if (!errorOnce.has(label)) {
      errorOnce.add(label);
      console.error(`[HOGRAZOR] ${label}`, e);
    }
    game.glitch("forced", 2);
    return undefined;
  }
}

function enterScene(desc) {
  if (curImpl && curImpl.exit) safe(`${current.key}.exit`, () => curImpl.exit(game));
  current = desc;
  curImpl = desc ? SCENE_IMPL[desc.key] : null;
  sceneEnterWall = game.wall;
  game.sceneLabel = desc && desc.label ? desc.label : "";
  game.hudOn = true;
  // reset per-scene audio state
  audio.setLowpass(20000, 0.7, 0.05);
  audio.setHighpass(10);
  audio.setDrive(0);
  audio.setPan(0);
  audio.setMusicReverb(0);
  fx.echo = 0;
  fx.mirror = false;
  fx.noise = 0;
  game.card = !P.nocard && desc && desc.label && desc.key !== "FATBACK" ? { label: desc.label, sub: desc.card, start: game.wall } : null;
  if (desc && desc.key !== "TITLE") {
    fx.static = 0.18;
    if (mouthTransitions.has(desc.key) && P.glitch) game.mouth(1);
  }
  if (curImpl && curImpl.enter) safe(`${desc.key}.enter`, () => curImpl.enter(game, game.t));
  HOOKS.scene = desc ? desc.key : null;
}

// ------------------------------------------------------------------ keypad overlay actions
const FRANK_IDLE = ["Not now.", "I'm right here.", "Go on.", "Easy.", "Nobody's coming."];
let starHeldAt = -9;
function keypadAction(k) {
  if (phase !== "song" || paused) return;
  if (curImpl && curImpl.onKeypad && safe("onKeypad", () => curImpl.onKeypad(game, k))) return;
  sfx.beep({ f: 900 + "1234567890*#".indexOf(k) * 70 });
  switch (k) {
    case "1":
      G.squeals += 1;
      game.addCompliance(-1);
      sfx.squeal({ gain: 0.3, pitch: 0.9 + rng() * 0.3 });
      game.hogEvent = { kind: "squeal", at: game.wall };
      break;
    case "2":
      game.addCompliance(0.6);
      sfx.grunt({ pitch: 1.2, gain: 0.25 });
      game.hogEvent = { kind: "comply", at: game.wall };
      break;
    case "3":
      sfx.snort({ gain: 0.4 });
      game.hogEvent = { kind: "root", at: game.wall };
      break;
    case "4":
      game.showDebug = !game.showDebug;
      break;
    case "5":
      G.trembleBoost = 2;
      break;
    case "6":
      game.glitch("cry", 4);
      break;
    case "7":
      game.lookAwayT = 2.2;
      G.lookedAway += 1;
      break;
    case "0":
      game.say(FRANK_IDLE[Math.floor(rng() * FRANK_IDLE.length)], { hold: 2 });
      if (rng() < 0.12) game.mouth(1);
      break;
    case "*":
      starHeldAt = game.wall;
      break;
    case "#":
      if (game.wall - starHeldAt < 0.8 || input.held["*"]) {
        game.showStamp("CANNOT RESET", [240, 240, 240], 2.2);
        game.say("No.", { hold: 1.2 });
      } else {
        game.regOverlay = game.wall;
      }
      break;
    default:
      break;
  }
}
input.onPress((b) => {
  if (phase === "landing" && loadDone && ["pause", "a", "b"].includes(b)) { powerOn(); return; }
  if ("0123456789*#".includes(b)) keypadAction(b);
});

// on-screen keypad (DOM)
for (const el of document.querySelectorAll("[data-key]")) {
  const k = el.dataset.key;
  const down = (e) => { e.preventDefault(); input.press(k); el.classList.add("down"); };
  const up = (e) => { e.preventDefault(); input.release(k); el.classList.remove("down"); };
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointerleave", up);
}

// volume keys
let masterVol = 0.9, muted = false;
window.addEventListener("keydown", (e) => {
  if (phase === "terminal") return;
  if (e.code === "KeyM") { muted = !muted; audio.setMasterVolume(muted ? 0 : masterVol); }
  if (e.code === "BracketLeft") { masterVol = clamp(masterVol - 0.1, 0, 1.2); audio.setMasterVolume(masterVol); }
  if (e.code === "BracketRight") { masterVol = clamp(masterVol + 0.1, 0, 1.2); audio.setMasterVolume(masterVol); }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && phase === "song" && !paused) setPaused(true);
});

function setPaused(v) {
  paused = v;
  if (v) { audio.pause(); voice.cancel(); }
  else audio.resume();
  sfx.beep({ f: v ? 500 : 800, len: 0.08 });
}

// ------------------------------------------------------------------ landing / power
const landing = document.getElementById("landing");
const powerBtn = document.getElementById("power");
const progress = document.getElementById("progress");
let loadDone = false, loadError = null;

audio
  .load(TRACK_URL, (p) => {
    if (progress) progress.textContent = `READING DISC... ${Math.round(p * 100)}%`;
  })
  .then(() => {
    loadDone = true;
    HOOKS.loaded = true;
    if (progress) progress.textContent = "DISC OK. TRACK 01  3:46";
    if (powerBtn) powerBtn.disabled = false;
  })
  .catch((e) => {
    loadError = e;
    console.error(e);
    if (progress) progress.textContent = "DISC READ ERROR. THE PROCESS WILL CONTINUE WITHOUT SOUND.";
    audio.manual = true;
    loadDone = true;
    HOOKS.loaded = true;
    if (powerBtn) powerBtn.disabled = false;
  });

async function powerOn() {
  if (phase !== "landing") return;
  await audio.unlock();
  if (audio.ctx && !audio.manual && audio.ctx.state !== "running") {
    // no user gesture yet (e.g. a reload from the prompt): wait for POWER
    if (powerBtn) powerBtn.disabled = false;
    return;
  }
  if (landing) landing.classList.add("off");
  document.body.classList.add("on");
  phase = P.skipboot ? "waitdisc" : "boot";
  HOOKS.phase = phase;
  bootScene.enter(game);
  game.bootStart = performance.now() / 1000;
}
if (powerBtn) powerBtn.addEventListener("click", powerOn);
if (P.power || P.autoplay) {
  const tryPower = () => (loadDone ? powerOn() : setTimeout(tryPower, 100));
  tryPower();
}

function startSong() {
  phase = "song";
  HOOKS.phase = phase;
  game.songWallStart = game.wall;
  audio.start(P.t);
  game.t = P.t;
  enterScene(sceneAt(P.t));
}

function endSong() {
  phase = "after";
  HOOKS.phase = phase;
  afterStart = game.wall;
  if (curImpl && curImpl.exit) safe("exit", () => curImpl.exit(game));
  curImpl = null;
  current = null;
  audio.stop();
  voice.cancel();
  sfx.impact();
  // EEPROM: one write per process
  const final = game.final || whiteScene.computeFinal(game);
  eeprom.processes += 1;
  eeprom.history.push({ tag: G.tag, weight: final.weight, yield: final.yieldPct, loss: final.loss, compliance: final.compliance, grade: final.grade });
  eeprom.history = eeprom.history.slice(-8);
  saveEeprom(eeprom);
}

// ------------------------------------------------------------------ autopilot (tests)
const auto = { next: 0, dir: null };
function autopilot() {
  if (!P.autoplay || phase !== "song") return;
  const v = input.virt;
  if (game.wall >= auto.next) {
    auto.next = game.wall + 0.4 + rng() * 1.1;
    for (const k of ["up", "down", "left", "right", "a"]) v[k] = false;
    const dirs = ["up", "down", "left", "right", null];
    const d = dirs[Math.floor(rng() * dirs.length)];
    if (d) v[d] = true;
    if (current && current.key === "FATBACK") { v.down = rng() < 0.3; v.up = !v.down; }
    if (rng() < 0.35) v.a = true;
    if (current && current.key === "CLASS" && rng() < 0.4) input.press(String(1 + Math.floor(rng() * 4)));
    if (rng() < 0.05) input.press(String(Math.floor(rng() * 10)));
  }
}

// ------------------------------------------------------------------ post FX
function postFx() {
  const c = R.color;
  // echo feedback
  if (fx.echo > 0) {
    const e = fx.echo, ie = 1 - e;
    for (let i = 0; i < c.length; i += 1) {
      const a = c[i], b = prevFrame[i];
      c[i] = (0xff000000 |
        ((((a >>> 16) & 255) * ie + ((b >>> 16) & 255) * e) << 16) |
        ((((a >>> 8) & 255) * ie + ((b >>> 8) & 255) * e) << 8) |
        ((a & 255) * ie + (b & 255) * e)) >>> 0;
    }
  }
  if (fx.mirror) {
    for (let y = 0; y < H; y += 1) {
      const row = c.subarray(y * W, y * W + W);
      row.reverse();
    }
  }
  prevFrame.set(c);
}

function applyGlitch() {
  const gch = fx.glitch;
  if (!gch.frames) return;
  gch.frames -= 1;
  const c = R.color;
  const s = gch.seed + game.frame;
  if (gch.kind === "tear" || gch.kind === "shift") {
    const y0 = Math.floor(hash1(s) * H), h = 6 + Math.floor(hash1(s + 1) * 40);
    const dx = Math.floor((hash1(s + 2) - 0.5) * 80);
    for (let y = y0; y < Math.min(H, y0 + h); y += 1) {
      const row = c.slice(y * W, y * W + W);
      for (let x = 0; x < W; x += 1) c[y * W + x] = row[(((x - dx) % W) + W) % W];
    }
  } else if (gch.kind === "cry") {
    for (let i = 0; i < c.length; i += 1) {
      const v = c[i];
      c[i] = (0xff000000 | ((v & 255) << 16) | (((v >>> 16) & 255) << 8) | ((v >>> 8) & 255)) >>> 0;
    }
  } else if (gch.kind === "repeat") {
    // object list corruption: one strip repeated down the screen
    const y0 = Math.floor(hash1(s) * (H - 16));
    const strip = c.slice(y0 * W, (y0 + 8) * W);
    for (let y = y0 + 8; y < H; y += 8) c.set(strip.subarray(0, Math.min(strip.length, (H - y) * W)), y * W);
  } else if (gch.kind === "blocks") {
    for (let k = 0; k < 14; k += 1) {
      const x = Math.floor(hash1(s + k) * W), y = Math.floor(hash1(s + k * 3.1) * H);
      R.fillRect(x, y, 8 + hash1(s + k * 7) * 40, 4 + hash1(s + k * 5) * 8, rgb(hash1(k) * 255, hash1(k + 9) * 255, hash1(k + 3) * 255));
    }
  }
}

function overlays() {
  const t = game.t;
  // captions
  if (game.captionsOn && phase === "song") {
    const cap = captionAt(t);
    if (cap && !(curImpl && curImpl.noCaptions && curImpl.noCaptions(game))) drawCaption(R, cap.text, cap.age);
  }
  const sub = voice.current(game.wall);
  if (sub) drawSubtitle(R, sub.line, sub.speaker);
  if (game.stamp) {
    const age = game.wall - game.stamp.start;
    if (age > game.stamp.dur) game.stamp = null;
    else drawStamp(R, game.stamp.text, game.stamp.color, age, rng);
  }
  if (game.card) {
    const age = game.wall - game.card.start - 0.2;
    if (age > 2.6) game.card = null;
    else drawStageCard(R, game.card.label, game.card.sub, age);
  }
  if (game.hudOn && phase === "song" && curImpl && curImpl.hud !== false) drawHud(game);
  if (game.regOverlay && game.wall - game.regOverlay < 3.5) {
    R.fillRect(30, 60, 260, 84, rgb(0, 0, 40), 0.9);
    R.fillRect(30, 60, 260, 2, rgb(255, 80, 160));
    const L = ["UNREGISTERED PROTOTYPE", "SEND $8.00 TO FARMWARE TOOLS", "P.O. BOX 1947  STOCKTON IA 52769", "REGISTRATION UNLOCKS THE", "FULL PROCESS."];
    L.forEach((l, i) => drawText(R, l, 160, 68 + i * 13, i ? [220, 220, 240] : [255, 200, 120], { align: "center" }));
  }
  // flash / static
  if (fx.flash.a > 0.01) R.fade(fx.flash.r, fx.flash.g, fx.flash.b, fx.flash.a);
  const st = Math.max(fx.static, fx.noise);
  if (st > 0.01) {
    const c = R.color;
    const n = Math.floor(c.length * Math.min(1, st));
    for (let k = 0; k < n; k += 1) {
      const i = (Math.random() * c.length) | 0;
      const v = (Math.random() * 255) | 0;
      c[i] = (0xff000000 | (v << 16) | (v << 8) | v) >>> 0;
    }
  }
  applyGlitch();
  if (fx.mouth > 0) {
    fx.mouth -= 1;
    R.blit(S.mouth, 0, 0, W, H);
  }
  if (game.showDebug) {
    R.fillRect(0, 200, 150, 40, rgb(0, 0, 0), 0.7);
    drawText(R, `T ${t.toFixed(2)} R ${audio.rate.toFixed(2)}`, 3, 203, [120, 255, 120]);
    drawText(R, `FPS ${HOOKS.fps} TRI ${R.stats.tris}`, 3, 212, [120, 255, 120]);
    drawText(R, `${current ? current.key : phase} SEED ${P.seed}`, 3, 221, [120, 255, 120]);
    drawText(R, `PROC ${G.process} ERR ${HOOKS.errors.length}`, 3, 230, [120, 255, 120]);
  }
  if (paused) {
    R.fillRect(0, 0, W, H, rgb(0, 0, 0), 0.55);
    drawText(R, "PAUSED", W / 2, 90, [255, 255, 255], { scale: 3, align: "center", shadow: [80, 0, 40] });
    drawText(R, "THE LINE IS HOLDING.", W / 2, 120, [200, 190, 200], { align: "center" });
    drawText(R, "PRESS PAUSE TO CONTINUE THE PROCESS", W / 2, 134, [150, 140, 150], { align: "center" });
  }
}

function decayFx(dt) {
  fx.flash.a = Math.max(0, fx.flash.a - fx.flash.decay * dt);
  fx.shake = Math.max(0, fx.shake - fx.shakeDecay * dt);
  fx.static = Math.max(0, fx.static - dt * 1.2);
  G.trembleBoost = Math.max(0, G.trembleBoost - dt);
  game.lookAwayT = Math.max(0, game.lookAwayT - dt);
  game.lookAwayK = lerp(game.lookAwayK, game.lookAwayT > 0 ? 1 : 0, Math.min(1, dt * 3));
}

// random hardware hiccups, more frequent as the process advances
function maybeGlitch(dt) {
  if (!P.glitch || phase !== "song" || paused) return;
  const p = (0.015 + 0.06 * (game.t / SONG_END)) * dt;
  if (rng() < p) {
    const kinds = ["tear", "tear", "shift", "repeat", "blocks", "cry"];
    game.glitch(kinds[Math.floor(rng() * kinds.length)], 2 + Math.floor(rng() * 4));
  }
}

// ------------------------------------------------------------------ main loop
let last = performance.now();
let renderAcc = 0;
let fpsCount = 0, fpsT = 0;
const FRAME = 1 / 30;

function frame(nowMs) {
  const now = nowMs / 1000;
  let dt = Math.min(0.1, (nowMs - last) / 1000);
  last = nowMs;
  input.poll();
  autopilot();

  if (input.pressed.pause && phase === "song") setPaused(!paused);
  if (input.pressed.option && phase === "song" && !paused) {
    game.captionsOn = !game.captionsOn;
    game.showStamp(game.captionsOn ? "CC ON" : "CC OFF", [255, 255, 255], 0.9);
  }

  if (!paused) {
    game.dt = dt;
    game.wall += dt;
    audio.tick(dt);
    decayFx(dt);
    maybeGlitch(dt);
  } else {
    game.dt = 0;
  }

  if (phase === "boot") {
    const done = safe("boot.update", () => bootScene.update(game, dt));
    if (done || (input.any() && bootScene.age(game) > 1.2)) {
      phase = "waitdisc";
      HOOKS.phase = phase;
    }
  }
  if (phase === "waitdisc" && loadDone) startSong();

  if (phase === "song" && !paused) {
    game.t = audio.position;
    HOOKS.t = game.t;
    game.levels = audio.levels(game.t);
    if (game.t >= SONG_END) endSong();
    else {
      const desc = sceneAt(game.t);
      if (desc !== current) enterScene(desc);
      const u0 = performance.now();
      if (curImpl) safe(`${current.key}.update`, () => curImpl.update(game, dt, game.t));
      HOOKS.ms.update = HOOKS.ms.update * 0.9 + (performance.now() - u0) * 0.1;
    }
  }

  if (phase === "after" && game.wall - afterStart > 2.4) {
    phase = "terminal";
    HOOKS.phase = phase;
    input.setEnabled(false);
    terminal = createTerminal(game, () => {
      const u = new URL(location.href);
      u.searchParams.delete("t");
      u.searchParams.set("again", String(eeprom.processes));
      location.href = u.toString();
    });
  }
  if (phase === "terminal" && terminal) terminal.update(dt);

  renderAcc += dt;
  if (renderAcc >= FRAME - 0.004 || paused) {
    renderAcc = Math.min(renderAcc - FRAME, FRAME);
    if (renderAcc < 0) renderAcc = 0;
    R.stats.tris = 0;
    R.stats.pixels = 0;
    if (phase === "landing" || phase === "waitdisc") {
      R.clear(rgb(0, 0, 0));
      if (phase === "waitdisc") {
        drawText(R, "READING DISC", W / 2, 110, [200, 200, 220], { align: "center" });
        drawText(R, "|/-\\"[Math.floor(now * 8) % 4], W / 2, 124, [255, 120, 180], { align: "center" });
      }
    } else if (phase === "boot") {
      safe("boot.render", () => bootScene.render(game));
    } else if (phase === "song") {
      if (fx.hold > 0 && game.frame > 2) {
        fx.hold -= 1;
        R.color.set(prevFrame);
      } else if (curImpl) {
        const r0 = performance.now();
        safe(`${current.key}.render`, () => curImpl.render(game, game.t));
        const r1 = performance.now();
        postFx();
        HOOKS.ms.scene = HOOKS.ms.scene * 0.9 + (r1 - r0) * 0.1;
      }
      const o0 = performance.now();
      overlays();
      HOOKS.ms.overlay = HOOKS.ms.overlay * 0.9 + (performance.now() - o0) * 0.1;
    } else if (phase === "after") {
      R.clear(rgb(0, 0, 0));
    } else if (phase === "terminal" && terminal) {
      terminal.render(R);
    }
    const p0 = performance.now();
    presenter.present(R, now);
    HOOKS.ms.present = HOOKS.ms.present * 0.9 + (performance.now() - p0) * 0.1;
    game.frame += 1;
    fpsCount += 1;
    HOOKS.frames += 1;
  }
  fpsT += dt;
  if (fpsT >= 1) {
    HOOKS.fps = fpsCount;
    fpsCount = 0;
    fpsT = 0;
  }
  input.endFrame();
  requestAnimationFrame(frame);
}

R.clear(rgb(0, 0, 0));
presenter.present(R, 0);
requestAnimationFrame(frame);
