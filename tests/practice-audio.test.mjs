import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PracticeAudio } from '../web/js/practice-audio.js';

// Record the actual Web Audio commands without a device, wall clock or timers.
function fixture(t) {
  const sources = [];
  let ctx;
  class Context {
    state = 'suspended';
    currentTime = 5;
    sampleRate = 44100;
    constructor() { ctx = this; }
    async resume() { this.state = 'running'; }
    createWaveShaper() { return { connect() {} }; }
    createBuffer(_, size, rate) {
      const data = new Float32Array(size);
      return { duration: size / rate, getChannelData: () => data };
    }
    createGain() {
      return {
        connect() {}, disconnect() {},
        gain: {
          setValueAtTime(value) { this.value = value; },
          linearRampToValueAtTime(value, at) { this.release = [value, at]; }
        }
      };
    }
    createBufferSource() {
      const source = {
        connect(level) { this.level = level; },
        disconnect() { this.disconnected = true; },
        start(time) { this.startTime = time; },
        stop(time = 0) { this.stopTime = time; }
      };
      sources.push(source);
      return source;
    }
  }
  globalThis.window = { AudioContext: Context };
  t.after(() => { delete globalThis.window; });
  return { audio: new PracticeAudio(), sources, get ctx() { return ctx; } };
}

test('practice cues share a clock and respect hand, beat, syllable and mute', async t => {
  const { audio, sources } = fixture(t);
  audio.tap(0);
  await audio.unlock();
  assert.equal(audio.now, 5);
  audio.click(6, false, 0);
  audio.speak(6, 'Shh', .5);
  audio.guide(6, 0, 0);
  assert.equal(sources.length, 0);
  audio.tap(0, .6);
  audio.tap(1, .5, 6);
  audio.click(6, false);
  audio.click(6, true);
  for (const name of ['Ta', 'Ti', 'Ki', 'To-e']) audio.speak(6, name, .08);
  assert.equal(sources.length, 8);
  assert.equal(sources[0].startTime, 5);
  assert.equal(sources[0].level.gain.value, .6);
  assert.ok(sources.slice(1).every(s => s.startTime === 6));
  assert.ok(sources.slice(4).every(s => s.stopTime === 6.08));
  assert.equal(new Set(sources.map(s => s.buffer)).size, sources.length);
  for (const s of sources) {
    const samples = s.buffer.getChannelData(0);
    assert.ok(samples.every(x => Math.abs(x) <= 1));
    assert.ok(samples.some(x => Math.abs(x) > .2));
  }
});

test('short and sustained notes end by the rest, interruption cancels queued sources', async t => {
  const testAudio = fixture(t);
  const { audio, sources } = testAudio;
  await audio.unlock();
  audio.guide(5, 2.5, 0);
  audio.guide(5, .125, 1);
  audio.click(8, true);
  assert.ok(sources[0].loop && sources[0].loopEnd <= sources[0].buffer.duration);
  assert.deepEqual(sources[0].level.gain.release, [0, 7.5]);
  assert.deepEqual(sources[1].level.gain.release, [0, 5.125]);
  assert.notEqual(sources[0].buffer, sources[1].buffer);
  sources[1].onended();
  let interrupted = false;
  audio.oninterrupt = () => { interrupted = true; };
  testAudio.ctx.state = 'interrupted';
  testAudio.ctx.onstatechange();
  assert.ok(interrupted);
  assert.deepEqual(sources.map(s => s.stopTime), [0, 5.125, 0]);
  assert.ok(sources.every(s => s.disconnected));
  audio.stop();
  await audio.unlock();
  audio.tap(0);
  assert.equal(sources.length, 4);
});

test('request media playback on supporting phones before resuming audio', async t => {
  const { audio } = fixture(t);
  const session = { type: 'auto' };
  window.navigator = { audioSession: session };
  window.AudioContext.prototype.resume = async function () {
    assert.equal(session.type, 'playback');
    this.state = 'running';
  };
  assert.equal(audio.ready, false);
  await audio.unlock();
  assert.equal(audio.ready, true);
});

test('an unavailable audio session setting does not prevent playback', async t => {
  const { audio, sources } = fixture(t);
  window.navigator = { audioSession: { set type(value) { throw new Error('Unsupported'); } } };
  await audio.unlock();
  audio.tap(0);
  assert.equal(sources.length, 1);
});

test('a blocked audio start times out and a new gesture can recover', async t => {
  const fx = fixture(t);
  const { audio, sources } = fx;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const proto = window.AudioContext.prototype;
  const resume = proto.resume;
  proto.resume = () => new Promise(() => {});
  let interrupted = false;
  audio.oninterrupt = () => { interrupted = true; };
  const blocked = audio.unlock();
  const stalled = fx.ctx;
  stalled.onstatechange?.();
  t.mock.timers.tick(3000);
  await assert.rejects(blocked, /超时/);
  assert.equal(interrupted, false, 'initial suspended event must not cancel the retry message');
  assert.equal(audio.ready, false);
  proto.resume = resume;
  await audio.unlock();
  assert.notEqual(fx.ctx, stalled);
  audio.tap(0);
  assert.equal(sources.length, 1);
});

test('guide tones keep hand cues distinct and never carry a clap into a rest', async t => {
  const { audio, sources } = fixture(t);
  await audio.unlock();
  assert.equal(audio.tone, 'mallet');
  for (const tone of ['mallet', 'classic', 'clap']) {
    audio.tone = tone;
    audio.guide(5, 2, 0, .75);
    audio.guide(7, .075, 1, .75);
    audio.guide(8, .5, 0, 0);
  }
  assert.equal(sources.length, 6);
  assert.equal(new Set(sources.map(s => s.buffer)).size, 6);
  for (const s of sources) {
    assert.equal(s.level.gain.value, .75);
    const samples = s.buffer.getChannelData(0);
    assert.ok(samples.every(x => Number.isFinite(x) && Math.abs(x) <= 1));
    assert.ok(samples.slice(0, 500).some(x => Math.abs(x) > .2));
  }
  for (const s of sources.slice(0, 4)) {
    assert.ok(s.loop && s.loopEnd <= s.buffer.duration);
    assert.equal(s.stopTime, s.startTime === 5 ? 7 : 7.075);
  }
  assert.ok(!sources[4].loop && !sources[5].loop);
  assert.ok(sources[4].stopTime > 5.08 && sources[4].stopTime < 5.2);
  assert.equal(sources[5].stopTime, 7.075);
  audio.tone = 'unknown';
  audio.guide(9, 1, 0);
  assert.equal(sources[6].buffer, sources[0].buffer);
});

test('sanxian decodes three local attacks once, releases by the rest and recovers after a load error', async t => {
  const { readFile } = await import('node:fs/promises');
  const { audio, sources } = fixture(t);
  let missing = true;
  const requests = t.mock.method(globalThis, 'fetch', async path => {
    if (missing) return {ok: false};
    const file = new URL('../web/' + path, import.meta.url);
    return new Response(await readFile(file));
  });
  window.AudioContext.prototype.decodeAudioData = async bytes => {
    const header = new DataView(bytes);
    assert.equal(header.getUint16(20, true), 1);
    assert.equal(header.getUint16(22, true), 1);
    const rate = header.getUint32(24, true);
    assert.equal(rate, 24000);
    const samples = new Int16Array(bytes, 44);
    assert.ok(samples.slice(0, rate * .015).some(v => Math.abs(v) > 5000));
    assert.equal(samples.at(-1), 0);
    return { duration: samples.length / rate };
  };
  audio.tone = 'sanxian';
  await assert.rejects(audio.unlock(), /三弦/);
  assert.equal(audio.ready, false);
  missing = false;
  await Promise.all([audio.unlock(), audio.unlock()]);
  assert.equal(audio.ready, true);
  assert.equal(requests.mock.callCount(), 6);
  for (const stroke of ['重', '轻', '闷', '空']) audio.guide(5, 1, 0, .7, stroke);
  audio.guide(6, .125, 0, .7, '重');
  audio.guide(7, 1, 0, 0, '重');
  audio.tap(0);
  assert.deepEqual(sources.map(s => s.stopTime), [5.9, 5.48, 5.144, 6.125, 5.144]);
  assert.ok(sources.every(s => !s.loop));
  assert.equal(sources[2].buffer, sources[4].buffer);
  audio.tone = 'classic';
  audio.guide(8, 1, 0);
  assert.equal(sources.at(-1).loop, true);
});
