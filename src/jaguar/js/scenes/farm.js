// Shared outdoor farm set: sky, hills, ground, barn, silo, sun.
import { trs, translation, chain, rotY, scaling } from "../gfx/math3d.js";
import { sky, rgb } from "./common.js";

export const MORNING = [
  [0, [40, 60, 150]],
  [0.3, [120, 110, 200]],
  [0.48, [255, 150, 160]],
  [0.56, [255, 200, 120]],
  [0.6, [90, 120, 70]],
  [1, [50, 80, 40]],
];

export const DUSK = [
  [0, [20, 16, 50]],
  [0.35, [90, 50, 110]],
  [0.5, [230, 110, 90]],
  [0.57, [255, 170, 90]],
  [0.6, [70, 80, 50]],
  [1, [30, 40, 26]],
];

export function setFarmLighting(R, { dusk = false } = {}) {
  R.ambient = dusk ? [0.36, 0.3, 0.38] : [0.42, 0.4, 0.44];
  R.sun = { dir: [-0.35, 0.75, -0.55], color: dusk ? [0.95, 0.7, 0.6] : [0.85, 0.8, 0.7] };
  R.fogNear = 35;
  R.fogFar = 110;
  R.fogColor = dusk ? [150, 90, 100] : [200, 160, 150];
  R.lights = [];
  R.far = 160;
}

export function drawFarm(game, { skyStops = MORNING, pen = null, sunY = 18, vlm = 0 } = {}) {
  const { R, M, S, T } = game;
  sky(R, skyStops);
  if (vlm > 0) drawVlmSky(game, vlm);
  // sun billboard far away
  R.sprite(T.sun, -40, sunY, 120, 18, { fog: false, additive: true });
  R.drawMesh(M.hills, translation(0, 0, 0), { fog: true });
  R.drawMesh(M.ground, translation(0, 0, 0));
  R.drawMesh(M.barn.walls, trs(0, 0, 22), { texture: T.barn });
  R.drawMesh(M.barn.roof, trs(0, 0, 22));
  R.drawMesh(M.silo, trs(6.5, 0, 23));
  R.drawMesh(M.silo, trs(9.2, 0, 21.5, 0, 0.8));
  if (pen === "small") {
    R.drawMesh(M.penFloor, translation(0, 0, 0));
    R.drawMesh(M.pen, translation(0, 0, 0));
  } else if (pen === "big") {
    R.drawMesh(M.bigPenFloor, translation(0, 0, 0));
    R.drawMesh(M.bigPen, translation(0, 0, 0));
  }
}

// "Virtual light machine" style rays painted into the sky, driven by the analyser.
export function drawVlmSky(game, amount) {
  const { R } = game;
  const lv = game.levels;
  const cx = 160 + Math.sin(game.wall * 0.3) * 40, cy = 60 - R.cam.pitch * 120;
  const rays = 14;
  const rot = game.wall * 0.4;
  const horizonY = cy + 70;
  for (let i = 0; i < rays; i += 1) {
    const a0 = rot + (i / rays) * Math.PI * 2, a1 = a0 + Math.PI / rays;
    const len = 260;
    const k = (0.2 + lv.bass * 0.9) * amount;
    const hue = (i / rays + game.wall * 0.05) % 1;
    const r = (128 + 127 * Math.sin(hue * 6.28)) * k, g = (128 + 127 * Math.sin(hue * 6.28 + 2.1)) * k * 0.6, b = (128 + 127 * Math.sin(hue * 6.28 + 4.2)) * k;
    fillTri2D(R, cx, cy, cx + Math.cos(a0) * len, cy + Math.sin(a0) * len, cx + Math.cos(a1) * len, cy + Math.sin(a1) * len, r, g, b, horizonY);
  }
}

// additive 2D triangle, clipped above yMax
export function fillTri2D(R, x0, y0, x1, y1, x2, y2, r, g, b, yMax = 240) {
  const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(yMax, 239, Math.ceil(Math.max(y0, y1, y2)));
  const col = R.color;
  for (let y = minY; y <= maxY; y += 1) {
    const py = y + 0.5;
    let xl = 1e9, xr = -1e9;
    const edges = [[x0, y0, x1, y1], [x1, y1, x2, y2], [x2, y2, x0, y0]];
    for (const [ax, ay, bx, by] of edges) {
      if ((py >= ay && py < by) || (py >= by && py < ay)) {
        const x = ax + ((py - ay) * (bx - ax)) / (by - ay);
        if (x < xl) xl = x;
        if (x > xr) xr = x;
      }
    }
    if (xr < xl) continue;
    const a = Math.max(0, Math.ceil(xl)), e = Math.min(319, Math.floor(xr));
    const fade = 1 - (y - minY) / Math.max(1, yMax - minY) * 0.7;
    for (let x = a; x <= e; x += 1) {
      const i = y * 320 + x;
      const d = col[i];
      col[i] = (0xff000000 |
        (Math.min(255, ((d >>> 16) & 255) + b * fade) << 16) |
        (Math.min(255, ((d >>> 8) & 255) + g * fade) << 8) |
        Math.min(255, (d & 255) + r * fade)) >>> 0;
    }
  }
}

export { rgb };
