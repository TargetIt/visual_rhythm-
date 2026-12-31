// Short one-shots rendered once. Playing a chord only starts buffer sources,
// so the audio thread can schedule both fingers on exactly the same sample.
const TAU = 2 * Math.PI;
const clamp = value => Math.min(1, Math.max(0, Number(value) || 0));

function sample(ctx, seconds, synth) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(seconds * rate), rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    // Smooth the first millisecond and the tail to avoid abrupt edges.
    data[i] = synth(t) * Math.min(1, t * 1000, (seconds - t) * 250);
  }
  return buffer;
}

function drums(ctx, kit) {
  const pixel = kit === 'pixel';
  const electro = kit === 'electro';
  // Exponential pitch sweep, integrated into phase for a clean attack.
  const phase = (t, hz, drop, decay) => TAU * (hz * t + drop * decay * (1 - Math.exp(-t / decay)));
  function tone(p) {
    const wave = Math.sin(p);
    if (pixel) return Math.round(4 * Math.tanh(3 * wave)) / 6;
    if (electro) return Math.tanh(1.7 * wave);
    return wave + 0.24 * Math.sin(p * 2);
  }

  // Band-limit the noise and use the difference for the brighter hat.
  let low = 0, noise = 0, tick = -1;
  const smoothing = 1 - Math.exp(-TAU * 3600 / ctx.sampleRate);
  function hiss(t, bright = false) {
    const next = Math.floor(t * 8500);
    if (!pixel || next !== tick) {
      noise = Math.random() * 2 - 1;
      tick = next;
    }
    low += smoothing * (noise - low);
    return bright ? noise - low : low;
  }

  const kick = sample(ctx, 0.32, t => {
    const p = phase(t, pixel ? 92 : electro ? 55 : 68, electro ? 240 : 160, 0.021);
    return 0.67 * tone(p) * Math.exp(-t * (electro ? 15 : 21))
      + 0.12 * hiss(t) * Math.exp(-t * 200);
  });
  const snare = sample(ctx, 0.2, t => {
    const p = phase(t, electro ? 230 : 184, 130, 0.013);
    // Electronic snare has three closely spaced bursts of noise.
    const burst = electro ? t - Math.min(2, Math.floor(t / 0.012)) * 0.012 : t;
    return 0.32 * tone(p) * Math.exp(-t * 36) + 0.78 * hiss(t) * Math.exp(-burst * 30);
  });
  const hat = sample(ctx, 0.115, t => {
    const metal = electro ? 0.08 * Math.sin(TAU * 5320 * t) + 0.06 * Math.sin(TAU * 3870 * t) : 0;
    return ((pixel ? 0.50 : 0.34) * hiss(t, true) + metal) * Math.exp(-t * (pixel ? 82 : 56));
  });
  const tom = sample(ctx, 0.28, t => {
    const p = phase(t, pixel ? 272 : electro ? 145 : 123, electro ? 280 : 98, 0.04);
    return (0.48 * tone(p) + 0.1 * Math.sin(1.57 * p)) * Math.exp(-t * 19);
  });
  return [kick, snare, hat, tom];
}

export class DrumAudio {
  oninterrupt = null;
  #ctx;
  #master;
  #limiter;
  #volume = 1;
  #voices = new Set();
  #kits;
  #clicks;

  get now() {
    return this.#ctx?.currentTime ?? 0;
  }

  // Called directly from a user gesture, including after returning to the tab.
  async unlock() {
    if (!this.#ctx || this.#ctx.state === 'closed') {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw new Error('浏览器不支持 Web Audio');
      const ctx = new Audio({ latencyHint: 'interactive' });
      this.#ctx = ctx;
      this.#kits = null;
      this.#master = ctx.createGain();
      this.#master.gain.value = this.#volume;
      this.#master.connect(ctx.destination);
      // Soft-limit simultaneous hits without adding compressor look-ahead delay.
      this.#limiter = ctx.createWaveShaper();
      this.#limiter.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh(i / 1024 - 1));
      this.#limiter.connect(this.#master);
      ctx.onstatechange = () => {
        if (ctx.state === 'interrupted' || ctx.state === 'suspended') {
          this.stop();
          this.oninterrupt?.();
        }
      };
    }
    const ctx = this.#ctx;
    if (ctx.state !== 'running') await ctx.resume();
    if (ctx.state !== 'running') throw new Error('请轻触屏幕以启用音频');
    if (!this.#kits) {
      this.#clicks = [870, 1320].map(hz =>
        sample(ctx, 0.056, t => 0.4 * Math.sin(TAU * hz * t) * Math.exp(-t * 94)));
      this.#kits = { studio: drums(ctx, 'studio'), electro: drums(ctx, 'electro'), pixel: drums(ctx, 'pixel') };
    }
  }

  setVolume(fraction) {
    this.#volume = clamp(fraction);
    this.#master?.gain.setTargetAtTime(this.#volume, this.now, 0.004);
  }

  play(kit, lane, when = this.now, gain = 1, strong = true) {
    this.#playBuffer(this.#kits?.[kit]?.[lane], when, clamp(gain) * (strong ? 1 : 0.55));
  }

  click(when = this.now, accent = false, gain = 1) {
    this.#playBuffer(this.#clicks?.[accent ? 1 : 0], when, clamp(gain));
  }

  #playBuffer(buffer, when, gain) {
    if (!buffer || !gain || !Number.isFinite(when) || this.#ctx.state !== 'running') return;
    const source = this.#ctx.createBufferSource();
    const level = this.#ctx.createGain();
    source.buffer = buffer;
    level.gain.value = gain;
    source.connect(level);
    level.connect(this.#limiter);
    this.#voices.add(source);
    source.onended = () => {
      source.disconnect();
      level.disconnect();
      source.onended = null;
      this.#voices.delete(source);
    };
    source.start(Math.max(0, when));
  }

  stop() {
    for (const source of this.#voices) {
      source.stop();
      source.onended();
    }
  }
}
