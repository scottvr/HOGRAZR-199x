// FATBACK. No instructions. A dark corridor, a rectangle of white light, statistics
// scrolling overhead. The song is the conveyor: hold back and the DSP drags the
// track down toward half speed (pitch and all). You can delay it. That's all.
import { MeshBuilder } from "../gfx/mesh.js";
import { translation, chain, rotY, scaling, clamp, sat, ramp, lerp, smooth } from "../gfx/math3d.js";
import { drawHog } from "../gfx/models.js";
import { drawText, W, H, rgb } from "./common.js";
import { computeFinal } from "./white.js";

const LEN = 104, HALF = 1.5, HGT = 3.2;
const T0 = 193.5, T1 = 219.8;
const GATES = [30, 52, 76];
let walls = null, floorTile = null, ceiling = null, gate = null;
let st;

function build(T) {
  const w = new MeshBuilder();
  w.wall(-HALF, 0, -HALF, LEN, 0, 1.6, 26, [255, 255, 255], 0.5, [1, 0]);
  w.wall(HALF, 0, HALF, LEN, 0, 1.6, 26, [255, 255, 255], 0.5, [-1, 0]);
  const lower = w.build({ texture: T.tile });
  const u = new MeshBuilder();
  u.wall(-HALF, 0, -HALF, LEN, 1.6, HGT, 26, [255, 255, 255], 0.4, [1, 0]);
  u.wall(HALF, 0, HALF, LEN, 1.6, HGT, 26, [255, 255, 255], 0.4, [-1, 0]);
  const upper = u.build({ texture: T.concrete });
  walls = { lower, upper };
  const f = new MeshBuilder();
  f.flatQuad([-HALF, 0, 0], [HALF, 0, 0], [HALF, 0, 2], [-HALF, 0, 2], [0, 1, 0], [255, 255, 255], [[0, 0], [1.5, 0], [1.5, 1], [0, 1]]);
  floorTile = f.build({ texture: T.belt });
  const c = new MeshBuilder();
  for (let z = 0; z < LEN; z += 4) c.flatQuad([-HALF, HGT, z], [HALF, HGT, z], [HALF, HGT, z + 4], [-HALF, HGT, z + 4], [0, -1, 0], [34, 32, 36]);
  c.box(0, HGT - 0.25, LEN / 2, 0.12, 0.12, LEN, [70, 72, 80]);
  for (let z = 6; z < LEN; z += 12) c.box(0, HGT - 0.05, z, 0.3, 0.1, 0.3, [90, 80, 40]); // bulb cages
  ceiling = c.build();
  const g = new MeshBuilder();
  for (let k = 0; k < 4; k += 1) g.box(0, 0.25 + k * 0.32, 0, 0.9, 0.07, 0.07, [120, 124, 132]);
  g.box(-0.45, 0.65, 0, 0.08, 1.3, 0.08, [90, 94, 100]);
  gate = g.build();
}

function progressOf(t) {
  return sat((t - T0) / (T1 - T0));
}

export default {
  hud: false,
  noCaptions(game) {
    return game.t < T0;
  },
  enter(game, t) {
    if (!walls) build(game.T);
    st = { lastBeat: -1, off: 0, rate: 1, resistT: 0, lastLine: -9, pigs: [], spawned: {}, said: {}, belt: 0, camInit: false, marquee: 0, rumble: null };
    if (t < 190) game.sfx.clank({ gain: 0.25, pitch: 0.5, wet: 0.9 });
  },
  exit(game) {
    game.audio.setRate(1);
    game.audio.setDrive(0);
    game.audio.setLowpass(20000);
  },
  update(game, dt, t) {
    const { input, sfx, G, rng } = game;
    if (t < T0) return;
    const ax = input.axis();
    // resistance
    // the song sags on its own as you go; walking keeps it up a little; resisting drags it to half
    const pr = progressOf(t);
    let target = lerp(0.97, 0.76, pr);
    if (ax.y > 0) target = lerp(1.0, 0.9, pr);
    if (ax.y < 0) target = 0.5;
    if (t > 217.6) target = 1; // the last stretch is not negotiable
    st.rate += (target - st.rate) * Math.min(1, dt * (target < st.rate ? 0.9 : 2.5));
    game.audio.setRate(st.rate);
    game.audio.setDrive(clamp((1 - st.rate) * 1.6, 0, 0.8));
    game.audio.setLowpass(lerp(1800, 20000, sat((st.rate - 0.5) / 0.5)), 0.9, 0.2);
    st.off = clamp(st.off + ax.y * dt * 1.2 - st.off * dt * 0.25, -2.5, 1.2);
    if (ax.y < 0) {
      st.resistT += dt;
      G.resist += dt;
      game.addCompliance(-dt * 1.5);
      if (st.resistT > 1.2 && game.wall - st.lastLine > 4.2) {
        st.lastLine = game.wall;
        const line = rng.pick(["C'mon now.", "Don't make this difficult.", "Easy now.", "Come on. Come on."]);
        game.say(line, { hold: 2.4 });
      }
    } else st.resistT = Math.max(0, st.resistT - dt * 2);
    st.belt = (st.belt + dt * 1.3 * st.rate) % 2;
    // conveyor clanks on the beat
    const bb = game.beat(t);
    if (bb.index !== st.lastBeat) {
      st.lastBeat = bb.index;
      if (((bb.index % 2) + 2) % 2 === 0) sfx.clank({ gain: 0.1, pitch: 0.55 * st.rate, wet: 0.6, pan: rng.range(-0.3, 0.3) });
    }
    // Frank, near the end
    if (!st.said.again && G.process > 1 && t > 197) { st.said.again = true; game.say("You again.", { hold: 2 }); }
    if (!st.said.diff && G.resist > 6 && t > 213.2) { st.said.diff = true; game.say("Don't make this difficult.", { hold: 2.2 }); }
    if (!st.said.happy && t > 215.6) { st.said.happy = true; game.say("Make the farmer happy.", { hold: 3.2, pitch: 0.5, rate: 0.7 }); }
    // pigs you can hear but not see... except when one goes past
    for (const when of [200.6, 207.4, 212.9]) {
      if (t > when && !st.spawned[when]) {
        st.spawned[when] = true;
        const hz = hogZ(t);
        const gz = GATES.find((g) => g > hz + 3) ?? hz + 10;
        st.pigs.push({ x: rng() < 0.5 ? -0.75 : 0.75, z: hz - 5, gz, dead: false });
        sfx.squeal({ gain: 0.25, len: 0.6, pan: 0 });
        sfx.whoosh({ gain: 0.25, len: 0.5 });
      }
    }
    for (const p of st.pigs) {
      if (p.dead) continue;
      p.z += dt * 11;
      if (p.z > p.gz - 0.6) {
        p.dead = true;
        sfx.clank({ gain: 0.55, pitch: 0.9, wet: 0.7, pan: p.x });
        game.shakeIt(1.2);
        game.glitch("tear", 2);
      }
    }
    if (rng() < dt * 0.35) sfx.offscreenPig();
    st.marquee += dt * 34;
    if (game.takeEvent("squeal")) game.say("Hush.", { hold: 1.2 });
  },
  render(game, t) {
    const { R, M, T, G } = game;
    if (t < T0) {
      // FATBACK. Just that word.
      R.clear(rgb(0, 0, 0));
      const j = Math.sin(game.wall * 50) * 0.6;
      const a = ramp(t, 189.2, 190.2);
      drawText(R, "FATBACK", W / 2 + j, 104, [255 * a, 255 * a, 255 * a].map((v) => v | 0), { scale: 4, align: "center" });
      return;
    }
    const p = progressOf(t);
    const hz = hogZ(t);
    const end = smooth(ramp(p, 0.7, 1));
    const fogK = (v) => (lerp(0, 255, end) | 0);
    R.fogNear = lerp(6, 2, end);
    R.fogFar = lerp(34, 18, end);
    R.fogColor = [fogK(), fogK(), fogK()];
    R.far = 120;
    R.ambient = [0.05 + end * 0.4, 0.05 + end * 0.4, 0.06 + end * 0.4];
    R.sun = { dir: [0, 0, -1], color: [0.5 * end, 0.5 * end, 0.5 * end] };
    // caged bulbs: the nearest few, flickering
    R.lights = [];
    for (let z = 6; z < LEN; z += 12) {
      if (Math.abs(z - hz) > 16) continue;
      const fl = 0.75 + 0.25 * Math.sin(game.wall * 31 + z) * (Math.sin(game.wall * 3 + z) > 0.7 ? 1 : 0.1);
      R.lights.push({ x: 0, y: HGT - 0.3, z, r: 1.3 * fl, g: 1.15 * fl, b: 0.8 * fl, range: 7 });
    }
    // the light at the end leaks in
    R.lights.push({ x: 0, y: 1.4, z: LEN - 1, r: 2.5, g: 2.5, b: 2.5, range: 30 });
    const bg = lerp(0, 255, end) | 0;
    R.clear(rgb(bg, bg, bg));
    if (!st.camInit) { st.camInit = true; st.cz = hz - 3.4; }
    st.cz = lerp(st.cz, hz - 3.4, Math.min(1, game.dt * 3));
    const bob = Math.sin(game.wall * 5.5) * 0.04;
    const yaw = game.lookAwayYaw();
    R.lookAt(Math.sin(yaw) * 0.3, 1.15 + bob, st.cz, Math.sin(yaw) * 6, 0.95, st.cz + Math.cos(yaw) * 9, game.shakeRoll());
    game.applyShake();
    // the white rectangle (drawn first, emissive)
    R.drawMesh(M.quad, chain(translation(0, 1.3, LEN), scaling(1.8, 2.6, 1)), { emissive: true, fog: false, lightScale: 1 });
    R.drawMesh(M.quad, chain(translation(0, 1.6, LEN + 0.05), scaling(3.0, 3.2, 1)), { emissive: true, fog: false, tint: [0.1, 0.1, 0.1] });
    R.drawMesh(walls.lower, translation(0, 0, 0));
    R.drawMesh(walls.upper, translation(0, 0, 0));
    R.drawMesh(ceiling, translation(0, 0, 0));
    const z0 = Math.max(0, Math.floor((hz - 6) / 2) * 2);
    for (let z = z0; z < Math.min(LEN, z0 + 40); z += 2) R.drawMesh(floorTile, translation(0, 0, z + st.belt - 2));
    for (let z = 10; z < LEN; z += 7) R.drawMesh(M.hook, chain(translation(0, HGT - 0.2, z), rotY(Math.sin(game.wall * 0.8 + z) * 0.2)));
    for (const gz of GATES) for (const side of [-1, 1]) R.drawMesh(gate, chain(translation(side * 0.95, 0, gz), rotY(side > 0 ? Math.PI : 0)));
    for (const pg of st.pigs) {
      if (pg.dead) continue;
      drawHog(R, M, { x: pg.x, y: 0, z: pg.z, yaw: 0, moving: 1, walk: game.wall * 26, t: game.wall, scale: 0.9, fat: 1.1 });
    }
    drawHog(R, M, { x: 0, y: 0, z: hz, yaw: 0, fat: game.fat(), moving: clamp(st.rate - 0.3, 0, 1), walk: (t - T0) * 9, t: game.wall, tremble: 1 + (1 - st.rate) * 3, blink: Math.floor(game.wall * 3.1) % 17 === 0 });
    // bloom around the door
    const d = R.project(0, 1.3, LEN);
    if (d) R.glow(d[0], d[1], 30 + 160 * p * p, 140, 140, 140, 1.6);
    // statistics scroll overhead
    const f = computeFinal(game);
    const msg = `LIVE WEIGHT ${f.weight} LB      USABLE YIELD ${f.yieldPct.toFixed(1)}%      LOSS PERCENTAGE ${f.loss.toFixed(1)}%      COMPLIANCE SCORE ${f.compliance}      `;
    const mw = msg.length * 6;
    R.fillRect(0, 4, W, 13, rgb(0, 0, 0), 0.65 * (1 - end));
    const x0 = -(st.marquee % mw);
    for (let x = x0; x < W; x += mw) drawText(R, msg, x, 7, [220, 255, 220].map((v) => (v * (1 - end * 0.8)) | 0));
  },
};

function hogZ(t) {
  return 3 + progressOf(t) * (LEN - 9) + (st ? st.off : 0);
}
