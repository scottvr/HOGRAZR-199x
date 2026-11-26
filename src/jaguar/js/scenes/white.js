// WHITEOUT. The screen becomes overwhelmingly white. The music clips into static.
// A single loud mechanical impact (handled by main when the track ends). Silence.
import { clamp, sat, ramp } from "../gfx/math3d.js";
import { drawText, W, H, rgb } from "./common.js";

export function computeFinal(game) {
  const G = game.G;
  const weight = Math.round(G.mass);
  let y = 50 + G.compliance * 0.2 + clamp((G.mass - 90) / 160, 0, 1) * 10 - (G.lowQuality ? 6 : 0) - Math.min(10, G.resist * 0.5) + Math.min(4, G.prods * 0.4);
  if (G.answers.purpose === 2) y += 2;
  if (G.answers.industry === 1) y += 2;
  y = clamp(y, 31, 81.5);
  const yieldPct = Math.round(y * 10) / 10;
  const loss = Math.round((100 - yieldPct) * 10) / 10;
  const compliance = Math.round(G.compliance);
  let grade = yieldPct >= 72 ? "PRIME" : yieldPct >= 64 ? "CHOICE" : yieldPct >= 56 ? "SELECT" : "SUBSTANDARD";
  if (G.lowQuality && grade !== "SUBSTANDARD") grade = "SELECT";
  return { weight, yieldPct, loss, compliance, grade };
}

let shown;

export default {
  hud: false,
  computeFinal,
  enter(game, t) {
    game.audio.setRate(1);
    shown = 0;
    game.final = computeFinal(game);
  },
  update(game, dt, t) {
    game.final = computeFinal(game);
    game.audio.setDrive(clamp((t - 222.5) / 4, 0, 1), 0.3);
    game.audio.setHighpass(10 + sat((t - 224) / 2.8) * 600, 0.3);
    game.fx.noise = sat((t - 225.6) / 1.2) * 0.55;
    const lines = Math.floor((t - 220.8) / 0.8);
    if (lines > shown && lines <= 5) {
      shown = lines;
      game.sfx.beep({ f: 220 + lines * 40, gain: 0.08, len: 0.04 });
    }
  },
  render(game, t) {
    const { R, S } = game;
    const w = 210 + Math.floor(sat((t - 220) / 1.2) * 45);
    R.clear(rgb(w, w, w));
    // the last of the silhouette
    const a = 1 - sat((t - 220) / 2.6);
    if (a > 0) R.blit(S.pigGhost, 120, 110, 80, 40, { alpha: a * 0.5, tint: [0.4, 0.4, 0.42] });
    const f = game.final || computeFinal(game);
    const rows = [
      ["LIVE WEIGHT", `${f.weight} LB`],
      ["USABLE YIELD", `${f.yieldPct.toFixed(1)}%`],
      ["LOSS PERCENTAGE", `${f.loss.toFixed(1)}%`],
      ["COMPLIANCE SCORE", `${f.compliance}`],
    ];
    rows.forEach(([k, v], i) => {
      const at = 220.8 + i * 0.8;
      if (t < at) return;
      const g = 150 - Math.floor(sat((t - at) / 0.5) * 40);
      drawText(R, k, 60, 60 + i * 16, [g, g, g + 4]);
      drawText(R, v, 260, 60 + i * 16, [g, g, g + 4], { align: "right" });
    });
    if (t > 224.0) {
      const g = 140 - Math.floor(sat((t - 224) / 0.4) * 50);
      drawText(R, f.grade, W / 2, 140, [g + 40, g, g], { scale: 3, align: "center" });
    }
  },
};
