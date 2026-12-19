// Progress: practice history, records and settings.
import * as store from './store.js';
import { engine } from './audio.js';
import { CHORD_ORDER, chordLabel } from './music.js';
import { TUNES, SONGS, PATTERNS, PATTERN_ORDER, LESSONS } from './content.js';
import { esc, $, chips, delegate, pct } from './ui.js';
import { lessonDone } from './views-learn.js';

export const SENSITIVITY = { relaxed: 1.3, normal: 1, strict: 0.85 };

export function applySettings() {
  const st = store.settings();
  engine.clickVolume = st.clickVolume;
  if (engine.detector) {
    engine.detector.sensitivity = SENSITIVITY[st.sensitivity] || 1;
  }
}

function days(n) {
  const out = [];
  const d = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d);
    x.setDate(d.getDate() - i);
    out.push({ key: store.dayKey(x), label: x.getDate(),
      minutes: store.minutesOn(store.dayKey(x)) });
  }
  return out;
}

export function mountProgress(root) {
  let armed = false;
  const render = () => {
    const d = store.data();
    const st = store.settings();
    const hist = days(28);
    const max = Math.max(45, ...hist.map((x) => x.minutes));
    const done = LESSONS.filter(lessonDone).length;
    const chordRows = CHORD_ORDER.filter((c) => d.chords[c]).map((c) => {
      const s = d.chords[c];
      return `<li><span class="what">${esc(chordLabel(c))}</span><span>${
        pct(s.clean / s.tries)} clean of ${s.tries}</span></li>`;
    });
    const changeRows = Object.entries(d.changes).map(([p, v]) =>
      `<li><span class="what">${p.split('-').map(chordLabel).join(' and ')}
      </span><span>best ${v.best} a minute</span></li>`);
    const rhythmRows = PATTERN_ORDER.filter((p) => store.bestRhythmBpm(p,
      0.8)).map((p) => `<li><span class="what">${esc(PATTERNS[p].name)}
      </span><span>${store.bestRhythmBpm(p, 0.8)} BPM</span></li>`);
    const tuneRows = TUNES.filter((t) => d.tunes[t.id]).map((t) => {
      const v = d.tunes[t.id];
      return `<li><span class="what">${esc(t.title)}</span><span>${
        pct(v.follow || 0)} follow${v.timed ? `, ${pct(v.timed)} timed`
        : ''}</span></li>`;
    });
    const songRows = SONGS.filter((s) => d.songs[s.id]).map((s) => {
      const best = Object.entries(d.songs[s.id].best).filter(([, v]) =>
        v >= 0.75).map(([k]) => +k).sort((a, b) => b - a)[0];
      return `<li><span class="what">${esc(s.title)}</span><span>${best
        ? `75%+ at ${best}% speed` : 'keep going'}</span></li>`;
    });
    const section = (title, rows, empty) => `<section class="records">
      <h2>${title}</h2>${rows.length ? `<ul class="rows">${rows.join('')}
      </ul>` : `<p class="fine">${empty}</p>`}</section>`;
    root.innerHTML = `
      <header class="page-head"><h1>Progress</h1>
        <p class="lede">${store.streak() ? `${store.streak()}-day streak.`
    : 'No streak yet: play 5 minutes today to start one.'} ${done} of
          ${LESSONS.length} lessons done.</p></header>
      <section class="history">
        <h2>Last four weeks</h2>
        <div class="days" role="img" aria-label="Minutes played each day">
          ${hist.map((x) => `<span class="day${x.minutes >= 5 ? ' on'
    : ''}" style="--h:${Math.round((x.minutes / max) * 100)}%"
            title="${x.key}: ${Math.round(x.minutes)} min"></span>`).join('')}
        </div>
        <p class="fine">Minutes of actual playing per day. A day counts
          toward the streak at 5 minutes.</p>
      </section>
      ${section('Chords', chordRows, 'Chord checks will show up here.')}
      ${section('One-minute changes', changeRows, 'No timed minutes yet.')}
      ${section('Rhythm', rhythmRows, 'Score 80% in the rhythm trainer to '
        + 'record a tempo.')}
      ${section('Tunes', tuneRows, 'No tunes played yet.')}
      ${section('Songs', songRows, 'No song practice yet.')}
      <section class="settings">
        <h2>Settings</h2>
        <div class="setting"><span class="what">How strict the chord check
          is</span>${chips([['relaxed', 'Relaxed'], ['normal', 'Normal'],
  ['strict', 'Strict']], st.sensitivity, 'sens')}
          <p class="fine">Relaxed hears softer strums and forgives more;
            use it if clean chords get flagged.</p></div>
        <label class="setting"><span class="what">Click volume</span>
          <input type="range" min="0" max="1" step="0.05" value="${
  st.clickVolume}" data-volume></label>
        <div class="setting"><span class="what">Timing</span>
          <p>${st.latency == null ? 'Not calibrated on this device.'
    : `Calibrated: ${Math.round(st.latency * 1000)} ms.`}
            <a href="#calibrate">Calibrate</a></p></div>
        <div class="setting"><span class="what">Your data</span>
          <p class="fine">${store.storageOk ? 'Saved in this browser on this '
    + 'device only.' : 'This browser isn’t letting the app save (private '
    + 'mode?), so progress will be lost when you close it.'}</p>
          <button type="button" class="btn btn-quiet" data-act="reset">${
  armed ? 'Tap again to erase everything' : 'Erase all progress'}</button>
        </div>
      </section>`;
  };
  render();
  const offClick = delegate(root, 'button', (b) => {
    if (b.dataset.sens) {
      store.setSetting('sensitivity', b.dataset.sens);
      applySettings();
      render();
    } else if (b.dataset.act === 'reset') {
      if (!armed) {
        armed = true;
        render();
        return;
      }
      store.resetAll();
      armed = false;
      render();
    }
  });
  const onInput = (e) => {
    if (e.target.matches('[data-volume]')) {
      store.setSetting('clickVolume', +e.target.value);
      applySettings();
    }
  };
  root.addEventListener('input', onInput);
  return () => {
    offClick();
    root.removeEventListener('input', onInput);
  };
}
