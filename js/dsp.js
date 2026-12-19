// Signal processing for listening to a ukulele.
// Pure module (no DOM, no Web Audio) so it runs in Node tests.
import { OPEN_NOTES, CHORDS, shapeNotes, shapePitchClasses }
  from './music.js';

// ---------- FFT ----------
const plans = new Map();

function fftPlan(n) {
  let p = plans.get(n);
  if (p) return p;
  const bits = Math.round(Math.log2(n));
  if (1 << bits !== n) throw new Error('FFT size must be 2^k');
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let x = i;
    let r = 0;
    for (let b = 0; b < bits; b++) {
      r = (r << 1) | (x & 1);
      x >>= 1;
    }
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  p = { rev, cos, sin, re: new Float64Array(n),
    im: new Float64Array(n) };
  plans.set(n, p);
  return p;
}

const hannCache = new Map();
export function hann(n) {
  let w = hannCache.get(n);
  if (!w) {
    w = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    }
    hannCache.set(n, w);
  }
  return w;
}

export function nextPow2(n) {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

// Hann-windowed magnitude spectrum, scaled so a full-scale
// sine peaks near 1. x may be shorter than n (zero padded).
export function magnitudeSpectrum(x, n = nextPow2(x.length), out) {
  const { re, im, scale } = complexSpectrum(x, n);
  const m = out || new Float32Array(n / 2 + 1);
  for (let k = 0; k <= n / 2; k++) {
    m[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]) * scale;
  }
  return m;
}

// Windowed FFT; returns the plan's re/im buffers (overwritten on
// the next call) and the scale that maps them to magnitudes.
export function complexSpectrum(x, n = nextPow2(x.length)) {
  const { rev, cos, sin, re, im } = fftPlan(n);
  const len = Math.min(x.length, n);
  const w = hann(len);
  re.fill(0);
  im.fill(0);
  let wsum = 0;
  for (let i = 0; i < len; i++) {
    re[rev[i]] = x[i] * w[i];
    wsum += w[i];
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k++) {
        const c = cos[k * step];
        const s = -sin[k * step];
        const a = start + k;
        const b = a + half;
        const tr = re[b] * c - im[b] * s;
        const ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
  return { re, im, scale: 2 / wsum };
}

export function rms(x, start = 0, end = x.length) {
  let s = 0;
  for (let i = start; i < end; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, end - start));
}

// ---------- Pitch (YIN) for the tuner ----------
// Returns { freq, clarity } where clarity is 0..1.
export function detectPitch(x, sr, fMin = 150, fMax = 1400,
  threshold = 0.15) {
  const tauMin = Math.max(2, Math.floor(sr / fMax));
  const tauMax = Math.min(Math.ceil(sr / fMin),
    Math.floor(x.length / 2));
  const w = x.length - tauMax;
  const d = new Float32Array(tauMax + 2);
  for (let tau = 1; tau <= tauMax + 1 && tau < x.length - w; tau++) {
    let s = 0;
    for (let j = 0; j < w; j++) {
      const diff = x[j] - x[j + tau];
      s += diff * diff;
    }
    d[tau] = s;
  }
  const cmnd = new Float32Array(tauMax + 2);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax + 1; tau++) {
    running += d[tau];
    cmnd[tau] = running > 0 ? (d[tau] * tau) / running : 1;
  }
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (cmnd[t] < threshold) {
      while (t + 1 <= tauMax && cmnd[t + 1] < cmnd[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) {
    let best = tauMin;
    for (let t = tauMin + 1; t <= tauMax; t++) {
      if (cmnd[t] < cmnd[best]) best = t;
    }
    tau = best;
  }
  let refined = tau;
  if (tau > 1 && tau <= tauMax) {
    const s0 = cmnd[tau - 1];
    const s1 = cmnd[tau];
    const s2 = cmnd[tau + 1];
    const den = 2 * (2 * s1 - s2 - s0);
    if (den !== 0) refined = tau + (s2 - s0) / den;
  }
  return { freq: sr / refined, clarity: 1 - cmnd[tau] };
}

// ---------- Which notes are sounding ----------
// Spectrum folded onto semitones (MIDI SPEC_LO..SPEC_HI), using
// spectral peaks only so a loud note doesn't leak into its
// neighbours. Above ~2.1 kHz is ignored, which is also where the
// metronome click lives.
export const SPEC_LO = 55;
export const SPEC_HI = 96;
export const CAND_LO = 60; // C4: lowest note on a GCEA uke
export const CAND_HI = 88;

function mtof(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export function semitoneSpectrum(mags, sr, n) {
  const out = new Float32Array(SPEC_HI - SPEC_LO + 1);
  const df = sr / n;
  const kLo = Math.max(2, Math.floor(mtof(SPEC_LO - 0.5) / df));
  const kHi = Math.min(mags.length - 2,
    Math.ceil(mtof(SPEC_HI + 0.5) / df));
  let max = 0;
  for (let k = kLo; k <= kHi; k++) if (mags[k] > max) max = mags[k];
  const floor = max * 0.01;
  for (let k = kLo; k <= kHi; k++) {
    const b = mags[k];
    if (b <= floor || b < mags[k - 1] || b < mags[k + 1]) continue;
    const la = Math.log(mags[k - 1] + 1e-12);
    const lb = Math.log(b + 1e-12);
    const lc = Math.log(mags[k + 1] + 1e-12);
    const den = la - 2 * lb + lc;
    const p = den < 0 ? (0.5 * (la - lc)) / den : 0;
    const f = (k + p) * df;
    const peak = Math.exp(lb - 0.25 * (la - lc) * p);
    const m = 69 + 12 * Math.log2(f / 440);
    const mr = Math.round(m);
    if (Math.abs(m - mr) > 0.45 || mr < SPEC_LO || mr > SPEC_HI) {
      continue;
    }
    if (peak > out[mr - SPEC_LO]) out[mr - SPEC_LO] = peak;
  }
  return out;
}

// Harmonic template per candidate note: partials 1..6 land
// 0, 12, 19, 24, 28 and 31 semitones above the fundamental.
const PARTIALS = [0, 12, 19, 24, 28, 31];
const WEIGHTS = [1, 0.62, 0.45, 0.33, 0.25, 0.2];
const GAMMA = 0.6; // magnitude compression before matching
let tpl = null;

function templates() {
  if (tpl) return tpl;
  const nb = SPEC_HI - SPEC_LO + 1;
  const nc = CAND_HI - CAND_LO + 1;
  const T = new Float32Array(nb * nc);
  for (let c = 0; c < nc; c++) {
    for (let h = 0; h < PARTIALS.length; h++) {
      const r = CAND_LO + c + PARTIALS[h] - SPEC_LO;
      if (r >= 0 && r < nb) T[c * nb + r] += WEIGHTS[h];
    }
  }
  const TtT = new Float32Array(nc * nc);
  for (let i = 0; i < nc; i++) {
    for (let j = 0; j < nc; j++) {
      let s = 0;
      for (let r = 0; r < nb; r++) s += T[i * nb + r] * T[j * nb + r];
      TtT[i * nc + j] = s;
    }
  }
  tpl = { T, TtT, nb, nc };
  return tpl;
}

// Non-negative least squares (multiplicative updates): how much
// of each candidate note explains the observed spectrum.
export function noteActivations(S, iters = 160) {
  const { T, TtT, nb, nc } = templates();
  const v = new Float32Array(nb);
  for (let r = 0; r < nb; r++) v[r] = Math.pow(S[r], GAMMA);
  const TtS = new Float32Array(nc);
  let maxT = 0;
  for (let c = 0; c < nc; c++) {
    let s = 0;
    for (let r = 0; r < nb; r++) s += T[c * nb + r] * v[r];
    TtS[c] = s;
    if (s > maxT) maxT = s;
  }
  const a = new Float32Array(nc);
  if (maxT <= 0) return a;
  for (let c = 0; c < nc; c++) a[c] = TtS[c] / TtT[c * nc + c];
  const lambda = 0.03 * maxT;
  for (let it = 0; it < iters; it++) {
    for (let c = 0; c < nc; c++) {
      if (a[c] === 0) continue;
      let den = lambda;
      for (let j = 0; j < nc; j++) den += TtT[c * nc + j] * a[j];
      a[c] *= TtS[c] / (den + 1e-12);
    }
  }
  return a;
}

// Full analysis of one window of audio.
export function analyzeWindow(x, sr) {
  const n = nextPow2(x.length);
  const mags = magnitudeSpectrum(x, n);
  const S = semitoneSpectrum(mags, sr, n);
  let energy = 0;
  for (let i = 0; i < S.length; i++) energy += S[i];
  return { S, acts: noteActivations(S), energy, level: rms(x) };
}

// Notes above a fraction of the strongest one, loudest first.
export function soundingNotes(acts, rel = 0.18) {
  let max = 0;
  for (const v of acts) if (v > max) max = v;
  const out = [];
  if (max <= 0) return out;
  acts.forEach((v, c) => {
    if (v >= rel * max) out.push({ midi: CAND_LO + c, level: v / max });
  });
  return out.sort((p, q) => q.level - p.level);
}

// ---------- Chords ----------
const SENS = {
  relaxed: { clean: 0.7, ring: 0.08, wrongGap: 0.18 },
  normal: { clean: 0.8, ring: 0.12, wrongGap: 0.12 },
  strict: { clean: 0.88, ring: 0.18, wrongGap: 0.08 },
};

// Score how well the sounding notes match each chord shape.
export function chordScores(acts, vocab) {
  let max = 0;
  for (const v of acts) if (v > max) max = v;
  const pc = new Float32Array(12);
  let total = 0;
  acts.forEach((v, c) => {
    if (v < 0.1 * max) return;
    pc[(CAND_LO + c) % 12] += v;
    total += v;
  });
  const scores = vocab.map((name) => {
    if (total <= 0) return { name, score: 0, precision: 0, coverage: 0 };
    const pcs = shapePitchClasses(CHORDS[name].frets);
    let inside = 0;
    let present = 0;
    for (const p of pcs) {
      inside += pc[p];
      if (pc[p] / total >= 0.06) present++;
    }
    const precision = inside / total;
    const coverage = present / pcs.length;
    return { name, score: precision * (0.5 + 0.5 * coverage),
      precision, coverage };
  });
  return scores.sort((p, q) => q.score - p.score);
}

// Per-string check of a target shape.
// status: ok | muted | open (string ringing open instead of
// fretted) | fretHigh / fretLow (finger one fret off).
export function diagnoseShape(acts, frets, ringLevel = 0.12) {
  const notes = shapeNotes(frets);
  let max = 0;
  for (const v of acts) if (v > max) max = v;
  const level = (m) => (m >= CAND_LO && m <= CAND_HI && max > 0
    ? acts[m - CAND_LO] / max : 0);
  // A note that could be explained by something else in the
  // chord (another string, or an octave below) is hard to judge
  // as missing, so it gets a lower bar.
  const foreign = (m) => !notes.includes(m) && level(m) > 0.3;
  return notes.map((m, i) => {
    const fret = frets[i];
    const open = OPEN_NOTES[i];
    const shared = notes.some((m2, j) => j !== i && m2 === m);
    const octave = notes.includes(m - 12);
    const lv = level(m);
    const beats = (x) => shared || level(x) > lv * 0.8;
    let status = 'ok';
    if (fret > 0 && foreign(open) && beats(open)) {
      status = 'open';
    } else if (fret > 1 && foreign(m - 1) && beats(m - 1)) {
      status = 'fretLow';
    } else if (fret > 0 && foreign(m + 1) && beats(m + 1)) {
      status = 'fretHigh';
    } else if (!shared && lv < (octave ? ringLevel * 0.4 : ringLevel)) {
      status = 'muted';
    }
    return { string: i, midi: m, fret, level: lv, shared, status };
  });
}

// Verdict for "strum chord X once".
export function judgeChord(analysis, target, vocab,
  sensitivity = 'normal') {
  const cfg = SENS[sensitivity] || SENS.normal;
  const { acts, energy } = analysis;
  if (energy < 0.004) return { verdict: 'quiet' };
  const scores = chordScores(acts, vocab);
  const best = scores[0];
  const tgt = scores.find((s) => s.name === target) || best;
  const strings = diagnoseShape(acts, CHORDS[target].frets, cfg.ring);
  const issues = strings.filter((s) => s.status !== 'ok');
  let verdict;
  if (best.name !== target && best.score - tgt.score > cfg.wrongGap &&
    tgt.score < cfg.clean) {
    verdict = 'wrong';
  } else if (!issues.length && tgt.score >= cfg.clean) {
    verdict = 'clean';
  } else if (issues.length) {
    verdict = 'almost';
  } else {
    verdict = tgt.score >= cfg.clean - 0.06 ? 'clean' : 'unclear';
  }
  return { verdict, best, target: tgt, strings, issues, scores,
    notes: soundingNotes(acts) };
}

// Quick classification for drills: best chord among a few.
export function classifyChord(analysis, vocab, minScore = 0.62) {
  if (analysis.energy < 0.004) return null;
  const scores = chordScores(analysis.acts, vocab);
  if (scores[0].score < minScore) return null;
  const margin = scores[0].score - (scores[1] ? scores[1].score : 0);
  return { name: scores[0].name, score: scores[0].score, margin };
}

// ---------- Single notes (tunes) ----------
// after/before: windows just after and just before the pluck.
// Subtracting what was already ringing isolates the new note.
export function detectNote(after, before, sr) {
  const a = analyzeWindow(after, sr);
  if (a.energy < 0.003) return null;
  let S = a.S;
  if (before) {
    const b = analyzeWindow(before, sr);
    const diff = new Float32Array(S.length);
    let dsum = 0;
    for (let i = 0; i < S.length; i++) {
      diff[i] = Math.max(0, S[i] - 0.85 * b.S[i]);
      dsum += diff[i];
    }
    if (dsum > 0.25 * a.energy) S = diff;
  }
  const acts = S === a.S ? a.acts : noteActivations(S);
  const notes = soundingNotes(acts, 0.05);
  if (!notes.length) return null;
  const top = notes[0];
  const second = notes[1] ? notes[1].level : 0;
  return { midi: top.midi, confidence: 1 - second, notes, acts };
}

// Does a detected note match the expected one? Accepts an
// octave slip when the expected note is also clearly present.
export function noteMatches(det, expected) {
  if (!det) return false;
  if (det.midi === expected) return true;
  if (Math.abs(det.midi - expected) === 12) {
    const alt = det.notes.find((n) => n.midi === expected);
    return !!alt && alt.level > 0.35;
  }
  return false;
}

// ---------- Onsets (strums and plucks) ----------
// Two cues in 100-2000 Hz, combined into one detection function:
//  - phase deviation: a re-plucked string restarts its vibration,
//    so its phase stops following the steady prediction (this is
//    what catches soft up-strums over a ringing chord);
//  - magnitude rise against the spectrum two hops back, which
//    catches strong attacks spread over a ~30 ms strum.
// An adaptive threshold and an energy gate keep room noise out.
// Call process() once per hop; onsets are reported one hop late.
export class OnsetDetector {
  constructor(sr, { size = 1024, fLo = 100, fHi = 2000,
    minGapMs = 70, sensitivity = 1 } = {}) {
    this.sr = sr;
    this.size = size;
    const df = sr / size;
    this.kLo = Math.max(1, Math.floor(fLo / df));
    this.kHi = Math.min(size / 2 - 2, Math.ceil(fHi / df));
    const nb = this.kHi + 2;
    this.re1 = new Float32Array(nb);
    this.im1 = new Float32Array(nb);
    this.ph1 = new Float32Array(nb);
    this.ph2 = new Float32Array(nb);
    this.lm = [new Float32Array(nb), new Float32Array(nb),
      new Float32Array(nb)];
    this.frames = 0;
    this.hist = [];
    this.noise = 0.002;
    this.rise = 1 + 0.02 * ((size / 2) / sr);
    this.f1 = 0;
    this.f2 = 0;
    this.e1 = 0;
    this.e2 = 0;
    this.frame1 = 0;
    this.lastOnset = -Infinity;
    this.minGap = Math.round((minGapMs / 1000) * sr);
    this.sensitivity = sensitivity;
    this.bias = Math.round(size * 0.35);
  }

  process(win, endFrame) {
    const { re, im, scale } = complexSpectrum(win, this.size);
    const nb = this.kHi - this.kLo + 1;
    const cur = this.lm.pop();
    const ref = this.lm[1]; // two hops back
    let dev = 0;
    let norm = 0;
    let rise = 0;
    for (let k = this.kLo - 1; k <= this.kHi + 1; k++) {
      cur[k] = Math.log1p(1000 * scale *
        Math.sqrt(re[k] * re[k] + im[k] * im[k]));
    }
    for (let k = this.kLo; k <= this.kHi; k++) {
      const r = re[k] * scale;
      const i = im[k] * scale;
      const ph = Math.atan2(i, r);
      if (this.frames >= 2) {
        const m1 = Math.sqrt(this.re1[k] ** 2 + this.im1[k] ** 2);
        const pp = 2 * this.ph1[k] - this.ph2[k];
        dev += Math.hypot(r - m1 * Math.cos(pp), i - m1 * Math.sin(pp));
        norm += Math.sqrt(r * r + i * i) + m1;
        const d = cur[k] - Math.max(ref[k - 1], ref[k], ref[k + 1]);
        if (d > 0) rise += d;
      }
      this.ph2[k] = this.ph1[k];
      this.ph1[k] = ph;
      this.re1[k] = r;
      this.im1[k] = i;
    }
    this.lm.unshift(cur);
    this.frames++;
    const odf = (norm > 0 ? dev / norm : 0) + rise / (nb * 2.5);

    // Noise floor: follows quiet moments down quickly, creeps up
    // at most 2% per second, so steady playing never lifts the
    // gate above the playing itself.
    const level = rms(win, win.length >> 1, win.length);
    if (level < this.noise) this.noise = 0.8 * this.noise + 0.2 * level;
    else this.noise *= this.rise;

    let onset = null;
    const f1 = this.f1;
    if (f1 > this.f2 && f1 >= odf) {
      // Baseline from older hops only, so the rising edge of this
      // onset doesn't lift its own threshold.
      const past = this.hist.slice(-16, -3).sort((p, q) => p - q);
      const base = past.length ? past[past.length >> 1] : 0;
      const thr = base * 1.5 + 0.14 / this.sensitivity;
      const loud = this.e1 > Math.max(this.noise * 3, 0.0012);
      const notFading = this.e1 > this.e2 * 0.6;
      if (f1 > thr && loud && notFading &&
        this.frame1 - this.lastOnset > this.minGap) {
        onset = { frame: this.frame1, strength: f1, level: this.e1 };
        this.lastOnset = this.frame1;
      }
    }
    this.hist.push(odf);
    if (this.hist.length > 40) this.hist.shift();
    this.f2 = f1;
    this.f1 = odf;
    this.e2 = this.e1;
    this.e1 = level;
    this.frame1 = endFrame - this.size + this.bias;
    return onset;
  }
}
