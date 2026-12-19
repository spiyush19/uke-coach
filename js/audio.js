// Microphone capture, a rolling sample buffer, the onset stream,
// a metronome on the audio clock, calibration and test tones.
import { OnsetDetector, rms } from './dsp.js';

const RING = 1 << 17; // ~2.7 s of audio at 48 kHz

// Fixed detector offsets measured on synthetic audio (seconds).
export const BIAS = { click: -0.0023, strum: 0.012, pluck: 0.004 };

class Emitter {
  constructor() {
    this.handlers = {};
  }

  on(type, fn) {
    (this.handlers[type] ||= new Set()).add(fn);
    return () => this.handlers[type].delete(fn);
  }

  emit(type, data) {
    const set = this.handlers[type];
    if (!set) return;
    for (const fn of [...set]) {
      try {
        fn(data);
      } catch (err) {
        console.error(err);
      }
    }
  }
}

class Engine extends Emitter {
  constructor() {
    super();
    this.ctx = null;
    this.running = false;
    this.starting = null;
    this.sr = 48000;
    this.end = 0;
    this.tasks = [];
    this.hop = 512;
    this.level = 0;
    this.quietUntil = 0;
    this.clickVolume = 0.5;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.sr = this.ctx.sampleRate;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  // Must be called from a tap or click (browsers require it).
  start() {
    if (this.running) return Promise.resolve();
    if (!this.starting) {
      this.starting = this.open().finally(() => {
        this.starting = null;
      });
    }
    return this.starting;
  }

  async open() {
    if (!window.isSecureContext) {
      const err = new Error('insecure');
      err.name = 'InsecureContext';
      throw err;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const err = new Error('unsupported');
      err.name = 'NotSupportedError';
      throw err;
    }
    const ctx = this.ensureContext();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
    });
    await ctx.resume();
    this.sr = ctx.sampleRate;
    this.ring = new Float32Array(RING);
    this.fresh = true;
    this.end = 0;
    this.nextHop = 0;
    this.tasks = [];
    this.detector = new OnsetDetector(this.sr);
    this.win = new Float32Array(1024);
    this.source = ctx.createMediaStreamSource(this.stream);
    this.sink = ctx.createGain();
    this.sink.gain.value = 0;
    this.sink.connect(ctx.destination);
    try {
      await ctx.audioWorklet.addModule(
        new URL('./worklet.js', import.meta.url));
      this.node = new AudioWorkletNode(ctx, 'uke-tap',
        { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
      this.node.port.onmessage = (e) =>
        this.push(e.data.frame, e.data.samples);
    } catch (err) {
      // Older browsers: ScriptProcessor (deprecated but works).
      const sp = ctx.createScriptProcessor(1024, 1, 1);
      sp.onaudioprocess = (e) => {
        const x = new Float32Array(e.inputBuffer.getChannelData(0));
        this.push(Math.max(0, Math.round(e.playbackTime * this.sr) -
          2048), x);
      };
      this.node = sp;
    }
    this.source.connect(this.node);
    this.node.connect(this.sink);
    this.running = true;
    const track = this.stream.getAudioTracks()[0];
    if (track) track.onended = () => this.stop();
    this.emit('state', { running: true });
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    try {
      this.stream.getTracks().forEach((t) => t.stop());
      this.source.disconnect();
      this.node.disconnect();
    } catch (err) {
      // already disconnected
    }
    this.level = 0;
    this.emit('state', { running: false });
  }

  push(frame, samples) {
    if (!this.running) return;
    if (this.fresh) {
      this.fresh = false;
      this.end = frame;
      this.nextHop = frame + 1024;
    }
    for (let i = 0; i < samples.length; i++) {
      this.ring[(frame + i) % RING] = samples[i];
    }
    this.end = Math.max(this.end, frame + samples.length);
    while (this.nextHop <= this.end) {
      this.read(this.nextHop - 1024, 1024, this.win);
      const onset = this.detector.process(this.win, this.nextHop);
      this.level = rms(this.win, 512, 1024);
      if (onset && onset.frame / this.sr >= this.quietUntil) {
        this.emit('onset', onset);
      }
      this.emit('hop', this.nextHop);
      this.nextHop += this.hop;
    }
    if (this.tasks.length) {
      const due = this.tasks.filter((t) => t.frame <= this.end);
      if (due.length) {
        this.tasks = this.tasks.filter((t) => t.frame > this.end);
        due.forEach((t) => t.fn());
      }
    }
  }

  // Copy samples [start, start+length) from the ring buffer.
  read(start, length, out = new Float32Array(length)) {
    if (start < 0 || start < this.end - RING ||
      start + length > this.end) {
      return null;
    }
    for (let i = 0; i < length; i++) out[i] = this.ring[(start + i) % RING];
    return out;
  }

  // Run fn once audio up to `frame` has arrived.
  at(frame, fn) {
    if (frame <= this.end) fn();
    else this.tasks.push({ frame, fn });
  }

  clearTasks() {
    this.tasks = [];
  }

  // Ignore onsets until a context time (while we play a tone).
  hush(seconds) {
    if (this.ctx) {
      this.quietUntil = this.ctx.currentTime + seconds;
    }
  }

  frameTime(frame) {
    return frame / this.sr;
  }

  ms(seconds) {
    return Math.round(seconds * this.sr);
  }
}

export const engine = new Engine();

// ---------- Sounds ----------
// The click sits at 3-3.6 kHz, above everything the analysis
// listens to, so it never counts as your strum.
export function clickAt(t, accent, volume = engine.clickVolume) {
  const ctx = engine.ensureContext();
  if (volume <= 0) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.frequency.value = accent ? 3600 : 3000;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(volume * 0.6, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.06);
}

function burstAt(t) {
  const ctx = engine.ensureContext();
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.frequency.value = 1000;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.7, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.1);
}

// A soft plucked tone at an exact pitch (reference for tuning).
export function playTone(freq, seconds = 1.6) {
  const ctx = engine.ensureContext();
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const sr = ctx.sampleRate;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let s = 0;
    for (let h = 1; h <= 6; h++) {
      s += (Math.sin(2 * Math.PI * freq * h * t) *
        Math.exp(-t * (1.8 + h * 1.2))) / (0.5 + 0.7 * h * h);
    }
    d[i] = 0.5 * s * Math.min(1, t / 0.003);
  }
  const src = ctx.createBufferSource();
  const g = ctx.createGain();
  g.gain.value = 0.8;
  src.buffer = buf;
  src.connect(g).connect(ctx.destination);
  src.start();
  engine.hush(seconds + 0.2);
}

// ---------- Metronome ----------
// Schedules clicks ahead on the audio clock and reports each beat
// to the page when it is heard. Times are AudioContext seconds.
export class Clock {
  start({ bpm, beatsPerBar = 4, countInBars = 1, bars = null,
    click = true, onBeat = null, onEnd = null, delay = 0.35 }) {
    this.stop();
    const ctx = engine.ensureContext();
    this.beat = 60 / bpm;
    this.beatsPerBar = beatsPerBar;
    this.countIn = countInBars * beatsPerBar;
    this.t0 = ctx.currentTime + delay;
    this.start0 = this.t0 + this.countIn * this.beat;
    this.total = bars ? this.countIn + bars * beatsPerBar : Infinity;
    this.next = 0;
    this.click = click;
    this.onBeat = onBeat;
    this.onEnd = onEnd;
    this.queue = [];
    this.lag = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
    const frame = () => {
      if (!this.timer) return;
      const now = ctx.currentTime - this.lag;
      while (this.queue.length && this.queue[0].t <= now) {
        const b = this.queue.shift();
        if (this.onBeat) this.onBeat(b);
      }
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
    return this;
  }

  tick() {
    const ctx = engine.ctx;
    const ahead = ctx.currentTime + 0.15;
    while (this.next < this.total &&
      this.t0 + this.next * this.beat < ahead) {
      const t = this.t0 + this.next * this.beat;
      const inBar = this.next % this.beatsPerBar;
      if (this.click) clickAt(t, inBar === 0);
      this.queue.push({ t, index: this.next - this.countIn, inBar,
        countIn: this.next < this.countIn });
      this.next++;
    }
    if (this.next >= this.total &&
      ctx.currentTime > this.t0 + this.total * this.beat + 0.5) {
      const done = this.onEnd;
      this.stop();
      if (done) done();
    }
  }

  // Context time of a beat (0 = first beat after the count-in).
  timeOf(beatIndex) {
    return this.start0 + beatIndex * this.beat;
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    cancelAnimationFrame(this.raf);
  }

  get running() {
    return !!this.timer;
  }
}

// ---------- Calibration ----------
// Plays 8 short beeps and listens for them through the mic. The
// delay between scheduling and hearing is the round trip
// (speaker + mic) latency to subtract from your strums.
export async function calibrateAuto() {
  const ctx = engine.ensureContext();
  const t0 = ctx.currentTime + 0.5;
  const times = [];
  for (let i = 0; i < 8; i++) {
    const t = t0 + i * 0.5;
    burstAt(t);
    times.push(t);
  }
  const found = [];
  const off = engine.on('onset', (o) => {
    const t = engine.frameTime(o.frame);
    for (const x of times) {
      const d = t - x;
      if (d > -0.03 && d < 0.4) {
        found.push(d);
        break;
      }
    }
  });
  await new Promise((r) => setTimeout(r, (0.5 + 8 * 0.5 + 0.6) * 1000));
  off();
  return summarise(found, -BIAS.click);
}

// Fallback (headphones): strum along with 8 clicks.
export async function calibrateByStrum(onCount) {
  const ctx = engine.ensureContext();
  const t0 = ctx.currentTime + 1.2;
  const times = [];
  for (let i = 0; i < 12; i++) {
    const t = t0 + i * 0.75;
    clickAt(t, i % 4 === 0, Math.max(0.4, engine.clickVolume));
    times.push(t);
  }
  const found = [];
  const off = engine.on('onset', (o) => {
    const t = engine.frameTime(o.frame);
    for (let i = 4; i < times.length; i++) {
      const d = t - times[i];
      if (d > -0.2 && d < 0.5) {
        found.push(d);
        if (onCount) onCount(found.length);
        break;
      }
    }
  });
  await new Promise((r) => setTimeout(r, (1.2 + 12 * 0.75 + 0.6) * 1000));
  off();
  return summarise(found, -BIAS.strum, 0.06);
}

function summarise(offsets, correction, tolerance = 0.015) {
  if (offsets.length < 5) return null;
  const s = offsets.slice().sort((a, b) => a - b);
  const median = s[s.length >> 1];
  const close = s.filter((d) => Math.abs(d - median) < tolerance);
  if (close.length < 5) return null;
  const mean = close.reduce((a, b) => a + b, 0) / close.length;
  return Math.max(0, mean + correction);
}

// Best guess before calibration.
export function defaultLatency() {
  const ctx = engine.ctx;
  if (!ctx) return 0.06;
  return (ctx.outputLatency || 0.03) + (ctx.baseLatency || 0.01) + 0.02;
}
