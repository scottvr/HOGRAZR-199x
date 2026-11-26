// STAGE 3 — WEIGH LINE. A scale in the dark. Hooks move overhead. Frank's boots
// pace the top edge of the screen. The objective is unclear. Nothing helps.
import { translation, chain, rotY, rotZ, scaling, clamp, sat, ramp, smooth } from "../gfx/math3d.js";
import { drawHog } from "../gfx/models.js";
import { newHog, driveHog, hogParams, drawText, W, H, rgb } from "./common.js";

let hog, hooks, boots, locked, lastHookClank, readout, lastGateHit, lamp, verdictSaid, paradeX;

function sevenSeg(R, str, x, y, s, on) {
  // chunky segment digits
  const segs = {
    0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcfgd", "-": "g", " ": "",
  };
  for (let i = 0; i < str.length; i += 1) {
    const d = segs[str[i]] ?? "";
    const ox = x + i * (s * 6 + 3);
    const seg = (k, sx, sy, w, h) => R.fillRect(ox + sx, y + sy, w, h, d.includes(k) ? on : rgb(40, 8, 8));
    seg("a", s, 0, s * 4, s);
    seg("b", s * 5, s, s, s * 4);
    seg("c", s * 5, s * 6, s, s * 4);
    seg("d", s, s * 10, s * 4, s);
    seg("e", 0, s * 6, s, s * 4);
    seg("f", 0, s, s, s * 4);
    seg("g", s, s * 5, s * 4, s);
  }
}

export default {
  hud: true,
  enter(game, t) {
    hog = newHog(0, 0, -Math.PI / 2 + 0.2);
    hog.y = 0.24;
    hooks = [];
    for (let i = 0; i < 9; i += 1) hooks.push({ x: -12 + i * 3, sway: game.rng() * 6 });
    boots = { x: 160, dir: 1, nextStep: 0, stopUntil: 0 };
    locked = false;
    lastHookClank = -1;
    readout = 0;
    lastGateHit = -9;
    lamp = { a: 0.3, v: 0 };
    verdictSaid = false;
    paradeX = -14;
  },
  update(game, dt, t) {
    const { G, sfx, input } = game;
    const dark = t > 114.45 && t < 115.3;
    if (!locked) {
      driveHog(hog, input, dt, { speed: 1.4, camYaw: 0 });
      // the scale is small. the gates are closed.
      const bx = 0.75, bz = 0.38;
      if (Math.abs(hog.x) > bx || Math.abs(hog.z) > bz) {
        if (game.wall - lastGateHit > 0.7) {
          lastGateHit = game.wall;
          sfx.clank({ gain: 0.35, pitch: 1.3, pan: hog.x / 2 });
          game.shakeIt(0.6);
          game.addCompliance(-1.5);
        }
        hog.x = clamp(hog.x, -bx, bx);
        hog.z = clamp(hog.z, -bz, bz);
      }
    } else {
      hog.moving = 0;
      hog.tremble = 1.6;
    }
    // readout: weight wobbles with motion, then locks
    const target = G.mass + Math.sin(game.wall * 13) * 9 * hog.moving + (Math.abs(hog.x) * 6);
    readout += (target - readout) * Math.min(1, dt * 6);
    if (!locked && t > 122) {
      locked = true;
      readout = G.mass;
      sfx.clank({ gain: 0.6, pitch: 0.6, wet: 0.6 });
      sfx.stamp();
      game.shakeIt(1.2);
      G.weighVerdict = G.mass >= 175 && G.compliance >= 45 ? "EXCELLENT MARBLING" : "SUBSTANDARD COMPOSITION";
    }
    if (locked && !verdictSaid && t > 123.2) {
      verdictSaid = true;
      game.say(G.weighVerdict.toLowerCase() + ".", { pitch: 0.9, rate: 0.85, hold: 3.2, duck: 0.4, subtitle: false });
      if (G.weighVerdict.startsWith("EXC")) sfx.chime({ pitch: 0.7 }); else sfx.buzzer({ gain: 0.25 });
    }
    // hooks crawl along the rail (backwards while the narration is reversed)
    const dir = t > 131 && t < 134.8 ? -1 : 1;
    for (const h of hooks) {
      h.x += dt * 1.1 * dir;
      if (h.x > 14) h.x -= 27;
      if (h.x < -13) h.x += 27;
    }
    // the machinery keeps time with the music. by the end you can't tell them apart.
    const mb = game.beat(t);
    if (mb.index !== lastHookClank) {
      lastHookClank = mb.index;
      const k = ((mb.index % 4) + 4) % 4;
      const sync = sat((t - 110) / 20);
      if (k === 0) sfx.clank({ gain: 0.12 + sync * 0.2, pitch: 0.7, wet: 0.5, pan: -0.4 });
      if (k === 2) sfx.chain({ pan: 0.5, gain: 0.1 + sync * 0.12 });
      if (k === 3 && sync > 0.5) sfx.clank({ gain: 0.1, pitch: 1.9, wet: 0.3, pan: 0.3 });
    }
    // the lamp swings
    lamp.v += -lamp.a * 3.2 * dt;
    lamp.a += lamp.v * dt;
    if (game.takeEvent("squeal")) {
      boots.stopUntil = game.wall + 1.6; // he heard that
      lamp.v += 0.8;
    }
    // boots pace the top edge, on the beat
    if (game.wall > boots.stopUntil) {
      boots.x += boots.dir * dt * 38;
      if (boots.x > 270) boots.dir = -1;
      if (boots.x < 50) boots.dir = 1;
      const b = game.beat(t);
      if (b.index !== boots.nextStep) {
        boots.nextStep = b.index;
        sfx.step({ pan: (boots.x - 160) / 160, gain: 0.22 });
      }
    }
    // piglet parade: across, pause in the dark, resume
    if (t < 114) paradeX = -14 + ((t - 110) / 4) * 13;
    else if (t > 117) paradeX = -1 + ((t - 117) / 4) * 16;
    // echo on the big reverb "HOGRAZOR"; mirror while the narration runs backwards
    game.fx.echo = t > 127.3 && t < 130.4 ? 0.72 : 0;
    game.audio.setMusicReverb(t > 127.3 && t < 130.8 ? 0.7 : 0);
    game.fx.mirror = t > 131 && t < 134.8;
    if (dark) hog.tremble = 2;
  },
  render(game, t) {
    const { R, M, T, S } = game;
    const dark = t > 114.45 && t < 115.3;
    R.clear(rgb(0, 0, 0));
    R.fogColor = [4, 3, 6];
    R.fogNear = 6;
    R.fogFar = 22;
    R.far = 40;
    R.ambient = dark ? [0, 0, 0] : [0.07, 0.06, 0.08];
    R.sun = { dir: [0, 1, 0], color: [0, 0, 0] };
    const lx = Math.sin(lamp.a) * 1.4, ly = 3.3 - (1 - Math.cos(lamp.a)) * 1.4;
    R.lights = dark ? [] : [{ x: lx, y: ly, z: -0.3, r: 1.5, g: 1.3, b: 0.95, range: 9 }];
    // "LOOK THEM OVER": slow orbit and a flashlight sweeping the hog
    let orbit = 0;
    if (t > 115.3 && t < 121.5) {
      orbit = Math.sin(((t - 115.3) / 6.2) * Math.PI) * 0.9;
      const fx = Math.sin(game.wall * 1.9) * 0.6;
      R.lights.push({ x: fx, y: 3.5, z: -3, r: 1.6, g: 1.6, b: 1.4, range: 10, dir: [-fx * 0.15, -0.75, 0.66], cosInner: 0.96, cosOuter: 0.9 });
    }
    const yaw = game.lookAwayYaw();
    const camA = orbit + yaw;
    const ex = Math.sin(camA) * -5.2, ez = -Math.cos(camA) * 5.2;
    R.fov = 1.1;
    R.lookAt(ex, 1.3, ez, 0, 1.45, 0, game.shakeRoll());
    game.applyShake();
    // room
    for (let x = -12; x <= 12; x += 6) {
      R.drawMesh(M.unitBox, chain(translation(x, -0.05, 2), scaling(6, 0.1, 14)), { texture: T.concrete });
    }
    R.drawMesh(M.unitBox, chain(translation(0, 3, 6), scaling(30, 6, 0.4)), { texture: T.tile });
    R.drawMesh(M.scale, translation(0, 0, 0));
    R.drawMesh(M.rail, translation(0, 4.3, 1.2));
    for (const h of hooks) {
      R.drawMesh(M.hook, chain(translation(h.x, 4.2, 1.2), rotZ(Math.sin(game.wall * 1.3 + h.sway) * 0.08)));
    }
    // lamp
    R.drawMesh(M.unitBox, chain(translation(lx, ly + 0.12, -0.3), scaling(0.3, 0.14, 0.3)), { tint: [0.3, 0.3, 0.3] });
    R.line3d(lx, ly + 0.2, -0.3, 0, 5.5, -0.3, rgb(60, 60, 60));
    // piglets
    if (t > 110 && t < 121.5) {
      for (let i = 0; i < 6; i += 1) {
        drawHog(R, M, { x: paradeX - i * 1.1, y: 0, z: 3.4, yaw: Math.PI / 2, scale: 0.42, moving: t > 114 && t < 117 ? 0 : 1, walk: game.wall * 13 + i, t: game.wall + i, tremble: 1 });
      }
    }
    drawHog(R, M, hogParams(game, hog, { y: 0.24 }));
    if (!dark) R.glow(...(R.project(lx, ly, -0.3) || [-99, -99]).slice(0, 2), 26, 130, 110, 70, 2);
    else {
      // in the dark you can still see the little white eyes
      const f = game.fat();
      const fx = Math.sin(hog.yaw), fz = Math.cos(hog.yaw);
      for (const side of [-1, 1]) {
        const p = R.project(hog.x + fx * 0.72 + fz * side * 0.145, 0.24 + 0.76 * f, hog.z + fz * 0.72 - fx * side * 0.145);
        if (p) R.fillRect(p[0] - 1, p[1] - 1, 2, 2, rgb(255, 255, 255));
      }
    }
    // readout panel
    if (!dark) {
      R.fillRect(232, 30, 80, 46, rgb(14, 8, 8), 0.9);
      drawText(R, "LIVE WT", 238, 34, [200, 120, 110]);
      sevenSeg(R, String(Math.round(readout)).padStart(3, " "), 238, 46, 2, locked ? rgb(255, 60, 40) : rgb(220, 40, 30));
      drawText(R, "LB", 296, 64, [200, 120, 110]);
      if (locked) drawText(R, "LOCKED", 238, 80, [255, 90, 70]);
    }
    // the boots, cut off by the top of the screen
    const bob = Math.abs(Math.sin(game.wall * 9)) * 2;
    if (!dark) R.blit(S.boots, boots.x - 40, -30 + bob, 80, 80, { flipX: boots.dir < 0 });
    if (locked && t > 122.3 && t < 127) {
      const good = game.G.weighVerdict.startsWith("EXC");
      drawText(R, game.G.weighVerdict, W / 2, 196, good ? [255, 220, 120] : [255, 90, 80], { align: "center", scale: 1, outline: [0, 0, 0] });
    }
    R.fov = 1.15;
  },
};
