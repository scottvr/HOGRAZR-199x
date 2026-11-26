// Frank Farmer's voice. The Jaguar CD build reportedly streamed him off the disc;
// we use whatever speech synthesizer the browser has, slowed and tired.
// Subtitles are always shown (the ones from the cart's "CLOSED CAPTION" option).

export function createVoice(engine, { enabled = true } = {}) {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
  let voice = null;
  const prefer = ["Fred", "Ralph", "Bruce", "Albert", "Junior", "Daniel", "Alex", "Google US English", "Microsoft David"];

  function pickVoice() {
    if (!synth) return;
    const vs = synth.getVoices() || [];
    if (!vs.length) return;
    for (const name of prefer) {
      const v = vs.find((x) => x.name.startsWith(name));
      if (v) { voice = v; return; }
    }
    voice = vs.find((v) => /en[-_]US/i.test(v.lang)) || vs[0];
  }
  if (synth) {
    pickVoice();
    if (synth.addEventListener) synth.addEventListener("voiceschanged", pickVoice);
  }

  const state = { line: "", until: 0, speaker: "" };

  return {
    state,
    // show subtitle and speak. `t` = current game wall time (for subtitle expiry)
    say(text, { now, speaker = "", pitch = 0.55, rate = 0.78, hold = 2.8, duck = 0.55, subtitle = true } = {}) {
      state.line = subtitle ? text : "";
      state.speaker = speaker;
      state.until = (now ?? performance.now() / 1000) + hold;
      if (!enabled || !synth || engine.manual) return;
      try {
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text.toLowerCase());
        if (voice) u.voice = voice;
        u.pitch = pitch;
        u.rate = rate;
        u.volume = 1;
        // keep a reference (Chrome can drop events for unreferenced utterances) and never
        // trust onend alone to lift the duck
        state.utter = u;
        const release = () => engine.setDuck(1, 0.3);
        u.onstart = () => engine.setDuck(duck, 0.08);
        u.onend = release;
        u.onerror = release;
        clearTimeout(state.duckTimer);
        state.duckTimer = setTimeout(release, (hold + 1.5) * 1000);
        synth.speak(u);
      } catch {
        /* speech is optional */
      }
    },
    current(now) {
      return now < state.until && state.line ? state : null;
    },
    cancel() {
      state.until = 0;
      if (synth) synth.cancel();
      engine.setDuck(1, 0.2);
    },
  };
}
