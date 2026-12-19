// Today (the daily plan), Learn (all lessons) and lesson pages.
import * as store from './store.js';
import { LESSONS, WEEKS, PATTERNS, PAIRS, tune as findTune,
  song as findSong } from './content.js';
import { chordLabel, parseScore } from './music.js';
import { esc, chordSVG, tabSVG, stringLights, pct, delegate }
  from './ui.js';

// ---------- Lesson checks ----------
export function checkStatus(c) {
  const d = store.data();
  switch (c.type) {
    case 'tuner':
      return !!d.tunedEver;
    case 'chord':
      return ((d.chords[c.chord] || {}).clean || 0) >= c.count;
    case 'changes':
      return ((d.changes[c.pair] || {}).best || 0) >= c.count;
    case 'rhythm':
      return store.rhythmPassed(c.pattern, c.bpm, c.score);
    case 'tune': {
      const t = d.tunes[c.tune] || {};
      return Math.max(t.follow || 0, t.timed || 0) >= c.accuracy;
    }
    case 'song':
      return store.songPassed(c.song, c.speed, c.score);
    case 'mytab':
      return Object.entries(d.tunes).some(([k, v]) =>
        k.startsWith('tab-') && (v.follow || 0) >= c.accuracy);
    default:
      return false;
  }
}

export function checkLabel(c) {
  switch (c.type) {
    case 'tuner':
      return 'Get all four strings in tune';
    case 'chord':
      return `Strum a clean ${chordLabel(c.chord)} ${c.count} times`;
    case 'changes': {
      const [a, b] = c.pair.split('-');
      return `${c.count} clean ${chordLabel(a)} to ${chordLabel(b)} `
        + 'changes in one minute';
    }
    case 'rhythm':
      return `${PATTERNS[c.pattern].name} at ${c.bpm} BPM, `
        + `${pct(c.score)} on time`;
    case 'tune':
      return `${findTune(c.tune).title}, ${pct(c.accuracy)} right first time`;
    case 'song':
      return `${findSong(c.song).title} practice: ${pct(c.score)} at `
        + `${pct(c.speed)} speed`;
    case 'mytab':
      return `One of your own tabs, ${pct(c.accuracy)} right first time`;
    default:
      return '';
  }
}

export function checkLink(c) {
  switch (c.type) {
    case 'tuner': return '#tuner';
    case 'chord': return '#chord-' + c.chord;
    case 'changes': return '#changes-' + c.pair;
    case 'rhythm': return `#rhythm-${c.pattern}-${c.bpm}`;
    case 'tune': return '#tune-' + c.tune;
    case 'song': return '#song-' + c.song;
    default: return '#tunes';
  }
}

export function lessonDone(l) {
  if (store.data().lessons[l.id]) return true;
  return l.checks.length > 0 && l.checks.every(checkStatus);
}

export function currentLesson() {
  return LESSONS.find((l) => !lessonDone(l)) || null;
}

function reachedIndex() {
  const cur = currentLesson();
  return cur ? LESSONS.indexOf(cur) : LESSONS.length - 1;
}

// Chords introduced up to the lesson you're on.
export function knownChords() {
  const set = [];
  LESSONS.slice(0, reachedIndex() + 1).forEach((l) => {
    l.checks.forEach((c) => {
      if (c.type === 'chord' && !set.includes(c.chord)) set.push(c.chord);
    });
  });
  return set.length ? set : ['C'];
}

function latestCheck(type) {
  const upto = LESSONS.slice(0, reachedIndex() + 1);
  const all = upto.flatMap((l) => l.checks.filter((c) => c.type === type));
  return all.find((c) => !checkStatus(c)) || all[all.length - 1] || null;
}

export function weakestChord(known = knownChords()) {
  const d = store.data().chords;
  let pick = known[known.length - 1];
  let worst = 2;
  for (const c of known) {
    const s = d[c];
    if (!s || s.tries < 5) continue;
    const rate = s.clean / s.tries;
    if (rate < worst) {
      worst = rate;
      pick = c;
    }
  }
  return pick;
}

export function weakestPair(known = knownChords()) {
  const d = store.data().changes;
  const ok = PAIRS.filter((p) => p.split('-').every((c) => known.includes(c)));
  if (!ok.length) return 'C-Am';
  return ok.slice().sort((a, b) => ((d[a] || {}).best || 0) -
    ((d[b] || {}).best || 0))[0];
}

// ---------- Today ----------
function planItems() {
  const cur = currentLesson();
  const open = (type) => cur && cur.checks.find((c) => c.type === type &&
    !checkStatus(c));
  const chordCheck = open('chord');
  const chord = chordCheck ? chordCheck.chord : weakestChord();
  const pairCheck = open('changes');
  const pair = pairCheck ? pairCheck.pair : weakestPair();
  const r = latestCheck('rhythm') ||
    { pattern: 'downs', bpm: 60, score: 0.7 };
  const best = store.bestRhythmBpm(r.pattern, 0.8);
  const bpm = Math.min(140, Math.max(r.bpm, best ? best + 5 : r.bpm));
  const t = latestCheck('tune') || { tune: 'scale' };
  const s = latestCheck('song');
  const [a, b] = pair.split('-');
  const s1 = [
    { label: 'Tune up', href: '#tuner', mins: 2,
      done: store.doneToday('tuned') > 0 },
    { label: `Chord check: ${chordLabel(chord)}`, href: '#chord-' + chord,
      mins: 5, done: store.doneToday('chordStrums') >= 10 },
    { label: `One-minute changes: ${chordLabel(a)} and ${chordLabel(b)}`,
      href: '#changes-' + pair, mins: 6,
      done: store.doneToday('changesRuns') >= 2 },
    { label: `Rhythm: ${PATTERNS[r.pattern].name} at ${bpm} BPM`,
      href: `#rhythm-${r.pattern}-${bpm}`, mins: 5,
      done: store.doneToday('rhythmRuns') > 0 },
    s ? { label: `Song: ${findSong(s.song).title}`, href: '#song-' + s.song,
      mins: 7, done: store.doneToday('songRuns') > 0 }
      : { label: cur ? `Lesson: ${cur.title}` : 'Free play',
        href: cur ? '#lesson-' + cur.id : '#songs', mins: 7,
        done: store.doneToday('lessonViews') > 0 },
  ];
  const s2 = [
    { label: 'Tune up again', href: '#tuner', mins: 2,
      done: store.doneToday('tuned') > 1 },
    { label: `Tune: ${findTune(t.tune).title}`, href: '#tune-' + t.tune,
      mins: 12, done: store.doneToday('tuneRuns') > 0 },
    { label: cur ? `Read: ${cur.title}` : 'Your own tabs',
      href: cur ? '#lesson-' + cur.id : '#tunes', mins: 6,
      done: store.doneToday('lessonViews') > 0 },
  ];
  return { cur, s1, s2 };
}

function planList(items) {
  return `<ol class="plan">${items.map((it) => `<li>
    <a class="plan-item${it.done ? ' done' : ''}" href="${it.href}">
      <span class="mark" aria-hidden="true"></span>
      <span class="what">${esc(it.label)}${it.done
        ? '<span class="sr"> (done)</span>' : ''}</span>
      <span class="mins">${it.mins} min</span>
    </a></li>`).join('')}</ol>`;
}

export function mountToday(root) {
  const { cur, s1, s2 } = planItems();
  const minutes = Math.round(store.today().minutes);
  const streak = store.streak();
  const lede = `${minutes} of 45 minutes played today`
    + (streak > 1 ? `, and a ${streak}-day streak.` : '.');
  root.innerHTML = `
    <header class="page-head">
      ${cur ? `<p class="lede">Next lesson</p>
        <h1 class="hero">${esc(cur.title)}</h1>`
        : '<h1 class="hero">You’ve finished the six weeks</h1>'}
      <div class="progress-string" aria-hidden="true"><span style="width:${
        Math.min(100, (minutes / 45) * 100)}%"></span></div>
      <p class="lede">${esc(lede)}</p>
      ${cur ? `<a class="btn btn-primary" href="#lesson-${cur.id}">Open the
        lesson</a>` : '<a class="btn btn-primary" href="#songs">Play a song'
        + '</a>'}
    </header>
    <section class="session">
      <h2>Session 1: chords and rhythm</h2>
      <p class="fine">About 25 minutes</p>
      ${planList(s1)}
    </section>
    <section class="session">
      <h2>Session 2: tunes</h2>
      <p class="fine">About 20 minutes, later in the day. Two shorter
        sessions are easier on your fingertips than one long one.</p>
      ${planList(s2)}
    </section>`;
}

// ---------- Learn ----------
export function mountLearn(root) {
  const cur = currentLesson();
  root.innerHTML = `
    <header class="page-head">
      <h1>Learn</h1>
      <p class="lede">Six weeks from your first chord to two songs and a
        solo piece, about 45 minutes a day.</p>
    </header>
    ${WEEKS.map((w) => `<section class="week">
      <h2>${esc(w.label)}</h2>
      <p class="fine">${esc(w.goal)}</p>
      <ol class="lessons">${LESSONS.filter((l) => l.week === w.id)
    .map((l) => `<li><a class="plan-item${lessonDone(l) ? ' done' : ''}${
      cur === l ? ' current' : ''}" href="#lesson-${l.id}">
          <span class="mark" aria-hidden="true"></span>
          <span class="what">${esc(l.title)}${cur === l
    ? '<span class="sr"> (current)</span>' : ''}</span>
          <span class="mins">${l.minutes} min</span></a></li>`).join('')}
      </ol></section>`).join('')}`;
}

// ---------- Lesson ----------
function block(b, width) {
  const [type, value] = b;
  switch (type) {
    case 'p':
      return `<p>${esc(value)}</p>`;
    case 'tip':
      return `<p class="tip">${esc(value)}</p>`;
    case 'chord':
      return `<figure class="lesson-fig">${chordSVG(value)}
        <figcaption>${esc(chordLabel(value))}</figcaption></figure>`;
    case 'tab':
      return `<figure class="lesson-fig lesson-tab">${tabSVG(
        parseScore(value), { width })}</figure>`;
    case 'strings':
      return `<figure class="lesson-fig">${stringLights()}
        <figcaption>Left to right with the uke upright and facing you:
          G is nearest your face when you play.</figcaption></figure>`;
    case 'steps':
      return `<ol class="steps">${value.map((s) => `<li>${esc(s)}</li>`)
        .join('')}</ol>`;
    default:
      return '';
  }
}

export function mountLesson(root, [id]) {
  const l = LESSONS.find((x) => x.id === id);
  if (!l) {
    root.innerHTML = '<p>Lesson not found. <a href="#learn">All '
      + 'lessons</a></p>';
    return null;
  }
  store.bump('lessonViews');
  const i = LESSONS.indexOf(l);
  const next = LESSONS[i + 1];
  const week = WEEKS.find((w) => w.id === l.week);
  const width = Math.min(560, Math.max(280, root.clientWidth - 8));
  const render = () => {
    const done = lessonDone(l);
    const manual = !!store.data().lessons[l.id];
    root.innerHTML = `
      <header class="page-head">
        <a class="back" href="#learn">Learn</a>
        <h1>${esc(l.title)}</h1>
        <p class="lede">${esc(week.label)}, about ${l.minutes} minutes</p>
      </header>
      <article class="lesson">${l.body.map((b) => block(b, width)).join('')}
      </article>
      ${l.checks.length ? `<section class="checks">
        <h2>Check yourself</h2>
        <ul>${l.checks.map((c) => {
    const ok = checkStatus(c);
    return `<li class="check${ok ? ' done' : ''}">
            <span class="mark" aria-hidden="true"></span>
            <span class="what">${esc(checkLabel(c))}${ok
    ? '<span class="sr"> (passed)</span>' : ''}</span>
            <a class="btn btn-secondary" href="${checkLink(c)}">Practise</a>
          </li>`;
  }).join('')}</ul></section>` : ''}
      <div class="lesson-foot">
        <button type="button" class="btn btn-secondary" data-act="done">${
  manual ? 'Marked as done (undo)' : done ? 'Passed'
    : 'Mark as done'}</button>
        ${next ? `<a class="btn btn-quiet" href="#lesson-${next.id}">Next:
          ${esc(next.title)}</a>` : ''}
      </div>`;
  };
  render();
  return delegate(root, '[data-act=done]', () => {
    store.markLesson(l.id, !store.data().lessons[l.id]);
    render();
  });
}
