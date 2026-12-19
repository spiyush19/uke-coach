// Progress and settings, saved in this browser (localStorage).
const KEY = 'ukecoach.v1';

function fresh() {
  return {
    v: 1,
    settings: { sensitivity: 'normal', clickVolume: 0.5,
      latency: null, calibratedBy: null },
    days: {},
    lessons: {},
    chords: {},
    changes: {},
    rhythm: {},
    tunes: {},
    songs: {},
    myTabs: [],
  };
}

export let storageOk = true;
let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw);
      const base = fresh();
      return { ...base, ...data,
        settings: { ...base.settings, ...(data.settings || {}) } };
    }
  } catch (err) {
    storageOk = false;
  }
  return fresh();
}

let timer = null;
export function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      storageOk = true;
    } catch (err) {
      storageOk = false;
    }
  }, 250);
}

export function data() {
  return state;
}

export function settings() {
  return state.settings;
}

export function setSetting(key, value) {
  state.settings[key] = value;
  save();
}

export function resetAll() {
  state = fresh();
  save();
}

const pad = (n) => String(n).padStart(2, '0');
export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today() {
  const k = dayKey();
  if (!state.days[k]) state.days[k] = { minutes: 0, done: {} };
  return state.days[k];
}

// Count something done today (e.g. 'tuned', 'chordStrums').
export function bump(item, by = 1) {
  const d = today();
  d.done[item] = (d.done[item] || 0) + by;
  save();
}

export function doneToday(item) {
  const d = state.days[dayKey()];
  return d ? d.done[item] || 0 : 0;
}

// Practice time = time you're actually playing: each onset within
// 15 s of the previous one adds the gap.
let lastActivity = 0;
export function noteActivity() {
  const now = Date.now();
  const gap = (now - lastActivity) / 1000;
  if (lastActivity && gap < 15) {
    today().minutes += gap / 60;
    save();
  }
  lastActivity = now;
}

export function minutesOn(key) {
  const d = state.days[key];
  return d ? d.minutes : 0;
}

// Days in a row with at least 5 minutes of playing. Today counts
// once you reach 5 minutes; until then the streak runs to
// yesterday.
export function streak() {
  const d = new Date();
  let count = 0;
  if (minutesOn(dayKey(d)) >= 5) count++;
  for (;;) {
    d.setDate(d.getDate() - 1);
    if (minutesOn(dayKey(d)) >= 5) count++;
    else break;
  }
  return count;
}

// ---------- Records ----------
export function recordChord(name, verdict) {
  const c = state.chords[name] || (state.chords[name] =
    { tries: 0, clean: 0 });
  c.tries++;
  if (verdict === 'clean') c.clean++;
  bump('chordStrums');
  save();
}

export function recordChanges(pair, count) {
  const c = state.changes[pair] || (state.changes[pair] =
    { best: 0, runs: [] });
  c.best = Math.max(c.best, count);
  c.runs.push({ day: dayKey(), count });
  if (c.runs.length > 30) c.runs.shift();
  bump('changesRuns');
  save();
}

export function recordRhythm(pattern, bpm, score) {
  const r = state.rhythm[pattern] || (state.rhythm[pattern] =
    { best: {} });
  const k = String(bpm);
  r.best[k] = Math.max(r.best[k] || 0, score);
  bump('rhythmRuns');
  save();
}

export function rhythmPassed(pattern, bpm, score) {
  const r = state.rhythm[pattern];
  if (!r) return false;
  return Object.entries(r.best).some(([b, s]) => +b >= bpm && s >= score);
}

export function bestRhythmBpm(pattern, score = 0.8) {
  const r = state.rhythm[pattern];
  if (!r) return 0;
  return Math.max(0, ...Object.entries(r.best)
    .filter(([, s]) => s >= score).map(([b]) => +b));
}

export function recordTune(id, mode, accuracy) {
  const t = state.tunes[id] || (state.tunes[id] =
    { follow: 0, timed: 0 });
  t[mode] = Math.max(t[mode] || 0, accuracy);
  bump('tuneRuns');
  save();
}

export function recordSong(id, speed, score, changeStats) {
  const s = state.songs[id] || (state.songs[id] =
    { best: {}, changes: {} });
  const k = String(Math.round(speed * 100));
  s.best[k] = Math.max(s.best[k] || 0, score);
  for (const [pair, [ok, total]] of Object.entries(changeStats)) {
    const c = s.changes[pair] || (s.changes[pair] = [0, 0]);
    c[0] += ok;
    c[1] += total;
  }
  bump('songRuns');
  save();
}

export function songPassed(id, speed, score) {
  const s = state.songs[id];
  if (!s) return false;
  return Object.entries(s.best).some(([k, v]) => +k >= speed * 100 &&
    v >= score);
}

export function markLesson(id, done = true) {
  if (done) state.lessons[id] = state.lessons[id] || dayKey();
  else delete state.lessons[id];
  save();
}

// ---------- Your tabs ----------
export function saveTab(tab) {
  const i = state.myTabs.findIndex((t) => t.id === tab.id);
  if (i >= 0) state.myTabs[i] = tab;
  else state.myTabs.push(tab);
  save();
}

export function deleteTab(id) {
  state.myTabs = state.myTabs.filter((t) => t.id !== id);
  delete state.tunes['tab-' + id];
  save();
}
