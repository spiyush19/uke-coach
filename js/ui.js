// Shared DOM helpers and widgets: chord diagrams, tab, string
// lights and the microphone bar.
import { CHORDS, STRINGS, chordLabel, noteName, positionFor }
  from './music.js';
import { engine } from './audio.js';

export function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const pct = (x) => Math.round(x * 100) + '%';
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Click delegation that survives re-rendering.
export function delegate(root, selector, fn) {
  const handler = (e) => {
    const t = e.target.closest(selector);
    if (t && root.contains(t)) fn(t, e);
  };
  root.addEventListener('click', handler);
  return () => root.removeEventListener('click', handler);
}

export function chips(items, selected, name = 'pick') {
  return `<div class="chips" role="group">${items.map(([value, label]) =>
    `<button type="button" class="chip" data-${name}="${esc(value)}" `
    + `aria-pressed="${value === selected}">${esc(label)}</button>`)
    .join('')}</div>`;
}

// Where a note lives, for feedback like "D4 (C string, fret 2)".
export function describeNote(midi) {
  const pos = positionFor(midi);
  const name = noteName(midi);
  if (!pos) return name;
  const s = STRINGS[pos.string].name;
  return pos.fret === 0 ? `${name} (open ${s})`
    : `${name} (${s} string, fret ${pos.fret})`;
}

export const STATUS_WORDS = {
  ok: 'ringing',
  muted: 'not ringing',
  open: 'ringing open',
  fretLow: 'one fret low',
  fretHigh: 'one fret high',
};

// Chord diagram: the uke upright and facing you, strings G C E A
// left to right. statuses colour each string after a check.
export function chordSVG(name, statuses = null, small = false) {
  const { frets, fingers } = CHORDS[name];
  const nf = Math.max(4, ...frets);
  const gx = small ? 18 : 30;
  const gy = small ? 18 : 30;
  const left = small ? 12 : 22;
  const top = small ? 14 : 26;
  const w = left * 2 + gx * 3;
  const h = top + gy * nf + (small ? 6 : 30);
  const p = [];
  for (let j = 0; j <= nf; j++) {
    const y = top + j * gy;
    p.push(`<line class="${j ? 'fret' : 'nut'}" x1="${left}" y1="${y}" `
      + `x2="${left + gx * 3}" y2="${y}"/>`);
  }
  for (let i = 0; i < 4; i++) {
    const x = left + i * gx;
    const st = statuses ? ` st-${statuses[i]}` : '';
    p.push(`<line class="str${st}" x1="${x}" y1="${top}" x2="${x}" `
      + `y2="${top + gy * nf}"/>`);
    if (frets[i] === 0) {
      p.push(`<circle class="open-mark" cx="${x}" cy="${top - (small
        ? 7 : 12)}" r="${small ? 3 : 5}"/>`);
    } else {
      const cy = top + (frets[i] - 0.5) * gy;
      p.push(`<circle class="dot" cx="${x}" cy="${cy}" r="${small ? 6.5
        : 11}"/>`);
      if (!small) {
        p.push(`<text class="finger" x="${x}" y="${cy}">${fingers[i]}</text>`);
      }
    }
    if (!small) {
      p.push(`<text class="sname${st}" x="${x}" y="${top + gy * nf + 19}">`
        + `${STRINGS[i].name}</text>`);
    }
  }
  const label = `${chordLabel(name)}: ` + frets.map((f, i) =>
    `${STRINGS[i].name} ${f ? 'fret ' + f : 'open'}`).join(', ');
  return `<svg class="diagram${small ? ' small' : ''}" viewBox="0 0 ${w} ${h}"`
    + ` width="${w}" height="${h}" role="img" aria-label="${esc(label)}">`
    + `${p.join('')}</svg>`;
}

// Tab as SVG rows (A line on top), wrapped to fit `width`.
// marks: { index: 'ok' | 'bad' | 'late' | 'miss' } for playable
// events (notes, chords, stacked notes, rests) in order.
export function tabSVG(events, { width = 340, current = -1, marks = {} } = {}) {
  const colW = 30;
  const barW = 12;
  const padL = 20;
  const rowH = 76;
  const rows = [];
  let row = [];
  let x = padL;
  let idx = 0;
  const flush = () => {
    if (row.length) rows.push(row);
    row = [];
    x = padL;
  };
  for (const ev of events) {
    if (ev.kind === 'break') {
      flush();
      continue;
    }
    if (ev.kind === 'bar') {
      if (row.length) {
        row.push({ bar: true, x: x + barW / 2 });
        x += barW;
      }
      continue;
    }
    if (x + colW > width) flush();
    row.push({ ev, x: x + colW / 2, i: idx++ });
    x += colW;
  }
  flush();
  const out = [];
  rows.forEach((r, ri) => {
    const y0 = ri * rowH + 24;
    const last = r[r.length - 1];
    const right = Math.min(width - 2, last.x + colW / 2);
    ['A', 'E', 'C', 'G'].forEach((s, k) => {
      const y = y0 + k * 13;
      out.push(`<text class="tab-s" x="7" y="${y}">${s}</text>`);
      out.push(`<line class="tab-line" x1="${padL - 4}" y1="${y}" `
        + `x2="${right}" y2="${y}"/>`);
    });
    for (const item of r) {
      if (item.bar) {
        if (item === last) continue;
        out.push(`<line class="tab-bar" x1="${item.x}" y1="${y0}" `
          + `x2="${item.x}" y2="${y0 + 39}"/>`);
        continue;
      }
      const { ev, i } = item;
      const mark = marks[i] ? ` m-${marks[i]}` : '';
      if (i === current) {
        out.push(`<rect class="tab-cur" x="${item.x - 13}" y="${y0 - 11}" `
          + `width="26" height="61" rx="8"/>`);
      }
      if (ev.kind === 'note' || ev.kind === 'shape') {
        const notes = ev.kind === 'note' ? [ev] : ev.notes;
        for (const n of notes) {
          const y = y0 + (3 - n.string) * 13;
          out.push(`<text class="tab-n${mark}" x="${item.x}" y="${y}">`
            + `${n.fret}</text>`);
        }
      } else if (ev.kind === 'chord') {
        out.push(`<text class="tab-chord${mark}" x="${item.x}" `
          + `y="${y0 + 19.5}">${esc(ev.chord.replace('Bm7', 'Bm'))}</text>`);
      }
    }
  });
  const height = Math.max(1, rows.length) * rowH;
  return `<svg class="tab" viewBox="0 0 ${width} ${height}" width="${width}" `
    + `height="${height}" role="img" aria-label="Tab with ${idx} notes">`
    + `${out.join('')}</svg>`;
}

// Four strings, G C E A, as lights. state per string: ok, muted,
// open, fretLow, fretHigh, active, done or null.
export function stringLights(states = [null, null, null, null],
  notes = ['', '', '', '']) {
  return `<div class="strings">${STRINGS.map((s, i) => {
    const st = states[i];
    return `<div class="string${st ? ' s-' + st : ''}">`
      + `<span class="string-line"></span>`
      + `<span class="string-name">${s.name}</span>`
      + `<span class="string-note">${esc(notes[i] || '')}</span></div>`;
  }).join('')}</div>`;
}

// ---------- Microphone bar ----------
export function micError(err) {
  switch (err && err.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Microphone access is blocked. Allow it in your browser’s '
        + 'site settings for this page, then tap Start listening again.';
    case 'NotFoundError':
      return 'No microphone was found on this device.';
    case 'NotReadableError':
      return 'Another app is using the microphone. Close it and try '
        + 'again.';
    case 'InsecureContext':
      return 'The microphone only works on https pages, such as GitHub '
        + 'Pages, or on localhost.';
    case 'NotSupportedError':
      return 'This browser can’t share the microphone. Try Chrome or '
        + 'Safari.';
    default:
      return 'The microphone didn’t start. Reload the page and try '
        + 'again.';
  }
}

export function micBar(host, why = 'Nothing is recorded or uploaded; '
  + 'listening happens on this device.') {
  const bar = el(`<div class="micbar">
    <div class="mic-idle">
      <button type="button" class="btn btn-primary" data-mic="start">
        Start listening</button>
      <p class="mic-why">${esc(why)}</p>
      <p class="mic-err" role="alert" hidden></p>
    </div>
    <div class="mic-live" hidden>
      <span class="meter" aria-hidden="true"><span></span></span>
      <span class="mic-state">Listening</span>
      <button type="button" class="btn btn-quiet" data-mic="stop">Stop
      </button>
    </div>
  </div>`);
  const idle = $('.mic-idle', bar);
  const live = $('.mic-live', bar);
  const err = $('.mic-err', bar);
  const fill = $('.meter span', bar);
  const render = () => {
    idle.hidden = engine.running;
    live.hidden = !engine.running;
  };
  $('[data-mic=start]', bar).addEventListener('click', async () => {
    err.hidden = true;
    try {
      await engine.start();
    } catch (e) {
      err.textContent = micError(e);
      err.hidden = false;
    }
    render();
  });
  $('[data-mic=stop]', bar).addEventListener('click', () => {
    engine.stop();
    render();
  });
  const off = engine.on('state', render);
  let raf = 0;
  const tick = () => {
    if (engine.running) {
      const v = Math.min(1, Math.sqrt(engine.level) * 3.5);
      fill.style.transform = `scaleX(${v.toFixed(3)})`;
    }
    raf = requestAnimationFrame(tick);
  };
  tick();
  host.appendChild(bar);
  render();
  return () => {
    off();
    cancelAnimationFrame(raf);
    bar.remove();
  };
}

// Shown when a tool needs the mic but it isn't on.
export function needMic(host) {
  const b = $('.micbar', host);
  if (!b) return;
  b.classList.remove('nudge');
  void b.offsetWidth;
  b.classList.add('nudge');
}
