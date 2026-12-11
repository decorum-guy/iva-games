// Proof of Life. Compose the four original chamber cues as standard MIDI type 0.
// Times are quarter-note beats. Each wind phrase includes its written breath.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('Provide a directory for the four MIDI files');
mkdirSync(out, { recursive: true });
const instruments = {
  clarinet: [0, 71, 57, 101],
  corAnglais: [1, 69, 79, 77],
  cello: [2, 42, 50, 77],
  violas: [3, 49, 68, 65],
  horn: [4, 60, 82, 65],
};
const semitones = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function pitch(name) {
  const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(name);
  return 12 * (Number(octave) + 1) + semitones[letter] + (sharp ? 1 : 0);
}
function variable(n) {
  const bytes = [n & 127];
  while ((n = Math.floor(n / 128)) > 0) bytes.unshift(128 + (n & 127));
  return bytes;
}
function writeCue(id, bpm, compose) {
  const events = [];
  function event(beat, bytes) { events.push({ tick: Math.round(beat * 480), bytes }); }
  function tempo(start, value) {
    const micros = Math.round(60000000 / value);
    event(start, [255, 81, 3, micros >>> 16, (micros >>> 8) & 255, micros & 255]);
  }
  tempo(0, bpm);
  for (const [channel, patch, pan, level] of Object.values(instruments)) {
    event(0, [192 + channel, patch]);
    for (const [control, value] of [[7, level], [10, pan], [11, 82], [91, 35]]) {
      event(0, [176 + channel, control, value]);
    }
  }
  function voice(instrument, start, text, velocity = 70) {
    const [channel] = instruments[instrument];
    let beat = start;
    for (const item of text.split(/\s+/)) {
      const [name, value] = item.split('/');
      const beats = Number(value);
      if (!Number.isFinite(beats) || beats <= 0) throw Error('Invalid duration: ' + item);
      if (name !== '-') {
        const n = pitch(name);
        event(beat, [144 + channel, n, velocity]);
        event(beat + beats - 0.035, [128 + channel, n, 0]);
      }
      beat += beats;
    }
  }
  // Breath pressure and bow speed change inside each phrase, including sustained notes.
  function shape(instrument, points) {
    const [channel] = instruments[instrument];
    for (let i = 1; i < points.length; i++) {
      const [a, from] = points[i - 1], [b, to] = points[i];
      for (let j = 0; j <= Math.ceil((b - a) * 4); j++) {
        const t = Math.min(1, j / ((b - a) * 4));
        event(a + t * (b - a), [176 + channel, 11, Math.round(from + t * (to - from))]);
      }
    }
  }
  compose(voice, shape, tempo);
  events.sort((a, b) => a.tick - b.tick);
  let previous = 0;
  const track = [];
  for (const { tick, bytes } of events) {
    track.push(...variable(tick - previous), ...bytes);
    previous = tick;
  }
  track.push(0, 255, 47, 0);
  const header = Buffer.from('4d546864000000060000000101e04d54726b00000000', 'hex');
  header.writeUInt32BE(track.length, 18);
  writeFileSync(join(out, id + '.mid'), Buffer.concat([header, Buffer.from(track)]));
}

// A breath from the quay: E–A–B–C, hanging on B. The second sentence answers downward.
writeCue('slip', 71, (v, shape, tempo) => {
  v('clarinet', 0.32, 'E4/1 A4/2.5 B4/0.5 C5/3 B4/1 A4/3 -/1 E4/1 G4/2 A4/1 B4/3.5 -/0.5', 76);
  v('clarinet', 24.45, 'D5/2 C5/1 A4/3 -/0.75 G4/1.25 E4/4.5', 69);
  v('corAnglais', 13.5, 'C4/3.5 D4/2 E4/3 -/1 A3/4', 64);
  v('cello', 2, 'A2/6 F2/4 C3/4 G2/4 E2/4 F2/4 D3/4 A2/4', 59);
  v('violas', 8.15, 'C4/3.8 B3/3.9 D4/4 G#3/3.9 A3/4 F3/3.9 E3/4', 49);
  shape('clarinet', [[0,67],[3.5,104],[5.8,111],[10.7,65],[12.2,77],[17,102],[19.6,59],[24.4,90],[27.5,103],[30,60],[32.4,86],[36.4,38]]);
  shape('corAnglais', [[13.5,42],[16,78],[20,91],[25,54]]);
  shape('cello', [[2,45],[8,80],[16,91],[24,64],[31,78],[38,34]]);
  tempo(32, 67);
  tempo(35, 62);
});

// At the two landings, the second reed finally answers in the rests left by the first.
writeCue('forme', 76, (v, shape) => {
  v('clarinet', 0.28, 'E4/1 A4/2 B4/1 C5/2 B4/1 A4/4', 74);
  v('corAnglais', 7.7, 'E4/1.3 F4/2 E4/1 D4/2 C4/2.5 -/0.5 G3/1 C4/3', 68);
  v('clarinet', 18.25, 'G4/1.5 A4/0.5 C5/2 D5/2 E5/3 D5/1 C5/3.5 -/1.5 B4/1 A4/4', 75);
  v('corAnglais', 29.2, 'F4/3 E4/2 D4/2 C4/3 A3/4', 68);
  v('cello', 0.18, 'A2/5 E3/3 F2/4 D3/4 G2/4 C3/4 A2/4 F2/4 D3/4 E3/4 A2/4', 61);
  v('violas', 4.1, 'C4/3.8 A3/4 F3/4 B3/4 E4/4 C4/4 A3/4 F3/4 G#3/4 E3/4', 52);
  shape('clarinet', [[0,71],[4.5,104],[6,109],[10.8,61],[18,71],[23,99],[26.8,114],[31.4,72],[34.3,93],[38.4,52]]);
  shape('corAnglais', [[7.7,53],[11,101],[15.5,71],[19,82],[29,59],[31.5,93],[36,96],[42,44]]);
  shape('cello', [[0,44],[7,85],[16,65],[24,94],[32,79],[40,70],[44,36]]);
});

// The roller tightens the harmony over a held E. Longer breaths make room for the press.
writeCue('roller', 82, (v, shape, tempo) => {
  v('cello', 0, 'E2/6 F2/3 E2/3 D2/6 E2/6 A2/6 F2/3 D3/3 E3/6 A2/6', 67);
  v('corAnglais', 0.35, 'E4/1 A4/2 B4/1 C5/2 B4/3 -/1 G#4/2 A4/4.5', 70);
  v('violas', 3.1, 'B3/2.9 C4/3 B3/3 A3/6 G#3/6 E4/6 C4/3 A3/3 B3/3 G#3/3 E3/5', 61);
  v('clarinet', 12.4, 'D5/2 C5/1 B4/2 A4/1 G#4/3.5 -/1.5 E4/1 A4/2 B4/1 C5/2 D5/1 E5/4.5', 78);
  v('horn', 24.3, 'A3/5.5 -/0.5 F3/5.75 E3/5.75', 57);
  v('clarinet', 33.5, 'D5/2 C5/1 B4/3 -/0.75 G#4/2.25 A4/5', 72);
  shape('corAnglais', [[0,67],[5,107],[9,73],[12.5,99],[17,50]]);
  shape('clarinet', [[12,72],[15,100],[21.5,62],[24,82],[28.4,112],[32.8,91],[36.7,102],[40.2,66],[43.4,91],[48.4,40]]);
  shape('cello', [[0,62],[6,88],[12,69],[23,101],[31,88],[38,105],[47,43]]);
  shape('horn', [[24.3,37],[27,89],[29.8,64],[33,90],[37,81],[41.5,40]]);
  tempo(42, 76);
});

// The boat's return. Keep the original clarinet answer (A–F#–E–C#) and its breathing.
// Ruta's opening four notes return over A major, and the final descent lands on the tonic.
writeCue('crossing', 66, (v, shape, tempo) => {
  v('cello', 0.18, 'A2/4 D3/4 F#2/4 E3/4 A2/4 D3/4 E3/4 A2/6', 60);
  v('corAnglais', 0.65, 'E4/1 A4/2 B4/1 C#5/3 B4/1 A4/3', 66);
  v('clarinet', 5.2, 'A4/2.05 -/0.95 F#4/2.4 -/1.4 E4/2 -/2 C#4/3.5', 66);
  v('violas', 4.15, 'F#3/3.8 A3/4 G#3/4 E3/4 F#3/4 G#3/4 E3/5.7', 53);
  v('clarinet', 19.5, 'E4/0.75 A4/1.75 B4/0.75 C#5/2.25 B4/1.5 A4/3 E4/1 A4/5', 73);
  v('horn', 20.35, 'D3/3.5 E3/3.75 A3/5.5', 52);
  shape('corAnglais', [[0.65,59],[4.7,104],[7.3,95],[11.6,42]]);
  shape('clarinet', [[5.2,73],[6.3,92],[7.25,69],[9.5,89],[10.6,63],[13,84],[14,59],[16,75],[17.4,95],[19.4,55],[20,72],[24.2,108],[27.3,96],[29.5,67],[30,84],[34,32]]);
  shape('cello', [[0,42],[7.7,85],[12,81],[19,64],[24.3,90],[28,78],[34,31]]);
  shape('horn', [[20,32],[23,74],[26.5,86],[28.8,72],[33,29]]);
  tempo(28, 62);
  tempo(31, 57);
});
