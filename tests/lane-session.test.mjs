import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lessons} from '../web/js/lessons.js'
import {makeScore} from '../web/js/practice-engine.js'
import {LaneSession} from '../web/js/lane-session.js'

const config={click:50,guide:70,offset:0}
const score=makeScore([{meter:'2/4',lines:[[4,4]]}],120)
const audio={now:0,click(){},guide(){},stop(){}}

test('recording every intended lane scores four perfect rounds at slow and fast tempos',()=>{
  for (const lesson of lessons) for (const exercise of lesson.exercises) {
    for (const speed of [40,180]) for (const lanes of [0,1,2,3,4]) {
      const s=new LaneSession(makeScore(exercise.bars,speed),config,-1,lanes)
      for (const note of s.plan.notes) {
        s.judge.advance(note.time)
        assert.equal(s.press(note.time,note.lane).kind,'perfect')
      }
      const rounds=s.review()
      assert.deepEqual(rounds.map(r=>r.accuracy),[100,100,100,100])
      assert.equal(s.judge.best,s.plan.notes.length)
      assert.ok(rounds.every(r=>r.perfect===s.score.notes.length))
    }
  }
})

test('wrong keys cannot satisfy a target and replay records the actual press',()=>{
  const s=new LaneSession(score,config,-1,4)
  assert.equal(s.press(-.4,0),null)
  const first=s.plan.notes[0],wrong=(first.lane+1)%4
  assert.equal(s.press(.02,wrong).expectedLane,first.lane)
  assert.equal(s.press(.43,s.plan.notes[1].lane).kind,'early')
  const [round]=s.review()
  assert.equal(round.accuracy,17)
  assert.equal(round.extra,1)
  assert.equal(round.miss,1)
  assert.equal(round.early,1)
  assert.deepEqual(s.taps[0].map(t=>t.lane),[wrong,s.plan.notes[1].lane])
})

test('restarting a pass clears its erroneous taps and keeps earlier hits and streaks',()=>{
  const s=new LaneSession(score,config,-1,0)
  for (const n of s.plan.notes.slice(0,2)) s.press(n.time,n.lane)
  s.press(1,3)
  s.arm(audio,1).cancel()
  assert.equal(s.judge.combo,2)
  assert.equal(s.taps[0].length,2)
  assert.equal(s.taps[1].length,0)
  assert.equal(s.press(.6,1),null)
  for (const n of s.plan.notes.slice(2)) s.press(n.time,n.lane)
  assert.equal(s.judge.best,8)
  assert.ok(s.review().every(r=>r.accuracy===100))
})

test('preview has time to fall before the first attack and no score, a silent bar needs no taps',()=>{
  const demo=new LaneSession(score,config,-1,4,true)
  const playback=demo.arm(audio)
  assert.ok(playback.clock()<=-1)
  playback.cancel()
  assert.equal(demo.press(0,1),null)
  assert.deepEqual(demo.review(),[])
  const rest=new LaneSession(makeScore([{meter:'4/4',lines:[[-16]]}],100),config,-1,0)
  assert.ok(rest.review().every(r=>r.accuracy===100))
})
