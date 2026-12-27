/**
 * 3D 器物定制子系统 - 前端交互逻辑（两步流程：壹 择器 → 贰 敷彩）
 *
 * 第一步仅展示两款器物选择卡片（川渝熊猫手环、荆楚神龙项链），不创建 3D 画布；
 * 第二步一次只显示一件选中器物的 Three.js 预览：
 *   - 拖拽旋转、滚轮缩放，按需渲染，无多余动画
 *   - 分部位多色搭配：GLB 含 4 个白色材质槽，选择部位后从 9 款中国传统色中分别着色
 *     （仅改前端材质，不写 STL / G-code；支持一键搭配、灰模与白色还原）
 *   - 一键导出 STL：触发系统保存窗口，用户自选文件夹 / U 盘路径
 *   - 所有操作静默上报 /api/events，供后期 Agent 介绍与数据收集使用
 *
 * 建模由后台 Tripo + Blender 完成；前端只消费 preview.glb 与 export.stl。
 * 前后端分离：可通过 window.CRAFT_API_BASE 或 ?api= 指定后端地址。
 *
 * // TODO: 接力扩展点 - 后续接入隐私同意开关（consent 布尔前置取得后再上报事件）
 * // TODO: 接力扩展点 - 后续对接主项目通关入口 / 游戏主流程（当前阶段不开发游戏逻辑）
 * // TODO: 接力扩展点 - 后续加入 Agent 文化介绍与统计分析后台（事件已带 region / model_id / color_id）
 * // TODO: 接力扩展点 - 后续多语言（把中文 UI 文案抽离为 i18n 字典）
 * // TODO: 接力扩展点 - 后续增加更多器物（仅后端 model_config.json 增配，本端自动渲染）
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** 解析后端 API 根地址，支持独立部署前端时覆盖。 */
function resolveApiBase() {
  const fromQuery = new URLSearchParams(location.search).get('api');
  if (fromQuery) return fromQuery.replace(/\/+$/, '');
  if (window.CRAFT_API_BASE) return String(window.CRAFT_API_BASE).replace(/\/+$/, '');
  if (location.port === '8000' || location.port === '') return location.origin;
  return 'http://127.0.0.1:8000';
}

const API_BASE = resolveApiBase();

/** 中性灰模：用于查看浮雕与纹路细节，不计入 9 款传统色，也不写入 STL / G-code。 */
const CLAY_GRAY = '#9AA3AE';

/** 地区标识（可选）：由主文化体验前端通过 ?region= 或 window.CRAFT_REGION 透传，不通过 IP 推断。 */
const REGION = (
  new URLSearchParams(location.search).get('region') ||
  (window.CRAFT_REGION ? String(window.CRAFT_REGION) : '')
).slice(0, 64) || null;

/** 获取或创建随机会话 ID（仅存 sessionStorage，不含设备唯一标识）。 */
function getOrCreateSessionId() {
  const key = 'craft3d_session_id';
  let sid = sessionStorage.getItem(key);
  if (!sid) {
    sid = crypto.randomUUID ? crypto.randomUUID() : `s-${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem(key, sid);
  }
  return sid;
}

const PART_COUNT = 4; // GLB 材质槽数量（Part_0_Body ... Part_3_Accent）

/** 一键搭配推荐组合：从 9 款传统色中取 4 色分给 4 个部位，保证对比协调。 */
const AUTO_MATCH_SETS = [
  ['zhusha', 'tenghuang', 'shiqing', 'yuebai'],
  ['yanzhi', 'zheshi', 'shilv', 'dailan'],
  ['shiqing', 'yuebai', 'zhusha', 'xuanmo'],
  ['tenghuang', 'dailan', 'yanzhi', 'shilv'],
];
let autoMatchIndex = 0;

/** 择器卡片上的国风线描插画（纯 SVG，与真实 Tripo 模型造型对应）。 */
const CARD_ART = {
  chuanyu_bracelet: `
    <svg viewBox="0 0 420 250" aria-hidden="true">
      <g fill="none" stroke="#6b4b32" stroke-linecap="round">
        <circle cx="210" cy="125" r="86" stroke-width="2" opacity="0.65"/>
        <circle cx="210" cy="125" r="74" stroke-width="1.2" opacity="0.45"/>
        <circle cx="210" cy="125" r="58" stroke-width="12" opacity="0.22"/>
        <circle cx="210" cy="125" r="58" stroke-width="1.5" opacity="0.65"/>
        <path d="M210 30 Q222 14 234 28 Q222 36 210 30 Z" fill="#a93226" opacity="0.65" stroke="none"/>
        <path d="M186 24 Q196 8 206 22 M232 24 Q244 8 254 24" stroke="#a93226" stroke-width="2" opacity="0.6"/>
        <g fill="#3b3732" opacity="0.72" stroke="none">
          <circle cx="210" cy="48" r="16"/><circle cx="197" cy="35" r="6"/><circle cx="223" cy="35" r="6"/>
          <ellipse cx="204" cy="47" rx="3" ry="4" fill="#faf5e9"/><ellipse cx="216" cy="47" rx="3" ry="4" fill="#faf5e9"/>
          <ellipse cx="210" cy="53" rx="2.6" ry="2" fill="#faf5e9"/>
        </g>
        <path d="M131 100 Q118 125 131 150 M289 100 Q302 125 289 150" stroke="#a93226" stroke-width="2" opacity="0.55"/>
        <path d="M152 66 L162 76 M268 66 L258 76 M152 184 L162 174 M268 184 L258 174" stroke="#b08a4a" stroke-width="1.5" opacity="0.7"/>
      </g>
    </svg>`,
  jingchu_pendant: `
    <svg viewBox="0 0 420 250" aria-hidden="true">
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="M210 18 C210 34 210 40 210 46" stroke="#6b4b32" stroke-width="2"/>
        <circle cx="210" cy="50" r="7" stroke="#b08a4a" stroke-width="2"/>
        <path d="M210 57 C165 92 138 130 138 162 C138 198 170 226 210 232 C250 226 282 198 282 162 C282 130 255 92 210 57 Z"
              fill="#2e5c8a" fill-opacity="0.10" stroke="#6b4b32" stroke-width="2"/>
        <path d="M210 68 C174 100 153 134 153 162 C153 190 178 214 210 220 C242 214 267 190 267 162 C267 134 246 100 210 68 Z"
              stroke="#2e5c8a" stroke-width="1.2" opacity="0.65"/>
        <path d="M158 168 Q180 156 200 168 Q220 180 240 168 Q258 158 263 164" stroke="#2e5c8a" stroke-width="1.8" opacity="0.6"/>
        <path d="M164 186 Q186 174 206 186 Q226 198 246 186" stroke="#2e5c8a" stroke-width="1.4" opacity="0.5"/>
        <path d="M210 92 L210 196 M202 172 L218 172 M205 178 L215 178" stroke="#6b4b32" stroke-width="3"/>
        <path d="M210 92 L204 104 L210 108 L216 104 Z" fill="#a93226" opacity="0.75" stroke="none"/>
      </g>
    </svg>`,
};

/** 器物卡片的一句话说明（仅择器页展示，不影响后端配置源）。 */
const CARD_DESC = {
  chuanyu_bracelet: '川渝熊猫 · 祥云火焰 · 内圈密纹',
  jingchu_pendant: '荆楚神龙 · 水波越王剑 · 大型水滴',
};

const state = {
  sessionId: getOrCreateSessionId(),
  models: [],
  palette: [],
  selectedModel: null,
  // model_id -> [color_id | 'clay_gray' | null, ...]，按材质槽索引；null 表示固定白色
  colorsByModel: {},
  activePartByModel: {},
  activePreview: null, // 当前唯一 Three.js 预览实例
};

const dom = {
  stageSelect: document.getElementById('stage-select'),
  stageCustomize: document.getElementById('stage-customize'),
  step1: document.getElementById('step-1'),
  step2: document.getElementById('step-2'),
  modelCards: document.getElementById('model-cards'),
  customizeTitle: document.getElementById('customize-title'),
  viewportName: document.getElementById('viewport-name'),
  viewport: document.getElementById('viewport'),
  btnBack: document.getElementById('btn-back'),
  partTabs: document.getElementById('part-tabs'),
  palette: document.getElementById('palette'),
  autoMatch: document.getElementById('btn-auto-match'),
  resetWhite: document.getElementById('btn-reset-white'),
  clay: document.getElementById('btn-clay'),
  exportBtn: document.getElementById('btn-export'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;

function showToast(message, kind = 'info') {
  dom.toast.textContent = message;
  dom.toast.className = `toast ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), 4000);
}

/** 异步上报埋点事件，失败只写控制台，不阻断业务交互。 */
function sendEvent(eventType, extra = {}) {
  const payload = {
    session_id: state.sessionId,
    region: REGION,
    event_type: eventType,
    status: 'ok',
    consent: false, // TODO: 接力扩展点 - 后续接入隐私同意开关
    ...extra,
  };
  fetch(`${API_BASE}/api/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch((err) => console.warn('[event] 上报失败:', err));
}

/** 统一 JSON 请求封装，接口错误抛出可读信息。 */
async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, options);
  const text = await response.text();
  let data = {};
  if (text) {
    try { data = JSON.parse(text); } catch { data = { detail: text }; }
  }
  if (!response.ok) {
    const detail = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail || data);
    throw new Error(detail || `HTTP ${response.status}`);
  }
  return data;
}

// ============================================================================
// 单个 Three.js 预览（一次只创建一个场景，切换器物时完整释放）
// ============================================================================

const gltfLoader = new GLTFLoader();

function createPreview(viewportEl, model) {
  const scene = new THREE.Scene();
  // 透明画布：透出宣纸底纹，让白模与国风背景自然融合
  scene.background = null;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
  const cam = model.camera || {};
  camera.position.set(...(Array.isArray(cam.position) && cam.position.length === 3 ? cam.position : [0, 0.3, 2.9]));

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  viewportEl.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.enablePan = false;
  controls.minDistance = 1.2;
  controls.maxDistance = 6.0;
  controls.target.set(...(Array.isArray(cam.target) && cam.target.length === 3 ? cam.target : [0, 0, 0]));

  scene.add(new THREE.HemisphereLight(0xfffaf0, 0x8a795f, 2.3));
  const keyLight = new THREE.DirectionalLight(0xfff8ea, 2.4);
  keyLight.position.set(3, 4, 5);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xdbe6f0, 0.85);
  fillLight.position.set(-3, -1, -3);
  scene.add(fillLight);

  const render = () => renderer.render(scene, camera);
  controls.addEventListener('change', render);
  const resizeObserver = new ResizeObserver(() => {
    const w = viewportEl.clientWidth || 480;
    const h = viewportEl.clientHeight || 540;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    render();
  });
  resizeObserver.observe(viewportEl);

  let glbObject = null;
  let currentHexes = [];
  let disposed = false;

  /** 按材质槽分别着色；slotHexes[slot] 为 null 时恢复固定白色。 */
  function applyColors(slotHexes) {
    currentHexes = slotHexes || [];
    if (!glbObject || disposed) return;
    glbObject.traverse((obj) => {
      if (!obj.isMesh || !obj.userData.baseMaterial) return;
      const slot = obj.userData.slotIndex || 0;
      const hex = currentHexes[slot] || '#FFFFFF';
      const base = obj.userData.baseMaterial;
      if (Array.isArray(base)) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        obj.material = base.map((m) => {
          const clone = m.clone();
          if (clone.color) clone.color.set(hex);
          return clone;
        });
      } else {
        if (obj.material && obj.material !== base) obj.material.dispose();
        const material = base.clone();
        if (material.color) material.color.set(hex);
        obj.material = material;
      }
    });
    render();
  }

  /** 释放场景、监听器与 WebGL 资源，避免切换器物时残留画布。 */
  function dispose() {
    disposed = true;
    resizeObserver.disconnect();
    controls.dispose();
    if (glbObject) {
      glbObject.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const bases = Array.isArray(obj.userData.baseMaterial)
          ? obj.userData.baseMaterial
          : [obj.userData.baseMaterial];
        [...mats, ...bases].forEach((m) => m?.dispose?.());
      });
    }
    renderer.dispose();
    renderer.domElement.remove();
  }

  function load() {
    const hint = viewportEl.querySelector('.viewport-hint');
    gltfLoader.load(
      `${API_BASE}/api/models/${model.id}/glb`,
      (gltf) => {
        if (disposed) return;
        const object = gltf.scene;
        const box = new THREE.Box3().setFromObject(object);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 1.9 / maxDim;
        object.scale.setScalar(scale);
        object.position.sub(center.multiplyScalar(scale));
        let fallbackSlot = 0;
        object.traverse((obj) => {
          if (!obj.isMesh) return;
          const firstMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          const match = /Part_(\d+)/.exec(firstMat?.name || '');
          obj.userData.slotIndex = match ? Number(match[1]) : fallbackSlot;
          fallbackSlot += 1;
          obj.userData.baseMaterial = Array.isArray(obj.material)
            ? obj.material.map((m) => m.clone())
            : obj.material.clone();
        });
        glbObject = object;
        scene.add(object);
        controls.update();
        applyColors(currentHexes);
        if (hint) hint.classList.add('hidden');
        render();
      },
      undefined,
      (err) => {
        if (disposed) return;
        console.error('[GLB] 加载失败:', err);
        if (hint) hint.textContent = '模型加载失败，请检查服务或资产文件';
        showToast(`${model.name} 预览加载失败`, 'error');
        sendEvent('error', { model_id: model.id, status: 'error', detail: { scope: 'glb_load' } });
      }
    );
  }

  return { load, applyColors, dispose };
}

// ============================================================================
// 第一步：择器卡片
// ============================================================================

function renderModelCards() {
  dom.modelCards.innerHTML = '';
  state.models.forEach((model) => {
    const card = document.createElement('article');
    card.className = 'model-card';
    card.dataset.modelId = model.id;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `选择${model.name}`);
    card.innerHTML = `
      <div class="card-art">${CARD_ART[model.id] || ''}</div>
      <div class="card-body">
        <div>
          <h3 class="card-title"></h3>
          <p class="card-desc"></p>
        </div>
        <span class="card-cta">择此器 →</span>
      </div>
    `;
    card.querySelector('.card-title').textContent = model.name;
    card.querySelector('.card-desc').textContent = CARD_DESC[model.id] || '';
    card.addEventListener('click', () => selectModel(model));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectModel(model);
      }
    });
    dom.modelCards.appendChild(card);
  });
}

function showStage(name) {
  const isCustomize = name === 'customize';
  dom.stageSelect.classList.toggle('hidden', isCustomize);
  dom.stageCustomize.classList.toggle('hidden', !isCustomize);
  dom.step1.classList.toggle('active', !isCustomize);
  dom.step1.classList.toggle('done', isCustomize);
  dom.step2.classList.toggle('active', isCustomize);
}

// ============================================================================
// 第二步：分部位配色、9 款传统色、一键导出
// ============================================================================

function renderPalette() {
  dom.palette.innerHTML = '';
  state.palette.forEach((color) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'color-btn';
    btn.dataset.colorId = color.id;
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.backgroundColor = color.hex;
    const label = document.createElement('span');
    label.textContent = color.name;
    btn.append(swatch, label);
    btn.addEventListener('click', () => changeColor(color));
    dom.palette.appendChild(btn);
  });
  syncPaletteActive();
}

/** 当前选中器物的部位定义（来自 model_config.json，缺省时给通用名称）。 */
function partsOf(model) {
  if (model?.parts?.length) return model.parts;
  return ['主体', '外圈', '核心', '点缀'].map((name, slot) => ({ id: `part_${slot}`, name, slot }));
}

function colorHexById(id) {
  if (id === 'clay_gray') return CLAY_GRAY;
  return state.palette.find((c) => c.id === id)?.hex || null;
}

/** 把某器物各部位的颜色 ID 数组转成 Three.js 材质颜色数组。 */
function slotHexesFor(modelId) {
  return (state.colorsByModel[modelId] || []).map((id) => colorHexById(id));
}

function renderPartTabs() {
  dom.partTabs.innerHTML = '';
  const model = state.selectedModel;
  if (!model) return;
  partsOf(model).forEach((part) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'part-btn';
    btn.dataset.slot = String(part.slot);
    const dot = document.createElement('span');
    dot.className = 'part-dot';
    const label = document.createElement('span');
    label.textContent = part.name;
    btn.append(dot, label);
    btn.addEventListener('click', () => selectPart(part.slot));
    dom.partTabs.appendChild(btn);
  });
  syncPartTabsActive();
}

function syncPartTabsActive() {
  const model = state.selectedModel;
  if (!model) return;
  const activeSlot = state.activePartByModel[model.id] ?? 0;
  const slots = state.colorsByModel[model.id] || [];
  dom.partTabs.querySelectorAll('.part-btn').forEach((btn) => {
    const slot = Number(btn.dataset.slot);
    btn.classList.toggle('active', slot === activeSlot);
    const hex = colorHexById(slots[slot]) || '#FFFFFF';
    btn.querySelector('.part-dot').style.backgroundColor = hex;
  });
}

function syncPaletteActive() {
  const model = state.selectedModel;
  const activeId = model
    ? (state.colorsByModel[model.id] || [])[state.activePartByModel[model.id] ?? 0] || null
    : null;
  dom.palette.querySelectorAll('.color-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.colorId === activeId);
  });
  dom.clay.classList.toggle('active', activeId === 'clay_gray');
}

/** 统计主色取第一个非中性传统色；中性灰模 / 白色记为 null。 */
function paletteColorId(modelId) {
  const found = (state.colorsByModel[modelId] || []).find(
    (value) => value && value !== 'clay_gray'
  );
  return found || null;
}

/** 埋点明细：记录每个部位对应的颜色，便于后期审美偏好分析。 */
function partColorDetail(modelId) {
  const parts = partsOf(state.models.find((m) => m.id === modelId));
  const slots = state.colorsByModel[modelId] || [];
  const mapping = {};
  parts.forEach((part) => { mapping[part.id] = slots[part.slot] || null; });
  return mapping;
}

/** 择器：只载入被选中的那一款模型，一次只显示一个 3D 画布。 */
function selectModel(model) {
  if (state.activePreview) {
    state.activePreview.dispose();
    state.activePreview = null;
  }
  state.selectedModel = model;
  if (state.activePartByModel[model.id] == null) state.activePartByModel[model.id] = 0;
  if (!state.colorsByModel[model.id]) {
    const count = Math.max(PART_COUNT, partsOf(model).length);
    state.colorsByModel[model.id] = Array(count).fill('clay_gray');
  }

  dom.customizeTitle.textContent = `${model.name} · 敷彩`;
  dom.viewportName.textContent = model.name;
  const hint = dom.viewport.querySelector('.viewport-hint');
  if (hint) {
    hint.textContent = '器物绘制中...';
    hint.classList.remove('hidden');
  }
  renderPartTabs();
  syncPaletteActive();
  showStage('customize');

  state.activePreview = createPreview(dom.viewport, model);
  state.activePreview.applyColors(slotHexesFor(model.id));
  state.activePreview.load();

  sendEvent('select', {
    model_id: model.id,
    color_id: paletteColorId(model.id),
    detail: { parts: partColorDetail(model.id) },
  });
}

/** 返回第一步重择器物，释放当前 3D 场景。 */
function backToSelect() {
  if (state.activePreview) {
    state.activePreview.dispose();
    state.activePreview = null;
  }
  state.selectedModel = null;
  showStage('select');
}

function selectPart(slot) {
  const model = state.selectedModel;
  if (!model) return;
  state.activePartByModel[model.id] = slot;
  syncPartTabsActive();
  syncPaletteActive();
}

/** 给当前选中的部位上色；不同部位可分别选择不同传统色。 */
function changeColor(color) {
  const model = state.selectedModel;
  if (!model) return;
  const modelId = model.id;
  const slot = state.activePartByModel[modelId] ?? 0;
  state.colorsByModel[modelId][slot] = color.id;
  state.activePreview?.applyColors(slotHexesFor(modelId));
  syncPartTabsActive();
  syncPaletteActive();
  sendEvent('color_change', {
    model_id: modelId,
    color_id: paletteColorId(modelId),
    detail: { active_part: partsOf(model)[slot]?.id, parts: partColorDetail(modelId) },
  });
}

/** 一键搭配：按推荐传统色组合给四个部位分别上色。 */
function autoMatch() {
  const model = state.selectedModel;
  if (!model || state.palette.length < 4) return;
  const modelId = model.id;
  const set = AUTO_MATCH_SETS[autoMatchIndex % AUTO_MATCH_SETS.length];
  autoMatchIndex += 1;
  const validIds = new Set(state.palette.map((c) => c.id));
  state.colorsByModel[modelId] = set.map((id) => (validIds.has(id) ? id : null));
  state.activePreview?.applyColors(slotHexesFor(modelId));
  syncPartTabsActive();
  syncPaletteActive();
  showToast('已应用传统色搭配，可继续点选部位微调', 'success');
  sendEvent('color_change', {
    model_id: modelId,
    color_id: paletteColorId(modelId),
    detail: { auto_match: true, parts: partColorDetail(modelId) },
  });
}

/** 切换中性预览（灰模 / 白色）；color_id 记 null，避免混入传统色偏好统计。 */
function setNeutral(mode) {
  const model = state.selectedModel;
  if (!model) return;
  const modelId = model.id;
  state.colorsByModel[modelId] = Array(PART_COUNT).fill(mode === 'clay_gray' ? 'clay_gray' : null);
  state.activePreview?.applyColors(slotHexesFor(modelId));
  syncPartTabsActive();
  syncPaletteActive();
  sendEvent('color_change', {
    model_id: modelId,
    color_id: null,
    detail: { neutral_preview: mode, parts: partColorDetail(modelId) },
  });
}

function resetWhite() {
  setNeutral('white');
}

function setClay() {
  setNeutral('clay_gray');
}

/** 生成带器物名与时间戳的导出文件名。 */
function buildExportFilename(modelName) {
  const safe = modelName.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_');
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${safe}_${stamp}.stl`;
}

/** 浏览器普通下载：用于不支持或禁止 File System Access API 的内嵌预览环境。 */
function downloadStlBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // 16–19 MB 的 STL 在低速设备上也可能尚未开始读取，延后释放避免空文件。
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** 一键导出选中器物的预置 STL；保存窗口不可用时自动转为浏览器下载。 */
async function exportSelectedStl() {
  const model = state.selectedModel;
  if (!model) return;
  const suggestedName = buildExportFilename(model.name);
  const colorId = paletteColorId(model.id);
  let saveMode = 'download';
  let fallbackReason = '';
  dom.exportBtn.disabled = true;
  try {
    const response = await fetch(`${API_BASE}/api/models/${model.id}/stl`);
    if (!response.ok) throw new Error(`下载 STL 失败（HTTP ${response.status}）`);
    const blob = await response.blob();
    if (!blob.size) throw new Error('STL 文件为空，请重新生成资产');

    // 游戏通过 iframe 嵌入本子系统；部分浏览器允许选择文件，却拒绝 createWritable。
    // 内嵌环境优先走普通下载，避免保存窗口选完后才报“导出失败”。
    const embedded = window.self !== window.top;
    if (!embedded && typeof window.showSaveFilePicker === 'function') {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName,
          types: [{ description: 'STL 3D 打印模型', accept: { 'model/stl': ['.stl'] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        saveMode = 'picker';
      } catch (err) {
        if (err && err.name === 'AbortError') {
          showToast('已取消导出');
          return;
        }
        // NotAllowedError / SecurityError 等平台限制不应中断导出，降级为普通下载。
        fallbackReason = String(err?.message || err?.name || '保存窗口不可用').slice(0, 200);
        downloadStlBlob(blob, suggestedName);
      }
    } else {
      downloadStlBlob(blob, suggestedName);
    }

    showToast(
      saveMode === 'picker' ? `已导出：${suggestedName}` : `已导出到浏览器下载目录：${suggestedName}`,
      'success',
    );
    sendEvent('export', {
      model_id: model.id,
      color_id: colorId,
      status: 'ok',
      detail: { save_mode: saveMode, fallback_reason: fallbackReason || null, parts: partColorDetail(model.id) },
    });
  } catch (err) {
    const message = String(err?.message || '网络或文件写入异常，请稍后重试');
    console.error('[export] 失败:', err);
    showToast(`导出失败：${message}`, 'error');
    sendEvent('export', {
      model_id: model.id,
      color_id: colorId,
      status: 'error',
      detail: { message: message.slice(0, 200), parts: partColorDetail(model.id) },
    });
  } finally {
    dom.exportBtn.disabled = false;
  }
}

dom.btnBack.addEventListener('click', backToSelect);
dom.autoMatch.addEventListener('click', autoMatch);
dom.resetWhite.addEventListener('click', resetWhite);
dom.clay.addEventListener('click', setClay);
dom.exportBtn.addEventListener('click', exportSelectedStl);

async function init() {
  try {
    const data = await apiRequest('/api/models');
    state.models = data.models || [];
    state.palette = data.palette || [];
    renderModelCards();
    renderPalette();
    showStage('select');
  } catch (err) {
    showToast(`无法加载器物列表：${err.message}`, 'error');
    sendEvent('error', { status: 'error', detail: { scope: 'init_models' } });
  }
}

init();
