// Tunes: built-in tunes and your own tabs, played note by note.
import { engine, Clock, BIAS, defaultLatency } from './audio.js';
import { analyzeWindow, detectNote, noteMatches, judgeChord,
  soundingNotes } from './dsp.js';
import { CHORD_ORDER, STRINGS, chordLabel, noteName, parseScore,
  parseUserTab, playable } from './music.js';
import { TUNES, tune as findTune } from './content.js';
import * as store from './store.js';
import { esc, $, chips, chordSVG, tabSVG, micBar, needMic, delegate,
  pct, describeNote, clamp } from './ui.js';

export function mountTunes(root) {
  const d = store.data();
  const best = (id) => {
    const t = d.tunes[id];
    return t ? Math.max(t.follow || 0, t.timed || 0) : 0;
  };
  root.innerHTML = `
    <header class="page-head"><a class="back" href="#practice">Practice</a>
      <h1>Tunes</h1>
      <p class="lede">Play a tune note by note. In follow mode the app
        waits for each right note; timed mode adds a click.</p>
    </header>
    <ul class="tool-list">${TUNES.map((t) => `<li><a href="#tune-${t.id}">
      <span class="what">${esc(t.title)}</span>
      <span class="why">${esc(t.about)}${best(t.id)
  ? `. Best: ${pct(best(t.id))}` : ''}</span></a></li>`).join('')}
    </ul>
    <h2>Your tabs</h2>
    ${d.myTabs.length ? `<ul class="tool-list">${d.myTabs.map((t) => `<li>
      <a href="#tune-tab-${t.id}"><span class="what">${esc(t.name)}</span>
      <span class="why">${best('tab-' + t.id) ? 'Best: '
    + pct(best('tab-' + t.id)) : 'Not played yet'}</span></a></li>`)
    .join('')}</ul>` : `<p class="fine">Paste a uke tab you found
      online, or type notes like E3 E3 A0, and the app coaches you through
      it.</p>`}
    <div class="run-row"><a class="btn btn-secondary" href="#tab-edit">Add a
      tab</a></div>`;
}

function loadTune(id) {
  if (id.startsWith('tab-')) {
    const tab = store.data().myTabs.find((t) => 'tab-' + t.id === id);
    if (!tab) return null;
    return { title: tab.name, events: parseUserTab(tab.text).events,
      storeId: id, def: null, tab };
  }
  const def = findTune(id);
  if (!def) return null;
  return { title: def.title, events: parseScore(def.score), storeId: id,
    def };
}

function cardFor(ev) {
  if (!ev) return '<div class="note-card done">Done</div>';
  if (ev.kind === 'note') {
    const s = STRINGS[ev.string].name;
    return `<div class="note-card"><span class="nc-string">${s} string${
  ev.fret === 0 ? '' : ', fret'}</span><span class="nc-fret">${
  ev.fret === 0 ? 'open' : ev.fret}</span><span class="nc-note">${
  noteName(ev.midi)}</span></div>`;
  }
  if (ev.kind === 'chord') {
    return `<div class="note-card chord"><span class="nc-string">Strum
      </span><span class="nc-fret">${esc(chordLabel(ev.chord))}</span>
      ${chordSVG(ev.chord, null, true)}</div>`;
  }
  return `<div class="note-card"><span class="nc-string">Together</span>
    <span class="nc-fret small">${ev.notes.map((n) =>
    STRINGS[n.string].name + n.fret).join(' ')}</span></div>`;
}

function nextText(list, i) {
  const after = list.slice(i + 1, i + 4);
  if (!after.length) return '';
  return 'Then: ' + after.map((e) => e.kind === 'note'
    ? `${STRINGS[e.string].name}${e.fret}` : e.kind === 'chord'
      ? chordLabel(e.chord) : 'notes together').join(', ');
}

// Is the sound after an onset the expected event?
function judgeEvent(ev, after, before) {
  if (ev.kind === 'note') {
    const det = detectNote(after, before, engine.sr);
    if (!det) return null;
    return { ok: noteMatches(det, ev.midi), heard: describeNote(det.midi) };
  }
  const a = analyzeWindow(after, engine.sr);
  if (a.energy < 0.004) return null;
  if (ev.kind === 'chord') {
    const j = judgeChord(a, ev.chord, CHORD_ORDER, 'relaxed');
    return { ok: j.verdict === 'clean' || j.verdict === 'almost',
      heard: j.best ? chordLabel(j.best.name) : '' };
  }
  const notes = soundingNotes(a.acts, 0.15).map((n) => n.midi);
  const need = ev.notes.map((n) => n.midi);
  const hit = need.filter((m) => notes.includes(m)).length;
  return { ok: hit >= Math.ceil(need.length * 0.7),
    heard: notes.slice(0, 4).map((m) => noteName(m)).join(' ') };
}

export function mountTune(root, [id]) {
  const t = loadTune(id);
  if (!t) {
    root.innerHTML = '<p>Tune not found. <a href="#tunes">All tunes</a></p>';
    return null;
  }
  const list = playable(t.events).filter((e) => e.kind !== 'rest');
  const width = Math.min(560, Math.max(280, root.clientWidth - 8));
  let mode = 'follow';
  let speed = 0.8;
  let i = 0;
  let marks = {};
  let attempts = {};
  let busy = false;
  let timed = null;
  const clock = new Clock();
  let raf = 0;
  let offOnset = null;

  // Map playable-with-rests indices (used by the tab) to list indices.
  const all = playable(t.events);
  const tabIndex = [];
  all.forEach((e, k) => {
    if (e.kind !== 'rest') tabIndex.push(k);
  });

  root.innerHTML = `
    <header class="page-head"><a class="back" href="#tunes">Tunes</a>
      <h1>${esc(t.title)}</h1>
      ${t.tab ? `<p class="lede"><a href="#tab-edit-${t.tab.id}">Edit this
        tab</a></p>` : ''}
    </header>
    ${t.def ? chips([['follow', 'Follow'], ['timed', 'Timed']], mode,
    'mode') : ''}
    <div class="timed-controls" hidden>
      <div class="stepper" role="group" aria-label="Speed">
        <button type="button" class="btn btn-quiet" data-speed="-0.1"
          aria-label="Slower">−</button><span class="speed"></span>
        <button type="button" class="btn btn-quiet" data-speed="0.1"
          aria-label="Faster">+</button></div>
    </div>
    <div class="tune-stage">
      <div class="card-host" aria-live="polite"></div>
      <p class="tune-next fine"></p>
      <p class="tune-msg"></p>
    </div>
    <div class="tab-host"></div>
    <div class="run-row">
      <button type="button" class="btn btn-secondary" data-act="restart">
        Start over</button>
      <button type="button" class="btn btn-primary" data-act="timed"
        hidden>Start</button>
    </div>
    <div class="result" aria-live="polite"></div>`;
  const cardHost = $('.card-host', root);
  const nextEl = $('.tune-next', root);
  const msg = $('.tune-msg', root);
  const tabHost = $('.tab-host', root);
  const result = $('.result', root);
  const timedBtn = $('[data-act=timed]', root);

  const render = () => {
    const tabMarks = {};
    Object.entries(marks).forEach(([k, v]) => {
      tabMarks[tabIndex[k]] = v;
    });
    const cur = i < list.length ? tabIndex[i] : -1;
    tabHost.innerHTML = tabSVG(t.events, { width, current: cur,
      marks: tabMarks });
    cardHost.innerHTML = cardFor(list[i]);
    nextEl.textContent = nextText(list, i);
    $('.timed-controls', root).hidden = mode !== 'timed';
    timedBtn.hidden = mode !== 'timed';
    if (t.def) {
      $('.speed', root).textContent = `${Math.round(t.def.bpm * speed)} BPM`;
    }
  };

  const finishFollow = () => {
    const first = list.filter((_, k) => !attempts[k]).length;
    const acc = list.length ? first / list.length : 0;
    store.recordTune(t.storeId, 'follow', acc);
    result.innerHTML = `<p><strong>${pct(acc)}</strong> right first time
      (${first} of ${list.length}).</p><p class="next">${acc >= 0.8
  ? (t.def ? 'Ready for timed mode.' : 'Nice work.')
  : 'Play it again; the tricky notes are marked in the tab.'}</p>`;
    msg.textContent = '';
  };

  const restart = () => {
    clock.stop();
    cancelAnimationFrame(raf);
    timed = null;
    i = 0;
    marks = {};
    attempts = {};
    result.innerHTML = '';
    msg.textContent = mode === 'follow'
      ? 'Play the highlighted note. Take your time.' : '';
    timedBtn.textContent = 'Start';
    render();
  };

  // ----- Follow mode -----
  const onFollow = (o) => {
    if (busy || i >= list.length) return;
    busy = true;
    const ev = list[i];
    const start = o.frame + engine.ms(0.03);
    const n = 4096;
    engine.at(start + n, () => {
      busy = false;
      const after = engine.read(start, n);
      const before = engine.read(o.frame - engine.ms(0.01) - n, n);
      if (!after || i >= list.length || list[i] !== ev) return;
      const r = judgeEvent(ev, after, before);
      if (!r) return;
      if (r.ok) {
        marks[i] = attempts[i] ? 'late' : 'ok';
        i++;
        msg.textContent = i >= list.length ? '' : 'Right.';
        render();
        if (i >= list.length) finishFollow();
      } else {
        attempts[i] = (attempts[i] || 0) + 1;
        marks[i] = 'bad';
        msg.textContent = `Heard ${r.heard}. Try again.`;
        render();
      }
    });
  };

  // ----- Timed mode -----
  const startTimed = () => {
    if (!engine.running) {
      needMic(root);
      return;
    }
    restart();
    const def = t.def;
    const bpm = Math.round(def.bpm * speed);
    const beat = 60 / bpm;
    let pos = -def.pickup;
    const starts = [];
    for (const e of all) {
      starts.push(pos);
      pos += e.dur;
    }
    const bars = Math.ceil(pos / def.timeSig);
    clock.start({ bpm, beatsPerBar: def.timeSig, countInBars: 1, bars,
      onEnd: () => finishTimed() });
    const lat = store.settings().latency ?? defaultLatency();
    const exp = list.map((ev, k) => ({ ev, k,
      t: clock.timeOf(starts[tabIndex[k]]),
      win: Math.min(0.25, 0.5 * ev.dur * beat), result: null }));
    timed = { exp, lat, beat };
    timedBtn.textContent = 'Stop';
    msg.textContent = 'Count in, then play with the click.';
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!timed) return;
      const now = engine.ctx.currentTime - clock.lag;
      let cur = -1;
      for (const e of exp) {
        if (e.t - 0.05 <= now) cur = e.k;
        if (e.result == null && now > e.t + e.win + 0.25) {
          e.result = 'miss';
          marks[e.k] = 'miss';
        }
      }
      if (cur !== i && cur >= 0) {
        i = cur;
        render();
      }
    };
    loop();
  };

  const onTimed = (o) => {
    if (!timed) return;
    const tt = engine.frameTime(o.frame) - timed.lat - BIAS.pluck;
    let best = null;
    for (const e of timed.exp) {
      if (e.result != null) continue;
      const d = tt - e.t;
      if (Math.abs(d) <= e.win && (!best || Math.abs(d) < Math.abs(best.d))) {
        best = { e, d };
      }
    }
    if (!best) return;
    const { e, d } = best;
    e.result = 'pending';
    const start = o.frame + engine.ms(0.03);
    const n = 4096;
    engine.at(start + n, () => {
      const after = engine.read(start, n);
      const before = engine.read(o.frame - engine.ms(0.01) - n, n);
      const r = after ? judgeEvent(e.ev, after, before) : null;
      const good = Math.max(0.05, 0.1 * timed.beat);
      if (!r || !r.ok) e.result = 'bad';
      else e.result = Math.abs(d) <= good ? 'ok' : 'late';
      marks[e.k] = e.result;
      render();
    });
  };

  const finishTimed = () => {
    if (!timed) return;
    const { exp } = timed;
    cancelAnimationFrame(raf);
    let score = 0;
    let ok = 0;
    for (const e of exp) {
      if (e.result === 'ok') {
        score += 1;
        ok++;
      } else if (e.result === 'late') score += 0.5;
      else if (!e.result || e.result === 'pending') marks[e.k] = 'miss';
    }
    score /= exp.length;
    store.recordTune(t.storeId, 'timed', score);
    timed = null;
    timedBtn.textContent = 'Start';
    i = list.length;
    render();
    result.innerHTML = `<p><strong>${pct(score)}</strong>: ${ok} of
      ${exp.length} notes right and on time.</p><p class="next">${score >=
      0.8 ? 'Try it a little faster.' : 'Slow it down and try again.'}</p>`;
  };

  offOnset = engine.on('onset', (o) => {
    if (mode === 'follow') onFollow(o);
    else onTimed(o);
  });
  const offClick = delegate(root, 'button', (b) => {
    if (b.dataset.mode) {
      mode = b.dataset.mode;
      root.querySelectorAll('[data-mode]').forEach((x) =>
        x.setAttribute('aria-pressed', x.dataset.mode === mode));
      restart();
    } else if (b.dataset.speed) {
      speed = clamp(Math.round((speed + +b.dataset.speed) * 10) / 10,
        0.5, 1.2);
      render();
    } else if (b.dataset.act === 'restart') {
      restart();
    } else if (b.dataset.act === 'timed') {
      if (timed) finishTimed();
      else startTimed();
    }
  });
  restart();
  const offMic = micBar(root);
  return () => {
    clock.stop();
    cancelAnimationFrame(raf);
    if (offOnset) offOnset();
    offClick();
    offMic();
  };
}

// ---------- Tab editor ----------
export function mountTabEdit(root, [id]) {
  const existing = id ? store.data().myTabs.find((t) => t.id === id) : null;
  const width = Math.min(560, Math.max(280, root.clientWidth - 8));
  root.innerHTML = `
    <header class="page-head"><a class="back" href="#tunes">Tunes</a>
      <h1>${existing ? 'Edit tab' : 'Add a tab'}</h1></header>
    <label class="field"><span>Name</span>
      <input name="name" maxlength="60" autocomplete="off"
        placeholder="Tujhe Dekha To, hook"></label>
    <label class="field"><span>Tab</span>
      <textarea name="text" rows="9" spellcheck="false" autocapitalize="off"
        placeholder="A|-----0-2-3-|&#10;E|---3-------|&#10;C|-2---------|&#10;G|-----------|"></textarea></label>
    <p class="fine">Paste a four-line uke tab (A string on top), or type
      notes such as E3 E3 A0: the string letter, then the fret. Pick tabs
      written for standard GCEA tuning.</p>
    <div class="preview" aria-live="polite"></div>
    <div class="run-row">
      <button type="button" class="btn btn-primary" data-act="save">Save tab
      </button>
      ${existing ? '<button type="button" class="btn btn-quiet" '
    + 'data-act="delete">Delete</button>' : ''}
    </div>`;
  const name = $('[name=name]', root);
  const text = $('[name=text]', root);
  const preview = $('.preview', root);
  if (existing) {
    name.value = existing.name;
    text.value = existing.text;
  }
  let parsed = { events: [], warnings: [] };
  const update = () => {
    parsed = parseUserTab(text.value);
    const n = playable(parsed.events).length;
    preview.innerHTML = text.value.trim() ? `<p>${n} note${n === 1 ? ''
      : 's'} found.</p>${parsed.warnings.slice(0, 3).map((w) =>
      `<p class="warn">${esc(w)}</p>`).join('')}${n ? tabSVG(parsed.events,
      { width }) : ''}` : '';
  };
  update();
  let deb = 0;
  const onInput = () => {
    clearTimeout(deb);
    deb = setTimeout(update, 200);
  };
  text.addEventListener('input', onInput);
  let armed = false;
  const off = delegate(root, '[data-act]', (b) => {
    if (b.dataset.act === 'save') {
      update();
      if (!playable(parsed.events).length) {
        preview.innerHTML = '<p class="warn">No notes found yet. Paste a '
          + 'tab or type notes like E3 A0.</p>';
        return;
      }
      const tab = { id: existing ? existing.id : Date.now().toString(36),
        name: name.value.trim() || 'My tab', text: text.value };
      store.saveTab(tab);
      location.hash = '#tune-tab-' + tab.id;
    } else if (b.dataset.act === 'delete') {
      if (!armed) {
        armed = true;
        b.textContent = 'Tap again to delete';
        return;
      }
      store.deleteTab(existing.id);
      location.hash = '#tunes';
    }
  });
  return () => {
    off();
    text.removeEventListener('input', onInput);
  };
}
