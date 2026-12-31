import assert from 'node:assert/strict';
import test from 'node:test';
import { lessons } from '../web/js/lessons.js';
import { evaluate, makeScore } from '../web/js/practice-engine.js';

const sizes = [7, 7, 9, 8, 24, 24, 8, 9, 6, 7, 8, 26, 9, 80, 12];
const durations = new Set([1, 2, 4, 6, 8, 12, 16]);

test('all 244 practice slots contain named, playable studies and valid notation', () => {
  assert.deepEqual(lessons.map(l => l.exercises.length), sizes);
  for (const [index, lesson] of lessons.entries()) {
    assert.equal(lesson.id, index + 1);
    assert.ok(lesson.title.trim() && lesson.goal.trim());
    const titles = new Set(), scores = new Set();
    for (const exercise of lesson.exercises) {
      const { title, tip, bars, bpm = lesson.bpm } = exercise;
      const label = lesson.title + ' / ' + title;
      assert.ok(title.trim() && tip.trim(), label);
      assert.ok(!titles.has(title), label);
      titles.add(title);
      const key = JSON.stringify([bpm, bars]);
      assert.ok(!scores.has(key), label);
      scores.add(key);
      assert.ok(bpm >= 50 && bpm <= 200, label);
      const hands = lesson.id === 14 ? 2 : 1;
      for (const { meter, lines } of bars) {
        assert.equal(lines.length, hands, label);
        for (const line of lines) {
          assert.ok(line.every(n => durations.has(Math.abs(n))), label);
          const length = line.reduce((sum, n) => sum + Math.abs(n), 0);
          assert.equal(length, { '2/4': 8, '4/4': 16, '3/4': 12, '6/8': 12 }[meter], label);
        }
      }

      const score = makeScore(bars, bpm);
      assert.equal(new Set(score.notes.map(n => n.hand)).size, hands, label);
      const taps = score.notes.map(({ time, hand }) => ({ time, hand }));
      const result = evaluate(score, taps);
      assert.equal(result.accuracy, 100, label);
      assert.equal(result.perfect, taps.length, label);
    }
  }
});

test('beginner studies cover paired eighths, held notes and silent beats', () => {
  const [first, second, third, fourth] = lessons;
  const notes = first.exercises[0].bars[0].lines[0];
  assert.ok(notes.includes(4) && notes.some((n, i) => n === 2 && notes[i + 1] === 2));
  assert.ok(second.exercises.every(e => e.bars[0].lines[0].includes(8)));
  assert.ok(third.exercises.every(e => e.bars[0].lines[0].includes(-4)));
  assert.ok(fourth.exercises.every(e => e.bars.length === 2));

  // A correct final pair must not hide an early stray tap in the three-beat rest.
  const score = makeScore(third.exercises.at(-1).bars, 80);
  assert.deepEqual(score.notes.map(n => n.time), [2.25, 2.625]);
  const result = evaluate(score, [{ time: 0.75 }, ...score.notes]);
  assert.equal(result.extra, 1);
  assert.equal(result.results[0].rest, true);
  assert.ok(result.accuracy < 100);
});

test('changing meters preserve the quarter pulse and 6/8 counts two dotted beats', () => {
  for (const { bars } of lessons[11].exercises) {
    const score = makeScore(bars, 80);
    assert.deepEqual(new Set(bars.map(b => b.meter)), new Set(['3/4', '4/4']));
    assert.ok(score.beats.every((beat, i) => beat.time === i * 0.75));
    assert.equal(score.beats.filter(b => b.accent).length, bars.length);
  }
  for (const { bars } of lessons[12].exercises) {
    const score = makeScore(bars, 60);
    assert.ok(bars.every(b => b.meter === '6/8'));
    assert.equal(score.duration, bars.length * 2);
  }
});

test('duets preserve each independent line when the hands trade roles', () => {
  const exercises = lessons[13].exercises;
  assert.deepEqual([...new Set(exercises.map(e => e.bpm))], [70, 52, 90]);
  for (const start of [0, 48]) {
    for (let i = 0; i < 16; i++) {
      const base = exercises[start + i];
      const swapped = exercises[start + i + 16];
      assert.deepEqual(swapped.bars, base.bars.map(({ meter, lines }) => ({
        meter, lines: [lines[1], lines[0]]
      })));
    }
  }
});
