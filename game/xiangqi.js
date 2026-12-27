/**
 * 金碧正街 · 简单中国象棋（老陈残局）
 *
 * 采用完整象棋走子规则（将/士/象/马/车/炮/兵、九宫、河界、蹩马腿、塞象眼、炮架），
 * 但以「简单残局 + 宽松 AI」开局，保证主线几分钟内可获胜并拿到第一条线索。
 *
 * // TODO: 接力扩展点 - 后续增加难度档位、悔棋与象棋残局库
 */

const RED = 'r';
const BLACK = 'b';
const LABELS = {
  r: { K: '帅', A: '仕', E: '相', H: '马', R: '车', C: '炮', P: '兵' },
  b: { K: '将', A: '士', E: '象', H: '马', R: '车', C: '炮', P: '卒' },
};

function initialPieces() {
  // 简单残局：红方子力充足，黑方仅少量守卫，便于快速取胜
  return [
    { side: RED, type: 'K', x: 4, y: 9 },
    { side: RED, type: 'A', x: 3, y: 9 }, { side: RED, type: 'A', x: 5, y: 9 },
    { side: RED, type: 'E', x: 2, y: 9 }, { side: RED, type: 'E', x: 6, y: 9 },
    { side: RED, type: 'R', x: 1, y: 7 }, { side: RED, type: 'R', x: 7, y: 7 },
    { side: RED, type: 'H', x: 2, y: 7 }, { side: RED, type: 'H', x: 6, y: 7 },
    { side: RED, type: 'C', x: 4, y: 7 },
    { side: RED, type: 'P', x: 0, y: 6 }, { side: RED, type: 'P', x: 2, y: 6 },
    { side: RED, type: 'P', x: 4, y: 6 }, { side: RED, type: 'P', x: 6, y: 6 },
    { side: RED, type: 'P', x: 8, y: 6 },

    { side: BLACK, type: 'K', x: 4, y: 0 },
    { side: BLACK, type: 'A', x: 3, y: 0 },
    { side: BLACK, type: 'E', x: 2, y: 0 },
    { side: BLACK, type: 'R', x: 0, y: 2 },
    { side: BLACK, type: 'P', x: 4, y: 4 },
  ];
}

const inBoard = (x, y) => x >= 0 && x <= 8 && y >= 0 && y <= 9;
const inPalace = (side, x, y) => x >= 3 && x <= 5 && (side === RED ? y >= 7 && y <= 9 : y >= 0 && y <= 2);
const crossedRiver = (side, y) => (side === RED ? y <= 4 : y >= 5);

function at(pieces, x, y) {
  return pieces.find((p) => p.x === x && p.y === y) || null;
}

function clonePieces(pieces) {
  return pieces.map((p) => ({ ...p }));
}

function applyMove(pieces, from, to) {
  const next = clonePieces(pieces);
  const idx = next.findIndex((p) => p.x === from.x && p.y === from.y);
  if (idx < 0) return next;
  const moving = { ...next[idx], x: to.x, y: to.y };
  next.splice(idx, 1);
  const target = next.findIndex((p) => p.x === to.x && p.y === to.y);
  if (target >= 0) next.splice(target, 1);
  next.push(moving);
  return next;
}

/** 生成单枚棋子的伪合法走法（不检查己方是否被将军）。 */
function pseudoMoves(pieces, p) {
  const out = [];
  const push = (x, y) => {
    if (!inBoard(x, y)) return;
    const other = at(pieces, x, y);
    if (!other || other.side !== p.side) out.push({ x, y });
  };

  switch (p.type) {
    case 'K': {
      [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([dx, dy]) => {
        const x = p.x + dx, y = p.y + dy;
        if (inPalace(p.side, x, y)) push(x, y);
      });
      // 将帅照面：同一列且中间无子，可直接吃对方将帅
      const dir = p.side === RED ? -1 : 1;
      let y = p.y + dir;
      while (inBoard(p.x, y)) {
        const q = at(pieces, p.x, y);
        if (q) {
          if (q.type === 'K' && q.side !== p.side) out.push({ x: p.x, y });
          break;
        }
        y += dir;
      }
      break;
    }
    case 'A':
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([dx, dy]) => {
        const x = p.x + dx, y = p.y + dy;
        if (inPalace(p.side, x, y)) push(x, y);
      });
      break;
    case 'E':
      [[2, 2], [2, -2], [-2, 2], [-2, -2]].forEach(([dx, dy]) => {
        const x = p.x + dx, y = p.y + dy;
        if (!inBoard(x, y)) return;
        if (p.side === RED && y < 5) return;
        if (p.side === BLACK && y > 4) return;
        if (at(pieces, p.x + dx / 2, p.y + dy / 2)) return; // 塞象眼
        push(x, y);
      });
      break;
    case 'H': {
      const steps = [
        [1, 2, 0, 1], [2, 1, 1, 0], [-1, 2, 0, 1], [-2, 1, -1, 0],
        [1, -2, 0, -1], [2, -1, 1, 0], [-1, -2, 0, -1], [-2, -1, -1, 0],
      ];
      steps.forEach(([dx, dy, lx, ly]) => {
        if (at(pieces, p.x + lx, p.y + ly)) return; // 蹩马腿
        push(p.x + dx, p.y + dy);
      });
      break;
    }
    case 'R':
      [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([dx, dy]) => {
        let x = p.x + dx, y = p.y + dy;
        while (inBoard(x, y)) {
          const q = at(pieces, x, y);
          if (!q) { out.push({ x, y }); }
          else { if (q.side !== p.side) out.push({ x, y }); break; }
          x += dx; y += dy;
        }
      });
      break;
    case 'C':
      [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([dx, dy]) => {
        let x = p.x + dx, y = p.y + dy;
        let screen = false;
        while (inBoard(x, y)) {
          const q = at(pieces, x, y);
          if (!screen) {
            if (!q) out.push({ x, y });
            else screen = true;
          } else if (q) {
            if (q.side !== p.side) out.push({ x, y });
            break;
          }
          x += dx; y += dy;
        }
      });
      break;
    case 'P': {
      const dir = p.side === RED ? -1 : 1;
      push(p.x, p.y + dir);
      if (crossedRiver(p.side, p.y)) {
        push(p.x - 1, p.y);
        push(p.x + 1, p.y);
      }
      break;
    }
  }
  return out;
}

function isInCheck(pieces, side) {
  const king = pieces.find((p) => p.side === side && p.type === 'K');
  if (!king) return true;
  return pieces.some((p) => p.side !== side && pseudoMoves(pieces, p).some((m) => m.x === king.x && m.y === king.y));
}

function legalMovesFor(pieces, from) {
  const p = at(pieces, from.x, from.y);
  if (!p) return [];
  return pseudoMoves(pieces, p).filter((to) => !isInCheck(applyMove(pieces, from, to), p.side));
}

function allLegalMoves(pieces, side) {
  const out = [];
  pieces.filter((p) => p.side === side).forEach((p) => {
    legalMovesFor(pieces, { x: p.x, y: p.y }).forEach((to) => out.push({ from: { x: p.x, y: p.y }, to, piece: p }));
  });
  return out;
}

/** 简单 AI：优先随机吃子，其他走法随机，保证新手容易获胜。 */
function chooseEasyMove(pieces) {
  const moves = allLegalMoves(pieces, BLACK);
  if (!moves.length) return null;
  const captures = moves.filter((m) => at(pieces, m.to.x, m.to.y));
  const pool = captures.length && Math.random() < 0.35 ? captures : moves;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function mountXiangqi(bodyEl, footEl, onWin) {
  let pieces = initialPieces();
  let selected = null;
  let legal = [];
  let turn = RED;
  let finished = false;
  let msg = '执红先行：点选红子，再点高亮位置落子。吃掉黑方「将」即可获胜。';

  const CELL = 52;
  const MARGIN = 44;
  const W = 8 * CELL + MARGIN * 2;
  const H = 9 * CELL + MARGIN * 2;

  bodyEl.innerHTML = `
    <p id="xq-msg" class="minigame-msg"></p>
    <canvas id="xq-canvas" class="xq-board" width="${W}" height="${H}"></canvas>
    <div class="xq-bar">
      <button id="xq-restart" class="dlg-btn" type="button">重新开局</button>
      <button id="xq-hint" class="dlg-btn" type="button">提示一步</button>
    </div>
  `;
  footEl.innerHTML = `<button id="xq-exit" class="dlg-btn" type="button">退出对弈</button>`;

  const canvas = bodyEl.querySelector('#xq-canvas');
  const ctx = canvas.getContext('2d');
  const msgEl = bodyEl.querySelector('#xq-msg');

  function draw() {
    msgEl.textContent = msg;
    msgEl.className = `minigame-msg${finished ? ' win' : ''}`;
    ctx.fillStyle = '#e8cfa0';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#8b6b45';
    ctx.lineWidth = 1.4;
    for (let x = 0; x <= 8; x++) {
      ctx.beginPath();
      ctx.moveTo(MARGIN + x * CELL, MARGIN);
      ctx.lineTo(MARGIN + x * CELL, MARGIN + 4 * CELL);
      ctx.moveTo(MARGIN + x * CELL, MARGIN + 5 * CELL);
      ctx.lineTo(MARGIN + x * CELL, MARGIN + 9 * CELL);
      ctx.stroke();
    }
    for (let y = 0; y <= 9; y++) {
      ctx.beginPath();
      ctx.moveTo(MARGIN, MARGIN + y * CELL);
      ctx.lineTo(MARGIN + 8 * CELL, MARGIN + y * CELL);
      ctx.stroke();
    }
    // 九宫斜线
    ctx.beginPath();
    ctx.moveTo(MARGIN + 3 * CELL, MARGIN); ctx.lineTo(MARGIN + 5 * CELL, MARGIN + 2 * CELL);
    ctx.moveTo(MARGIN + 5 * CELL, MARGIN); ctx.lineTo(MARGIN + 3 * CELL, MARGIN + 2 * CELL);
    ctx.moveTo(MARGIN + 3 * CELL, MARGIN + 7 * CELL); ctx.lineTo(MARGIN + 5 * CELL, MARGIN + 9 * CELL);
    ctx.moveTo(MARGIN + 5 * CELL, MARGIN + 7 * CELL); ctx.lineTo(MARGIN + 3 * CELL, MARGIN + 9 * CELL);
    ctx.stroke();
    ctx.fillStyle = '#8b6b45';
    ctx.font = 'bold 22px "Songti SC", "SimSun", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('楚 河', MARGIN + 2 * CELL, MARGIN + 4.5 * CELL);
    ctx.fillText('漢 界', MARGIN + 6 * CELL, MARGIN + 4.5 * CELL);

    // 选中与可落点
    if (selected) {
      ctx.fillStyle = 'rgba(169, 50, 38, 0.22)';
      ctx.beginPath();
      ctx.arc(MARGIN + selected.x * CELL, MARGIN + selected.y * CELL, 23, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(75, 122, 103, 0.55)';
      legal.forEach((to) => {
        ctx.beginPath();
        ctx.arc(MARGIN + to.x * CELL, MARGIN + to.y * CELL, 9, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 棋子
    pieces.forEach((p) => {
      const cx = MARGIN + p.x * CELL;
      const cy = MARGIN + p.y * CELL;
      ctx.beginPath();
      ctx.arc(cx, cy, 21, 0, Math.PI * 2);
      ctx.fillStyle = p.side === RED ? '#f8ecd4' : '#e5ddcc';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = p.side === RED ? '#a93226' : '#2f2a25';
      ctx.stroke();
      ctx.fillStyle = p.side === RED ? '#a93226' : '#2f2a25';
      ctx.font = 'bold 24px "Songti SC", "SimSun", serif';
      ctx.fillText(LABELS[p.side][p.type], cx, cy + 1);
    });
  }

  function checkOutcome() {
    const blackKing = pieces.find((p) => p.side === BLACK && p.type === 'K');
    if (!blackKing) {
      finished = true;
      msg = '妙手！老陈抚须一笑：「你赢了这局，收好这条线索吧。」';
      draw();
      onWin?.();
      return true;
    }
    if (allLegalMoves(pieces, RED).length === 0) {
      finished = true;
      msg = '红方无棋可走，老陈笑道：「再来一局，不急。」';
      draw();
      return true;
    }
    return false;
  }

  function aiTurn() {
    if (finished) return;
    const move = chooseEasyMove(pieces);
    if (!move) {
      finished = true;
      msg = '黑方无棋可走，你赢了！';
      draw();
      onWin?.();
      return;
    }
    pieces = applyMove(pieces, move.from, move.to);
    if (allLegalMoves(pieces, BLACK).length === 0) {
      finished = true;
      msg = '困毙黑将！老陈拱手认输，递上一条线索。';
      draw();
      onWin?.();
      return;
    }
    turn = RED;
    msg = '轮到你走：点选红子，再点高亮位置落子。';
    draw();
  }

  canvas.addEventListener('click', (e) => {
    if (finished || turn !== RED) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (e.clientX - rect.left) * scaleX - MARGIN;
    const py = (e.clientY - rect.top) * scaleY - MARGIN;
    const x = Math.round(px / CELL);
    const y = Math.round(py / CELL);
    if (!inBoard(x, y) || Math.hypot(px - x * CELL, py - y * CELL) > 27) return;

    if (selected && legal.some((m) => m.x === x && m.y === y)) {
      pieces = applyMove(pieces, selected, { x, y });
      selected = null;
      legal = [];
      if (at(pieces, x, y)?.type === 'K' && at(pieces, x, y).side === BLACK) {
        finished = true;
        msg = '直取黑将！老陈抚须一笑：「你赢了这局，收好这条线索吧。」';
        draw();
        onWin?.();
        return;
      }
      if (!checkOutcome()) {
        turn = BLACK;
        msg = '老陈正在思索……';
        draw();
        setTimeout(aiTurn, 380);
      }
      return;
    }

    const p = at(pieces, x, y);
    if (p && p.side === RED) {
      selected = { x, y };
      legal = legalMovesFor(pieces, selected);
      msg = legal.length ? `已选「${LABELS[RED][p.type]}」，点绿色圆点落子。` : '这枚棋子当前无路可走，换一枚试试。';
      draw();
    } else {
      selected = null;
      legal = [];
      draw();
    }
  });

  bodyEl.querySelector('#xq-restart').addEventListener('click', () => {
    pieces = initialPieces();
    selected = null; legal = []; turn = RED; finished = false;
    msg = '重新开局：执红先行，吃掉黑方「将」即可获胜。';
    draw();
  });

  bodyEl.querySelector('#xq-hint').addEventListener('click', () => {
    if (finished || turn !== RED) return;
    const moves = allLegalMoves(pieces, RED);
    const kill = moves.find((m) => at(pieces, m.to.x, m.to.y)?.type === 'K');
    const capture = moves.find((m) => at(pieces, m.to.x, m.to.y));
    const hint = kill || capture || moves[0];
    if (!hint) return;
    selected = hint.from;
    legal = [hint.to];
    msg = `老陈提示：可将「${LABELS[RED][hint.piece.type]}」走至高亮处。`;
    draw();
  });

  footEl.querySelector('#xq-exit').addEventListener('click', () => callbacksExit?.());
  let callbacksExit = () => {};
  draw();

  return {
    setExitHandler(fn) { callbacksExit = fn; },
    getState: () => ({ pieces: clonePieces(pieces), selected, legal, turn, finished, msg }),
    getLegalMoves: () => allLegalMoves(pieces, RED),
  };
}
