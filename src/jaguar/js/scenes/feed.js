// STAGE 2 — FEEDTIME. Drums are in. Eat. Every bite makes you a little bigger.
// Troughs appear wherever they like. The narrator explains caloric efficiency.
import { trs, translation, chain, rotY, rotX, rotZ, scaling, clamp, sat, lerp } from "../gfx/math3d.js";
import { drawHog } from "../gfx/models.js";
import { drawFarm, setFarmLighting, MORNING } from "./farm.js";
import { newHog, driveHog, hogParams, chaseCam, drawText, W, H, rgb } from "./common.js";

const BOUNDS = [-12.2, -9.2, 12.2, 9.2];
const LOW_QUALITY_MASS = 150;
let hog, cam, troughs, pellets, sparks, piglets, truck, dropped, nextTrough, nextPellet, verdictDone, cutCam, lastCut, stuttered;

function spawnTrough(game, i) {
  const r = game.rng;
  troughs[i] = { x: r.range(-9, 9), z: r.range(-6, 6), yaw: r() * Math.PI, feed: 1, drop: 1 };
}

function spawnPellet(game) {
  const r = game.rng;
  pellets.push({ x: r.range(-11, 11), z: r.range(-8, 8), y: 6, vy: 0, big: r() < 0.25 });
  if (pellets.length > 28) pellets.shift();
}

function eat(game, amount, x, z, big) {
  game.addMass(amount);
  game.G.eaten += 1;
  game.addCompliance(0.25);
  if (big) game.sfx.grunt({ gain: 0.25, pitch: 1.1 });
  game.sfx.crunch({ gain: 0.3 });
  for (let k = 0; k < (big ? 10 : 5); k += 1) {
    sparks.push({ x, y: 0.6, z, vx: game.rng.range(-2, 2), vy: game.rng.range(2, 5), vz: game.rng.range(-2, 2), life: 0.6 });
  }
}

export default {
  hud: true,
  enter(game, t) {
    hog = newHog(0, -3, 0);
    cam = {};
    troughs = [];
    for (let i = 0; i < 3; i += 1) spawnTrough(game, i);
    for (const tr of troughs) tr.drop = 0;
    pellets = [];
    for (let i = 0; i < 10; i += 1) spawnPellet(game);
    for (const p of pellets) p.y = 0;
    sparks = [];
    piglets = [];
    for (let i = 0; i < 9; i += 1) piglets.push({ a: (i / 9) * Math.PI * 2 });
    truck = { horned: false, sounded: false };
    dropped = [];
    nextTrough = t + 10;
    nextPellet = t + 1;
    verdictDone = false;
    cutCam = 0;
    lastCut = -1;
    stuttered = t > 60.2; // cold starts (?t=) skip the one-shot
    verdictDone = t > 109.2;
    // cold start (debug ?t=) gets a plausible body
    if (t > 60 && game.G.mass < 60) game.G.mass = 41 + (t - 45) * 1.6;
  },
  update(game, dt, t) {
    const { G, rng, sfx } = game;
    driveHog(hog, game.input, dt, { speed: 3.6 / Math.sqrt(game.fat()), bounds: BOUNDS });

    // troughs relocate
    if (t > nextTrough) {
      nextTrough = t + rng.range(8, 13);
      const i = Math.floor(rng() * troughs.length);
      spawnTrough(game, i);
      sfx.whoosh({ gain: 0.2, len: 0.5 });
    }
    for (const tr of troughs) {
      if (tr.drop > 0) {
        tr.drop = Math.max(0, tr.drop - dt * 2.2);
        if (tr.drop === 0) { sfx.clank({ gain: 0.3, pitch: 0.8 }); game.shakeIt(0.5); }
      }
      // eat at trough: stand beside, any time (A eats faster)
      const dx = hog.x - tr.x, dz = hog.z - tr.z;
      const c = Math.cos(tr.yaw), s = Math.sin(tr.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (tr.drop === 0 && tr.feed > 0 && Math.abs(lx) < 1.6 && Math.abs(lz) < 1.3) {
        tr.eatT = (tr.eatT || 0) + dt * (game.input.held.a ? 3 : 1.4);
        if (tr.eatT > 0.35) {
          tr.eatT = 0;
          tr.feed = Math.max(0, tr.feed - 0.08);
          eat(game, 2.2, tr.x, tr.z, false);
          hog.headDip = 0.4;
        }
      }
    }
    // pellets rain in
    if (t > nextPellet) {
      nextPellet = t + rng.range(0.4, 1.1);
      spawnPellet(game);
    }
    for (let i = pellets.length - 1; i >= 0; i -= 1) {
      const p = pellets[i];
      if (p.y > 0) {
        p.vy -= 18 * dt;
        p.y = Math.max(0, p.y + p.vy * dt);
      }
      if (p.y < 0.6 && Math.hypot(hog.x - p.x, hog.z - p.z) < 0.9 * game.fat()) {
        eat(game, p.big ? 4 : 1.8, p.x, p.z, p.big);
        pellets.splice(i, 1);
      }
    }
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.vy -= 9 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    // root (keypad 3) finds hidden feed
    if (game.takeEvent("comply")) hog.headDip = 0.8;
    if (game.takeEvent("root")) {
      hog.headDip = 1;
      if (rng() < 0.5) eat(game, 3, hog.x, hog.z, true);
    }

    // the truck: 90-94.5
    if (t > 90 && t < 94.6) {
      if (!truck.sounded) { truck.sounded = true; sfx.truck({ len: 4.8 }); }
      if (game.input.pressed.b && !truck.horned) { truck.horned = true; sfx.horn(); }
      if (rng() < dt * 5) {
        const tx = 40 - ((t - 90) / 4.6) * 80;
        dropped.push({ x: tx + 3, z: 12.3 + rng.range(-0.4, 0.6), yaw: rng() * 6, y: 1.4, vy: 0, seed: rng() * 10 });
        if (rng() < 0.3) sfx.squeal({ gain: 0.12, len: 0.3, pan: clamp(tx / 30, -1, 1), pitch: 1.5 });
      }
    }
    for (const d of dropped) {
      if (d.y > 0) { d.vy -= 14 * dt; d.y = Math.max(0, d.y + d.vy * dt); }
      else d.x += Math.sin(game.wall * 0.7 + d.seed) * dt * 0.6;
    }
    // "M-M-M-MORE MONEY": the picture stutters with the DSP
    if (!stuttered && t > 60.3) {
      stuttered = true;
      game.fx.hold = 5;
      game.audio.stutter(0.11, 3);
    }
    // 100-109: cuts. cut cut cuts.
    if (t > 100.2 && t < 109) {
      const b = game.beat(t);
      if (b.index !== lastCut) {
        lastCut = b.index;
        cutCam = (cutCam + 1 + Math.floor(rng() * 3)) % 4;
        game.fx.static = 0.08;
      }
    } else cutCam = 0;
    // verdict
    if (!verdictDone && t > 109.0) {
      verdictDone = true;
      if (G.mass < LOW_QUALITY_MASS) {
        G.lowQuality = true;
        sfx.buzzer();
        game.showStamp("LOW QUALITY", [230, 30, 30], 1.6);
        game.addCompliance(-6);
      } else {
        sfx.stamp();
        game.showStamp("ACCEPTABLE", [240, 200, 60], 1.6);
      }
    }
    if (t > 109.7) game.fx.noise = sat((t - 109.7) / 0.3) * 0.9;
    // keep the music bright, add ever more VLM as it goes
    game.audio.setPan(clamp(hog.x / 30, -0.3, 0.3));
    if (rng() < dt * 0.15) sfx.offscreenPig();
  },
  render(game, t) {
    const { R, M, S, T } = game;
    setFarmLighting(R);
    R.clear(rgb(0, 0, 0));
    if (cutCam === 0) {
      chaseCam(game, cam, hog, { dist: 6.8 + game.fat(), height: 2.7 + game.fat() * 0.5, look: 1.5, yaw: 0 });
    } else {
      const presets = [null, [hog.x + 3, 0.5, hog.z + 3], [hog.x, 9, hog.z - 0.1], [hog.x - 4, 1.2, hog.z - 1]];
      const e = presets[cutCam];
      R.lookAt(e[0], e[1], e[2], hog.x, 0.6, hog.z, cutCam === 3 ? 0.3 : 0);
    }
    const vlm = 0.25 + sat((t - 45) / 60) * 0.75;
    drawFarm(game, { pen: "big", skyStops: MORNING, sunY: 30, vlm });
    for (const tr of troughs) {
      const y = tr.drop * tr.drop * 12;
      const m = chain(translation(tr.x, y, tr.z), rotY(tr.yaw));
      R.drawMesh(M.trough, m);
      if (tr.feed > 0) R.drawMesh(M.feedHeap, chain(m, translation(0, 0.12 + tr.feed * 0.25, 0), scaling(1, 1, 1)));
    }
    for (const p of pellets) R.sprite(S.pellet, p.x, p.y, p.z, p.big ? 0.55 : 0.32);
    // baby pigs, fed and cared for: 72.6-80
    if (t > 72.2 && t < 80.5) {
      piglets.forEach((pg, i) => {
        const a = pg.a + game.wall * 0.9;
        const rr = 8.5;
        drawHog(R, M, { x: Math.cos(a) * rr, y: 0, z: Math.sin(a) * rr * 0.7, yaw: Math.atan2(-Math.sin(a), Math.cos(a) * 0.7) + Math.PI, scale: 0.45, moving: 1, walk: game.wall * 14 + i, t: game.wall + i, fat: 1 });
      });
    }
    // truck
    if (t > 90 && t < 94.6) {
      const tx = 40 - ((t - 90) / 4.6) * 80;
      const m = chain(translation(tx, 0, 13.2), rotY(Math.PI));
      R.drawMesh(M.truck.truck, m);
      for (const wx of [-2.2, -1.2, 3.2]) for (const wz of [-1.15, 1.15]) {
        R.drawMesh(M.truck.wheel, chain(m, translation(wx, 0.45, wz), rotZ(game.wall * -8)));
      }
    }
    for (const d of dropped) {
      drawHog(R, M, { x: d.x, y: d.y, z: d.z, yaw: d.yaw, scale: 0.4, t: game.wall + d.seed, tremble: 1, fat: 1 });
    }
    drawHog(R, M, hogParams(game, hog));
    for (const s of sparks) R.sprite(S.spark, s.x, s.y, s.z, 0.35, { additive: true, fog: false });
    // trough markers (floating arrows, very 1995)
    for (const tr of troughs) {
      if (tr.feed <= 0) continue;
      const p = R.project(tr.x, 1.6 + Math.sin(game.wall * 5) * 0.15, tr.z);
      if (p) drawText(R, "▼", p[0], p[1], [255, 230, 90], { align: "center", outline: [90, 40, 0] });
    }
  },
};
