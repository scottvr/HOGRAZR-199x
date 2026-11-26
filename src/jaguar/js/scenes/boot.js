// Console power-on. The development cart replaces whatever logo the retail
// boot ROM would have shown with its own: a pink cube that turns out to be a snout.
import { chain, translation, rotX, rotY, rotZ, scaling, sat, smooth, ramp } from "../gfx/math3d.js";
import { drawText, chrome, W, H, rgb } from "./common.js";

let start = 0;
let roared = false;
let stamped = false;

export default {
  enter(game) {
    start = game.wall;
    roared = false;
    stamped = false;
  },
  age(game) {
    return game.wall - start;
  },
  update(game) {
    const a = game.wall - start;
    if (a > 1.05 && !roared) {
      roared = true;
      game.sfx.bootRoar();
    }
    if (a > 2.9 && !stamped) {
      stamped = true;
      game.sfx.stamp({ gain: 0.5 });
    }
    return a > 8.2;
  },
  render(game) {
    const { R, M } = game;
    const a = game.wall - start;
    R.clear(rgb(0, 0, 0));
    if (a < 5.2) {
      // red floor glow
      R.gradient(130, 240, [[0, [0, 0, 0]], [1, [70, 0, 18]]]);
      R.fogNear = 50;
      R.fogFar = 100;
      R.fogColor = [0, 0, 0];
      R.ambient = [0.25, 0.18, 0.22];
      R.sun = { dir: [0.5, 0.6, -0.6], color: [1.1, 0.95, 0.95] };
      R.lights = [];
      R.lookAt(0, 0.2, -7, 0, 0.3, 0);
      const k = smooth(sat((a - 0.2) / 2.4));
      const z = 30 * (1 - k);
      const spin = (1 - k) * 9;
      const m = chain(
        translation(0, 0.4 + Math.sin(a * 2) * 0.04 * k, z),
        rotY(spin * 1.3 + Math.PI),
        rotX(spin * 0.7),
        rotZ(spin * 0.4),
        scaling(1.05),
      );
      R.drawMesh(M.cube, m);
      if (a > 2.4) {
        const g = sat((a - 2.4) / 0.3);
        R.glow(160, 112, 120 * g, 60 * g, 10 * g, 30 * g, 2);
      }
      // wordmark
      if (a > 2.9) {
        const word = "FARMWARE";
        const n = Math.min(word.length, Math.floor((a - 2.9) * 22));
        drawText(R, word.slice(0, n), W / 2, 168, chrome([255, 255, 255], [255, 140, 170], [110, 20, 50]), {
          scale: 3, align: "center", shadow: [40, 0, 10],
        });
      }
      if (a > 3.4) {
        drawText(R, "64-BIT", W / 2 + 100, 60, [255, 210, 60], { scale: 2, align: "center", shadow: [80, 20, 0] });
      }
      if (a > 3.8) drawText(R, "INTERACTIVE PROCESS SYSTEM", W / 2, 198, [200, 160, 180], { align: "center" });
      if (game.G.process > 1 && a > 4.2) {
        drawText(R, `PROCESS ${String(game.G.process).padStart(4, "0")}`, W / 2, 214, [140, 100, 110], { align: "center" });
      }
      if (a > 4.6) R.fade(0, 0, 0, ramp(a, 4.6, 5.2));
    } else {
      // dev cart legal screen
      const f = Math.min(ramp(a, 5.3, 5.6), 1 - ramp(a, 7.7, 8.2));
      const c = [200 * f, 200 * f, 210 * f].map((v) => v | 0);
      drawText(R, "HOGRAZOR (FATBACK64)", W / 2, 70, c, { scale: 2, align: "center" });
      drawText(R, "JAGUAR CD PROTOTYPE  BUILD 0.9.4", W / 2, 100, c, { align: "center" });
      drawText(R, "NOT FOR RESALE", W / 2, 116, c, { align: "center" });
      drawText(R, "PROPERTY OF FARMWARE TOOLS", W / 2, 132, c, { align: "center" });
      drawText(R, "STOCKTON, IOWA", W / 2, 144, c, { align: "center" });
      drawText(R, "DO NOT REMOVE FROM FACILITY", W / 2, 176, [180 * f, 40 * f, 40 * f].map((v) => v | 0), { align: "center" });
    }
  },
};
