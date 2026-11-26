import { W, H, rgb } from "../gfx/renderer.js";
import { drawText, chrome, textWidth, wrap } from "../gfx/font.js";
import { clamp, lerp, sat } from "../gfx/math3d.js";

export const PALE_PINK = [255, 196, 206];
export const HOT_PINK = [255, 96, 160];
export const BONE = [232, 226, 206];

// ------------------------------------------------------------------ hog control
export function newHog(x = 0, z = 0, yaw = 0) {
  return { x, y: 0, z, yaw, vx: 0, vz: 0, walk: 0, moving: 0, tremble: 0, blink: false, headDip: 0, dip: 0 };
}

// Camera-relative movement on the XZ plane. camYaw: the camera's yaw (forward dir).
export function driveHog(hog, input, dt, { speed = 3.2, camYaw = 0, bounds = null, accel = 10, frozen = false } = {}) {
  const ax = frozen ? { x: 0, y: 0 } : input.axis();
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
  const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
  let tx = (rx * ax.x + fx * ax.y) * speed;
  let tz = (rz * ax.x + fz * ax.y) * speed;
  const k = Math.min(1, accel * dt);
  hog.vx += (tx - hog.vx) * k;
  hog.vz += (tz - hog.vz) * k;
  hog.x += hog.vx * dt;
  hog.z += hog.vz * dt;
  if (bounds) {
    hog.x = clamp(hog.x, bounds[0], bounds[2]);
    hog.z = clamp(hog.z, bounds[1], bounds[3]);
  }
  const sp = Math.hypot(hog.vx, hog.vz);
  hog.moving = clamp(sp / speed, 0, 1);
  hog.walk += sp * dt * 5.5;
  if (sp > 0.25) {
    const target = Math.atan2(hog.vx, hog.vz);
    let d = target - hog.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    hog.yaw += d * Math.min(1, dt * 9);
  }
  // idle tremble creeps in when standing still
  hog.tremble = lerp(hog.tremble, sp < 0.3 ? 1 : 0.15, Math.min(1, dt * 1.5));
  hog.dip = lerp(hog.dip, hog.headDip > 0 ? 1 : 0, Math.min(1, dt * 8));
  hog.headDip = Math.max(0, hog.headDip - dt);
}

export function hogParams(game, hog, extra = {}) {
  const t = game.wall;
  return {
    x: hog.x, y: hog.y, z: hog.z, yaw: hog.yaw,
    fat: game.fat(), walk: hog.walk, moving: hog.moving,
    tremble: hog.tremble * (game.G.trembleBoost > 0 ? 3 : 1),
    t, blink: Math.floor(t * 3.1) % 17 === 0,
    headDip: hog.dip,
    ...extra,
  };
}

// Smoothed chase camera
export function chaseCam(game, cam, target, { dist = 5, height = 2.6, look = 0.7, yaw = 0, lerpK = 4 } = {}) {
  const yawOff = game.lookAwayYaw();
  const y = yaw + yawOff;
  const ex = target.x - Math.sin(y) * dist, ez = target.z - Math.cos(y) * dist, ey = (target.y || 0) + height;
  const k = Math.min(1, game.dt * lerpK);
  if (!cam.init) Object.assign(cam, { x: ex, y: ey, z: ez, init: true });
  cam.x += (ex - cam.x) * k;
  cam.y += (ey - cam.y) * k;
  cam.z += (ez - cam.z) * k;
  const lx = target.x + Math.sin(y) * 2, lz = target.z + Math.cos(y) * 2;
  game.R.lookAt(cam.x, cam.y, cam.z, lx, (target.y || 0) + look, lz, game.shakeRoll());
  game.applyShake();
}

// ------------------------------------------------------------------ backdrop
export function sky(R, stops, horizon = 0.55) {
  // horizon tilt follows camera pitch roughly
  const off = -Math.tan(R.cam.pitch) * R.focal;
  R.gradient(0, H, stops.map(([t, c]) => [clamp(t + (off / H) * (1 - horizon), 0, 1), c]));
}

// ------------------------------------------------------------------ HUD + text
export function bar(R, x, y, w, h, v, c0, c1, label) {
  R.fillRect(x - 1, y - 1, w + 2, h + 2, rgb(10, 10, 14));
  R.fillRect(x, y, w, h, rgb(40, 36, 44));
  const fw = Math.round(w * clamp(v, 0, 1));
  for (let i = 0; i < fw; i += 1) {
    const u = i / Math.max(1, w);
    R.fillRect(x + i, y, 1, h, rgb(lerp(c0[0], c1[0], u) | 0, lerp(c0[1], c1[1], u) | 0, lerp(c0[2], c1[2], u) | 0));
  }
  R.fillRect(x, y, fw, 1, rgb(255, 255, 255), 0.35);
  if (label) drawText(R, label, x, y - 9, [220, 214, 200], { shadow: [0, 0, 0] });
}

export function drawHud(game) {
  const { R, G } = game;
  // translucent band
  R.fillRect(0, 0, W, 22, rgb(8, 6, 10), 0.55);
  drawText(R, `#${String(G.tag).padStart(4, "0")}`, 6, 4, [255, 220, 120], { shadow: [60, 20, 0] });
  drawText(R, game.sceneLabel || "", 6, 13, [190, 180, 170]);
  bar(R, 120, 6, 70, 5, (G.mass - 30) / 240, [255, 190, 200], [210, 70, 90]);
  drawText(R, `${Math.round(G.mass)} LB`, 120, 13, [230, 200, 200]);
  bar(R, 210, 6, 70, 5, G.compliance / 100, [80, 120, 200], [120, 255, 170]);
  drawText(R, `COMP ${Math.round(G.compliance)}`, 210, 13, [190, 230, 210]);
  // song clock, deliberately unexplained
  const t = Math.max(0, game.t);
  const mm = Math.floor(t / 60), ss = Math.floor(t % 60);
  drawText(R, `${mm}:${String(ss).padStart(2, "0")}`, 314, 4, [150, 150, 160], { align: "right" });
}

export function drawCaption(R, text, age) {
  if (!text) return;
  const lines = wrap(text, 48);
  const y0 = H - 12 - lines.length * 9;
  const a = clamp(age * 6, 0, 1);
  R.fillRect(0, y0 - 4, W, lines.length * 9 + 8, rgb(0, 0, 0), 0.6 * a);
  lines.forEach((l, i) => {
    drawText(R, l, W / 2, y0 + i * 9, [250, 244, 220], { align: "center", alpha: a });
  });
}

export function drawSubtitle(R, line, speaker) {
  if (!line) return;
  const lines = wrap(line, 40);
  const y0 = 150;
  for (let i = 0; i < lines.length; i += 1) {
    drawText(R, lines[i], W / 2, y0 + i * 10, [255, 236, 150], { align: "center", outline: [0, 0, 0] });
  }
  if (speaker) drawText(R, speaker, W / 2, y0 - 10, [180, 160, 120], { align: "center", outline: [0, 0, 0] });
}

// Jaguar-style stage card: stripe band + chrome lettering sliding in.
export function drawStageCard(R, label, sub, age, dur = 2.4) {
  if (age < 0 || age > dur) return;
  const inT = sat(age / 0.25), outT = sat((dur - age) / 0.3);
  const k = Math.min(inT, outT);
  const cy = 92;
  const bandH = Math.round(44 * k);
  R.fillRect(0, cy - bandH / 2, W, bandH, rgb(12, 4, 20), 0.82);
  for (let i = 0; i < 4; i += 1) R.fillRect(0, cy - bandH / 2 + i * 2, W, 1, rgb(255, 80 + i * 30, 150), 0.6 * k);
  for (let i = 0; i < 4; i += 1) R.fillRect(0, cy + bandH / 2 - 1 - i * 2, W, 1, rgb(255, 80 + i * 30, 150), 0.6 * k);
  if (k < 0.6) return;
  const slide = (1 - inT) * 200 - (1 - outT) * 200;
  drawText(R, label, W / 2 + slide, cy - 12, chrome([255, 255, 255], [255, 150, 190], [120, 30, 80]), {
    scale: 3, align: "center", shadow: [20, 0, 20],
  });
  if (sub) drawText(R, sub, W / 2 - slide * 0.5, cy + 13, [200, 190, 220], { align: "center" });
}

// Rubber stamp: bordered, slightly jittered, with ink dropout.
export function drawStamp(R, text, color, age, rng) {
  if (age < 0) return;
  const s = age < 0.12 ? 4 - age * 15 : 2.4;
  const sc = Math.max(2, Math.round(s));
  const w = textWidth(text, sc) + 16, h = 7 * sc + 14;
  const x = W / 2 - w / 2 + Math.sin(age * 40) * (age < 0.2 ? 3 : 0), y = 100 - h / 2;
  const c = rgb(...color);
  R.fillRect(x, y, w, 3, c);
  R.fillRect(x, y + h - 3, w, 3, c);
  R.fillRect(x, y, 3, h, c);
  R.fillRect(x + w - 3, y, 3, h, c);
  drawText(R, text, x + 8, y + 7, color, { scale: sc });
  // ink dropout
  for (let i = 0; i < 70; i += 1) {
    const px = x + ((i * 97 + 13) % w), py = y + ((i * 53 + 7) % h);
    R.fillRect(px, py, 2, 1, rgb(0, 0, 0), 0.35);
  }
}

export { drawText, chrome, textWidth, wrap, W, H, rgb };
