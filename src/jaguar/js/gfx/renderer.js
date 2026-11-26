// HOGRAZOR "TOM" — software stand-in for the Jaguar's GPU + Blitter.
// 320x240, 1/z depth buffer, Gouraud shading, affine (warpy) texture mapping,
// per-vertex depth fog, near-plane clipping, scaled sprites ("Object Processor").

export const W = 320;
export const H = 240;

const STRIDE = 9; // sx, sy, iz, r, g, b, u, v, f

function pack(r, g, b) {
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}
export const rgb = (r, g, b) => pack(r & 255, g & 255, b & 255);
export function unpack(c) {
  return [c & 255, (c >>> 8) & 255, (c >>> 16) & 255];
}

export class Renderer {
  constructor() {
    this.color = new Uint32Array(W * H);
    this.depth = new Float32Array(W * H);
    this.image = new ImageData(new Uint8ClampedArray(this.color.buffer), W, H);
    this.near = 0.06;
    this.far = 200;
    this.fov = 1.15;
    this.cam = { x: 0, y: 1, z: -5, yaw: 0, pitch: 0, roll: 0 };
    this.sun = { dir: [0.4, 0.8, -0.45], color: [1, 0.95, 0.85] };
    this.ambient = [0.32, 0.3, 0.34];
    this.lights = [];
    this.fogNear = 30;
    this.fogFar = 90;
    this.fogColor = [0, 0, 0];
    this.wobblePhase = 0;
    this.wobble = 0; // vertex jitter amplitude in pixels (cheap "precision" artifacts)
    this.stats = { tris: 0, pixels: 0 };
    this._scratch = new Float32Array(STRIDE * 12);
    this._poly = new Float32Array(STRIDE * 12);
    this._pool = { cam: new Float32Array(0), light: new Float32Array(0), fog: new Float32Array(0) };
    this.setCamera(this.cam);
  }

  setCamera(c) {
    Object.assign(this.cam, c);
    const { yaw, pitch, roll } = this.cam;
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
    const f = [sy * cp, sp, cy * cp];
    let r = [cy, 0, -sy];
    let u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
    if (roll) {
      const cr = Math.cos(roll), sr = Math.sin(roll);
      const r2 = [r[0] * cr + u[0] * sr, r[1] * cr + u[1] * sr, r[2] * cr + u[2] * sr];
      const u2 = [u[0] * cr - r[0] * sr, u[1] * cr - r[1] * sr, u[2] * cr - r[2] * sr];
      r = r2;
      u = u2;
    }
    this.R = r;
    this.U = u;
    this.F = f;
    this.focal = W / 2 / Math.tan(this.fov / 2);
  }

  lookAt(ex, ey, ez, tx, ty, tz, roll = 0) {
    const dx = tx - ex, dy = ty - ey, dz = tz - ez;
    this.setCamera({
      x: ex, y: ey, z: ez,
      yaw: Math.atan2(dx, dz),
      pitch: Math.atan2(dy, Math.hypot(dx, dz)),
      roll,
    });
  }

  toCamera(x, y, z) {
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z;
    const R = this.R, U = this.U, F = this.F;
    return [
      dx * R[0] + dy * R[1] + dz * R[2],
      dx * U[0] + dy * U[1] + dz * U[2],
      dx * F[0] + dy * F[1] + dz * F[2],
    ];
  }

  // Returns [sx, sy, z] or null if behind camera.
  project(x, y, z) {
    const c = this.toCamera(x, y, z);
    if (c[2] < this.near) return null;
    return [W / 2 + (c[0] * this.focal) / c[2], H / 2 - (c[1] * this.focal) / c[2], c[2]];
  }

  clear(c = 0xff000000) {
    this.color.fill(c);
    this.depth.fill(0);
  }

  clearDepth() {
    this.depth.fill(0);
  }

  // Vertical gradient, multi-stop: stops = [[t, [r,g,b]], ...] t in 0..1 over y0..y1
  gradient(y0, y1, stops, x0 = 0, x1 = W) {
    y0 = Math.max(0, Math.floor(y0));
    y1 = Math.min(H, Math.ceil(y1));
    const span = Math.max(1, y1 - y0);
    for (let y = y0; y < y1; y += 1) {
      const t = (y - y0) / span;
      let k = 0;
      while (k < stops.length - 2 && t > stops[k + 1][0]) k += 1;
      const [ta, ca] = stops[k];
      const [tb, cb] = stops[Math.min(k + 1, stops.length - 1)];
      const u = tb > ta ? Math.min(1, Math.max(0, (t - ta) / (tb - ta))) : 0;
      const c = pack(
        (ca[0] + (cb[0] - ca[0]) * u) | 0,
        (ca[1] + (cb[1] - ca[1]) * u) | 0,
        (ca[2] + (cb[2] - ca[2]) * u) | 0,
      );
      this.color.fill(c, y * W + x0, y * W + x1);
    }
  }

  fillRect(x, y, w, h, c, alpha = 1) {
    const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(W, Math.floor(x + w)), y1 = Math.min(H, Math.floor(y + h));
    if (x1 <= x0 || y1 <= y0) return;
    const col = this.color;
    if (alpha >= 1) {
      for (let yy = y0; yy < y1; yy += 1) col.fill(c, yy * W + x0, yy * W + x1);
      return;
    }
    const sr = c & 255, sg = (c >>> 8) & 255, sb = (c >>> 16) & 255;
    const a = Math.max(0, alpha), ia = 1 - a;
    for (let yy = y0; yy < y1; yy += 1) {
      let i = yy * W + x0;
      for (let xx = x0; xx < x1; xx += 1, i += 1) {
        const d = col[i];
        col[i] = pack(
          ((d & 255) * ia + sr * a) | 0,
          (((d >>> 8) & 255) * ia + sg * a) | 0,
          (((d >>> 16) & 255) * ia + sb * a) | 0,
        );
      }
    }
  }

  addRect(x, y, w, h, r, g, b) {
    const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(W, Math.floor(x + w)), y1 = Math.min(H, Math.floor(y + h));
    const col = this.color;
    for (let yy = y0; yy < y1; yy += 1) {
      let i = yy * W + x0;
      for (let xx = x0; xx < x1; xx += 1, i += 1) {
        const d = col[i];
        col[i] = pack(
          Math.min(255, (d & 255) + r),
          Math.min(255, ((d >>> 8) & 255) + g),
          Math.min(255, ((d >>> 16) & 255) + b),
        );
      }
    }
  }

  // Radial additive glow at screen position.
  glow(cx, cy, radius, r, g, b, power = 2) {
    const x0 = Math.max(0, Math.floor(cx - radius)), x1 = Math.min(W, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius)), y1 = Math.min(H, Math.ceil(cy + radius));
    const col = this.color;
    const inv = 1 / radius;
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) * inv;
        if (d >= 1) continue;
        const k = Math.pow(1 - d, power);
        const i = y * W + x;
        const c = col[i];
        col[i] = pack(
          Math.min(255, (c & 255) + r * k) | 0,
          Math.min(255, ((c >>> 8) & 255) + g * k) | 0,
          Math.min(255, ((c >>> 16) & 255) + b * k) | 0,
        );
      }
    }
  }

  // ---------------------------------------------------------------- meshes

  _ensurePool(n) {
    if (this._pool.cam.length < n * 3) {
      this._pool.cam = new Float32Array(n * 3 * 2);
      this._pool.light = new Float32Array(n * 3 * 2);
      this._pool.fog = new Float32Array(n * 2);
    }
  }

  // opts: { emissive, tint:[r,g,b], doubleSided, additive, noDepthWrite, alpha,
  //         texture, fog:false, lightScale, flat }
  drawMesh(mesh, M, opts = {}) {
    const n = mesh.vcount;
    // bounding sphere cull
    const bs = mesh.bounds;
    const bx = M[0] * bs[0] + M[1] * bs[1] + M[2] * bs[2] + M[3];
    const by = M[4] * bs[0] + M[5] * bs[1] + M[6] * bs[2] + M[7];
    const bz = M[8] * bs[0] + M[9] * bs[1] + M[10] * bs[2] + M[11];
    const sc = Math.max(
      Math.hypot(M[0], M[4], M[8]),
      Math.hypot(M[1], M[5], M[9]),
      Math.hypot(M[2], M[6], M[10]),
    );
    const rad = bs[3] * sc;
    const bc = this.toCamera(bx, by, bz);
    if (bc[2] + rad < this.near || bc[2] - rad > this.far) return;
    const tx = (W / 2 / this.focal) * 1.05;
    const ty = (H / 2 / this.focal) * 1.05;
    if (bc[0] - rad > (bc[2] + rad) * tx || bc[0] + rad < -(bc[2] + rad) * tx) return;
    if (bc[1] - rad > (bc[2] + rad) * ty || bc[1] + rad < -(bc[2] + rad) * ty) return;

    this._ensurePool(n);
    const cam = this._pool.cam, lit = this._pool.light, fogA = this._pool.fog;
    const P = mesh.positions, N = mesh.normals;
    const R = this.R, U = this.U, F = this.F, C = this.cam;
    const emissive = !!opts.emissive;
    const twoSided = !!opts.doubleSided || mesh.doubleSided;
    const amb = opts.ambient || this.ambient;
    const sun = this.sun;
    const lights = opts.noLights ? [] : this.lights;
    const ls = opts.lightScale ?? 1;
    const useFog = opts.fog !== false;
    const fogNear = this.fogNear, fogSpan = Math.max(0.001, this.fogFar - this.fogNear);
    const wob = this.wobble;

    for (let i = 0; i < n; i += 1) {
      const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
      let wx = M[0] * px + M[1] * py + M[2] * pz + M[3];
      let wy = M[4] * px + M[5] * py + M[6] * pz + M[7];
      let wz = M[8] * px + M[9] * py + M[10] * pz + M[11];
      if (wob) {
        // deterministic per-vertex snap jitter
        const h = Math.sin(wx * 12.9898 + wy * 78.233 + wz * 37.719 + this.wobblePhase) * 43758.5;
        const j = (h - Math.floor(h) - 0.5) * wob * 0.01;
        wx += j; wy -= j;
      }
      const dx = wx - C.x, dy = wy - C.y, dz = wz - C.z;
      const cx = dx * R[0] + dy * R[1] + dz * R[2];
      const cy = dx * U[0] + dy * U[1] + dz * U[2];
      const cz = dx * F[0] + dy * F[1] + dz * F[2];
      cam[i * 3] = cx; cam[i * 3 + 1] = cy; cam[i * 3 + 2] = cz;
      fogA[i] = useFog ? Math.min(1, Math.max(0, (cz - fogNear) / fogSpan)) : 0;

      if (emissive) {
        lit[i * 3] = ls; lit[i * 3 + 1] = ls; lit[i * 3 + 2] = ls;
        continue;
      }
      const nx0 = N[i * 3], ny0 = N[i * 3 + 1], nz0 = N[i * 3 + 2];
      let nx = M[0] * nx0 + M[1] * ny0 + M[2] * nz0;
      let ny = M[4] * nx0 + M[5] * ny0 + M[6] * nz0;
      let nz = M[8] * nx0 + M[9] * ny0 + M[10] * nz0;
      const nl = 1 / (Math.hypot(nx, ny, nz) || 1);
      nx *= nl; ny *= nl; nz *= nl;
      let d = nx * sun.dir[0] + ny * sun.dir[1] + nz * sun.dir[2];
      if (twoSided) d = Math.abs(d);
      else if (d < 0) d = 0;
      let lr = amb[0] + sun.color[0] * d;
      let lg = amb[1] + sun.color[1] * d;
      let lb = amb[2] + sun.color[2] * d;
      for (let k = 0; k < lights.length; k += 1) {
        const L = lights[k];
        let lx = L.x - wx, ly = L.y - wy, lz = L.z - wz;
        const dist = Math.hypot(lx, ly, lz) || 1;
        if (dist > L.range) continue;
        lx /= dist; ly /= dist; lz /= dist;
        let nd = nx * lx + ny * ly + nz * lz;
        if (twoSided) nd = Math.abs(nd);
        if (nd <= 0) continue;
        let att = 1 - dist / L.range;
        att *= att;
        if (L.dir) {
          const cd = -(lx * L.dir[0] + ly * L.dir[1] + lz * L.dir[2]);
          if (cd < L.cosOuter) continue;
          att *= Math.min(1, (cd - L.cosOuter) / Math.max(0.001, L.cosInner - L.cosOuter));
        }
        const k2 = nd * att * (L.intensity ?? 1);
        lr += L.r * k2; lg += L.g * k2; lb += L.b * k2;
      }
      lit[i * 3] = lr * ls; lit[i * 3 + 1] = lg * ls; lit[i * 3 + 2] = lb * ls;
    }

    const idx = mesh.indices, tc = mesh.triColors, UV = mesh.uvs;
    const tint = opts.tint;
    const tex = opts.texture || mesh.texture || null;
    const fr = this.fogColor[0], fg = this.fogColor[1], fb = this.fogColor[2];
    const poly = this._poly;
    const triCount = idx.length / 3;
    const mode = opts.additive ? 2 : tex ? 1 : 0;
    const alpha = opts.alpha ?? 1;

    for (let t = 0; t < triCount; t += 1) {
      const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
      const ax = cam[a * 3], ay = cam[a * 3 + 1], az = cam[a * 3 + 2];
      const bx2 = cam[b * 3], by2 = cam[b * 3 + 1], bz2 = cam[b * 3 + 2];
      const cx2 = cam[c * 3], cy2 = cam[c * 3 + 1], cz2 = cam[c * 3 + 2];
      if (az < this.near && bz2 < this.near && cz2 < this.near) continue;
      if (!twoSided) {
        const e1x = bx2 - ax, e1y = by2 - ay, e1z = bz2 - az;
        const e2x = cx2 - ax, e2y = cy2 - ay, e2z = cz2 - az;
        const nx = e1y * e2z - e1z * e2y;
        const ny = e1z * e2x - e1x * e2z;
        const nz = e1x * e2y - e1y * e2x;
        if (nx * ax + ny * ay + nz * az >= 0) continue;
      }
      let cr = tc[t * 3], cg = tc[t * 3 + 1], cb = tc[t * 3 + 2];
      if (tint) { cr *= tint[0]; cg *= tint[1]; cb *= tint[2]; }
      const vs = [a, b, c];
      for (let k = 0; k < 3; k += 1) {
        const v = vs[k], o = k * STRIDE;
        const f = fogA[v];
        poly[o] = cam[v * 3];
        poly[o + 1] = cam[v * 3 + 1];
        poly[o + 2] = cam[v * 3 + 2];
        if (mode === 1) {
          // texture: rgb = shade multiplier * 256 (pre-fogged); fog added per pixel
          poly[o + 3] = Math.min(400, lit[v * 3] * cr * (1 - f));
          poly[o + 4] = Math.min(400, lit[v * 3 + 1] * cg * (1 - f));
          poly[o + 5] = Math.min(400, lit[v * 3 + 2] * cb * (1 - f));
        } else {
          poly[o + 3] = Math.min(255, lit[v * 3] * cr * (1 - f) + fr * f);
          poly[o + 4] = Math.min(255, lit[v * 3 + 1] * cg * (1 - f) + fg * f);
          poly[o + 5] = Math.min(255, lit[v * 3 + 2] * cb * (1 - f) + fb * f);
          if (mode === 2) {
            poly[o + 3] *= alpha * (1 - f); poly[o + 4] *= alpha * (1 - f); poly[o + 5] *= alpha * (1 - f);
          }
        }
        poly[o + 6] = UV ? UV[v * 2] : 0;
        poly[o + 7] = UV ? UV[v * 2 + 1] : 0;
        poly[o + 8] = f;
      }
      this._clipAndDraw(poly, 3, mode, tex, opts);
    }
  }

  // Clip camera-space polygon (in this._poly, count verts) against near plane, project, fan-fill.
  _clipAndDraw(src, count, mode, tex, opts) {
    const near = this.near;
    let needClip = false;
    for (let i = 0; i < count; i += 1) if (src[i * STRIDE + 2] < near) needClip = true;
    let poly = src, n = count;
    if (needClip) {
      const out = this._scratch;
      n = 0;
      for (let i = 0; i < count; i += 1) {
        const ia = i * STRIDE, ib = ((i + 1) % count) * STRIDE;
        const za = src[ia + 2], zb = src[ib + 2];
        const ina = za >= near, inb = zb >= near;
        if (ina) {
          for (let k = 0; k < STRIDE; k += 1) out[n * STRIDE + k] = src[ia + k];
          n += 1;
        }
        if (ina !== inb) {
          const t = (near - za) / (zb - za);
          for (let k = 0; k < STRIDE; k += 1) out[n * STRIDE + k] = src[ia + k] + (src[ib + k] - src[ia + k]) * t;
          out[n * STRIDE + 2] = near;
          n += 1;
        }
      }
      if (n < 3) return;
      poly = out;
    }
    const f = this.focal;
    for (let i = 0; i < n; i += 1) {
      const o = i * STRIDE;
      const z = poly[o + 2];
      poly[o] = W / 2 + (poly[o] * f) / z;
      poly[o + 1] = H / 2 - (poly[o + 1] * f) / z;
      poly[o + 2] = 1 / z;
    }
    for (let i = 1; i < n - 1; i += 1) {
      this._raster(poly, 0, i * STRIDE, (i + 1) * STRIDE, mode, tex, opts);
    }
  }

  _raster(V, ia, ib, ic, mode, tex, opts) {
    // sort by y
    let a = ia, b = ib, c = ic;
    if (V[b + 1] < V[a + 1]) { const t = a; a = b; b = t; }
    if (V[c + 1] < V[a + 1]) { const t = a; a = c; c = t; }
    if (V[c + 1] < V[b + 1]) { const t = b; b = c; c = t; }
    const ax = V[a], ay = V[a + 1], bx = V[b], by = V[b + 1], cx = V[c], cy = V[c + 1];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-6) return;
    const yStart = Math.max(0, Math.ceil(ay - 0.5));
    const yEnd = Math.min(H - 1, Math.ceil(cy - 0.5) - 1);
    if (yEnd < yStart) return;
    this.stats.tris += 1;

    const inv = 1 / area;
    const e1x = bx - ax, e1y = by - ay, e2x = cx - ax, e2y = cy - ay;
    const grad = (k) => {
      const qa = V[a + k], qb = V[b + k], qc = V[c + k];
      return [((qb - qa) * e2y - (qc - qa) * e1y) * inv, ((qc - qa) * e1x - (qb - qa) * e2x) * inv];
    };
    const [dzx, dzy] = grad(2);
    const [drx, dry] = grad(3);
    const [dgx, dgy] = grad(4);
    const [dbx, dby] = grad(5);
    let dux = 0, duy = 0, dvx = 0, dvy = 0, dfx = 0, dfy = 0;
    if (mode === 1) {
      [dux, duy] = grad(6);
      [dvx, dvy] = grad(7);
      [dfx, dfy] = grad(8);
    }
    const za = V[a + 2], ra = V[a + 3], ga = V[a + 4], ba = V[a + 5];
    const ua = V[a + 6], va = V[a + 7], fa = V[a + 8];
    const col = this.color, dep = this.depth;
    const writeDepth = !opts.noDepthWrite && mode !== 2;
    const depthTest = opts.noDepthTest ? false : true;
    let texData, tw, th, tmw, tmh, tshift;
    if (mode === 1) {
      texData = tex.data; tw = tex.w; th = tex.h; tmw = tw - 1; tmh = th - 1; tshift = tex.shift;
    }
    const fr = this.fogColor[0], fg = this.fogColor[1], fb = this.fogColor[2];
    const ck = opts.colorKey !== false;
    let pixels = 0;

    for (let y = yStart; y <= yEnd; y += 1) {
      const py = y + 0.5;
      // long edge a->c
      const xl0 = ax + ((py - ay) * (cx - ax)) / (cy - ay);
      let xs;
      if (py < by) xs = ax + ((py - ay) * (bx - ax)) / (by - ay || 1e-9);
      else xs = bx + ((py - by) * (cx - bx)) / (cy - by || 1e-9);
      let xL = xl0 < xs ? xl0 : xs;
      let xR = xl0 < xs ? xs : xl0;
      let x0 = Math.ceil(xL - 0.5);
      let x1 = Math.ceil(xR - 0.5) - 1;
      if (x0 < 0) x0 = 0;
      if (x1 > W - 1) x1 = W - 1;
      if (x1 < x0) continue;
      const ox = x0 + 0.5 - ax, oy = py - ay;
      let z = za + dzx * ox + dzy * oy;
      let r = ra + drx * ox + dry * oy;
      let g = ga + dgx * ox + dgy * oy;
      let bb = ba + dbx * ox + dby * oy;
      let i = y * W + x0;
      const iEnd = y * W + x1;
      pixels += x1 - x0 + 1;
      if (mode === 0) {
        for (; i <= iEnd; i += 1) {
          if (!depthTest || z > dep[i]) {
            if (writeDepth) dep[i] = z;
            col[i] = (0xff000000 | ((bb & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
          }
          z += dzx; r += drx; g += dgx; bb += dbx;
        }
      } else if (mode === 2) {
        for (; i <= iEnd; i += 1) {
          if (!depthTest || z > dep[i]) {
            const d = col[i];
            let rr = (d & 255) + r, gg = ((d >>> 8) & 255) + g, b2 = ((d >>> 16) & 255) + bb;
            if (rr > 255) rr = 255;
            if (gg > 255) gg = 255;
            if (b2 > 255) b2 = 255;
            col[i] = (0xff000000 | (b2 << 16) | (gg << 8) | rr) >>> 0;
          }
          z += dzx; r += drx; g += dgx; bb += dbx;
        }
      } else {
        let u = ua + dux * ox + duy * oy;
        let v = va + dvx * ox + dvy * oy;
        let f = fa + dfx * ox + dfy * oy;
        for (; i <= iEnd; i += 1) {
          if (!depthTest || z > dep[i]) {
            const tx = (u * tw) & tmw, ty = (v * th) & tmh;
            const t = texData[(ty << tshift) | tx];
            if (!ck || t >>> 24) {
              if (writeDepth) dep[i] = z;
              let rr = (((t & 255) * r) >> 8) + fr * f;
              let gg = ((((t >>> 8) & 255) * g) >> 8) + fg * f;
              let b2 = ((((t >>> 16) & 255) * bb) >> 8) + fb * f;
              if (rr > 255) rr = 255;
              if (gg > 255) gg = 255;
              if (b2 > 255) b2 = 255;
              col[i] = (0xff000000 | (b2 << 16) | (gg << 8) | rr) >>> 0;
            }
          }
          z += dzx; r += drx; g += dgx; bb += dbx; u += dux; v += dvx; f += dfx;
        }
      }
    }
    this.stats.pixels += pixels;
  }

  // ---------------------------------------------------------- sprites / 2D

  // Draw a texture scaled at screen coords; z for depth test (camera distance) or 0 for overlay.
  // opts: { flipX, alpha, additive, tint:[r,g,b] 0..1, z }
  blit(tex, x, y, w = tex.w, h = tex.h, opts = {}) {
    const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(W, Math.floor(x + w)), y1 = Math.min(H, Math.floor(y + h));
    if (x1 <= x0 || y1 <= y0) return;
    const sx = tex.w / w, sy = tex.h / h;
    const iz = opts.z ? 1 / opts.z : 0;
    const col = this.color, dep = this.depth, data = tex.data;
    const tr = opts.tint ? opts.tint[0] : 1, tg = opts.tint ? opts.tint[1] : 1, tb = opts.tint ? opts.tint[2] : 1;
    const alpha = opts.alpha ?? 1;
    for (let yy = y0; yy < y1; yy += 1) {
      const ty = Math.min(tex.h - 1, Math.floor((yy + 0.5 - y) * sy));
      for (let xx = x0; xx < x1; xx += 1) {
        let tx = Math.floor((xx + 0.5 - x) * sx);
        if (tx < 0 || tx >= tex.w) continue;
        if (opts.flipX) tx = tex.w - 1 - tx;
        const t = data[ty * tex.w + tx];
        const ta = t >>> 24;
        if (!ta) continue;
        const i = yy * W + xx;
        if (iz && iz <= dep[i]) continue;
        let r = (t & 255) * tr, g = ((t >>> 8) & 255) * tg, b = ((t >>> 16) & 255) * tb;
        const d = col[i];
        if (opts.additive) {
          r = (d & 255) + r * alpha; g = ((d >>> 8) & 255) + g * alpha; b = ((d >>> 16) & 255) + b * alpha;
        } else {
          const a = (ta / 255) * alpha;
          if (a < 1) {
            r = (d & 255) * (1 - a) + r * a;
            g = ((d >>> 8) & 255) * (1 - a) + g * a;
            b = ((d >>> 16) & 255) * (1 - a) + b * a;
          }
          if (iz && opts.writeDepth) dep[i] = iz;
        }
        col[i] = pack(Math.min(255, r) | 0, Math.min(255, g) | 0, Math.min(255, b) | 0);
      }
    }
  }

  // Billboard sprite at world position (bottom-center anchored). size = world height.
  sprite(tex, wx, wy, wz, worldH, opts = {}) {
    const c = this.toCamera(wx, wy, wz);
    if (c[2] < this.near + 0.05) return null;
    const s = this.focal / c[2];
    const h = worldH * s;
    const w = h * (tex.w / tex.h) * (opts.aspect ?? 1);
    const sx = W / 2 + c[0] * s - w / 2;
    const sy = H / 2 - c[1] * s - h;
    let tint = opts.tint;
    if (opts.fog !== false) {
      const f = Math.min(1, Math.max(0, (c[2] - this.fogNear) / Math.max(0.001, this.fogFar - this.fogNear)));
      const k = 1 - f;
      tint = tint ? [tint[0] * k, tint[1] * k, tint[2] * k] : [k, k, k];
    }
    this.blit(tex, sx, sy, w, h, { ...opts, tint, z: c[2] });
    return [sx, sy, w, h, c[2]];
  }

  line(x0, y0, x1, y1, c, opts = {}) {
    // DDA line, optional additive, thickness
    const dx = x1 - x0, dy = y1 - y0;
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
    if (!steps || steps > 4000) return;
    const sr = c & 255, sg = (c >>> 8) & 255, sb = (c >>> 16) & 255;
    const th = opts.thick || 1;
    const col = this.color;
    for (let s = 0; s <= steps; s += 1) {
      const x = Math.floor(x0 + (dx * s) / steps), y = Math.floor(y0 + (dy * s) / steps);
      for (let oy = 0; oy < th; oy += 1) {
        for (let ox = 0; ox < th; ox += 1) {
          const px = x + ox, py = y + oy;
          if (px < 0 || py < 0 || px >= W || py >= H) continue;
          const i = py * W + px;
          if (opts.additive) {
            const d = col[i];
            col[i] = pack(
              Math.min(255, (d & 255) + sr), Math.min(255, ((d >>> 8) & 255) + sg), Math.min(255, ((d >>> 16) & 255) + sb),
            );
          } else col[i] = c;
        }
      }
    }
  }

  line3d(ax, ay, az, bx, by, bz, c, opts = {}) {
    let A = this.toCamera(ax, ay, az), B = this.toCamera(bx, by, bz);
    const n = this.near;
    if (A[2] < n && B[2] < n) return;
    if (A[2] < n || B[2] < n) {
      const t = (n - A[2]) / (B[2] - A[2]);
      const P = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, n];
      if (A[2] < n) A = P; else B = P;
    }
    const f = this.focal;
    this.line(
      W / 2 + (A[0] * f) / A[2], H / 2 - (A[1] * f) / A[2],
      W / 2 + (B[0] * f) / B[2], H / 2 - (B[1] * f) / B[2], c, opts,
    );
  }

  // Full-screen post helpers -------------------------------------------------
  darken(k) {
    const col = this.color;
    for (let i = 0; i < col.length; i += 1) {
      const d = col[i];
      col[i] = pack(((d & 255) * k) | 0, (((d >>> 8) & 255) * k) | 0, (((d >>> 16) & 255) * k) | 0);
    }
  }

  fade(r, g, b, a) {
    if (a <= 0) return;
    this.fillRect(0, 0, W, H, pack(r, g, b), Math.min(1, a));
  }
}
