import { lessons } from './lessons.js'
import { icon, initIcons } from './icons.js'
import { makeScore } from './practice-engine.js'
import { notation, highlight } from './notation.js'
import { PracticeAudio } from './practice-audio.js'
import { Session, modes } from './session.js'
import { LaneSession, laneKeys } from './lane-session.js'
import { paintLandscape } from './landscape.js'
import { LaneStage } from './lane-stage.js'
import { review, settings, guide, history, modal, close, read, save, notify, $, setButton } from './practice-panels.js'

initIcons()
const paintSky=paintLandscape($('scenery'))
const progress=$('progress').firstElementChild
const audio = new PracticeAudio()
const volumes = {guide:75,click:56,voice:0,touch:82}
const config = {...volumes,offset:0,words:true,color:true,finalClick:false,...read('preferences',{})}
const previewMuted = ()=>!config.guide && !config.click && !config.voice
const saved = read('last',{})
const params=new URLSearchParams(location.search)
let falling=(params.get('play') || saved.play || 'fall')==='fall'
const initialLanes=params.has('lanes') ? Number(params.get('lanes')) : saved.lanes
let lanes=[0,1,2,3,4].includes(initialLanes) ? initialLanes : 4
let board
const best = read('best',{})
const modeNames = {progressive:'四遍渐进',guided:'连续跟练',solo:'自主练习'}
let mode = Object.prototype.hasOwnProperty.call(modeNames,saved.mode) ? saved.mode : 'progressive'
let lesson, exercise, index, bpm, score, barIndex, hand=-1, focus=-1
let run, playback, frame, lastPaint, starting=false, generation=0, resumePass=0
const dual = ()=>exercise.bars[0].lines.length === 2
const pad = n=>String(n).padStart(2,'0')
const key = (l=lesson,i=index)=>{
  const width=lanes===1 && l.exercises[i].bars[0].lines.length===2 ? 2 : lanes
  return (falling?'fall-'+width+'-':'')+l.id+'-'+i
}
const normal = ()=>exercise.bpm || lesson.bpm
const clampBpm = value=>Math.max(40,Math.min(180,Math.round(value)))
function remember() {
  const play=falling?'fall':'tap'
  save('last',{lesson:lesson.id,index,bpm,mode,play,lanes})
  if (location.protocol==='file:' || !location.search) return
  const url=new URL(location.href)
  for (const [name,value] of Object.entries({lesson:lesson.id,group:index+1,play,lanes})) {
    if (url.searchParams.has(name)) url.searchParams.set(name,value)
  }
  if (url.href!==location.href) {
    try { window.history.replaceState(null,'',url) }
    catch { /* Some browsers rate-limit rapid changes to the address bar. */ }
  }
}
const laneCount=()=>dual() && hand<0 && lanes===1 ? 2 : lanes
const toneKey = ()=>lesson.tone ? lesson.tone+'Tone' : 'tone'

function library() {
  const sections = {1:'基础节奏',7:'进阶节奏',11:'拍号与配合',15:'曲艺专项'}
  return lessons.map(l=>{
    const total=l.exercises.length
    const practiced=l.exercises.filter((_,i)=>key(l,i) in best).length
    return (sections[l.id]?`<h3>${sections[l.id]}</h3>`:'')+`
      <button class="lesson" data-course="${l.id}" aria-pressed="${l===lesson}">
        <span class="num">${pad(l.id)}</span>
        <span class="item-text">${l.title}<small>${practiced ? practiced+' / ' : ''}${total} 组</small></span>
        ${practiced===total?icon('check'):l===lesson?icon('wave'):icon('right')}
      </button>`
  }).join('')
}
function populate(node) {
  node.innerHTML=library()
  node.onclick=e=>{
    const item=e.target.closest('[data-course]')
    if (item) choose(+item.dataset.course,0)
  }
  node.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'center'})
}
function choose(number,i,speed) {
  close()
  stop()
  lesson=lessons[number-1] || lessons[0]
  document.body.classList.toggle('shanbei',lesson.tone==='sanxian')
  audio.tone=config[toneKey()] || lesson.tone
  index=lesson.exercises[i] ? i : 0
  exercise=lesson.exercises[index]
  hand=-1
  focus=-1
  bpm=Number.isFinite(speed) ? clampBpm(speed) : normal()
  $('course-id').textContent='第 '+pad(lesson.id)+' 课'
  $('course-title').textContent=lesson.title
  $('exercise-label').textContent=`第 ${index+1} / ${lesson.exercises.length} 组`
  $('purpose').textContent=exercise.title
  $('previous').disabled=index===0 && lesson.id===1
  $('next').disabled=index===lesson.exercises.length-1 && lesson.id===lessons.length
  refresh()
}
function step(direction) {
  const next=index+direction
  if (next<0) {
    const prev=lessons[lesson.id-2]
    if (prev) choose(prev.id,prev.exercises.length-1)
  } else if (next>=lesson.exercises.length) {
    if (lessons[lesson.id]) choose(lesson.id+1,0)
  } else {
    const sameSpeed=(lesson.exercises[next].bpm || lesson.bpm)===normal()
    choose(lesson.id,next,sameSpeed?bpm:undefined)
  }
}

function refresh() {
  score=makeScore(focus<0 ? exercise.bars : [exercise.bars[focus]],bpm)
  document.body.classList.toggle('falling',falling)
  for (const btn of document.querySelectorAll('[data-play]')) {
    btn.setAttribute('aria-pressed',btn.dataset.play===(falling?'fall':'tap'))
  }
  $('score').hidden=$('method').hidden=falling
  $('lane-choices').hidden=$('fall-board').hidden=!falling
  for (const btn of $('lane-choices').children) {
    btn.setAttribute('aria-pressed',+btn.dataset.lanes===laneCount())
    btn.disabled=dual() && hand<0 && btn.dataset.lanes==='1'
  }
  const play=falling ? (laneCount()?laneCount()+' 轨':'自动加轨') : '跟拍'
  const part=focus>=0 ? '第 '+(focus+1)+' 小节' : hand<0?'第 '+(index+1)+' 组':hand?'右手':'左手'
  $('summary').textContent=[part,bpm+' BPM',play].join('  ·  ')
  $('course').setAttribute('aria-label','切换课程，当前为'+lesson.title+'，'+$('summary').textContent)
  $('bpm').textContent=bpm
  $('slower').disabled=bpm<=40
  $('faster').disabled=bpm>=180
  $('method').querySelector('span').textContent=modeNames[mode]
  const controls=$('part-controls')
  controls.hidden=!dual() && focus<0
  controls.innerHTML=(dual()?['双手','左手','右手'].map((name,i)=>`
    <button data-hand="${i-1}" aria-pressed="${hand===i-1}">${name}</button>`).join(''):'')
    +(focus>=0?`<button id="unfocus">第 ${focus+1} 小节特练　${icon('x')}</button>`:'')
  controls.onclick=e=>{
    const button=e.target.closest('button')
    if (!button || run) return
    if (button.id==='unfocus') focus=-1
    else hand=+button.dataset.hand
    refresh()
  }
  resetScreen()
  remember()
}
function tempo(value) {
  bpm=clampBpm(value)
  refresh()
}
function beatLabel(i) {
  const m=score.bars[i].meter
  return m+' 拍'
}
function renderScore(bar,blind=false) {
  barIndex=bar
  $('meter').textContent=beatLabel(bar)
  const reading=lesson.id===4
  const cues={hand, words:config.words && !blind && !(reading && index>=5),
    color:config.color && !blind && !(reading && index>=3)}
  $('notation').innerHTML=notation(score,bar,cues)
  if (run && !blind) $('notation').querySelector('.sheet').insertAdjacentHTML('beforeend','<div class="progress-line"></div>')
  const ahead=$('ahead')
  ahead.hidden=score.bars.length<2
  if (!ahead.hidden) {
    const next=(bar+1)%score.bars.length
    ahead.innerHTML=`<span>${bar+1} / ${score.bars.length} 小节</span>
      <button id="lookahead" aria-label="查看下一小节" ${run?'disabled':''}>
      <span>下节 · ${score.bars[next].meter}</span>${notation(score,next,{...cues,words:false})}${run?'':icon('right')}</button>`
    $('lookahead').onclick=()=>renderScore(next)
  }
}

function stages(active=-1) {
  $('stages').innerHTML=(run?.phases || modes[mode]).map((stage,i)=>
    `<div class="${i===active?'current':i<active?'done':''}"><b>${i<active?'✓':i+1}</b>${stage}</div>`).join('')
}
function waves() {
  const heights=[5,12,20,11,32,50,17,26,40,61,35,19,9,23,29,12,7]
  return `<svg class="wave" aria-hidden="true" viewBox="0 0 118 64">${heights.map((h,i)=>
    `<path d="M${i*7+3} ${32-h/2}v${h}" />`).join('')}</svg>`
}
function pads() {
  if (falling) {
    if (!board) board=new LaneStage()
    board.set(new LaneSession(score,config,hand,laneCount()))
  } else $('pads').innerHTML=(dual()?[0,1]:[0]).map(h=>`
    <button class="tap" data-pad="${h}" ${hand>=0 && hand!==h?'disabled':''} aria-label="${dual()?(h?'右手':'左手'):''}打拍">
      ${waves()}<span class="touch-label">${icon('finger')}<strong></strong>
      <kbd>${dual()?(h?'J':'F'):'空格键'}</kbd></span>${waves()}
    </button>`).join('')
  for (const el of $('pads').children) {
    const trigger=()=>strike(+(el.dataset.pad ?? el.dataset.lane))
    const pending=new Set()
    el.onpointerdown=e=>{
      if (e.button!==0) return
      // A first touch only activates media on release. Once running, always
      // score the press itself so holding a finger never shifts the beat.
      if (!run && !audio.ready && e.pointerType!=='mouse') {
        pending.add(e.pointerId)
        return
      }
      e.preventDefault()
      trigger()
    }
    el.onpointerup=e=>{
      if (pending.delete(e.pointerId) && !run) trigger()
    }
    el.onpointercancel=e=>pending.delete(e.pointerId)
    el.oncontextmenu=e=>e.preventDefault()
    el.onclick=e=>{if (e.detail===0) trigger()}
  }
  padText()
}
function padText(label) {
  if (falling) return
  for (const el of $('pads').children) {
    const h=+el.dataset.pad
    el.querySelector('strong').textContent=label || (dual()?(h?'右手':'左手'):lesson.tone==='sanxian'?'跟弦打拍':'轻触打拍')
  }
}
function resetScreen() {
  document.body.classList.remove('busy','paused','listening')
  paintSky()
  renderScore(0)
  pads()
  stages()
  const tip=laneCount()?'音符到白线时，按下对应的键。':'自动逐遍加轨。音符到白线时按对应键。'
  signal(focus>=0 ? '只练当前小节，点设置中的 × 返回整组。' : falling?tip:exercise.tip)
  setButton('preview','headphones',previewMuted()?'开启声音':'试听')
  setButton('start','play',falling?'开始挑战':'开始练习')
}
function signal(text) {
  $('feedback').textContent=text
}
function stop() {
  generation++
  starting=false
  cancelAnimationFrame(frame)
  playback?.cancel()
  playback=run=null
  audio.stop()
  if (score) resetScreen()
}

function strike(h) {
  if (starting || (!falling && hand>=0 && h!==hand)) return
  const el=$('pads').children[h]
  if (!el) return
  if (falling && run) {
    if (!playback || run.preview) return
    const time=playback.clock()
    advanceLanes(time)
    const hit=run.press(time,h)
    if (hit) {
      board.feedback(hit,h,time)
      audio.tap(hit.hand,config.touch/100)
    } else board.flash(h)
    return
  }
  el.classList.add('struck')
  clearTimeout(el.release)
  el.release=setTimeout(()=>el.classList.remove('struck'),105)
  if (playback) {
    if (run.record(playback.clock(),h)) audio.tap(h,config.touch/100)
  } else if (!run) {
    if (!config.touch) {notify('敲击反馈已关闭，可在设置中调高音量。');return}
    const id=generation
    const side=falling ? +(h>=$('pads').children.length/2) : h
    audio.unlock().then(()=>{if (id===generation) audio.tap(side,config.touch/100)})
      .catch(error=>{if (id===generation) soundError(error)})
  }
}

const prompts={
  '示范':'听一遍，先不用敲。下一遍跟着练。',
  '试听':'听示范，观察音符和拍点。',
  '跟练':'跟着示范打拍，遇到休止保持安静。',
  '独练':'只看谱面，自己敲出节奏。',
  '检验':'默数节拍，独立完成这一遍。'
}
function soundError(error) {
  console.error(error)
  stop()
  notify('声音未启动，请再点一次试听，或用系统浏览器打开。')
}
async function launch(preview=false,first=0) {
  if (starting) return
  starting=true
  const token=++generation
  if (!run) run=falling ? new LaneSession(score,config,hand,laneCount(),preview)
    : new Session(score,config,preview?'preview':mode,hand)
  document.body.classList.add('busy')
  document.body.classList.remove('paused')
  document.body.classList.toggle('listening',preview)
  resumePass=first
  setButton('preview','stop',preview?'停止试听':'结束')
  if (!preview) setButton('start','pause','暂停')
  if (!audio.ready) {
    if (falling) board.banner('准备中','white')
    else padText('准备中')
  }
  try {
    await audio.unlock()
    if (token!==generation) return
    playback=run.arm(audio,first)
    if (falling) board.start(run)
    lastPaint=null
    draw()
  } catch(error) { if (token===generation) soundError(error) }
  finally { if (token===generation) starting=false }
}
function advanceLanes(time) {
  for (const note of run.judge.advance(time)) {
    board.feedback({kind:'miss'},note.lane,time)
  }
}
function drawLanes(time) {
  const {pass,remaining,bar}=run.position(time)
  if (!run.preview) advanceLanes(time)
  if (lastPaint?.pass!==pass || lastPaint.remaining!==remaining || lastPaint.bar!==bar) {
    $('meter').textContent=beatLabel(bar)
    const count=run.plan.counts[pass], next=run.plan.counts[pass+1]
    if (run.preview) signal('试听中，观察落点，先不用按。')
    else if (remaining) {
      board.banner(String(remaining),'white',true)
      signal('预备 · 跟着拍点默数')
    } else {
      if (lastPaint?.remaining && $('judgment').classList.contains('announce')) board.banner('')
      signal(!run.plan.notes.length ? '这里是休止，跟着拍点默数，不用按。'
        : next>count ? '下一遍增加到 '+next+' 轨，注意新落点。'
        : dual() && hand<0 ? '两键同时到线时，两手一起按。' : '每个音符按一次，休止留空。')
    }
    lastPaint={pass,remaining,bar}
  }
  board.draw(time)
}
function draw() {
  const time=playback.clock()
  progress.style.transform='scaleX('+Math.min(1,Math.max(0,time/run.duration))+')'
  if (time>=(run.finishAt ?? run.duration)+Math.max(0,-config.offset/1000)) {
    const completed=run
    stop()
    if (!completed.preview) finish(completed)
    return
  }
  if (falling) {
    drawLanes(time)
    frame=requestAnimationFrame(draw)
    return
  }
  const {pass,phase,remaining,bar,beat,active}=run.position(time)
  const measure=score.bars[bar]
  const fraction=Math.max(0,Math.min(1,(time-pass*score.duration-measure.time)/measure.duration))
  const sub=measure.meter==='6/8' ? Math.floor(6*fraction) : -1
  const stamp=[pass,bar,beat,remaining,sub,...active.map(e=>e.index)].join('/')
  if (stamp!==lastPaint?.stamp) {
    const blind=phase==='检验'
    if (bar!==barIndex || lastPaint?.pass!==pass) {
      renderScore(bar,blind)
      stages(pass)
    }
    if (lastPaint?.pass!==pass || lastPaint.remaining!==remaining) {
      signal(remaining ? '预备 · 跟着拍点默数' : prompts[phase])
      padText(remaining ? String(remaining)
        : phase==='示范'||phase==='试听'?'先听示范':null)
    }
    highlight($('notation'),blind || remaining ? -1 : beat,blind ? [] : active,blind || remaining ? -1 : sub)
    lastPaint={stamp,pass,remaining}
  }
  const line=$('notation').querySelector('.progress-line')
  if (line) line.style.transform='scaleX('+fraction+')'
  frame=requestAnimationFrame(draw)
}

function pause() {
  if (run?.preview) return stop()
  if (starting) {
    // A cold start may still be fetching the three sanxian samples. Keep
    // the requested pass, but invalidate this launch before it can arm.
    generation++
    starting=false
  } else if (playback) {
    resumePass=run.position(playback.clock()).pass
    cancelAnimationFrame(frame)
    playback.cancel()
    playback=null
  } else return
  document.body.classList.add('paused')
  if (falling) board.banner('')
  signal('已暂停。继续时会从这一遍的开头开始。')
  padText('已暂停')
  setButton('start','play','继续练习')
}
function finish(session) {
  const rounds=session.review()
  const mean=rounds.reduce((sum,x)=>sum+x.accuracy,0)/rounds.length
  const accuracy=mean===100 ? 100 : Math.min(99,Math.round(mean))
  const label=lesson.title+' · '+exercise.title
  const entry={time:Date.now(),label,accuracy,bpm,lesson:lesson.id,index,hand,focus,mode,
    play:falling?'fall':'tap',lanes:laneCount()}
  save('history',[entry,...read('history',[])].slice(0,100))
  if (focus<0 && hand===-1) {
    best[key()]=Math.max(best[key()]||0,accuracy)
    save('best',best)
  }
  review({session,rounds,accuracy,focus,audio,config,
    retry(bar,slower) {
      if (bar!==undefined) focus=bar
      if (slower) bpm=clampBpm(bpm-10)
      refresh()
      launch()
    },
    next:$('next').disabled?null:()=>step(1)})
}

$('highway').onpointerdown=e=>{
  if (!falling || !playback || e.button!==0) return
  e.preventDefault()
  const {left,width}=$('highway').getBoundingClientRect()
  const lane=Math.floor((e.clientX-left)/width*run.plan.width)
  if (lane>=0 && lane<run.plan.width) strike(lane)
}
$('highway').oncontextmenu=e=>e.preventDefault()
$('play-switch').onclick=e=>{
  const button=e.target.closest('[data-play]')
  if (!button || run) return
  falling=button.dataset.play==='fall'
  refresh()
}
$('lane-choices').onclick=e=>{
  const button=e.target.closest('[data-lanes]')
  if (!button || run || button.disabled) return
  lanes=+button.dataset.lanes
  refresh()
}
$('preview').onclick=()=>{
  if (run) return stop()
  if (previewMuted()) {
    config.click=volumes.click
    config.guide=volumes.guide
    if (!config.touch) config.touch=volumes.touch
    save('preferences',config)
  }
  launch(true)
}
$('start').onclick=()=>{
  if (run?.preview) stop()
  if (starting || playback) pause()
  else {
    if (previewMuted() && !run) notify('示范和节拍器都已静音，可在设置中恢复音量。')
    launch(false,run?resumePass:0)
  }
}
$('course').onclick=()=>{
  stop()
  const node=modal('课程目录 · '+lessons.length+' 课','<div class="listing dialog-list"></div>').firstElementChild
  populate(node)
}
$('previous').onclick=()=>step(-1)
$('next').onclick=()=>step(1)
$('quick-group').onclick=$('exercise').onclick=()=>{
  stop()
  const content=modal('选择练习组',`<div class="choices">${lesson.exercises.map((ex,i)=>
    `<button data-choice="${i}" aria-pressed="${i===index}"><b>${pad(i+1)}</b><span>${ex.title}</span><small>${key(lesson,i) in best?best[key(lesson,i)]+'%':(ex.bpm||lesson.bpm)+' BPM'}</small></button>`).join('')}</div>`)
  content.querySelector('[aria-pressed=true]').scrollIntoView({block:'center'})
  content.onclick=e=>{
    const item=e.target.closest('[data-choice]')
    if (item) step(+item.dataset.choice-index)
  }
}
$('slower').onclick=()=>tempo(bpm-5)
$('faster').onclick=()=>tempo(bpm+5)
$('tempo').onclick=()=>{
  const node=modal('练习速度',`<div class="speed"><output>${bpm}</output> BPM</div>
    <input type="range" aria-label="速度" min="40" max="180" value="${bpm}">
    <p>${score.bars[0].meter==='6/8'?'按附点四分音符计拍，每小节两大拍。':'按四分音符计拍。'}</p>
    <div class="actions"><button class="outline">恢复 ${normal()} BPM</button><button class="primary">完成</button></div>`)
  const range=node.querySelector('input')
  range.oninput=()=>{tempo(+range.value);node.querySelector('output').textContent=bpm}
  node.querySelector('.outline').onclick=()=>{range.value=normal();range.oninput()}
  node.querySelector('.primary').onclick=close
}
$('method').onclick=()=>{
  const info={progressive:'先听示范，然后跟练、独练，最后关闭高亮。',guided:'四遍都播放节奏示范，适合熟悉新节奏。',solo:'三遍自己敲，最后一遍关闭高亮。'}
  const node=modal('练习模式',Object.keys(modeNames).map(m=>`<button class="option" data-mode="${m}" aria-pressed="${m===mode}"><b>${modeNames[m]}</b><small>${info[m]}</small></button>`).join(''))
  node.onclick=e=>{
    const button=e.target.closest('[data-mode]')
    if (button) { mode=button.dataset.mode;close();refresh() }
  }
}
const options=$('options')
$('settings').onclick=()=>options.showModal()
$('apply').onclick=$('hide-options').onclick=()=>options.close()
$('sound').onclick=()=>{
  settings(audio,config,volumes,()=>{
    config[toneKey()]=audio.tone
    save('preferences',config)
    refresh()
  })
}
$('how').onclick=()=>guide(lesson,falling,exercise.tip)
$('history').onclick=()=>{
  stop()
  history(entry=>{
    options.close()
    falling=entry.play==='fall'
    if (falling) lanes=entry.lanes
    choose(entry.lesson,entry.index,entry.bpm)
    hand=entry.hand
    focus=entry.focus
    mode=entry.mode
    refresh()
  })
}
document.addEventListener('keydown',e=>{
  if (options.open || $('modal').open || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.code==='Escape' && run) {pause();return}
  if (e.code==='Space' && e.target.matches('button:focus-visible') && !run && !e.target.closest('#pads')) return
  if (falling) {
    const keys=laneKeys[$('pads').children.length]
    const lane=/^Digit[1-4]$/.test(e.code)?Number(e.code.slice(-1))-1:keys.indexOf(e.code.replace(/^Key/,''))
    if (lane>=0 && lane<keys.length) { e.preventDefault();strike(lane) }
    return
  }
  if (e.code==='Space' || e.code==='KeyF' || e.code==='KeyJ') {
    e.preventDefault()
    strike(dual() && e.code==='KeyJ'?1:0)
  }
})
function interrupt() {
  if ($('calibration') && $('modal').open) close()
  audio.stop()
  if (run) pause()
}
audio.oninterrupt=interrupt
document.addEventListener('visibilitychange',()=>{if (document.hidden) interrupt()})
window.addEventListener('pagehide',interrupt)
const linkedLesson=lessons.find(l=>l.id===Number(params.get('lesson')))
const linkedIndex=Number(params.get('group'))-1
if (linkedLesson?.exercises[linkedIndex]) choose(linkedLesson.id,linkedIndex)
else if (linkedLesson && linkedLesson.id!==saved.lesson) choose(linkedLesson.id,0)
else choose(saved.lesson,saved.index,saved.bpm)
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>notify('暂时无法离线使用'))
}
