import { MeshBuilder } from "./mesh.js";
import { chain, translation, rotX, rotY, rotZ, scaling } from "./math3d.js";
import { GLYPHS } from "./font.js";

export const PINK = [238, 172, 182];
const PINK2 = [222, 150, 164];
const PINK3 = [205, 136, 150];
const PINKGRAY = [196, 170, 172];
const SNOUT = [214, 116, 136];
const HOOF = [58, 40, 42];

// ------------------------------------------------------------------- HOG
function buildHog() {
  const body = new MeshBuilder();
  body.lathe(
    11, 10,
    (t) => {
      const x = -0.8 + 1.38 * t;
      const s = Math.pow(Math.sin(Math.PI * (0.06 + 0.9 * t)), 0.55);
      return [x, 0.4 * s + 0.02, 0.35 * s + 0.02, 0.64 + t * 0.03];
    },
    (i, j) => {
      // four shades of pink and gray, in patches rather than stripes
      const h = (i * 7 + j * 13) % 17;
      if (h === 0 || h === 9) return PINKGRAY;
      if (j >= 4 && j <= 6) return PINK2;
      return h % 5 === 0 ? PINK3 : PINK;
    },
  );
  // head
  body.lathe(
    6, 9,
    (t) => {
      const x = 0.46 + 0.5 * t;
      const s = 1 - t * 0.55;
      return [x, 0.27 * s + 0.01, 0.25 * s + 0.01, 0.7 - t * 0.1];
    },
    (i) => (i < 2 ? PINK2 : PINK),
  );
  // snout disc
  body.lathe(1, 9, (t) => [0.95 + 0.07 * t, 0.12, 0.13, 0.6], () => SNOUT);
  body.box(1.026, 0.62, -0.045, 0.012, 0.05, 0.028, HOOF);
  body.box(1.026, 0.62, 0.045, 0.012, 0.05, 0.028, HOOF);
  // ears (thin wedges flopping forward)
  for (const side of [-1, 1]) {
    body.at(chain(translation(0.62, 0.92, side * 0.13), rotZ(-0.7), rotX(side * 0.35)));
    body.box(0, 0, 0, 0.18, 0.025, 0.14, PINK3);
    body.at();
  }
  // tail curl
  for (let k = 0; k < 4; k += 1) {
    const a = k * 1.6;
    body.box(-0.84 - k * 0.025, 0.78 + Math.sin(a) * 0.05, Math.cos(a) * 0.05, 0.04, 0.04, 0.04, PINK3);
  }
  const hog = body.build();

  const eye = new MeshBuilder();
  eye.box(0, 0, 0, 0.05, 0.06, 0.03, [250, 250, 250]);
  eye.box(0.02, 0, 0, 0.018, 0.03, 0.035, [20, 16, 18]);
  const eyeMesh = eye.build();

  const leg = new MeshBuilder();
  leg.box(0, -0.18, 0, 0.13, 0.36, 0.13, { side: PINK2, top: PINK2, bottom: HOOF });
  leg.box(0, -0.4, 0, 0.12, 0.08, 0.12, HOOF);
  const legMesh = leg.build();
  return { hog, eye: eyeMesh, leg: legMesh };
}

// Draw a hog. p: {x,y,z,yaw, fat (1=normal), walk (phase), moving (0..1), tremble (0..1), t, blink, tint, headDip, scale}
export function drawHog(R, M, p) {
  const s = p.scale ?? 1;
  const fat = p.fat ?? 1;
  const t = p.t ?? 0;
  let tx = 0, ty = 0, tz = 0;
  if (p.tremble) {
    const k = p.tremble * 0.012 * s;
    tx = Math.sin(t * 61.3) * k;
    ty = Math.sin(t * 47.1 + 1) * k * 0.6;
    tz = Math.sin(t * 53.7 + 2) * k;
  }
  const moving = p.moving ?? 0;
  const ph = p.walk ?? 0;
  const bob = Math.abs(Math.sin(ph)) * 0.05 * moving * s;
  const sway = Math.sin(ph) * 0.05 * moving;
  const base = chain(
    translation(p.x + tx, p.y + bob + ty, p.z + tz),
    rotY(p.yaw - Math.PI / 2),
    rotZ(sway * 0.3 - (p.headDip ?? 0) * 0.12),
    scaling(s),
  );
  // fat grows around the body's centre-line, so the belly sinks toward the ground
  // and swallows the legs while the hooves stay planted
  const sx = 1 + (fat - 1) * 0.25;
  const bodyM = chain(base, translation(0, 0.5, 0), scaling(sx, fat, fat), translation(0, -0.5, 0));
  const opts = { tint: p.tint };
  R.drawMesh(M.hog.hog, bodyM, opts);
  const blink = p.blink ? 0.15 : 1;
  for (const side of [-1, 1]) {
    R.drawMesh(M.hog.eye, chain(bodyM, translation(0.72, 0.76, side * 0.145), rotY(side * 0.5), scaling(1, blink, 1)), opts);
  }
  const legs = [[0.38, -0.2, 0], [0.38, 0.2, Math.PI], [-0.5, -0.2, Math.PI], [-0.5, 0.2, 0]];
  for (const [lx, lz, off] of legs) {
    const swing = Math.sin(ph + off) * 0.6 * moving / Math.sqrt(fat);
    R.drawMesh(M.hog.leg, chain(base, translation(lx * sx, 0.46, lz * Math.min(fat, 1.6)), rotZ(swing), scaling(1 + (fat - 1) * 0.3, 1, 1 + (fat - 1) * 0.3)), opts);
  }
}

// ------------------------------------------------------------------- FARM
function buildFence(w, d, posts = 1.6) {
  const b = new MeshBuilder();
  const wood = [150, 112, 74], wood2 = [128, 94, 60];
  const sides = [
    [-w / 2, -d / 2, w / 2, -d / 2],
    [w / 2, -d / 2, w / 2, d / 2],
    [w / 2, d / 2, -w / 2, d / 2],
    [-w / 2, d / 2, -w / 2, -d / 2],
  ];
  for (const [x0, z0, x1, z1] of sides) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / posts));
    for (let i = 0; i <= n; i += 1) {
      const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n;
      b.box(x, 0.55, z, 0.16, 1.1, 0.16, wood2);
    }
    const ang = Math.atan2(z1 - z0, x1 - x0);
    for (const y of [0.4, 0.85]) {
      b.at(chain(translation((x0 + x1) / 2, y, (z0 + z1) / 2), rotY(-ang)));
      b.box(0, 0, 0, len, 0.12, 0.05, wood);
      b.at();
    }
  }
  return b.build();
}

function buildBarn() {
  const b = new MeshBuilder();
  const red = [255, 255, 255];
  b.wall(-3, -2.5, 3, -2.5, 0, 3, 3, red, 0.33, [0, -1]);
  b.wall(3, -2.5, 3, 2.5, 0, 3, 3, red, 0.33, [1, 0]);
  b.wall(3, 2.5, -3, 2.5, 0, 3, 3, red, 0.33, [0, 1]);
  b.wall(-3, 2.5, -3, -2.5, 0, 3, 3, red, 0.33, [-1, 0]);
  const barnTex = b.build();
  const r = new MeshBuilder();
  const roof = [70, 64, 66], trim = [236, 230, 214];
  r.flatQuad([-3.3, 3, -2.8], [3.3, 3, -2.8], [3.3, 4.6, 0], [-3.3, 4.6, 0], [0, 0.85, -0.5], roof);
  r.flatQuad([-3.3, 3, 2.8], [3.3, 3, 2.8], [3.3, 4.6, 0], [-3.3, 4.6, 0], [0, 0.85, 0.5], roof);
  // gable triangles
  for (const sx of [-3, 3]) {
    const a = r.v(sx, 3, -2.5, Math.sign(sx), 0, 0), bb = r.v(sx, 3, 2.5, Math.sign(sx), 0, 0), c = r.v(sx, 4.5, 0, Math.sign(sx), 0, 0);
    r.tri(a, bb, c, [150, 34, 28], [Math.sign(sx), 0, 0]);
  }
  // door with white X trim on -z face
  r.box(0, 1.1, -2.53, 1.8, 2.2, 0.05, [120, 28, 22]);
  r.box(0, 1.1, -2.57, 1.9, 0.12, 0.03, trim);
  r.at(chain(translation(0, 1.1, -2.58), rotZ(0.88)));
  r.box(0, 0, 0, 2.6, 0.12, 0.03, trim);
  r.at(chain(translation(0, 1.1, -2.58), rotZ(-0.88)));
  r.box(0, 0, 0, 2.6, 0.12, 0.03, trim);
  r.at();
  r.box(0, 3.6, -2.55, 0.8, 0.6, 0.05, [30, 26, 24]); // hay loft
  return { walls: barnTex, roof: r.build() };
}

function buildSilo() {
  const b = new MeshBuilder();
  b.cylinder(0, 0, 1.1, 0, 6, 10, [176, 178, 180], false);
  b.cylinder(0, 0, 1.1, 6, 7.2, 10, [120, 122, 128], true, 0.15);
  return b.build();
}

function buildHills(rng) {
  const b = new MeshBuilder();
  const segs = 22;
  for (let k = 0; k < 3; k += 1) {
    const rad = 70 + k * 18;
    const pts = [];
    for (let i = 0; i <= segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      const h = 5 + rng() * 9 + k * 3;
      pts.push([Math.cos(a) * rad, h, Math.sin(a) * rad]);
    }
    for (let i = 0; i < segs; i += 1) {
      const p0 = pts[i], p1 = pts[i + 1];
      const col = k === 0 ? [72, 128, 58] : k === 1 ? [62, 104, 70] : [70, 84, 96];
      const a = b.v(p0[0] * 0.92, -0.2, p0[2] * 0.92, 0, 1, 0);
      const bb = b.v(p1[0] * 0.92, -0.2, p1[2] * 0.92, 0, 1, 0);
      const c = b.v(p1[0], p1[1], p1[2], -p1[0], 40, -p1[2]);
      const d = b.v(p0[0], p0[1], p0[2], -p0[0], 40, -p0[2]);
      b.quad(a, bb, c, d, col, [-(p0[0] + p1[0]), 0, -(p0[2] + p1[2])]);
    }
  }
  return b.build();
}

function buildTrough() {
  const b = new MeshBuilder();
  const metal = [150, 156, 160];
  b.box(0, 0.25, -0.35, 2.4, 0.5, 0.06, metal);
  b.box(0, 0.25, 0.35, 2.4, 0.5, 0.06, metal);
  b.box(-1.2, 0.25, 0, 0.06, 0.5, 0.7, metal);
  b.box(1.2, 0.25, 0, 0.06, 0.5, 0.7, metal);
  b.box(0, 0.04, 0, 2.4, 0.08, 0.7, [90, 92, 96]);
  return b.build();
}

function buildFeedHeap() {
  const b = new MeshBuilder();
  b.box(0, 0, 0, 2.3, 0.1, 0.62, { top: [222, 186, 90], side: [180, 140, 60] });
  return b.build();
}

function buildTruck() {
  const b = new MeshBuilder();
  const cab = [178, 40, 32], dark = [30, 30, 34], chromeC = [210, 214, 220], stake = [130, 100, 70];
  b.box(3.2, 1.5, 0, 1.8, 1.7, 2.1, cab);
  b.box(3.95, 1.0, 0, 0.5, 0.8, 1.9, cab);
  b.box(3.6, 2.0, 0, 0.9, 0.65, 1.95, { side: [60, 80, 100], top: cab, bottom: cab }); // windows
  b.box(4.25, 0.85, 0, 0.1, 0.45, 1.7, chromeC); // grille
  b.box(0, 0.8, 0, 6.2, 0.25, 2.3, dark); // bed
  for (const z of [-1.1, 1.1]) {
    for (let x = -2.9; x <= 2.0; x += 0.98) b.box(x, 1.55, z, 0.12, 1.3, 0.1, stake);
    b.box(-0.45, 1.3, z, 5.0, 0.12, 0.06, stake);
    b.box(-0.45, 2.0, z, 5.0, 0.12, 0.06, stake);
  }
  const truck = b.build();
  const w = new MeshBuilder();
  w.at(rotX(Math.PI / 2));
  w.cylinder(0, 0, 0.45, -0.18, 0.18, 8, [24, 24, 26], true);
  w.at();
  return { truck, wheel: w.build() };
}

// ---------------------------------------------------------- KILL FLOOR
function buildHook() {
  const b = new MeshBuilder();
  const steel = [170, 174, 182];
  b.box(0, 0, 0, 0.3, 0.1, 0.2, [90, 92, 98]); // trolley
  for (let i = 0; i < 5; i += 1) b.box(0, -0.15 - i * 0.14, 0, 0.05, 0.12, i % 2 ? 0.08 : 0.03, [120, 120, 126]); // chain
  b.box(0, -0.95, 0, 0.05, 0.3, 0.05, steel);
  b.at(chain(translation(0.12, -1.13, 0), rotZ(0.6)));
  b.box(0, 0, 0, 0.3, 0.05, 0.05, steel);
  b.at(chain(translation(0.22, -1.03, 0), rotZ(-0.2)));
  b.box(0, 0, 0, 0.05, 0.18, 0.05, steel);
  b.at();
  return b.build();
}

function buildRail(len) {
  const b = new MeshBuilder();
  b.box(0, 0, 0, len, 0.12, 0.12, [80, 82, 90]);
  for (let x = -len / 2; x <= len / 2; x += 3) b.box(x, 1.5, 0, 0.1, 3, 0.1, [60, 62, 70]);
  return b.build();
}

function buildScale() {
  const b = new MeshBuilder();
  b.box(0, 0.1, 0, 2.6, 0.2, 1.6, { top: [120, 126, 132], side: [70, 74, 80] });
  b.box(0, 0.22, 0, 2.4, 0.04, 1.4, [96, 100, 106]);
  b.box(-1.25, 0.9, 0, 0.1, 1.6, 1.6, [62, 66, 72]); // head gate
  b.box(1.25, 0.9, 0, 0.1, 1.6, 0.1, [62, 66, 72]);
  return b.build();
}

// ------------------------------------------------------------ CLASSROOM
function buildDesk() {
  const b = new MeshBuilder();
  const wood = [176, 130, 84], metal = [70, 74, 80];
  b.box(0, 0.72, 0, 1.1, 0.06, 0.7, wood);
  for (const [x, z] of [[-0.5, -0.3], [0.5, -0.3], [-0.5, 0.3], [0.5, 0.3]]) b.box(x, 0.36, z, 0.05, 0.72, 0.05, metal);
  b.box(0, 0.45, 0.6, 0.6, 0.05, 0.4, wood); // seat
  b.box(0, 0.75, 0.82, 0.6, 0.6, 0.05, wood); // backrest
  return b.build();
}

// Cartoon classmates: kind = 'cow'|'sheep'|'pig'
function buildStudent(kind) {
  const b = new MeshBuilder();
  const body = kind === "cow" ? [236, 236, 230] : kind === "sheep" ? [226, 222, 206] : PINK;
  const head = kind === "cow" ? [240, 240, 232] : kind === "sheep" ? [52, 46, 44] : PINK2;
  b.box(0, 0.85, 0.6, 0.5, 0.6, 0.38, body);
  if (kind === "cow") b.box(0.1, 0.95, 0.4, 0.2, 0.2, 0.02, [30, 30, 30]);
  b.box(0, 1.38, 0.5, 0.42, 0.4, 0.4, head);
  b.box(0, 1.3, 0.29, 0.3, 0.16, 0.05, kind === "cow" ? [236, 180, 170] : kind === "pig" ? SNOUT : [40, 36, 34]);
  // big smiling white eyes and an arc mouth
  b.box(-0.1, 1.48, 0.29, 0.1, 0.1, 0.02, [255, 255, 255]);
  b.box(0.1, 1.48, 0.29, 0.1, 0.1, 0.02, [255, 255, 255]);
  b.box(-0.1, 1.47, 0.275, 0.04, 0.05, 0.02, [10, 10, 10]);
  b.box(0.1, 1.47, 0.275, 0.04, 0.05, 0.02, [10, 10, 10]);
  b.box(0, 1.22, 0.285, 0.26, 0.03, 0.02, [60, 20, 20]);
  b.box(-0.14, 1.25, 0.285, 0.03, 0.05, 0.02, [60, 20, 20]);
  b.box(0.14, 1.25, 0.285, 0.03, 0.05, 0.02, [60, 20, 20]);
  if (kind === "cow") { b.box(-0.26, 1.62, 0.5, 0.06, 0.16, 0.06, [220, 210, 170]); b.box(0.26, 1.62, 0.5, 0.06, 0.16, 0.06, [220, 210, 170]); }
  else { b.box(-0.25, 1.52, 0.5, 0.14, 0.06, 0.12, head); b.box(0.25, 1.52, 0.5, 0.14, 0.06, 0.12, head); }
  return b.build();
}

function buildPointer() {
  const b = new MeshBuilder();
  b.box(0, 0, 0, 3.2, 0.04, 0.04, [120, 80, 40]);
  b.box(1.6, 0, 0, 0.12, 0.05, 0.05, [30, 26, 22]);
  return b.build();
}

// --------------------------------------------------------------- MISC
function buildCube() {
  const b = new MeshBuilder();
  b.box(0, 0, 0, 2, 2, 2, PINK);
  // snout face on +z: darker disc + nostrils
  b.box(0, 0, 1.01, 1.2, 1.0, 0.04, SNOUT);
  b.box(-0.27, 0, 1.04, 0.22, 0.42, 0.04, [60, 30, 36]);
  b.box(0.27, 0, 1.04, 0.22, 0.42, 0.04, [60, 30, 36]);
  return b.build();
}

function buildGlove() {
  const b = new MeshBuilder();
  const y = [226, 190, 70], y2 = [190, 150, 50];
  b.box(0, 0, 0, 0.5, 0.18, 0.55, y);
  for (let i = 0; i < 4; i += 1) b.box(-0.18 + i * 0.12, -0.02, 0.42, 0.09, 0.12, 0.34, i % 2 ? y2 : y);
  b.box(0.3, 0, 0.12, 0.12, 0.12, 0.3, y2);
  b.box(0, 0.05, -0.55, 0.42, 0.2, 0.6, [210, 206, 196]); // sleeve
  return b.build();
}

// Voxel extrusion of a string using the bitmap font. Each lit pixel -> cube.
export function buildVoxelText(str, colorFn, depth = 1.6) {
  const b = new MeshBuilder();
  const chars = str.split("");
  const totalW = chars.length * 6 - 1;
  const on = (ci, r, c) => {
    if (ci < 0 || ci >= chars.length || r < 0 || r > 6 || c < 0 || c > 4) return false;
    const g = GLYPHS[chars[ci]] || GLYPHS["?"];
    return !!(g[r] & (1 << (4 - c)));
  };
  chars.forEach((ch, ci) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        if (!on(ci, r, c)) continue;
        const x = ci * 6 + c - totalW / 2 + 0.5, y = 3.5 - r;
        const col = colorFn(r, c, ci);
        const d = depth / 2;
        const side = col.map((v) => v * 0.55);
        // emit only exposed faces
        if (!on(ci, r - 1, c)) b.flatQuad([x - 0.5, y + 0.5, -d], [x + 0.5, y + 0.5, -d], [x + 0.5, y + 0.5, d], [x - 0.5, y + 0.5, d], [0, 1, 0], side);
        if (!on(ci, r + 1, c)) b.flatQuad([x - 0.5, y - 0.5, -d], [x + 0.5, y - 0.5, -d], [x + 0.5, y - 0.5, d], [x - 0.5, y - 0.5, d], [0, -1, 0], side);
        if (!on(ci, r, c - 1)) b.flatQuad([x - 0.5, y - 0.5, -d], [x - 0.5, y - 0.5, d], [x - 0.5, y + 0.5, d], [x - 0.5, y + 0.5, -d], [-1, 0, 0], side);
        if (!on(ci, r, c + 1)) b.flatQuad([x + 0.5, y - 0.5, -d], [x + 0.5, y - 0.5, d], [x + 0.5, y + 0.5, d], [x + 0.5, y + 0.5, -d], [1, 0, 0], side);
        b.flatQuad([x - 0.5, y - 0.5, -d], [x + 0.5, y - 0.5, -d], [x + 0.5, y + 0.5, -d], [x - 0.5, y + 0.5, -d], [0, 0, -1], col);
        b.flatQuad([x - 0.5, y - 0.5, d], [x + 0.5, y - 0.5, d], [x + 0.5, y + 0.5, d], [x - 0.5, y + 0.5, d], [0, 0, 1], side);
      }
    }
  });
  return b.build();
}

export function buildModels(rng, T) {
  const M = {};
  M.hog = buildHog();
  M.pen = buildFence(16, 12);
  M.bigPen = buildFence(26, 20);
  M.barn = buildBarn();
  M.silo = buildSilo();
  M.hills = buildHills(rng);
  M.trough = buildTrough();
  M.feedHeap = buildFeedHeap();
  M.truck = buildTruck();
  M.hook = buildHook();
  M.rail = buildRail(40);
  M.scale = buildScale();
  M.desk = buildDesk();
  M.students = { cow: buildStudent("cow"), sheep: buildStudent("sheep"), pig: buildStudent("pig") };
  M.pointer = buildPointer();
  M.cube = buildCube();
  M.glove = buildGlove();
  const g = new MeshBuilder();
  g.grid(-60, -60, 60, 60, 0, 16, 16, [255, 255, 255], 0.25);
  M.ground = g.build({ texture: T.grass });
  const m = new MeshBuilder();
  m.grid(-8, -6, 8, 6, 0.01, 8, 6, [255, 255, 255], 0.3);
  M.penFloor = m.build({ texture: T.mud });
  const m2 = new MeshBuilder();
  m2.grid(-13, -10, 13, 10, 0.01, 13, 10, [255, 255, 255], 0.3);
  M.bigPenFloor = m2.build({ texture: T.mud });
  const sq = new MeshBuilder();
  sq.flatQuad([-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0], [0, 0, -1], [255, 255, 255], [[0, 0.999], [0.999, 0.999], [0.999, 0], [0, 0]]);
  M.quad = sq.build({ doubleSided: true });
  const bx = new MeshBuilder();
  bx.box(0, 0, 0, 1, 1, 1, [255, 255, 255]);
  M.unitBox = bx.build();
  return M;
}
