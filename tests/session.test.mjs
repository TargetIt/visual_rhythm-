import test from 'node:test';
import assert from 'node:assert/strict';
import { makeScore } from '../web/js/practice-engine.js';
import { Session } from '../web/js/session.js';

const options = { click: 50, guide: 75, voice: 40, finalClick: false, offset: 0 };
const bar = (meter, ...lines) => ({ meter, lines });
const single = makeScore([bar('4/4', [4, -4, 8])], 120);
const dual = makeScore([bar('3/4', [4, 4, 4], [8, 4])], 120);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

// Move the audio clock explicitly and service the short look-ahead queue.
// This checks the times handed to Web Audio without sleeping or using a device.
function clock(t) {
  const events = [];
  const timers = new Set();
  t.mock.method(globalThis, 'setInterval', fn => { timers.add(fn); return fn; });
  t.mock.method(globalThis, 'clearInterval', fn => timers.delete(fn));
  const store = kind => (at, ...args) => events.push({ kind, at, args, gain: kind === 'guide' ? args[2] : args.at(-1) });
  const audio = {
    now: 10, stopped: 0,
    click: store('click'), guide: store('guide'), speak: store('voice'),
    stop() { this.stopped++; },
  };
  function advance(seconds) {
    for (let i = 0; i < Math.ceil(seconds * 20); i++) {
      audio.now += .05;
      for (const callback of timers) callback();
    }
  }
  return { audio, events, advance };
}

test('count-in uses the first meter, and playback locates rests and changing beat groups', () => {
  const score = makeScore([bar('6/8', [6, -6]), bar('3/4', [8, 4])], 88);
  const session = new Session(score, options, 'progressive');
  const pulse = 60 / 88;
  close(session.countIn, 2 * pulse);
  close(session.duration, 20 * pulse);
  const before = session.position(-session.countIn - .08);
  assert.equal(before.remaining, 2);
  assert.deepEqual(before.active, []);
  assert.equal(session.position(-.01).remaining, 1);
  for (let i = 0; i < 4; i++) {
    for (const event of score.events) {
      const pos = session.position(i * score.duration + event.time);
      assert.equal(pos.pass, i);
      assert.equal(pos.bar, event.bar);
      assert.equal(pos.remaining, 0);
      assert.deepEqual(pos.active, [event]);
    }
    assert.equal(session.position(i * score.duration + pulse).beat, 1);
    assert.equal(session.position(i * score.duration + 2 * pulse).beat, 0);
  }
});

test('demo is unscored, anticipations belong to the next pass, and session end is exclusive', () => {
  const s = new Session(single, options, 'progressive');
  assert.equal(s.record(-.5, 0), false);
  assert.equal(s.record(1, 0), false);
  assert.equal(s.record(1.93, 0), true);
  assert.equal(s.record(3, 0), true);
  assert.equal(s.record(3.97, 0), true);
  assert.equal(s.record(4.5, 0), true);
  assert.equal(s.record(5, 0), true);
  assert.equal(s.record(8, 0), false);
  const review = s.review();
  assert.deepEqual(review.map(r => [r.pass, r.phase]), [[1, '跟练'], [2, '独练'], [3, '检验']]);
  assert.equal(review[0].early, 1);
  close(review[0].results[0].delta, -.07);
  assert.equal(review[1].perfect, 2);
  assert.equal(review[1].extra, 1);
  assert.equal(review[1].results[1].rest, true);
  assert.equal(review[2].miss, 2);
});

test('left, right and combined sessions use only their selected hands for display and scoring', () => {
  for (const hand of [0, 1, -1]) {
    const s = new Session(dual, options, 'guided', hand);
    const wanted = dual.notes.filter(e => hand < 0 || e.hand === hand);
    assert.deepEqual(s.position(0).active, wanted.filter(e => e.time === 0));
    for (const note of dual.notes) assert.equal(s.record(note.time, note.hand), wanted.includes(note));
    const first = s.review()[0];
    assert.equal(first.perfect, wanted.length);
    assert.equal(first.accuracy, 100);
    assert.equal(first.extra, 0);
  }
});

test('pausing cancels queued sounds, rearming preserves only fully completed passes', t => {
  const { audio, events, advance } = clock(t);
  const s = new Session(single, options, 'guided');
  const run = s.arm(audio);
  s.record(0, 0);
  s.record(1, 0);
  s.record(2, 0);
  s.record(3.97, 0); // assigned ahead to pass 3 just before pausing in pass 2
  run.cancel();
  const queued = events.length;
  advance(2);
  assert.equal(audio.stopped, 1);
  assert.equal(events.length, queued);
  const resumed = s.arm(audio, 1);
  assert.equal(s.position(resumed.clock()).pass, 1);
  assert.equal(s.record(1, 0), false);
  assert.equal(s.review()[0].accuracy, 100);
  assert.deepEqual(s.taps.map(taps => taps.length), [2, 0, 0, 0]);
  advance(9);
  assert.equal(events.slice(queued).filter(e => e.kind === 'guide').length, 6);
  resumed.cancel();
});

test('progressive audio separates count-in, demo, quieter guided practice, solo and final pass', t => {
  const { audio, events, advance } = clock(t);
  const s = new Session(single, { ...options, offset: 85 }, 'progressive');
  const run = s.arm(audio);
  const start = audio.now - run.clock() - .085;
  advance(11);
  const times = kind => events.filter(e => e.kind === kind).map(e => Math.round(1000 * (e.at - start)));
  assert.deepEqual(times('click'), Array.from({ length: 16 }, (_, i) => (i - 4) * 500));
  assert.deepEqual(times('guide'), [0, 1000, 2000, 3000]);
  assert.deepEqual(times('voice'), times('guide'));
  const guides = events.filter(e => e.kind === 'guide');
  assert.deepEqual(guides.map(e => e.args[0]), [.5, 1, .5, 1]);
  close(guides[0].gain, .75);
  assert.ok(guides[2].gain > 0 && guides[2].gain < guides[0].gain);
  assert.deepEqual(events.filter(e => e.kind === 'voice').map(e => e.args[0]), ['Ta', 'To', 'Ta', 'To']);
  assert.equal(events.filter(e => e.kind === 'click' && e.args[0]).length, 4);
  run.cancel();
});

test('preview skips count-in and scoring, plays only selected hands and reads one line', t => {
  const { audio, events, advance } = clock(t);
  for (const hand of [1, -1]) {
    events.length = 0;
    const s = new Session(dual, options, 'preview', hand);
    assert.equal(s.countIn, 0);
    assert.equal(s.duration, dual.duration);
    const run = s.arm(audio);
    assert.equal(s.record(0, 1), false);
    assert.deepEqual(s.review(), []);
    advance(2);
    assert.equal(events.filter(e => e.kind === 'click').length, 3);
    const guides = events.filter(e => e.kind === 'guide');
    assert.deepEqual(guides.map(e => e.args[1]), hand === 1 ? [1, 1] : [0, 1, 0, 0, 1]);
    const words = events.filter(e => e.kind === 'voice').map(e => e.args[0]);
    assert.deepEqual(words, hand === 1 ? ['To', 'Ta'] : ['Ta', 'Ta', 'Ta']);
    run.cancel();
  }
});

test('solo keeps optional final clicks and negative latency correction leaves time for count-in', t => {
  const { audio, events, advance } = clock(t);
  const s = new Session(dual, { ...options, finalClick: true, offset: -140 }, 'solo');
  const run = s.arm(audio);
  close(run.clock(), -s.countIn - .08);
  advance(8);
  assert.equal(events.length, 15);
  assert.ok(events.every(e => e.kind === 'click' && e.gain === .5));
  run.cancel();
});

test('zero volumes mute each bus independently even in count-in, demo and preview', t => {
  const { audio, events, advance } = clock(t);
  for (const [mode, muted] of [
    ['progressive', ['click']], ['guided', ['voice']], ['guided', ['guide']],
    ['progressive', ['guide', 'voice']], ['preview', ['guide', 'voice', 'click']],
  ]) {
    events.length = 0;
    const opts = { ...options };
    for (const key of muted) opts[key] = 0;
    const run = new Session(single, opts, mode).arm(audio);
    advance(11);
    const audible = new Set(events.filter(e => e.gain > 0).map(e => e.kind));
    assert.deepEqual(audible, new Set(['click', 'guide', 'voice'].filter(k => !muted.includes(k))), mode);
    run.cancel();
  }
});

test('two-beat sanxian cues keep their articulation, rests and placement at different tempos', async t => {
  const { shanbei } = await import('../web/js/shanbei.js');
  const { audio, events, advance } = clock(t);
  for (const exercise of shanbei.exercises) {
    for (const bpm of [48, 96, 180]) {
      events.length = 0;
      const score = makeScore(exercise.bars, bpm);
      const preview = new Session(score, { ...options, voice: 0 }, 'preview');
      assert.equal(preview.countIn, 0);
      close(new Session(score, options, 'guided').countIn, 120 / bpm);
      const start = audio.now + .08;
      const run = preview.arm(audio);
      advance(score.duration + .5);
      const guides = events.filter(e => e.kind === 'guide');
      assert.equal(guides.length, score.notes.length);
      assert.deepEqual(guides.map(e=>e.args[3]), exercise.bars.flatMap(b=>[...b.strokes].filter(s=>s!=='空')));
      guides.forEach((cue,i) => close(cue.at - start, score.notes[i].time));
      assert.equal(events.filter(e=>e.kind === 'click').length, exercise.bars.length*2);
      run.cancel();
    }
  }
  assert.throws(()=>makeScore([{meter:'2/4', strokes:'重轻', lines:[[4,-4]]}], 80), RangeError);
});
