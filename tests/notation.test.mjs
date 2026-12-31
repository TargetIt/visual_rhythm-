import assert from 'node:assert/strict'
import test from 'node:test'
import { lessons } from '../web/js/lessons.js'
import { makeScore } from '../web/js/practice-engine.js'
import { notation } from '../web/js/notation.js'

test('every measure draws one independent highlight per event with a stable hand and index', () => {
  let bars=0
  for (const l of lessons) {
    for (const x of l.exercises) {
      const score=makeScore(x.bars, x.bpm || l.bpm)
      for (const bar of score.bars) {
        const html=notation(score,bar.index)
        const markers=[...html.matchAll(/data-note="(\d+-\d+)"/g)].map(m=>m[1])
        const events=score.events.filter(e=>e.bar===bar.index)
        assert.deepEqual(markers.sort(),events.map(e=>e.hand+'-'+e.index).sort())
        assert.equal(html.match(/data-beat=/g).length,score.beats.filter(e=>e.bar===bar.index).length)
        assert.doesNotMatch(html,/NaN|undefined|Infinity/)
        bars++
      }
    }
  }
  assert.equal(bars,457)
})

test('compound pulse divisions, sustained notes, rests and independent reading cues', () => {
  const score=makeScore([{meter:'6/8',lines:[[2,2,2,-6]]},{meter:'3/4',lines:[[8,4]]}],60)
  assert.equal(notation(score,0).match(/data-sub=/g).length,6)
  assert.match(notation(score,0),/>Shh</)
  assert.match(notation(score,1),/class="hold"/)
  const plain=notation(score,0,{color:false,words:false})
  assert.doesNotMatch(plain,/<text|cell eighth|cell silent/)
  assert.match(plain,/data-note="0-3"/)
})
