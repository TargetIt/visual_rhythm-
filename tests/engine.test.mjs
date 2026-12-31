import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createChart, Round } from '../web/js/engine.js';

const { rhythmLibrary } = JSON.parse(readFileSync(new URL('../rhythm-patterns.json', import.meta.url)));
const sparse = { tracks: { 0: 'X---x-----------', 3: 'X---------------' } };

test('all five built-in charts loop over eight bars without altering timing or adding notes', () => {
  assert.equal(Object.keys(rhythmLibrary).length, 5);
  for (const pattern of Object.values(rhythmLibrary)) {
    const chart = createChart(pattern, pattern.bpm);
    const tracks = Object.values(pattern.tracks);
    const expected = tracks.reduce((count, track) =>
      count + track.replaceAll('-', '').length * (128 / track.length), 0);
    assert.equal(chart.notes.length, expected);
    assert.equal(chart.duration, 32 * 60 / pattern.bpm);
    assert.equal(chart.bars, 8);
    const round = new Round(chart);
    let last = -1;
    let simultaneous = 0;
    for (const { time, lane, strong } of chart.notes) {
      assert.ok(time >= last && time < chart.duration);
      simultaneous = time === last ? simultaneous + 1 : 1;
      assert.ok(simultaneous <= 2, 'Built-in chords should be playable with two thumbs');
      const step = Math.round(time / chart.beat * 4);
      assert.equal(tracks[lane][step % tracks[lane].length], strong ? 'X' : 'x');
      assert.deepEqual(round.advance(time), []);
      assert.equal(round.hit(lane, time).state, 'perfect');
      last = time;
    }
    assert.deepEqual(round.advance(chart.duration + 1), []);
    assert.equal(round.stats.perfect, expected);
    assert.equal(round.stats.total, expected);
    assert.equal(round.stats.maxCombo, expected);
    assert.equal(round.stats.accuracy, 100);
  }
});

test('custom grid at different tempos has a stable beat, lane and accent mapping', () => {
  for (const bpm of [60, 97, 120, 200]) {
    const { notes, duration, beat } = createChart(sparse, bpm, 2);
    assert.equal(beat, 60 / bpm);
    assert.equal(duration, 8 * beat);
    assert.deepEqual(notes, [
      { time: 0, lane: 0, strong: true }, { time: 0, lane: 3, strong: true },
      { time: beat, lane: 0, strong: false },
      { time: 4 * beat, lane: 0, strong: true }, { time: 4 * beat, lane: 3, strong: true },
      { time: 5 * beat, lane: 0, strong: false },
    ]);
  }
  assert.throws(() => createChart(sparse, 0), RangeError);
  assert.throws(() => createChart(sparse, 120, 1.5), RangeError);
  assert.throws(() => createChart({ tracks: { 0: 'X-?' } }, 120), TypeError);
});

test('two simultaneous presses are independent, extra taps do nothing, chart stays reusable', () => {
  const chart = createChart(sparse, 120, 1);
  const round = new Round(chart);
  assert.equal(round.stats.accuracy, 100);
  assert.equal(round.hit(0, -0.101), null);
  assert.equal(round.hit(1, 0), null);
  assert.equal(round.hit(3, 0).state, 'perfect');
  assert.equal(round.hit(3, 0), null);
  assert.equal(round.hit(0, 0.06).state, 'good');
  assert.equal(round.stats.score, 330 + 240);
  assert.equal(round.stats.combo, 2);
  assert.equal(round.hit(0, 0.601), null);
  assert.deepEqual(round.advance(1), [round.notes[2]]);
  assert.deepEqual(round.advance(1), []);
  assert.deepEqual(round.stats, {
    score: 570, combo: 0, maxCombo: 2, perfect: 1, good: 1, miss: 1, accuracy: 200 / 3, total: 3,
  });
  assert.ok(chart.notes.every(note => !('state' in note)));
  assert.ok(new Round(chart).notes.every(note => note.state === 'pending'));
});

test('early and late windows include their exact boundaries even with floating-point error', () => {
  for (const sign of [1, -1]) {
    for (const [offset, result] of [[0.05, 'perfect'], [0.05001, 'good'], [0.1, 'good'], [0.10001, null]]) {
      const round = new Round({ notes: [{ lane: 1, time: 23.3, strong: true }] });
      const now = 23.3 + offset * sign;
      const missed = round.advance(now);
      assert.equal(round.hit(1, now)?.state ?? null, result);
      assert.equal(missed.length, Number(sign > 0 && result === null));
    }
  }
});

test('the closest pending note wins overlapping windows, earlier note breaks a tie', () => {
  const chart = createChart({ tracks: { 0: 'XX--------------' } }, 120, 1);
  const round = new Round(chart);
  assert.equal(round.hit(0, 0.09), round.notes[1]);
  assert.deepEqual(round.advance(0.11), [round.notes[0]]);
  const tie = new Round(chart);
  assert.equal(tie.hit(0, 0.0625), tie.notes[0]);
});

test('combo tops out at 3x and a frame skip accounts for every intervening miss exactly once', () => {
  const round = new Round(createChart({ tracks: { 2: 'X---' } }, 90));
  for (const note of round.notes.slice(0, 24)) round.hit(2, note.time);
  assert.equal(round.stats.score, 300 * (19 + 19 * 20 / 20 + 5 * 3));
  assert.equal(round.advance(19.9).length, 6);
  assert.equal(round.stats.combo, 0);
  assert.equal(round.stats.maxCombo, 24);
  const prior = round.stats.score;
  round.hit(2, 20);
  assert.equal(round.stats.score, prior + 330);
  assert.equal(round.advance(30).length, 1);
  assert.equal(round.stats.miss, 7);
});
