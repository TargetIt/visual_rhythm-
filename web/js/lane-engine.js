// Times are seconds on the same audio clock as Session, from the first downbeat.
const PERFECT = .05;
const WINDOW = .12;
const EPS = 1e-9;

// Auto always keeps the targets in place. Expand from the inner pair, then
// bring in the left and right outer keys. Two voices never share a key.
function paths(width, count, duet, hand) {
  const left = width === 4 ? 1 : 0;
  const right = width === 4 ? 2 : width - 1;
  if (duet) {
    if (count === 2) return [[left], [right]];
    if (count === 3) return [[left, width === 4 ? 0 : 1], [right]];
    return [[1, 0], [2, 3]];
  }

  // Keep fast runs alternating between thumbs. On a three-key surface either
  // thumb can cover the centre. Fixed layouts repeat the same fingering.
  let pattern;
  if (count === 1) pattern = [hand === 1 ? right : left];
  else if (count === 2) pattern = [left, right];
  else if (count === 3) pattern = width === 4 ? [1, 2, 0, 2] : [0, 2, 1, 2, 0, 1];
  else pattern = [1, 2, 0, 3, 1, 3, 0, 2];
  return [pattern, pattern];
}

export function lanePlan(score, hand = -1, lanes = 0, passes = 4) {
  if (![-1, 0, 1].includes(hand) || ![0, 1, 2, 3, 4].includes(lanes)
    || !Number.isInteger(passes) || passes < 1) throw new RangeError('Invalid lane plan');
  const duet = hand < 0 && score.events.some(e => e.hand === 1);
  const minimum = duet ? 2 : 1;
  const width = Math.max(minimum, lanes || 4);
  const counts = Array.from({ length: passes }, (_, pass) =>
    lanes ? width : Math.max(minimum, Math.min(pass + 1, 4)));
  const attacks = score.notes.filter(e => hand < 0 || hand === e.hand).length;
  const notes = [];
  const previous = [], lastNote = [];
  counts.forEach((count, pass) => {
    const routes = paths(width, count, duet, hand);
    // A phrase of only two attacks would otherwise never reach an outside
    // key. Let the final auto pass introduce both without adding a beat.
    if (!lanes && !duet && count === 4 && attacks < 4) {
      routes[0] = routes[1] = [0, 3, 1, 2];
    }
    const step = [0, 0];
    for (const event of score.events) {
      const h = event.hand;
      if (hand >= 0 && hand !== h) continue;
      const before = previous[h];
      previous[h] = event;
      if (event.rest) continue;

      const time = pass * score.duration + event.time;
      const route = routes[h], last = lastNote[h];
      // Avoid repeating a thumb across a rapid loop boundary when possible.
      if (!step[h] && last && route.length > 1 && time - last.time < .25
        && (route[0] === last.lane || (!duet && width === 4 && (route[0] < 2) === (last.lane < 2)))) {
        step[h]++;
      }
      const lane = route[step[h]++ % route.length];
      const note = { ...event, time, pass, lane };
      // Match the reading exercise's rule for anticipating a note after a rest.
      if (before?.rest) note.earlyWindow = Math.min(WINDOW, before.duration / 3);
      notes.push(note);
      lastNote[h] = note;
    }
  });
  return { width, counts, notes, passDuration: score.duration };
}

export class LaneJudge {
  results = new Map();
  combo = 0;
  best = 0;
  #plan;
  #cursor = 0;
  #first = 0;
  #history = [];

  constructor(plan) {
    this.#plan = plan;
  }

  // Keep faults in action order too. Extras break a streak even though they
  // have no note in the results map. A reset replays only completed passes.
  #streak(pass, hit) {
    this.#history.push({ pass, hit });
    this.combo = hit ? this.combo + 1 : 0;
    this.best = Math.max(this.best, this.combo);
  }

  reset(firstPass = 0) {
    this.#first = firstPass;
    const { notes } = this.#plan;
    this.#cursor = 0;
    for (const note of this.results.keys()) if (note.pass >= firstPass) this.results.delete(note);
    const history = this.#history;
    this.#history = [];
    this.combo = this.best = 0;
    for (const action of history) if (action.pass < firstPass) this.#streak(action.pass, action.hit);
    // A pause on the first frame of a pass can leave the preceding short
    // note's late window open. Once rewound, that note is no longer playable.
    while (this.#cursor < notes.length && notes[this.#cursor].pass < firstPass) {
      const note = notes[this.#cursor++];
      if (!this.results.has(note)) this.#miss(note);
    }
  }

  #miss(note) {
    this.results.set(note, { kind: 'miss', delta: null });
    this.#streak(note.pass, false);
  }

  advance(time) {
    const { notes } = this.#plan;
    const missed = [];
    while (this.#cursor < notes.length && notes[this.#cursor].time < time - WINDOW - EPS) {
      const note = notes[this.#cursor++];
      if (this.results.has(note)) continue;
      this.#miss(note);
      missed.push(note);
    }
    return missed;
  }

  // Call advance(time) before hit so the caller can show newly missed keys.
  // Among open notes on the struck lane, prefer the closest, ties to earlier.
  hit(time, lane) {
    const { width, notes, counts, passDuration } = this.#plan;
    if (!Number.isFinite(time) || !Number.isInteger(lane) || lane < 0 || lane >= width) {
      throw new RangeError('Invalid lane hit');
    }
    let note = null, nearby = null;
    for (let i = this.#cursor; i < notes.length; i++) {
      const candidate = notes[i];
      if (candidate.time > time + WINDOW + EPS) break;
      if (this.results.has(candidate)) continue;
      const delta = time - candidate.time;
      if (delta > WINDOW + EPS || delta < -(candidate.earlyWindow ?? WINDOW) - EPS) continue;
      if (candidate.lane === lane) {
        if (!note || Math.abs(delta) < Math.abs(time - note.time) - EPS) note = candidate;
      } else if (!nearby || Math.abs(delta) < Math.abs(time - nearby.time) - EPS) {
        nearby = candidate;
      }
    }
    if (!note) {
      const pass = nearby?.pass ?? Math.max(this.#first, Math.min(counts.length - 1, Math.floor((time + EPS) / passDuration)));
      this.#streak(pass, false);
      const result = { kind: 'extra', note: null, delta: null, pass };
      if (nearby) result.expectedLane = nearby.lane;
      return result;
    }
    const delta = time - note.time;
    const kind = Math.abs(delta) <= PERFECT + EPS ? 'perfect' : delta < 0 ? 'early' : 'late';
    this.results.set(note, { kind, delta });
    this.#streak(note.pass, true);
    return { kind, note, delta, pass: note.pass };
  }
}
