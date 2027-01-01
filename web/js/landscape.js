// Baked into a single bitmap on resize. Keep the stars and skyline in place
// when the player changes groups or rotates the phone back to portrait.
export function paintLandscape(node) {
  let lastKey
  function paint() {
    const w=node.clientWidth,h=node.clientHeight
    const warm=document.body.classList.contains('shanbei')
    const key=[w,h,warm].join('/')
    if (key===lastKey || !w || !h) return
    lastKey=key
    node.replaceChildren(sky(w,h,warm))
  }
  new ResizeObserver(paint).observe(node)
  return paint
}

function sky(w,h,desert) {
  const image=document.createElement('canvas')
  image.width=w*2
  image.height=h*2
  const c=image.getContext('2d')
  c.scale(2,2)
  const unit=Math.max(1,Math.min(w,h))
  let seed=81
  const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296)
  function gradient(top,bottom,stops) {
    const fill=c.createLinearGradient(0,top,0,bottom)
    for (const [offset,color] of stops) fill.addColorStop(offset,color)
    return fill
  }
  function polygon(fill,points) {
    c.beginPath()
    for (const [x,y] of points) c.lineTo(x,y)
    c.fillStyle=fill
    c.fill()
  }
  function glow(x,y,r,color) {
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color)
    g.addColorStop(1,color.slice(0,7)+'00')
    c.fillStyle=g
    c.fillRect(x-r,y-r,2*r,2*r)
  }
  c.fillStyle=gradient(0,h,desert?
    [[0,'#130e27'],[.3,'#352048'],[.51,'#904262'],[.63,'#e78257'],[1,'#160f29']]:
    [[0,'#090e25'],[.26,'#161947'],[.49,'#403582'],[.63,'#9167b9'],[1,'#0b122c']])
  c.fillRect(0,0,w,h)
  glow(0,.42*h,.46*h,desert?'#af347646':'#287dea67')
  glow(w,.35*h,.39*h,desert?'#f54d683b':'#9e3ff760')
  for (let i=0;i<w*h/1340;i++) {
    const x=random()*w,y=random()*h*.57,s=random()
    c.fillStyle=s>.94?'#ffecb7c9':'#ffffff67'
    c.fillRect(x,y,s+.4,s+.4)
    if (s>.96) {
      glow(x,y,7,'#d5d5ff66')
      polygon('#fff4cfbe',[[x,y-4],[x+.7,y-.7],[x+3,y],[x+.7,y+.7],[x,y+4],[x-.7,y+.7],[x-3,y],[x-.7,y-.7]])
    }
  }
  if (!desert) for (const [u,v,k] of [[.14,.38,.19],[.36,.19,.07],[.79,.26,.13]]) {
    const x=w*u,y=h*v,d=k*unit
    polygon(gradient(y-d*.48,y,[[0,'#8cf8ff00'],[1,'#b9edff99']]),[[x+d,y-d*.48],[x,y+1],[x,y-.8]])
    glow(x,y,5,'#97dfff88')
  }

  // The far half of the ring passes behind the planet.
  const r=unit*.084
  c.save()
  c.translate(w*.82,h*.464)
  glow(0,0,r*3.4,desert?'#ffb4638a':'#dc90ff87')
  c.rotate(-.39)
  function ring(start) {
    c.beginPath()
    c.ellipse(0,0,r*1.82,r*.23,0,start,start+Math.PI)
    c.ellipse(0,0,r*1.82,r*.34,0,start+Math.PI,start,true)
    c.fillStyle='#f1c6ff91'
    c.fill()
  }
  if (!desert) ring(Math.PI)
  c.beginPath()
  c.arc(0,0,r,0,2*Math.PI)
  c.fillStyle=gradient(-r,r,desert?[[0,'#ffdeb0'],[1,'#f88257']]:
    [[0,'#d6c1ff'],[.3,'#987ee8'],[.62,'#674ac7'],[1,'#36235f']])
  c.fill()
  if (!desert) ring(0)
  c.restore()
  for (let i=0;i<20;i++) {
    const x=random()*w,y=(.49+random()*.12)*h,d=(.05+random()*.25)*unit
    polygon(desert?'#ffc59338':'#ecbaff1f',[[x-d,y],[x-d*.27,y-d*.035],[x+d*.63,y],[x,y+1]])
  }

  // Build the valley in overlapping planes, leaving the horizon clear
  // through the middle of the board.
  seed=1524
  function hills(base,color,step) {
    const points=[[0,h]]
    for (let i=0;i<=step;i++) {
      const u=i/step,y=(base+.1*Math.sin(u*Math.PI)-random()*.055)*h
      if (desert && i) points.push([u*w-.38*w/step,y])
      points.push([u*w,y])
    }
    polygon(color,[...points,[w,h]])
  }
  hills(.565,desert?'#93425b':'#593e95',24)
  hills(.61,desert?'#6f354d':'#392f77',18)

  if (desert) {
    // The pagoda shares the same ridge all the way down to its foot.
    const x=.14*w,y=.627*h
    polygon('#49233d',[[0,.654*h],[x*.5,.641*h],[x-.036*unit,y],[x+.031*unit,y],
      [.27*w,.649*h],[.31*w,.678*h],[.34*w,.684*h],[.44*w,.755*h],[.44*w,h],[0,h]])
    for (const [u,v,a] of [[.52,.48,.011],[.56,.46,.015],[.61,.47,.009]]) {
      const size=a*unit,x=u*w,y=v*h
      polygon('#632343',[[x-size,y],[x-size*.3,y],[x,y+size*.23],[x+size*.55,y-size*.46],
        [x+size,y-size*.48],[x,y+size*.7]])
    }
    c.fillStyle='#391e38'
    c.fillRect(x-1,y-unit*.15,2,unit*.15)
    for (let i=0;i<8;i++) {
      const top=y-(i+1)*unit*.017,a=unit*(.029-i*.0025)
      c.fillRect(x-a*.74,top,a*1.48,unit*.018)
      polygon('#391e38',[[x-a,top-1],[x-a*.65,top],[x,top-unit*.011],[x+a*.65,top],
        [x+a,top-1],[x+a*.86,top+1],[x-a*.86,top+1]])
      if (i%2) {
        c.fillStyle='#ffa75a'
        c.fillRect(x-1,top+2,2,unit*.007)
        c.fillStyle='#391e38'
      }
    }
    hills(.663,'#49233d',12)
    for (let i=0;i<19;i++) {
      const x=random()*w,y=(.683+.094*Math.sin(x*Math.PI/w)+random()*.02)*h
      const size=unit*.005
      c.fillStyle='#ffa65b87'
      c.fillRect(x,y,size,size*1.4)
      c.fillRect(x+size*2,y,size,size*1.4)
    }
    hills(.742,'#301a36',16)
  } else {
    for (let layer=0;layer<3;layer++) {
      const gap=unit*(.026+.014*layer)
      const shade=['#302d66','#1b204f','#111537'][layer]
      for (let x=0;x<w;) {
        const width=(.5+random())*gap
        const y=(.634+layer*.064+.09*Math.sin(Math.PI*x/w)-random()*.115)*h
        c.fillStyle=shade
        c.fillRect(x,y,width+1,h-y)
        c.fillRect(x+.2*width,y-.17*width,.6*width,width)
        if (random()<.25) {
          c.fillRect(x+width*.5,y-width,1,width)
          c.fillStyle='#ff95d1'
          c.fillRect(x+width*.5,y-width,1.5,1.5)
        }
        c.fillStyle=random()<.5?'#9ba3ff75':'#eb95e86b'
        for (let j=3;j<unit*.13;j+=5) {
          for (let i=2;i<width-2;i+=4) {
            if (random()<.3) c.fillRect(x+i,y+j,1.7,1.3)
          }
        }
        if (layer===1 && width>unit*.044 && random()>.62) {
          polygon('#617ed7a1',[[x,y],[x+width,y],[x+width,y+2],[x+2,y+2],[x,y+unit*.1]])
        }
        x+=width
      }
    }
  }
  c.fillStyle=gradient(.68*h,.91*h,[[0,'#0b122c00'],[1,desert?'#1a1029':'#0b122c']])
  c.fillRect(0,.68*h,w,h*.32)
  return image
}
