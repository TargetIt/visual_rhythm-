import { clapPCM } from './clap.js';

// All cues play locally. They share the same audio clock as the tap
// targets, including the optional spoken cues (no speechSynthesis queue).
const TAU = Math.PI * 2;
export const guideTones = { mallet: '木琴', clap: '拍手', classic: '电子音', sanxian: '三弦' };

// Three independent, trimmed one-shots. Decode before the count-in so network
// latency can't move one pluck in relation to the others.
async function loadPlucks(ctx) {
  const samples = { '重': 'strong', '轻': 'light', '闷': 'muted' };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const entries = await Promise.all(Object.entries(samples).map(async ([stroke, file]) => {
      const response = await fetch('./audio/sanxian-' + file + '.wav', { signal: controller.signal });
      if (!response.ok) throw new Error('三弦音色加载失败');
      return [stroke, await ctx.decodeAudioData(await response.arrayBuffer())];
    }));
    return Object.fromEntries(entries);
  } finally {
    clearTimeout(timeout);
  }
}

function render(ctx, seconds, peak, sample) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(seconds * rate), rate);
  const data = buffer.getChannelData(0);
  let max = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    data[i] = sample(t) * Math.min(1, t / .0008, (seconds - t) / .005);
    max = Math.max(max, Math.abs(data[i]));
  }
  const scale = peak / (max || 1);
  for (let i = 0; i < data.length; i++) data[i] *= scale;
  return buffer;
}

// Two short, inharmonic resonances for the wood block. Finger feedback is
// lower and has a wider, noisier attack than the metronome.
function knock(ctx, hz, finger = false) {
  return render(ctx, .105, finger ? .53 : .35, t => {
    const phase = TAU * hz * t;
    const strike = (Math.random() * 2 - 1) * Math.exp(-240 * t);
    return Math.sin(phase) * Math.exp(-65 * t)
      + .48 * Math.sin(phase * 2.68) * Math.exp(-130 * t)
      + (finger ? .88 : .15) * strike;
  });
}

// An impulse excites each vocal-tract resonance, which then decays.
function resonator(rate, hz, width) {
  const angle = TAU * hz / rate;
  const r = Math.exp(-Math.PI * width / rate);
  const a = 2 * r * Math.cos(angle), b = r * r, c = Math.sin(angle);
  let last = 0, previous = 0;
  return input => {
    const y = a * last - b * previous + c * input;
    previous = last;
    last = y;
    return y;
  };
}

function syllable(ctx, name) {
  const rate = ctx.sampleRate;
  const velar = name === 'ki';
  const [first, second, third] = {
    a: [790, 1280, 2770], i: [325, 2420, 3120], o: [490, 930, 2640]
  }[name[1]];
  const f1 = resonator(rate, first, 98);
  const f2 = resonator(rate, second, 135);
  const f3 = resonator(rate, third, 180);
  const burst = resonator(rate, velar ? 2020 : 5050, velar ? 690 : 1750);
  let phase = 1;
  return render(ctx, .26, .46, t => {
    const h = t - (velar ? .025 : .016);
    const noise = Math.random() * 2 - 1;
    const attack = burst(noise) * .22 * Math.exp(-t * (velar ? 125 : 96));
    if (h < 0) return attack;
    phase += (173 + 13 * Math.exp(-h * 26) - 58 * h) / rate;
    const pulse = phase >= 1 ? 1 : 0;
    phase -= pulse;
    const excitation = pulse + .014 * noise;
    const vowel = f1(excitation) + .64 * f2(excitation) + .26 * f3(excitation);
    return attack + vowel * Math.min(1, h * 150, (.26 - t) * 13);
  });
}

function handClaps(ctx) {
  const bytes = Uint8Array.from(atob(clapPCM), c => c.charCodeAt(0));
  const pcm = new DataView(bytes.buffer);
  // Play the right hand slightly higher so both onsets are distinguishable.
  return [24000, 28800].map(rate => {
    const buffer = ctx.createBuffer(1, bytes.length / 2, rate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = pcm.getInt16(2 * i, true) / 32768;
    return buffer;
  });
}

function mallet(ctx, hz) {
  return render(ctx, .6, .51, t => {
    const phase = TAU * hz * t;
    // Felt impact and the high modes of the bar die out before the loop.
    const decay = Math.max(0, 1 - 4 * t);
    const body = (.25 + .65 * decay * decay) * Math.sin(phase)
      + .045 * Math.sin(phase + TAU * 4 * t);
    const attack = .38 * Math.sin(phase * 4.02) * Math.exp(-29 * t)
      + .12 * Math.sin(phase * 9.61) * Math.exp(-66 * t)
      + .10 * (Math.random() * 2 - 1) * Math.exp(-320 * t);
    return (body + attack * decay) * Math.min(1, t / .0025);
  });
}

function makeKit(ctx) {
  // These frequencies complete an integer number of cycles in 250 ms.
  // Loop only the sustain, never the initial percussive attack.
  const classic = [328, 492].map(hz => render(ctx, .6, .39, t => {
    const p = TAU * hz * t;
    const attack = Math.exp(-t * 38);
    return (.38 + .55 * attack) * Math.sin(p)
      + (.07 + .36 * attack) * Math.sin(2 * p)
      + .31 * attack * Math.sin(3.64 * p);
  }));
  const words = ['ta', 'ti', 'ki', 'to'];
  return {
    clicks: [knock(ctx, 938), knock(ctx, 1400)],
    fingers: [knock(ctx, 420, true), knock(ctx, 672, true)],
    guides: { classic, mallet: [392, 524].map(hz => mallet(ctx, hz)), clap: handClaps(ctx) },
    words: Object.fromEntries(words.map(name => [name, syllable(ctx, name)]))
  };
}

export class PracticeAudio {
  oninterrupt = null;
  #tone = 'mallet';
  #ctx;
  #output;
  #kit;
  #voices = new Set();

  get now() { return this.#ctx?.currentTime ?? 0; }
  get tone() { return this.#tone; }
  set tone(value) {
    this.#tone = Object.prototype.hasOwnProperty.call(guideTones, value) ? value : 'mallet';
  }
  get ready() {
    return this.#ctx?.state === 'running' && !!this.#kit
      && (this.tone !== 'sanxian' || !!this.#kit.plucks);
  }

  async unlock() {
    if (this.ready) return;
    // Request the media route before opening Web Audio on supporting phones.
    try {
      const session = window.navigator?.audioSession;
      if (session && session.type !== 'playback') session.type = 'playback';
    } catch { /* Embedded browsers can expose a read-only session. */ }
    if (!this.#ctx || this.#ctx.state === 'closed') {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw new Error('浏览器不支持 Web Audio');
      const ctx = this.#ctx = new Audio({ latencyHint: 'interactive' });
      this.#output = ctx.createWaveShaper();
      this.#output.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh(i / 1024 - 1));
      this.#output.connect(ctx.destination);
      this.#kit = null;
      ctx.onstatechange = () => {
        // An initial suspended event is part of startup, not an interruption.
        if (!this.#kit || ctx !== this.#ctx || ctx.state === 'running') return;
        this.stop();
        this.oninterrupt?.();
      };
    }
    const ctx = this.#ctx;
    if (ctx.state !== 'running') {
      // A blocked resume can stay pending indefinitely. Let the next user
      // gesture start a fresh context, without replaying the first gesture.
      let timer;
      try {
        await Promise.race([
          ctx.resume(),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('音频启动超时')), 2000);
          })
        ]);
        if (ctx !== this.#ctx || ctx.state !== 'running') throw new Error('音频未能启动');
      } catch (error) {
        if (ctx === this.#ctx) {
          this.#ctx = null;
          this.#kit = null;
          ctx.onstatechange = null;
          ctx.close?.().catch(() => {});
        }
        throw error;
      } finally {
        clearTimeout(timer);
      }
    }
    if (!this.#kit) this.#kit = makeKit(ctx);
    const kit = this.#kit;
    if (this.tone === 'sanxian' && !kit.plucks) {
      if (!kit.loading) kit.loading = loadPlucks(ctx);
      try { kit.plucks = await kit.loading; }
      finally { kit.loading = null; }
      if (ctx !== this.#ctx || ctx.state !== 'running') throw new Error('音频中断');
    }
  }

  click(at, accent, gain = 1) {
    this.#play(this.#kit?.clicks[accent ? 1 : 0], at, gain);
  }

  guide(at, duration, hand, gain = 1, stroke) {
    if (this.tone === 'sanxian') {
      this.#play(this.#kit?.plucks?.[stroke || (hand ? '轻' : '重')], at, gain, duration);
      return;
    }
    this.#play(this.#kit?.guides[this.tone][hand], at, gain, duration, this.tone !== 'clap');
  }

  tap(hand, gain = 1, at = this.now) {
    const hit = this.tone === 'sanxian' ? this.#kit?.plucks?.['闷'] : this.#kit?.fingers[hand];
    this.#play(hit, at, gain);
  }

  speak(at, syllable, duration, gain = 1) {
    const key = String(syllable).trim().toLowerCase().split(/[-· ]/)[0];
    const words = this.#kit?.words;
    if (words && Object.prototype.hasOwnProperty.call(words, key)) this.#play(words[key], at, gain, duration);
  }

  #play(buffer, at, gain, duration = buffer?.duration, sustain = false) {
    const ctx = this.#ctx;
    if (!buffer || ctx.state !== 'running' || !Number.isFinite(at)
      || !Number.isFinite(duration) || duration <= 0 || !(gain > 0)) return;
    const start = Math.max(this.now, at);
    const end = at + (sustain ? duration : Math.min(duration, buffer.duration));
    if (end <= start) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (sustain) {
      source.loop = true;
      source.loopStart = .25;
      source.loopEnd = .5;
    }
    const level = ctx.createGain();
    // Release inside the written duration. The next rest stays silent.
    const release = Math.min(sustain ? .045 : .008, (end - start) * .24);
    level.gain.setValueAtTime(Math.min(1, gain), start);
    level.gain.setValueAtTime(Math.min(1, gain), end - release);
    level.gain.linearRampToValueAtTime(0, end);
    source.connect(level);
    level.connect(this.#output);
    this.#voices.add(source);
    source.onended = () => {
      this.#voices.delete(source);
      source.disconnect();
      level.disconnect();
      source.onended = null;
    };
    source.start(start);
    source.stop(end);
  }

  stop() {
    for (const source of this.#voices) {
      source.stop();
      source.onended?.();
    }
  }
}
