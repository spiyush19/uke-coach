// Lessons, built-in tunes (all public domain) and song charts.
// Song charts carry chords and structure only, never lyrics.

export const WEEKS = [
  { id: 1, label: 'Week 1', goal: 'Hold, tune, first notes, C and Am' },
  { id: 2, label: 'Week 2', goal: 'F, G, the four-chord loop' },
  { id: 3, label: 'Weeks 3–4', goal: 'Let It Be, and your first tab' },
  { id: 5, label: 'Weeks 5–6', goal: 'Tujhe Dekha To and a solo piece' },
];

// Block types: p (paragraph), tip, chord (diagram), tab (score
// string), strings (string-name picture), steps (list).
export const LESSONS = [
  {
    id: 'meet', week: 1, title: 'Meet your ukulele', minutes: 8,
    body: [
      ['p', 'Sit upright and hold the body against your chest, with '
        + 'your right forearm resting on its top edge. Your left hand '
        + 'cradles the neck, thumb behind it, roughly opposite your '
        + 'middle finger.'],
      ['strings'],
      ['p', 'From the string nearest your face to the one nearest the '
        + 'floor: G, C, E, A. One way to remember it: Good Cooks Eat '
        + 'Apples.'],
      ['tip', 'The G string sounds higher than the C next to it. That’s '
        + 'normal on a standard uke (it’s called re-entrant tuning) and '
        + 'it’s part of the bright sound.'],
      ['p', 'Frets are the metal strips across the neck. Fret 1 is the '
        + 'first space from the tuning pegs, so “fret 3” means pressing '
        + 'in the third space, just behind the third strip.'],
      ['p', 'Left-hand fingers are numbered 1 (index), 2 (middle), '
        + '3 (ring) and 4 (little finger). Chord diagrams use these '
        + 'numbers.'],
      ['chord', 'C'],
      ['p', 'Reading a chord diagram: the uke is upright and facing '
        + 'you. Vertical lines are the strings G, C, E, A from left to '
        + 'right, the thick top line is the nut, and each dot says '
        + 'which finger goes where. This one is C: ring finger on the '
        + 'A string, 3rd fret.'],
    ],
    checks: [],
  },
  {
    id: 'tune', week: 1, title: 'Tune up', minutes: 5,
    body: [
      ['p', 'Open the tuner and pluck one string at a time. It names '
        + 'the string it heard and tells you to tighten (raise the '
        + 'pitch) or loosen (lower it).'],
      ['p', 'Turn each peg slowly. A small turn moves the pitch a lot.'],
      ['tip', 'If a string is too high, go a little below the note and '
        + 'come back up to it. Strings hold their pitch better when '
        + 'tuned upward.'],
      ['tip', 'New strings keep stretching for the first week or two, '
        + 'so they drift flat. Tune at the start of every session, and '
        + 'again if things start sounding off.'],
    ],
    checks: [{ type: 'tuner' }],
  },
  {
    id: 'strum', week: 1, title: 'Your strumming hand', minutes: 10,
    body: [
      ['p', 'Strum with the nail side of your right index finger, over '
        + 'the spot where the neck joins the body rather than over the '
        + 'sound hole.'],
      ['p', 'Keep the wrist loose and let the movement come from the '
        + 'wrist and elbow together, as if flicking water off your '
        + 'fingers. Brush all four strings.'],
      ['p', 'Down-strums use the nail. Up-strums, which come later, use '
        + 'the soft pad of the finger.'],
      ['tip', 'Strumming the four open strings plays a chord called C6, '
        + 'so this already sounds like music.'],
      ['p', 'Exercise: one down-strum on each click at 60 beats per '
        + 'minute, for four bars.'],
    ],
    checks: [{ type: 'rhythm', pattern: 'downs', bpm: 60, score: 0.7 }],
  },
  {
    id: 'tab', week: 1, title: 'Reading tab', minutes: 10,
    body: [
      ['p', 'Tab is how most uke tunes are written down. It has four '
        + 'lines, one per string, with the A string on top and G at '
        + 'the bottom. That’s upside down compared with how you see '
        + 'the strings when you look down at the uke.'],
      ['p', 'Each number is a fret on that line’s string, and 0 means '
        + 'play the string open. Read from left to right.'],
      ['tab', 'C0 C2 E0 E1 E3 A0 A2 A3'],
      ['p', 'Those eight notes are the C major scale: do re mi fa so la '
        + 'ti do.'],
      ['steps', [
        'Press with your fingertip just behind the fret strip, not on '
          + 'top of it.',
        'Use finger 1 for fret 1, finger 2 for fret 2 and finger 3 for '
          + 'fret 3.',
        'Press only as hard as you need for a clear note.',
      ]],
    ],
    checks: [{ type: 'tune', tune: 'scale', accuracy: 0.8 }],
  },
  {
    id: 'ode', week: 1, title: 'First tune: Ode to Joy', minutes: 12,
    body: [
      ['p', 'Beethoven’s Ode to Joy uses five notes on the C and E '
        + 'strings. Follow mode waits for each right note, so go as '
        + 'slowly as you need.'],
      ['tab', 'E0 E0 E1 E3 | E3 E1 E0 C2 | C0 C0 C2 E0 | E0:1.5 '
        + 'C2:.5 C2:2'],
      ['tip', 'Fret 3 on the E string is played with your ring finger. '
        + 'Leave your hand hovering near the neck between notes.'],
    ],
    checks: [{ type: 'tune', tune: 'ode', accuracy: 0.8 }],
  },
  {
    id: 'c', week: 1, title: 'Your first chord: C', minutes: 10,
    body: [
      ['chord', 'C'],
      ['p', 'Put your ring finger on the A string, 3rd fret. Leave the '
        + 'other three strings open and strum all four.'],
      ['tip', 'Arch the finger so it doesn’t touch the E string next to '
        + 'it. If the chord check says a string isn’t ringing, that '
        + 'touch is usually why.'],
    ],
    checks: [{ type: 'chord', chord: 'C', count: 5 }],
  },
  {
    id: 'am', week: 1, title: 'Am, and switching with C', minutes: 12,
    body: [
      ['chord', 'Am'],
      ['p', 'Am: middle finger on the G string, 2nd fret. Everything '
        + 'else open.'],
      ['p', 'To switch C to Am, lift one finger and place the other. '
        + 'Practise the switch silently a few times, then strum.'],
      ['tip', 'One-minute changes: switch back and forth for 60 seconds '
        + 'and count clean changes. It’s the quickest way to get fast '
        + 'at a switch, and the app does the counting.'],
    ],
    checks: [{ type: 'chord', chord: 'Am', count: 5 },
      { type: 'changes', pair: 'C-Am', count: 15 }],
  },
  {
    id: 'twinkle', week: 2, title: 'Twinkle Twinkle', minutes: 10,
    body: [
      ['p', 'This tune adds the open A string. Watch the step from the '
        + 'E string’s 3rd fret to the open A and back.'],
      ['tab', 'C0 C0 E3 E3 A0 A0 E3:2'],
    ],
    checks: [{ type: 'tune', tune: 'twinkle', accuracy: 0.8 }],
  },
  {
    id: 'f', week: 2, title: 'The F chord', minutes: 12,
    body: [
      ['chord', 'F'],
      ['p', 'F is Am plus one finger. Keep your middle finger on the G '
        + 'string, 2nd fret, and add your index finger on the E string, '
        + '1st fret.'],
      ['tip', 'If the E string sounds dead or rings open, move your '
        + 'index finger closer to the fret strip and arch it.'],
    ],
    checks: [{ type: 'chord', chord: 'F', count: 5 },
      { type: 'changes', pair: 'Am-F', count: 15 }],
  },
  {
    id: 'g', week: 2, title: 'The G chord', minutes: 12,
    body: [
      ['chord', 'G'],
      ['p', 'Index finger on the C string, 2nd fret. Middle finger on '
        + 'the A string, 2nd fret. Ring finger on the E string, 3rd '
        + 'fret. The three make a small triangle.'],
      ['tip', 'Try to land all three fingers at once instead of one at '
        + 'a time. Slow is fine.'],
    ],
    checks: [{ type: 'chord', chord: 'G', count: 5 },
      { type: 'changes', pair: 'C-G', count: 12 }],
  },
  {
    id: 'loop', week: 2, title: 'Four chords and down-up strumming',
    minutes: 15,
    body: [
      ['p', 'C, G, Am, F is the loop behind hundreds of songs, '
        + 'including Let It Be.'],
      ['p', 'Down-up strumming: count “1 and 2 and 3 and 4 and”. Strum '
        + 'down on the numbers and up on each “and”.'],
      ['tip', 'Keep your hand moving down and up all the time, like a '
        + 'pendulum. When a pattern has a gap, just miss the strings on '
        + 'that swing.'],
      ['p', 'Pattern for this lesson: D, DU, D, DU (down, down-up, '
        + 'down, down-up).'],
    ],
    checks: [{ type: 'rhythm', pattern: 'ddu', bpm: 70, score: 0.75 },
      { type: 'changes', pair: 'G-Am', count: 12 }],
  },
  {
    id: 'hb', week: 2, title: 'Happy Birthday (the tune)', minutes: 12,
    body: [
      ['p', 'In the key of G this tune adds two notes: F# on the E '
        + 'string, 2nd fret, and one high D on the A string, 5th fret.'],
      ['tip', 'For the high D, reach with your little finger, or slide '
        + 'your whole hand up the neck and come back.'],
      ['tab', 'C2:.75 C2:.25 E0 C2 G0 E2:2'],
    ],
    checks: [{ type: 'tune', tune: 'hb', accuracy: 0.8 }],
  },
  {
    id: 'letitbe', week: 3, title: 'Let It Be: strum along', minutes: 20,
    body: [
      ['p', 'Each chord lasts two beats, so chords change twice per '
        + 'bar. The song uses only C, G, Am and F.'],
      ['p', 'Start practice mode at 60% speed with one down-strum per '
        + 'beat. When you score well, add 5 to 10% at a time.'],
      ['tip', 'The recording is in C, so once you reach full speed you '
        + 'can strum along with it directly, no capo needed.'],
    ],
    checks: [{ type: 'song', song: 'letitbe', speed: 0.7, score: 0.75 }],
  },
  {
    id: 'mytab', week: 3, title: 'Your first song tune from a tab',
    minutes: 20,
    body: [
      ['p', 'Find a ukulele tab for the tune of Let It Be or Tujhe '
        + 'Dekha To. Searching for the song name plus “ukulele tab” or '
        + '“single string tab” works well, on YouTube or tab sites.'],
      ['steps', [
        'Pick a tab for standard GCEA tuning (most are).',
        'In Tunes, choose Add a tab and paste it in.',
        'Play it in follow mode, a phrase at a time.',
      ]],
      ['tip', 'You can also type notes yourself, like “E3 E3 A0”: '
        + 'string letter, then fret.'],
    ],
    checks: [{ type: 'mytab', accuracy: 0.7 }],
  },
  {
    id: 'newchords', week: 5, title: 'Em, D and an easy Bm', minutes: 15,
    body: [
      ['p', 'Tujhe Dekha To uses five chords: Em, G, D, C and Bm. You '
        + 'know G and C already.'],
      ['chord', 'Em'],
      ['p', 'Em: index on the A string 2nd fret, middle on the E '
        + 'string 3rd fret, ring on the C string 4th fret.'],
      ['chord', 'D'],
      ['p', 'D: index, middle and ring fingers side by side on the 2nd '
        + 'fret of the G, C and E strings. A stays open.'],
      ['chord', 'Bm7'],
      ['p', 'Easy Bm: ring finger on the G string 4th fret, index on '
        + 'the C string 2nd fret, middle on the E string 2nd fret, A '
        + 'open. Strictly it’s Bm7, a softer cousin of Bm that skips '
        + 'the barre and fits the song well.'],
    ],
    checks: [{ type: 'chord', chord: 'Em', count: 5 },
      { type: 'chord', chord: 'D', count: 5 },
      { type: 'chord', chord: 'Bm7', count: 5 }],
  },
  {
    id: 'island', week: 5, title: 'The island strum', minutes: 12,
    body: [
      ['p', 'D, DU, UDU: down, down-up, then up-down-up. The down you '
        + 'skip in the middle is what gives it the lilt.'],
      ['tip', 'Count “1 2 and (3) and 4 and”: the hand still swings '
        + 'down on 3, it just misses the strings.'],
    ],
    checks: [{ type: 'rhythm', pattern: 'island', bpm: 70,
      score: 0.75 }],
  },
  {
    id: 'tdt', week: 5, title: 'Tujhe Dekha To: strum along',
    minutes: 20,
    body: [
      ['p', 'The hook (mukhda) moves Em to G and back to Em, and lands '
        + 'on D at the end of its second line.'],
      ['p', 'Practice mode drills each part’s changes in an even loop. '
        + 'Then open the chord sheet and play with the recording, '
        + 'following the changes by ear.'],
      ['tip', 'Common chord sheets play it in E minor with no capo. If '
        + 'your chords clash with a particular upload, try another '
        + 'version; some uploads are pitched differently.'],
    ],
    checks: [{ type: 'song', song: 'tdt', speed: 0.7, score: 0.75 }],
  },
  {
    id: 'hbsolo', week: 5, title: 'Happy Birthday solo', minutes: 20,
    body: [
      ['p', 'The tune with chord strums filling the long notes, so it '
        + 'sounds complete without a singer. You need G and an easy D7.'],
      ['chord', 'D7'],
      ['p', 'Easy D7: index on the G string 2nd fret, middle on the E '
        + 'string 2nd fret. The F# you just played is already part of '
        + 'it, so keep that finger down and add the other.'],
    ],
    checks: [{ type: 'chord', chord: 'D7', count: 5 },
      { type: 'tune', tune: 'hbsolo', accuracy: 0.8 }],
  },
];

// ---------- Built-in tunes (public domain) ----------
export const TUNES = [
  {
    id: 'scale', title: 'C major scale', about: 'Up and back down',
    timeSig: 4, bpm: 70, pickup: 0,
    score: 'C0 C2 E0 E1 | E3 A0 A2 A3 / A3 A2 A0 E3 | E1 E0 C2 C0:2',
  },
  {
    id: 'ode', title: 'Ode to Joy', about: 'Beethoven, 1824',
    timeSig: 4, bpm: 80, pickup: 0,
    score: 'E0 E0 E1 E3 | E3 E1 E0 C2 | C0 C0 C2 E0 | E0:1.5 C2:.5 '
      + 'C2:2 / E0 E0 E1 E3 | E3 E1 E0 C2 | C0 C0 C2 E0 | C2:1.5 '
      + 'C0:.5 C0:2 / C2 C2 E0 C0 | C2 E0:.5 E1:.5 E0 C0 | C2 E0:.5 '
      + 'E1:.5 E0 C2 | C0 C2 E3:2 / E0 E0 E1 E3 | E3 E1 E0 C2 | '
      + 'C0 C0 C2 E0 | C2:1.5 C0:.5 C0:2',
  },
  {
    id: 'twinkle', title: 'Twinkle Twinkle Little Star',
    about: 'Traditional', timeSig: 4, bpm: 80, pickup: 0,
    score: 'C0 C0 E3 E3 | A0 A0 E3:2 | E1 E1 E0 E0 | C2 C2 C0:2 / '
      + 'E3 E3 E1 E1 | E0 E0 C2:2 | E3 E3 E1 E1 | E0 E0 C2:2 / '
      + 'C0 C0 E3 E3 | A0 A0 E3:2 | E1 E1 E0 E0 | C2 C2 C0:2',
  },
  {
    id: 'hb', title: 'Happy Birthday', about: 'Traditional, key of G',
    timeSig: 3, bpm: 90, pickup: 1,
    score: 'C2:.75 C2:.25 | E0 C2 G0 | E2:2 C2:.75 C2:.25 | '
      + 'E0 C2 A0 | E3:2 / C2:.75 C2:.25 | A5 A2 E3 | E2 E0 A3:.75 '
      + 'A3:.25 | A2 E3 A0 | E3:3',
  },
  {
    id: 'jingle', title: 'Jingle Bells', about: 'Pierpont, 1857',
    timeSig: 4, bpm: 100, pickup: 0,
    score: 'E0 E0 E0:2 | E0 E0 E0:2 | E0 E3 C0:1.5 C2:.5 | E0:4 / '
      + 'E1 E1 E1:1.5 E1:.5 | E1 E0 E0 E0:.5 E0:.5 | E0 C2 C2 E0 | '
      + 'C2:2 E3:2 / E0 E0 E0:2 | E0 E0 E0:2 | E0 E3 C0:1.5 C2:.5 | '
      + 'E0:4 / E1 E1 E1:1.5 E1:.5 | E1 E0 E0 E0:.5 E0:.5 | '
      + 'E3 E3 E1 C2 | C0:4',
  },
  {
    id: 'hbsolo', title: 'Happy Birthday solo',
    about: 'Tune plus chord strums, key of G',
    timeSig: 3, bpm: 80, pickup: 1,
    score: 'C2:.75 C2:.25 | E0 C2 G0 | E2 [D7] C2:.75 C2:.25 | '
      + 'E0 C2 A0 | E3 [G] C2:.75 C2:.25 / A5 A2 E3 | E2 E0 A3:.75 '
      + 'A3:.25 | A2 E3 A0 | E3 [G] [G]',
  },
];

// ---------- Songs (chords only) ----------
// Bars: chords split the bar evenly ("C G" = two beats each).
export const SONGS = [
  {
    id: 'letitbe',
    title: 'Let It Be',
    artist: 'The Beatles',
    keyNote: 'In C, like the recording. No capo.',
    bpm: 72,
    beatsPerBar: 4,
    chords: ['C', 'G', 'Am', 'F'],
    strum: 'Start with one down-strum per beat, then try D DU D DU.',
    parts: {
      intro: { name: 'Intro', bars: ['C G', 'Am F', 'C G', 'F C'] },
      verse: { name: 'Verse', bars: ['C G', 'Am F', 'C G', 'F C',
        'C G', 'Am F', 'C G', 'F C'] },
      chorus: { name: 'Chorus', bars: ['Am G', 'F C', 'C G', 'F C'] },
    },
    drills: [
      { id: 'verse', name: 'Verse', parts: ['verse'] },
      { id: 'chorus', name: 'Chorus', parts: ['chorus'] },
      { id: 'vc', name: 'Verse, then chorus', parts: ['verse', 'chorus'] },
      { id: 'intro', name: 'Intro', parts: ['intro'] },
    ],
    form: [
      ['intro'], ['verse'], ['chorus'], ['verse'], ['chorus', 2],
      ['fill'], ['verse', 1, 'Instrumental solo over the verse chords'],
      ['chorus'], ['verse'], ['chorus', 2], ['fill', 1, 'Ending'],
    ],
    fillNote: 'Short instrumental fill with chords you haven’t learned '
      + 'yet: keep the C ringing until the next part.',
  },
  {
    id: 'tdt',
    title: 'Tujhe Dekha To',
    artist: 'Dilwale Dulhania Le Jayenge (1995)',
    keyNote: 'In E minor, no capo, as most chord sheets play it.',
    bpm: 100,
    beatsPerBar: 4,
    chords: ['Em', 'G', 'D', 'C', 'Bm7'],
    strum: 'D DU UDU (the island strum) suits it once it’s comfortable.',
    loose: true,
    parts: {
      hook: { name: 'Hook (mukhda)', bars: ['Em', 'G', 'Em', 'D'],
        order: 'Em  G  Em, then G  D' },
      intro: { name: 'Intro', bars: ['Em', 'G', 'Em', 'Bm7'],
        order: 'Em  G  Em, then G  Bm' },
      bridge: { name: 'Linking line', bars: ['Bm7', 'Bm7', 'D', 'Em'],
        order: 'Bm, then D  Em' },
      verse: { name: 'Verse (antara)', bars: ['Em', 'C', 'Em', 'Em',
        'Em', 'D', 'C', 'Em'], order: 'Em  C  Em, repeated; it ends '
        + 'Em  D  C  Em' },
    },
    drills: [
      { id: 'hook', name: 'Hook loop', parts: ['hook'] },
      { id: 'hookbridge', name: 'Hook, then linking line',
        parts: ['hook', 'bridge'] },
      { id: 'verse', name: 'Verse loop', parts: ['verse'] },
      { id: 'intro', name: 'Intro', parts: ['intro'] },
    ],
    sheetNote: 'Chord order from common chord sheets. Practice loops '
      + 'give each chord one bar; in the song the changes fall with the '
      + 'words, so follow the recording by ear.',
    form: [['intro'], ['hook', 2], ['bridge'], ['hook'], ['verse'],
      ['hook'], ['bridge'], ['verse'], ['hook', 2]],
  },
];

export function lesson(id) {
  return LESSONS.find((l) => l.id === id);
}

export function tune(id) {
  return TUNES.find((t) => t.id === id);
}

export function song(id) {
  return SONGS.find((s) => s.id === id);
}

// Flatten a drill into chord segments with beat positions.
export function drillSegments(songDef, drill) {
  const segs = [];
  let beat = 0;
  for (const partId of drill.parts) {
    const part = songDef.parts[partId];
    part.bars.forEach((bar, barIndex) => {
      const chords = bar.split(/\s+/);
      const each = songDef.beatsPerBar / chords.length;
      chords.forEach((c) => {
        segs.push({ chord: c, start: beat, beats: each, part: partId,
          bar: barIndex });
        beat += each;
      });
    });
  }
  return segs;
}

// ---------- Strum patterns and chord pairs ----------
// Slots are eighth notes within the bar (0 = beat 1, 1 = its "and").
export const PATTERNS = {
  downs: { name: 'Downs on the beat', beats: 4,
    strums: { 0: 'D', 2: 'D', 4: 'D', 6: 'D' } },
  du: { name: 'Down-up', beats: 4,
    strums: { 0: 'D', 1: 'U', 2: 'D', 3: 'U', 4: 'D', 5: 'U', 6: 'D',
      7: 'U' } },
  ddu: { name: 'D DU D DU', beats: 4,
    strums: { 0: 'D', 2: 'D', 3: 'U', 4: 'D', 6: 'D', 7: 'U' } },
  island: { name: 'Island (D DU UDU)', beats: 4,
    strums: { 0: 'D', 2: 'D', 3: 'U', 5: 'U', 6: 'D', 7: 'U' } },
  waltz: { name: 'Waltz, 3 beats', beats: 3,
    strums: { 0: 'D', 2: 'D', 4: 'D' } },
};
export const PATTERN_ORDER = ['downs', 'du', 'ddu', 'island', 'waltz'];

export const PAIRS = ['C-Am', 'Am-F', 'C-F', 'C-G', 'G-Am', 'F-G',
  'G-D7', 'Em-G', 'G-D', 'D-Em', 'Bm7-D', 'Em-C'];
