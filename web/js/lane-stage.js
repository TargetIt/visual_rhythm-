import { laneKeys } from './lane-session.js'

const $=id=>document.getElementById(id)
const cool=['#55e8df','#a99bff','#ffac7d','#ff80b3']
const warm=['#ffd269','#ff9472','#89e4d5','#e0b1ff']
const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches

function rounded(ctx,x,y,w,h,r) {
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(x,y,w,h,r)
  else ctx.rect(x,y,w,h)
}

// Paint the backdrop on resize only. Perspective is deliberately confined
// to the scenery: each column stays directly above its button.
function sky(w,h,desert) {
  const image=document.createElement('canvas')
  image.width=w*2
  image.height=h*2
  const c=image.getContext('2d')
  c.scale(2,2)
  const wash=c.createLinearGradient(0,0,0,h)
  const colors=desert?['#24192d','#61333c','#ad5643','#452335']:['#10132f','#23255a','#4b4a91','#151639']
  ;[0,.44,.72,1].forEach((stop,i)=>wash.addColorStop(stop,colors[i]))
  c.fillStyle=wash
  c.fillRect(0,0,w,h)
  for (let i=0;i<80;i++) {
    c.fillStyle=i%4?'#ffffff40':'#fff9cc95'
    const x=(Math.sin(i*31.49)*4567%1+1)%1*w,y=(i*53.25%79)/100*h
    c.fillRect(x,y,i%4?1:1.7,i%4?1:1.7)
  }
  const sunX=w*.776,sunY=h*.55,r=Math.min(w*.083,h*.122)
  const halo=c.createRadialGradient(sunX,sunY,0,sunX,sunY,r*2.8)
  halo.addColorStop(0,desert?'#ffbd7399':'#ccb6ff88')
  halo.addColorStop(1,'#ffffff00')
  c.fillStyle=halo
  c.fillRect(0,0,w,h)
  c.beginPath()
  c.arc(sunX,sunY,r,0,Math.PI*2)
  c.fillStyle=desert?'#ffd38db0':'#dfdcff66'
  c.fill()
  const ridges=[
    [52,48,60,54,64,59,64,71,68,57,62,52,43],
    [62,66,73,69,72,74,79,76,73,71,66,62,57],
    [66,73,75,80,83,86,85,83,82,78,78,69,66]
  ]
  const shade=desert?['#753445','#4c2638','#291c30']:['#34305f','#262450','#141733']
  ridges.forEach((line,i)=>{
    c.beginPath()
    c.moveTo(0,h)
    line.forEach((v,j)=>c.lineTo(w*j/(line.length-1),v*h/100))
    c.lineTo(w,h)
    c.fillStyle=shade[i]
    c.fill()
  })
  return image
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
    this.desert=document.body.classList.contains('shanbei')
    const palette=this.desert?warm:cool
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
    this.backdrop=sky(w,h,this.desert)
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
    const width=plan.width, column=w/width, line=h-Math.min(25,h*.105)
    const pulse=score.beats[0].duration
    const pass=idle?0:Math.max(s.first,Math.min(s.phases.length-1,Math.floor(time/score.duration)))
    const lead=Math.max(1.1,Math.min(2.3,pulse*3.4))
    const desired=idle?Math.max(lead,Math.min(score.duration*1.14,pulse*4.5)):lead
    // Keep a gap between consecutive sixteenths even on short screens.
    const span=Math.min(desired,Math.max(.75,line*this.gap/17))
    const t=idle?(plan.notes[0]?.time||0)-span*.15:time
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
    $('fall-progress').firstElementChild.style.transform='scaleX('+Math.min(1,Math.max(0,time/s.duration))+')'
    c.drawImage(this.backdrop,0,0,w,h)
    c.fillStyle='#ffffff26'
    for (let i=1;i<width;i++) c.fillRect(Math.round(i*column),0,1,h)
    for (let lane=0;lane<width;lane++) {
      const x=column*lane,color=this.colors[lane]
      const glow=c.createLinearGradient(0,0,0,h)
      glow.addColorStop(0,color+'0a')
      glow.addColorStop(.7,color+'13')
      glow.addColorStop(1,color+'35')
      c.fillStyle=glow
      c.fillRect(x,0,column,h)
    }
    // Quarter or dotted-quarter grid, including the count-in and pass seams.
    for (let n=Math.ceil((t-.001)/pulse);n*pulse<t+span;n++) {
      const strong=n>=0 && score.beats[n%score.beats.length].accent
      c.fillStyle=strong?'#ffffff55':'#ffffff24'
      c.fillRect(0,Math.round(yFor(n*pulse)),w,strong?1.6:1)
    }
    c.fillStyle='#ffffff1c'
    c.fillRect(0,line-8,w,16)
    c.shadowBlur=7
    c.shadowColor='#ffffff'
    c.fillStyle='#fff'
    c.fillRect(0,line-1,w,2)
    c.shadowBlur=0
    c.textAlign='center'
    c.textBaseline='middle'
    const nh=Math.min(27,Math.max(13,line*.09),.74*line*this.gap/span)
    const nw=Math.min(column*.77,115)
    for (const note of plan.notes) {
      if (note.time>t+span+.12) break
      if (note.pass<s.first || judge.results.has(note)) continue
      const y=yFor(note.time)
      if (y>h+nh || y< -nh) continue
      const x=(note.lane+.5)*column,color=this.colors[note.lane]
      const tail=Math.min(nh*2.1,note.duration*.35*line/span)
      const trail=c.createLinearGradient(0,y-tail-nh/2,0,y)
      trail.addColorStop(0,color+'00')
      trail.addColorStop(1,color+'73')
      c.fillStyle=trail
      c.fillRect(x-nw*.4,y-tail-nh/2,nw*.8,tail+nh/2)
      c.shadowColor=color+'99'
      c.shadowBlur=7
      c.fillStyle=color
      rounded(c,x-nw/2,y-nh/2,nw,nh,nh*.34)
      c.fill()
      c.shadowBlur=0
      c.fillStyle='#ffffffa8'
      rounded(c,x-nw/2+5,y-nh/2+1,nw-10,2,1)
      c.fill()
      c.fillStyle='#242035'
      if (note.stroke) {
        c.font='bold '+Math.min(16,nh*.82)+'px sans-serif'
        c.fillText(note.stroke,x,y+1)
      } else {
        rounded(c,x-nw*.16,y-1.6,nw*.32,3.2,1.6)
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
