// STAGE 5 — RUNWAY. Double-time. A fenced chute folds into a tube and you run down
// it. LEFT/RIGHT moves around the wall. Electric prods come at you. Being prodded
// raises compliance. Of course it does.
import { MeshBuilder } from "../gfx/mesh.js";
import { translation, chain, rotZ, rotX, rotY, scaling, clamp, sat } from "../gfx/math3d.js";
import { drawHog } from "../gfx/models.js";
import { drawText, W, H, rgb } from "./common.js";

const SIDES = 12, RAD = 3.2, SEG = 4, NSEG = 26, HOGZ = 2.4;
let ring = null, prodMesh = null;
let st;

function buildRing() {
  const b = new MeshBuilder();
  for (let i = 0; i < SIDES; i += 1) {
    const a0 = ((i - 0.5) / SIDES) * Math.PI * 2, a1 = ((i + 0.5) / SIDES) * Math.PI * 2;
    const p = (a, z) => [Math.cos(a) * RAD, Math.sin(a) * RAD, z];
    const am = (a0 + a1) / 2;
    const col = i % 2 ? [176, 128, 84] : [150, 104, 66];
    b.flatQuad(p(a0, 0), p(a1, 0), p(a1, SEG), p(a0, SEG), [-Math.cos(am), -Math.sin(am), 0], col);
    // a fence rail along each panel
    const mid = (a, z) => [Math.cos(a) * (RAD - 0.08), Math.sin(a) * (RAD - 0.08), z];
    b.flatQuad(mid(a0, 1.6), mid(a1, 1.6), mid(a1, 2.0), mid(a0, 2.0), [-Math.cos(am), -Math.sin(am), 0], [110, 80, 52]);
  }
  return b.build();
}

function buildProd() {
  const b = new MeshBuilder();
  for (let k = 0; k < 6; k += 1) b.box(0, -k * 0.28 - 0.14, 0, 0.16, 0.28, 0.16, k % 2 ? [30, 30, 30] : [240, 200, 30]);
  b.box(0, -1.8, 0, 0.08, 0.3, 0.08, [200, 200, 220]);
  return b.build();
}

const laneAngle = (l) => (l / SIDES) * Math.PI * 2;

export default {
  hud: true,
  enter(game, t) {
    if (!ring) { ring = buildRing(); prodMesh = buildProd(); }
    st = { lane: 9, laneTarget: 9, scroll: 0, prods: [], next: t + 0.4, repeat: 0, lastBeat: -1, hits: 0, dodged: 0, zapT: 0 };
    // lane 9 of 12 => angle -PI/2 (bottom)
  },
  update(game, dt, t) {
    const inp = game.input;
    st.repeat -= dt;
    if ((inp.pressed.left || (inp.held.left && st.repeat <= 0))) { st.laneTarget -= 1; st.repeat = 0.14; game.sfx.beep({ f: 300, len: 0.02, gain: 0.08 }); }
    if ((inp.pressed.right || (inp.held.right && st.repeat <= 0))) { st.laneTarget += 1; st.repeat = 0.14; game.sfx.beep({ f: 330, len: 0.02, gain: 0.08 }); }
    st.lane += (st.laneTarget - st.lane) * Math.min(1, dt * 14);
    const speed = 30;
    st.scroll = (st.scroll + speed * dt) % SEG;
    if (t > st.next && t < 174.6) {
      st.next = t + game.rng.range(0.18, 0.42);
      const off = game.rng.int(-2, 2);
      st.prods.push({ lane: Math.round(st.laneTarget) + off, z: 100, hit: false });
    }
    for (let i = st.prods.length - 1; i >= 0; i -= 1) {
      const p = st.prods[i];
      p.z -= speed * dt;
      const dl = ((((p.lane - st.lane) % SIDES) + SIDES * 1.5) % SIDES) - SIDES / 2;
      if (!p.hit && p.z < HOGZ + 0.5 && p.z > HOGZ - 0.7) {
        if (Math.abs(dl) < 0.55) {
          p.hit = true;
          st.hits += 1;
          game.G.prods += 1;
          game.addCompliance(2.5);
          game.sfx.zap();
          game.sfx.squeal({ gain: 0.18, len: 0.3, pitch: 1.2 });
          game.flash(120, 170, 255, 0.7, 6);
          game.shakeIt(1.5);
          st.zapT = 0.3;
        }
      }
      if (p.z < -4) {
        if (!p.hit) st.dodged += 1;
        st.prods.splice(i, 1);
      }
    }
    st.zapT = Math.max(0, st.zapT - dt);
    const b = game.beat(t * 2);
    if (b.index !== st.lastBeat) { st.lastBeat = b.index; game.shakeIt(0.35); }
  },
  render(game, t) {
    const { R, M, S } = game;
    R.clear(rgb(0, 0, 0));
    R.fogNear = 8;
    R.fogFar = 70;
    R.far = 110;
    R.fogColor = [0, 0, 0];
    R.ambient = [0.35, 0.3, 0.35];
    R.sun = { dir: [0, 0, -1], color: [0.8, 0.7, 0.7] };
    R.lights = [];
    R.fov = 1.25 + game.levels.bass * 0.1;
    const worldRot = -(laneAngle(st.lane) + Math.PI / 2);
    R.lookAt(0, -RAD + 1.5, -2.2, 0, -RAD + 0.6, 30, game.shakeRoll());
    const W0 = rotZ(worldRot);
    for (let k = 0; k < NSEG; k += 1) {
      const z = k * SEG - st.scroll;
      R.drawMesh(ring, chain(W0, translation(0, 0, z)), { tint: k % 2 ? [1, 1, 1] : [0.85, 0.82, 0.85] });
    }
    // neon edges: rings pulse with the music
    const lv = game.levels;
    const pulse = 0.5 + lv.bass;
    const c = Math.cos(worldRot), s = Math.sin(worldRot);
    const rot = (x, y) => [x * c - y * s, x * s + y * c];
    for (let k = 1; k < 14; k += 1) {
      const z = k * SEG - st.scroll;
      const f = 1 - k / 14;
      const col = rgb((255 * f * pulse) | 0, (70 * f) | 0, (170 * f * pulse) | 0);
      for (let i = 0; i < SIDES; i += 1) {
        const a0 = ((i - 0.5) / SIDES) * Math.PI * 2, a1 = ((i + 0.5) / SIDES) * Math.PI * 2;
        const p0 = rot(Math.cos(a0) * (RAD - 0.05), Math.sin(a0) * (RAD - 0.05));
        const p1 = rot(Math.cos(a1) * (RAD - 0.05), Math.sin(a1) * (RAD - 0.05));
        R.line3d(p0[0], p0[1], z, p1[0], p1[1], z, col, { additive: true });
      }
    }
    // prods
    for (const p of st.prods) {
      const a = laneAngle(p.lane) + worldRot;
      const m = chain(rotZ(a + Math.PI / 2), translation(0, -RAD, p.z), rotZ(Math.PI));
      R.drawMesh(prodMesh, m);
      const tip = [Math.cos(a) * (RAD - 1.95), Math.sin(a) * (RAD - 1.95)];
      const flick = 0.25 + Math.abs(Math.sin(game.wall * 40 + p.z)) * 0.3;
      R.sprite(S.spark, tip[0], tip[1] - flick / 2, p.z, flick, { additive: true, fog: true });
    }
    // the hog, always at the bottom of the world
    const run = game.wall * 22;
    drawHog(R, M, { x: 0, y: -RAD * Math.cos(Math.PI / SIDES) + 0.02, z: HOGZ, yaw: 0, moving: 1, walk: run, t: game.wall, fat: game.fat(), tremble: st.zapT > 0 ? 3 : 0, tint: st.zapT > 0 ? [0.7, 0.85, 1.4] : null });
    R.fov = 1.15;
    drawText(R, `PRODDED ${st.hits}`, 314, 228, [255, 220, 120], { align: "right", shadow: [0, 0, 0] });
  },
};
