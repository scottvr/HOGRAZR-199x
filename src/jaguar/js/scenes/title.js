// Title. Nobody remembers it correctly, and the cart makes sure of that:
// odd processes get the sunrise, even ones get the black screen, and each
// shows a frame or two of the other.
import { chain, translation, rotY, rotX, scaling, ramp, smooth, sat } from "../gfx/math3d.js";
import { buildVoxelText } from "../gfx/models.js";
import { drawFarm, setFarmLighting } from "./farm.js";
import { drawText, PALE_PINK, W, H, rgb } from "./common.js";

let logo = null;
let flickers = [];
let squealed = false;
let stabbed = false;

function getLogo() {
  if (!logo) {
    const rows = [[255, 236, 244], [255, 200, 220], [255, 150, 190], [240, 110, 160], [200, 70, 130], [160, 40, 100], [110, 20, 70]];
    logo = buildVoxelText("HOGRAZOR", (r) => rows[r], 2.2);
  }
  return logo;
}

function drawLogo(game, t, dim = 1) {
  const { R } = game;
  R.clearDepth();
  const saved = { ...R.cam };
  const savedFog = [R.fogNear, R.fogFar];
  R.fogNear = 500;
  R.fogFar = 900;
  R.lookAt(0, 0, -60, 0, 0, 0);
  const sw = Math.sin(t * 0.9) * 0.35;
  const intro = smooth(sat((t - 0.6) / 3));
  const m = chain(translation(0, 9 + (1 - intro) * 30, 0), rotY(sw), rotX(-0.18 + Math.sin(t * 1.3) * 0.05), scaling(1.15));
  const saveSun = R.sun, saveAmb = R.ambient;
  R.sun = { dir: [Math.sin(t * 1.7) * 0.6, 0.5, -0.8], color: [0.9 * dim, 0.85 * dim, 0.9 * dim] };
  R.ambient = [0.45 * dim, 0.4 * dim, 0.45 * dim];
  R.drawMesh(getLogo(), m);
  R.sun = saveSun;
  R.ambient = saveAmb;
  R.setCamera(saved);
  [R.fogNear, R.fogFar] = savedFog;
  // specular sweep
  const sweep = ((t * 0.45) % 1.6) - 0.3;
  if (sweep > 0 && sweep < 1) R.glow(40 + sweep * 240, 62, 26, 90, 70, 90, 3);
}

function variantFor(game) {
  return game.G.process % 2 === 1 ? "sunrise" : "black";
}

export default {
  hud: false,
  enter(game) {
    getLogo();
    const r = game.rng;
    flickers = [1.5 + r() * 2, 4 + r() * 3, 7 + r() * 3];
    squealed = false;
    stabbed = false;
  },
  noCaptions() {
    return true;
  },
  update(game, dt, t) {
    if (!squealed && t > 1.0 && variantFor(game) === "black") {
      squealed = true;
      game.sfx.squeal({ gain: 0.18, wet: 0.8, len: 0.9 });
    }
    if (!stabbed && t > 10.45) {
      stabbed = true;
      game.flash(255, 255, 255, 0.9, 5);
      game.shakeIt(1);
    }
  },
  render(game, t) {
    const { R } = game;
    let v = variantFor(game);
    const fl = flickers.some((f) => t >= f && t < f + 1 / 30);
    if (fl) v = v === "sunrise" ? "black" : "sunrise";
    if (v === "sunrise") {
      setFarmLighting(R);
      const k = smooth(sat(t / 11));
      const ex = -18 + 18 * k, ey = 10 - 5 * k, ez = -42 + 26 * k;
      R.lookAt(ex, ey, ez, 0, 3.5, 18);
      R.clear(rgb(0, 0, 0));
      drawFarm(game, { pen: "small", sunY: 2 + t * 1.6 });
      drawLogo(game, t, 1);
      drawText(R, "FRANK FARMER   MAKE THE FARMER HAPPY", W / 2, 150, PALE_PINK, { align: "center", outline: [70, 20, 40] });
    } else {
      R.clear(rgb(0, 0, 0));
      R.lookAt(0, 0, -10, 0, 0, 0);
      drawLogo(game, t, 0.55);
      drawText(R, "FRANK FARMER   MAKE THE FARMER HAPPY", W / 2, 150, [230, 170, 186], { align: "center" });
    }
    drawText(R, "(C) 1995 FARMWARE TOOLS", W / 2, 206, [170, 160, 160], { align: "center" });
    drawText(R, "PROTOTYPE - NOT FOR RESALE", W / 2, 216, [120, 110, 120], { align: "center" });
    // the screen never quite finishes fading in
    R.fade(0, 0, 0, 1 - ramp(t, 0.2, 3.2) * 0.94);
  },
};
