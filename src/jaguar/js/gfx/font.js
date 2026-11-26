// 5x7 bitmap font, hand-keyed. Rows are 5-char strings of '#'/'.' (compressed to bits).
const RAW = {
  A: ".###. #...# #...# ##### #...# #...# #...#",
  B: "####. #...# #...# ####. #...# #...# ####.",
  C: ".###. #...# #.... #.... #.... #...# .###.",
  D: "####. #...# #...# #...# #...# #...# ####.",
  E: "##### #.... #.... ####. #.... #.... #####",
  F: "##### #.... #.... ####. #.... #.... #....",
  G: ".###. #...# #.... #.### #...# #...# .####",
  H: "#...# #...# #...# ##### #...# #...# #...#",
  I: ".###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.",
  J: "..### ...#. ...#. ...#. ...#. #..#. .##..",
  K: "#...# #..#. #.#.. ##... #.#.. #..#. #...#",
  L: "#.... #.... #.... #.... #.... #.... #####",
  M: "#...# ##.## #.#.# #.#.# #...# #...# #...#",
  N: "#...# #...# ##..# #.#.# #..## #...# #...#",
  O: ".###. #...# #...# #...# #...# #...# .###.",
  P: "####. #...# #...# ####. #.... #.... #....",
  Q: ".###. #...# #...# #...# #.#.# #..#. .##.#",
  R: "####. #...# #...# ####. #.#.. #..#. #...#",
  S: ".#### #.... #.... .###. ....# ....# ####.",
  T: "##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..",
  U: "#...# #...# #...# #...# #...# #...# .###.",
  V: "#...# #...# #...# #...# #...# .#.#. ..#..",
  W: "#...# #...# #...# #.#.# #.#.# #.#.# .#.#.",
  X: "#...# #...# .#.#. ..#.. .#.#. #...# #...#",
  Y: "#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..",
  Z: "##### ....# ...#. ..#.. .#... #.... #####",
  0: ".###. #...# #..## #.#.# ##..# #...# .###.",
  1: "..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.",
  2: ".###. #...# ....# ...#. ..#.. .#... #####",
  3: "####. ....# ....# .###. ....# ....# ####.",
  4: "...#. ..##. .#.#. #..#. ##### ...#. ...#.",
  5: "##### #.... ####. ....# ....# #...# .###.",
  6: "..##. .#... #.... ####. #...# #...# .###.",
  7: "##### ....# ...#. ..#.. .#... .#... .#...",
  8: ".###. #...# #...# .###. #...# #...# .###.",
  9: ".###. #...# #...# .#### ....# ...#. .##..",
  " ": "..... ..... ..... ..... ..... ..... .....",
  ".": "..... ..... ..... ..... ..... .##.. .##..",
  ",": "..... ..... ..... ..... .##.. ..#.. .#...",
  ":": "..... .##.. .##.. ..... .##.. .##.. .....",
  ";": "..... .##.. .##.. ..... .##.. ..#.. .#...",
  "!": "..#.. ..#.. ..#.. ..#.. ..#.. ..... ..#..",
  "?": ".###. #...# ....# ...#. ..#.. ..... ..#..",
  "'": "..#.. ..#.. .#... ..... ..... ..... .....",
  '"': ".#.#. .#.#. ..... ..... ..... ..... .....",
  "-": "..... ..... ..... ##### ..... ..... .....",
  "+": "..... ..#.. ..#.. ##### ..#.. ..#.. .....",
  "/": "....# ....# ...#. ..#.. .#... #.... #....",
  "\\": "#.... #.... .#... ..#.. ...#. ....# ....#",
  "(": "...#. ..#.. .#... .#... .#... ..#.. ...#.",
  ")": ".#... ..#.. ...#. ...#. ...#. ..#.. .#...",
  "[": ".###. .#... .#... .#... .#... .#... .###.",
  "]": ".###. ...#. ...#. ...#. ...#. ...#. .###.",
  "<": "...#. ..#.. .#... #.... .#... ..#.. ...#.",
  ">": ".#... ..#.. ...#. ....# ...#. ..#.. .#...",
  "=": "..... ..... ##### ..... ##### ..... .....",
  "_": "..... ..... ..... ..... ..... ..... #####",
  "*": "..... #.#.# .###. ##### .###. #.#.# .....",
  "#": ".#.#. .#.#. ##### .#.#. ##### .#.#. .#.#.",
  $: "..#.. .#### #.#.. .###. ..#.# ####. ..#..",
  "%": "##..# ##..# ...#. ..#.. .#... #..## #..##",
  "&": ".##.. #..#. #.#.. .#... #.#.# #..#. .##.#",
  "@": ".###. #...# #.### #.#.# #.### #.... .###.",
  "|": "..#.. ..#.. ..#.. ..#.. ..#.. ..#.. ..#..",
  "~": "..... ..... .#... #.#.# ...#. ..... .....",
  "^": "..#.. .#.#. #...# ..... ..... ..... .....",
  "█": "##### ##### ##### ##### ##### ##### #####",
  "▼": "..... ##### .###. ..#.. ..... ..... .....",
  "►": "#.... ##... ###.. ####. ###.. ##... #....",
  "✓": "..... ....# ...#. #.#.. .#... ..... .....",
};

export const GLYPHS = {};
for (const [k, v] of Object.entries(RAW)) {
  GLYPHS[k] = v.split(" ").map((row) => {
    let bits = 0;
    for (let i = 0; i < 5; i += 1) if (row[i] === "#") bits |= 1 << (4 - i);
    return bits;
  });
}

export const CHAR_W = 6;
export const CHAR_H = 8;

function glyph(ch) {
  return GLYPHS[ch] || GLYPHS[ch.toUpperCase()] || GLYPHS["?"];
}

export function textWidth(str, scale = 1) {
  return str.length * CHAR_W * scale - scale;
}

const packc = (r, g, b) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;

// Draw text into a renderer's color buffer.
// color: [r,g,b] or fn(row 0..6, col) -> [r,g,b]  (gradient fills)
// opts: { scale, shadow:[r,g,b], outline:[r,g,b], align:'left'|'center'|'right', additive, alpha, sx, sy (separate scales) }
export function drawText(R, str, x, y, color = [255, 255, 255], opts = {}) {
  const sx = opts.sx || opts.scale || 1;
  const sy = opts.sy || opts.scale || 1;
  str = String(str);
  const w = str.length * CHAR_W * sx - sx;
  if (opts.align === "center") x -= w / 2;
  else if (opts.align === "right") x -= w;
  x = Math.round(x);
  y = Math.round(y);
  if (opts.outline) drawRaw(R, str, x, y, sx, sy, () => opts.outline, opts, 1);
  if (opts.shadow) drawRaw(R, str, x + Math.max(1, sx >> 1), y + Math.max(1, sy >> 1), sx, sy, () => opts.shadow, opts);
  drawRaw(R, str, x, y, sx, sy, typeof color === "function" ? color : () => color, opts);
  return w;
}

function drawRaw(R, str, x, y, sx, sy, colorFn, opts, grow = 0) {
  const col = R.color;
  const W = 320, H = 240;
  const alpha = opts.alpha ?? 1;
  for (let ci = 0; ci < str.length; ci += 1) {
    const g = glyph(str[ci]);
    const gx = x + ci * CHAR_W * sx;
    if (gx > W || gx + 6 * sx < 0) continue;
    for (let row = 0; row < 7; row += 1) {
      const bits = g[row];
      if (!bits) continue;
      for (let c = 0; c < 5; c += 1) {
        if (!(bits & (1 << (4 - c)))) continue;
        const [r, gg, b] = colorFn(row, c, ci);
        const px0 = gx + c * sx - grow, py0 = y + row * sy - grow;
        for (let yy = py0; yy < py0 + sy + grow * 2; yy += 1) {
          if (yy < 0 || yy >= H) continue;
          for (let xx = px0; xx < px0 + sx + grow * 2; xx += 1) {
            if (xx < 0 || xx >= W) continue;
            const i = yy * W + xx;
            if (opts.additive) {
              const d = col[i];
              col[i] = packc(
                Math.min(255, (d & 255) + r * alpha) | 0,
                Math.min(255, ((d >>> 8) & 255) + gg * alpha) | 0,
                Math.min(255, ((d >>> 16) & 255) + b * alpha) | 0,
              );
            } else if (alpha < 1) {
              const d = col[i];
              col[i] = packc(
                ((d & 255) * (1 - alpha) + r * alpha) | 0,
                (((d >>> 8) & 255) * (1 - alpha) + gg * alpha) | 0,
                (((d >>> 16) & 255) * (1 - alpha) + b * alpha) | 0,
              );
            } else col[i] = packc(r, gg, b);
          }
        }
      }
    }
  }
}

// Jaguar-style "chrome" vertical gradient for big text.
export function chrome(top, mid, bottom) {
  return (row) => {
    const t = row / 6;
    if (t < 0.5) {
      const u = t / 0.5;
      return [top[0] + (mid[0] - top[0]) * u, top[1] + (mid[1] - top[1]) * u, top[2] + (mid[2] - top[2]) * u].map((v) => v | 0);
    }
    const u = (t - 0.5) / 0.5;
    return [mid[0] + (bottom[0] - mid[0]) * u, mid[1] + (bottom[1] - mid[1]) * u, mid[2] + (bottom[2] - mid[2]) * u].map((v) => v | 0);
  };
}

// Wrap text to a max number of characters per line.
export function wrap(str, maxChars) {
  const words = str.split(" ");
  const lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > maxChars) {
      if (cur) lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}
