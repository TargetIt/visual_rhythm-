import assert from 'node:assert/strict';
import test from 'node:test';
import { lanePlan, LaneJudge } from '../web/js/lane-engine.js';
import { lessons } from '../web/js/lessons.js';
import { makeScore } from '../web/js/practice-engine.js';

const bar = (...lines) => ({ meter: '4/4', lines });
const solo = makeScore([bar([4, 4, 4, 4])], 120);
const duet = makeScore([bar([4, 4, 4, 4], [8, 4, 4])], 120);
const route = (plan, pass) => plan.notes.filter(n => n.pass === pass).map(n => n.lane);

test('all 244 exercises preserve every onset, voice, rest gap, stroke and duration at every lane count', () => {
  let total = 0;
  for (const lesson of lessons) {
    for (const exercise of lesson.exercises) {
      total++;
      const score = makeScore(exercise.bars, exercise.bpm || lesson.bpm);
      const copy = JSON.stringify(score);
      const dual = exercise.bars[0].lines.length === 2;
      for (const hand of dual ? [-1, 0, 1] : [-1]) {
        const played = score.notes.filter(n => hand < 0 || hand === n.hand);
        for (let lanes = 0; lanes <= 4; lanes++) {
          const both = dual && hand === -1;
          const plan = lanePlan(score, hand, lanes);
          assert.equal(plan.width, Math.max(lanes || 4, both ? 2 : 1));
          assert.equal(plan.notes.length, 4 * played.length);
          assert.equal(plan.passDuration, score.duration);
          const judge = new LaneJudge(plan);
          let previous;
          for (const [i, note] of plan.notes.entries()) {
            const source = played[i % played.length];
            const pass = Math.floor(i / played.length);
            assert.equal(note.pass, pass);
            assert.equal(note.time, source.time + pass * score.duration);
            for (const key of ['hand', 'value', 'duration', 'bar', 'index', 'stroke']) {
              assert.equal(note[key], source[key]);
            }
            assert.ok(Number.isInteger(note.lane) && note.lane >= 0 && note.lane < plan.width);
            if (previous?.time === note.time) assert.ok(previous.lane < note.lane);
            assert.equal(judge.advance(note.time).length, 0);
            assert.equal(judge.hit(note.time, note.lane).note, note);
            previous = note;
          }
          assert.equal(judge.advance(4 * score.duration + 1).length, 0);
          assert.equal(judge.best, plan.notes.length);
        }
      }
      assert.equal(JSON.stringify(score), copy);
    }
  }
  assert.equal(total, 244);
});

test('auto opens inner keys first, keeps simultaneous voices on separate sides and honours solo hand selection', () => {
  const plan = lanePlan(solo);
  assert.deepEqual(plan.counts, [1, 2, 3, 4]);
  assert.deepEqual(route(plan, 0), [1, 1, 1, 1]);
  assert.deepEqual(route(plan, 1), [1, 2, 1, 2]);
  assert.deepEqual(route(plan, 2), [1, 2, 0, 2]);
  assert.deepEqual(route(plan, 3), [1, 2, 0, 3]);
  const paired = lanePlan(duet);
  assert.deepEqual(paired.counts, [2, 2, 3, 4]);
  assert.ok(paired.notes.every(n => n.hand === 0 ? n.lane < 2 : n.lane >= 2));
  assert.deepEqual(route(lanePlan(duet, 1, 0), 0), [2, 2, 2]);
  assert.deepEqual(route(lanePlan(duet, 0, 0), 0), [1, 1, 1, 1]);
  assert.equal(lanePlan(duet, -1, 1).width, 2);
  assert.deepEqual(lanePlan(duet, 1, 1, 1).counts, [1]);
});

test('fixed routes repeat, but rapid loops avoid a double on one thumb', () => {
  for (const lanes of [1, 2, 3, 4]) {
    const plan = lanePlan(solo, -1, lanes);
    assert.equal(new Set(route(plan, 0)).size, lanes);
    assert.deepEqual(route(plan, 0), route(plan, 1));
  }
  const fast = makeScore([bar([4, 4, 6, 1, 1])], 180);
  const plan = lanePlan(fast, -1, 4);
  const keys = plan.notes.map(note => note.lane);
  assert.ok(keys.every((key, i) => !i || (key < 2) !== (keys[i - 1] < 2)));
  const short = makeScore([bar([8, 8])], 70);
  assert.equal(new Set(lanePlan(short).notes.map(n => n.lane)).size, 4);
});

test('50 and 120 ms are inclusive, endpoints expire exactly once and hits never consume another lane', () => {
  const plan = lanePlan(solo, -1, 2, 1);
  const target = plan.notes[1];
  for (const sign of [-1, 1]) {
    for (const ms of [0, 50, 51, 120, 121]) {
      const judge = new LaneJudge(plan);
      const time = target.time + sign * ms / 1000;
      judge.advance(time);
      const hit = judge.hit(time, target.lane);
      const kind = ms > 120 ? 'extra' : ms <= 50 ? 'perfect' : sign < 0 ? 'early' : 'late';
      assert.equal(hit.kind, kind);
      assert.equal(hit.note, ms > 120 ? null : target);
      assert.equal(hit.delta, ms > 120 ? null : time - target.time);
      judge.advance(10);
      assert.equal(judge.results.get(target).kind, ms > 120 ? 'miss' : kind);
      assert.deepEqual(judge.advance(10), []);
    }
  }
  const judge = new LaneJudge(plan);
  assert.deepEqual(judge.hit(0, 1), { kind:'extra', pass:0, delta:null, note:null, expectedLane:0 });
  assert.equal(judge.results.size, 0);
  assert.equal(judge.hit(0, 0).kind, 'perfect');
  assert.equal(judge.hit(0, 0).kind, 'extra');
  assert.deepEqual(judge.advance(3), plan.notes.slice(1));
  assert.deepEqual(judge.results.get(target), { kind:'miss', delta:null });
});

test('simultaneous fingers are order-independent, nearest open note wins with ties to the earlier one', () => {
  const plan = lanePlan(duet, -1, 4);
  const judge = new LaneJudge(plan);
  assert.equal(judge.hit(0, plan.notes[1].lane).note, plan.notes[1]);
  assert.equal(judge.hit(0, plan.notes[0].lane).note, plan.notes[0]);
  assert.equal(judge.combo, 2);
  const run = lanePlan(makeScore([bar([1, 1, -2, -12])], 120), -1, 1);
  assert.equal(new LaneJudge(run).hit(.0625, 0).note, run.notes[0]);
  assert.equal(new LaneJudge(run).hit(.08, 0).note, run.notes[1]);
});

test('rests limit anticipations within and across passes, silent measures do not create keys', () => {
  const score = makeScore([bar([4, -1, 1, 2, 6, 1, -1])], 120);
  const plan = lanePlan(score, -1, 1, 2);
  for (const target of [plan.notes[1], plan.notes[5]]) {
    const judge = new LaneJudge(plan);
    judge.advance(target.time - .08);
    assert.equal(judge.hit(target.time - .08, 0).kind, 'extra');
    const result = judge.hit(target.time - .04, 0);
    assert.equal(result.note, target);
    assert.equal(result.pass, target.pass);
  }
  const silent = lanePlan(makeScore([bar([-16])], 60));
  const judge = new LaneJudge(silent);
  assert.deepEqual(judge.advance(4), []);
  assert.deepEqual(judge.hit(4, 0), { kind:'extra', pass:1, delta:null, note:null });
});

test('reset preserves only completed rounds, including streak breaks from extras', () => {
  const plan = lanePlan(solo, -1, 2);
  const judge = new LaneJudge(plan);
  for (const n of plan.notes.slice(0, 7)) {
    judge.advance(n.time);
    judge.hit(n.time, n.lane);
    if (n.time === .5) judge.hit(.6, n.lane);
  }
  assert.equal(judge.best, 5);
  judge.reset(1);
  assert.equal(judge.combo, 2);
  assert.equal(judge.best, 2);
  assert.equal(judge.results.size, 4);
  assert.deepEqual(judge.advance(2), []);
  assert.equal(judge.hit(2, 0).note, plan.notes[4]);
  assert.equal(judge.combo, 3);
  judge.reset();
  assert.equal(judge.results.size, 0);
  assert.equal(judge.combo, 0);
  assert.equal(judge.best, 0);
  assert.equal(judge.hit(0, 0).note, plan.notes[0]);
});

test('resuming at a pass boundary closes any unresolved previous late window', () => {
  const score = makeScore([bar([8, 6, 1, 1])], 180);
  const plan = lanePlan(score, -1, 4);
  const judge = new LaneJudge(plan);
  for (const n of plan.notes.slice(0, 3)) judge.hit(n.time, n.lane);
  assert.deepEqual(judge.advance(score.duration), []);
  judge.reset(1);
  assert.equal(judge.results.get(plan.notes[3]).kind, 'miss');
  assert.equal(judge.combo, 0);
  assert.equal(judge.best, 3);
  const n = plan.notes[4];
  assert.equal(judge.hit(n.time, n.lane).kind, 'perfect');
});
