import assert from 'node:assert/strict';
import test from 'node:test';
import { makeScore } from '../web/js/practice-engine.js';
import { Session } from '../web/js/session.js';

test('preview, playback, tapping and review work without Array.prototype.findLast', () => {
  const score = makeScore([
    { meter: '4/4', lines: [[8, 8]] },
    { meter: '3/4', lines: [[4, -4, 4]] },
  ], 120);
  // Shadow the method on these arrays only; leave the test runner's built-ins alone.
  for (const array of [score.beats, score.bars, score.events, score.notes]) {
    Object.defineProperty(array, 'findLast', { value: undefined });
  }
  const preview = new Session(score, {}, 'preview');
  assert.equal(preview.position(0).active[0].value, 8);

  const session = new Session(score, {}, 'progressive');
  assert.equal(session.position(-2).remaining, 4);
  const start = score.duration;
  const pos = session.position(start + 2.5);
  assert.equal(pos.phase, '跟练');
  assert.equal(pos.bar, 1);
  assert.equal(pos.beat, 1);
  assert.equal(pos.active[0].rest, true);

  // Anticipate the next pass, then tap once during the rest in the second bar.
  assert.equal(session.record(start - .03, 0), true);
  assert.equal(session.record(start + 2.5, 0), true);
  const [round] = session.review();
  assert.equal(round.perfect, 1);
  assert.equal(round.miss, 3);
  assert.equal(round.extra, 1);
  assert.deepEqual(round.results.find(r => r.kind === 'extra'), {
    kind: 'extra', time: 2.5, hand: 0, bar: 1, index: 1, rest: true, delta: null,
  });
});
