/**
 * 金碧正街 · 简易「羊了个羊」三消小游戏（阿禾摊前，双关卡）
 *
 * 第一关：3 种传统纹样 × 3 张 = 9 张，2 层，7 格槽位，可无限撤回/重排（入门）。
 * 第二关：5 种纹样 × 6 张 = 30 张，4 层叠压，7 格槽位，撤回 3 次 / 重排 2 次（进阶）。
 * 两关独立牌局与独立重开：切关不会丢失另一关进度，点「重开本关」只重置当前关。
 *
 * // TODO: 接力扩展点 - 后续增加第三关、限时模式与排行榜
 */

const TYPES = [
  { id: 'zhu', label: '竹', bg: '#d9e6d2', fg: '#3d6340' },
  { id: 'huo', label: '火', bg: '#f4d9cd', fg: '#a93226' },
  { id: 'yun', label: '云', bg: '#dbe6e9', fg: '#2e5c8a' },
  { id: 'qian', label: '钱', bg: '#f2e3bd', fg: '#96702d' },
  { id: 'deng', label: '灯', bg: '#f0d3d0', fg: '#9c3535' },
];

const TILE = 62;
const TRAY_SIZE = 7;

/** 第一关布局：6 张底层 + 3 张压顶，必定可解。 */
function layoutLevel1() {
  const p = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) p.push({ x: 24 + col * 94, y: 28 + row * 84, layer: 0 });
  }
  p.push({ x: 118, y: 66, layer: 1 });
  p.push({ x: 212, y: 66, layer: 1 });
  p.push({ x: 165, y: 150, layer: 1 });
  return p;
}

/** 第二关布局：15 + 8 + 6 + 1 = 30 张，四层错落叠压，需先清顶层。 */
function layoutLevel2() {
  const p = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) p.push({ x: 18 + col * 86, y: 10 + row * 78, layer: 0 });
  }
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) p.push({ x: 61 + col * 86, y: 49 + row * 78, layer: 1 });
  }
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) p.push({ x: 104 + col * 86, y: 49 + row * 78, layer: 2 });
  }
  p.push({ x: 190, y: 88, layer: 3 });
  return p;
}

const LEVELS = {
  1: { id: 1, name: '第一关 · 入门', types: TYPES.slice(0, 3), copies: 3, layout: layoutLevel1, undoLimit: Infinity, shuffleLimit: Infinity },
  2: { id: 2, name: '第二关 · 进阶', types: TYPES.slice(0, 5), copies: 6, layout: layoutLevel2, undoLimit: 3, shuffleLimit: 2 },
};

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 判断某张牌是否被更高层且重叠的牌压住。 */
function isBlockedIn(deck, tile) {
  return deck.some((other) =>
    !other.removed && other.layer > tile.layer &&
    other.x < tile.x + TILE - 8 && other.x + TILE - 8 > tile.x &&
    other.y < tile.y + TILE - 8 && other.y + TILE - 8 > tile.y
  );
}

/**
 * 按「合法消除序列」反向铺牌：每次模拟取走当前未被压住的 3 张并赋予同纹样，
 * 保证至少存在一条不失败的通关路径，同时保留多层叠压的策略难度。
 */
function assignSolvableTypes(layout, cfg) {
  const deck = layout.map((pos, i) => ({ ...pos, id: i, type: null, removed: false }));
  const tripleTypes = shuffleArray(
    cfg.types.flatMap((t) => Array.from({ length: cfg.copies / 3 }, () => t))
  );
  for (const type of tripleTypes) {
    const available = shuffleArray(deck.filter((t) => !t.removed && !isBlockedIn(deck, t)));
    let picked = available.slice(0, 3);
    if (picked.length < 3) {
      // 极端布局兜底：取任意未分配的三张，仍保持纹样总数守恒
      picked = deck.filter((t) => !t.removed).slice(0, 3);
    }
    picked.forEach((t) => { t.type = type; t.removed = true; });
  }
  deck.forEach((t) => { t.removed = false; });
  return deck;
}

function createLevelState(levelId) {
  const cfg = LEVELS[levelId];
  const deck = assignSolvableTypes(cfg.layout(), cfg);
  return {
    deck,
    tray: [],
    history: [],
    finished: false,
    undoLeft: cfg.undoLimit,
    shuffleLeft: cfg.shuffleLimit,
    cleared: false,
  };
}

export function mountSheep(bodyEl, footEl, onWin) {
  let currentLevel = 1;
  const levelStates = { 1: createLevelState(1), 2: createLevelState(2) };
  let msg = '第一关：点选未被压住的牌放入槽位，三张相同自动消除。';
  let exitHandler = () => {};

  const lv = () => levelStates[currentLevel];
  const cfg = () => LEVELS[currentLevel];

  bodyEl.innerHTML = `
    <div class="sheep-levels" role="tablist" aria-label="选择关卡">
      <button class="sheep-level-btn active" data-level="1" type="button">第一关 · 入门</button>
      <button class="sheep-level-btn" data-level="2" type="button">第二关 · 进阶</button>
    </div>
    <p id="sheep-msg" class="minigame-msg"></p>
    <div id="sheep-area" class="sheep-area"></div>
    <div id="sheep-tray" class="sheep-tray"></div>
  `;
  footEl.innerHTML = `
    <button id="sheep-undo" class="dlg-btn" type="button">撤回一步</button>
    <button id="sheep-shuffle" class="dlg-btn" type="button">重排剩余</button>
    <button id="sheep-restart" class="dlg-btn" type="button">重开本关</button>
    <button id="sheep-exit" class="dlg-btn" type="button">离开摊位</button>
  `;
  const area = bodyEl.querySelector('#sheep-area');
  const trayEl = bodyEl.querySelector('#sheep-tray');
  const msgEl = bodyEl.querySelector('#sheep-msg');
  const undoBtn = footEl.querySelector('#sheep-undo');
  const shuffleBtn = footEl.querySelector('#sheep-shuffle');

  /** 判断某张牌是否被更高层且重叠的牌压住。 */
  function isBlocked(state, tile) {
    return isBlockedIn(state.deck, tile);
  }

  function resolveTriples(state) {
    const counts = {};
    state.tray.forEach((t) => { counts[t.type.id] = (counts[t.type.id] || 0) + 1; });
    const tripleType = Object.keys(counts).find((k) => counts[k] >= 3);
    if (!tripleType) return false;
    let removed = 0;
    state.tray = state.tray.filter((t) => {
      if (t.type.id === tripleType && removed < 3) { removed++; return false; }
      return true;
    });
    return true;
  }

  function render() {
    const s = lv();
    const c = cfg();
    msgEl.textContent = msg;
    msgEl.className = `minigame-msg${s.cleared ? ' win' : (s.finished ? ' lose' : '')}`;

    bodyEl.querySelectorAll('.sheep-level-btn').forEach((btn) => {
      const n = Number(btn.dataset.level);
      btn.classList.toggle('active', n === currentLevel);
      btn.classList.toggle('cleared', levelStates[n].cleared);
    });
    undoBtn.textContent = Number.isFinite(s.undoLeft) ? `撤回一步 (${s.undoLeft})` : '撤回一步';
    shuffleBtn.textContent = Number.isFinite(s.shuffleLeft) ? `重排剩余 (${s.shuffleLeft})` : '重排剩余';
    undoBtn.disabled = s.finished || !s.history.length || s.undoLeft <= 0;
    shuffleBtn.disabled = s.finished || s.shuffleLeft <= 0;

    area.innerHTML = '';
    s.deck.filter((t) => !t.removed).forEach((tile) => {
      const blocked = isBlocked(s, tile);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.tileId = String(tile.id);
      btn.className = `sheep-tile${blocked ? ' blocked' : ''}`;
      btn.style.left = `${tile.x}px`;
      btn.style.top = `${tile.y}px`;
      btn.style.zIndex = String(tile.layer + 1);
      btn.style.backgroundColor = tile.type.bg;
      btn.style.color = tile.type.fg;
      btn.textContent = tile.type.label;
      btn.disabled = blocked || s.finished;
      btn.addEventListener('click', () => pick(tile));
      area.appendChild(btn);
    });

    trayEl.innerHTML = '';
    for (let i = 0; i < TRAY_SIZE; i++) {
      const slot = document.createElement('div');
      const t = s.tray[i];
      slot.className = `sheep-slot${t ? ' filled' : ''}`;
      if (t) {
        slot.style.backgroundColor = t.type.bg;
        slot.style.color = t.type.fg;
        slot.textContent = t.type.label;
      }
      trayEl.appendChild(slot);
    }
    area.dataset.remaining = String(s.deck.filter((t) => !t.removed).length);
    area.dataset.level = String(c.id);
  }

  function pick(tile) {
    const s = lv();
    if (s.finished || isBlocked(s, tile)) return;
    tile.removed = true;
    s.history.push(tile.id);
    s.tray.push(tile);
    resolveTriples(s);

    if (s.deck.every((t) => t.removed)) {
      s.finished = true;
      s.cleared = true;
      msg = currentLevel === 1
        ? '第一关通关！阿禾笑道：「这才哪到哪，敢不敢试试第二关？」点上方切到第二关。'
        : '第二关通关！阿禾竖起大拇指：「层层叠压也难不倒你，这枚线索与巧思一并收好！」';
      render();
      onWin?.(currentLevel);
      return;
    }
    if (s.tray.length >= TRAY_SIZE) {
      s.finished = true;
      msg = '槽位已满，这局差一点。点「重开本关」再试，或用撤回/重排化解。';
      render();
      return;
    }
    const remaining = s.deck.filter((t) => !t.removed).length;
    msg = `${cfg().name}：已取「${tile.type.label}」，余 ${remaining} 张（槽位 ${s.tray.length}/${TRAY_SIZE}）。`;
    render();
  }

  bodyEl.querySelectorAll('.sheep-level-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = Number(btn.dataset.level);
      if (!LEVELS[next] || next === currentLevel) return;
      currentLevel = next;
      msg = `${LEVELS[next].name}：${next === 1 ? '轻松热身，三张同纹即可消除。' : '四层叠压、五种纹样，先清顶层再谋全局。'}`;
      render();
    });
  });

  undoBtn.addEventListener('click', () => {
    const s = lv();
    if (!s.history.length || s.undoLeft <= 0) return;
    s.finished = false;
    const id = s.history.pop();
    const tile = s.deck.find((t) => t.id === id);
    tile.removed = false;
    const idx = s.tray.findIndex((t) => t.id === id);
    if (idx >= 0) s.tray.splice(idx, 1);
    s.undoLeft -= 1;
    msg = `已撤回上一步（剩余撤回 ${Number.isFinite(s.undoLeft) ? s.undoLeft : '∞'} 次）。`;
    render();
  });

  shuffleBtn.addEventListener('click', () => {
    const s = lv();
    if (s.shuffleLeft <= 0) return;
    const rest = s.deck.filter((t) => !t.removed);
    const types = shuffleArray(rest.map((t) => t.type));
    rest.forEach((t, i) => { t.type = types[i]; });
    s.finished = false;
    s.shuffleLeft -= 1;
    msg = `已重排剩余牌面（剩余重排 ${Number.isFinite(s.shuffleLeft) ? s.shuffleLeft : '∞'} 次）。`;
    render();
  });

  footEl.querySelector('#sheep-restart').addEventListener('click', () => {
    levelStates[currentLevel] = createLevelState(currentLevel);
    msg = `${cfg().name}：已重新开局。`;
    render();
  });

  footEl.querySelector('#sheep-exit').addEventListener('click', () => exitHandler());
  render();

  return {
    setExitHandler(fn) { exitHandler = fn; },
    getState: () => ({
      level: currentLevel,
      state: {
        deck: lv().deck.map((t) => ({ ...t })),
        tray: [...lv().tray],
        finished: lv().finished,
        cleared: lv().cleared,
        undoLeft: lv().undoLeft,
        shuffleLeft: lv().shuffleLeft,
      },
      levels: Object.fromEntries(Object.entries(levelStates).map(([k, v]) => [k, { cleared: v.cleared }])),
      msg,
    }),
  };
}
