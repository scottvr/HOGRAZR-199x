// STAGE 1 — HOLDING PEN / INTAKE. Bass only, no drums yet.
// Walk to the red post to be tagged. You will be tagged either way.
import { trs, translation, chain, rotY, scaling, ramp, sat, clamp } from "../gfx/math3d.js";
import { drawHog } from "../gfx/models.js";
import { drawFarm, setFarmLighting, MORNING } from "./farm.js";
import { newHog, driveHog, hogParams, chaseCam, drawText, W, H, rgb } from "./common.js";

const TAG_POST = { x: 6.2, z: -3.5 };
let hog, cam, frozenAt, tagProgress, guest, prompted, vertigo;

export default {
  hud: true,
  enter(game, t) {
    hog = newHog(-4, -2, 0.6);
    cam = {};
    tagProgress = 0;
    prompted = false;
    guest = { x: 10.5, z: 2, yaw: -Math.PI / 2, gone: false };
    vertigo = 0;
    game.G.tagged = game.G.tagged && t > 12;
  },
  update(game, dt, t) {
    const silent = t > 33.45 && t < 35.4; // the song stops. so does everything else.
    driveHog(hog, game.input, silent ? 0 : dt, { speed: 3, camYaw: 0.15, bounds: [-7.3, -5.3, 7.3, 5.3], frozen: silent });
    if (silent) hog.tremble = 1.4;
    // tagging station
    const d = Math.hypot(hog.x - TAG_POST.x, hog.z - TAG_POST.z);
    if (!game.G.tagged) {
      if (d < 1.6) {
        tagProgress += dt * (game.input.held.a ? 2.5 : 0.8);
        if (tagProgress > 1) tagIt(game, false);
      } else tagProgress = Math.max(0, tagProgress - dt);
      if (t > 44.3) tagIt(game, true);
    }
    if (game.takeEvent("comply")) hog.headDip = 0.8;
    // vertigo zoom on "HOGRAZOR"
    vertigo = t > 30.2 && t < 33.3 ? Math.sin(((t - 30.2) / 3.1) * Math.PI) : 0;
    // the guest (a darker hog) at 38-44: appears at the fence, stares, leaves
    if (t > 42 && t < 44.5) guest.x += dt * 4;
    if (t > 41 && t < 41.05) game.sfx.grunt({ pitch: 0.7, gain: 0.4, pan: 0.8 });
    if (Math.floor(t * 4) % 23 === 0 && game.rng() < 0.02) game.sfx.offscreenPig();
  },
  render(game, t) {
    const { R, M, T } = game;
    const silent = t > 33.45 && t < 35.4;
    setFarmLighting(R, { dusk: false });
    R.fov = 1.15 + vertigo * 0.5;
    const dist = 6 - vertigo * 3.2;
    chaseCam(game, cam, hog, { dist, height: 3.2 - vertigo * 1.2, look: 0.6, yaw: 0.15 });
    R.clear(rgb(0, 0, 0));
    drawFarm(game, { pen: "small", skyStops: MORNING, sunY: 20 });
    // tag post
    R.drawMesh(M.unitBox, chain(translation(TAG_POST.x, 0.9, TAG_POST.z), scaling(0.25, 1.8, 0.25)), { tint: [0.75, 0.12, 0.08] });
    R.drawMesh(M.unitBox, chain(translation(TAG_POST.x - 0.3, 1.6, TAG_POST.z), scaling(0.6, 0.18, 0.18)), { tint: [0.7, 0.7, 0.72] });
    // the guest
    if (t > 38 && t < 44.6) {
      drawHog(R, M, { x: guest.x, y: 0, z: guest.z, yaw: t < 42 ? -Math.PI / 2 : Math.PI / 2, t: game.wall, moving: t > 42 ? 1 : 0, walk: game.wall * 8, fat: 1.3, tint: [0.42, 0.3, 0.26], tremble: 0 });
    }
    drawHog(R, M, hogParams(game, hog));
    R.fov = 1.15;
    // tag post label + prompt
    const p = R.project(TAG_POST.x, 2.3, TAG_POST.z);
    if (p && !game.G.tagged) {
      drawText(R, "TAG", p[0], p[1] - 4, [255, 230, 120], { align: "center", outline: [80, 0, 0] });
      if (tagProgress > 0) {
        R.fillRect(p[0] - 15, p[1] + 6, 30, 4, rgb(0, 0, 0));
        R.fillRect(p[0] - 15, p[1] + 6, 30 * sat(tagProgress), 4, rgb(255, 210, 80));
      }
    }
    if (silent) {
      // sepia freeze: the only thing still moving is the hog's trembling
      const c = R.color;
      for (let i = 0; i < c.length; i += 1) {
        const v = c[i];
        const l = ((v & 255) * 0.3 + ((v >>> 8) & 255) * 0.59 + ((v >>> 16) & 255) * 0.11) | 0;
        c[i] = (0xff000000 | (((l * 0.7) | 0) << 16) | (((l * 0.88) | 0) << 8) | l) >>> 0;
      }
    }
  },
};

function tagIt(game, automatic) {
  game.G.tagged = true;
  game.sfx.clank({ gain: 0.35, wet: 0.2, pitch: 2.4 });
  game.sfx.squeal({ gain: 0.2, len: 0.35 });
  game.flash(255, 240, 200, 0.6, 5);
  game.addCompliance(automatic ? -4 : 8);
  game.showStamp(automatic ? `TAGGED #${String(game.G.tag).padStart(4, "0")}` : `#${String(game.G.tag).padStart(4, "0")} OK`, automatic ? [220, 40, 30] : [255, 220, 90], 1.8);
}
