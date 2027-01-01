import { icon } from './icons.js'
import { lessons } from './lessons.js'
import { notation } from './notation.js'
import { lastMatching } from './practice-engine.js'
import { guideTones } from './practice-audio.js'

export const $ = id=>document.getElementById(id)
export function setButton(id,symbol,label) {
  $(id).innerHTML=icon(symbol)+'<span>'+label+'</span>'
  $(id).setAttribute('aria-label',label)
}
const dialog=$('modal')
let cleanup, noticeTimer
export function notify(message) {
  const box=$('toast')
  box.textContent=message
  const parent=dialog.open ? dialog : $('options').open ? $('options') : document.body
  parent.append(box)
  box.hidden=false
  clearTimeout(noticeTimer)
  noticeTimer=setTimeout(()=>box.hidden=true,2500)
}
export function read(key, fallback) {
  try {return JSON.parse(localStorage.getItem('visual-rhythm.practice.'+key)) ?? fallback}
  catch {return fallback}
}
export function save(key,value) {
  try { localStorage.setItem('visual-rhythm.practice.'+key,JSON.stringify(value)) }
  catch { notify('浏览器无法保存本次练习，下次打开时不会保留。') }
}
export function close() {
  const release=cleanup
  cleanup=null
  release?.()
  if (dialog.open) dialog.close()
}
export function modal(title,html,release) {
  close()
  cleanup=release
  $('panel-title').textContent=title
  const node=$('content')
  node.onclick=null
  node.innerHTML=html
  dialog.showModal()
  node.scrollTop=0
  return node
}
$('dismiss').onclick=close
dialog.oncancel=e=>{e.preventDefault();close()}
for (const panel of [dialog,$('options')]) {
  panel.onclick=e=>{
    if (e.target!==panel) return
    const {left,top,right,bottom}=panel.getBoundingClientRect()
    if (e.clientX>=left && e.clientY>=top && e.clientX<=right && e.clientY<=bottom) return
    if (panel===dialog) close()
    else panel.close()
  }
}

export function guide(lesson,falling,tip) {
  const fallingHelp=`
    <h3>音符落到白线时按键</h3>
    <p>先点试听看一遍，再开始挑战。每个音符按一下对应的键，长音不用按住。空拍不按，两个音同时到线就双指齐按。也可以直接点轨道。</p>
    <h3>固定键位，逐遍加轨</h3>
    <p>自动模式四个键保持原位，先练一个键，然后由中间两键扩到三轨、四轨。双手合练从两轨起步。选固定轨数时，连续练四遍。</p>
    <p>竖握手机，左拇指管左边两键，右拇指管右边两键。电脑按数字键 1–4，也可按四轨 D F J K、三轨 D F J、双轨 F J 或单轨空格。</p>
    <h3>练准再加速</h3>
    <p>同轨偏差 50 毫秒内得满分，120 毫秒内得半分。漏按、多按会断连。错轨会记为多按，原音符仍可补按。点右上角设置里的 BPM 调速，结束后可选错拍小节慢练。要提前结束，先点右上角暂停，再选「结束」。</p>`
  modal('怎样练习',`
    <h3>本组提示</h3><p>${tip}</p>
    ${lesson.tone==='sanxian'?`<h3>陕北说书 · 三弦</h3>
    <p>每小节数两拍，木板声帮你稳住速度。跟着弦声打拍，重拨、轻拨、闷音各敲一下，空拍不敲。手机只评落点时间。</p>
    <p>这是原创节奏练习，三弦音色由 Sound 生成。想单听弦声，可在设置里把节拍器调到零。</p>`:''}
    ${falling?fallingHelp:`<h3>先听一遍，再跟着打拍</h3>
    <p>开始前会数一个小节。示范时听节奏，跟练时敲下方打拍区，独练时自己读谱。最后检验会撤掉颜色、读音和逐音提示。</p>
    ${lesson.tone==='sanxian'?'':'<p>Ta 敲一下，Ti-Ti 在一拍里均匀敲两下。长音只在开头敲一次，不用按住。看到 Shh 时不敲，心里继续数拍。</p>'}
    <h3>一只手就能练</h3>
    <p>电脑按空格键打拍。双手课左手读上行，右手读下行，分别按 F 和 J。手机可以同时触摸左右两区。</p>
    <h3>如何计分</h3>
    <p>偏差在 50 毫秒内得满分，120 毫秒内得半分。休止时要留空。漏敲和多敲都降低准确率，示范与试听不计分。每遍独立计分，再取平均。</p>
    <p>点右上角设置里的速度数字调整 BPM。蓝牙耳机有延迟时，在设置里跟拍校准。点课程标题换课，点歌单图标挑选练习。</p>`}
    <button class="primary wide" id="understood">知道了</button>`)
  $('understood').onclick=close
}

export function settings(audio,opts,volumes,apply) {
  let timer,token=0
  const sliders=[['click','节拍器'],['guide','节奏示范'],['voice','合成读音'],['touch','敲击反馈'],['offset','音画延迟']]
  const toggles=[['color','节奏色块'],['words','显示读音'],['finalClick','检验时保留节拍器']]
  const node=modal('音色与音量',`
    <h3>示范音色</h3>
    <div id="tones" role="group" aria-label="示范音色，点选试听">
      ${Object.entries(guideTones).map(([id,label])=>`<button data-tone="${id}" aria-pressed="${audio.tone===id}">${label}</button>`).join('')}
    </div>
    <p>点选试听。三弦依次示范重拨、轻拨和闷音。</p>
    <div class="actions"><button class="primary" id="sound-test">测试声音</button><button class="outline" id="restore-audio">恢复默认音量</button></div>
    <p>测试音量固定。若听不到，请调高媒体音量，检查静音模式和蓝牙耳机。</p>
    ${sliders.map(([k,label])=>`<label class="slider">${label}<input type="range" data-field="${k}" value="${opts[k]}"
       min="${k==='offset'?-350:0}" max="${k==='offset'?350:100}" step="${k==='offset'?5:1}"><output></output></label>`).join('')}
    <p>合成读音跟随示范和跟练。双手合练时只读上行。延迟为正时，画面和判定一起延后。</p>
    <button class="outline wide" id="calibrate">跟拍校准</button>
    <div id="calibration" hidden><p>听到提示音时敲下方区域，共 8 次。</p><button id="cal-pad" class="tap">跟拍 0 / 8</button></div>
    ${toggles.map(([k,label])=>`<label class="toggle">${label}<input type="checkbox" data-field="${k}" ${opts[k]?'checked':''}></label>`).join('')}
    <button class="primary wide" id="done">完成</button>`,()=>{
      token++
      clearTimeout(timer)
      audio.stop()
      apply()
    })
  for (const input of node.querySelectorAll('[data-field]')) {
    const key=input.dataset.field
    if (input.type==='checkbox') input.onchange=()=>{opts[key]=input.checked}
    else {
      input.oninput=()=>{
        opts[key]=+input.value
        input.nextElementSibling.textContent=input.value+(key==='offset'?' ms':'%')
      }
      input.oninput()
    }
  }
  $('done').onclick=close
  $('restore-audio').onclick=()=>{
    for (const [key,value] of Object.entries(volumes)) {
      const input=node.querySelector('[data-field='+key+']')
      input.value=value
      input.oninput()
    }
    notify('已恢复默认音量')
  }
  async function prepareSound() {
    const current=++token
    try {await audio.unlock()} catch {
      if (current===token) notify('无法启动声音，请重试或用系统浏览器打开。')
      return
    }
    if (current!==token) return
    audio.stop()
    clearTimeout(timer)
    return true
  }
  async function testTone() {
    if (!await prepareSound()) return
    $('calibration').hidden=true
    $('calibrate').textContent='跟拍校准'
    const start=audio.now+.06
    if (audio.tone==='sanxian') {
      for (const [i,stroke] of ['重','轻','闷'].entries()) audio.guide(start+i*.46,.45,0,.8,stroke)
      return
    }
    audio.guide(start,.32,0,.8)
    audio.guide(start+.45,.60,1,.8)
  }
  $('sound-test').onclick=testTone
  const toneButtons=node.querySelectorAll('[data-tone]')
  for (const button of toneButtons) {
    button.onclick=()=>{
      audio.tone=button.dataset.tone
      for (const option of toneButtons) option.setAttribute('aria-pressed',option===button)
      testTone()
    }
  }
  $('calibrate').onclick=async()=>{
    if (!await prepareSound()) return
    $('calibration').hidden=false
    $('calibrate').textContent='重新校准'
    const pad=$('cal-pad')
    pad.textContent='跟拍 0 / 8'
    pad.scrollIntoView({block:'nearest'})
    const hits=new Map(),start=audio.now+.7,interval=.8
    for(let i=0;i<8;i++) audio.click(start+i*interval,i===0,.75)
    function record() {
      const elapsed=audio.now-start
      const i=Math.round(elapsed/interval)
      if (i<0 || i>7 || hits.has(i)) return
      hits.set(i,elapsed-i*interval)
      pad.textContent='跟拍 '+hits.size+' / 8'
      if (hits.size===8) complete()
    }
    function complete() {
      audio.stop()
      clearTimeout(timer)
      $('calibration').hidden=true
      if (hits.size<5) {notify('有效敲击不足 5 次，请再试一次');return}
      const sorted=[...hits.values()].sort((a,b)=>a-b)
      const offset=sorted[Math.floor(sorted.length/2)]
      const input=node.querySelector('[data-field=offset]')
      input.value=Math.round(offset*200)*5
      input.oninput()
      notify('已调整为 '+opts.offset+' 毫秒')
    }
    pad.onpointerdown=e=>{e.preventDefault();record()}
    pad.onclick=e=>{if (e.detail===0) record()}
    timer=setTimeout(complete,6900)
  }
}

export function history(select) {
  const entries=read('history',[])
  const node=modal('练习记录',entries.length?'<div class="choices"></div>':'<p>完成一组练习后，可以在这里查看成绩并再次练习。</p>')
  for (const entry of entries) {
    const l=lessons[entry.lesson-1]
    if (!l?.exercises[entry.index]) continue
    const button=document.createElement('button')
    const stamp=new Date(entry.time).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
    const part=entry.hand<0 ? '' : entry.hand?' · 右手':' · 左手'
    const focus=entry.focus<0?'':' · 单小节'
    const play=entry.play==='fall'?'下落 · '+(entry.lanes?entry.lanes+' 轨':'自动'):'跟拍'
    button.innerHTML='<span></span><b></b>'
    button.firstElementChild.textContent=l.title+' · 第 '+(entry.index+1)+' 组'+part+focus
    const info=document.createElement('small')
    info.textContent=play+' · '+entry.bpm+' BPM　'+stamp
    button.firstElementChild.append(info)
    button.lastElementChild.textContent=entry.accuracy+'%'
    button.onclick=()=>select(entry)
    node.firstElementChild.append(button)
  }
}

const kinds={perfect:'准确',early:'抢拍',late:'拖拍',miss:'漏敲',extra:'多敲'}
function differences(round,bar,score,dual) {
  const errors=round.results.filter(r=>r.bar===bar && r.kind!=='perfect')
  if (!errors.length) return '<small>本小节全部准确</small>'
  return errors.map(r=>{
    const beat=lastMatching(score.beats,b=>b.bar===bar && b.time<=Math.max(0,r.time))?.beat ?? 0
    const timing=r.delta==null?'':' '+Math.round(Math.abs(r.delta)*1000)+' ms'
    const side=r.lane!=null?'键 '+(r.lane+1)+' · ':dual ? r.hand?'右手 · ':'左手 · ' : ''
    if (r.expectedLane!=null) return `<span class="fault">按了键 ${r.lane+1}，应按键 ${r.expectedLane+1}</span>`
    const start=score.beats.find(b=>b.beat===beat && b.bar===bar)
    const within=score.notes.filter(n=>n.hand===r.hand && n.bar===bar && n.time>=start.time && n.time<start.time+start.duration-1e-8)
    const order=within.findIndex(n=>n.index===r.index)
    const target=within.length>1 && order>=0 && r.kind!=='extra'?'第 '+(order+1)+' 下':''
    return `<span class="fault">${side}第 ${beat+1} 拍${target}${r.rest?'休止时':''}${kinds[r.kind]}${timing}</span>`
  }).join('')
}
export function review({session,rounds,accuracy,focus,audio,config,retry,next}) {
  const {score}=session
  let selected=rounds.length-1, timer, serial=0
  const halt=()=>{serial++;audio.stop();clearTimeout(timer)}
  const node=modal('练习复盘',`
    <div class="result-head"><strong>${accuracy}%</strong><span>平均准确率</span></div>
    ${session.plan?`<div class="streak">${icon('bolt')}最高连击 ${session.judge.best} · ${session.lanes?session.lanes+' 轨':'自动加轨'}</div>`:''}
    <div id="passes">${rounds.map((r,i)=>`<button data-pass="${i}">${r.pass+1} · ${r.phase}<b>${r.accuracy}%</b></button>`).join('')}</div>
    <div id="stats"></div>
    <div id="listen-back"><button data-replay="demo">${icon('headphones')} 听示范</button><button data-replay="mine">${icon('wave')} 听自己</button></div>
    ${session.plan?'<p>数字对应按键，红色标出需要再练的位置。</p>':''}
    <div id="breakdown"></div>
    <div class="actions"><button class="outline" id="repeat">再练一遍</button><button class="primary" id="advance">${next?'下一组':'返回课程'}</button></div>`,halt)
  function display() {
    halt()
    const round=rounds[selected]
    node.querySelectorAll('[data-pass]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.pass===selected))
    node.querySelectorAll('[data-replay]').forEach(b=>b.setAttribute('aria-pressed','false'))
    $('stats').innerHTML=Object.entries(kinds).map(([key,label])=>`<span><b>${round[key]}</b>${label}</span>`).join('')
    const dual=score.events.some(e=>e.hand===1)
    $('breakdown').innerHTML=score.bars.map((bar,i)=>`
      <div class="detail">
        <div class="detail-top">第 ${(focus>=0?focus:i)+1} 小节 · ${bar.meter}
        <button data-retry="${i}">${icon('undo')} 减速重练</button></div>
        ${notation(score,i,{hand:session.hand})}
        <div class="faults">${differences(round,i,score,dual)}</div>
      </div>`).join('')
    for (const [i,line] of [...$('breakdown').children].entries()) {
      if (session.plan) for (const r of round.results.filter(r=>r.bar===i && r.kind!=='extra')) {
        const label=line.querySelector(`[data-note="${r.hand}-${r.index}"] text`)
        if (label) label.textContent=String(r.lane+1)
      }
      for (const r of round.results.filter(r=>r.bar===i && r.kind!=='perfect')) {
        line.querySelector(`[data-note="${r.hand}-${r.index}"]`)?.classList.add('error-note')
      }
    }
  }
  async function replay(button) {
    const wasPlaying=button.getAttribute('aria-pressed')==='true'
    halt()
    node.querySelectorAll('[data-replay]').forEach(b=>b.setAttribute('aria-pressed','false'))
    if (wasPlaying) return
    const mine=button.dataset.replay==='mine'
    const taps=session.taps[rounds[selected].pass]
    if (mine && !config.touch || !mine && !config.guide) return notify(mine?'敲击反馈已静音，请在设置中调高音量':'示范音已静音，请在设置中调高音量')
    if (mine && !taps.length) return notify('这一遍没有记录到敲击')
    const current=serial
    try {await audio.unlock()} catch {notify('无法启动声音');return}
    if (current!==serial) return
    button.setAttribute('aria-pressed','true')
    const at=audio.now+.2
    for (const b of score.beats) audio.click(at+b.time,b.accent,config.click/100)
    if (mine) for (const t of taps) audio.tap(t.hand,config.touch/100,at+t.time)
    else for (const e of session.played.notes) audio.guide(at+e.time,e.duration,e.hand,config.guide/100,e.stroke)
    timer=setTimeout(()=>button.setAttribute('aria-pressed','false'),(score.duration+.3)*1000)
  }
  node.onclick=e=>{
    const b=e.target.closest('button')
    if (!b) return
    if (b.dataset.pass!=null) {selected=+b.dataset.pass;display()}
    if (b.dataset.retry!=null) {close();retry(focus>=0?focus:+b.dataset.retry,true)}
    if (b.dataset.replay) replay(b)
  }
  $('repeat').onclick=()=>{close();retry()}
  $('advance').onclick=()=>{close();next?.()}
  display()
}
