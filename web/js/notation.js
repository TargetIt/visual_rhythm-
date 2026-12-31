// One coordinate system for the number row, time cells, note heads and beams.
// Keep each pulse equally wide even when it has four separate attacks.
const W = 128
const abs = Math.abs
const id = e => `${e.hand}-${e.index}`

export function syllable(e, score) {
  if (e.rest) return 'Shh'
  const compound = score.bars[e.bar].meter === '6/8'
  if (e.value >= 8) return 'To'
  if (e.value >= 4) return 'Ta'
  if (e.value === 2 || compound) return 'Ti'
  const unit = Math.round((e.time - score.bars[e.bar].time) / e.duration)
  return unit % 2 ? 'Ki' : 'Ti'
}

function caption(e, score) {
  if (e.stroke) return e.stroke
  if (e.rest) return 'Shh'
  if (score.bars[e.bar].meter === '6/8') return e.value === 12 ? 'To – e' : syllable(e, score)
  return ({ 6: 'Ta-i', 8: 'To – e', 12: 'To – e – o', 16: 'To' })[e.value] || syllable(e, score)
}

function rest(length) {
  if (length >= 8) return `<path d="M-22 50h44" stroke="currentColor" stroke-width="2"/><rect x="-14" y="${length === 16 ? 50 : 40}" width="28" height="10"/>`
  if (length >= 4) return '<path d="M-9 21L9 43Q-1 52 10 64Q-10 56 1 82Q-15 71-11 60Q-8 54 2 58L-12 44Q0 35-9 21Z"/>'
  return `<path d="M-10 31Q-7 45 10 33L-3 74" fill="none" stroke="currentColor" stroke-width="3.5"/><circle cx="-7" cy="34" r="6"/>${length === 1 ? '<path d="M-14 46Q-9 59 5 47" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="-11" cy="49" r="6"/>' : ''}`
}

function symbol(note, joined) {
  const length = abs(note.value)
  const dot = [6,12].includes(length) ? '<circle cx="20" cy="64" r="3.4"/>' : ''
  if (note.rest) return rest(length) + dot
  let shape = length >= 8
    ? '<path fill-rule="evenodd" transform="rotate(-22 0 69)" d="M-14 69a14 10 0 1 0 28 0 14 10 0 1 0-28 0M-10 70a10 5 0 1 0 20-2 10 5 0 1 0-20 2"/>'
    : '<ellipse rx="12.5" ry="9" cy="69" transform="rotate(-22 0 69)"/>'
  if (length < 16) shape += '<path d="M10.4 68V20" stroke="currentColor" stroke-width="3.5"/>'
  if (length <= 2 && !joined) {
    shape += '<path d="M9 19h3c0 14 24 18 10 43 5-21-8-21-13-26Z"/>'
    if (length === 1) shape += '<path d="M10 33q23 16 9 36 7-18-9-23Z"/>'
  }
  return shape + dot
}

function lineArt(score, bar, hand, count, color, words) {
  const width = count * W
  const compound = bar.meter === '6/8'
  const cell = compound ? 6 : 4
  const notes = score.events.filter(e => e.bar === bar.index && e.hand === hand)
  let pos = 0
  const entries = notes.map(e => {
    const start = pos, span = abs(e.value)
    pos += span
    // A sustained note belongs at its onset, not over the next beat boundary.
    const head = Math.min(span,cell-(start%cell))
    return {e, start, span, beat: Math.floor(start/cell), x: (start + head/2)*W/cell}
  })
  let backgrounds = '', ink = ''
  for (let b=0; b<count; b++) {
    const inBeat = entries.filter(e => e.start < (b+1)*cell && e.start+e.span > b*cell)
    const fastest = Math.min(...inBeat.map(e=>e.span))
    const tone = inBeat.every(n=>n.e.rest) ? 'silent' : fastest === 1 ? 'sixteenth'
      : fastest === 2 ? 'eighth' : fastest > 4 ? 'long' : 'quarter'
    const x = W*b
    backgrounds += `<rect class="cell ${color ? tone : ''}" data-cell="${b}" x="${x+4}" y="3" width="120" height="120" rx="15"/>`
    if (compound) backgrounds += [1,2].map(s=>`<path class="division" d="M${x+W*s/3} 7v111"/>`).join('')
  }
  const join = (a,b) => a && b && a.beat === b.beat && a.span <= 2 && b.span <= 2 && !a.e.rest && !b.e.rest
  entries.forEach((n,i) => {
    const {e,x,span} = n, left = entries[i-1], right = entries[i+1]
    const before = join(left,n), after = join(n,right)
    const text = caption(e,score)
    const width = (n.start+span)*W/cell-x
    ink += `<g data-note="${id(e)}" transform="translate(${x} ${words ? 0 : 12})">${symbol(e, before||after)}`
    if (after) ink += `<rect x="9" y="19" width="${right.x-x+3}" height="8"/>`
    if (span === 1 && !e.rest && (before||after)) {
      if (after && right.span === 1) ink += `<rect x="9" y="32" width="${right.x-x+3}" height="7"/>`
      else if (!(before && left.span === 1)) ink += `<rect x="${before ? -5 : 9}" y="32" width="17" height="7"/>`
    }
    if (width>77 && !e.rest) ink += `<path class="hold" d="M29 69H${width-19}"/>`
    if (words) ink += `<text y="108" font-size="${span <= 2 ? 18 : 21}">${text}</text>`
    ink += '</g>'
  })
  if (compound) {
    for(let i=0;i<6;i++) backgrounds+=`<rect class="sub" data-sub="${i}" x="${(i+.5)*W/3-12}" y="8" height="4" rx="2" width="24"/>`
  }
  const label = notes.map(e=>caption(e,score)).join(' ')
  return `<svg class="staff" role="img" aria-label="${label}" viewBox="0 0 ${width} 126">${backgrounds}${ink}</svg>`
}

export function notation(score, barIndex, {color=true, words=true, hand=-1}={}) {
  const bar = score.bars[barIndex]
  const count = score.beats.filter(b=>b.bar===barIndex).length
  const dual = score.events.some(e=>e.hand===1)
  const digits = Array.from({length:count},(_,i)=>`<span data-beat="${i}"><b>${i+1}</b>${bar.meter==='6/8' ? '<small>&amp;</small><small>a</small>' : ''}</span>`).join('')
  const lines = (dual ? [0,1] : [0]).map(h=>`
    <div class="staff-line${hand>=0 && hand!==h ? ' muted-hand' : ''}">
      ${dual ? `<strong>${h ? '右' : '左'}</strong>` : ''}
      ${lineArt(score,bar,h,count,color,words)}
    </div>`).join('')
  return `<div data-pulses="${count}" class="sheet ${dual?'dual':''}"><div class="digits">${digits}</div>${lines}</div>`
}

export function highlight(node, beat, notes, sub=-1) {
  node.querySelectorAll('[data-sub]').forEach(el=>el.classList.toggle('lit',+el.dataset.sub===sub))
  const active = new Set(notes.map(id))
  node.querySelectorAll('[data-note]').forEach(el=>el.classList.toggle('lit',active.has(el.dataset.note)))
  node.querySelectorAll('[data-beat],[data-cell]').forEach(el=>{
    el.classList.toggle('lit',+(el.dataset.beat ?? el.dataset.cell)===beat)
  })
}
