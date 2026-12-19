// Songs: scored strum-along practice and a chord sheet for playing
// with the recording. Charts carry chords only, never lyrics.
import { engine, Clock, BIAS, defaultLatency } from './audio.js';
import { analyzeWindow, classifyChord } from './dsp.js';
import { CHORD_ORDER, chordLabel } from './music.js';
import { SONGS, PAIRS, song as findSong, drillSegments } from './content.js';
import * as store from './store.js';
import { esc, $, $$, chips, chordSVG, micBar, needMic, delegate, pct,
  clamp } from './ui.js';

export function mountSongs(root) {
  const d = store.data();
  root.innerHTML = `
    <header class="page-head"><h1>Songs</h1>
      <p class="lede">Strum along at your own speed, then play with the
        recording.</p></header>
    <ul class="tool-list">${SONGS.map((s) => {
    const best = d.songs[s.id] ? Object.keys(d.songs[s.id].best)
      .map(Number).sort((a, b) => b - a)[0] : 0;
    return `<li><a href="#song-${s.id}"><span class="what">${esc(s.title)}
      </span><span class="why">${esc(s.artist)}. Chords: ${s.chords.map(
    chordLabel).join(', ')}${best ? `. Practised up to ${best}% speed`
    : ''}</span></a></li>`;
  }).join('')}</ul>`;
}

function barsHTML(songDef, partId, results = null, offset = 0) {
  const part = songDef.parts[partId];
  let seg = offset;
  return `<div class="bars">${part.bars.map((bar) => {
    const chords = bar.split(/\s+/);
    const cells = chords.map((c) => {
      const r = results ? results[seg] : null;
      seg++;
      return `<span class="bar-chord${r ? ' r-' + r : ''}" data-seg="${
        seg - 1}">${esc(chordLabel(c))}</span>`;
    }).join('');
    return `<span class="bar">${cells}</span>`;
  }).join('')}</div>`;
}

export function mountSong(root, [id]) {
  const s = findSong(id);
  if (!s) {
    root.innerHTML = '<p>Song not found. <a href="#songs">All songs</a></p>';
    return null;
  }
  let view = 'practice';
  let drillId = s.drills[0].id;
  let speed = 0.6;
  let run = null;
  let raf = 0;
  let offOnset = null;
  const clock = new Clock();

  root.innerHTML = `
    <header class="page-head"><a class="back" href="#songs">Songs</a>
      <h1>${esc(s.title)}</h1>
      <p class="lede">${esc(s.artist)}. ${esc(s.keyNote)}</p>
    </header>
    <div class="song-chords">${s.chords.map((c) => `<a href="#chord-${c}"
      class="mini-chord">${chordSVG(c, null, true)}<span>${esc(
      chordLabel(c))}</span></a>`).join('')}</div>
    <div class="view-pick"></div>
    <div class="song-body"></div>`;
  const body = $('.song-body', root);

  const segsFor = () => drillSegments(s, s.drills.find((d) =>
    d.id === drillId));

  const drawPractice = () => {
    const drill = s.drills.find((d) => d.id === drillId);
    let offset = 0;
    const charts = drill.parts.map((p) => {
      const html = `<h3>${esc(s.parts[p].name)}</h3>${barsHTML(s, p,
        run ? run.results : null, offset)}`;
      offset += s.parts[p].bars.reduce((n, b) => n + b.split(/\s+/).length,
        0);
      return html;
    }).join('');
    body.innerHTML = `
      ${chips(s.drills.map((d) => [d.id, d.name]), drillId, 'drill')}
      <div class="controls">
        <div class="stepper" role="group" aria-label="Speed">
          <button type="button" class="btn btn-quiet" data-speed="-0.05"
            aria-label="Slower">−</button>
          <span class="speed">${pct(speed)} speed, ${Math.round(s.bpm *
            speed)} BPM</span>
          <button type="button" class="btn btn-quiet" data-speed="0.05"
            aria-label="Faster">+</button>
        </div>
      </div>
      <p class="fine">${esc(s.strum)}</p>
      <div class="now-playing" aria-live="polite">
        <div class="np-chord">${run && !run.done ? '' : 'Ready'}</div>
        <div class="np-next"></div>
        <div class="beats">${Array.from({ length: s.beatsPerBar }, () =>
    '<span></span>').join('')}</div>
      </div>
      <div class="charts">${charts}</div>
      <div class="run-row"><button type="button" class="btn btn-primary"
        data-act="run">${run && !run.done ? 'Stop' : 'Start'}</button></div>
      <div class="result" aria-live="polite"></div>
      ${store.settings().latency == null ? `<p class="notice">Timing isn’t
        calibrated on this device yet. <a href="#calibrate">Calibrate
        (5 seconds)</a></p>` : ''}`;
  };

  const drawSheet = () => {
    const parts = s.form.map(([p, times, note]) => {
      if (p === 'fill') {
        return `<div class="sheet-part fill"><h3>${esc(note || 'Fill')}</h3>
          <p class="fine">${esc(s.fillNote || '')}</p></div>`;
      }
      const part = s.parts[p];
      return `<div class="sheet-part"><h3>${esc(part.name)}${times > 1
        ? ` <span class="times">×${times}</span>` : ''}</h3>${note
        ? `<p class="fine">${esc(note)}</p>` : ''}${s.loose
        ? `<p class="order">${esc(part.order)}</p>` : barsHTML(s, p)}</div>`;
    }).join('');
    body.innerHTML = `
      <p class="fine">${esc(s.sheetNote || `Each box is one bar of `
        + `${s.beatsPerBar} beats; two chords in a box get two beats each.`)}
      </p>
      <div class="sheet">${parts}</div>`;
  };

  const draw = () => {
    $('.view-pick', root).innerHTML = chips([['practice', 'Practice'],
      ['sheet', 'Chord sheet']], view, 'view');
    if (view === 'practice') drawPractice();
    else drawSheet();
  };

  const stop = () => {
    clock.stop();
    cancelAnimationFrame(raf);
    if (offOnset) offOnset();
    offOnset = null;
  };

  const judge = (seg) => {
    const limit = seg.t0 + Math.max(0.35, (seg.t1 - seg.t0) * 0.5);
    const right = seg.strums.filter((x) => x.chord === seg.chord);
    if (!seg.strums.length) return 'silent';
    if (right.length && right[0].t <= limit) return 'ok';
    if (right.length) return 'late';
    return 'wrong';
  };

  const finish = () => {
    if (!run) return;
    stop();
    const { segs } = run;
    segs.forEach((g, k) => {
      if (!run.results[k]) run.results[k] = judge(g);
    });
    let score = 0;
    const changes = {};
    segs.forEach((g, k) => {
      const r = run.results[k];
      score += r === 'ok' ? 1 : r === 'late' ? 0.5 : 0;
      const prev = segs[k - 1];
      if (prev && prev.chord !== g.chord) {
        const key = `${prev.chord}>${g.chord}`;
        const c = changes[key] || (changes[key] = [0, 0]);
        c[0] += r === 'ok' ? 1 : 0;
        c[1] += 1;
      }
    });
    score /= segs.length;
    store.recordSong(s.id, speed, score, changes);
    const results = run.results;
    run = { results, segs, done: true };
    drawPractice();
    run = null;
    const weak = Object.entries(changes).filter(([, [ok, n]]) => n >= 2 &&
      ok / n < 0.75).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]);
    let tip = '';
    if (weak.length) {
      const [from, to] = weak[0][0].split('>');
      const pair = PAIRS.find((p) => p === `${from}-${to}` ||
        p === `${to}-${from}`) || `${from}-${to}`;
      tip = `<p class="next">The ${chordLabel(from)} to ${chordLabel(to)}
        change caught you most. <a href="#changes-${pair}">Drill it for a
        minute</a>.</p>`;
    } else if (score >= 0.8) {
      tip = `<p class="next">Solid. Try ${pct(Math.min(1, speed + 0.1))}
        speed${speed >= 1 ? ', or play along with the recording' : ''}.</p>`;
    }
    $('.result', body).innerHTML = `<p><strong>${pct(score)}</strong>:
      ${results.filter((r) => r === 'ok').length} of ${segs.length} chords
      changed on time.</p>${tip}`;
  };

  const start = () => {
    if (!engine.running) {
      needMic(root);
      return;
    }
    const segs = segsFor();
    const total = segs.reduce((n, g) => n + g.beats, 0);
    const bpm = s.bpm * speed;
    const lat = store.settings().latency ?? defaultLatency();
    run = { segs, results: [] };
    drawPractice();
    const npChord = $('.np-chord', body);
    const npNext = $('.np-next', body);
    const beats = $$('.beats span', body);
    clock.start({ bpm, beatsPerBar: s.beatsPerBar, countInBars: 1,
      bars: Math.ceil(total / s.beatsPerBar), onEnd: finish,
      onBeat: (b) => {
        beats.forEach((x, k) => x.classList.toggle('on', k === b.inBar));
        if (b.countIn) {
          npChord.textContent = String(b.inBar + 1);
          npNext.textContent = `First: ${chordLabel(segs[0].chord)}`;
        }
      } });
    segs.forEach((g) => {
      g.t0 = clock.timeOf(g.start);
      g.t1 = clock.timeOf(g.start + g.beats);
      g.strums = [];
    });
    offOnset = engine.on('onset', (o) => {
      if (!run) return;
      const t = engine.frameTime(o.frame) - lat - BIAS.strum;
      const g = segs.find((x) => t >= x.t0 - 0.08 && t < x.t1 - 0.08);
      if (!g) return;
      const st = o.frame + engine.ms(0.035);
      engine.at(st + 4096, () => {
        const x = engine.read(st, 4096);
        if (!x) return;
        const c = classifyChord(analyzeWindow(x, engine.sr), CHORD_ORDER,
          0.55);
        g.strums.push({ t, chord: c ? c.name : null });
      });
    });
    let shown = -1;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!run) return;
      const now = engine.ctx.currentTime - clock.lag;
      const k = segs.findIndex((g) => now >= g.t0 && now < g.t1);
      if (k >= 0 && k !== shown) {
        shown = k;
        npChord.textContent = chordLabel(segs[k].chord);
        const nx = segs[k + 1];
        npNext.textContent = nx ? `Next: ${chordLabel(nx.chord)}` : 'Last one';
        $$('.bar-chord', body).forEach((c) => c.classList.toggle('now',
          +c.dataset.seg === k));
      }
      segs.forEach((g, j) => {
        if (!run.results[j] && now > g.t1 + 0.25) {
          run.results[j] = judge(g);
          const cell = $(`.bar-chord[data-seg="${j}"]`, body);
          if (cell) cell.classList.add('r-' + run.results[j]);
        }
      });
    };
    loop();
  };

  const offClick = delegate(root, 'button', (b) => {
    if (b.dataset.view) {
      stop();
      run = null;
      view = b.dataset.view;
      draw();
    } else if (b.dataset.drill) {
      stop();
      run = null;
      drillId = b.dataset.drill;
      drawPractice();
    } else if (b.dataset.speed) {
      if (run) return;
      speed = clamp(Math.round((speed + +b.dataset.speed) * 100) / 100,
        0.5, 1);
      drawPractice();
    } else if (b.dataset.act === 'run') {
      if (run) {
        stop();
        run = null;
        drawPractice();
      } else {
        start();
      }
    }
  });
  draw();
  const offMic = micBar(root);
  return () => {
    stop();
    offClick();
    offMic();
  };
}
