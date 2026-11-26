// Synthesized effects. Everything is generated at runtime — there are no samples
// except the CD track itself.

export function createSfx(engine) {
  const ctx = engine.ctx;
  const ok = () => ctx && !engine.manual && ctx.state === "running";
  let noiseBuf = null;
  const noise = () => {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  };

  function out(pan = 0, gain = 1, wet = 0) {
    const g = ctx.createGain();
    g.gain.value = gain;
    let node = g;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      node = p;
    }
    node.connect(engine.sfx);
    if (wet) {
      const w = ctx.createGain();
      w.gain.value = wet;
      node.connect(w);
      w.connect(engine.reverb);
    }
    return g;
  }

  function env(param, t, a, peak, d, end = 0.0001) {
    param.setValueAtTime(0.0001, t);
    param.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    param.exponentialRampToValueAtTime(end, t + a + d);
  }

  function osc(type, f, t, dur, dest) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  function noiseSrc(t, dur, dest) {
    const s = ctx.createBufferSource();
    s.buffer = noise();
    s.loop = true;
    s.connect(dest);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
    return s;
  }

  function bp(freq, q, dest) {
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q;
    f.connect(dest);
    return f;
  }

  function lp(freq, dest, q = 0.7) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = freq;
    f.Q.value = q;
    f.connect(dest);
    return f;
  }

  const api = {
    // Pig grunt: buzzy glottal pulse through two formants.
    grunt({ pitch = 1, pan = 0, gain = 0.5, wet = 0.1 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const o = out(pan, gain, wet);
      const a = ctx.createGain();
      env(a.gain, t, 0.02, 1, 0.28);
      const f1 = bp(420 * pitch, 4, a), f2 = bp(1050 * pitch, 6, a);
      const src = ctx.createGain();
      src.connect(f1);
      src.connect(f2);
      a.connect(o);
      const s = osc("sawtooth", 95 * pitch, t, 0.32, src);
      s.frequency.linearRampToValueAtTime(70 * pitch, t + 0.3);
      const lfo = osc("square", 23, t, 0.32, ctx.createGain());
      const lg = ctx.createGain();
      lg.gain.value = 18 * pitch;
      lfo.disconnect();
      lfo.connect(lg);
      lg.connect(s.frequency);
      const n = ctx.createGain();
      n.gain.value = 0.3;
      n.connect(f1);
      noiseSrc(t, 0.3, n);
    },

    snort({ pan = 0, gain = 0.5 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const o = out(pan, gain, 0.05);
      for (const dt of [0, 0.13]) {
        const a = ctx.createGain();
        env(a.gain, t + dt, 0.01, 1, 0.09);
        a.connect(o);
        noiseSrc(t + dt, 0.12, bp(700, 2.5, a));
      }
    },

    // Squeal: high pitched, wobbling, horrible.
    squeal({ pan = 0, gain = 0.35, wet = 0.3, len = 0.7, pitch = 1 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const o = out(pan, gain, wet);
      const a = ctx.createGain();
      a.gain.setValueAtTime(0.0001, t);
      a.gain.exponentialRampToValueAtTime(1, t + 0.05);
      a.gain.setValueAtTime(1, t + len * 0.7);
      a.gain.exponentialRampToValueAtTime(0.0001, t + len);
      a.connect(o);
      const f1 = bp(1600 * pitch, 3, a), f2 = bp(2900 * pitch, 5, a);
      const src = ctx.createGain();
      src.connect(f1);
      src.connect(f2);
      const s = osc("sawtooth", 700 * pitch, t, len, src);
      s.frequency.linearRampToValueAtTime(1150 * pitch, t + len * 0.3);
      s.frequency.linearRampToValueAtTime(820 * pitch, t + len);
      const v = ctx.createOscillator();
      v.frequency.value = 9;
      const vg = ctx.createGain();
      vg.gain.value = 60 * pitch;
      v.connect(vg);
      vg.connect(s.frequency);
      v.start(t);
      v.stop(t + len);
    },

    // Metallic clank (inharmonic partials)
    clank({ pan = 0, gain = 0.4, wet = 0.5, pitch = 1 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const o = out(pan, gain, wet);
      [1, 2.76, 5.4, 8.93, 13.3].forEach((m, i) => {
        const a = ctx.createGain();
        env(a.gain, t, 0.002, 0.5 / (i + 1), 0.4 + 0.5 / (i + 1));
        a.connect(o);
        osc("sine", 180 * pitch * m, t, 1.2, a);
      });
      const a = ctx.createGain();
      env(a.gain, t, 0.001, 0.6, 0.05);
      a.connect(o);
      noiseSrc(t, 0.06, bp(3000, 1, a));
    },

    chain({ pan = 0, gain = 0.25 } = {}) {
      if (!ok()) return;
      const t0 = ctx.currentTime;
      const o = out(pan, gain, 0.3);
      for (let i = 0; i < 7; i += 1) {
        const t = t0 + i * 0.045 + Math.random() * 0.02;
        const a = ctx.createGain();
        env(a.gain, t, 0.001, 0.5, 0.05);
        a.connect(o);
        osc("square", 2200 + Math.random() * 1800, t, 0.06, bp(3500, 3, a));
      }
    },

    zap({ pan = 0, gain = 0.4, len = 0.35 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const o = out(pan, gain, 0.1);
      const a = ctx.createGain();
      a.gain.setValueAtTime(1, t);
      a.gain.setValueAtTime(1, t + len * 0.8);
      a.gain.exponentialRampToValueAtTime(0.0001, t + len);
      a.connect(o);
      const gate = ctx.createGain();
      gate.connect(a);
      osc("square", 60, t, len, gate);
      osc("sawtooth", 120.5, t, len, gate);
      const ng = ctx.createGain();
      ng.gain.value = 0.6;
      ng.connect(gate);
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 2500;
      hp.connect(ng);
      noiseSrc(t, len, hp);
      // random gating
      for (let k = 0; k < len / 0.02; k += 1) gate.gain.setValueAtTime(Math.random() > 0.35 ? 1 : 0.05, t + k * 0.02);
    },

    buzzer({ gain = 0.35 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const o = out(0, gain, 0.1);
      const a = ctx.createGain();
      a.gain.setValueAtTime(0.9, t);
      a.gain.setValueAtTime(0.9, t + 0.55);
      a.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
      a.connect(o);
      const l = lp(1800, a);
      osc("square", 110, t, 0.62, l);
      osc("square", 116.5, t, 0.62, l);
    },

    chime({ gain = 0.3, pitch = 1 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const o = out(0, gain, 0.4);
      [[880, 0], [1318.5, 0.09], [1760, 0.18]].forEach(([f, d]) => {
        const a = ctx.createGain();
        env(a.gain, t + d, 0.005, 0.5, 0.6);
        a.connect(o);
        osc("triangle", f * pitch, t + d, 0.7, a);
      });
    },

    stamp({ gain = 0.6 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const o = out(0, gain, 0.2);
      const a = ctx.createGain();
      env(a.gain, t, 0.002, 1, 0.18);
      a.connect(o);
      const s = osc("sine", 140, t, 0.2, a);
      s.frequency.exponentialRampToValueAtTime(45, t + 0.18);
      const b = ctx.createGain();
      env(b.gain, t, 0.001, 0.5, 0.05);
      b.connect(o);
      noiseSrc(t, 0.06, lp(1500, b));
    },

    step({ pan = 0, gain = 0.3 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const o = out(pan, gain, 0.25);
      const a = ctx.createGain();
      env(a.gain, t, 0.003, 1, 0.12);
      a.connect(o);
      noiseSrc(t, 0.14, lp(420, a, 2));
      const b = ctx.createGain();
      env(b.gain, t + 0.03, 0.002, 0.25, 0.04);
      b.connect(o);
      noiseSrc(t + 0.03, 0.05, bp(2400, 3, b));
    },

    crunch({ gain = 0.35, pan = 0 } = {}) {
      if (!ok()) return;
      const t0 = ctx.currentTime;
      const o = out(pan, gain, 0.05);
      for (let i = 0; i < 4; i += 1) {
        const t = t0 + i * 0.035 + Math.random() * 0.015;
        const a = ctx.createGain();
        env(a.gain, t, 0.001, 0.8, 0.03);
        a.connect(o);
        noiseSrc(t, 0.04, bp(1800 + Math.random() * 1800, 1.5, a));
      }
    },

    beep({ f = 1200, gain = 0.18, len = 0.05 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const o = out(0, gain, 0);
      const a = ctx.createGain();
      a.gain.setValueAtTime(1, t);
      a.gain.setValueAtTime(0, t + len);
      a.connect(o);
      osc("square", f, t, len, a);
    },

    whoosh({ gain = 0.3, len = 0.6, pan = 0 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const o = out(pan, gain, 0.2);
      const a = ctx.createGain();
      env(a.gain, t, len * 0.4, 1, len * 0.6);
      a.connect(o);
      const f = bp(400, 1.5, a);
      f.frequency.setValueAtTime(300, t);
      f.frequency.exponentialRampToValueAtTime(3000, t + len * 0.5);
      f.frequency.exponentialRampToValueAtTime(500, t + len);
      noiseSrc(t, len, f);
    },

    truck({ gain = 0.35, len = 4, pan0 = 1, pan1 = -1 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + len * 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
      if (p.pan) { p.pan.setValueAtTime(pan0, t); p.pan.linearRampToValueAtTime(pan1, t + len); }
      g.connect(p);
      p.connect(engine.sfx);
      const l = lp(380, g, 3);
      const s = osc("sawtooth", 38, t, len, l);
      s.frequency.linearRampToValueAtTime(46, t + len * 0.5);
      s.frequency.linearRampToValueAtTime(34, t + len);
      osc("square", 19, t, len, l);
    },

    horn({ gain = 0.25 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const o = out(0, gain, 0.3);
      for (const f of [154, 196]) {
        const a = ctx.createGain();
        a.gain.setValueAtTime(0.0001, t);
        a.gain.exponentialRampToValueAtTime(0.5, t + 0.03);
        a.gain.setValueAtTime(0.5, t + 0.5);
        a.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        a.connect(o);
        osc("sawtooth", f, t, 0.6, lp(1400, a));
      }
    },

    hum({ gain = 0.12, len = 6, f = 55 } = {}) {
      if (!ok()) return null;
      const t = ctx.currentTime;
      const g = out(0, 0.0001, 0.2);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.8);
      g.gain.setValueAtTime(gain, t + len - 0.8);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      const l = lp(300, g, 4);
      osc("sawtooth", f, t, len, l);
      osc("sawtooth", f * 1.007, t, len, l);
      return g;
    },

    // THE impact. Then silence.
    impact({ gain = 1 } = {}) {
      if (!ok()) return;
      const t = ctx.currentTime;
      const o = out(0, gain, 0.6);
      const a = ctx.createGain();
      env(a.gain, t, 0.002, 1, 0.9);
      a.connect(o);
      const s = osc("sine", 110, t, 1, a);
      s.frequency.exponentialRampToValueAtTime(28, t + 0.6);
      const b = ctx.createGain();
      env(b.gain, t, 0.001, 0.9, 0.35);
      b.connect(o);
      noiseSrc(t, 0.4, lp(2500, b));
      api.clank({ gain: 0.6, wet: 0.9, pitch: 0.45 });
      api.clank({ gain: 0.4, wet: 0.9, pitch: 0.61 });
    },

    // Distant, unseen pigs.
    offscreenPig() {
      const r = Math.random();
      const pan = Math.random() * 2 - 1;
      if (r < 0.5) api.squeal({ pan, gain: 0.08 + Math.random() * 0.08, wet: 0.9, len: 0.4 + Math.random() * 0.6, pitch: 0.8 + Math.random() * 0.5 });
      else api.grunt({ pan, gain: 0.15, wet: 0.7, pitch: 0.8 + Math.random() * 0.4 });
    },

    // Console boot "roar": a big processed grunt with sub rumble.
    bootRoar() {
      if (!ok()) return;
      const t = ctx.currentTime;
      api.grunt({ pitch: 0.55, gain: 0.9, wet: 0.6 });
      setTimeout(() => api.grunt({ pitch: 0.48, gain: 0.7, wet: 0.7 }), 260);
      const o = out(0, 0.6, 0.5);
      const a = ctx.createGain();
      env(a.gain, t, 0.05, 1, 1.6);
      a.connect(o);
      const s = osc("sine", 52, t, 1.8, a);
      s.frequency.exponentialRampToValueAtTime(31, t + 1.7);
    },
  };
  return api;
}
