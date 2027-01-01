import { laneKeys } from './lane-session.js'

const $=id=>document.getElementById(id)
const cool=['#34eef4','#529aff','#b28aff','#ff70b9']
const warm=['#ffce54','#ff845c','#4ae6cc','#d693ff']
const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches

function rounded(ctx,x,y,w,h,r) {
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(x,y,w,h,r)
  else ctx.rect(x,y,w,h)
}

// Cache the illuminated keycaps so even dense runs need just one blit per note.
function keycap(w,h,color) {
  const img=document.createElement('canvas')
  img.width=Math.ceil((w+24)*2)
  img.height=Math.ceil((h+24)*2)
  const c=img.getContext('2d')
  c.scale(2,2)
  c.translate(12,12)
  const face=c.createLinearGradient(0,0,0,h)
  face.addColorStop(0,'white')
  face.addColorStop(.13,color)
  face.addColorStop(1,color)
  c.fillStyle=face
  c.shadowColor=color
  c.shadowBlur=15
  rounded(c,0,0,w,h,h*.23)
  c.fill()
  c.shadowBlur=0
  c.fillStyle='#11134459'
  rounded(c,2,h-4,w-4,3,1.5)
  c.fill()
  c.fillStyle='#ffffff52'
  rounded(c,3,2,w-6,h*.35,h*.15)
  c.fill()
  return img
}

export class LaneStage {
  constructor() {
    this.canvas=$('fall-canvas')
    this.ctx=this.canvas.getContext('2d')
    this.resize=new ResizeObserver(()=>this.layout())
    this.resize.observe($('highway'))
  }

  set(session) {
    this.start(session)
    this.time=null
    const width=session.plan.width
    const palette=document.body.classList.contains('shanbei')?warm:cool
    this.colors=width===2?[palette[0],palette[2]]:palette.slice(0,width)
    const keys=laneKeys[width]
    $('pads').innerHTML=keys.map((key,i)=>
      '<button class="lane-key" data-lane="'+i+'" style="--key:'+this.colors[i]+'" aria-label="第 '+(i+1)+' 轨">'+
        '<span>'+(i+1)+'</span><kbd>'+(key==='Space'?'空格':key)+'</kbd></button>').join('')
    this.layout()
  }

  layout() {
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight
    if (!w || !h || !this.session) return
    const scale=Math.min(devicePixelRatio || 1,2)
    this.canvas.width=w*scale
    this.canvas.height=h*scale
    this.ctx.setTransform(scale,0,0,scale,0,0)
    this.w=w
    this.h=h
    this.caps=null
    this.draw(this.time)
  }

  banner(text,color,hold=false) {
    clearTimeout(this.messageTimer)
    const node=$('judgment')
    node.textContent=text
    node.style.color=color||'white'
    node.classList.toggle('announce',hold)
    node.hidden=!text
    if (text && !hold) this.messageTimer=setTimeout(()=>node.hidden=true,370)
  }

  flash(lane,kind,time) {
    const button=$('pads').children[lane]
    clearTimeout(button.release)
    button.classList.add('struck')
    button.release=setTimeout(()=>button.classList.remove('struck'),105)
    if (time!=null) this.effects.push({lane,kind,time})
  }

  feedback(result,lane,time) {
    const {kind,delta,expectedLane}=result
    const bad=kind==='extra'||kind==='miss'
    if (!bad) this.hitCount++
    const timing=Math.round(Math.abs(delta)*1000)
    const label={perfect:'精准',early:'抢拍 '+timing+' ms',late:'拖拍 '+timing+' ms',miss:'漏拍',
      extra:expectedLane==null?'多按':'错轨 · 应按 '+(expectedLane+1)}
    this.banner(label[kind],bad?'#ffada2':kind==='perfect'?'#73ffe6':'#ffe2a6')
    if (kind!=='miss') this.flash(lane,kind,time)
    else this.effects.push({lane,kind,time})
  }

  start(session) {
    this.session=session
    const previous=[]
    this.gap=Infinity
    for (const note of session.plan.notes) {
      const last=previous[note.lane]
      if (last!=null) this.gap=Math.min(this.gap,note.time-last)
      previous[note.lane]=note.time
    }
    this.effects=[]
    this.hitCount=[...session.judge.results.values()].filter(r=>r.kind!=='miss').length
    this.lastStatus=''
    this.banner('')
  }

  draw(time) {
    this.time=time
    const {session:s,ctx:c,w,h}=this
    if (!w || !s) return
    const {plan,score,judge}=s, idle=time==null
    const width=plan.width, column=w/width, line=h-Math.min(22,h*.05)
    const pulse=score.beats[0].duration
    const pass=idle?0:Math.max(s.first,Math.min(s.phases.length-1,Math.floor(time/score.duration)))
    const lead=Math.max(1.35,Math.min(3.4,pulse*4.6))
    const desired=idle?Math.max(lead,pulse*6.75):lead
    // Keep a gap between consecutive sixteenths even on short screens.
    const span=Math.min(desired,Math.max(.75,line*this.gap/17))
    const t=idle?(plan.notes[0]?.time||0)-span*.4:time
    const yFor=at=>line-(at-t)*line/span
    const detail=s.preview?'试听':(pass+1)+' / '+s.phases.length+' 遍'
    const status=detail+' · '+plan.counts[pass]+' 轨'
    if (status!==this.lastStatus) {
      $('fall-pass').textContent=status
      this.lastStatus=status
    }
    if (this.shownHits!==this.hitCount || this.combo!==judge.combo || idle) {
      $('hits').textContent=this.shownHits=this.hitCount
      $('combo').textContent=this.combo=judge.combo
    }
    c.clearRect(0,0,w,h)
    c.fillStyle='#adcaff40'
    for (let i=1;i<width;i++) c.fillRect(Math.round(i*column),0,1,h)
    for (let lane=0;lane<width;lane++) {
      const x=column*lane,color=this.colors[lane]
      const glow=c.createLinearGradient(0,0,0,h)
      glow.addColorStop(0,color+'06')
      glow.addColorStop(.7,color+'0a')
      glow.addColorStop(.92,color+'18')
      glow.addColorStop(1,color+'46')
      c.fillStyle=glow
      c.fillRect(x,0,column,h)
    }
    // Quarter or dotted-quarter grid, including the count-in and pass seams.
    for (let n=Math.ceil((t-.001)/pulse);n*pulse<t+span;n++) {
      const strong=n>=0 && score.beats[n%score.beats.length].accent
      c.fillStyle=strong?'#ffffff3d':'#ffffff20'
      c.fillRect(0,Math.round(yFor(n*pulse)),w,strong?1.6:1)
    }
    // One continuous timing line with a diamond at each lane centre.
    c.fillStyle='#ffffff19'
    c.fillRect(0,line-8,w,16)
    for (let i=0;i<width;i++) {
      const x=(i+.5)*column
      c.fillStyle=this.colors[i]
      c.fillRect(x-column*.45,line-2,column*.9,4)
      c.save()
      c.translate(x,line)
      c.rotate(Math.PI/4)
      c.fillRect(-7,-7,14,14)
      c.fillStyle='white'
      c.fillRect(-4,-4,8,8)
      c.restore()
    }
    c.shadowBlur=7
    c.shadowColor='#ffffff'
    c.fillStyle='#fff'
    c.fillRect(0,line-1,w,2)
    c.shadowBlur=0
    c.textAlign='center'
    c.textBaseline='middle'
    const nh=Math.min(34,Math.max(14,line*.06),.74*line*this.gap/span)
    const nw=Math.min(column*.88,162)
    if (!this.caps || this.capHeight!==nh) {
      this.capHeight=nh
      this.caps=this.colors.map(color=>keycap(nw,nh,color))
    }
    for (const note of plan.notes) {
      if (note.time>t+span+.12) break
      if (note.pass<s.first || judge.results.has(note)) continue
      const y=yFor(note.time)
      if (y>h+nh || y< -nh || idle && y<nh/2) continue
      const x=(note.lane+.5)*column,color=this.colors[note.lane]
      const tail=Math.min(nh*2.1,note.duration*.35*line/span)
      const trail=c.createLinearGradient(0,y-tail-nh/2,0,y)
      trail.addColorStop(0,color+'00')
      trail.addColorStop(1,color+'73')
      c.fillStyle=trail
      c.fillRect(x-nw*.4,y-tail-nh/2,nw*.8,tail+nh/2)
      c.drawImage(this.caps[note.lane],x-nw/2-12,y-nh/2-12,nw+24,nh+24)
      c.fillStyle='#151733'
      if (note.stroke) {
        c.font='bold '+Math.min(16,nh*.82)+'px sans-serif'
        c.fillText(note.stroke,x,y+1)
      } else {
        rounded(c,x-nw*.17,y-2,nw*.34,3,1.5)
        c.fill()
      }
    }
    if (idle) return
    this.effects=this.effects.filter(e=>time-e.time<.27)
    for (const effect of this.effects) {
      const u=Math.max(0,(time-effect.time)/.27),x=(effect.lane+.5)*column
      const bad=['miss','extra'].includes(effect.kind)
      const color=bad?'#ff675d':this.colors[effect.lane]
      c.globalAlpha=1-u
      c.fillStyle=color+'60'
      c.fillRect(x-column/2,0,column,h)
      c.fillStyle='#fff'
      c.fillRect(x-column*.46,line-2,column*.92,4)
      if (motion && !bad) for (let i=0;i<9;i++) {
        const angle=Math.PI*(.06+.11*i)
        const r=(.25+u)*(i%2?41:60)
        c.fillStyle=i%2?color:'white'
        c.fillRect(x+Math.cos(angle)*r,line-r*Math.sin(angle),3.5,3.5)
      }
      c.globalAlpha=1
    }
  }
}
