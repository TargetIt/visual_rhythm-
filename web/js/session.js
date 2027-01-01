import { evaluate, lastMatching, passIndex } from './practice-engine.js'
import { syllable } from './notation.js'

export const modes = {
  progressive: ['示范', '跟练', '独练', '检验'],
  guided: ['跟练', '跟练', '跟练', '跟练'],
  solo: ['独练', '独练', '独练', '检验'],
  preview: ['试听']
}

export function exerciseScore(score, hand) {
  if (hand < 0) return score
  const selected = e => e.hand === hand
  return {...score, events:score.events.filter(selected), notes:score.notes.filter(selected)}
}

// A pass is the common unit for playback, scoring, review and restarting after interruption.
export class Session {
  constructor(score, options, mode, hand=-1) {
    this.score = score
    this.played = exerciseScore(score, hand)
    this.options = options
    this.phases = modes[mode]
    this.hand = hand
    this.first = 0
    this.taps = this.phases.map(()=>[])
    this.duration = score.duration * this.phases.length
    this.countIn = mode === 'preview' ? 0 : score.bars[0].duration
    this.preview = mode === 'preview'
  }

  position(time) {
    const {score, phases} = this
    const pass = Math.max(this.first, Math.min(Math.floor((time+1e-9)/score.duration), phases.length-1))
    const elapsed = time - pass*score.duration
    const pos = Math.max(0, Math.min(elapsed+1e-9, score.duration-.00001))
    const beat = lastMatching(score.beats,b=>b.time <= pos)
    const event = e => e.bar === beat.bar && e.time <= pos && e.time + e.duration > pos
    const pulse = score.beats[0].duration
    const remaining = Math.min(Math.round(this.countIn/pulse),Math.max(0,Math.ceil((-elapsed-1e-9)/pulse)))
    return { pass, phase:phases[pass], remaining, bar:beat.bar, beat:beat.beat,
      active: remaining ? [] : this.played.events.filter(event) }
  }

  record(time, hand) {
    if (time>=this.duration || this.preview || (this.hand>=0 && this.hand!==hand)) return false
    const pass = passIndex(this.played,time,hand,this.phases.length)
    if (pass < this.first || pass < 0 || this.phases[pass]==='示范') return false
    this.taps[pass].push({time:time-pass*this.score.duration,hand})
    return true
  }

  review() {
    return this.phases.flatMap((phase,i)=>phase==='示范' || this.preview ? [] :
      [{phase, pass:i, ...evaluate(this.played,this.taps[i])}])
  }

  // Queue sound on the audio clock. No sound is triggered by drawing a frame.
  arm(audio, first=0) {
    this.first = first
    for (let i=first;i<this.phases.length;i++) this.taps[i] = []
    const {score,options,phases} = this
    const offset = options.offset / 1000
    const start = first*score.duration
    const origin = audio.now + .08 + Math.max(0,-offset) + this.countIn - start
    const queue = []
    const add = (t,play) => queue.push({at:origin+t,play})
    if (this.countIn && !this.preview && options.click) {
      for (const beat of score.beats.filter(b=>b.bar===0)) {
        add(start-this.countIn+beat.time, t=>audio.click(t,beat.accent,options.click/100))
      }
    }
    for (let i=first;i<phases.length;i++) {
      const phase = phases[i]
      const base = i*score.duration
      if (options.click && (phase!=='检验' || options.finalClick)) {
        for (const beat of score.beats) add(base+beat.time,t=>audio.click(t,beat.accent,options.click/100))
      }
      if (phase==='独练' || phase==='检验') continue
      const level = phase==='跟练' ? .58 : 1
      for (const e of this.played.notes) {
        const voice = options.voice && e.hand===(this.hand < 0 ? 0 : this.hand)
        add(base+e.time,t=>{
          if (options.guide) audio.guide(t,e.duration,e.hand,level*options.guide/100,e.stroke)
          if (voice) audio.speak(t,syllable(e,score),e.duration,level*options.voice/100)
        })
      }
    }
    queue.sort((a,b)=>a.at-b.at)
    let cursor = 0
    const schedule = ()=>{
      const now = audio.now
      while (cursor < queue.length && queue[cursor].at <= now+.20) {
        const e = queue[cursor++]
        if (e.at > now-.04) e.play(e.at)
      }
    }
    schedule()
    const timer = setInterval(schedule,32)
    return {
      clock:()=>audio.now-origin-offset,
      cancel:()=>{clearInterval(timer);audio.stop()}
    }
  }
}
