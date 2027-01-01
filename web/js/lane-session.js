import { Session } from './session.js'
import { lastMatching, summarize } from './practice-engine.js'
import { lanePlan, LaneJudge } from './lane-engine.js'

export const laneKeys = [[], ['Space'], ['F','J'], ['D','F','J'], ['D','F','J','K']]

// Keep the score and hands intact for cue playback. Lanes only change the
// physical input targets, so finger taps and chords share the audio clock.
export class LaneSession extends Session {
  constructor(score,options,hand,lanes,preview=false) {
    super(score,options,preview?'preview':'guided',hand)
    this.plan=lanePlan(score,hand,lanes,this.phases.length)
    this.lanes=lanes
    this.judge=new LaneJudge(this.plan)
    this.extra=this.phases.map(()=>[])
    this.finishAt=Math.max(this.duration,(this.plan.notes[this.plan.notes.length-1]?.time || 0)+.121)
    // The preview also needs a runway for the very first note.
    if (preview) this.countIn=Math.min(1.4,score.bars[0].duration)
  }

  arm(audio,first=0) {
    this.judge.reset(first)
    for (let i=first;i<this.phases.length;i++) this.extra[i]=[]
    return super.arm(audio,first)
  }

  press(time,lane) {
    const start=this.first*this.score.duration
    if (this.preview || time < start-.12 || time>=this.finishAt) return null
    const result=this.judge.hit(time,lane)
    const {note,pass}=result
    const at=time-pass*this.score.duration
    const hand=note?.hand ?? (this.hand>=0 ? this.hand : +(lane>=this.plan.width/2))
    this.taps[pass].push({time:at,hand,lane})
    if (!note) {
      const bar=lastMatching(this.score.bars,b=>b.time<=at)?.index ?? 0
      this.extra[pass].push({kind:'extra',time:at,bar,hand,lane,expectedLane:result.expectedLane,index:-1,delta:null})
    }
    return {...result,hand}
  }

  review() {
    if (this.preview) return []
    this.judge.advance(this.finishAt+.13)
    return this.phases.map((_,pass)=>{
      const results=this.plan.notes.filter(n=>n.pass===pass).map(note=>({
        ...note, time:note.time-pass*this.score.duration, ...this.judge.results.get(note)
      })).concat(this.extra[pass]).sort((a,b)=>a.time-b.time)
      return {pass,phase:this.plan.counts[pass]+' 轨',...summarize(results)}
    })
  }
}
