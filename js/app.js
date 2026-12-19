// App shell: hash router, bottom navigation, global listeners.
import { engine } from './audio.js';
import * as store from './store.js';
import { mountToday, mountLearn, mountLesson } from './views-learn.js';
import { mountPractice, mountTuner, mountChord, mountRhythm,
  mountChanges, mountCalibrate } from './views-tools.js';
import { mountTunes, mountTune, mountTabEdit } from './views-tunes.js';
import { mountSongs, mountSong } from './views-songs.js';
import { mountProgress, applySettings } from './views-progress.js';

const ROUTES = [
  [/^today$/, mountToday, 'today', 'Today'],
  [/^learn$/, mountLearn, 'learn', 'Learn'],
  [/^lesson-(\w+)$/, mountLesson, 'learn', 'Lesson'],
  [/^practice$/, mountPractice, 'practice', 'Practice'],
  [/^tuner$/, mountTuner, 'practice', 'Tuner'],
  [/^chord(?:-(\w+))?$/, mountChord, 'practice', 'Chord check'],
  [/^rhythm(?:-(\w+)-(\d+))?$/, mountRhythm, 'practice', 'Rhythm'],
  [/^changes(?:-(\w+)-(\w+))?$/, mountChanges, 'practice', 'Changes'],
  [/^calibrate$/, mountCalibrate, 'practice', 'Calibration'],
  [/^tunes$/, mountTunes, 'practice', 'Tunes'],
  [/^tune-([\w-]+)$/, mountTune, 'practice', 'Tune'],
  [/^tab-edit(?:-([\w-]+))?$/, mountTabEdit, 'practice', 'Tab'],
  [/^songs$/, mountSongs, 'songs', 'Songs'],
  [/^song-(\w+)$/, mountSong, 'songs', 'Song'],
  [/^progress$/, mountProgress, 'progress', 'Progress'],
];

let cleanup = null;

function route() {
  const hash = decodeURIComponent(location.hash.slice(1)) || 'today';
  let found = null;
  for (const [re, mount, tab, title] of ROUTES) {
    const m = hash.match(re);
    if (m) {
      found = { mount, tab, title, params: m.slice(1) };
      break;
    }
  }
  if (!found) {
    location.replace('#today');
    return;
  }
  if (cleanup) {
    try {
      cleanup();
    } catch (err) {
      console.error(err);
    }
    cleanup = null;
  }
  engine.clearTasks();
  const view = document.getElementById('view');
  view.innerHTML = '';
  window.scrollTo(0, 0);
  try {
    cleanup = found.mount(view, found.params) || null;
  } catch (err) {
    console.error(err);
    view.innerHTML = '<p class="notice">Something went wrong on this page.'
      + ' <a href="#today">Back to Today</a></p>';
  }
  document.title = `${found.title} · Uke Coach`;
  document.querySelectorAll('.tabs a').forEach((a) => {
    if (a.dataset.tab === found.tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  view.focus({ preventScroll: true });
}

window.addEventListener('hashchange', route);
engine.on('onset', () => store.noteActivity());
engine.on('state', applySettings);
// Free the microphone when the app is in the background.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) engine.stop();
});
applySettings();
route();
