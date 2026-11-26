// Mesh construction. Faces are wound automatically against an "outward hint"
// so the renderer's backface test (dot(n, v) < 0 is visible) always agrees.
import { transformPoint } from "./math3d.js";

function normalOf(M, nx, ny, nz) {
  const x = M[0] * nx + M[1] * ny + M[2] * nz;
  const y = M[4] * nx + M[5] * ny + M[6] * nz;
  const z = M[8] * nx + M[9] * ny + M[10] * nz;
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export class MeshBuilder {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.uv = [];
    this.idx = [];
    this.col = [];
    this.M = ID;
  }

  at(M) {
    this.M = M || ID;
    return this;
  }

  v(x, y, z, nx, ny, nz, u = 0, w = 0) {
    const p = transformPoint(this.M, x, y, z);
    const n = normalOf(this.M, nx, ny, nz);
    this.pos.push(p[0], p[1], p[2]);
    this.nrm.push(n[0], n[1], n[2]);
    this.uv.push(u, w);
    return this.pos.length / 3 - 1;
  }

  // Add triangle; hint = outward direction in *world/mesh* space (after M). If omitted,
  // uses the average vertex normal.
  tri(a, b, c, color, hint) {
    const P = this.pos;
    const e1 = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]];
    const e2 = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    let h = hint;
    if (!h) {
      const N = this.nrm;
      h = [N[a * 3] + N[b * 3] + N[c * 3], N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1], N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]];
    }
    if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) this.idx.push(a, c, b);
    else this.idx.push(a, b, c);
    this.col.push(color[0], color[1], color[2]);
  }

  quad(a, b, c, d, color, hint) {
    this.tri(a, b, c, color, hint);
    this.tri(a, c, d, color, hint);
  }

  // Flat quad from 4 local points with a shared normal (local space).
  flatQuad(p0, p1, p2, p3, n, color, uvs = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const a = this.v(...p0, ...n, ...uvs[0]);
    const b = this.v(...p1, ...n, ...uvs[1]);
    const c = this.v(...p2, ...n, ...uvs[2]);
    const d = this.v(...p3, ...n, ...uvs[3]);
    const wn = normalOf(this.M, ...n);
    this.quad(a, b, c, d, color, wn);
  }

  // Axis-aligned box centred at (cx,cy,cz) in local space. colors: single [r,g,b] or
  // object {top, bottom, side, front, back, left, right}.
  box(cx, cy, cz, w, h, d, colors, uvScale = 1) {
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    const pick = (k) => (Array.isArray(colors) ? colors : colors[k] || colors.side || [200, 200, 200]);
    const us = uvScale;
    this.flatQuad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], pick("top"), [[0, 0], [w * us, 0], [w * us, d * us], [0, d * us]]);
    this.flatQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], pick("bottom"), [[0, 0], [w * us, 0], [w * us, d * us], [0, d * us]]);
    this.flatQuad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], pick("front"), [[0, h * us], [w * us, h * us], [w * us, 0], [0, 0]]);
    this.flatQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], pick("back"), [[0, h * us], [w * us, h * us], [w * us, 0], [0, 0]]);
    this.flatQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], pick("left"), [[0, h * us], [d * us, h * us], [d * us, 0], [0, 0]]);
    this.flatQuad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], pick("right"), [[0, h * us], [d * us, h * us], [d * us, 0], [0, 0]]);
    return this;
  }

  // Smooth body of revolution along X. profile(t) -> [x, ry, rz, yOffset]; t in 0..1.
  // colorFn(ring, seg) -> [r,g,b]
  lathe(rings, segs, profile, colorFn) {
    const grid = [];
    for (let i = 0; i <= rings; i += 1) {
      const t = i / rings;
      const [x, ry, rz, yo = 0] = profile(t);
      const row = [];
      for (let j = 0; j < segs; j += 1) {
        const a = (j / segs) * Math.PI * 2;
        const cy = Math.cos(a), sz = Math.sin(a);
        const ny = cy / Math.max(0.001, ry), nz = sz / Math.max(0.001, rz);
        row.push(this.v(x, yo + cy * ry, sz * rz, 0, ny, nz, j / segs, t));
      }
      grid.push(row);
    }
    // fix normals to include x slope component (approximate via neighbouring rings)
    for (let i = 0; i < rings; i += 1) {
      for (let j = 0; j < segs; j += 1) {
        const a = grid[i][j], b = grid[i][(j + 1) % segs], c = grid[i + 1][(j + 1) % segs], d = grid[i + 1][j];
        const col = colorFn(i, j);
        const P = this.pos;
        const mid = [(P[a * 3] + P[c * 3]) / 2, (P[a * 3 + 1] + P[c * 3 + 1]) / 2, (P[a * 3 + 2] + P[c * 3 + 2]) / 2];
        const axis = transformPoint(this.M, profile((i + 0.5) / rings)[0], profile((i + 0.5) / rings)[3] || 0, 0);
        const hint = [mid[0] - axis[0], mid[1] - axis[1], mid[2] - axis[2]];
        this.quad(a, b, c, d, col, hint);
      }
    }
    // caps
    const cap = (row, sign) => {
      const t = sign < 0 ? 0 : 1;
      const [x, , , yo = 0] = profile(t);
      const center = this.v(x, yo, 0, sign, 0, 0, 0.5, 0.5);
      const wn = normalOf(this.M, sign, 0, 0);
      for (let j = 0; j < segs; j += 1) this.tri(center, row[j], row[(j + 1) % segs], colorFn(sign < 0 ? 0 : rings - 1, j), wn);
    };
    if (profile(0)[1] > 0.001) cap(grid[0], -1);
    if (profile(1)[1] > 0.001) cap(grid[rings], 1);
    return grid;
  }

  // Cylinder along Y from y0 to y1.
  cylinder(cx, cz, r, y0, y1, segs, color, caps = true, rTop = r) {
    const bot = [], top = [];
    for (let j = 0; j < segs; j += 1) {
      const a = (j / segs) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      bot.push(this.v(cx + c * r, y0, cz + s * r, c, 0, s, j / segs, 1));
      top.push(this.v(cx + c * rTop, y1, cz + s * rTop, c, 0, s, j / segs, 0));
    }
    for (let j = 0; j < segs; j += 1) {
      const k = (j + 1) % segs;
      const a = ((j + 0.5) / segs) * Math.PI * 2;
      const hint = normalOf(this.M, Math.cos(a), 0, Math.sin(a));
      this.quad(bot[j], bot[k], top[k], top[j], color, hint);
    }
    if (caps) {
      const up = normalOf(this.M, 0, 1, 0), dn = normalOf(this.M, 0, -1, 0);
      const ct = this.v(cx, y1, cz, 0, 1, 0), cb = this.v(cx, y0, cz, 0, -1, 0);
      const tt = [], bb = [];
      for (let j = 0; j < segs; j += 1) {
        const a = (j / segs) * Math.PI * 2;
        tt.push(this.v(cx + Math.cos(a) * rTop, y1, cz + Math.sin(a) * rTop, 0, 1, 0));
        bb.push(this.v(cx + Math.cos(a) * r, y0, cz + Math.sin(a) * r, 0, -1, 0));
      }
      for (let j = 0; j < segs; j += 1) {
        const k = (j + 1) % segs;
        this.tri(ct, tt[j], tt[k], color, up);
        this.tri(cb, bb[j], bb[k], color, dn);
      }
    }
    return this;
  }

  // Subdivided plane on XZ at height y, normal up. colorFn(i,j) or color.
  grid(x0, z0, x1, z1, y, nx, nz, color, uvScale = 1) {
    const ids = [];
    for (let j = 0; j <= nz; j += 1) {
      const row = [];
      for (let i = 0; i <= nx; i += 1) {
        const x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz;
        row.push(this.v(x, typeof y === "function" ? y(x, z) : y, z, 0, 1, 0, x * uvScale, z * uvScale));
      }
      ids.push(row);
    }
    const up = normalOf(this.M, 0, 1, 0);
    for (let j = 0; j < nz; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const c = typeof color === "function" ? color(i, j) : color;
        this.quad(ids[j][i], ids[j][i + 1], ids[j + 1][i + 1], ids[j + 1][i], c, up);
      }
    }
    return this;
  }

  // Vertical wall strip along a line in XZ, subdivided horizontally (for affine textures).
  wall(xa, za, xb, zb, y0, y1, segs, color, uvScale = 1, inwardHint = null) {
    const dx = xb - xa, dz = zb - za;
    const len = Math.hypot(dx, dz);
    let nx = -dz / len, nz = dx / len;
    if (inwardHint && nx * inwardHint[0] + nz * inwardHint[1] < 0) { nx = -nx; nz = -nz; }
    const vsegs = Math.max(1, Math.round((y1 - y0) / Math.max(0.5, len / segs)));
    for (let i = 0; i < segs; i += 1) {
      for (let k = 0; k < vsegs; k += 1) {
        const ta = i / segs, tb = (i + 1) / segs;
        const ya = y0 + ((y1 - y0) * k) / vsegs, yb = y0 + ((y1 - y0) * (k + 1)) / vsegs;
        this.flatQuad(
          [xa + dx * ta, ya, za + dz * ta], [xa + dx * tb, ya, za + dz * tb],
          [xa + dx * tb, yb, za + dz * tb], [xa + dx * ta, yb, za + dz * ta],
          [nx, 0, nz], color,
          [[len * ta * uvScale, -ya * uvScale], [len * tb * uvScale, -ya * uvScale], [len * tb * uvScale, -yb * uvScale], [len * ta * uvScale, -yb * uvScale]],
        );
      }
    }
    return this;
  }

  build(opts = {}) {
    const n = this.pos.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < n; i += 1) { cx += this.pos[i * 3]; cy += this.pos[i * 3 + 1]; cz += this.pos[i * 3 + 2]; }
    cx /= n || 1; cy /= n || 1; cz /= n || 1;
    let r = 0;
    for (let i = 0; i < n; i += 1) {
      r = Math.max(r, Math.hypot(this.pos[i * 3] - cx, this.pos[i * 3 + 1] - cy, this.pos[i * 3 + 2] - cz));
    }
    return {
      vcount: n,
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nrm),
      uvs: new Float32Array(this.uv),
      indices: n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx),
      triColors: new Float32Array(this.col),
      bounds: [cx, cy, cz, r],
      doubleSided: !!opts.doubleSided,
      texture: opts.texture || null,
    };
  }
}

export const mb = () => new MeshBuilder();
