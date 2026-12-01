// Original score for Proof of Life. Run: node compose-score.mjs <MIDI output directory>.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('Provide a directory for the four MIDI files');
mkdirSync(out, { recursive: true });
const ppq = 480;
function variable(number) {
  const bytes = [number & 127];
  while ((number = Math.floor(number / 128)) > 0) bytes.unshift(128 + (number & 127));
  return bytes;
}
function u32(n) {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
}
function writeCue(id, bpm, compose) {
  const events = [];
  function event(beat, bytes) {
    events.push({ tick: Math.round(beat * ppq), bytes });
  }
  const micros = Math.round(60000000 / bpm);
  event(0, [255, 81, 3, ...u32(micros).slice(1)]);
  // Felt piano at left, cello at right, pizzicato near centre, clarinet behind.
  for (const [ch, patch, pan, level] of [
    [0, 0, 49, 103],
    [1, 42, 78, 79],
    [2, 45, 57, 77],
    [3, 71, 69, 66],
  ]) {
    event(0, [192 + ch, patch]);
    event(0, [176 + ch, 10, pan]);
    event(0, [176 + ch, 7, level]);
    event(0, [176 + ch, 91, 36]);
  }
  function note(ch, start, pitch, length, velocity) {
    event(start, [144 + ch, pitch, velocity]);
    event(start + length, [128 + ch, pitch, 0]);
  }
  function phrase(ch, start, notes) {
    for (const [offset, pitch, duration, velocity] of notes)
      note(ch, start + offset, pitch, duration, velocity);
  }
  compose(note, phrase);
  events.sort((a, b) => a.tick - b.tick);
  let previous = 0;
  const track = [];
  for (const { tick, bytes } of events) {
    track.push(...variable(tick - previous), ...bytes);
    previous = tick;
  }
  track.push(0, 255, 47, 0);
  writeFileSync(
    join(out, id + '.mid'),
    Buffer.from([
      77,
      84,
      104,
      100,
      0,
      0,
      0,
      6,
      0,
      0,
      0,
      1,
      1,
      224,
      77,
      84,
      114,
      107,
      ...u32(track.length),
      ...track,
    ]),
  );
}

writeCue('slip', 64, (note, phrase) => {
  // The unanswered, three-note question on the slip of paper.
  phrase(0, 0.35, [
    [0, 57, 0.8, 53],
    [1.55, 60, 0.65, 56],
    [2.65, 64, 2.1, 50],
    [6.2, 59, 2.2, 40],
    [10, 57, 1.15, 47],
    [11.5, 60, 1.2, 45],
    [13.2, 62, 2.2, 49],
    [16.4, 55, 2.9, 37],
  ]);
  phrase(1, 2.75, [
    [0, 45, 2.8, 43],
    [5.3, 43, 2.3, 38],
    [10.8, 50, 2.1, 42],
    [13.8, 43, 2.7, 34],
  ]);
  note(0, 17.1, 62, 2.2, 34);
});
writeCue('forme', 83, (note, phrase) => {
  const chords = [
    [45, 52, 60],
    [41, 48, 57],
    [48, 55, 62],
    [43, 50, 59],
    [45, 52, 60],
    [38, 45, 53],
    [41, 48, 57],
    [40, 47, 59],
  ];
  chords.forEach(([low, fifth, top], i) => {
    const start = i * 4;
    note(2, start, low, 0.68, 63);
    note(2, start + 2.55, fifth, 0.46, 48);
    if (i % 2 === 0)
      phrase(0, start, [
        [0.8, top, 1.13, 55],
        [2.1, top + 4, 0.56, 45],
        [3.1, top + 2, 0.63, 48],
      ]);
    else
      phrase(0, start, [
        [0.35, top, 1.4, 49],
        [2.4, top - 2, 1.2, 44],
      ]);
    if ([1, 4, 6].includes(i)) note(1, start + 0.25, low + 12, 2.8, 39);
  });
});
writeCue('roller', 92, (note, phrase) => {
  const bass = [45, 45, 41, 43, 38, 41, 40, 40];
  bass.forEach((root, i) => {
    const start = i * 3;
    phrase(2, start, [
      [0, root, 0.45, 72],
      [1.05, root + 7, 0.34, 50],
      [2.12, root + 12, 0.31, 57],
    ]);
    if (i % 2 === 0)
      phrase(0, start, [
        [0.42, root + 19, 0.5, 62],
        [1.55, root + 15, 0.7, 50],
        [2.52, root + 14, 0.4, 48],
      ]);
    if (i % 2 === 1) note(1, start + 0.1, root + 12, 2.55, 54);
  });
  phrase(3, 10, [
    [0, 64, 1.2, 39],
    [1.55, 62, 1.5, 46],
    [4.5, 59, 2, 43],
  ]);
});
writeCue('crossing', 66, (note, phrase) => {
  // Resolve the opening minor third to a major one once the boat turns.
  phrase(0, 0.8, [
    [0, 57, 1.2, 55],
    [1.6, 61, 1.05, 60],
    [3.1, 64, 2.5, 56],
    [6.7, 66, 1.6, 52],
    [8.6, 64, 2, 49],
    [11.5, 61, 1.3, 47],
    [13.25, 59, 1.8, 43],
    [16, 57, 3.8, 39],
  ]);
  phrase(1, 0.7, [
    [0, 45, 3.6, 43],
    [4.2, 50, 3.2, 48],
    [8.2, 54, 2.4, 48],
    [11.8, 52, 2.7, 43],
    [15.8, 45, 4.0, 39],
  ]);
  phrase(3, 5.2, [
    [0, 69, 2.05, 39],
    [3.0, 66, 2.4, 42],
    [6.8, 64, 2.0, 38],
    [10.8, 61, 3.5, 33],
  ]);
  note(0, 16.9, 64, 3.2, 35);
  note(0, 17.15, 69, 3.4, 29);
});
