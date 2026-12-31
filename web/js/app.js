import { icon, initIcons } from './icons.js'
import { drawSkyline } from './skyline.js'
import { drawCover } from './covers.js'
import { colors } from './stage.js'
import { audio, preview, stop } from './transport.js'
import { play, pause, resume, leave } from './game.js'
import { openEditor } from './editor.js'
import { $, show, close, read, persist, notify, failure, help, paintRange, settings, records, summary, interruptCalibration } from './ui.js'

const names = {basic:'霓虹初拍', eighth:'落日律动', sixteenth:'极速列车', complex:'错位心跳', breakbeat:'碎拍浪潮'}
const levels = {
  easy: [1,'简单',colors[0]], medium:[2,'中等',colors[2]], hard:[3,'困难',colors[3]],
  expert:[4,'专家',colors[1]], custom:[0,'自制',colors[1]]
}
const defaults = {volume:80,offset:0,kit:'studio',guide:true,metronome:true}
const options = {...defaults, ...read('settings',{})}
let builtins = [], custom = read('custom',[])
let selected, listening = false, launching = false, bar = 0
const save = () => persist('settings',options)
const tempo = () => +$('bpm').value
const songs = () => [...custom,...builtins]

initIcons()
audio.setVolume(options.volume/100)
const banner = new ResizeObserver(() => {
  if ($('sky').clientWidth) drawSkyline($('sky'))
})
banner.observe($('sky'))

function library() {
  const buttons = songs().map(pattern => {
    const b = document.createElement('button')
    b.className = 'song'
    b.dataset.id = pattern.id
    const [level,caption,tint] = levels[pattern.difficulty]
    const bars = [1,2,3,4].map(i=>`<b style="height:${3+i*3}px;opacity:${i<=level?1:.2}"></b>`).join('')
    b.innerHTML = `<canvas aria-hidden="true"></canvas>
      <span class="song-title"><strong></strong><small></small></span>
      <span class="song-bpm"></span>
      <span class="difficulty" style="--tint:${tint}">${level ? '<span class="bars">'+bars+'</span>' : icon('edit')}${caption}</span>
      <span class="mark">${icon('check')}</span>`
    b.querySelector('strong').textContent = pattern.name
    b.querySelector('small').textContent = pattern.english || '再次点按可编辑'
    b.querySelector('.song-bpm').textContent = pattern.bpm+' BPM'
    drawCover(b.querySelector('canvas'),pattern.id)
    b.onclick = () => {
      if (selected === pattern && !level) return edit(pattern)
      select(pattern)
    }
    return b
  })
  $('songs').replaceChildren(...buttons)
}

function select(pattern) {
  stop()
  selected = pattern
  for (const b of $('songs').children) {
    const active = b.dataset.id === pattern.id
    b.setAttribute('aria-pressed',active)
    if (active) {
      const list = $('songs')
      const y = b.getBoundingClientRect().top-list.getBoundingClientRect().top
      if (y<0) list.scrollTop += y
      else if (y+b.offsetHeight>list.clientHeight) list.scrollTop += y+b.offsetHeight-list.clientHeight
    }
  }
  setTempo(pattern.bpm)
  renderGrid()
}

function setTempo(bpm) {
  $('bpm').value = bpm
  $('speed').value = tempo()
  $('slower').disabled = tempo()<=50
  $('faster').disabled = tempo()>=200
  paintRange($('bpm'))
}
function setKit(kit) {
  options.kit = kit
  document.querySelectorAll('[data-kit]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.kit===kit))
}
setKit(options.kit)

function renderGrid(page=0) {
  bar = page
  const grid = $('grid')
  grid.replaceChildren()
  for (let lane=0; lane<4; lane++) {
    const track = selected.tracks[lane]
    for (let i=0;i<16;i++) {
      const cell = document.createElement('i')
      const value = track[(page*16+i)%track.length]
      cell.style.setProperty('--tint',colors[lane])
      cell.className = value==='-' ? '' : value==='x' ? 'beat weak' : 'beat'
      grid.append(cell)
    }
  }
}

function listen() {
  if (listening) return stop()
  listening = true
  $('preview').setAttribute('aria-pressed',true)
  $('preview').innerHTML = icon('stop')+'停止'
  preview({...selected,bpm:tempo()},options.kit,(index,page) => {
    if (page!==bar) renderGrid(page)
    Array.from($('grid').children).forEach((c,i)=>c.classList.toggle('active',i%16===index))
  },()=>{
    listening = false
    $('preview').setAttribute('aria-pressed',false)
    $('preview').innerHTML = icon('headphones')+'试听'
    renderGrid()
  }).catch(failure)
}

function edit(pattern) {
  openEditor({
    show, close, stop, kit:options.kit, pattern,
    preview:(...args)=>preview(...args).catch(failure),
    save:p=> {
      custom = [p,...custom.filter(old=>old.id!==p.id)]
      close()
      library()
      select(p)
      if (persist('custom',custom)) notify('已保存，点选中的谱面可再次编辑。')
    },
    remove:p=>{
      custom = custom.filter(old=>old.id!==p.id)
      close()
      persist('custom',custom)
      library()
      select(builtins[0])
    }
  })
}

function home() {
  close()
  leave()
}
function paused() {
  show('游戏暂停',`
    <button class="primary" id="continue">${icon('play')}继续游戏</button>
    <button class="secondary" id="restart">${icon('undo')}重新开始</button>
    <button class="quiet" id="home">返回选曲</button>`,null)
  $('continue').onclick = () => start(true)
  $('restart').onclick = () => start(false)
  $('home').onclick = home
}
async function start(continuing) {
  if (launching) return
  launching = true
  const finish = stats => summary(stats,selected,tempo(),()=>start(false),home)
  try {
    const ok = continuing ? await resume() : await play(selected,tempo(),options,paused,finish)
    // Audio has already been scheduled. Closing a game dialog must not stop it.
    if (ok) $('modal').close()
  } catch (error) { failure(error) }
  finally { launching = false }
}
function interrupt() {
  interruptCalibration()
  stop()
  pause()
}
audio.oninterrupt = interrupt
document.addEventListener('visibilitychange',()=>{ if (document.hidden) interrupt() })
window.addEventListener('pagehide',interrupt)

$('how').onclick = help
$('settings').onclick = () => settings(options,save)
$('records').onclick = records

async function init() {
  const response = await fetch('./rhythm-patterns.json')
  if (!response.ok) throw Error('没有找到节奏库')
  const {rhythmLibrary} = await response.json()
  builtins = Object.entries(rhythmLibrary).map(([id,p])=>({...p,id,english:p.name,name:names[id] || p.name}))
  library()
  select(builtins[0])
  $('compose').onclick = ()=>edit(null)
  $('reset').onclick = ()=>{ select(selected); setKit(defaults.kit); save() }
  $('bpm').oninput = () => { stop(); setTempo(tempo()) }
  $('slower').onclick = () => { stop(); setTempo(tempo()-1) }
  $('faster').onclick = () => { stop(); setTempo(tempo()+1) }
  document.querySelectorAll('[data-kit]').forEach(b=>b.onclick=()=>{
    const restart = listening
    stop()
    setKit(b.dataset.kit)
    save()
    if (restart) listen()
  })
  $('preview').onclick = listen
  $('start').onclick = ()=>start(false)
  $('preview').disabled = $('start').disabled = false
}
init().catch(error => {
  console.error(error)
  $('songs').innerHTML = '<button class="secondary">未能加载节奏，点击重试</button>'
  $('songs').firstChild.onclick = ()=>location.reload()
})
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(err=>console.warn('离线缓存未能启动',err))
}
