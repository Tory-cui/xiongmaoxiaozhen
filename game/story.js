/**
 * 金碧正街 · 剧情、人物对话与任务状态机
 *
 * 主线：棋翁老陈（象棋→线索一）→ 摊主阿禾（羊了个羊→线索二）
 *      → 说书人柳先生（听故事→直接获得「手环与项链的选择权」）→ 随时打开 3D 器物定制
 * 第四位画师对话后接入联机小游戏「热梗你画我猜」（iframe + postMessage），不阻塞主线。
 *
 * 进度保存在 localStorage，刷新后仍可随时查看已获得的线索与器物选择权。
 *
 * // TODO: 接力扩展点 - 后续对接主文化体验项目存档与 region 透传
 * // TODO: 接力扩展点 - 后续把剧情事件写入 event_log 供 LongCat 分析
 * // 已接入：画师摊位「热梗你画我猜」通过 onOpenMinigame('drawGuess') 打开，回合结果由 postMessage 回传
 */

const STORAGE_KEY = 'jinbi_game_state_v1';

export const CLUES = {
  chess: {
    title: '线索一 · 棋枰纹路',
    text: '老陈抚着棋盘边缘的云纹道：「金碧正街依山叠阶，外圈悬浮纹、内圈密纹，皆从这山城石阶与吊脚楼的雕花里化来。想取器物之形，先往中街走一遭。」',
  },
  sheep: {
    title: '线索二 · 三合之数',
    text: '阿禾把三枚同纹牌收进袖中：「三纹相合，方成器形。川渝的火焰熊猫、荆楚的水纹神龙，都要分部位敷彩才见神韵。下街柳先生知晓旧事，去听他一说。」',
  },
  sheep2: {
    title: '线索二 · 叠层之巧',
    text: '第二关三十张牌四层叠压，阿禾缓缓道：「先清顶层、再谋全局，恰如 3D 打印逐层堆叠，器物纹样也须层层分明。这份耐心，正是山城匠人的本事。」',
  },
  story: {
    title: '线索三 · 器物选择权',
    text: '柳先生将一枚刻有「器」字的木牌交与你：凭此可随时择取「川渝熊猫手环」或「荆楚神龙项链」，分部位敷上九款传统色，并一键导出 STL 文件用于 3D 打印。',
  },
};

const PORTRAITS = {
  chess: `<svg viewBox="0 0 130 150"><circle cx="65" cy="62" r="34" fill="#f0c9a5"/><path d="M31 56 Q35 20 65 20 Q95 20 99 56 Q80 40 65 42 Q50 40 31 56Z" fill="#d8d3c8"/><path d="M40 42 Q65 18 90 42 L84 32 Q65 14 46 32Z" fill="#3b4a55"/><circle cx="53" cy="60" r="3" fill="#2b231d"/><circle cx="77" cy="60" r="3" fill="#2b231d"/><path d="M56 76 Q65 84 74 76" stroke="#2b231d" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M52 82 Q65 124 78 82 Q65 94 52 82Z" fill="#e8e2d5"/><path d="M24 150 Q28 102 65 102 Q102 102 106 150Z" fill="#8a7b64"/></svg>`,
  sheep: `<svg viewBox="0 0 130 150"><circle cx="65" cy="62" r="34" fill="#f0c9a5"/><path d="M25 48 Q65 10 105 48Z" fill="#d8b77a"/><circle cx="53" cy="60" r="3" fill="#2b231d"/><circle cx="77" cy="60" r="3" fill="#2b231d"/><path d="M56 76 Q65 84 74 76" stroke="#2b231d" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M24 150 Q28 102 65 102 Q102 102 106 150Z" fill="#c4684b"/><path d="M48 108 L82 108 L78 148 L52 148Z" fill="#f2e5c9"/></svg>`,
  story: `<svg viewBox="0 0 130 150"><circle cx="65" cy="62" r="34" fill="#f0c9a5"/><path d="M34 38 Q65 12 96 38 L96 48 L34 48Z" fill="#2b3a4a"/><rect x="24" y="42" width="82" height="7" rx="2" fill="#2b3a4a"/><circle cx="53" cy="60" r="3" fill="#2b231d"/><circle cx="77" cy="60" r="3" fill="#2b231d"/><path d="M56 76 Q65 84 74 76" stroke="#2b231d" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M52 82 Q65 122 78 82 Q65 94 52 82Z" fill="#e8e2d5"/><path d="M24 150 Q28 102 65 102 Q102 102 106 150Z" fill="#4b5d73"/></svg>`,
  artist: `<svg viewBox="0 0 130 150"><circle cx="65" cy="62" r="34" fill="#f0c9a5"/><path d="M30 54 Q32 20 65 20 Q98 20 100 54 Q80 38 65 40 Q50 38 30 54Z" fill="#2b231d"/><circle cx="65" cy="23" r="11" fill="#2b231d"/><circle cx="53" cy="60" r="3" fill="#2b231d"/><circle cx="77" cy="60" r="3" fill="#2b231d"/><path d="M56 76 Q65 84 74 76" stroke="#2b231d" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M24 150 Q28 102 65 102 Q102 102 106 150Z" fill="#6d5a80"/></svg>`,
};

const NPC_NAMES = {
  chess: '老陈 · 街口棋翁',
  sheep: '阿禾 · 中街摊主',
  story: '柳先生 · 说书人',
  artist: '画师 · 街尾绘者',
};

const STORY_PAGES = [
  '诸位且听我说一段金碧正街的旧事。这街依山而起，一层石阶一层吊脚楼，檐角挑着暮色，灯笼照着巴渝人家的烟火。老辈讲，山里出器物，器物里藏着山水。',
  '川渝那一带，熊猫戏竹、火焰映石，纹样热烈而灵动；荆楚那边，水系神龙盘绕波浪，越王勾践剑沉静其中，优雅而厚重。一热一静，恰如这山城的朝暮。',
  '早年间，匠人把这两件信物刻进木牌：谁能走完这条金碧街，解了棋局、过了三消、听完这段书，便可择一器、敷传统色，带一份山地风骨回家。今日，这枚「器物选择权」便交到你手里了。',
];

function defaultState() {
  return { chessWon: false, sheepLevel2Won: false, sheepWon: false, storyHeard: false, craftUnlocked: false, clues: [], artistMet: false };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return { ...defaultState(), ...JSON.parse(raw) };
  } catch {
    return defaultState();
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function createStoryController({ onOpenMinigame, onToast, onOpenCraft, onDialogue, onDialogueEnd }) {
  const state = loadState();
  const dom = {
    questText: document.getElementById('quest-text'),
    questProgress: document.getElementById('quest-progress'),
    clueCount: document.getElementById('clue-count'),
    craftBtn: document.getElementById('btn-craft'),
    clueList: document.getElementById('clue-list'),
    dialogModal: document.getElementById('dialog-modal'),
    dialogPortrait: document.getElementById('dialog-portrait'),
    dialogSpeaker: document.getElementById('dialog-speaker'),
    dialogText: document.getElementById('dialog-text'),
    dialogOptions: document.getElementById('dialog-options'),
    clueModal: document.getElementById('clue-modal'),
  };

  function addClue(key) {
    if (state.clues.includes(key)) return;
    state.clues.push(key);
    saveState(state);
    refreshHud();
  }

  function refreshHud() {
    dom.clueCount.textContent = String(state.clues.length);
    if (state.craftUnlocked) {
      dom.craftBtn.disabled = false;
      dom.craftBtn.classList.remove('locked');
      dom.craftBtn.textContent = '器物选择权 · 查看';
    } else {
      dom.craftBtn.disabled = true;
      dom.craftBtn.classList.add('locked');
      dom.craftBtn.textContent = '器物选择权 · 未解锁';
    }

    let text;
    if (!state.chessWon) text = '沿金碧正街前行，与街口的老陈对弈一局，赢取第一条线索。';
    else if (!state.sheepWon) text = '往中街找摊主阿禾，挑战一局简易「羊了个羊」。';
    else if (!state.storyHeard) text = '到下街听柳先生说一段金碧旧事，领取器物选择权。';
    else text = '已获器物选择权：随时点击右上角「器物选择权」择器、敷彩并导出 STL 打印。';
    dom.questText.textContent = text;

    const steps = ['chess', 'sheep', 'story', 'craft'];
    const done = {
      chess: state.chessWon,
      sheep: state.sheepWon,
      story: state.storyHeard,
      craft: state.craftUnlocked,
    };
    const firstPending = steps.find((s) => !done[s]);
    dom.questProgress.querySelectorAll('.q-step').forEach((el) => {
      const key = el.dataset.step;
      el.classList.toggle('done', !!done[key]);
      el.classList.toggle('active', key === firstPending);
    });

    dom.clueList.innerHTML = '';
    if (!state.clues.length) {
      dom.clueList.innerHTML = '<p class="clue-empty">尚未拾得线索。与街上的人物交谈、完成小游戏即可获得。</p>';
    } else {
      state.clues.forEach((key) => {
        const c = CLUES[key];
        const item = document.createElement('div');
        item.className = 'clue-item';
        item.innerHTML = `<h3></h3><p></p>`;
        item.querySelector('h3').textContent = c.title;
        item.querySelector('p').textContent = c.text;
        dom.clueList.appendChild(item);
      });
    }
  }

  // 对话文字打字机（点击文字可立即显示全文）
  let typeTimer = null;
  function stopTypewriter() {
    if (typeTimer) { clearInterval(typeTimer); typeTimer = null; }
  }
  function typeDialogText(text) {
    stopTypewriter();
    dom.dialogText.dataset.full = text;
    dom.dialogText.textContent = '';
    let i = 0;
    typeTimer = setInterval(() => {
      i += 1;
      dom.dialogText.textContent = text.slice(0, i);
      if (i >= text.length) stopTypewriter();
    }, 22);
  }
  dom.dialogText.addEventListener('click', () => {
    if (typeTimer) {
      stopTypewriter();
      dom.dialogText.textContent = dom.dialogText.dataset.full || '';
    }
  });

  function closeDialog() {
    stopTypewriter();
    const wasOpen = !dom.dialogModal.classList.contains('hidden');
    dom.dialogModal.classList.add('hidden');
    document.body.classList.remove('cinematic');
    if (wasOpen) onDialogueEnd?.();
  }

  function showDialog(npcId, text, options) {
    dom.dialogPortrait.innerHTML = PORTRAITS[npcId] || '';
    dom.dialogSpeaker.textContent = NPC_NAMES[npcId] || '';
    typeDialogText(text);
    dom.dialogOptions.innerHTML = '';
    options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `dlg-btn${opt.primary ? ' primary' : ''}`;
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        if (opt.action) opt.action();
        else closeDialog();
      });
      dom.dialogOptions.appendChild(btn);
    });
    // 进入电影式对话：黑边、人物动作、符文特效与运镜
    document.body.classList.add('cinematic');
    onDialogue?.(npcId);
    dom.dialogModal.classList.remove('hidden');
  }

  function startStoryPages() {
    let page = 0;
    const next = () => {
      page += 1;
      if (page < STORY_PAGES.length) {
        showDialog('story', STORY_PAGES[page], [
          { label: '继续听', action: next },
          { label: '稍后再听' },
        ]);
      } else {
        state.storyHeard = true;
        state.craftUnlocked = true;
        addClue('story');
        showDialog('story', '「木牌给你了。择一器、敷其彩，导出STL便可拿去打印。往后随时点右上角都能再打开。」', [
          {
            label: '立即择器敷彩',
            primary: true,
            action: () => { closeDialog(); onOpenCraft?.(); },
          },
          { label: '先再逛逛金碧正街' },
        ]);
        onToast?.('已获得「手环与项链的选择权」，右上角可随时查看');
      }
    };
    showDialog('story', STORY_PAGES[0], [
      { label: '继续听', action: next },
      { label: '稍后再听' },
    ]);
  }

  function startNpc(npcId) {
    if (npcId === 'chess') {
      if (state.chessWon) {
        showDialog('chess', '「这局你赢得漂亮。老朽再摆一盘？不过线索已交到你手上了。」', [
          { label: '再对弈一局', action: () => { closeDialog(); onOpenMinigame?.('chess'); } },
          { label: '告辞' },
        ]);
      } else {
        showDialog('chess', '「客官留步！老陈在这金碧街口摆了三十年棋。若赢我一局，便送你一条关于器物纹样的线索。难度放得宽，尽管放手来。」', [
          { label: '与老陈对弈', primary: true, action: () => { closeDialog(); onOpenMinigame?.('chess'); } },
          { label: '先逛逛' },
        ]);
      }
    } else if (npcId === 'sheep') {
      if (state.sheepWon) {
        showDialog('sheep', '「三张同纹一合就消，你手气真顺！线索收好了，去下街听柳先生说书吧。」', [
          { label: '再玩一局', action: () => { closeDialog(); onOpenMinigame?.('sheep'); } },
          { label: '告辞' },
        ]);
      } else {
        showDialog('sheep', '「来来来，试试阿禾摊上的三消小玩意儿！第一关轻松热身，第二关四层叠压有点考眼力。凑齐三张同纹就消掉，过关各送一条线索。」', [
          { label: '挑战羊了个羊', primary: true, action: () => { closeDialog(); onOpenMinigame?.('sheep'); } },
          { label: '先看看' },
        ]);
      }
    } else if (npcId === 'story') {
      if (state.storyHeard) {
        showDialog('story', '「器物选择权已在你囊中。点右上角随时可打开，选择器物、分部位敷彩、导出 STL 打印。」', [
          { label: '打开器物选择权', primary: true, action: () => { closeDialog(); onOpenCraft?.(); } },
          { label: '知道了' },
        ]);
      } else {
        startStoryPages();
      }
    } else if (npcId === 'artist') {
      state.artistMet = true;
      saveState(state);
      showDialog('artist', '「我在这街尾画山城暮色，也画器物未成形时的样子。今日先不谈委托——我攒了一沓热梗画签，不如陪我玩一局你画我猜？画的人不许写字，猜的人只管抖机灵。」', [
        {
          label: '来一局热梗你画我猜',
          primary: true,
          action: () => { closeDialog(); onOpenMinigame?.('drawGuess'); },
        },
        { label: '有劳，告辞' },
      ]);
    }
  }

  function onMinigameWin(kind, level = 1) {
    if (kind === 'chess') {
      state.chessWon = true;
      addClue('chess');
      onToast?.('获胜！获得「线索一 · 棋枰纹路」，已收入线索簿');
    } else if (kind === 'sheep') {
      if (Number(level) === 2) {
        state.sheepLevel2Won = true;
        addClue('sheep2');
        onToast?.('第二关通关！获得「线索二 · 叠层之巧」，已收入线索簿');
      } else {
        state.sheepWon = true;
        addClue('sheep');
        onToast?.('第一关通关！获得「线索二 · 三合之数」，可继续挑战第二关');
      }
      saveState(state);
    }
  }

  refreshHud();
  return { state, startNpc, onMinigameWin, refreshHud, addClue, closeDialog };
}
