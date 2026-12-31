import { icon } from './icons.js'
import { audio, stop, unlock, schedule } from './transport.js'

export const $ = id => document.getElementById(id)
const modal = $('modal')
export function interruptCalibration() {
  if (modal.open && $('calibrate')?.classList.contains('listening')) dismiss()
}
let dismiss, notifyTimer

export function notify(text) {
  const box = $('notice')
  if (modal.open) modal.append(box)
  else document.body.append(box)
  box.textContent = text
  box.hidden = false
  clearTimeout(notifyTimer)
  notifyTimer = setTimeout(() => { box.hidden = true }, 2700)
}

export function failure(error) {
  console.error(error)
  notify('音频未启动，请检查浏览器的声音权限后再试。')
}

export function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('visual-rhythm.'+key)) ?? fallback
  } catch { return fallback }
}
export function persist(key, value) {
  try {
    localStorage.setItem('visual-rhythm.'+key,JSON.stringify(value))
    return true
  } catch {
    notify('浏览器存储不可用，更改仅在本次打开时有效。')
    return false
  }
}

export function show(title, html, onDismiss = close) {
  stop()
  dismiss = onDismiss
  $('modal-title').textContent = title
  $('body').innerHTML = html
  $('close').hidden = !onDismiss
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
  return $('body')
}
export function close() {
  stop()
  modal.close()
}
$('close').onclick = () => dismiss?.()
modal.oncancel = e => { e.preventDefault(); dismiss?.() }
modal.onclick = e => {
  if (e.target !== modal) return
  const b = modal.getBoundingClientRect()
  if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) dismiss?.()
}

export function help() {
  show('怎么玩', `
    <p><strong>先试听，再跟着鼓点敲。</strong> 每局 8 小节，开始前会数 4 拍。可以在选曲页调慢速度练习。</p>
    <p>音符中心碰到白线时，轻点对应轨道或下方按键。并排的音符要同时按。电脑上用 <strong>A S D F</strong>，空格暂停。</p>
    <div class="how-grid">
      <b style="color:var(--mint)">PERFECT</b><span>相差不超过 50 毫秒，300 分</span>
      <b style="color:var(--yellow)">GOOD</b><span>相差不超过 100 毫秒，200 分</span>
      <b style="color:var(--pink)">MISS</b><span>错过音符，连击清零</span>
    </div>
    <p>每次连击加成 10%，最高 3 倍。声音和画面有偏差时，可在设置里校准。</p>
    <p class="hint">首次联网加载完成后可离线玩。在手机浏览器菜单选择「添加到主屏幕」，下次可以从桌面打开。</p>
    <button class="primary" id="got-it">知道了</button>`)
  $('got-it').onclick = close
}

export function paintRange(input) {
  input.style.setProperty('--value', (input.value-input.min)/(input.max-input.min)*100+'%')
}

export function settings(options, save) {
  show('设置', `
    <div>
      <div class="line"><label for="volume">音量</label><output id="vol"></output></div>
      <input type="range" min="0" max="100" id="volume">
    </div>
    <label class="setting">节拍器<input type="checkbox" id="metronome"></label>
    <label class="setting">跟拍鼓声<input type="checkbox" id="guide"></label>
    <div>
      <div class="line"><label for="offset">音画校准</label><output id="lag"></output></div>
      <input type="range" min="-350" max="350" step="5" id="offset">
      <p class="hint">听到的声音比画面晚就向右调。也可以开始校准，跟着提示音连续敲 8 次。</p>
    </div>
    <button class="secondary" id="calibrate">开始校准</button>
    <button class="quiet" id="clear-offset">恢复默认延迟</button>
    <button id="done" class="primary">完成</button>`)
  const button = $('calibrate')
  let start, samples, timeout
  function reset() {
    clearTimeout(timeout)
    samples = null
    button.classList.remove('listening')
    button.textContent = '开始校准'
    stop()
  }
  dismiss = () => { reset(); close() }
  function change(key, value) {
    options[key] = value
    save()
    if (key === 'volume') audio.setVolume(value/100)
  }
  function paint() {
    $('volume').value = options.volume
    $('vol').value = options.volume+'%'
    $('offset').value = options.offset
    $('lag').value = (options.offset>0 ? '+' : '')+options.offset+' ms'
    paintRange($('volume'))
    paintRange($('offset'))
  }
  for (const key of ['guide','metronome']) {
    $(key).checked = options[key]
    $(key).onchange = e => change(key,e.target.checked)
  }
  for (const key of ['volume','offset']) {
    $(key).oninput = e => {
      reset()
      change(key,+e.target.value)
      paint()
    }
  }
  paint()
  $('clear-offset').onclick = () => { reset(); change('offset',0); paint() }
  $('done').onclick = dismiss
  let pressed
  // Measure the same edge as gameplay. A tap can be released 100 ms later.
  button.onpointerdown = () => { pressed = audio.now }
  button.onclick = async event => {
    if (samples) {
      const elapsed = (event.detail && pressed != null ? pressed : audio.now)-start
      const index = Math.round(elapsed/.8)
      if (index < 0 || samples.some(s => s.index === index)) return
      samples.push({index, delay:elapsed-index*.8})
      button.textContent = '跟拍点这里  '+samples.length+' / 8'
      if (samples.length === 8) {
        const deltas = samples.map(s=>s.delay).sort((a,b)=>a-b)
        const lag = Math.round((deltas[3]+deltas[4])*100)*5
        reset()
        change('offset', Math.max(-350, Math.min(350,lag)))
        paint()
        button.textContent = '校准完成 · 重新校准'
      }
      return
    }
    if (!options.volume) return notify('请先调高游戏音量。')
    try {
      if (!await unlock()) return
      start = audio.now + .65
      samples = []
      schedule(Array.from({length:16},(_,i)=>({time:i*.8,accent:true})),start)
      button.classList.add('listening')
      button.textContent = '跟拍点这里  0 / 8'
      timeout = setTimeout(reset, 13500)
    } catch (err) { failure(err) }
  }
}

const history = read('history',[])
export function record(stats, pattern, bpm) {
  const best = history.reduce((top,item) => item.id === pattern.id && item.bpm === bpm ? Math.max(item.score,top) : top,-1)
  history.unshift({id:pattern.id, name:pattern.name, bpm, date:Date.now(), ...stats})
  history.length = Math.min(history.length,100)
  persist('history',history)
  return best >= 0 && stats.score > best
}

export function records() {
  const body = show('成绩记录',history.length ? '<p class="hint">本机最近 100 局 · 最新成绩在前</p>' :
    `<p class="empty">${icon('cup')}打完第一局，成绩就会出现在这里。</p>`)
  for (const item of history) {
    const line = document.createElement('div')
    line.className = 'record'
    line.innerHTML = '<div><b></b><small></small></div><div><strong></strong><small></small></div>'
    const [name,subtitle,score,combo] = line.querySelectorAll('b,small,strong')
    name.textContent = item.name
    subtitle.textContent = item.bpm+' BPM · '+new Date(item.date).toLocaleDateString('zh-CN')
    score.textContent = item.score.toLocaleString()
    combo.textContent = item.accuracy.toFixed(1)+'% 命中 · '+item.maxCombo+' 连击'
    body.append(line)
  }
}

export function summary(stats, pattern, bpm, replay, home) {
  const best = record(stats,pattern,bpm)
  const rows = [
    ['PERFECT',stats.perfect,'mint'],['GOOD',stats.good,'yellow'],['MISS',stats.miss,'pink'],
    ['命中率',stats.accuracy.toFixed(1)+'%','text'],['最高连击',stats.maxCombo,'text']
  ]
  show('演奏成绩',`
    <div class="results">
      <small id="played"></small>
      <h3>${stats.score.toLocaleString()}</h3>
      <p>${!stats.miss ? '全连击！' : best ? '刷新同速度最佳成绩！' : '命中 '+(stats.perfect+stats.good)+' / '+stats.total+' 个音符'}</p>
      <table>${rows.map(([k,v,c])=>`<tr><td style="color:var(--${c})">${k}</td><td>${v}</td></tr>`).join('')}</table>
    </div>
    <button class="primary" id="replay">${icon('undo')}再来一局</button>
    <button class="quiet" id="home">返回选曲</button>`, home)
  $('played').textContent = pattern.name+' · '+bpm+' BPM'
  $('replay').onclick = replay
  $('home').onclick = home
}
