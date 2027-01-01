const paths = {
  playlist: 'M3 5h17M3 10h9M3 15h6M17 18V9l5-1M17 18c0 3.7-6 4.2-6 .8 0-3 6-4 6-.8Z',
  fall: 'M3 20h18M5 3v7m-2-2 2 2 2-2M12 6v10m-2-2 2 2 2-2M19 3v7m-2-2 2 2 2-2',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  down: 'M6 9l6 6 6-6',
  repeat: 'M18 2l3 3-3 3m3-3H8a5 5 0 0 0-5 5m3 12-3-3 3-3m-3 3h13a5 5 0 0 0 5-5',
  history: 'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2',
  console: 'M8 5h8c3 0 4 2 5 6l1 5c.7 4-3 5-5 2l-2-2H9l-2 2c-2 3-5.7 2-5-2l1-5c1-4 2-6 5-6ZM6 11h4m-2-2v4m7-1h.1M18 10h.1',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  bulb: 'M9 18c0-3-4-4-4-9a7 7 0 0 1 14 0c0 5-4 6-4 9zM10 22h4',
  finger: 'M8.5 10V5a2 2 0 0 1 4 0v7-3a2 2 0 0 1 4 0v3-1a1.8 1.8 0 0 1 3.6 0v5q0 6-6 6h-2a6 6 0 0 1-5-2.7L3 14a1.8 1.8 0 0 1 2.5-2.5l3 2.5v-4M4 4 2 3m2 5H1M16 4l2-2',
  target: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  gamepad: 'M5 5h14v2h2v3h2v9h-5v-2h-2v-2H8v2H6v2H1v-9h2V7h2zm1 3v2H4v2h2v2h2v-2h2v-2H8V8zm9 3v2h2v-2zm3-3v2h2V8z',
  play: 'M6 4q0-2 2-1l13 8q1.5 1 0 2L8 21q-2 1-2-1z',
  pause: 'M5 4h5v16H5zm9 0h5v16h-5z',
  stop: 'M5 4h14l1 1v14l-1 1H5l-1-1V5Z',
  alien: 'M5 3h2v2H5zm12 0h2v2h-2zM7 5h2v2H7zm8 0h2v2h-2zM5 7h14v2h2v2h2v7h-2v-5h-2v5H5v-5H3v5H1v-7h2V9h2zm2 4v3h3v-3zm7 0v3h3v-3zM5 19h4v2H5zm10 0h4v2h-4z',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2.2c-1.3 1-2 1.1-2 2.8m0 3h.01',
  cup: 'M6 3h12v6a6 6 0 0 1-12 0zm0 2H2v2a5 5 0 0 0 5 5m11-7h4v2a5 5 0 0 1-5 5m-5 3v5m-4 1h8',
  gear: 'M10 2h4l.7 2.6 2.1 1.2 2.7-.6 2 3.5-1.9 2v2.6l1.9 2-2 3.5-2.7-.6-2.1 1.2L14 22h-4l-.7-2.6-2.1-1.2-2.7.6-2-3.5 1.9-2v-2.6l-1.9-2 2-3.5 2.7.6 2.1-1.2ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  wave: 'M2 10v4m5-8v12m5-16v20m5-15v10m5-8v6',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  sliders: 'M3 6h3m4 0h11M3 12h11m4 0h3M3 18h4m4 0h10M10 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0m8 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0m-7 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  undo: 'M3 4v6h6m-6 0a9 9 0 1 1 2 8',
  drum: 'M3 10a9 3 0 1 0 18 0 9 3 0 1 0-18 0m0 0v8a9 3 0 0 0 18 0v-8M7 13v6m10-6v6M3 2l7 6m11-6-7 6',
  bolt: 'M14 2 3 14h8l-1 8 11-13h-8z',
  headphones: 'M3 17v-5a9 9 0 0 1 18 0v5M3 14a2 2 0 0 1 2-2h3v9H5a2 2 0 0 1-2-2zm18 0a2 2 0 0 0-2-2h-3v9h3a2 2 0 0 0 2-2z',
  x: 'M6 6l12 12m0-12L6 18',
  check: 'M5 12l4.5 4.5L19 7',
  edit: 'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
}
export function icon(name) {
  const solid = ['gamepad', 'play', 'pause', 'stop', 'alien'].includes(name)
  const style = solid ? 'fill="currentColor" fill-rule="evenodd"' :
    'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
  return `<svg viewBox="0 0 24 24" aria-hidden="true" ${style}><path d="${paths[name]}"/></svg>`
}
export function initIcons() {
  for (const i of document.querySelectorAll('[data-icon]')) i.outerHTML = icon(i.dataset.icon)
}
