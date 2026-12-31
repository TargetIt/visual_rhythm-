// Six original 48-pixel record sleeves. All shapes snap to the pixel grid.
export function drawCover(canvas, id) {
  canvas.width = canvas.height = 48;
  const ctx = canvas.getContext('2d');
  const ink = '#141034', white = '#faffee';
  function box(color, x, y, w = 1, h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }
  function ramp(...colors) {
    const g = ctx.createLinearGradient(0, 0, 0, 48);
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
    return g;
  }
  function disc(color, cx, cy, r) {
    for (let i = -r; i <= r; i++) {
      const half = Math.round(Math.sqrt(r * r - i * i));
      box(color, cx - half, cy + i, 2 * half + 1);
    }
  }
  function stroke(color, width, ...path) {
    for (let i = 2; i < path.length; i += 2) {
      const x = path[i - 2], y = path[i - 1];
      const dx = path[i] - x, dy = path[i + 1] - y;
      const len = Math.max(Math.abs(dx), Math.abs(dy), 1);
      for (let j = 0; j <= len; j++) box(color, x + dx * j / len, y + dy * j / len, width, width);
    }
  }
  function star(x, y, color = white) {
    box(color, x - 1, y, 3);
    box(color, x, y - 2, 1, 5);
    box(white, x, y);
  }

  if (id === 'basic') {
    box(ramp('#10356d','#0eb49f','#8affc6','#413276'), 0, 0, 48, 48);
    star(7, 11);
    star(16, 5, '#b8fff3');
    star(41, 8, '#91fff3');
    disc('#62ffcf77', 26, 18, 14);
    disc('#81ffd7', 26, 18, 12);
    disc('#d4ffe0', 26, 18, 11);
    box('#ffffff', 17, 15, 3, 3);
    box('#9dfbce', 30, 21, 4, 2);
    box('#9dfbce', 27, 23, 4, 2);
    box('#75f5d8', 8, 22, 11);
    box('#75f5d8', 34, 17, 10);
    for (let i = 0; i < 12; i++) {
      const y = 31 - i * 11 % 7;
      box('#265e82', i * 4, y, 4, 17);
      box('#2ebda6', i * 4, y, 1, 17);
    }
    for (const [x, y, w] of [[0,21,6],[7,29,4],[12,24,6],[19,34,7],[27,31,5],[33,21,7],[41,27,7]]) {
      box(ink, x, y, w, 48 - y);
      box(ink, x + 1, y - 2, w - 2, 2);
      box(ink, x + 2, y - 6, 1, 5);
      box('#ff84a6', x + 2, y - 6);
      for (let j = y + 2; j < 46; j += 3) {
        box(j % 2 ? '#48efd3' : '#7258b9', x + 1, j, 2);
        if (w >= 6) box(j % 4 ? '#62b1de' : '#ff819c', x + 4, j, 1, 2);
      }
    }
  } else if (id === 'eighth') {
    box(ramp('#7e287d','#fa5981','#ff985a','#ff5a80'), 0, 0, 48, 48);
    disc('#ffca70', 19, 23, 14);
    disc('#fff09e', 19, 23, 13);
    for (const [x,y,w] of [[0,8,14],[0,16,11],[25,19,15],[5,24,26],[0,27,35]])
      box('#ff9170', x, y, w);
    box(ramp('#e4817f','#f78574','#952e72'), 0, 30, 48, 18);
    for (let i = 0; i < 16; i += 2) {
      box('#ffbb77', i * 11 % 23, 30 + i, 9);
      box('#fff09e', 12 + i * 7 % 8, 30 + i, 10 - Math.floor(i / 3));
    }
    stroke(ink, 3, 42,45, 36,30, 34,15);
    stroke(ink, 2, 33,15, 28,11, 24,11, 20,14);
    stroke(ink, 2, 34,15, 31,8, 26,5);
    stroke(ink, 2, 34,15, 37,8, 42,6);
    stroke(ink, 2, 34,15, 40,12, 45,12, 49,16);
    stroke(ink, 3, 33,15, 40,17, 42,21);
    stroke(ink, 3, 33,15, 27,17, 24,22);
    stroke(ink, 2, 34,16, 31,22, 31,26);
    for (let i = 0; i < 4; i++) {
      box(ink, 26 + i * 2, 19 - i, 1, 3);
      box(ink, 36 + i * 2, 18 + i, 1, 3);
      box(ink, 38 + i * 2, 13, 1, 3);
    }
    stroke(ink, 2, 0,40, 3,31, 8,25);
    stroke(ink, 2, 0,25, 4,23, 8,25, 10,30);
    stroke(ink, 2, 7,25, 10,23, 14,24);
    stroke(ink, 2, 7,25, 11,27, 13,30);
    stroke(ink, 8, -2,36, 18,45, 34,40, 46,36);
  } else if (id === 'sixteenth') {
    box(ramp('#2a186b','#9756ec','#f29ecc','#33246a'), 0, 0, 48, 48);
    for (let i = 0; i < 14; i++) {
      const x = i * 17 % 48, y = i * 7 % 32;
      stroke(i % 2 ? '#ffa0da' : '#b194ff', 1, x,y, x+18,y-5);
    }
    star(10, 9);
    stroke('#251158', 5, 0,44, 47,37);
    stroke('#ed5daf', 1, 0,46, 47,39);
    // Streamlined nose, receding windows and illuminated headlamps.
    for (let x = 0; x <= 42; x++) {
      const top = 8 + Math.floor(Math.max(0, 23 - x) * .37) + Math.floor(Math.max(0, x - 30) * 1.48);
      const bottom = 39 - Math.floor(x * .15);
      box('#282057', x, top, 1, bottom - top + 3);
      box('#bbbeff', x, top + 1, 1, bottom - top);
      box(white, x, top + 1, 1, 2);
      if (x < 23) box('#392479', x, top + 5, 1, 7);
      if (x < 21 && x % 6 < 4) box('#6ae4ff', x, top + 6, 1, 4);
      if (x < 27) box('#7351e6', x, bottom - 7, 1, 5);
      else box('#ffffff', x, 25, 1, bottom - 25);
      box('#eb4b9d', x, bottom - 4, 1, 2);
    }
    for (let i = 0; i < 11; i++) {
      const x = 23 + Math.floor(i * .45);
      box('#281446', x, 13+i, 10 + Math.floor(i * .35), 1);
      box('#674abe', x+1, 13+i, 3, 1);
    }
    stroke('#bea4ff', 1, 27,14, 30,20);
    stroke('#502da9', 2, 23,24, 30,28, 41,26);
    box('#fffdaa', 29, 26, 4, 2);
    box('#fffdaa', 38, 25, 3, 2);
    stroke('#fffdaa', 1, 40,26, 47,25);
    stroke('#ffa5d9', 1, 0,35, 19,31);
    stroke(white, 1, 0,38, 10,36);
  } else if (id === 'complex') {
    box(ramp('#2a0e48','#9c246f','#411762'), 0, 0, 48, 48);
    for (let i = 0; i < 43; i++) box('#ffabc2', i*19%48, i*i*3%47);
    star(7, 9);
    star(38, 6, '#ff91cf');
    star(39, 39);
    star(10, 35, '#ffc0d1');
    stroke('#ee4eae', 2, 0,33, 46,12);
    stroke('#ff99ae', 1, 2,35, 47,14);
    const heart = [
      '  oooo    oooo  ',
      ' ohhhho  ohhhho ',
      'ohwwhhhoohhhhhho',
      'ohwhhpphhpppppho',
      'ohhhpppppppppppo',
      'ohpppppppppppppo',
      'opppppppppppppdo',
      ' opppppppppppdo ',
      '  opppppppppdo  ',
      '   opppppppdo   ',
      '    opppppdo    ',
      '     opppdo     ',
      '      opdo      ',
      '       oo       '
    ];
    const colors = {o:'#300d39', h:'#ff8ca7', p:'#fa296d', d:'#aa1355', w:white};
    heart.forEach((row, y) => [...row].forEach((px, x) => {
      if (px !== ' ') box(colors[px], 8 + x * 2, 11 + y * 2, 2, 2);
    }));
    star(15, 16);
  } else if (id === 'breakbeat') {
    box(ramp('#133c91','#3eadfc','#a4f3fb'), 0, 0, 48, 48);
    disc('#baffed', 35, 18, 8);
    box('#7de6ff', 37, 15, 13);
    box('#7de6ff', 30, 22, 10);
    box('#258add', 0, 34, 48, 14);
    // Curling crest with an open barrel.
    for (let r = 18; r > 1; r--) {
      const c = r > 15 ? white : r > 10 ? '#60eeef' : r > 6 ? '#159bd9' : '#14489f';
      disc(c, 21, 27, r);
    }
    disc('#1548a4', 17, 32, 13);
    disc('#102375', 14, 37, 11);
    box('#10367a', 0, 33, 8, 15);
    disc('#48abed', 31, 27, 10);
    disc('#95e8f7', 34, 26, 8);
    box('#258add', 35, 31, 10, 9);
    stroke('#133280', 7, -2,40, 12,38, 27,41, 45,36);
    stroke('#1688cb', 4, 0,40, 15,30, 28,38, 46,34);
    stroke('#44e5ea', 2, 1,29, 6,23, 12,19, 16,18);
    stroke('#44e5ea', 2, 21,33, 27,37, 36,34, 45,35);
    stroke(white, 2, 20,29, 27,36, 38,32, 46,34);
    stroke(white, 3, -1,26, 7,17, 12,15);
    stroke(white, 2, 29,13, 34,18, 30,16, 34,22);
    stroke(white, 2, 25,14, 29,18, 28,22);
    stroke('#3d76cf', 2, 1,45, 11,41, 20,42);
    for (const [x,y] of [[2,16],[8,9],[16,5],[20,8],[24,6],[25,19],[30,25],[8,19],[39,28],[16,23]]) box(white,x,y,2,2);
  } else {
    box(ramp('#48359f','#b557cd','#ef7192'), 0, 0, 48, 48);
    star(7, 7);
    star(40, 39);
    box(ink, 5, 11, 38, 26);
    box(ink, 7, 10, 34, 29);
    box('#57428d', 7, 12, 34, 24);
    box('#ffd9b6', 9, 14, 30, 14);
    box('#f57389', 9, 19, 30, 6);
    box('#504369', 12, 16, 17);
    box(ink, 14, 20, 20, 7);
    for (const x of [16,32]) {
      disc(ink, x, 23, 4);
      disc('#9dffdc', x, 23, 2);
      box(ink, x, 23);
    }
    box(ink, 13, 31, 22, 6);
    box('#8f69c7', 15, 32, 18, 4);
    box(ink, 17, 34, 2, 2);
    box(ink, 29, 34, 2, 2);
  }
}
