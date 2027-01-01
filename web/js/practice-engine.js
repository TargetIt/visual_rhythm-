// All times are seconds relative to the first downbeat of a single pass.
// In 6/8 the tempo counts dotted quarters. Signed lengths always count sixteenths.
const METERS = new Map([['2/4', 2], ['4/4', 4], ['3/4', 3], ['6/8', 2]]);
const PERFECT = 0.05;
const WINDOW = 0.12;
const EPS = 1e-9;
const byTime = (a, b) => a.time - b.time || a.hand - b.hand;

// Keep frame rendering and scoring compatible with older mobile WebViews.
export function lastMatching(items, predicate) {
  for (let i = items.length - 1; i >= 0; i--) {
    if (predicate(items[i])) return items[i];
  }
}

export function makeScore(bars, bpm) {
  if (!Array.isArray(bars) || !bars.length || !Number.isFinite(bpm) || bpm <= 0) {
    throw new RangeError('Expected bars and a positive tempo');
  }
  const pulse = 60 / bpm;
  const beats = [], events = [];
  const measures = bars.map(({ meter, lines, strokes }, bar) => {
    const count = METERS.get(meter);
    if (!count || !Array.isArray(lines) || lines.length < 1 || lines.length > 2) {
      throw new RangeError('Expected a supported meter and one or two hands');
    }
    const units = meter === '6/8' ? 6 : 4;
    // Work from integral pulse offsets instead of accumulating rounded durations.
    const start = beats.length;
    for (let beat = 0; beat < count; beat++) {
      beats.push({ time: (start + beat) * pulse, duration: pulse, bar, beat, accent: beat === 0 });
    }
    lines.forEach((line, hand) => {
      if (!Array.isArray(line)) throw new TypeError('Expected a line of signed lengths');
      if (strokes && (strokes.length !== line.length || lines.length !== 1)) {
        throw new RangeError('Expected one stroke cue per notation symbol');
      }
      let offset = 0;
      line.forEach((value, index) => {
        if (!Number.isInteger(value) || !value) throw new RangeError('Invalid note or rest length');
        const event = {
          time: (start + offset / units) * pulse,
          duration: Math.abs(value) / units * pulse,
          bar, hand, index, value, rest: value < 0,
        };
        if (strokes) {
          const stroke = strokes[index];
          if (event.rest ? stroke !== '空' : !['重','轻','闷'].includes(stroke)) {
            throw new RangeError('Stroke cue does not match the note or rest');
          }
          event.stroke = stroke;
        }
        events.push(event);
        offset += Math.abs(value);
      });
      if (offset !== count * units) throw new RangeError(`Bar ${bar + 1} does not fill ${meter}`);
    });
    return { time: start * pulse, duration: count * pulse, meter, index: bar };
  });
  events.sort(byTime);
  return { duration: beats.length * pulse, bars: measures, beats, events, notes: events.filter(e => !e.rest) };
}

// Clock starts at the first downbeat. The caller stops recording at the end
// of the session; count keeps end-of-session taps attached to the final pass.
export function passIndex(score, time, hand = 0, count = Infinity) {
  const first = score.events.find(e => e.hand === hand);
  const startsOnBeat = first?.time === 0 && !first.rest;
  if (time < 0) return startsOnBeat && time >= -WINDOW - EPS ? 0 : -1;
  const pass = Math.floor((time + EPS) / score.duration);
  if (pass >= count - 1) return count - 1;
  const lead = (pass + 1) * score.duration - time;
  if (!startsOnBeat || lead > WINDOW + EPS) return pass;
  const last = lastMatching(score.events, e => e.hand === hand);
  // A tap exactly halfway between adjacent onsets belongs to the earlier one.
  const advance = last.rest ? lead <= last.duration / 3 + EPS : lead < last.duration / 2 - EPS;
  return advance ? pass + 1 : pass;
}

// Match each hand independently, preserving order. A greedy nearest-note match
// can steal the next sixteenth from a later tap. First maximize the number of
// hits, then minimize total absolute timing error. Equal scores keep earlier hits.
function better(a, b) {
  return a.hits > b.hits || (a.hits === b.hits && a.error < b.error - EPS);
}

function match(notes, taps) {
  const empty = { hits: 0, error: 0 };
  let prev = Array(taps.length + 1).fill(empty);
  for (const note of notes) {
    const row = [empty];
    for (let i = 0; i < taps.length; i++) {
      let best = better(row[i], prev[i + 1]) ? row[i] : prev[i + 1];
      const tap = taps[i];
      const distance = Math.abs(tap.time - note.time);
      // A rest is silent. Allow anticipation only near its end, and only
      // for the immediately following onset (even for rapid subdivisions).
      const rest = tap.event?.rest && tap.event;
      const allowed = !rest || (Math.abs(note.time - rest.time - rest.duration) <= EPS
        && distance <= rest.duration / 3 + EPS);
      if (allowed && distance <= WINDOW + EPS) {
        const path = { note, tap, prev: prev[i], hits: prev[i].hits + 1, error: prev[i].error + distance };
        if (better(path, best)) best = path;
      }
      row.push(best);
    }
    prev = row;
  }
  const matched = new Map();
  for (let path = prev[taps.length]; path.hits; path = path.prev) {
    matched.set(path.note, path.tap);
    path.tap.used = true;
  }
  return matched;
}

function locate(score, { time, hand = 0 }) {
  if (!Number.isFinite(time) || (hand !== 0 && hand !== 1)) throw new RangeError('Invalid tap');
  const bar = lastMatching(score.bars, b => b.time <= time + EPS)?.index ?? 0;
  const event = lastMatching(score.events, e =>
    e.hand === hand && e.bar === bar && e.time <= Math.max(0, time) + EPS);
  return { time, hand, bar, event };
}

export function evaluate(score, taps) {
  const recorded = taps.map(tap => locate(score, tap)).sort(byTime);
  const results = [];
  for (const hand of [0, 1]) {
    const notes = score.notes.filter(note => note.hand === hand);
    const matched = match(notes, recorded.filter(tap => tap.hand === hand));
    for (const note of notes) {
      const { time, bar, index } = note;
      const tap = matched.get(note);
      const delta = tap ? tap.time - time : null;
      let kind = 'miss';
      if (tap) kind = Math.abs(delta) <= PERFECT + EPS ? 'perfect' : delta < 0 ? 'early' : 'late';
      results.push({ kind, time, bar, hand, index, delta });
    }
  }
  for (const { time, hand, bar, event, used } of recorded) {
    if (!used) results.push({
      kind: 'extra', time, bar, hand, index: event?.index ?? -1, rest: event?.rest ?? false, delta: null,
    });
  }
  results.sort(byTime);
  return summarize(results);
}

// Reading and falling lanes use different matching rules but identical weights.
export function summarize(results) {
  const counts = { perfect: 0, early: 0, late: 0, miss: 0, extra: 0 };
  for (const { kind } of results) counts[kind]++;
  // Extras count in the denominator. An entirely silent pass is correct when
  // the player stays silent. Never round a non-perfect performance up to 100.
  const points = counts.perfect + (counts.early + counts.late) / 2;
  const accuracy = points === results.length ? 100 : Math.min(99, Math.round(100 * points / results.length));
  return { accuracy, ...counts, results };
}
