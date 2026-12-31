import { icon } from './icons.js';

const instruments = ['底鼓', '军鼓', '闭镲', '通鼓'];
const levels = { '-': '空拍', X: '强音', x: '弱音' };
const next = { '-': 'X', X: 'x', x: '-' };

export function openEditor({ show, preview, stop, save, remove, kit, pattern }) {
  const body = show('自制谱面', `
    <div class="editor">
      <div class="ed-fields">
        <label>谱面名称<input id="ed-name" type="text" maxlength="12" autocomplete="off" placeholder="我的节奏"></label>
        <div>
          <label for="ed-bpm">速度 <span>BPM</span></label>
          <div class="ed-speed">
            <button aria-label="减慢速度">${icon('minus')}</button>
            <input id="ed-bpm" type="number" inputmode="numeric" min="50" max="200" required>
            <button aria-label="加快速度">${icon('plus')}</button>
          </div>
        </div>
      </div>
      <div class="ed-tools">
        <span>点按切换</span>
        <span><i data-note="X"></i>强</span>→<span><i data-note="x"></i>弱</span>→<span><i data-note="-"></i>空</span>
        <button id="ed-clear" class="quiet">清空</button>
      </div>
      <div class="ed-grid" role="group" aria-label="四轨节奏，每拍四格"></div>
      <p id="ed-hint" role="status"></p>
      <div class="ed-footer">
        <button id="ed-delete" class="quiet">删除</button>
        <button id="ed-listen" class="secondary" aria-pressed="false">${icon('headphones')}试听</button>
        <button id="ed-save" class="primary">${icon('check')}保存谱面</button>
      </div>
      <div class="ed-confirm" hidden>
        <span>删除这张谱面？</span>
        <button class="quiet">取消</button>
        <button class="secondary">确认删除</button>
      </div>
    </div>`);
  const find = selector => body.querySelector(selector);
  const name = find('#ed-name');
  const tempo = find('#ed-bpm');
  const grid = find('.ed-grid');
  const hint = find('#ed-hint');
  const clear = find('#ed-clear');
  const listen = find('#ed-listen');
  const del = find('#ed-delete');
  const submit = find('#ed-save');
  const confirm = find('.ed-confirm');
  const id = pattern?.id ?? 'custom-' + crypto.getRandomValues(new Uint32Array(3)).join('-');
  name.value = pattern?.name ?? '';
  tempo.value = pattern?.bpm ?? 120;
  del.hidden = !pattern;

  // Edit a copy so dismissing the dialog leaves the original chart untouched.
  let rows = instruments.map((_, i) => [...(pattern?.tracks[i] ?? '-'.repeat(16))]);
  let undo = null;
  let playing = false;
  const cells = instruments.map(() => []);
  const ticks = [];

  function update() {
    let count = 0;
    rows.forEach((row, lane) => row.forEach((note, col) => {
      const cell = cells[lane][col];
      if (note !== '-') count++;
      if (cell.dataset.note === note) return;
      cell.dataset.note = note;
      cell.setAttribute('aria-label', `${instruments[lane]} 第 ${col + 1} 格 ${levels[note]}`);
      cell.setAttribute('aria-pressed', note === '-' ? 'false' : note === 'X' ? 'true' : 'mixed');
    }));
    clear.textContent = undo ? '撤销清空' : '清空';
    clear.disabled = !count && !undo;
    const invalid = !tempo.validity.valid;
    hint.textContent = invalid ? '请输入 50 至 200 之间的整数速度' :
      count ? `4/4 拍 · 每拍 4 格 · 共 ${count} 个音符` : '点格子添加鼓点，每拍 4 格。';
    hint.classList.toggle('invalid', invalid);
    submit.disabled = listen.disabled = invalid || !count;
    confirm.hidden = true;
    find('.ed-footer').hidden = false;
  }

  // Two groups of eight columns sit side by side on desktop, stacked on phones.
  for (const offset of [0, 8]) {
    const block = document.createElement('div');
    block.className = 'ed-block';
    grid.append(block);
    block.append(document.createElement('span'));
    for (let col = offset; col < offset + 8; col++) {
      const label = document.createElement('span');
      label.textContent = col + 1;
      label.setAttribute('aria-hidden', 'true');
      block.append(label);
      ticks.push(label);
    }
    instruments.forEach((instrument, lane) => {
      const label = document.createElement('span');
      label.textContent = instrument;
      label.dataset.lane = lane;
      block.append(label);
      for (let col = offset; col < offset + 8; col++) {
        const cell = document.createElement('button');
        cell.dataset.lane = lane;
        cell.tabIndex = col === 0 && lane === 0 ? 0 : -1;
        cell.onclick = () => {
          if (playing) stop();
          undo = null;
          rows[lane][col] = next[rows[lane][col]];
          update();
        };
        cell.onfocus = () => {
          grid.querySelector('button[tabindex="0"]').tabIndex = -1;
          cell.tabIndex = 0;
        };
        cell.onkeydown = event => {
          const directions = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
          const movement = directions[event.key];
          if (!movement) return;
          event.preventDefault();
          cells[lane + movement[0]]?.[col + movement[1]]?.focus();
        };
        cells[lane][col] = cell;
        block.append(cell);
      }
    });
  }
  update();

  tempo.oninput = () => {
    if (playing) stop();
    update();
  };
  find('.ed-speed').querySelectorAll('button').forEach((button, i) => {
    button.onclick = () => {
      const value = tempo.valueAsNumber;
      tempo.value = Math.min(200, Math.max(50, Math.round(Number.isFinite(value) ? value : 120) + (i ? 1 : -1)));
      tempo.oninput();
    };
  });
  clear.onclick = () => {
    if (playing) stop();
    if (undo) {
      rows = undo;
      undo = null;
    } else {
      undo = rows;
      rows = instruments.map(() => Array(16).fill('-'));
    }
    update();
  };

  function draft() {
    return {
      id,
      name: name.value.trim().slice(0, 12) || '我的节奏',
      difficulty: 'custom',
      bpm: tempo.valueAsNumber,
      tracks: Object.fromEntries(rows.map((row, lane) => [lane, row.join('')]))
    };
  }
  function cursor(col) {
    ticks.forEach((tick, i) => {
      tick.classList.toggle('current', i === col);
      for (const row of cells) row[i].classList.toggle('current', i === col);
    });
  }
  function setPlaying(active) {
    playing = active;
    listen.setAttribute('aria-pressed', String(active));
    listen.innerHTML = active ? icon('stop') + '停止' : icon('headphones') + '试听';
    if (!active) cursor(-1);
  }
  listen.onclick = () => {
    if (playing) return stop();
    setPlaying(true);
    preview(draft(), kit, cursor, () => setPlaying(false));
  };
  submit.onclick = () => save(draft());
  del.onclick = () => {
    if (playing) stop();
    find('.ed-footer').hidden = true;
    confirm.hidden = false;
    confirm.querySelector('.quiet').focus();
  };
  confirm.querySelector('.quiet').onclick = () => {
    update();
    del.focus();
  };
  confirm.querySelector('.secondary').onclick = () => remove(pattern);
}
