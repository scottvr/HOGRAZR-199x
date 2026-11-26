# HOGRAZOR (FATBACK) — Atari Jaguar CD prototype, build 0.9.4

> It came in a long box with no art. A gold CD-R with *HOGRAZOR* written on it in marker,
> a dev-station EPROM board, and a keypad overlay — the only printed thing in the box —
> with four of its twelve labels scratched, smudged, or torn off.
>
> It is obviously the same game. It is obviously not the same game. Someone at
> Farmware Tools had a Jaguar development kit, a CD burner, and a great deal of time.

Play it: `src/jaguar/` → served at **`/HOGRAZR-199x/jaguar/`** (the 386 shareware version
is still at `/HOGRAZR-199x/`).

---

## The design: what a "state of the art" 1995 Jaguar port of this would be

The shareware floppy was a 320×200 Mode X time-trial with a 22 kHz mono copy of the song.
The Jaguar version is what happens when the same people get a 64-bit console, a CD drive,
and no adult supervision.

### Looks

| Jaguar-era technique | How HOGRAZOR uses it |
| --- | --- |
| Gouraud-shaded polygons (Cybermorph / Iron Soldier era) | Everything in 3D: the farm, the hog, the hooks, the classroom. Smooth-shaded low-poly hog with "too many animation frames" (procedural gait, blinking, and the trembling). |
| Affine texture mapping, no perspective correction | Barn planks, mud, tile, steel, conveyor belts — and the swimming/warping that came with it. |
| Depth-cueing fog | Hills melt into the haze; the FATBACK corridor fogs to black and then to **white**. |
| Object Processor scaled sprites | Frank's boots, the apron, pellets, sparks, the housewife, the meat packages. |
| 16-bit colour | Every frame is quantised to RGB565 before scan-out. You get the banding. |
| Jaguar CD "full motion video" | The CLASSROOM is presented as a 12 fps, block-compressed, sepia "educational filmstrip" in a window. It is actually rendered live, then crushed. |
| Light-synth / "virtual light machine" style visuals | FEEDTIME's sky grows analyser-driven light rays that pulse with the bass. |
| Composite video on a CRT | WebGL CRT pass: scanlines, chroma bleed, curvature, vignette. |
| Running at "about 30" | The game renders at 30 fps on purpose. |

### Sounds

* **The song is the clock.** The game plays the CD-quality stereo mix (the floppy only had
  the degraded mono one) and the song position *is* the game timeline — the 3:46 track
  still determines when you are "finished". Stage changes are locked to the actual track
  (verified against the mix: drums enter ~45.5 s, dead silence 33.5–35.4 s, the 114.5 s
  dropout, the beat stopping at ~175.3 s and returning at ~189 s, last sample ends ~226.85 s).
* **The DSP plays with the track.** Live filters, overdrive, reverb sends, a stutter that
  re-loops the last fraction of a second of the song ("M-M-M-MORE MONEY"), echo on the big
  reverberant "HOGRAZOR", the picture mirrored while the narration runs backwards.
* **FATBACK slows the song.** In the corridor the track sags toward lower speed and pitch on
  its own; hold back and the DSP drags it to half speed (distorted, low-passed). Walk and it
  recovers. Either way the last stretch snaps back to full speed for the final lines.
* **Everything else is synthesized**: grunts and squeals (formant-filtered oscillators),
  inharmonic metal clanks, chains, electric prods, the buzzer, the stamp, boot thuds, the
  truck. The weigh-line machinery clanks *on the beat* — the lore says the music and the
  machinery eventually became indistinguishable.
* **Frank speaks.** Through the browser's speech synthesizer, slowed and tired, with the
  music ducking under him. He sounds like someone at the end of a very long shift.

### Gameplay — the stages, on the song's clock

| Song time | Stage | What happens |
| --- | --- | --- |
| power-on | **Boot** | The console's logo is replaced by a spinning pink cube that turns out to be a snout. The boot "roar" is a processed grunt. Then a dev-cart legal screen. |
| 0:00–0:11 | **Title** | *Nobody remembers it correctly*: odd-numbered runs get a 3D sunrise flyover of the farm, even-numbered runs get a black screen and a squeal — and each flashes single frames of the other. Voxel-extruded chrome logo. `FRANK FARMER   MAKE THE FARMER HAPPY`. Never fully fades in. |
| 0:11–0:45 | **1 · Holding Pen** | Third-person 3D. Walk to the red post to be ear-tagged (hold A to hurry). You'll be tagged either way. When the song goes silent at 0:33, everything freezes sepia except the hog, which keeps trembling. A darker hog appears at the fence for "MEAT TYPE HOGS". |
| 0:45–1:50 | **2 · Feedtime** | Eat. Troughs fall out of the sky wherever they like. Every bite makes you visibly bigger. Baby pigs run in a circle for "fed and cared for". The truck goes by at 1:30 dropping piglets (B honks). "Cut cut cuts" — the camera hard-cuts on the beat. Not enough weight? **LOW QUALITY**, buzzer, static. The game continues either way. |
| 1:50–2:15 | **3 · Weigh Line** | A scale in the dark. Hooks crawl along an overhead rail. Frank's boots pace the top edge of the screen (they stop if you squeal). The gates are closed. "Look them over": a flashlight and a slow orbit. The lights go out at the dropout and you can only see the hog's little white eyes. The scale locks: **EXCELLENT MARBLING** or **SUBSTANDARD COMPOSITION**. |
| 2:15–2:45 | **4 · Classroom** | FMV filmstrip. Smiling cartoon livestock at desks; your hog at the front, answering with its snout on the **numeric keypad**. *WHAT IS YOUR PURPOSE?* (the only correct answer is YIELD). *EVERYONE IN THE MEAT INDUSTRY IS:* The pointer stick enters and marks you. If you don't answer, the pointer answers for you. |
| 2:35–2:45 | | "Let's follow this young lady": the film cuts to a supermarket. *WHICH WILL SHE CHOOSE?* It doesn't matter what you press. She chooses the package with your tag number on it. |
| 2:45–2:55 | **5 · Runway** | Double-time guitar. The chute folds into a tube and you run down it, LEFT/RIGHT around the wall, dodging electric prods. Getting prodded *raises* compliance. |
| 2:55–3:09 | **6 · Inspection** | The beat stops. Darkness, a flashlight, boots and an apron hem at the edge of the light. A yellow-gloved hand checks your back fat. Move and he notices. Nobody tells you to hold still. |
| 3:09–3:13 | **FATBACK** | Just that word, centered. No instructions. |
| 3:13–3:40 | | A dark tiled corridor toward a rectangle of white light. LIVE WEIGHT / USABLE YIELD / LOSS PERCENTAGE / COMPLIANCE SCORE scroll overhead. Other pigs rush past and slam into the gates. The fog turns from black to white. Frank: *"C'mon now." "Don't make this difficult." "Make the farmer happy."* |
| 3:40–3:47 | **Whiteout** | Final numbers in grey on white, a grade. The music clips into static. One mechanical impact. Silence. |
| after | **C:\HOGRAZR>** | A game console has nowhere to exit to. This one exits anyway — to the dev station's DOS prompt it was evidently built to run attached to. |

### The keypad overlay

The Jaguar controller has a 12-key keypad that games labelled with slide-in overlays. This
one is shown beside the screen (and clickable):

| Key | Label | Does |
| --- | --- | --- |
| 1 | SQUEAL | Squeal. Costs compliance. Frank notices (boots stop; "Hush."). |
| 2 | COMPLY | Lower your head. Gains a little compliance. |
| 3 | ROOT | Snout around. In FEEDTIME you sometimes find something. |
| 4 | *(smudged)* | Toggles a hidden developer readout (time, DSP rate, fps, seed…). |
| 5 | TREMBLE | Tremble harder. That's all. |
| 6 | *(torn off)* | Something in the video hardware goes wrong. |
| 7 | LOOK AWAY | The camera turns away. It continues anyway. |
| 8, 9 | *(blank)* | Beep. |
| 0 | FRANK | He answers. |
| ✱ | *(scratched)* | — |
| # | REGISTER | Unregistered prototype. Send $8.00. |
| ✱ + # | | The Jaguar's reset combo. **CANNOT RESET.** |

In the classroom, 1–4 answer A–D.

### Things that are cursed on purpose (probably)

* **EEPROM.** The cart's save chip (localStorage here) is written exactly once per run, at
  the end, and never erased. It counts processes. Your tag number changes each time. The
  title variant alternates. Second time through, Frank says *"You again."* At the prompt,
  `EEPROM` shows the hex dump — the last 16 bytes aren't blank and nobody knows why.
* **The mouth.** Two scene transitions per run (chosen at random) flash one frame of a
  digitized mouth smiling too wide. Also once during the inspection. Was it intentional,
  or was it disc corruption? `TYPE MOUTH.RAW` at the prompt: *FILE NOT FOUND*.
* **Hardware glitches**: object-list corruption (a strip repeated down the screen), tearing,
  blitter garbage, CRY colour-channel faults. They get more frequent as the process goes on.
* **Pause works.** *THE LINE IS HOLDING.*
* **At the prompt**: try `DIR`, `TYPE README.TXT`, `TYPE YIELD.TBL` (every run you've done),
  `TYPE FRANK.WAV`, `EEPROM`, `REGISTER`, `EXIT`, `DEL`, `RUN`.

---

## Controls

| Jaguar | Keyboard | Gamepad |
| --- | --- | --- |
| D-pad | Arrows / WASD | D-pad / left stick |
| A / B / C | Z / X (or Space) / C | A / B,X / Y |
| PAUSE | Enter or P | Start |
| OPTION | O or Tab (toggles closed captions) | Select |
| Keypad 0–9 | Number row / numpad | (L/R shoulder = 1/4) |
| Keypad ✱ / # | `-` / `=` (or numpad ✱ / +) | — |
| — | M mute, `[` `]` volume | — |

## Running it

```sh
cd src
npm install
npm run dev          # → http://localhost:5173/HOGRAZR-199x/jaguar/
npm run build        # builds BOTH versions into ../docs (GitHub Pages)
```

## How it's built

No engine, no dependencies beyond Vite. Everything in `src/jaguar/js/`:

* `gfx/renderer.js` — the software "Tom": 320×240 framebuffer, 1/z depth buffer, Gouraud,
  affine textures, per-vertex fog and point/spot lights, near-plane clipping, sprites, lines.
* `gfx/present.js` — RGB565 quantise + WebGL CRT shader (falls back to plain scaling).
* `gfx/mesh.js`, `gfx/models.js` — mesh builder and every model (the hog, the farm, the
  kill floor, the classroom, voxel-extruded text). `gfx/textures.js` — procedural textures
  and canvas-drawn, "digitized" sprites. `gfx/font.js` — hand-keyed 5×7 bitmap font.
* `audio/engine.js` — the software "Jerry": the CD track as an AudioBuffer; the song
  position is the master clock (re-anchored on every rate change); filters, drive,
  reverb, stutter, reversed grabs, analyser. `audio/sfx.js` — synthesized effects.
  `audio/voice.js` — Frank.
* `timeline.js` — scene boundaries and closed captions on the song clock.
* `scenes/*.js` — one module per stage, plus `terminal.js` (the prompt).
* `main.js` — boot → song → impact → prompt; scene switching (each scene's update/render
  is wrapped so an exception becomes a "glitch" instead of a freeze), post FX, keypad
  actions, pause, EEPROM write.

### Debug URL parameters

`?t=SECONDS` start at a song position · `?seed=N` deterministic run · `?glitch=0` no random
glitches · `?noaudio=1` manual clock, no sound · `?speed=N` (with noaudio) fast-forward ·
`?autoplay=1` autopilot inputs · `?skipboot=1` · `?crt=0` · `?voice=0` · `?nocard=1` ·
`?process=N` pretend this is run N · `?debug=1` (same as keypad 4).
