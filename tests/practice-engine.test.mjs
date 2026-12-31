import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, makeScore, passIndex } from '../web/js/practice-engine.js';

const bar = (meter, ...lines) => ({ meter, lines });
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('meter changes preserve the pulse, reset accents, and treat 6/8 as two dotted quarters', () => {
  const score = makeScore([
    bar('4/4', [8, -4, 2, 2]), bar('3/4', [4, 4, 4]), bar('6/8', [2, 2, 2, 6]),
    bar('4/4', [16]),
  ], 120);
  assert.equal(score.duration, 6.5);
  assert.deepEqual(score.bars.map(m => [m.index, m.time, m.duration]), [
    [0, 0, 2], [1, 2, 1.5], [2, 3.5, 1], [3, 4.5, 2],
  ]);
  assert.equal(score.beats.length, 13);
  assert.deepEqual(score.beats.filter(b => b.accent).map(b => b.time), [0, 2, 3.5, 4.5]);
  assert.deepEqual(score.beats.map(b => b.beat), [0, 1, 2, 3, 0, 1, 2, 0, 1, 0, 1, 2, 3]);
  assert.ok(score.beats.every((b, i) => b.duration === 0.5 && b.time === i * 0.5));
  assert.deepEqual(score.events[1], {
    time: 1, duration: 0.5, bar: 0, hand: 0, index: 1, value: -4, rest: true,
  });
  assert.equal(score.events.length, 12);
  assert.equal(score.notes.length, 11);
  assert.equal(score.notes[1].index, 2);
  score.notes.filter(n => n.bar === 2).forEach((note, i) => {
    close(note.time, 3.5 + i / 6);
    close(note.duration, i === 3 ? 0.5 : 1 / 6);
  });
});

test('each hand must fill the entire measure with valid signed lengths', () => {
  for (const bad of [0, -1, NaN, Infinity, '120']) {
    assert.throws(() => makeScore([bar('4/4', [16])], bad), RangeError);
  }
  for (const bad of [
    [], [bar('5/4', [20])], [bar('3/4')], [bar('4/4', [])], [bar('6/8', [6, 2])],
    [bar('3/4', [12], [4])], [bar('3/4', [12], [12], [12])], [bar('4/4', [16, 0])],
    [bar('4/4', [0.5, 15.5])], [bar('4/4', [NaN])], [bar('4/4', ['16'])],
  ]) assert.throws(() => makeScore(bad, 90), RangeError);
});

test('overlapping windows keep two consecutive hits and choose the closest when only one is possible', () => {
  const score = makeScore([bar('4/4', [1, 1, -2, -12])], 120);
  const hits = evaluate(score, [{ time: 0.08 }, { time: 0.13 }]);
  assert.equal(hits.late, 1);
  assert.equal(hits.perfect, 1);
  assert.equal(hits.accuracy, 75);
  close(hits.results[0].delta, 0.08);
  close(hits.results[1].delta, 0.005);
  assert.deepEqual(evaluate(score, [{ time: 0.10 }]).results.map(r => r.kind), ['miss', 'perfect']);
  assert.deepEqual(evaluate(score, [{ time: 0.0625 }]).results.map(r => r.kind), ['late', 'miss']);
});

test('signed early and late offsets include exact 50 and 120 ms boundaries', () => {
  const score = makeScore([bar('3/4', [12])], 100);
  for (const sign of [-1, 1]) {
    for (const ms of [0, 50, 51, 120, 121]) {
      const time = sign * ms / 1000;
      const { accuracy, results } = evaluate(score, [{ time }]);
      const result = results.find(r => r.kind !== 'extra');
      assert.equal(result.kind, ms > 120 ? 'miss' : ms <= 50 ? 'perfect' : sign < 0 ? 'early' : 'late');
      assert.equal(result.delta, ms <= 120 ? time : null);
      assert.equal(accuracy, ms <= 50 ? 100 : ms <= 120 ? 50 : 0);
      assert.equal(results.length, ms > 120 ? 2 : 1);
    }
  }
});

test('sustains and rests do not retrigger, and extras point to the exact silent event', () => {
  const score = makeScore([bar('3/4', [12]), bar('4/4', [-4, -4, -4, 2, 2])], 60);
  const taps = [{ time: 0 }, { time: 1 }, { time: 4 }, { time: 6 }, { time: 6.5 }];
  const { accuracy, results, extra, perfect } = evaluate(score, taps);
  assert.equal(accuracy, 60);
  assert.equal(extra, 2);
  assert.equal(perfect, 3);
  assert.deepEqual(results.filter(r => r.kind === 'extra'), [
    { kind: 'extra', time: 1, bar: 0, hand: 0, index: 0, rest: false, delta: null },
    { kind: 'extra', time: 4, bar: 1, hand: 0, index: 1, rest: true, delta: null },
  ]);
});

test('a short rest rejects a tap on the silent beat but tolerates slight anticipation of the next onset', () => {
  const score = makeScore([bar('4/4', [1, -1, 2, -12])], 150);
  const onRest = evaluate(score, [{ time: 0.1 }]);
  assert.equal(onRest.extra, 1);
  assert.equal(onRest.miss, 2);
  assert.equal(onRest.results[1].rest, true);
  assert.equal(evaluate(score, [{ time: 0 }, { time: 0.15 }]).extra, 1);
  assert.equal(evaluate(score, [{ time: 0 }, { time: 0.18 }]).accuracy, 100);
});

test('silent bars reward silence, repeated tapping cannot mask errors', () => {
  const silence = makeScore([bar('4/4', [-4, -4, -4, -4])], 80);
  assert.equal(evaluate(silence, []).accuracy, 100);
  assert.equal(evaluate(silence, [{ time: 1 }]).accuracy, 0);
  const score = makeScore([bar('4/4', [16])], 80);
  const stats = evaluate(score, [{ time: 0.04 }, { time: 0.01 }, { time: 0.01 }]);
  assert.equal(stats.extra, 2);
  assert.equal(stats.accuracy, 33);
  assert.equal(stats.results[0].delta, 0.01);
  assert.equal(evaluate(score, []).accuracy, 0);
});

test('simultaneous hands stay independent, sorted and reusable with out-of-order taps', () => {
  const score = makeScore([bar('3/4', [4, 4, 4], [8, 4])], 60);
  assert.deepEqual(score.notes.map(e => [e.time, e.hand]), [[0, 0], [0, 1], [1, 0], [2, 0], [2, 1]]);
  const taps = Object.freeze(score.notes.map(n => Object.freeze({ time: n.time, hand: n.hand })).reverse());
  assert.equal(evaluate(score, taps).accuracy, 100);
  const stats = evaluate(score, taps.map(t => ({ ...t, hand: 0 })));
  assert.equal(stats.miss, 2);
  assert.equal(stats.extra, 2);
  assert.equal(stats.perfect, 3);
  assert.equal(evaluate(score, taps).accuracy, 100);
  assert.throws(() => evaluate(score, [{ time: NaN }]), RangeError);
  assert.throws(() => evaluate(score, [{ time: 0, hand: 2 }]), RangeError);
});

test('long mixed-meter exercises do not drift or round a near-perfect pass up to 100', () => {
  const bars = Array.from({ length: 80 }, (_, i) =>
    i % 2 ? bar('6/8', [2, 2, 2, 6]) : bar('3/4', [4, 4, 4]));
  const score = makeScore(bars, 54.7);
  close(score.duration, 200 * 60 / 54.7);
  close(score.events.at(-1).time + score.events.at(-1).duration, score.duration);
  assert.equal(evaluate(score, score.notes).accuracy, 100);
  assert.equal(evaluate(score, [...score.notes, { time: 0 }]).accuracy, 99);
});

test('count-in and rests at the start of a pass cannot consume unrelated taps', () => {
  const score = makeScore([bar('3/4', [4, 4, 4], [-4, 4, 4])], 90);
  assert.equal(passIndex(score, -0.121), -1);
  assert.equal(passIndex(score, -0.12), 0);
  assert.equal(passIndex(score, -0.01, 1), -1);
  assert.equal(passIndex(score, 0, 1), 0);
  assert.equal(passIndex(score, 1.88), 1);
  assert.equal(passIndex(score, 1.98, 1), 0);
  assert.equal(passIndex(score, 2, 1), 1);
  assert.equal(passIndex(score, 6 - 0.03), 3);
});

test('short final notes and short final rests use different pass boundaries per hand', () => {
  const score = makeScore([bar('4/4', [8, 4, 2, 1, 1], [8, 4, 2, 1, -1])], 120);
  assert.equal(passIndex(score, 1.9375), 0);
  assert.equal(passIndex(score, 1.95), 1);
  assert.equal(passIndex(score, 1.95, 1), 0);
  assert.equal(passIndex(score, 1.96, 1), 1);
  assert.equal(passIndex(score, 7.99, 0, 4), 3);
  assert.equal(passIndex(score, 8.01, 0, 4), 3);
  assert.equal(passIndex(score, 1.99, 0, 1), 0);
  const next = evaluate(score, [{ time: 1.95 - score.duration, hand: 0 }]);
  assert.equal(next.results[0].kind, 'perfect');
});
