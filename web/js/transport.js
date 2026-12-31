import { DrumAudio } from './audio.js'
import { createChart } from './engine.js'

export const audio = new DrumAudio()
let timer, frame, end, sequence = 0

// Keep a small look-ahead queue on the audio timeline. Rendering never starts a beat.
export function schedule(events, origin, kit) {
  let i = 0
  function queue() {
    const now = audio.now
    while (i < events.length && origin + events[i].time <= now + .2) {
      const e = events[i++]
      const at = origin + e.time
      if (at < now - .035) continue
      if (e.lane === undefined) audio.click(at, e.accent, e.gain)
      else audio.play(kit, e.lane, at, e.gain, e.strong)
    }
    if (i < events.length) timer = setTimeout(queue, 35)
  }
  queue()
}

export function stop() {
  sequence++
  clearTimeout(timer)
  cancelAnimationFrame(frame)
  audio.stop()
  const done = end
  end = null
  done?.()
}

export async function unlock() {
  stop()
  const id = sequence
  try {
    await audio.unlock()
    return id === sequence
  } catch (error) {
    if (id === sequence) stop()
    throw error
  }
}

export async function preview(pattern, kit, onStep, onEnd) {
  const ready = unlock()
  end = onEnd
  if (!await ready) return
  const chart = createChart(pattern, pattern.bpm, 2)
  const origin = audio.now + .07
  schedule(chart.notes, origin, kit)
  let previous = -1
  function update() {
    const t = audio.now - origin
    if (t >= chart.duration + .06) return stop()
    const step = Math.floor(t * 4 / chart.beat)
    if (step >= 0 && step < 32 && previous !== step) {
      onStep(step % 16, Math.floor(step / 16))
      previous = step
    }
    frame = requestAnimationFrame(update)
  }
  update()
}
