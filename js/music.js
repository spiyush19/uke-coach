// Notes, ukulele strings, chord shapes, and parsers for tabs and tunes.
// Pure module: no DOM, so it can be unit-tested in Node.

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F',
  'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function freqToMidi(freq) {
  return 69 + 12 * Math.log2(freq / 440);
}

export function pitchClass(midi) {
  return ((Math.round(midi) % 12) + 12) % 12;
}

export function noteName(midi, withOctave = true) {
  const m = Math.round(midi);
  const name = NOTE_NAMES[pitchClass(m)];
  return withOctave ? name + (Math.floor(m / 12) - 1) : name;
}

// Standard GCEA tuning with a high G. Index 0 is the string
// nearest your face when you hold the uke.
export const STRINGS = [
  { name: 'G', open: 67, number: 4 },
  { name: 'C', open: 60, number: 3 },
  { name: 'E', open: 64, number: 2 },
  { name: 'A', open: 69, number: 1 },
];
export const OPEN_NOTES = STRINGS.map((s) => s.open);
export const STRING_INDEX = { G: 0, C: 1, E: 2, A: 3 };

// Chord shapes: frets and fingers listed as [G, C, E, A].
// Finger 1 = index, 2 = middle, 3 = ring, 4 = little finger.
export const CHORDS = {
  C: { frets: [0, 0, 0, 3], fingers: [0, 0, 0, 3] },
  Am: { frets: [2, 0, 0, 0], fingers: [2, 0, 0, 0] },
  F: { frets: [2, 0, 1, 0], fingers: [2, 0, 1, 0] },
  G: { frets: [0, 2, 3, 2], fingers: [0, 1, 3, 2] },
  Em: { frets: [0, 4, 3, 2], fingers: [0, 3, 2, 1] },
  D: { frets: [2, 2, 2, 0], fingers: [1, 2, 3, 0] },
  Bm7: { frets: [4, 2, 2, 0], fingers: [3, 1, 2, 0],
    label: 'Bm (easy)' },
  Dm: { frets: [2, 2, 1, 0], fingers: [2, 3, 1, 0] },
  D7: { frets: [2, 0, 2, 0], fingers: [1, 0, 2, 0],
    label: 'D7 (easy)' },
  G7: { frets: [0, 2, 1, 2], fingers: [0, 2, 1, 3] },
  C7: { frets: [0, 0, 0, 1], fingers: [0, 0, 0, 1] },
};

export const CHORD_ORDER = ['C', 'Am', 'F', 'G', 'Em', 'D',
  'Bm7', 'Dm', 'D7', 'G7', 'C7'];

export function chordLabel(name) {
  return (CHORDS[name] && CHORDS[name].label) || name;
}

// MIDI note sounded by each string for a chord shape.
export function shapeNotes(frets) {
  return frets.map((f, i) => OPEN_NOTES[i] + f);
}

export function chordNotes(name) {
  return shapeNotes(CHORDS[name].frets);
}

// Pitch classes actually sounded by the shape (used to tell
// chords apart, so an "easy" voicing is judged as played).
export function shapePitchClasses(frets) {
  return [...new Set(shapeNotes(frets).map(pitchClass))];
}

// Where to play a MIDI note in first position (frets 0-5),
// preferring strings in the order C, E, A, G.
export function positionFor(midi) {
  const order = [1, 2, 3, 0];
  for (const s of order) {
    const fret = midi - OPEN_NOTES[s];
    if (fret >= 0 && fret <= 5) return { string: s, fret };
  }
  for (const s of order) {
    const fret = midi - OPEN_NOTES[s];
    if (fret >= 0 && fret <= 15) return { string: s, fret };
  }
  return null;
}

// ---------- Built-in tune notation ----------
// Tokens separated by spaces: "E3" = E string fret 3, "[G]" =
// strum a G chord, "r" = rest. ":2" sets the length in beats
// (default 1). "|" marks a bar line, "/" starts a new phrase.
export function parseScore(text) {
  const events = [];
  const tokens = text.trim().split(/\s+/);
  for (const raw of tokens) {
    if (raw === '/') {
      events.push({ kind: 'break' });
      continue;
    }
    if (raw === '|') {
      events.push({ kind: 'bar' });
      continue;
    }
    const [body, durText] = raw.split(':');
    const dur = durText ? parseFloat(durText) : 1;
    let m;
    if ((m = body.match(/^\[([A-Za-z0-9#]+)\]$/))) {
      if (!CHORDS[m[1]]) throw new Error('Unknown chord ' + m[1]);
      events.push({ kind: 'chord', chord: m[1], dur });
    } else if (body === 'r') {
      events.push({ kind: 'rest', dur });
    } else if ((m = body.match(/^([GCEAgcea])-?(\d{1,2})$/))) {
      const string = STRING_INDEX[m[1].toUpperCase()];
      const fret = parseInt(m[2], 10);
      events.push({ kind: 'note', string, fret,
        midi: OPEN_NOTES[string] + fret, dur });
    } else {
      throw new Error('Cannot read "' + raw + '"');
    }
  }
  return events;
}

// ---------- Tabs pasted by the player ----------
// Accepts classic ASCII tab (four lines, A on top) or a simple
// token list such as "E3 E3 A0 C2". Returns playable events
// (no timing: tabs found online rarely encode rhythm reliably).
export function parseUserTab(text) {
  const warnings = [];
  const lines = text.replace(/\r/g, '').split('\n');
  const tabLike = (l) => /[-–—]{2,}/.test(l) &&
    /^\s*[A-Za-z]?\s*[|:]?[-–—\d|:hpbr/\\~x()\s]*$/.test(l);
  const hasAscii = lines.filter(tabLike).length >= 4;
  if (hasAscii) {
    const ascii = parseAsciiTab(lines, tabLike, warnings);
    return { events: ascii, warnings };
  }
  const events = [];
  const tokens = text.split(/[\s,]+/).filter(Boolean);
  for (const tok of tokens) {
    if (tok === '|' || tok === '/') continue;
    const m = tok.match(/^([GCEAgcea])[-:]?(\d{1,2})$/);
    if (!m) {
      warnings.push('Skipped "' + tok + '"');
      continue;
    }
    const string = STRING_INDEX[m[1].toUpperCase()];
    const fret = parseInt(m[2], 10);
    events.push({ kind: 'note', string, fret,
      midi: OPEN_NOTES[string] + fret, dur: 1 });
  }
  if (!events.length && !warnings.length) {
    warnings.push('No notes found.');
  }
  return { events, warnings };
}

function parseAsciiTab(lines, tabLike, warnings) {
  // Group consecutive tab lines into systems of four.
  const systems = [];
  let block = [];
  const flush = () => {
    if (block.length === 6) {
      warnings.push('This looks like a guitar tab (6 lines).');
    }
    for (let i = 0; i + 4 <= block.length; i += 4) {
      systems.push(block.slice(i, i + 4));
    }
    block = [];
  };
  for (const l of lines) {
    if (tabLike(l)) block.push(l);
    else flush();
  }
  flush();

  const events = [];
  for (const sys of systems) {
    // Work out which line is which string.
    const labels = sys.map((l) => {
      const m = l.match(/^\s*([A-Za-z])\s*[|:-]/);
      return m ? m[1].toUpperCase() : null;
    });
    let map = [3, 2, 1, 0]; // default order: A, E, C, G
    const known = labels.every((x) => x && x in STRING_INDEX);
    if (known && new Set(labels).size === 4) {
      map = labels.map((x) => STRING_INDEX[x]);
    } else if (labels.some((x) => x === 'B' || x === 'D')) {
      warnings.push('Found B or D string labels: is this a '
        + 'guitar tab?');
    }
    const bodies = sys.map((l) => l.replace(/^\s*[A-Za-z]?\s*[|:]?/,
      ''));
    const width = Math.max(...bodies.map((b) => b.length));
    for (let col = 0; col < width; col++) {
      const found = [];
      bodies.forEach((b, row) => {
        const ch = b[col];
        const prev = col > 0 ? b[col - 1] : '';
        if (ch >= '0' && ch <= '9' && !(prev >= '0' && prev <= '9')) {
          let num = ch;
          const next = b[col + 1];
          if (next >= '0' && next <= '9') num += next;
          const fret = parseInt(num, 10);
          const string = map[row];
          found.push({ string, fret,
            midi: OPEN_NOTES[string] + fret });
        }
      });
      if (found.length === 1) {
        events.push({ kind: 'note', ...found[0], dur: 1 });
      } else if (found.length > 1) {
        events.push({ kind: 'shape', notes: found, dur: 1 });
      }
    }
    events.push({ kind: 'break' });
  }
  while (events.length && events[events.length - 1].kind === 'break') {
    events.pop();
  }
  return events;
}

// Playable events only (no bars or phrase breaks).
export function playable(events) {
  return events.filter((e) => e.kind === 'note' ||
    e.kind === 'chord' || e.kind === 'shape' || e.kind === 'rest');
}

export function describePosition(ev) {
  if (ev.kind === 'note') {
    const s = STRINGS[ev.string].name;
    return ev.fret === 0 ? s + ' string, open'
      : s + ' string, fret ' + ev.fret;
  }
  if (ev.kind === 'chord') return 'Strum ' + chordLabel(ev.chord);
  if (ev.kind === 'shape') return 'Play these notes together';
  return 'Rest';
}
