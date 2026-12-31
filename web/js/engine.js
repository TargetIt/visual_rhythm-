// A quarter note spans four grid cells. All public times are in seconds,
// measured relative to the first downbeat (the count-in has negative time).
const STEPS_PER_BEAT = 4;
const BEATS_PER_BAR = 4;
const EPSILON = 1e-9;
const PERFECT = 0.05 + EPSILON;
const GOOD = 0.1 + EPSILON;

export function createChart(pattern, bpm, bars = 8) {
  if (!Number.isFinite(bpm) || bpm <= 0 || !Number.isInteger(bars) || bars < 1) {
    throw new RangeError('Expected a positive tempo and a whole number of bars');
  }
  const tracks = Array.from({ length: 4 }, (_, lane) => pattern.tracks[lane] ?? '-');
  if (tracks.some(track => typeof track !== 'string' || !/^[Xx-]+$/.test(track))) {
    throw new TypeError('Tracks must contain only X, x or -');
  }

  const beat = 60 / bpm;
  const beats = bars * BEATS_PER_BAR;
  const notes = [];
  for (let step = 0; step < beats * STEPS_PER_BEAT; step++) {
    const time = step * beat / STEPS_PER_BEAT;
    for (const [lane, track] of tracks.entries()) {
      const symbol = track[step % track.length];
      if (symbol !== '-') notes.push({ time, lane, strong: symbol === 'X' });
    }
  }
  return { notes, duration: beats * beat, beat, bars };
}

export class Round {
  #head = 0;

  constructor(chart) {
    this.notes = chart.notes.map(note => ({ ...note, state: 'pending' }));
    this.stats = {
      score: 0, combo: 0, maxCombo: 0,
      perfect: 0, good: 0, miss: 0,
      accuracy: 100, total: this.notes.length,
    };
  }

  // Call before processing input as well as on each frame. Expiry is
  // independent of screen position, frame rate and render interruption.
  advance(time) {
    const missed = [];
    while (this.#head < this.notes.length) {
      const note = this.notes[this.#head];
      if (note.state === 'pending') {
        if (time - note.time <= GOOD) break;
        this.#judge(note, 'miss');
        missed.push(note);
      }
      this.#head++;
    }
    return missed;
  }

  hit(lane, time) {
    let nearest = null;
    let distance = Infinity;
    for (let i = this.#head; i < this.notes.length; i++) {
      const note = this.notes[i];
      if (note.time - time > GOOD) break;
      if (note.state !== 'pending' || note.lane !== lane) continue;
      const delta = Math.abs(time - note.time);
      // If two windows overlap exactly, the earlier note wins.
      if (delta <= GOOD && delta < distance - EPSILON) {
        nearest = note;
        distance = delta;
      }
    }
    if (nearest) this.#judge(nearest, distance <= PERFECT ? 'perfect' : 'good');
    return nearest;
  }

  #judge(note, state) {
    note.state = state;
    const stats = this.stats;
    stats[state]++;
    if (state === 'miss') {
      stats.combo = 0;
    } else {
      stats.combo++;
      stats.maxCombo = Math.max(stats.maxCombo, stats.combo);
      // Original combo rules: +10% for each successive hit, capped at 3x.
      const base = state === 'perfect' ? 300 : 200;
      stats.score += base * Math.min(10 + stats.combo, 30) / 10;
    }
    const hits = stats.perfect + stats.good;
    stats.accuracy = 100 * hits / (hits + stats.miss);
  }
}
