// Listening tools: tuner, chord check, rhythm, changes, calibration.
import { engine, Clock, BIAS, playTone, calibrateAuto, calibrateByStrum,
  defaultLatency } from './audio.js';
import { detectPitch, rms, analyzeWindow, judgeChord, classifyChord }
  from './dsp.js';
import { CHORDS, CHORD_ORDER, STRINGS, OPEN_NOTES, chordLabel, noteName,
  freqToMidi, midiToFreq } from './music.js';
import { PATTERNS, PATTERN_ORDER, PAIRS } from './content.js';
import * as store from './store.js';
import { esc, $, $$, chips, chordSVG, stringLights, micBar, needMic,
  delegate, clamp, pct, describeNote } from './ui.js';
import { knownChords, weakestPair } from './views-learn.js';

const back = '<a class="back" href="#practice">Practice</a>';

function latency() {
  const l = store.settings().latency;
  return l == null ? defaultLatency() : l;
}

function calibrationNote() {
  return store.settings().latency == null
    ? `<p class="notice">Timing isn’t calibrated on this device yet, so
      early and late may be off by a few hundredths of a second.
      <a href="#calibrate">Calibrate (5 seconds)</a></p>` : '';
}

// ---------- Practice hub ----------
export function mountPractice(root) {
  const chord = knownChords().slice(-1)[0];
  const tools = [
    ['#tuner', 'Tuner', 'Start every session here.'],
    ['#chord-' + chord, 'Chord check', 'Strum once; it checks every '
      + 'string.'],
    ['#rhythm', 'Rhythm trainer', 'Strum to the click; each strum is '
      + 'marked early, on time or late.'],
    ['#changes', 'One-minute changes', 'Counts clean switches between '
      + 'two chords.'],
    ['#tunes', 'Tunes', 'Built-in tunes and your own tabs, note by note.'],
    ['#calibrate', 'Timing calibration', 'Measures your phone’s audio '
      + 'delay. Once per device.'],
  ];
  root.innerHTML = `
    <header class="page-head"><h1>Practice</h1>
      <p class="lede">Every tool listens through your microphone.</p>
    </header>
    <ul class="tool-list">${tools.map(([href, name, why]) => `<li>
      <a href="${href}"><span class="what">${name}</span>
      <span class="why">${why}</span></a></li>`).join('')}</ul>`;
}

// ---------- Tuner ----------
export function mountTuner(root) {
  root.innerHTML = `
    <header class="page-head">${back}<h1>Tuner</h1></header>
    <div class="tuner">
      <div class="tuner-strings"></div>
      <div class="readout" aria-live="polite">
        <div class="note">–</div><div class="cents"></div></div>
      <div class="needle" aria-hidden="true"><span class="needle-zero">
        </span><span class="needle-mark"></span></div>
      <p class="instruction">Pluck one string and let it ring.</p>
      <p class="fine">Tap a string name to hear its note.</p>
    </div>`;
  const stringsHost = $('.tuner-strings', root);
  const noteEl = $('.note', root);
  const centsEl = $('.cents', root);
  const mark = $('.needle-mark', root);
  const instr = $('.instruction', root);
  const tuned = new Set();
  const buf = new Float32Array(2048);
  const recent = [];
  let active = -1;
  let cents = 0;
  let heard = false;
  let hops = 0;
  let holdSince = 0;
  let holdString = -1;
  let pauseUntil = 0;
  let dirty = true;
  let lastHeard = 0;

  const drawStrings = () => {
    stringsHost.innerHTML = STRINGS.map((s, i) => `<button type="button"
      class="tstring${i === active ? ' active' : ''}${tuned.has(i)
  ? ' tuned' : ''}" data-s="${i}" aria-label="Play ${s.name} reference">
      <span class="string-line"></span><span class="string-name">${s.name}
      </span><span class="string-note">${tuned.has(i) ? 'in tune' : ''}
      </span></button>`).join('');
  };
  drawStrings();

  const offHop = engine.on('hop', (end) => {
    if (++hops % 2 || performance.now() < pauseUntil) return;
    if (!engine.read(end - 2048, 2048, buf)) return;
    const gate = Math.max(0.0025, engine.detector.noise * 4);
    if (rms(buf) < gate) return;
    const p = detectPitch(buf, engine.sr, 150, 1300);
    if (p.clarity < 0.85) return;
    recent.push(freqToMidi(p.freq));
    if (recent.length > 5) recent.shift();
    const m = recent.slice().sort((a, b) => a - b)[recent.length >> 1];
    let best = 0;
    for (let i = 1; i < 4; i++) {
      if (Math.abs(m - OPEN_NOTES[i]) < Math.abs(m - OPEN_NOTES[best])) {
        best = i;
      }
    }
    active = best;
    cents = (m - OPEN_NOTES[best]) * 100;
    heard = m;
    lastHeard = performance.now();
    if (Math.abs(cents) <= 5) {
      if (holdString !== best) {
        holdString = best;
        holdSince = performance.now();
      } else if (performance.now() - holdSince > 400 && !tuned.has(best)) {
        tuned.add(best);
        if (tuned.size === 4) {
          store.data().tunedEver = true;
          store.bump('tuned');
        }
      }
    } else {
      holdString = -1;
    }
    dirty = true;
  });

  let raf = 0;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    if (heard && performance.now() - lastHeard > 1500) {
      heard = false;
      active = -1;
      dirty = true;
    }
    if (!dirty) return;
    dirty = false;
    drawStrings();
    if (!heard) {
      noteEl.textContent = '–';
      centsEl.textContent = '';
      instr.textContent = tuned.size === 4
        ? 'All four strings are in tune.'
        : 'Pluck one string and let it ring.';
      mark.style.left = '50%';
      mark.className = 'needle-mark';
      return;
    }
    const c = Math.round(cents);
    noteEl.textContent = noteName(heard);
    centsEl.textContent = (c > 0 ? '+' : c < 0 ? '−' : '') + Math.abs(c)
      + ' cents';
    const x = clamp(cents, -50, 50);
    mark.style.left = `${50 + x}%`;
    const s = STRINGS[active].name;
    let text;
    let cls = 'needle-mark';
    if (Math.abs(c) <= 5) {
      text = `${s} is in tune.`;
      cls += ' good';
    } else if (Math.abs(c) <= 20) {
      text = `${s}: ${c < 0 ? 'tighten' : 'loosen'} a little.`;
      cls += ' near';
    } else if (Math.abs(c) <= 100) {
      text = `${s}: ${c < 0 ? 'tighten (it’s low)' : 'loosen (it’s high)'}.`;
      cls += ' far';
    } else {
      text = `That’s far from ${s}. ${c < 0 ? 'Tighten' : 'Loosen'} slowly.`;
      cls += ' far';
    }
    instr.textContent = text;
    mark.className = cls;
  };
  frame();

  const offClick = delegate(root, '.tstring', (b) => {
    const i = +b.dataset.s;
    pauseUntil = performance.now() + 1900;
    playTone(midiToFreq(OPEN_NOTES[i]));
  });
  const offMic = micBar(root);
  return () => {
    offHop();
    offClick();
    offMic();
    cancelAnimationFrame(raf);
  };
}

// ---------- Chord check ----------
const TIPS = {
  muted: (s, f) => f
    ? `The ${s} string isn’t ringing. Press with the very tip of the `
      + `finger, just behind fret ${f}, and keep the finger arched.`
    : `The ${s} string isn’t ringing. A finger is probably leaning on `
      + 'it; arch your fingers so it can ring open.',
  open: (s, f) => `The ${s} string is ringing open. The finger on fret `
    + `${f} isn’t holding it down; press firmly, close to the fret strip.`,
  fretLow: (s, f) => `The ${s} string sounds one fret too low. Move that `
    + `finger one fret toward the body, to fret ${f}.`,
  fretHigh: (s, f) => `The ${s} string sounds one fret too high. Move `
    + `that finger one fret toward the tuning pegs, to fret ${f}.`,
};

export function mountChord(root, [name]) {
  let target = CHORDS[name] ? name : knownChords().slice(-1)[0];
  let busy = false;
  let row = 0;
  root.innerHTML = `
    <header class="page-head">${back}<h1>Chord check</h1></header>
    <div class="chord-pick"></div>
    <div class="check-stage">
      <div class="check-diagram"></div>
      <div class="verdict" aria-live="polite">
        <p class="verdict-main"></p>
        <p class="verdict-detail"></p>
        <p class="heard"></p>
      </div>
    </div>
    <p class="streak-line fine"></p>
    <p class="fine">Hold the phone 30 to 60 cm from the uke, in a quiet
      room. Strum all four strings once and let them ring.</p>`;
  const pick = $('.chord-pick', root);
  const diagram = $('.check-diagram', root);
  const main = $('.verdict-main', root);
  const detail = $('.verdict-detail', root);
  const heard = $('.heard', root);
  const line = $('.streak-line', root);
  const verdictBox = $('.verdict', root);

  const setTarget = (c) => {
    target = c;
    row = 0;
    history.replaceState(null, '', '#chord-' + c);
    pick.innerHTML = chips(CHORD_ORDER.map((x) => [x, chordLabel(x)]),
      target, 'chord');
    diagram.innerHTML = chordSVG(target);
    verdictBox.className = 'verdict';
    main.textContent = `Strum ${chordLabel(target)} once and let it ring.`;
    detail.textContent = '';
    heard.textContent = '';
    stats();
  };
  const stats = () => {
    const s = store.data().chords[target];
    line.textContent = (row > 1 ? `${row} clean in a row. ` : '')
      + (s ? `${s.clean} clean of ${s.tries} so far.` : '');
  };

  const show = (j) => {
    verdictBox.className = 'verdict v-' + j.verdict;
    const label = chordLabel(target);
    if (j.verdict === 'quiet') {
      main.textContent = 'Too quiet to judge';
      detail.textContent = 'Strum a little harder, or bring the phone '
        + 'closer.';
      heard.textContent = '';
      return;
    }
    diagram.innerHTML = chordSVG(target, j.verdict === 'wrong' ? null
      : j.strings.map((s) => s.status));
    diagram.firstElementChild.classList.add('pulse');
    if (j.verdict === 'clean') {
      row++;
      main.textContent = `Clean ${label}`;
      detail.textContent = row > 2 ? 'Keep going, or try another chord.'
        : 'Every string is ringing.';
    } else if (j.verdict === 'wrong') {
      row = 0;
      main.textContent = `That sounded like ${chordLabel(j.best.name)}`;
      detail.textContent = `Check the diagram for ${label} and try again.`;
    } else if (j.verdict === 'almost') {
      row = 0;
      const s = j.issues[0];
      main.textContent = 'Almost';
      detail.textContent = TIPS[s.status](STRINGS[s.string].name, s.fret);
    } else {
      row = 0;
      main.textContent = 'Not clear enough to judge';
      detail.textContent = 'Strum all four strings once and let them ring.';
    }
    heard.textContent = j.notes.length ? 'Heard: ' + j.notes.slice(0, 6)
      .map((n) => noteName(n.midi)).sort().join(' ') : '';
    store.recordChord(target, j.verdict);
    stats();
  };

  const offOnset = engine.on('onset', (o) => {
    if (busy) return;
    busy = true;
    const start = o.frame + engine.ms(0.035);
    engine.at(start + 8192, () => {
      const x = engine.read(start, 8192);
      setTimeout(() => {
        busy = false;
      }, 300);
      if (!x) return;
      const a = analyzeWindow(x, engine.sr);
      show(judgeChord(a, target, CHORD_ORDER, store.settings().sensitivity));
    });
  });
  const offPick = delegate(root, '[data-chord]', (b) =>
    setTarget(b.dataset.chord));
  setTarget(target);
  const offMic = micBar(root);
  return () => {
    offOnset();
    offPick();
    offMic();
  };
}

// ---------- Rhythm ----------
export function mountRhythm(root, [patternId, bpmText]) {
  let pattern = PATTERNS[patternId] ? patternId : 'downs';
  let bpm = clamp(parseInt(bpmText, 10) || 60, 40, 160);
  let bars = 4;
  let click = true;
  const clock = new Clock();
  let run = null;
  let offOnset = null;
  let raf = 0;

  root.innerHTML = `
    <header class="page-head">${back}<h1>Rhythm trainer</h1></header>
    <div class="pattern-pick"></div>
    <div class="controls">
      <div class="stepper" role="group" aria-label="Tempo">
        <button type="button" class="btn btn-quiet" data-bpm="-5"
          aria-label="Slower">−</button>
        <span class="bpm"></span>
        <button type="button" class="btn btn-quiet" data-bpm="5"
          aria-label="Faster">+</button>
      </div>
      <div class="bars-pick"></div>
      <label class="toggle"><input type="checkbox" checked
        data-click> Click</label>
    </div>
    <div class="readout rhythm-readout" aria-live="polite">
      <div class="note">Ready</div><div class="cents"></div></div>
    <div class="pattern"></div>
    <p class="fine">Timing only: the app can’t tell a down-strum from an
      up-strum, so follow the letters yourself.</p>
    <div class="run-row"><button type="button" class="btn btn-primary"
      data-act="run">Start</button></div>
    <div class="result" aria-live="polite"></div>
    ${calibrationNote()}`;
  const readout = $('.note', root);
  const sub = $('.cents', root);
  const grid = $('.pattern', root);
  const result = $('.result', root);
  const runBtn = $('[data-act=run]', root);

  const counts = (beats) => Array.from({ length: beats * 2 }, (_, i) =>
    i % 2 ? 'and' : String(i / 2 + 1));
  const drawControls = () => {
    history.replaceState(null, '', `#rhythm-${pattern}-${bpm}`);
    $('.pattern-pick', root).innerHTML = chips(PATTERN_ORDER.map((p) =>
      [p, PATTERNS[p].name]), pattern, 'pattern');
    $('.bpm', root).textContent = `${bpm} BPM`;
    $('.bars-pick', root).innerHTML = chips([['4', '4 bars'],
      ['8', '8 bars']], String(bars), 'bars');
    const p = PATTERNS[pattern];
    grid.style.setProperty('--cells', p.beats * 2);
    grid.innerHTML = counts(p.beats).map((c, i) => `<div class="cell${
      p.strums[i] ? '' : ' rest'}" data-slot="${i}"><span class="dir">${
      p.strums[i] || ''}</span><span class="count">${c}</span></div>`)
      .join('');
  };
  drawControls();

  const tol = (beat) => ({ good: Math.max(0.035, 0.06 * beat),
    ok: Math.max(0.07, 0.12 * beat) });

  const markCell = (e, beat) => {
    const cell = $(`.cell[data-slot="${e.slot}"]`, grid);
    if (!cell) return;
    const w = tol(beat);
    const a = Math.abs(e.dev);
    cell.classList.remove('hit', 'early', 'late', 'miss');
    cell.classList.add(a <= w.good ? 'hit' : e.dev < 0 ? 'early' : 'late');
  };

  const stop = () => {
    clock.stop();
    if (offOnset) offOnset();
    offOnset = null;
    cancelAnimationFrame(raf);
    run = null;
    runBtn.textContent = 'Start';
  };

  const finish = () => {
    if (!run) return;
    const { expected, extras, beat } = run;
    stop();
    const w = tol(beat);
    let score = 0;
    let good = 0;
    let off = 0;
    let missed = 0;
    const devs = [];
    for (const e of expected) {
      if (e.dev == null) {
        missed++;
        continue;
      }
      devs.push(e.dev);
      const a = Math.abs(e.dev);
      if (a <= w.good) {
        score += 1;
        good++;
      } else {
        score += a <= w.ok ? 0.5 : 0.25;
        off++;
      }
    }
    score = Math.max(0, (score - 0.25 * extras) / expected.length);
    store.recordRhythm(pattern, bpm, score);
    const mean = devs.length ? devs.reduce((a, b) => a + b, 0) /
      devs.length : 0;
    const sd = devs.length ? Math.sqrt(devs.reduce((a, b) => a +
      (b - mean) ** 2, 0) / devs.length) : 0;
    const lines = [`${good} of ${expected.length} strums on time, ${off}
      slightly off, ${missed} missed${extras ? `, ${extras} extra` : ''}.`];
    if (devs.length >= 6 && mean < -0.015) {
      lines.push(`You’re rushing: about ${Math.round(-mean * 1000)} ms `
        + 'early on average. Let the click lead.');
    } else if (devs.length >= 6 && mean > 0.015) {
      lines.push(`You’re dragging: about ${Math.round(mean * 1000)} ms `
        + 'late on average. Strum with the click, not after it.');
    }
    if (devs.length >= 6) {
      lines.push(`Steadiness: your strums vary by about ±${Math.round(
        sd * 1000)} ms.`);
    }
    let next = '';
    if (score >= 0.85) next = `Nice. Try ${Math.min(160, bpm + 5)} BPM.`;
    else if (score < 0.5) next = `Try ${Math.max(40, bpm - 10)} BPM first.`;
    readout.textContent = pct(score);
    sub.textContent = 'score';
    result.innerHTML = `<p>${lines.map(esc).join('</p><p>')}</p>${next
      ? `<p class="next">${esc(next)}</p>` : ''}`;
  };

  const start = () => {
    if (!engine.running) {
      needMic(root);
      return;
    }
    const p = PATTERNS[pattern];
    const beat = 60 / bpm;
    const eighth = beat / 2;
    const lat = latency();
    result.innerHTML = '';
    $$('.cell', grid).forEach((c) => c.classList.remove('hit', 'early',
      'late', 'miss', 'now'));
    clock.start({ bpm, beatsPerBar: p.beats, countInBars: 1, bars, click,
      onBeat: (b) => {
        if (b.countIn) {
          readout.textContent = String(b.inBar + 1);
          sub.textContent = 'count in';
        } else {
          readout.textContent = `Bar ${Math.floor(b.index / p.beats) + 1}`;
          sub.textContent = `of ${bars}`;
          if (b.inBar === 0) {
            $$('.cell', grid).forEach((c) => c.classList.remove('hit',
              'early', 'late', 'miss'));
          }
        }
      },
      onEnd: finish });
    const expected = [];
    for (let b = 0; b < bars; b++) {
      for (const slot of Object.keys(p.strums)) {
        expected.push({ t: clock.timeOf(b * p.beats + slot / 2), bar: b,
          slot: +slot, dev: null });
      }
    }
    run = { expected, extras: 0, beat };
    const end = clock.timeOf(bars * p.beats);
    offOnset = engine.on('onset', (o) => {
      if (!run) return;
      const t = engine.frameTime(o.frame) - lat - BIAS.strum;
      if (t < clock.timeOf(0) - eighth / 2 || t > end) return;
      let best = null;
      for (const e of expected) {
        if (e.dev != null) continue;
        const d = t - e.t;
        if (Math.abs(d) <= eighth * 0.5 &&
          (!best || Math.abs(d) < Math.abs(best.d))) best = { e, d };
      }
      if (best) {
        best.e.dev = best.d;
        markCell(best.e, beat);
      } else {
        run.extras++;
      }
    });
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!run) return;
      const now = engine.ctx.currentTime - clock.lag;
      const k = Math.floor((now - clock.timeOf(0)) / eighth + 0.5);
      const cells = p.beats * 2;
      $$('.cell', grid).forEach((c, i) => c.classList.toggle('now',
        k >= 0 && k < bars * cells && k % cells === i));
    };
    loop();
    runBtn.textContent = 'Stop';
  };

  const offClick = delegate(root, 'button, input', (t) => {
    if (t.dataset.pattern) {
      pattern = t.dataset.pattern;
      stop();
      drawControls();
    } else if (t.dataset.bpm) {
      bpm = clamp(bpm + +t.dataset.bpm, 40, 160);
      stop();
      drawControls();
    } else if (t.dataset.bars) {
      bars = +t.dataset.bars;
      drawControls();
    } else if (t.dataset.click !== undefined) {
      click = t.checked;
    } else if (t.dataset.act === 'run') {
      if (run) stop();
      else start();
    }
  });
  const offMic = micBar(root);
  return () => {
    stop();
    offClick();
    offMic();
  };
}

// ---------- One-minute changes ----------
export function mountChanges(root, [a, b]) {
  const asked = a && b && CHORDS[a] && CHORDS[b] ? `${a}-${b}` : null;
  let pair = asked || weakestPair();
  let run = null;
  let timer = 0;
  let offOnset = null;
  root.innerHTML = `
    <header class="page-head">${back}<h1>One-minute changes</h1></header>
    <div class="pair-pick"></div>
    <div class="pair-diagrams"></div>
    <div class="readout" aria-live="polite"><div class="note">0</div>
      <div class="cents">clean changes</div></div>
    <p class="instruction">Strum once on each chord, switch, strum
      again. Only clean switches count.</p>
    <div class="run-row"><button type="button" class="btn btn-primary"
      data-act="run">Start the minute</button></div>
    <p class="best fine"></p>`;
  const count = $('.note', root);
  const label = $('.cents', root);
  const instr = $('.instruction', root);
  const runBtn = $('[data-act=run]', root);
  const draw = () => {
    history.replaceState(null, '', '#changes-' + pair);
    const options = PAIRS.includes(pair) ? PAIRS : [pair, ...PAIRS];
    $('.pair-pick', root).innerHTML = chips(options.map((p) => [p,
      p.split('-').map(chordLabel).join(' and ')]), pair, 'pair');
    $('.pair-diagrams', root).innerHTML = pair.split('-').map((c) =>
      `<figure>${chordSVG(c)}<figcaption>${esc(chordLabel(c))}
      </figcaption></figure>`).join('');
    const best = (store.data().changes[pair] || {}).best;
    $('.best', root).textContent = best ? `Your best: ${best}.` : '';
  };
  draw();
  const stop = (save) => {
    clearInterval(timer);
    if (offOnset) offOnset();
    offOnset = null;
    if (run && save) {
      store.recordChanges(pair, run.count);
      instr.textContent = `${run.count} clean changes in a minute.`;
      draw();
    }
    run = null;
    runBtn.textContent = 'Start the minute';
  };
  const start = () => {
    if (!engine.running) {
      needMic(root);
      return;
    }
    const chordsInPair = pair.split('-');
    run = { count: 0, last: null, end: 0 };
    count.textContent = '0';
    let countdown = 3;
    label.textContent = 'get ready';
    instr.textContent = `Starting in ${countdown}…`;
    runBtn.textContent = 'Stop';
    timer = setInterval(() => {
      if (!run) return;
      if (countdown > 0) {
        countdown--;
        instr.textContent = countdown ? `Starting in ${countdown}…`
          : 'Go!';
        if (!countdown) run.end = performance.now() + 60000;
        return;
      }
      const left = Math.max(0, Math.ceil((run.end - performance.now()) /
        1000));
      label.textContent = `clean changes, ${left} s left`;
      if (left <= 0) stop(true);
    }, 200);
    offOnset = engine.on('onset', (o) => {
      if (!run || !run.end) return;
      const s = o.frame + engine.ms(0.035);
      engine.at(s + 4096, () => {
        if (!run) return;
        const x = engine.read(s, 4096);
        if (!x) return;
        const c = classifyChord(analyzeWindow(x, engine.sr), CHORD_ORDER,
          0.6);
        if (!c || !chordsInPair.includes(c.name)) {
          instr.textContent = 'That one wasn’t clean.';
          return;
        }
        if (run.last && run.last !== c.name) {
          run.count++;
          count.textContent = String(run.count);
        }
        run.last = c.name;
        instr.textContent = `Heard ${chordLabel(c.name)}.`;
      });
    });
  };
  const offClick = delegate(root, 'button', (t) => {
    if (t.dataset.pair) {
      stop(false);
      pair = t.dataset.pair;
      count.textContent = '0';
      label.textContent = 'clean changes';
      draw();
    } else if (t.dataset.act === 'run') {
      if (run) stop(false);
      else start();
    }
  });
  const offMic = micBar(root);
  return () => {
    stop(false);
    offClick();
    offMic();
  };
}

// ---------- Calibration ----------
export function mountCalibrate(root) {
  const current = () => {
    const l = store.settings().latency;
    return l == null ? 'Not calibrated on this device yet.'
      : `Calibrated: ${Math.round(l * 1000)} ms round trip `
        + `(${store.settings().calibratedBy === 'strum' ? 'by strumming'
          : 'automatic'}).`;
  };
  root.innerHTML = `
    <header class="page-head">${back}<h1>Timing calibration</h1>
      <p class="lede">Phones take a moment to play the click and to hear
        your strum. Measuring that delay makes early and late accurate.</p>
    </header>
    <ol class="steps">
      <li>Turn the volume up and take headphones off.</li>
      <li>Keep quiet for 5 seconds while it beeps 8 times.</li>
    </ol>
    <div class="run-row"><button type="button" class="btn btn-primary"
      data-act="auto">Calibrate</button></div>
    <p class="status" aria-live="polite">${esc(current())}</p>
    <div class="fallback" hidden>
      <p>Couldn’t hear the beeps (are headphones on?). You can calibrate
        by strumming instead: after four count-in clicks, strum exactly
        on each of the next eight.</p>
      <div class="run-row"><button type="button" class="btn btn-secondary"
        data-act="strum">Calibrate by strumming</button></div>
    </div>`;
  const status = $('.status', root);
  const fallback = $('.fallback', root);
  let busy = false;
  const ensureMic = async () => {
    if (engine.running) return true;
    try {
      await engine.start();
      return true;
    } catch (e) {
      status.textContent = 'Start the microphone first.';
      return false;
    }
  };
  const off = delegate(root, '[data-act]', async (t) => {
    if (busy || !(await ensureMic())) return;
    busy = true;
    if (t.dataset.act === 'auto') {
      status.textContent = 'Listening for the beeps…';
      const l = await calibrateAuto();
      if (l == null) {
        status.textContent = 'Didn’t hear the beeps clearly.';
        fallback.hidden = false;
      } else {
        store.setSetting('latency', l);
        store.setSetting('calibratedBy', 'auto');
        status.textContent = current();
        fallback.hidden = true;
      }
    } else {
      status.textContent = 'Four clicks to count in, then strum on each…';
      const l = await calibrateByStrum((n) => {
        status.textContent = `Heard ${n} of 8 strums…`;
      });
      if (l == null) {
        status.textContent = 'Not enough steady strums. Try again, '
          + 'strumming right on each click.';
      } else {
        store.setSetting('latency', l);
        store.setSetting('calibratedBy', 'strum');
        status.textContent = current();
      }
    }
    busy = false;
  });
  const offMic = micBar(root);
  return () => {
    off();
    offMic();
  };
}
