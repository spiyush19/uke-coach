# Uke Coach

A ukulele practice app that listens through your microphone. It
has a tuner, a chord check that tells you which string isn't
ringing, a rhythm trainer, one-minute chord changes, tunes you play
note by note, and strum-along practice for Let It Be and Tujhe
Dekha To. A six-week plan on the Today screen ties it together.

Everything runs in your browser. No audio leaves your device.

## Put it online with GitHub Pages (free)

1. Unzip `uke-coach.zip`. You should see `index.html`, `README.md`
   and the `css` and `js` folders.
2. On GitHub, create a new **public** repository called
   `uke-coach`. (Free GitHub Pages needs a public repo. Your
   progress is stored in your browser, not in the repo.)
3. In the new repo, choose **Add file → Upload files**, drag in
   everything from the unzipped folder (keep the `css` and `js`
   folders), and choose **Commit changes**.
4. Go to **Settings → Pages**. Under *Build and deployment*, set
   *Source* to **Deploy from a branch**, the branch to **main** and
   the folder to **/ (root)**, then **Save**.
5. After a minute or two, open
   `https://YOUR-USERNAME.github.io/uke-coach/`.
6. On your phone, open the same link and add it to your home
   screen.

To update later, upload the changed files with the same names and
commit; Pages republishes within a minute or two.

## Try it on your computer first

The microphone only works on https pages or on localhost, and
browsers won't load the app's modules from a file opened directly,
so serve the folder:

```
cd uke-coach
python3 -m http.server 8000
```

Then open http://localhost:8000.

## First run

1. Tap **Start listening** and allow the microphone.
2. Open **Practice → Timing calibration** once on each device.
3. Tune up, then follow the **Today** screen.

## Getting good results

- Practise in a quiet room with the phone 30 to 60 cm away.
- If clean chords keep getting flagged, go to **Progress** and set
  the chord check to **Relaxed**.
- On iPhones the click can get quieter while the mic is on. Turn
  the volume up, or untick **Click** and follow the pattern grid.
- With headphones on, use **Calibrate by strumming**, since the beep
  test can't hear through headphones.

## What it can't do

- It can't tell a down-strum from an up-strum, so it checks timing
  only.
- It can't see your hands or posture.
- Song pages have chords and structure only, no lyrics or
  note-by-note melodies. For a song's tune, paste a tab you find
  into **Tunes → Add a tab**.

## Privacy

Audio is analysed in the page and never stored or sent anywhere.
Progress lives in this browser's local storage, so each device
keeps its own. The two fonts load from Google Fonts.

## Files

- `index.html`: the page shell.
- `css/app.css`: all styling, light and dark.
- `js/app.js`: routing between screens.
- `js/audio.js`, `js/worklet.js`: microphone, metronome,
  calibration.
- `js/dsp.js`: the listening (pitch, chords, notes, strum timing).
- `js/music.js`: notes, chord shapes, tab parsing.
- `js/content.js`: lessons, tunes and song charts.
- `js/store.js`: saved progress and settings.
- `js/ui.js`, `js/views-*.js`: the screens.
