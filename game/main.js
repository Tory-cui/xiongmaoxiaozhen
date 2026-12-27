/**
 * 金碧正街 · 游戏入口
 *
 * 装配 3D 街道场景、剧情状态机与两个简单小游戏；
 * 器物选择权通过同域 iframe 直接复用现有 3D 子系统（择器 → 敷彩 → 导出 STL）。
 */

import { createGameScene, NPC_DEFS } from './scene.js';
import { createStoryController } from './story.js';
import { mountXiangqi } from './xiangqi.js';
import { mountSheep } from './sheep.js';

const $ = (id) => document.getElementById(id);
const MODAL_IDS = ['clue-modal', 'dialog-modal', 'game-modal', 'craft-modal'];

let toastTimer = null;
function showToast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 4200);
}

function anyModalOpen() {
  return MODAL_IDS.some((id) => !$(id).classList.contains('hidden'));
}

function closeAllModals() {
  MODAL_IDS.forEach((id) => $(id).classList.add('hidden'));
  document.body.classList.remove('cinematic');
  closeDrawGuess();
  gameScene.endDialogue();
  gameScene.setEnabled(true);
}

function openModal(id) {
  closeAllModals();
  $(id).classList.remove('hidden');
  gameScene.setEnabled(false);
}

// ---------- 画师摊位：联机小游戏「热梗你画我猜」 ----------
// 源码原生支持 iframe 内嵌与 postMessage 联动，这里只做挂载、状态联动与收摊清理。
let drawGuessFrame = null;
let drawGuessReadyTimer = null;

function setDrawGuessStatus(text) {
  const el = $('drawguess-status');
  if (el) el.textContent = text;
}

function closeDrawGuess() {
  if (drawGuessReadyTimer) { clearTimeout(drawGuessReadyTimer); drawGuessReadyTimer = null; }
  // 移除 iframe 即销毁页面内的轮询与心跳，避免关窗后仍在后台占用
  if (drawGuessFrame) { drawGuessFrame.remove(); drawGuessFrame = null; }
  $('game-modal').classList.remove('drawguess');
}

window.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.source !== 'meme-draw-guess') return;
  if (d.type === 'dg:ready') {
    if (drawGuessReadyTimer) { clearTimeout(drawGuessReadyTimer); drawGuessReadyTimer = null; }
    // 仅预填昵称，不自动建房：由玩家自己在摊位里创建或输入房间号加入
    try { drawGuessFrame?.contentWindow?.postMessage({ type: 'dg:join', name: '金碧街客' }, '*'); } catch (err) {}
    setDrawGuessStatus('画签已备好 · 点「创建房间」开一局，或输入房间号加入朋友');
  } else if (d.type === 'dg:joined') {
    setDrawGuessStatus(`房间 ${d.roomCode} · 点游戏内「邀请」复制链接叫上好友`);
    showToast(`画师摊位开张：房间 ${d.roomCode}`);
  } else if (d.type === 'dg:state') {
    if (d.roomCode) setDrawGuessStatus(`房间 ${d.roomCode} · ${d.players?.length || 0} 人在摊前 · 第 ${d.roundNo ?? 0} 轮`);
  } else if (d.type === 'dg:round_end') {
    showToast(`本局答案「${d.answer}」· 画签收进画匣，可再开一轮`);
    setDrawGuessStatus(`上一局答案「${d.answer}」· 摊前 ${d.scores?.length || 0} 人`);
  }
});

function mountDrawGuess() {
  $('minigame-title').textContent = '画师摊位 · 热梗你画我猜';
  const body = $('minigame-body');
  const foot = $('minigame-foot');
  body.innerHTML = '';
  foot.innerHTML = '';
  $('game-modal').classList.add('drawguess');

  const frame = document.createElement('iframe');
  frame.className = 'drawguess-frame';
  frame.title = '热梗你画我猜 · 画师摊位';
  frame.setAttribute('allow', 'clipboard-write');
  frame.src = `./draw-guess/?embed=1&name=${encodeURIComponent('金碧街客')}`;
  body.appendChild(frame);
  drawGuessFrame = frame;

  const status = document.createElement('span');
  status.id = 'drawguess-status';
  status.className = 'minigame-msg drawguess-status';
  status.textContent = '正在铺开画签…';
  foot.appendChild(status);
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'drawguess-back';
  back.textContent = '返回夜市';
  back.addEventListener('click', closeAllModals);
  foot.appendChild(back);

  drawGuessReadyTimer = setTimeout(() => {
    if (drawGuessFrame === frame) setDrawGuessStatus('云服务连接较慢，若画面空白请检查网络后关闭重开');
  }, 6000);
}

const gameScene = createGameScene($('scene-root'), {
  onNearNpc(def) {
    const prompt = $('interact-prompt');
    if (!def || anyModalOpen()) {
      prompt.classList.add('hidden');
      return;
    }
    $('interact-label').textContent = `与 ${def.name}（${def.title}）对话`;
    prompt.classList.remove('hidden');
  },
  onInteract(npcId) {
    story.startNpc(npcId);
  },
  onModeChange(fly) {
    showToast(fly
      ? '观景视角：WASD 平移 · 空格上升 · C 下降 · Shift 加速 · 拖拽转向 · 滚轮推拉 · 再按 V 返回主角'
      : '已回到主角视角：WASD 行走 · 空格弹跳 · R 翻滚 · 拖拽环视或抬头望天 · V 进入观景视角');
  },
  onSfxToggle(muted) {
    showToast(muted ? '熊猫动作音效已关闭（按 M 开启）' : '熊猫动作音效已开启');
  },
});

const story = createStoryController({
  onToast: showToast,
  onOpenCraft: openCraft,
  // 对话演出：进入/退出电影机位，人物手势与符文特效由场景内导演驱动
  onDialogue(npcId) { gameScene.beginDialogue(npcId); },
  onDialogueEnd() { gameScene.endDialogue(); },
  onOpenMinigame(kind) {
    if (kind === 'chess') {
      $('minigame-title').textContent = '街口对弈 · 简单中国象棋';
      const api = mountXiangqi($('minigame-body'), $('minigame-foot'), () => {
        story.onMinigameWin('chess');
      });
      api.setExitHandler(closeAllModals);
      window.__craftGame.minigame = api;
    } else if (kind === 'sheep') {
      $('minigame-title').textContent = '阿禾摊位 · 羊了个羊（两关）';
      const api = mountSheep($('minigame-body'), $('minigame-foot'), (level) => {
        story.onMinigameWin('sheep', level);
      });
      api.setExitHandler(closeAllModals);
      window.__craftGame.minigame = api;
    }
    openModal('game-modal');
    // 画师摊位需在 openModal 之后挂载，避免被 closeAllModals 的收摊清理一并移除
    if (kind === 'drawGuess') mountDrawGuess();
  },
});

function openCraft() {
  const frame = $('craft-frame');
  if (frame.getAttribute('src') === 'about:blank') {
    // 复用现有 3D 子系统同域页面，择器、9 色分部位敷彩、STL 导出全部保留
    frame.src = '/?region=JINBI_STREET&from=game';
  }
  openModal('craft-modal');
}

// HUD 按钮
$('btn-clues').addEventListener('click', () => openModal('clue-modal'));
$('btn-craft').addEventListener('click', () => {
  if (story.state.craftUnlocked) openCraft();
});
$('btn-guide').addEventListener('click', () => $('guide-panel').classList.toggle('hidden'));
$('btn-guide-close').addEventListener('click', () => $('guide-panel').classList.add('hidden'));

document.querySelectorAll('.guide-item').forEach((btn) => {
  btn.addEventListener('click', () => {
    gameScene.teleportTo(btn.dataset.npc);
    $('guide-panel').classList.add('hidden');
    showToast(`已行至 ${NPC_DEFS.find((n) => n.id === btn.dataset.npc)?.name || ''} 附近`);
  });
});

$('interact-prompt').addEventListener('click', () => {
  const near = gameScene.getNearNpc();
  if (near) story.startNpc(near);
});

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', closeAllModals);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && anyModalOpen()) closeAllModals();
});

// 暴露给主项目接入与自动化验收读取（只读调试句柄）
window.__craftGame = { scene: gameScene, story, closeAllModals };

// 打开引导提示
showToast('金碧正街夜色已深：WASD 行走 · 空格跳跃 · 抬头可望月与烟花 · 按 V 进入观景视角');
