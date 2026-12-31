// A miniature, hand-pixelled city. Layout is in virtual pixels so the sun,
// rooftop and listener stay in frame at both phone and desktop aspect ratios.
export function drawSkyline(canvas) {
  const { clientWidth: width, clientHeight: height } = canvas;
  if (!width || !height) return;
  const h = 180, w = Math.max(1, Math.round(width * h / height));
  const screen = document.createElement('canvas');
  screen.width = w;
  screen.height = h;
  const ctx = screen.getContext('2d');
  const compact = Math.max(0, Math.min(1, (600 - w) / 260));
  const sunX = Math.round(w * (.715 + compact * .011));
  const catX = Math.min(w - 32, Math.round(w * .866));
  let seed = 1977;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const between = (a, b) => a + Math.floor(random() * (b - a + 1));
  const pick = list => list[between(0, list.length - 1)];
  const rect = (x, y, width, height, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), width, height);
  };
  const point = (x, y, color) => rect(x, y, 1, 1, color);
  function glow(x, y, radius, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    rect(x - radius, y - radius, radius * 2, radius * 2, g);
  }
  function gradient(x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [at, color] of stops) g.addColorStop(at, color);
    return g;
  }
  function line(points, color, size = 1) {
    for (let i = 0; i < points.length - 2; i += 2) {
      const x = points[i], y = points[i + 1];
      const dx = points[i + 2] - x, dy = points[i + 3] - y;
      const n = Math.max(Math.abs(dx), Math.abs(dy), 1);
      for (let k = 0; k <= n; k++)
        rect(x + k * dx / n, y + k * dy / n, size, size, color);
    }
  }
  function star(x, y, color) {
    rect(x - 1, y, 3, 1, color);
    rect(x, y - 2, 1, 5, color);
    point(x, y, '#fffddf');
    glow(x, y, 6, color + '60');
  }
  rect(0, 0, w, h, gradient(0, 0, 0, 118, [
    [0, '#17154a'], [.21, '#392585'], [.48, '#9147bb'],
    [.68, '#f16caf'], [.86, '#ff9988'], [1, '#ffcf97']
  ]));
  glow(sunX, 82, 155, '#ff668da0');
  for (let i = 0; i < w * .27; i++) {
    const x = between(0, w), y = between(0, 65);
    if (random() < .065) star(x, y, '#ffccd3');
    else point(x, y, pick(['#ffd6f4', '#baa2ff', '#8d74ca', '#f3a4cf']));
  }
  star(sunX - 48, 19, '#fff3cf');
  star(sunX + 54, 34, '#ffc695');

  // Banks of stepped clouds, with narrow highlights on their undersides.
  function cloud(x, y, length, depth, main, lit) {
    for (let i = 0; i < length; i += 2) {
      const p = i / length;
      const shape = Math.sin(p * Math.PI) * (.72 + .24 * Math.sin(p * 16) + .17 * Math.sin(p * 39));
      const high = Math.round(depth * shape / 2) * 2;
      if (high > 0) rect(x + i, y - high, 2, high, main);
    }
    for (let i = 0; i < length / 5; i++) {
      const offset = between(-4, length - 2);
      rect(x + offset, y + between(-2, 1), between(3, 13), 1, pick([main, main, lit]));
    }
    rect(x + length / 4, y + 3, Math.round(length / 2), 1, lit);
  }
  for (let i = 0; i < w / 16; i++) {
    const x = between(-45, w), y = between(24, 96);
    if (x > sunX - 98 && x < sunX + 33) continue;
    const colors = y < 48 ? ['#59339c','#a460c8'] : y < 72
      ? ['#ac50be','#f58ec5'] : ['#f979ae','#ffb198'];
    cloud(x, y, between(16, 74), between(3, 10), ...colors);
  }
  cloud(sunX - 112, 46, 84, 12, '#8744b1', '#f68bc1');
  cloud(sunX + 20, 56, 78, 13, '#b456bf', '#ff99b1');
  cloud(sunX - 96, 73, 62, 6, '#e565ad', '#ffa6b0');
  glow(sunX, 78, 87, '#ffbc77dc');
  glow(sunX, 78, 53, '#ffdf9299');
  const disc = gradient(0, 37, 0, 114, [[0, '#fffedd'], [.5, '#fff0ac'], [1, '#ffb483']]);
  for (let y = -37; y <= 37; y++) {
    if ([0, 8, 15, 16, 22, 23, 28, 29, 30, 34, 35].includes(y)) continue;
    const span = Math.round(Math.sqrt(37 * 37 - y * y));
    rect(sunX - span, 77 + y, 2 * span + 1, 1, disc);
  }
  for (const [x, y, len] of [[-62,62,33],[-57,64,23],[25,72,27],[31,70,34],[-49,88,27]]) {
    rect(sunX + x, y, len, 1, '#ffb28c');
  }
  // A few silhouettes above the bay.
  for (const [x, y] of [[-37,34],[-30,32],[-24,36]]) {
    line([sunX + x - 2,y, sunX + x,y+1, sunX + x + 2,y-1], '#532965');
  }

  // Lower height near the sun leaves a channel for the sunset reflection.
  const distance = x => Math.min(1, Math.abs(x - sunX) / 95, .32 + Math.abs(x - catX) / 100);
  const channel = x => Math.min(1, Math.abs(x - sunX) / 63);
  for (let x = 0; x < w;) {
    const bw = between(3, 9);
    const y = 116 - between(3, 11) - Math.round(distance(x) * between(10, 27));
    const wall = pick(['#bb619d', '#df7294', '#ba63a6', '#cb6c99']);
    rect(x, y, bw, 119 - y, wall);
    rect(x + 1, y - 2, bw - 2, 2, wall);
    if (random() < .4) rect(x + 2, y - 7, 1, 6, wall);
    rect(x < sunX ? x + bw - 1 : x, y, 1, 117 - y, '#fa9296');
    x += bw;
  }
  function beacon(x, y) {
    glow(x, y, 5, '#ff236ddb');
    rect(x, y - 1, 1, 2, '#ff587c');
    point(x, y - 1, '#fff0bf');
  }
  for (let x = -1; x < w;) {
    const bw = between(5, 13);
    const y = 117 - Math.round(distance(x) * between(14, 42)) - between(1, 6);
    const wall = pick(['#824493','#9a4999','#743e87']);
    rect(x, y, bw, 122 - y, wall);
    rect(x + 2, y - 2, bw - 4, 2, wall);
    if (random() < .3) rect(x + 3, y - 8, 1, 6, wall);
    rect(x < sunX ? x + bw - 2 : x, y, 2, 122 - y, '#d6689f');
    for (let j = y + 2; j < 118; j += 3)
      rect(x + 1, j, between(1, bw - 3), 1, pick(['#673c89','#ffb38d','#b35b99']));
    x += bw;
  }
  rect(0, 121, w, 52, gradient(0, 121, 0, 167, [[0,'#ec82b1'],[.5,'#432774'],[1,'#24204e']]));
  for (let i = 0; i < 140; i++) {
    const y = between(121, 165), x = between(-45, 45);
    rect(sunX + x, y, between(1, 8), 1, Math.abs(x) < 10 ? '#ffd7a2' : '#d287d0');
  }
  for (let j = 121; j < 160; j += 2) {
    const col = j % 3 === 0 ? '#ff9a99' : '#ffdb9e';
    rect(sunX - (j * 17) % 11, j, j % 7 + 5, 1, col);
  }

  function tower(x, y, bw, dark = false) {
    const wall = dark ? '#181437' : pick(['#3e286c','#472575','#31235b']);
    const side = dark ? '#261e50' : '#653487';
    const shine = dark ? '#a84c8e' : '#e867aa';
    const edge = x < sunX ? x + bw - 1 : x;
    const lamps = dark ? ['#453678','#3e306b','#7149a5','#ff719d','#65d6da']
      : ['#7752a3','#ee7faa','#ffb98f','#a590eb','#7ecbdb'];
    rect(x, y, bw, h - y, wall);
    rect(x < sunX ? x + bw - 5 : x, y, 5, h - y, side);
    rect(edge, y, 1, h - y, shine);
    rect(x, y, bw, 1, shine);
    rect(x + 2, y - 3, between(4, bw - 3), 3, wall);
    if (random() < .45) {
      const roof = y - between(7, 19);
      rect(x + 4, roof, 1, y - roof, wall);
      rect(x + 2, roof + 4, 5, 1, wall);
      beacon(x + 4, roof);
    }
    const dx = between(2, 4), dy = between(3, 5);
    for (let j = y + 3; j < h - 5; j += dy) {
      const lamp = pick(lamps);
      for (let i = x + 2; i < x + bw - 2; i += dx)
        if (random() < .55) rect(i, j, dx - 1, dy > 3 ? 2 : 1, random() < .7 ? lamp : pick(lamps));
    }
    if (bw > 14 && random() < .6) {
      const color = pick(['#ff578a', '#70e7e3', '#f784f6']);
      rect(x + 1, y + 4, bw - 2, 2, color);
      rect(x + 1, y + 8, bw - 2, 1, color);
      glow(x + bw / 2, y + 5, bw, color + '66');
    }
  }
  for (let x = -4; x < w;) {
    const bw = between(10, 23);
    const y = 130 - Math.round(distance(x + bw / 2) * between(27, 63));
    if (Math.abs(x + bw / 2 - sunX) > 23) tower(x, y, bw);
    x += bw - 1;
  }
  // Twin spires and the illuminated crown of the broadcast building.
  const spire = sunX - 61 - Math.round(23 * (1 - compact));
  tower(spire - 9, 65, 21);
  rect(spire - 5, 54, 12, 11, '#422166');
  rect(spire - 4, 53, 10, 1, '#fa6caa');
  rect(spire - 1, 38, 2, 16, '#432461');
  rect(spire + 4, 46, 1, 8, '#432461');
  beacon(spire, 38);
  beacon(spire + 4, 46);
  for (let y = 57; y < 65; y += 3) rect(spire - 4, y, 10, 1, '#ff97cb');
  rect(spire + 10, 66, 1, 35, '#ff9d94');
  rect(spire - 11, 74, 6, 22, '#19143b');
  rect(spire - 10, 75, 4, 20, '#ce3888');
  for (let y = 76; y < 95; y += 4) rect(spire - 9, y, 2, 2, '#ffe6b2');
  glow(spire - 8, 85, 18, '#ff35797a');
  for (let x = -3; x < w;) {
    const bw = between(14, 29);
    const y = 159 - Math.round(channel(x + bw / 2) * between(26, 57));
    tower(x, y, bw, true);
    x += bw - 1;
  }
  rect(0, 107, w, 73, gradient(0, 114, 0, h, [[0,'#0b0c1800'],[1,'#0b0c18']]));
  rect(0, 0, w, h, gradient(0, 0, sunX - 31, 0, [
    [0,'#090b25af'], [.39,'#15103684'], [.75,'#190f3840'], [1,'#14102a00']
  ]));

  glow(catX, 87, 41, '#ff806978');
  // Utility wires. Their sag is sampled at the pixel grid.
  const ink = '#100e28';
  function cable(from, to, height, sag, angle) {
    for (let x = from; x <= to; x++) {
      const t = (x - from) / (to - from);
      point(x, height + 4 * t * (1 - t) * sag + t * angle, ink);
    }
  }
  const pole = w - 13;
  cable(catX - 48, pole, -8, 19, 24);
  cable(catX - 27, pole, -7, 11, 20);
  cable(catX - 36, pole, -7, 16, 30);
  cable(-3, Math.round(w * .22), 31, 5, -35);
  cable(-3, Math.round(w * .28), 36, 9, -41);
  rect(pole, 7, 4, 139, ink);
  rect(pole, 9, 1, 106, '#6f397c');
  for (const y of [14, 24]) {
    rect(pole - 10, y, 23, 2, ink);
    for (const i of [-8, -4, 6, 10]) rect(pole + i, y - 3, 2, 4, ink);
  }
  line([pole - 9,16, pole,23], ink);
  line([pole - 9,26, pole,33], ink);
  rect(pole + 3, 35, 7, 18, ink);

  // Rooftop parapet and cooling vents.
  const roof = catX - 43;
  rect(roof, 141, w - roof, 39, ink);
  rect(roof - 2, 141, w - roof + 2, 1, '#ffae94');
  rect(roof - 2, 142, w - roof + 2, 3, '#613469');
  rect(roof - 2, 145, w - roof + 2, 2, '#181330');
  for (let x = roof + 5; x < w; x += 32) {
    rect(x, 149, 29, 16, '#211a42');
    for (let y = 151; y < 165; y += 3) rect(x + 3, y, 23, 2, ink);
  }
  ctx.save();
  ctx.translate(catX, 77);
  drawCat(rect, line, glow);
  ctx.restore();
  rect(0, 157, w, 23, gradient(0, 157, 0, 180, [[0, '#0b0c1800'], [1, '#0b0c18']]));

  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const output = canvas.getContext('2d');
  output.imageSmoothingEnabled = false;
  output.drawImage(screen, 0, 0, canvas.width, canvas.height);
}

function drawCat(box, line, glow) {
  const dark = '#0a0920', fur = '#181235', violet = '#392153', pink = '#f27291';
  // Tail hanging in front of the parapet.
  const tail = [6,55, 18,56, 23,59, 25,63, 25,69, 22,72, 13,74, 10,77, 10,81, 12,83];
  line(tail, dark, 7);
  line(tail.map(n => n + 1), fur, 4);
  line([16,56, 21,57, 25,60, 27,64], violet, 2);
  line([16,74, 12,76, 11,79], violet);
  line([20,56, 24,58, 27,61], '#995185');
  line([16,74, 13,75, 11,76], '#784780');
  // Seated silhouette. Each row gives the left and right endpoints and height.
  function rows(y, bands, color) {
    for (const [left, right, count] of bands) {
      box(left, y, right - left + 1, count, color);
      y += count;
    }
  }
  rows(28, [
    [-10,9,9],[-11,10,3],[-12,11,3],[-13,12,2],[-13,14,2],[-13,15,2],
    [-13,16,3],[-14,17,8],[-16,16,2],[-17,14,2],[-16,12,1]
  ], dark);
  rows(37, [[-9,8,4],[-10,10,5],[-11,12,4],[-9,14,4],[-6,15,5],[-5,12,2]], fur);
  line([-12,35,-12,39,-14,44,-14,49,-15,50,-15,58,-18,61,-18,63], pink);
  line([-13,47,-12,42,-9,38,-11,48,-11,55,-13,60], violet, 2);
  line([10,37, 13,45, 16,49, 17,55], violet);
  line([-10,37,-6,38,4,38,9,36], '#ad356a', 2);
  box(-9, 39, 4, 2, '#ff995c');
  // Ears, back of the head and cheek tufts.
  rows(-4,[[-18,-17,2],[-19,-15,2],[-19,-13,2],[-19,-11,2],[-19,-9,2],[-19,-7,9]],dark);
  rows(-5,[[15,16,2],[13,17,2],[11,17,2],[9,17,2],[7,17,2],[5,17,10]],dark);
  rows(6, [[-12,11,3],[-17,14,4],[-19,16,5],[-20,17,7],[-21,17,3],
    [-19,16,2],[-17,15,2],[-15,13,2],[-12,10,2],[-8,8,1]], dark);
  rows(10, [[-10,8,2],[-13,12,4],[-16,13,8],[-15,11,5],[-13,10,3],[-10,7,2]], fur);
  line([-20,12,-20,-2,-18,-5,-11,2], '#ff929c');
  line([6,4,15,-6,17,-6], '#ffa38d');
  line([17,-4,18,13], violet);
  line([-18,0,-18,9,-14,5,-18,0], '#9f4074');
  line([14,-1,10,4,15,8,15,0], violet, 2);
  line([-21,22,-22,25,-21,27,-22,28,-19,28,-16,32,-11,34], '#ff9d8e');
  line([-21,30,-18,29,-16,31], pink);
  line([-21,24,-26,22], dark);
  line([-20,26,-27,27], dark);
  line([-19,28,-24,30], dark);
  line([15,28,21,30], dark);
  // Over-ear headphones with a split turquoise band and lit cups.
  const band = [-21,18,-20,13,-16,8,-11,5,-6,3,2,3,9,5,14,8,17,13,18,18];
  line(band, dark, 5);
  line(band.map(n => n + 1), '#1e918e', 3);
  line(band.map(n => n + 1), '#91ffe1', 1);
  function cup(x, y, width) {
    box(x + 2, y, width - 4, 17, dark);
    box(x, y + 3, width, 11, dark);
    box(x + 1, y + 1, width - 2, 15, dark);
    box(x + 2, y + 2, width - 4, 13, '#1ebca4');
    box(x + 1, y + 4, width - 2, 9, '#20c8b8');
    box(x + 2, y + 4, width - 4, 9, '#80ffdf');
    box(x + 3, y + 2, width - 6, 13, '#7bffdf');
    if (width > 8) {
      box(x + 3, y + 5, width - 6, 7, '#102e42');
      box(x + 4, y + 4, width - 8, 9, '#102e42');
      box(x + 5, y + 6, 2, 5, '#5affd2');
    }
    glow(x + width / 2, y + 8, 13, '#1bffdf44');
  }
  cup(-24, 13, 8);
  cup(11, 14, 12);
}
