export const colors = ['#65ffdb','#b996ff','#ffda86','#ff8fa3']
export const keys = ['A','S','D','F']
export const voices = ['底鼓','军鼓','闭镲','通鼓']
const approach = 1.24
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

// y is recalculated from the scheduled hit time on every frame, even after a resize.
export class Stage {
  constructor() {
    this.canvas = document.getElementById('lanes')
    this.ctx = this.canvas.getContext('2d')
    this.pads = document.getElementById('pads')
    this.effects = []
    this.lastCombo = 0
    this.pads.replaceChildren(...keys.map((key, lane) => {
      const button = document.createElement('button')
      button.style.setProperty('--lane', colors[lane])
      button.innerHTML = `<b>${key}</b><small>${voices[lane]}</small>`
      button.dataset.lane = lane
      return button
    }))
    this.resize()
  }

  resize() {
    const {canvas, ctx} = this
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.w = canvas.clientWidth
    this.h = canvas.clientHeight
    this.line = this.h * .89
    this.col = this.w / 4
    canvas.width = this.w * dpr
    canvas.height = this.h * dpr
    ctx.scale(dpr, dpr)
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    this.glows = colors.map(color => {
      const grad = ctx.createLinearGradient(0,0,0,this.line)
      grad.addColorStop(0,color+'04')
      grad.addColorStop(.82,color+'20')
      grad.addColorStop(1,color+'54')
      return grad
    })
  }

  flash(lane, state, time) {
    this.effects.push({ lane, state, time })
    if (state === 'perfect' || state === 'good') this.lastCombo = time
    if (state !== 'miss') {
      const pad = this.pads.children[lane]
      pad.classList.add('struck')
      clearTimeout(pad.timer)
      pad.timer = setTimeout(() => pad.classList.remove('struck'), 95)
    }
  }

  draw(round, chart, t, hold) {
    const {ctx, w, h, col, line} = this
    ctx.clearRect(0,0,w,h)
    ctx.globalAlpha = .19
    const sky = document.getElementById('sky')
    const cityHeight = Math.min(w*.5, h*.55)
    ctx.drawImage(sky, 0, 0, w, cityHeight)
    ctx.globalAlpha = 1
    for (let lane = 0; lane < 4; lane++) {
      ctx.fillStyle = this.glows[lane]
      ctx.fillRect(lane*col + 1,0,col-2,line)
    }
    const yFor = time => line - (time - t) * line / approach
    for (let i = Math.max(0, Math.ceil(t / chart.beat)); i * chart.beat < Math.min(chart.duration, t + approach); i++) {
      ctx.fillStyle = i % 4 ? '#b4ccff20' : '#b4ccff44'
      ctx.fillRect(0, yFor(i * chart.beat),w,1)
    }
    ctx.fillStyle = '#d4d4ff09'
    ctx.fillRect(0, yFor(t+.1),w,2*.1*line/approach)
    ctx.shadowColor = '#e4fff7'
    ctx.shadowBlur = 8
    ctx.fillStyle = '#fff'
    ctx.fillRect(0,line-1,w,3)
    ctx.shadowBlur = 0
    if (round.stats.combo >= 2) {
      const pulse = reduceMotion ? 1 : 1+.15*Math.max(0, 1-(t-this.lastCombo)*8)
      const size = Math.min(w*.16,h*.16) * pulse
      ctx.font = 'italic 900 '+size+'px Arial'
      ctx.fillStyle = '#ffffffdf'
      ctx.fillText(round.stats.combo,w/2,h*.28)
      ctx.font = 'bold 14px monospace'
      ctx.fillStyle = colors[0]
      ctx.fillText('C O M B O',w/2,h*.28+21)
    }
    const thick = Math.min(20,Math.max(8,h*.031))
    for (const note of round.notes) {
      if (note.time > t+approach+.08) break
      if (note.state !== 'pending') continue
      const y = yFor(note.time)
      const x = (note.lane+.5) * col
      const width = col*(note.strong ? .84 : .69)
      ctx.fillStyle = colors[note.lane]
      ctx.shadowColor = ctx.fillStyle
      ctx.shadowBlur = 9
      ctx.fillRect(x-width/2, y-thick/2,width,thick)
      ctx.shadowBlur = 0
      ctx.fillStyle = '#ffffffcf'
      ctx.fillRect(x-width/2,y-thick/2,width,3)
      ctx.fillStyle = '#0a103445'
      ctx.fillRect(x-width/2,y+thick/2-3,width,3)
      if (!note.strong) ctx.fillRect(x-width/2+4,y-1,width-8,2)
    }
    this.effects = this.effects.filter(f => t-f.time < .35)
    for (const effect of this.effects) this.drawEffect(effect,t-effect.time)
    if (t < 0 || hold > 0) {
      const count = Math.ceil((hold > 0 ? hold : -t)/chart.beat - .0001)
      const y = h*.38
      ctx.fillStyle = '#09091bd9'
      ctx.fillRect(0,y-46,w,92)
      ctx.fillStyle = colors[0]
      ctx.font = 'italic 900 46px Arial'
      ctx.fillText(Math.min(hold > 0 ? 2 : 4,Math.max(1, count)),w/2,y+4)
      ctx.font = 'bold 14px sans-serif'
      ctx.fillStyle = '#fff'
      ctx.fillText(hold > 0 ? '准备继续' : '音符到白线时，轻点对应轨道',w/2,y+30)
    }
  }

  drawEffect({lane,state},age) {
    const {ctx, col, line} = this
    const x = col*(lane+.5)
    const t = age/.35
    const color = state === 'miss' ? colors[3] : state === 'good' ? colors[2] : colors[lane]
    ctx.globalAlpha = Math.max(0,1-t*t)
    if (state !== 'miss') {
      ctx.fillStyle = color+'2b'
      ctx.fillRect(lane*col,0,col,line)
      if (state && !reduceMotion) {
        ctx.fillStyle = color
        for (let j = 0; j < 12; j++) {
          const a = Math.PI*2*j/12
          const r = (12+t*63)*(1+(j%3)*.25)
          ctx.fillRect(x+Math.cos(a)*r,line+Math.sin(a)*r-t*22,4,4)
        }
      }
    }
    if (state) {
      ctx.fillStyle = color
      ctx.font = 'italic 900 '+Math.min(20,col*.18)+'px Arial'
      const y = line - 35 - (reduceMotion ? 0 : 42*t)
      ctx.strokeStyle = '#070821'
      ctx.lineWidth = 4
      ctx.strokeText(state.toUpperCase(),x,y)
      ctx.fillText(state.toUpperCase(),x,y)
    }
    ctx.globalAlpha = 1
  }
}
