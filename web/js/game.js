import { Round, createChart } from './engine.js'
import { audio, schedule, stop, unlock } from './transport.js'
import { Stage, keys } from './stage.js'

const $ = id => document.getElementById(id)
let session, stage, raf, savedScroll
const time = () => audio.now - session.origin - session.offset

// Count in, then schedule a light guide track under the player's live hits.
function run(from, first) {
  const s = session
  const { chart, options } = s
  const lead = first ? 4 : 2
  const startingAt = audio.now + .08
  s.origin = startingAt + lead * chart.beat - from
  s.resumeAt = first ? null : from
  s.paused = false
  const events = []
  for (let n=lead; n>0; n--) events.push({time:from - chart.beat*n, accent:n===lead, gain:.85})
  if (options.metronome) {
    for (let i = 0; i < chart.bars*4; i++) {
      const t = i*chart.beat
      if (t >= from) events.push({time:t, accent:i%4===0, gain:.63})
    }
  }
  if (options.guide) {
    for (const n of chart.notes) if (n.time >= from) events.push({...n, gain:.48})
  }
  schedule(events.sort((a,b)=>a.time-b.time), s.origin, options.kit)
  frame()
}

function expire(t) {
  for (const note of session.round.advance(t)) stage.flash(note.lane, 'miss', t)
}

function frame() {
  const s = session
  if (!s || s.paused) return
  const t = time()
  const hold = s.resumeAt === null ? 0 : Math.max(0,s.resumeAt-t)
  const now = t + hold
  if (!hold) expire(now)
  const stats = s.round.stats
  $('score').value = String(stats.score).padStart(6,'0')
  $('elapsed').style.transform = 'scaleX('+Math.min(1,Math.max(0,now/s.chart.duration))+')'
  stage.draw(s.round, s.chart, now, hold)
  if (now >= s.chart.duration + .4) {
    s.finished = true
    stop()
    s.onFinish({...stats})
    return
  }
  raf = requestAnimationFrame(frame)
}

function strike(lane) {
  const s = session
  if (!s || s.paused || s.finished) return
  const t = time()
  if (s.resumeAt !== null && t < s.resumeAt) return
  expire(t)
  const hit = s.round.hit(lane, t)
  stage.flash(lane,hit?.state,t)
  audio.play(s.options.kit,lane,audio.now,hit ? .95 : .5,hit?.strong ?? true)
}

export async function play(pattern, bpm, options, onPause, onFinish) {
  if (!await unlock()) return false
  if (!session) savedScroll = scrollY
  cancelAnimationFrame(raf)
  const chart = createChart(pattern,bpm)
  session = {chart, round:new Round(chart), options:{...options}, offset:options.offset/1000, onPause, onFinish}
  $('lobby').hidden = true
  $('game').hidden = false
  $('game-title').textContent = pattern.name
  $('game-bpm').textContent = bpm+' BPM  ·  '+chart.bars+' 小节'
  if (!stage) stage = new Stage()
  stage.resize()
  stage.effects = []
  run(0,true)
  return true
}

export function pause() {
  const s = session
  if (!s || s.paused || s.finished) return
  s.position = Math.max(0, time(), s.resumeAt ?? 0)
  s.paused = true
  cancelAnimationFrame(raf)
  stop()
  s.onPause()
}

export async function resume() {
  if (!session?.paused || !await unlock()) return false
  const from = session.position
  run(from, from === 0)
  return true
}

export function leave() {
  cancelAnimationFrame(raf)
  stop()
  session = null
  $('lobby').hidden = false
  $('game').hidden = true
  scrollTo(0,savedScroll)
}

$('pause').onclick = pause
function pointer(e) {
  if (e.button !== 0) return
  e.preventDefault()
  const rect = e.currentTarget.getBoundingClientRect()
  strike(Math.min(3, Math.max(0, Math.floor(4*(e.clientX-rect.left)/rect.width))))
}
for (const id of ['pads','lanes']) {
  const el = $(id)
  el.addEventListener('pointerdown',pointer)
  el.oncontextmenu = e=>e.preventDefault()
}
$('pads').onclick = e => {
  const pad = e.target.closest('button')
  if (e.detail === 0 && pad) strike(Number(pad.dataset.lane))
}
window.addEventListener('keydown',e => {
  if (!session || e.repeat || session.paused || session.finished || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'Escape' || e.code === 'Space') {
    e.preventDefault()
    pause()
    return
  }
  const lane = keys.indexOf(e.key.toUpperCase())
  if (lane >= 0) {
    e.preventDefault()
    strike(lane)
  }
})
window.addEventListener('resize',()=>{ if (session) stage.resize() })
