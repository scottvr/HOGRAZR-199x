// STAGE 4 — MARKET CLASSROOM. Presented as "full motion video" off the CD:
// 12fps, block-compressed, sepia, scratched. Your hog sits at a tiny desk and
// answers with its snout (KEYPAD 1-4, or D-PAD + A).
import { translation, chain, rotY, rotX, scaling, clamp, sat, ramp } from "../gfx/math3d.js";
import { drawHog } from "../gfx/models.js";
import { fromCanvas } from "../gfx/textures.js";
import { drawText, wrap, W, H, rgb } from "./common.js";

const FX0 = 32, FY0 = 14, FW = 256, FH = 144;
const HW = FW / 2, HH = FH / 2;
const fmv = new Uint32Array(HW * HH);
let boards = null;

const QUESTIONS = [
  { key: "purpose", start: 136.2, end: 145, q: "WHAT IS YOUR PURPOSE?", opts: ["PLAY", "WORK", "YIELD", "NONE OF THE ABOVE"], correct: 2 },
  { key: "industry", start: 145.2, end: 154.8, q: "EVERYONE IN THE MEAT INDUSTRY IS:", opts: ["COMPETING FOR HER", "TRYING TO PLEASE", "FED AND CARED FOR", "A MEAT TYPE HOG"], correct: 1 },
  { key: "choice", start: 155.2, end: 165, q: "WHICH WILL SHE CHOOSE?", opts: ["LOIN", "CHOP", "BACON", null], correct: -1 },
];

let state;

function makeBoards() {
  const board = (lines) =>
    fromCanvas(128, 64, (g) => {
      g.fillStyle = "#2c4a38";
      g.fillRect(0, 0, 128, 64);
      g.fillStyle = "#e8f0e0";
      g.font = "bold 11px monospace";
      lines.forEach((l, i) => g.fillText(l, 6, 16 + i * 14));
      g.strokeStyle = "rgba(230,240,220,0.35)";
      g.beginPath();
      g.moveTo(8, 56);
      g.lineTo(100, 50);
      g.stroke();
    });
  return {
    purpose: board(["PURPOSE:", "PLAY? WORK?", "YIELD."]),
    industry: board(["CONSUMER", "CONFIDENCE", "= PLEASE HER"]),
    choice: board(["LEAN!", "LEAN!", "LEAN!"]),
  };
}

function activeQ(t) {
  return QUESTIONS.find((q) => t >= q.start && t < q.end) || null;
}

function mark(game, q, choice) {
  const s = state.answers[q.key];
  if (s) return;
  const { sfx } = game;
  const correct = q.correct < 0 ? true : choice === q.correct;
  state.answers[q.key] = { choice, at: game.t, correct };
  game.G.answers[q.key] = choice;
  state.hogPeck = 0.9;
  if (q.correct < 0) {
    sfx.beep({ f: 700 });
  } else if (correct) {
    game.addCompliance(8);
    setTimeout(() => sfx.chime(), 450);
  } else {
    game.addCompliance(-8);
    setTimeout(() => sfx.buzzer({ gain: 0.25 }), 450);
  }
}

function renderClassroom(game, t, q) {
  const { R, M, T } = game;
  R.clear(rgb(0, 0, 0));
  R.ambient = [0.45, 0.42, 0.4];
  R.sun = { dir: [0.3, 0.8, 0.4], color: [0.7, 0.68, 0.6] };
  R.lights = [];
  R.fogNear = 40;
  R.fogFar = 80;
  R.fogColor = [0, 0, 0];
  const sway = Math.sin(game.wall * 0.4) * 0.3;
  // two set-ups, cut like a cheap educational film
  const shot = Math.floor((t - 135) / 3.7) % 2;
  if (shot === 0) R.lookAt(2.3 + sway, 1.85, -3.6, -0.9, 1.0, 0.6);
  else R.lookAt(0.4 + sway * 0.5, 2.2, 3.6, -0.7, 1.4, -5.8);
  // room
  R.drawMesh(M.unitBox, chain(translation(0, -0.05, 1), scaling(12, 0.1, 14)), { texture: T.linoleum });
  R.drawMesh(M.unitBox, chain(translation(0, 2, 8), scaling(12, 4, 0.2)), { tint: [0.75, 0.7, 0.55] });
  R.drawMesh(M.unitBox, chain(translation(-6, 2, 1), scaling(0.2, 4, 14)), { tint: [0.7, 0.66, 0.52] });
  R.drawMesh(M.unitBox, chain(translation(0, 2, -6), scaling(12, 4, 0.2)), { tint: [0.72, 0.68, 0.54] });
  R.drawMesh(M.unitBox, chain(translation(6, 2, 1), scaling(0.2, 4, 14)), { tint: [0.66, 0.62, 0.5] });
  R.drawMesh(M.unitBox, chain(translation(0, 4.05, 1), scaling(12, 0.1, 14)), { tint: [0.8, 0.8, 0.74] });
  // a pull-down map and a clock, for verisimilitude
  R.drawMesh(M.unitBox, chain(translation(3.2, 2.2, -5.85), scaling(1.4, 1.6, 0.05)), { tint: [0.55, 0.65, 0.45] });
  R.drawMesh(M.unitBox, chain(translation(-1, 3.5, -5.85), scaling(0.5, 0.5, 0.05)), { tint: [0.95, 0.95, 0.9] });
  // chalkboard on the front wall (-z)
  const board = boards[q ? q.key : "purpose"];
  R.drawMesh(M.quad, chain(translation(-1, 1.9, -5.85), scaling(5, 2.4, 1), rotY(Math.PI)), { texture: board, emissive: true, lightScale: 0.95 });
  // desks + classmates (all smiling, all facing the board)
  const kinds = ["cow", "sheep", "pig", "cow", "pig", "sheep", "sheep", "cow", "pig"];
  let k = 0;
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const x = -2.6 + col * 1.9, z = -2.2 + row * 1.9;
      const m = chain(translation(x, 0, z), rotY(0));
      R.drawMesh(M.desk, m);
      if (row === 0 && col === 1) {
        // you
        const peck = state.hogPeck > 0 ? Math.abs(Math.sin(state.hogPeck * 10)) : 0;
        drawHog(R, M, { x, y: 0.45, z: z + 0.45, yaw: Math.PI, scale: 0.62, t: game.wall, tremble: 0.8, headDip: peck * 2.5, fat: game.fat() * 0.85 });
      } else {
        const bob = Math.sin(game.wall * 2 + k) * 0.02;
        R.drawMesh(M.students[kinds[k]], chain(m, translation(0, bob, 0)));
      }
      k += 1;
    }
  }
}

function renderMarket(game, t) {
  const { R, M, T, S } = game;
  R.clear(rgb(0, 0, 0));
  R.ambient = [0.5, 0.5, 0.48];
  R.sun = { dir: [0, 1, 0.2], color: [0.6, 0.6, 0.6] };
  R.lights = [];
  R.fogNear = 12;
  R.fogFar = 30;
  R.fogColor = [40, 40, 40];
  const u = sat((t - 155) / 10);
  const wx = -6 + u * 10;
  R.lookAt(wx - 1.2, 1.6, -2.6, wx + 1.0, 1.1, 1);
  R.drawMesh(M.unitBox, chain(translation(0, -0.05, 0), scaling(40, 0.1, 12)), { texture: T.linoleum });
  // meat case: long white counter with a glass top
  R.drawMesh(M.unitBox, chain(translation(0, 0.5, 1.6), scaling(30, 1, 1.2)), { tint: [0.9, 0.9, 0.88] });
  R.drawMesh(M.unitBox, chain(translation(0, 2.5, 3), scaling(30, 5, 0.2)), { tint: [0.65, 0.7, 0.66] });
  // packages
  for (let i = 0; i < 26; i += 1) {
    const px = -12 + i * 1.0, pz = 1.5 + (i % 2) * 0.35;
    R.sprite(S.packageMeat, px, 1.0, pz, 0.32, { fog: true });
  }
  // her
  R.sprite(S.housewife, wx, 0, 0.2, 2.2, { fog: false });
}

function captureFmv(game) {
  const c = game.R.color;
  const rnd = game.rng;
  const flick = 0.92 + rnd() * 0.1;
  const tmpR = new Float32Array(HW * HH), tmpG = new Float32Array(HW * HH), tmpB = new Float32Array(HW * HH);
  for (let j = 0; j < HH; j += 1) {
    for (let i = 0; i < HW; i += 1) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < 2; dy += 1) for (let dx = 0; dx < 2; dx += 1) {
        const v = c[(FY0 + j * 2 + dy) * W + FX0 + i * 2 + dx];
        r += v & 255; g += (v >>> 8) & 255; b += (v >>> 16) & 255;
      }
      const o = j * HW + i;
      // educational-film grade: warm, faded, some colour left
      const l = (r * 0.3 + g * 0.59 + b * 0.11) / 4;
      tmpR[o] = (l * 1.08 * 0.6 + (r / 4) * 0.4) * flick + 14;
      tmpG[o] = (l * 0.95 * 0.6 + (g / 4) * 0.4) * flick + 8;
      tmpB[o] = (l * 0.72 * 0.6 + (b / 4) * 0.4) * flick;
    }
  }
  // block truncation coding on 4x4 blocks: two colours per block
  for (let by = 0; by < HH; by += 4) {
    for (let bx = 0; bx < HW; bx += 4) {
      let mean = 0, n = 0;
      for (let y = by; y < Math.min(HH, by + 4); y += 1) for (let x = bx; x < bx + 4; x += 1) { mean += tmpR[y * HW + x] + tmpG[y * HW + x]; n += 1; }
      mean /= n;
      const hi = [0, 0, 0, 0], lo = [0, 0, 0, 0];
      for (let y = by; y < Math.min(HH, by + 4); y += 1) for (let x = bx; x < bx + 4; x += 1) {
        const o = y * HW + x;
        const a = tmpR[o] + tmpG[o] >= mean ? hi : lo;
        a[0] += tmpR[o]; a[1] += tmpG[o]; a[2] += tmpB[o]; a[3] += 1;
      }
      for (const a of [hi, lo]) if (a[3]) { a[0] /= a[3]; a[1] /= a[3]; a[2] /= a[3]; }
      for (let y = by; y < Math.min(HH, by + 4); y += 1) for (let x = bx; x < bx + 4; x += 1) {
        const o = y * HW + x;
        const a = tmpR[o] + tmpG[o] >= mean ? hi : lo;
        const gr = (rnd() - 0.5) * 18;
        const r = clamp(a[0] + gr, 0, 255) & 0xf8, g = clamp(a[1] + gr, 0, 255) & 0xf8, b = clamp(a[2] + gr, 0, 255) & 0xf8;
        fmv[o] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
      }
    }
  }
  // scratches
  if (rnd() < 0.5) {
    const x = Math.floor(rnd() * HW);
    for (let y = 0; y < HH; y += 1) if (rnd() < 0.8) fmv[y * HW + x] = 0xffd0e0e8;
  }
}

function drawFmvWindow(R) {
  const c = R.color;
  for (let y = 0; y < FH; y += 1) {
    const sy = (y >> 1) * HW;
    const row = (FY0 + y) * W + FX0;
    for (let x = 0; x < FW; x += 1) c[row + x] = fmv[sy + (x >> 1)];
  }
}

export default {
  hud: false,
  enter(game, t) {
    if (!boards) boards = makeBoards();
    state = { answers: {}, sel: 0, lastQ: null, frameN: 0, hogPeck: 0, chosen: false };
    fmv.fill(0xff000000);
  },
  noCaptions(game) {
    return false;
  },
  onKeypad(game, k) {
    const q = activeQ(game.t);
    if (!q || state.answers[q.key]) return false;
    const n = "1234".indexOf(k);
    if (n < 0) return false;
    state.sel = n;
    mark(game, q, n);
    return true;
  },
  update(game, dt, t) {
    const q = activeQ(t);
    const inp = game.input;
    state.hogPeck = Math.max(0, state.hogPeck - dt);
    if (q && q !== state.lastQ) {
      state.lastQ = q;
      state.sel = 0;
      game.sfx.beep({ f: 600, len: 0.12 });
    }
    if (q && !state.answers[q.key]) {
      if (inp.pressed.up || inp.pressed.left) state.sel = (state.sel + 3) % 4;
      if (inp.pressed.down || inp.pressed.right) state.sel = (state.sel + 1) % 4;
      if (inp.pressed.a || inp.pressed.b) mark(game, q, state.sel);
      // the pointer will answer for you
      if (t > q.end - 1.4 && q.correct >= 0) {
        state.sel = q.correct;
        mark(game, q, q.correct);
        state.answers[q.key].auto = true;
        game.addCompliance(-6);
      }
    }
    if (!state.chosen && t > 161.5) {
      state.chosen = true;
      game.sfx.stamp();
    }
  },
  render(game, t) {
    const { R, S, G } = game;
    const q = activeQ(t);
    // FMV at ~12fps
    if (state.frameN % 3 === 0) {
      if (t >= 155) renderMarket(game, t);
      else renderClassroom(game, t, q);
      captureFmv(game);
    }
    state.frameN += 1;
    // frame + chrome
    R.clear(rgb(6, 4, 8));
    R.gradient(0, H, [[0, [24, 10, 30]], [1, [6, 4, 8]]]);
    R.fillRect(FX0 - 3, FY0 - 3, FW + 6, FH + 6, rgb(60, 50, 70));
    R.fillRect(FX0 - 1, FY0 - 1, FW + 2, FH + 2, rgb(0, 0, 0));
    drawFmvWindow(R);
    drawText(R, "FARMWARE EDUCATIONAL FILMSTRIP  REEL 3", FX0, FY0 + FH + 4, [120, 110, 140]);
    // film leader at the very start
    if (t < 136.2) {
      const n = 3 - Math.floor(((t - 135) / 1.2) * 3);
      R.fillRect(FX0, FY0, FW, FH, rgb(170, 160, 140));
      const a = ((t - 135) % 0.4) / 0.4;
      R.glow(160, FY0 + FH / 2, 60, 60 * a, 60 * a, 60 * a, 1);
      drawText(R, String(Math.max(1, n)), 160, FY0 + FH / 2 - 14, [30, 26, 20], { scale: 4, align: "center" });
    }
    // her choice
    if (t > 161.5) {
      const z = sat((t - 161.5) / 0.4);
      const w = 40 + z * 140, h = w / 2;
      R.blit(S.packageMeat, 160 - w / 2, FY0 + FH / 2 - h / 2, w, h);
      if (z >= 1) {
        R.fillRect(110, FY0 + FH / 2 - 14, 100, 30, rgb(250, 246, 236));
        drawText(R, `#${String(G.tag).padStart(4, "0")}`, 160, FY0 + FH / 2 - 10, [30, 20, 20], { align: "center", scale: 2 });
        drawText(R, "FATBACK  39C/LB", 160, FY0 + FH / 2 + 6, [120, 30, 30], { align: "center" });
      }
    }
    // question panel
    if (q) {
      const ans = state.answers[q.key];
      const y0 = FY0 + FH + 14;
      drawText(R, q.q, 160, y0, [255, 236, 170], { align: "center", outline: [40, 0, 30] });
      q.opts.forEach((o, i) => {
        const label = o ?? `#${String(G.tag).padStart(4, "0")}`;
        const x = i % 2 === 0 ? 14 : 168, y = y0 + 14 + Math.floor(i / 2) * 14;
        const sel = state.sel === i;
        if (sel) R.fillRect(x - 3, y - 3, 150, 12, rgb(120, 30, 90), 0.8);
        drawText(R, `${i + 1}`, x, y, [255, 200, 80]);
        drawText(R, label.length > 22 ? label.slice(0, 22) : label, x + 10, y, sel ? [255, 255, 255] : [200, 190, 210]);
        if (ans && ans.choice === i && t - ans.at > 0.45 && q.correct >= 0) {
          const ok = ans.correct;
          const lx = x + 10 + Math.min(22, label.length) * 6 + 6;
          drawText(R, ok ? "✓" : "X", lx, y - 4, ok ? [120, 255, 120] : [255, 50, 40], { scale: 2, outline: [0, 0, 0] });
        }
      });
      // the pointer stick enters the frame and marks the answer
      if (ans && q.correct >= 0) {
        const p = sat((t - ans.at) / 0.45);
        const lbl = q.opts[ans.choice] ?? "#0000";
        const tx = (ans.choice % 2 === 0 ? 14 : 168) + 10 + Math.min(22, lbl.length) * 6 + 20, ty = y0 + 14 + Math.floor(ans.choice / 2) * 14 + 3;
        const sx = 330, sy = 250;
        const ex = sx + (tx - sx) * p, ey = sy + (ty - sy) * p;
        R.line(sx, sy, ex, ey, rgb(140, 92, 48), { thick: 2 });
        R.fillRect(ex - 1, ey - 1, 3, 3, rgb(30, 24, 20));
        if (ans.auto && t - ans.at > 0.5) drawText(R, "THE ANSWER IS " + q.opts[q.correct], 160, 228, [255, 120, 110], { align: "center" });
      }
      if (!ans) {
        const blink = Math.floor(game.wall * 3) % 2;
        if (blink) drawText(R, "KEYPAD 1-4", 314, 228, [140, 130, 150], { align: "right" });
      }
    }
  },
};
