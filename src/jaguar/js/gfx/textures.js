// Procedural textures + "digitized" sprites (drawn with canvas2D, then crushed to
// look like they came off a 1994 video capture board).
import { makeRng } from "./math3d.js";

const packc = (r, g, b, a = 255) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;

export function makeTex(w, h, fn) {
  const data = new Uint32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const c = fn(x, y);
      data[y * w + x] = packc(c[0] | 0, c[1] | 0, c[2] | 0, c[3] ?? 255);
    }
  }
  return { w, h, data, shift: Math.log2(w) | 0 };
}

export function fromCanvas(w, h, draw, opts = {}) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const g = cv.getContext("2d", { willReadFrequently: true });
  draw(g, w, h);
  const img = g.getImageData(0, 0, w, h).data;
  const data = new Uint32Array(w * h);
  const rng = makeRng(opts.seed ?? 7);
  for (let i = 0; i < w * h; i += 1) {
    let r = img[i * 4], gg = img[i * 4 + 1], b = img[i * 4 + 2];
    let a = img[i * 4 + 3];
    if (opts.digitize) {
      // crush: grain + 5-bit-per-gun + slight chroma smear
      const n = (rng() - 0.5) * opts.digitize;
      r = Math.max(0, Math.min(255, r + n)) & 0xf8;
      gg = Math.max(0, Math.min(255, gg + n)) & 0xf8;
      b = Math.max(0, Math.min(255, b + n * 1.3)) & 0xf8;
    }
    a = a < 110 ? 0 : 255;
    data[i] = packc(r, gg, b, a);
  }
  return { w, h, data, shift: Math.log2(w) | 0, canvas: cv };
}

// value noise
function vnoise(rng, size) {
  const g = new Float32Array(size * size);
  for (let i = 0; i < g.length; i += 1) g[i] = rng();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const s = (t) => t * t * (3 - 2 * t);
    const at = (i, j) => g[(((j % size) + size) % size) * size + (((i % size) + size) % size)];
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * s(xf) + (c - a) * s(yf) + (a - b - c + d) * s(xf) * s(yf);
  };
}

function fbm(n, x, y, oct = 3) {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i += 1) { v += n(x * f, y * f) * a; a *= 0.5; f *= 2; }
  return v;
}

export function buildTextures() {
  const rng = makeRng(1994);
  const n = vnoise(rng, 64);
  const T = {};

  T.grass = makeTex(64, 64, (x, y) => {
    const v = fbm(n, x / 8, y / 8);
    const blade = (x * 7 + y * 13) % 5 === 0 ? 18 : 0;
    return [60 + v * 50 + blade, 120 + v * 70 + blade, 40 + v * 30];
  });

  T.mud = makeTex(64, 64, (x, y) => {
    const v = fbm(n, x / 6 + 30, y / 6);
    const wet = v > 0.62 ? 30 : 0;
    return [110 + v * 50 - wet, 78 + v * 36 - wet, 52 + v * 22 + wet * 0.3];
  });

  T.planks = makeTex(64, 64, (x, y) => {
    const plank = Math.floor(y / 16);
    const grain = fbm(n, x / 3 + plank * 7, y / 18, 2);
    const seam = y % 16 === 0 || y % 16 === 15 ? 0.55 : 1;
    const nail = (x % 32 === 4 || x % 32 === 5) && (y % 16 === 4 || y % 16 === 11) ? 0.4 : 1;
    const k = seam * nail;
    return [(150 + grain * 60) * k, (112 + grain * 40) * k, (70 + grain * 25) * k];
  });

  T.barn = makeTex(64, 64, (x, y) => {
    const seam = x % 8 === 0 ? 0.6 : 1;
    const v = fbm(n, x / 2, y / 10, 2);
    return [(150 + v * 50) * seam, (30 + v * 18) * seam, (24 + v * 14) * seam];
  });

  T.concrete = makeTex(64, 64, (x, y) => {
    const v = fbm(n, x / 5 + 11, y / 5 + 3, 4);
    const crack = Math.abs(n(x / 9 + 50, y / 9) - 0.5) < 0.015 ? 0.6 : 1;
    const c = (90 + v * 70) * crack;
    return [c, c * 0.97, c * 0.92];
  });

  T.tile = makeTex(64, 64, (x, y) => {
    const grout = x % 16 === 0 || y % 16 === 0;
    const v = fbm(n, x / 4 + 5, y / 4 + 9, 3);
    const stain = Math.max(0, fbm(n, x / 14 + 77, y / 22, 3) - 0.5) * 2;
    if (grout) return [70 - stain * 30, 66 - stain * 30, 58 - stain * 30];
    const c = 200 + v * 40 - stain * 90;
    return [c, c - stain * 25, c - 8 - stain * 40];
  });

  T.steel = makeTex(64, 64, (x, y) => {
    const panel = x % 32 === 0 || y % 64 === 0 ? 0.5 : 1;
    const rivet = (x % 32 === 3 || x % 32 === 28) && y % 8 === 4 ? 1.4 : 1;
    const brush = n(x / 1.5, y / 30) * 30;
    const c = (120 + brush) * panel * rivet;
    return [c * 0.92, c, c * 1.05];
  });

  T.belt = makeTex(32, 32, (x, y) => {
    const slat = y % 8 < 1 ? 0.35 : 1;
    const v = n(x / 3, y / 3) * 20;
    const c = (55 + v) * slat;
    return [c, c * 0.95, c * 0.9];
  });

  T.chalk = makeTex(64, 64, (x, y) => {
    const v = fbm(n, x / 7 + 3, y / 7 + 8, 3);
    const smear = n(x / 20 + 1, y / 3) > 0.7 ? 18 : 0;
    return [28 + v * 18 + smear, 52 + v * 22 + smear, 40 + v * 16 + smear];
  });

  T.linoleum = makeTex(64, 64, (x, y) => {
    const check = ((x >> 4) + (y >> 4)) & 1;
    const v = n(x / 5, y / 5) * 16;
    return check ? [190 + v, 186 + v, 168 + v] : [96 + v, 104 + v, 92 + v];
  });

  T.skinGrain = makeTex(32, 32, (x, y) => {
    const v = n(x / 2 + 40, y / 2 + 40) * 30;
    return [225 + v, 225 + v, 225 + v];
  });

  // Rainbow "CRY" ramp used for the virtual-light-machine sky
  T.sun = makeTex(32, 32, (x, y) => {
    const d = Math.hypot(x - 15.5, y - 15.5) / 16;
    if (d > 1) return [0, 0, 0, 0];
    const k = 1 - d;
    return [255, 190 + 60 * k, 90 + 120 * k, 255];
  });

  return T;
}

// ------------------------------------------------------------------ sprites

function crush(g, w, h, amount = 40, seed = 3) {
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const rng = makeRng(seed);
  for (let i = 0; i < d.length; i += 4) {
    const k = (rng() - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + k));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + k));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + k));
  }
  g.putImageData(img, 0, 0);
}

export function buildSprites() {
  const S = {};

  // Frank's boots (pair), seen from the side, worn rubber, muddy.
  S.boots = fromCanvas(64, 64, (g) => {
    for (const [ox, oy] of [[6, 4], [30, 0]]) {
      const grd = g.createLinearGradient(ox, 0, ox + 26, 0);
      grd.addColorStop(0, "#1d1f19");
      grd.addColorStop(0.5, "#3c4232");
      grd.addColorStop(1, "#15160f");
      g.fillStyle = grd;
      g.beginPath();
      g.moveTo(ox + 4, oy + 2);
      g.lineTo(ox + 18, oy + 2);
      g.lineTo(ox + 19, oy + 46);
      g.quadraticCurveTo(ox + 28, oy + 48, ox + 29, oy + 56);
      g.lineTo(ox + 0, oy + 57);
      g.lineTo(ox + 2, oy + 44);
      g.closePath();
      g.fill();
      g.fillStyle = "#5a4630";
      g.fillRect(ox, oy + 50, 29, 7);
      g.fillStyle = "#0a0a08";
      g.fillRect(ox, oy + 56, 29, 3);
      g.fillStyle = "rgba(120,90,50,0.6)";
      g.fillRect(ox + 3, oy + 40, 14, 3);
    }
    crush(g, 64, 64, 35, 11);
  }, { digitize: 24, seed: 4 });

  // Apron hem + gloves silhouette (Frank never fully shown)
  S.apron = fromCanvas(64, 64, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 64);
    grd.addColorStop(0, "#c9c3b0");
    grd.addColorStop(1, "#8d8574");
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(10, 0);
    g.lineTo(54, 0);
    g.lineTo(58, 50);
    g.quadraticCurveTo(32, 58, 6, 50);
    g.closePath();
    g.fill();
    g.fillStyle = "rgba(110,20,14,0.75)";
    for (let i = 0; i < 9; i += 1) g.fillRect(14 + ((i * 17) % 34), 20 + ((i * 23) % 26), 3 + (i % 3), 2 + (i % 4));
    g.fillStyle = "#1d1f19";
    g.fillRect(14, 54, 12, 10);
    g.fillRect(38, 54, 12, 10);
    crush(g, 64, 64, 30, 12);
  }, { digitize: 20, seed: 5 });

  // THE MOUTH. One frame. Nobody agrees whether it was on purpose.
  S.mouth = fromCanvas(128, 64, (g) => {
    g.fillStyle = "#3a2420";
    g.fillRect(0, 0, 128, 64);
    const skin = g.createRadialGradient(64, 30, 4, 64, 34, 80);
    skin.addColorStop(0, "#c89078");
    skin.addColorStop(1, "#5a3428");
    g.fillStyle = skin;
    g.fillRect(0, 0, 128, 64);
    // lips, far too wide, corners pulled up into a grin
    g.fillStyle = "#8a2f2c";
    g.beginPath();
    g.moveTo(0, 12);
    g.quadraticCurveTo(64, 6, 128, 12);
    g.quadraticCurveTo(64, 74, 0, 12);
    g.fill();
    // teeth, upper and lower rows
    g.fillStyle = "#e8dfc6";
    g.beginPath();
    g.moveTo(9, 17);
    g.quadraticCurveTo(64, 16, 119, 17);
    g.quadraticCurveTo(64, 60, 9, 17);
    g.fill();
    g.strokeStyle = "rgba(90,70,50,0.75)";
    g.lineWidth = 1;
    for (let x = 14; x < 118; x += 6) {
      const d = Math.abs(64 - x) / 64;
      g.beginPath();
      g.moveTo(x, 18);
      g.lineTo(x + 1, 44 - d * 24);
      g.stroke();
    }
    g.strokeStyle = "#2a0e0c";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(9, 17);
    g.quadraticCurveTo(64, 44, 119, 17);
    g.stroke();
    // gums
    g.fillStyle = "rgba(170,70,80,0.8)";
    g.fillRect(40, 16, 48, 3);
    crush(g, 128, 64, 70, 13);
  }, { digitize: 50, seed: 6 });

  // Gloved hand (top-down-ish), yellow rubber
  S.glove = fromCanvas(64, 64, (g) => {
    const grd = g.createLinearGradient(0, 0, 64, 64);
    grd.addColorStop(0, "#e2c24a");
    grd.addColorStop(1, "#8a6a1a");
    g.fillStyle = grd;
    g.fillRect(20, 0, 24, 30);
    for (let i = 0; i < 4; i += 1) {
      g.beginPath();
      g.ellipse(18 + i * 9.5, 40 + (i === 0 || i === 3 ? -2 : 4), 4.2, 13, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    g.ellipse(50, 26, 4, 11, -0.6, 0, Math.PI * 2);
    g.fill();
    g.fillRect(14, 22, 38, 18);
    crush(g, 64, 64, 30, 14);
  }, { digitize: 22, seed: 8 });

  // Housewife silhouette with cart, 1950s filmstrip
  S.housewife = fromCanvas(64, 128, (g) => {
    g.fillStyle = "#2a2622";
    g.beginPath();
    g.arc(30, 14, 9, 0, Math.PI * 2); // head
    g.fill();
    g.beginPath();
    g.ellipse(30, 6, 12, 6, 0, Math.PI, 0); // hat
    g.fill();
    g.fillRect(24, 22, 12, 8);
    g.beginPath();
    g.moveTo(18, 30);
    g.lineTo(42, 30);
    g.lineTo(52, 92);
    g.lineTo(8, 92);
    g.closePath();
    g.fill(); // dress
    g.fillRect(20, 92, 5, 30);
    g.fillRect(35, 92, 5, 30);
    g.fillStyle = "#4a4038";
    g.fillRect(16, 120, 10, 6);
    g.fillRect(34, 120, 10, 6);
    // purse
    g.fillStyle = "#3a302a";
    g.fillRect(44, 56, 12, 10);
  }, { digitize: 30, seed: 9 });

  // Meat package (generic) — label drawn in-scene
  S.packageMeat = fromCanvas(32, 16, (g) => {
    g.fillStyle = "#efe9dc";
    g.fillRect(0, 0, 32, 16);
    const grd = g.createLinearGradient(0, 0, 32, 16);
    grd.addColorStop(0, "#b84a4a");
    grd.addColorStop(0.5, "#e7a3a0");
    grd.addColorStop(1, "#a43838");
    g.fillStyle = grd;
    g.fillRect(2, 2, 28, 12);
    g.fillStyle = "#fff7ea";
    g.fillRect(4, 4, 10, 4);
  }, { digitize: 10 });

  // Feed pellet sprite
  S.pellet = fromCanvas(8, 8, (g) => {
    g.fillStyle = "#d8b860";
    g.beginPath();
    g.arc(4, 4, 3.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff0b0";
    g.fillRect(2, 2, 2, 2);
  });

  // Spark
  S.spark = fromCanvas(16, 16, (g) => {
    const r = g.createRadialGradient(8, 8, 0, 8, 8, 8);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.3, "rgba(160,220,255,1)");
    r.addColorStop(0.65, "rgba(60,90,255,0.6)");
    r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 16, 16);
  });

  // Pig silhouette (for the pigs you hear but never quite see)
  S.pigGhost = fromCanvas(64, 32, (g) => {
    g.fillStyle = "#e9b4bd";
    g.beginPath();
    g.ellipse(30, 16, 24, 11, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(54, 14, 9, 8, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#d48b9a";
    g.fillRect(60, 12, 4, 6);
    g.fillStyle = "#e9b4bd";
    g.fillRect(14, 24, 5, 8);
    g.fillRect(40, 24, 5, 8);
    g.fillStyle = "#fff";
    g.fillRect(55, 10, 2, 2);
  }, { digitize: 16 });

  return S;
}
