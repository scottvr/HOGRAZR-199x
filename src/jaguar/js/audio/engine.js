// "JERRY" — stand-in for the Jaguar's DSP. Plays the CD audio track from an AudioBuffer
// so the game can bend it: rate (tape-speed) changes, buffer stutters, reversed grabs,
// filters and drive. The song position IS the game clock.

function makeImpulse(ctx, seconds = 2.4, decay = 2.6) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i += 1) {
      const t = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < 300 ? i / 300 : 1);
    }
  }
  return buf;
}

function driveCurve(amount) {
  const n = 1024;
  const curve = new Float32Array(n);
  const k = amount * 60 + 1;
  for (let i = 0; i < n; i += 1) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x)) * 0.8;
  }
  return curve;
}

export class AudioEngine {
  constructor({ manual = false, speed = 1 } = {}) {
    this.manual = manual;
    this.speed = speed; // manual clock multiplier (tests)
    this.buffer = null;
    this.source = null;
    this.rate = 1;
    this.anchorCtx = 0;
    this.anchorPos = 0;
    this.manualPos = 0;
    this.playing = false;
    this.paused = false;
    this.duration = 227;
    this.ctx = null;
    if (!manual) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC({ latencyHint: "interactive" });
      else this.manual = true;
    }
    if (this.ctx) this._buildGraph();
  }

  _buildGraph() {
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = 0.9;
    this.limiter = c.createDynamicsCompressor();
    this.limiter.threshold.value = -6;
    this.limiter.ratio.value = 8;
    this.master.connect(this.limiter);
    this.limiter.connect(c.destination);

    // music chain
    this.musicIn = c.createGain();
    this.lowpass = c.createBiquadFilter();
    this.lowpass.type = "lowpass";
    this.lowpass.frequency.value = 20000;
    this.lowpass.Q.value = 0.9;
    this.highpass = c.createBiquadFilter();
    this.highpass.type = "highpass";
    this.highpass.frequency.value = 10;
    this.shaper = c.createWaveShaper();
    this.shaper.curve = driveCurve(0.4);
    this.dry = c.createGain();
    this.wet = c.createGain();
    this.wet.gain.value = 0;
    this.panner = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    this.musicGain = c.createGain();
    this.musicGain.gain.value = 1;
    this.duck = c.createGain();

    this.musicIn.connect(this.lowpass);
    this.lowpass.connect(this.highpass);
    this.highpass.connect(this.dry);
    this.highpass.connect(this.shaper);
    this.shaper.connect(this.wet);
    this.dry.connect(this.panner);
    this.wet.connect(this.panner);
    this.panner.connect(this.duck);
    this.duck.connect(this.musicGain);
    this.musicGain.connect(this.master);

    this.analyser = c.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.5;
    this.musicGain.connect(this.analyser);
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    this.wave = new Uint8Array(this.analyser.fftSize);

    // shared reverb
    this.reverb = c.createConvolver();
    this.reverb.buffer = makeImpulse(c);
    this.reverbOut = c.createGain();
    this.reverbOut.gain.value = 0.8;
    this.reverb.connect(this.reverbOut);
    this.reverbOut.connect(this.master);
    this.musicSend = c.createGain();
    this.musicSend.gain.value = 0;
    this.panner.connect(this.musicSend);
    this.musicSend.connect(this.reverb);

    // sfx bus
    this.sfx = c.createGain();
    this.sfx.gain.value = 0.8;
    this.sfx.connect(this.master);
    this.sfxSend = c.createGain();
    this.sfxSend.gain.value = 0.35;
    this.sfx.connect(this.sfxSend);
    this.sfxSend.connect(this.reverb);
  }

  async load(url, onProgress = () => {}) {
    if (this.manual) {
      onProgress(1);
      return;
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`track fetch failed: ${res.status}`);
    const total = Number(res.headers.get("content-length")) || 5473401;
    let bytes;
    if (res.body && res.body.getReader) {
      const reader = res.body.getReader();
      const chunks = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.length;
        onProgress(Math.min(0.95, (got / total) * 0.85));
      }
      bytes = new Uint8Array(got);
      let o = 0;
      for (const ch of chunks) { bytes.set(ch, o); o += ch.length; }
    } else {
      bytes = new Uint8Array(await res.arrayBuffer());
    }
    onProgress(0.88);
    this.buffer = await new Promise((resolve, reject) => {
      const p = this.ctx.decodeAudioData(bytes.buffer, resolve, reject);
      if (p && p.then) p.then(resolve, reject);
    });
    this.duration = this.buffer.duration;
    onProgress(1);
  }

  async unlock() {
    if (this.ctx && this.ctx.state !== "running") {
      try { await this.ctx.resume(); } catch { /* ignore */ }
    }
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : performance.now() / 1000;
  }

  start(pos = 0) {
    this.playing = true;
    this.paused = false;
    if (this.manual || !this.buffer) {
      this.manual = true;
      this.manualPos = pos;
      return;
    }
    this._stopSource();
    const s = this.ctx.createBufferSource();
    s.buffer = this.buffer;
    s.playbackRate.value = this.rate;
    s.connect(this.musicIn);
    s.start(0, Math.max(0, pos));
    this.source = s;
    this.anchorCtx = this.ctx.currentTime;
    this.anchorPos = pos;
  }

  _stopSource() {
    if (this.source) {
      try { this.source.stop(); } catch { /* already */ }
      this.source.disconnect();
      this.source = null;
    }
  }

  stop() {
    this.anchorPos = this.position;
    this.playing = false;
    this._stopSource();
  }

  // manual clock advance (tests / no audio)
  tick(dt) {
    if (this.manual && this.playing && !this.paused) this.manualPos += dt * this.rate * this.speed;
  }

  get position() {
    if (this.manual) return this.manualPos;
    if (!this.playing) return this.anchorPos;
    return this.anchorPos + (this.ctx.currentTime - this.anchorCtx) * this.rate;
  }

  setRate(r) {
    r = Math.max(0.05, Math.min(2, r));
    if (Math.abs(r - this.rate) < 0.0005) return;
    if (!this.manual && this.playing) {
      this.anchorPos = this.position;
      this.anchorCtx = this.ctx.currentTime;
      if (this.source) this.source.playbackRate.setValueAtTime(r, this.ctx.currentTime);
    }
    this.rate = r;
  }

  async pause() {
    this.paused = true;
    if (this.ctx && this.ctx.state === "running") await this.ctx.suspend();
  }

  async resume() {
    this.paused = false;
    if (this.ctx && this.ctx.state !== "running") await this.ctx.resume();
  }

  // ---------------------------------------------------------- DSP tricks
  setLowpass(freq, q = 0.9, glide = 0.08) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.lowpass.frequency.setTargetAtTime(freq, t, glide);
    this.lowpass.Q.setTargetAtTime(q, t, glide);
  }

  setHighpass(freq, glide = 0.08) {
    if (!this.ctx) return;
    this.highpass.frequency.setTargetAtTime(freq, this.ctx.currentTime, glide);
  }

  setDrive(mix, glide = 0.1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wet.gain.setTargetAtTime(mix, t, glide);
    this.dry.gain.setTargetAtTime(1 - mix * 0.6, t, glide);
  }

  setPan(p, glide = 0.1) {
    if (!this.ctx || !this.panner.pan) return;
    this.panner.pan.setTargetAtTime(p, this.ctx.currentTime, glide);
  }

  setMusicReverb(amount, glide = 0.2) {
    if (!this.ctx) return;
    this.musicSend.gain.setTargetAtTime(amount, this.ctx.currentTime, glide);
  }

  setMusicVolume(v, glide = 0.05) {
    if (!this.ctx) return;
    this.musicGain.gain.setTargetAtTime(v, this.ctx.currentTime, glide);
  }

  setDuck(v, glide = 0.05) {
    if (!this.ctx) return;
    this.duck.gain.setTargetAtTime(v, this.ctx.currentTime, glide);
  }

  setMasterVolume(v) {
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  // Loop the last `len` seconds `repeats` times over the top while the real track is ducked.
  stutter(len = 0.12, repeats = 4) {
    if (this.manual || !this.buffer || !this.playing) return;
    const c = this.ctx, pos = this.position;
    const start = Math.max(0, pos - len);
    const s = c.createBufferSource();
    s.buffer = this.buffer;
    s.loop = true;
    s.loopStart = start;
    s.loopEnd = start + len;
    s.playbackRate.value = this.rate;
    s.connect(this.musicIn);
    const dur = (len * repeats) / this.rate;
    const t = c.currentTime;
    s.start(t, start);
    s.stop(t + dur);
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setValueAtTime(0, t);
    this.duck.gain.setValueAtTime(1, t + dur);
    // the stutter itself bypasses the duck by feeding a parallel path
    const g = c.createGain();
    g.gain.value = 1;
    s.disconnect();
    s.connect(g);
    g.connect(this.musicGain);
    return dur;
  }

  // Grab the last `dur` seconds of the song and play them backwards, wet.
  reverseGrab(dur = 1.5, gain = 0.8, rate = 1) {
    if (this.manual || !this.buffer) return;
    const c = this.ctx;
    const sr = this.buffer.sampleRate;
    const end = Math.floor(Math.min(this.buffer.duration, this.position) * sr);
    const n = Math.floor(dur * sr);
    const start = Math.max(0, end - n);
    const out = c.createBuffer(this.buffer.numberOfChannels, end - start, sr);
    for (let ch = 0; ch < this.buffer.numberOfChannels; ch += 1) {
      const src = this.buffer.getChannelData(ch).subarray(start, end);
      const dst = out.getChannelData(ch);
      for (let i = 0; i < src.length; i += 1) dst[i] = src[src.length - 1 - i];
    }
    const s = c.createBufferSource();
    s.buffer = out;
    s.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = gain;
    s.connect(g);
    g.connect(this.reverb);
    g.connect(this.sfx);
    s.start();
  }

  // Play an arbitrary slice of the song as a one-shot sample.
  slice(from, dur, { rate = 1, gain = 0.9, wet = 0.5 } = {}) {
    if (this.manual || !this.buffer) return;
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.buffer;
    s.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = gain;
    s.connect(g);
    g.connect(this.sfx);
    const w = c.createGain();
    w.gain.value = wet;
    g.connect(w);
    w.connect(this.reverb);
    s.start(c.currentTime, from, dur);
  }

  // Analyser levels 0..1 (bass, mid, high, all)
  levels(t = 0) {
    if (this.manual || !this.ctx) {
      // synthetic pulse at ~93 bpm for tests
      const beat = (t % 0.644) / 0.644;
      const b = Math.max(0, 1 - beat * 3);
      return { bass: b * 0.8, mid: 0.4 + 0.2 * Math.sin(t * 3), high: 0.3, all: 0.4 + b * 0.3 };
    }
    this.analyser.getByteFrequencyData(this.freq);
    const f = this.freq;
    const avg = (a, b) => {
      let s = 0;
      for (let i = a; i < b; i += 1) s += f[i];
      return s / ((b - a) * 255);
    };
    return { bass: avg(1, 5), mid: avg(5, 40), high: avg(40, 160), all: avg(1, 160) };
  }

  waveform() {
    if (this.manual || !this.ctx) return null;
    this.analyser.getByteTimeDomainData(this.wave);
    return this.wave;
  }
}
