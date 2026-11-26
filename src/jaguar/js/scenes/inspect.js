// STAGE 6 — INSPECTION. The beat stops. A flashlight. Boots at the edge of the
// light. A gloved hand checks the back fat. Hold still. (Nobody tells you that.)
import { translation, chain, rotY, rotX, scaling, clamp, sat, ramp, smooth } from "../gfx/math3d.js";
import { drawHog } from "../gfx/models.js";
import { fromCanvas } from "../gfx/textures.js";
import { newHog, driveHog, hogParams, drawText, W, H, rgb } from "./common.js";
import { fillTri2D } from "./farm.js";

let hog, beam, lastMoveWarn, gloveDone, mouthDone, said, still;

export default {
  hud: true,
  enter(game, t) {
    hog = newHog(0, 0, -Math.PI / 2 + 0.3);
    beam = { x: 2.5, z: 1.5 };
    lastMoveWarn = -9;
    gloveDone = false;
    mouthDone = false;
    said = {};
    still = 0;
    game.audio.setLowpass(2400, 1.2, 0.3);
  },
  exit(game) {
    game.audio.setLowpass(20000);
  },
  update(game, dt, t) {
    const { sfx, input } = game;
    driveHog(hog, input, dt, { speed: 1.2, bounds: [-3, -2, 3, 2] });
    const moving = hog.moving > 0.2;
    // the beam drifts lazily, but snaps to you if you move
    const k = moving ? 6 : 0.6;
    const wx = moving ? hog.x : hog.x + Math.sin(game.wall * 0.7) * 1.2;
    beam.x += (wx - beam.x) * Math.min(1, dt * k);
    beam.z += (hog.z - beam.z) * Math.min(1, dt * k);
    if (moving) {
      still = 0;
      if (game.wall - lastMoveWarn > 2.5) {
        lastMoveWarn = game.wall;
        game.addCompliance(-3);
        game.say(game.rng.pick(["Easy.", "Hold still.", "Don't."]), { hold: 1.5 });
        sfx.step({ gain: 0.3 });
      }
    } else {
      still += dt;
      if (still > 1) game.addCompliance(dt * 1.2);
    }
    // glove comes down at ~179.5 and checks the back
    if (!gloveDone && t > 180.6) {
      gloveDone = true;
      sfx.snort({ gain: 0.5 });
      sfx.squeal({ gain: 0.12, len: 0.25, pitch: 1.4 });
    }
    if (!mouthDone && t > 184.2) {
      mouthDone = true;
      game.mouth(1);
    }
    if (!said.a && t > 183) { said.a = true; game.say("Mm.", { hold: 1.2 }); }
    hog.tremble = Math.max(hog.tremble, 1.3);
    if (Math.floor(game.wall * 1.4) !== Math.floor((game.wall - dt) * 1.4)) sfx.step({ gain: 0.08, pan: 0.6 });
  },
  render(game, t) {
    const { R, M, S, T } = game;
    const black = t > 186.5 && t < 187.4;
    R.clear(rgb(0, 0, 0));
    R.ambient = [0.015, 0.012, 0.02];
    R.sun = { dir: [0, 1, 0], color: [0, 0, 0] };
    R.fogNear = 4;
    R.fogFar = 14;
    R.fogColor = [0, 0, 0];
    const lightPos = { x: beam.x - 0.6, y: 5.5, z: beam.z - 2.8 };
    const dir = [beam.x - lightPos.x, -lightPos.y, beam.z - lightPos.z];
    const dl = Math.hypot(...dir);
    R.lights = black ? [] : [{ ...lightPos, r: 2.2, g: 2.1, b: 1.8, range: 12, dir: dir.map((v) => v / dl), cosInner: 0.975, cosOuter: 0.925 }];
    const yaw = game.lookAwayYaw();
    R.lookAt(Math.sin(yaw) * -4.4, 2.6, -Math.cos(yaw) * 4.4, 0, 0.6, 0.4, game.shakeRoll());
    game.applyShake();
    // floor: subdivided so the spotlight has vertices to land on
    for (let x = -4; x <= 4; x += 1) for (let z = -3; z <= 4; z += 1) {
      R.drawMesh(M.unitBox, chain(translation(x, -0.05, z), scaling(1, 0.1, 1)), { texture: T.concrete });
    }
    drawHog(R, M, hogParams(game, hog));
    // the glove
    if (t > 178.8 && t < 183.2) {
      const d = t < 180.6 ? smooth(ramp(t, 178.8, 180.6)) : 1 - smooth(ramp(t, 181.8, 183.2));
      const fx = Math.sin(hog.yaw), fz = Math.cos(hog.yaw);
      const gx = hog.x - fx * 0.1, gz = hog.z - fz * 0.1;
      const gy = 0.64 + 0.42 * game.fat() + (1 - d) * 3;
      R.drawMesh(M.glove, chain(translation(gx, gy, gz), rotY(hog.yaw + Math.PI), rotX(0.5), scaling(0.9)), { lightScale: 1.2 });
      if (t > 180.6 && t < 181.8) {
        hog.tremble = 3;
        const bf = (0.4 + (game.G.mass / 240) * 1.4).toFixed(1);
        drawText(R, `BACKFAT ${bf} IN`, W / 2, 40, [255, 230, 200], { align: "center", outline: [0, 0, 0] });
      }
    }
    // visible cone of the flashlight (additive)
    if (!black) {
      const top = R.project(lightPos.x, lightPos.y, lightPos.z) || [140, -40];
      const a = R.project(beam.x - 1.2, 0, beam.z), b = R.project(beam.x + 1.2, 0, beam.z);
      if (a && b) fillTri2D(R, top[0], top[1], a[0], a[1], b[0], b[1], 22, 22, 18, 240);
      const sp = R.project(beam.x, 0.02, beam.z);
      if (sp) R.glow(sp[0], sp[1], 40, 26, 24, 18, 2);
      // the boots, standing at the edge of the light
      R.sprite(S.boots, beam.x - 0.4, 0, beam.z + 2.2, 1.3, { fog: true });
      R.sprite(S.apron, beam.x - 0.4, 1.3, beam.z + 2.3, 1.3, { fog: true, tint: [0.6, 0.6, 0.6] });
    }
  },
};
