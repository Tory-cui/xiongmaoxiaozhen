/**
 * 金碧正街 · 3D 场景与第三人称控制器（古朴质感与人物细节增强版）
 *
 * 以重庆金碧正街为蓝本程序化生成山城石阶街道、巴渝吊脚楼、金碧牌坊、灯笼与远山；
 * 通过 Canvas 程序化纹理表现青石板、斑驳灰泥、老木、青瓦与苔痕，
 * 并以黄葛树、竹丛、三角梅、山茶、草丛与石花池填满街道两侧，消除空白。
 * 主角与 4 位 NPC 采用圆润柔和造型并细化交领、腰带流苏、宽袖、五官与身份道具。
 * 支持 WASD / 方向键自由行走、鼠标拖拽环视、滚轮缩放，靠近 NPC 按 E 交互。
 *
 * // TODO: 接力扩展点 - 后续替换为 Blender/Tripo 精模人物与实景贴图
 * // TODO: 接力扩展点 - 后续增加支线 NPC 小游戏与昼夜天气切换
 */

import * as THREE from 'three';
import { createNightSky } from './sky.js';
import { createFireKit, flameScrollTexture } from './fire.js';
import { createPandaSfx } from './panda_sfx.js';

const ROAD_HALF_WIDTH = 5.4;
const Z_START = 38;
const Z_END = -48;

/** 山城坡度：从南端牌坊向北缓升，形成重庆台阶街的层次感。 */
export function groundY(z) {
  return Math.max(0, (42 - z) * 0.055);
}

/** 两侧山坡抬升：越靠外越高，形成梯坡与挡墙层次。 */
function bankY(x, z) {
  const out = Math.max(0, Math.abs(x) - ROAD_HALF_WIDTH - 1.2);
  return groundY(z) + Math.min(3.8, out * 0.13);
}

/** 地表实际高度（与 bank 网格顶点口径一致，避免植被/花池悬空）。 */
function groundAt(x, z) {
  return bankY(x, z) - 0.12;
}

/** NPC 配置：沿街分布，与剧情模块通过 id 对齐。 */
export const NPC_DEFS = [
  { id: 'chess', name: '老陈', title: '街口棋翁', x: -3.3, z: 20, facing: 0.5 },
  { id: 'sheep', name: '阿禾', title: '中街摊主', x: 3.3, z: 0, facing: -0.5 },
  { id: 'story', name: '柳先生', title: '说书人', x: -3.2, z: -22, facing: 0.5 },
  { id: 'artist', name: '画师', title: '街尾绘者', x: 3.3, z: -42, facing: -0.5 },
];

// ============================================================================
// 确定性随机与程序化古朴纹理（全部本地生成，无外部图片依赖）
// ============================================================================

function makeRng(seed = 20261225) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const rng = makeRng();

function canvasTexture(size, draw, repeat = [1, 1]) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 湿润青石板：错缝铺砌、色差、苔痕与雨水浸痕。 */
function stoneTexture() {
  return canvasTexture(512, (ctx, S) => {
    ctx.fillStyle = '#5b574e';
    ctx.fillRect(0, 0, S, S);
    const rows = 8;
    const cols = 4;
    const h = S / rows;
    const w = S / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (w / 2);
      for (let c = -1; c <= cols; c++) {
        const x = c * w + offset + 2.5;
        const y = r * h + 2.5;
        const bw = w - 5;
        const bh = h - 5;
        const base = 128 + Math.floor(rng() * 34);
        ctx.fillStyle = `rgb(${base - 6}, ${base - 3}, ${base - 11})`;
        ctx.fillRect(x, y, bw, bh);
        for (let k = 0; k < 18; k++) {
          ctx.fillStyle = rng() > 0.5 ? 'rgba(255,248,232,0.07)' : 'rgba(40,36,30,0.08)';
          ctx.beginPath();
          ctx.arc(x + rng() * bw, y + rng() * bh, 2 + rng() * 9, 0, Math.PI * 2);
          ctx.fill();
        }
        if (rng() > 0.52) {
          ctx.fillStyle = 'rgba(74,98,56,0.24)';
          ctx.fillRect(x, y + bh - 7, bw, 7);
        }
        ctx.strokeStyle = 'rgba(38,34,28,0.34)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, bw, bh);
      }
    }
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = 'rgba(48,44,38,0.05)';
      ctx.fillRect(rng() * S, 0, 2 + rng() * 6, S);
    }
  }, [3, 26]);
}

/** 斑驳灰泥墙：水渍、剥落露砖与墙脚青苔。 */
function wallTexture() {
  return canvasTexture(512, (ctx, S) => {
    ctx.fillStyle = '#d8cab0';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(118,102,80,0.055)' : 'rgba(255,250,238,0.075)';
      ctx.beginPath();
      ctx.arc(rng() * S, rng() * S, 4 + rng() * 28, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 22; i++) {
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, 'rgba(88,76,58,0.14)');
      g.addColorStop(1, 'rgba(88,76,58,0)');
      ctx.fillStyle = g;
      ctx.fillRect(rng() * S, 0, 3 + rng() * 14, S * (0.35 + rng() * 0.65));
    }
    const mg = ctx.createLinearGradient(0, S * 0.72, 0, S);
    mg.addColorStop(0, 'rgba(82,102,64,0)');
    mg.addColorStop(1, 'rgba(82,102,64,0.36)');
    ctx.fillStyle = mg;
    ctx.fillRect(0, S * 0.72, S, S * 0.28);
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = 'rgba(146,96,74,0.30)';
      ctx.fillRect(rng() * (S - 60), rng() * (S - 40), 30 + rng() * 28, 13 + rng() * 10);
    }
  });
}

/** 老木纹理：竖向木纹、节疤与岁月色差。 */
function woodTexture() {
  return canvasTexture(256, (ctx, S) => {
    ctx.fillStyle = '#7b5437';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 90; i++) {
      const x = rng() * S;
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(46,28,16,0.22)' : 'rgba(198,152,106,0.14)';
      ctx.lineWidth = 1 + rng() * 3;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + (rng() - 0.5) * 14, S * 0.35, x + (rng() - 0.5) * 14, S * 0.7, x + (rng() - 0.5) * 8, S);
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = 'rgba(46,28,16,0.26)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(rng() * S, rng() * S, 5 + rng() * 5, 12 + rng() * 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

/** 小青瓦：瓦楞排列、风化与苔点。 */
function tileTexture() {
  return canvasTexture(256, (ctx, S) => {
    ctx.fillStyle = '#304b49';
    ctx.fillRect(0, 0, S, S);
    const cols = 16;
    const rows = 10;
    const cw = S / cols;
    const rh = S / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const shade = 48 + Math.floor(rng() * 28);
        ctx.fillStyle = `rgb(${shade}, ${shade + 22}, ${shade + 20})`;
        ctx.fillRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
        ctx.fillStyle = 'rgba(220,225,215,0.10)';
        ctx.fillRect(c * cw + 2, r * rh + 2, cw - 4, 2);
        ctx.strokeStyle = 'rgba(20,34,34,0.48)';
        ctx.lineWidth = 1;
        ctx.strokeRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
      }
    }
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(98,120,82,0.18)' : 'rgba(205,205,190,0.08)';
      ctx.beginPath();
      ctx.arc(rng() * S, rng() * S, 2 + rng() * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [2, 2]);
}

/** 坡地土石与草被混合纹理。 */
function bankTexture() {
  return canvasTexture(256, (ctx, S) => {
    ctx.fillStyle = '#6d6a4e';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 620; i++) {
      const green = rng() > 0.45;
      ctx.fillStyle = green
        ? `rgba(${72 + Math.floor(rng() * 34)}, ${96 + Math.floor(rng() * 38)}, ${58 + Math.floor(rng() * 26)}, 0.34)`
        : `rgba(${130 + Math.floor(rng() * 34)}, ${116 + Math.floor(rng() * 26)}, ${88 + Math.floor(rng() * 20)}, 0.20)`;
      ctx.beginPath();
      ctx.arc(rng() * S, rng() * S, 4 + rng() * 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [10, 12]);
}

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    map: opts.map ?? null,
    roughness: opts.roughness ?? 0.86,
    metalness: opts.metalness ?? 0.02,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    flatShading: false,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  });
}

const MATS = {
  wood: mat(0xffffff, { map: woodTexture(), roughness: 0.92 }),
  woodLight: mat(0xc8a47a, { map: woodTexture(), roughness: 0.9 }),
  woodDark: mat(0x6d4b32, { map: woodTexture(), roughness: 0.94 }),
  pillar: mat(0xa64234, { map: woodTexture(), roughness: 0.86 }),
  plaster: mat(0xd89a86, { map: wallTexture(), roughness: 0.96 }),   // 火国暖朱墙
  tile: mat(0xe0b49a, { map: tileTexture(), roughness: 0.84 }),      // 瓦面偏暖
  leafFire: mat(0xa83a2c, { roughness: 0.9, emissive: 0x3a0c08, emissiveIntensity: 0.35 }),
  leafFireLight: mat(0xc8543a, { roughness: 0.9, emissive: 0x40100a, emissiveIntensity: 0.30 }),
  leafFireDark: mat(0x7c2a26, { roughness: 0.92 }),
  gold: mat(0xc69a4b, { roughness: 0.45, metalness: 0.25 }),
  stone: mat(0xffffff, { map: stoneTexture(), roughness: 0.82 }),
  stoneDark: mat(0xa8a092, { map: stoneTexture(), roughness: 0.90 }),
  bank: mat(0xffffff, { map: bankTexture(), roughness: 0.98 }),
  lantern: mat(0xd44836, { roughness: 0.6, emissive: 0xc23a20, emissiveIntensity: 0.75 }),
  lanternGlow: new THREE.MeshBasicMaterial({ color: 0xffb45a }),
  windowLit: new THREE.MeshBasicMaterial({ color: 0xffc87a }),
  bamboo: mat(0x688a5a, { roughness: 0.78 }),
  bambooNode: mat(0x8ca572, { roughness: 0.8 }),
  leaf: mat(0x4b6b48, { roughness: 0.9 }),
  leafLight: mat(0x638655, { roughness: 0.9 }),
  leafDark: mat(0x3b5b3e, { roughness: 0.92 }),
  bark: mat(0x70543d, { map: woodTexture(), roughness: 0.96 }),
  moss: mat(0x5c7a4a, { roughness: 0.98 }),
  soil: mat(0x5d4b39, { roughness: 1 }),
  flowerPink: mat(0xc95b7a, { roughness: 0.8 }),
  flowerRed: mat(0xb83b3b, { roughness: 0.8 }),
  flowerCream: mat(0xf3e4c3, { roughness: 0.8 }),
  skin: mat(0xf0c9a5, { roughness: 0.82 }),
  blush: mat(0xd98b7c, { roughness: 0.9 }),
  eye: mat(0x2b231d, { roughness: 0.5 }),
  clothWhite: mat(0xf3ead8, { roughness: 0.9 }),
  shadow: new THREE.MeshBasicMaterial({ color: 0x2b2118, transparent: true, opacity: 0.18, depthWrite: false }),
};

/** 径向柔光贴图：灯笼光晕、地面暖光与人物特效共用。 */
function softGlowTexture(inner = 'rgba(255,255,255,0.95)', mid = 'rgba(255,255,255,0.38)', size = 96) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, mid);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
// 灯笼暖晕（加色叠加，营造夜市灯火阑珊的光感）
const LANTERN_HALO_TEX = softGlowTexture('rgba(255,214,150,0.9)', 'rgba(255,150,70,0.34)', 96);
const LANTERN_HALO_MAT = new THREE.SpriteMaterial({
  map: LANTERN_HALO_TEX, color: 0xffb066, transparent: true, opacity: 0.75,
  blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
});
// 地面暖光池：灯火落在青石板上的橙色光斑
const WARM_POOL_MAT = new THREE.MeshBasicMaterial({
  map: softGlowTexture('rgba(255,178,96,0.85)', 'rgba(255,140,60,0.28)', 128),
  color: 0xffb066, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false,
});

/** 圆角矩形挤出：让建筑构件与家具边缘也保持柔和。 */
function softBox(w, h, d, r = 0.08) {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rr = Math.min(r, hw, hh);
  shape.moveTo(-hw + rr, -hh);
  shape.lineTo(hw - rr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  shape.lineTo(hw, hh - rr);
  shape.quadraticCurveTo(hw, hh, hw - rr, hh);
  shape.lineTo(-hw + rr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  shape.lineTo(-hw, -hh + rr);
  shape.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, d - 0.04),
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.translate(0, 0, -(d - 0.04) / 2);
  return geo;
}

function addMesh(parent, geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/** 用 Canvas 生成中文招牌贴图，避免外部字体与图片依赖。 */
function signTexture(text, bg = '#3a251a', fg = '#e7c987', vertical = false) {
  const canvas = document.createElement('canvas');
  canvas.width = vertical ? 128 : 512;
  canvas.height = vertical ? 512 : 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // 木纹底与描金边
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(255,220,160,0.03)';
    ctx.fillRect(rng() * canvas.width, 0, 2, canvas.height);
  }
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (vertical) {
    ctx.font = 'bold 62px "Songti SC", "SimSun", serif';
    const chars = [...text];
    chars.forEach((ch, i) => {
      ctx.fillText(ch, canvas.width / 2, 62 + i * ((canvas.height - 100) / Math.max(1, chars.length)));
    });
  } else {
    ctx.font = 'bold 72px "Songti SC", "SimSun", serif';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 人物与生灵：果冻体 · 陆小果式圆球熊猫（《果宝特攻》水果果冻结构）
// 主角、剧情 NPC、路人与孩童共用 createSoftPerson（内部为 createPandaCharacter）；猫狗见 createCat / createDog。
// 视觉规范：头身一体的苹果形果冻球、顶部果梗与叶片、红色波点头巾、浓眉大眼、球面贴花式轻薄喜庆围兜；
// 不设脖颈/腰身分段，短手短脚直接嵌在球体上，跳跃/翻滚绕球心整体变形。

const PANDA_WHITE = 0xf5f0e6;
const PANDA_CREAM = 0xfff7e9;
const PANDA_BLACK = 0x24232b;
const PANDA_PIVOT = 0.92;
const JELLY_R = 0.60;      // 一体化果冻球半径
const JELLY_Z = 0.94;      // 前后略扁，保持苹果/果冻的体块感
const JELLY_TOP = 0.50;    // 苹果顶部凹口高度（局部坐标）

// ---------- 共享建模工具（果冻体、猫狗共用的卡通材质与几何缓存） ----------
/** 六阶卡通色阶：MeshToonMaterial 的 gradientMap，暗部→亮面六档。 */
function makeToonGradient() {
  const data = new Uint8Array([
    82, 0, 0, 255, 126, 0, 0, 255, 168, 0, 0, 255,
    208, 0, 0, 255, 236, 0, 0, 255, 255, 0, 0, 255,
  ]);
  const tex = new THREE.DataTexture(data, 6, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}
const TOON_GRADIENT = makeToonGradient();

function toonMat(color, glow = 0, opts = {}) {
  return new THREE.MeshToonMaterial({
    color, gradientMap: TOON_GRADIENT,
    emissive: color, emissiveIntensity: glow, ...opts,
  });
}

const INK_MAT = new THREE.MeshBasicMaterial({ color: 0x130d1c, side: THREE.BackSide });
/** 反壳墨线：分级加厚，大块轮廓压粗线、细件保持细线，形成动漫 CG 勾线感。 */
function inkMesh(mesh, k = 0.05) {
  const factor = k <= 0.045 ? 1.95 : (k <= 0.075 ? 1.52 : 1.18);
  const out = new THREE.Mesh(mesh.geometry, INK_MAT);
  out.scale.setScalar(1 + k * factor);
  out.castShadow = false;
  out.receiveShadow = false;
  out.userData = { ink: true };
  mesh.add(out);
  return mesh;
}

const GEO_CACHE = new Map();
function cachedGeo(key, make) {
  let g = GEO_CACHE.get(key);
  if (!g) { g = make(); GEO_CACHE.set(key, g); }
  return g;
}

function addPart(parent, geo, material, x = 0, y = 0, z = 0, ink = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  parent.add(m);
  if (ink > 0) inkMesh(m, ink);
  return m;
}

/** 低倒角圆角甲片 / 布片：飘带、小帽、围兜贴边通用。 */
function plate(w, h, d, r = 0.02, bevel = 0.004) {
  const cached = cachedGeo(`panda-plate:${w}:${h}:${d}:${r}:${bevel}`, () => {
    const sh = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
    sh.moveTo(x + r, y);
    sh.lineTo(x + w - r, y);
    sh.quadraticCurveTo(x + w, y, x + w, y + r);
    sh.lineTo(x + w, y + h - r);
    sh.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    sh.lineTo(x + r, y + h);
    sh.quadraticCurveTo(x, y + h, x, y + h - r);
    sh.lineTo(x, y + r);
    sh.quadraticCurveTo(x, y, x + r, y);
    const depth = Math.max(0.002, d - bevel * 2);
    const g = new THREE.ExtrudeGeometry(sh, {
      depth, bevelEnabled: true, bevelThickness: bevel,
      bevelSize: bevel, bevelSegments: 1, curveSegments: 4,
    });
    g.translate(0, 0, -depth / 2);
    g.computeVertexNormals();
    return g;
  });
  return cached;
}

function pandaSphere(parent, mat, x, y, z, sx, sy, sz, ink = 0, detail = 20) {
  const geo = cachedGeo(`panda-sphere:${detail}`, () => new THREE.SphereGeometry(1, detail, Math.max(10, detail * 0.7)));
  const m = addPart(parent, geo, mat, x, y, z, ink);
  m.scale.set(sx, sy, sz);
  return m;
}

function pandaCapsule(parent, mat, radius, length, x, y, z, ink = 0) {
  const key = `panda-cap:${radius.toFixed(3)}:${length.toFixed(3)}`;
  const geo = cachedGeo(key, () => new THREE.CapsuleGeometry(radius, length, 6, 12));
  return addPart(parent, geo, mat, x, y, z, ink);
}

function pandaTorus(parent, mat, radius, tube, x, y, z, arc = Math.PI * 2) {
  const geo = cachedGeo(`panda-torus:${radius.toFixed(3)}:${tube.toFixed(3)}:${arc.toFixed(3)}`,
    () => new THREE.TorusGeometry(radius, tube, 7, 28, arc));
  return addPart(parent, geo, mat, x, y, z);
}

/** 苹果形果冻球：顶点调制出上肩饱满、顶部凹陷、底部略收的青苹果轮廓。 */
function jellyBodyGeometry(detail = 32) {
  return cachedGeo(`jelly-body:${detail}`, () => {
    const g = new THREE.SphereGeometry(1, detail, Math.max(18, Math.round(detail * 0.8)));
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const y = v.y;
      const radial = 1 + 0.055 * Math.cos(y * Math.PI) - 0.095 * Math.pow(Math.max(0, -y), 2.2);
      v.x *= radial;
      v.z *= radial * JELLY_Z;
      const pole = Math.max(0, (y - 0.70) / 0.30);
      v.y -= pole * pole * 0.16;
      const bottom = Math.max(0, (-y - 0.78) / 0.22);
      v.y += bottom * bottom * 0.055;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  });
}

/** 球面贴片：与果冻球同心、半径略大，天然贴合不穿模，用于喜庆围兜 / 头巾布面。 */
function spherePatch(thetaStart, thetaLength, phiStart, phiLength) {
  const key = `jelly-patch:${thetaStart.toFixed(3)}:${thetaLength.toFixed(3)}:${phiStart.toFixed(3)}:${phiLength.toFixed(3)}`;
  return cachedGeo(key, () => new THREE.SphereGeometry(1, 26, 14, phiStart, phiLength, thetaStart, thetaLength));
}

/** 叶片：两端收尖的叶形薄片，用于陆小果头顶那一片叶子。 */
function leafGeometry() {
  return cachedGeo('jelly-leaf', () => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.13, 0);
    sh.quadraticCurveTo(-0.03, 0.085, 0.13, 0.012);
    sh.quadraticCurveTo(0.02, -0.075, -0.13, 0);
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: 0.010, bevelEnabled: true, bevelThickness: 0.004,
      bevelSize: 0.004, bevelSegments: 1, curveSegments: 8,
    });
    g.translate(0, 0, -0.005);
    g.computeVertexNormals();
    return g;
  });
}

/** 球面贴花深度：五官、装饰按球面法线贴附，略浮出避免 z-fighting。 */
function faceZ(x, y) {
  const q = 1 - (x * x + y * y) / (JELLY_R * JELLY_R);
  return Math.sqrt(Math.max(0.06, q)) * JELLY_R * JELLY_Z + 0.010;
}

/** 程序化果冻体熊猫：一体化苹果形球体 + 球面表情 + 球面服饰 + 嵌入式短肢。 */
function createPandaCharacter({
  robe = 0xc9433d, robe2 = null, trim = 0xf4d58a, eye = 0x5a3828,
  hat = 'none', beard = false, apron = false, scale = 1, prop = 'none',
  child = false, cape = false, gem = 0xffc76b, female = false,
  ornament = null, crown = false, phoenix = false,
} = {}) {
  const root = new THREE.Group();
  const robeMat = toonMat(robe, 0.16);
  const shadeMat = toonMat(robe2 ?? new THREE.Color(robe).multiplyScalar(0.64).getHex(), 0.12);
  const trimMat = toonMat(trim, 0.28);
  const whiteMat = toonMat(PANDA_WHITE, 0.16);
  const creamMat = toonMat(PANDA_CREAM, 0.18);
  const blackMat = toonMat(PANDA_BLACK, 0.07);
  const blackSoftMat = toonMat(0x34323c, 0.08);
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x17151d });
  const irisMat = new THREE.MeshBasicMaterial({ color: eye });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pinkMat = new THREE.MeshBasicMaterial({ color: 0xf49a9d, transparent: true, opacity: 0.56 });
  const mouthMat = new THREE.MeshBasicMaterial({ color: 0x662b38 });
  const tongueMat = new THREE.MeshBasicMaterial({ color: 0xf48b96 });
  const gemMat = new THREE.MeshBasicMaterial({ color: gem });
  const leafMat = toonMat(0x7fae62, 0.14, { side: THREE.DoubleSide });
  const stemMat = toonMat(0x7a5230, 0.10);
  const bandMat = toonMat(0xd6423c, 0.20, { side: THREE.DoubleSide });
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xfff3dc });
  const bibMat = toonMat(apron ? (robe2 ?? 0x8d3030) : robe, 0.16, { side: THREE.DoubleSide });
  const woodMat = toonMat(0x67432c, 0.10);
  const basketMat = toonMat(0xc59b60, 0.12, { side: THREE.DoubleSide });
  const bambooMat = toonMat(0x82a86c, 0.12);

  const shadow = new THREE.Mesh(cachedGeo('panda-shadow', () => new THREE.CircleGeometry(0.50, 24)), MATS.shadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  root.add(shadow);

  // 动作轴落在果冻球球心；翻滚 / 挤压 / 拉伸全部绕球心，不会出现绕脚底翻转穿地。
  const figure = new THREE.Group();
  figure.position.y = PANDA_PIVOT;
  root.add(figure);
  const model = new THREE.Group();
  model.position.y = -PANDA_PIVOT;
  figure.add(model);

  const torso = new THREE.Group();          // 父级：待机呼吸与轻微摇摆
  torso.position.y = PANDA_PIVOT;
  model.add(torso);
  const head = new THREE.Group();           // 果冻球本体：头身一体，五官与短肢同挂此组
  torso.add(head);

  // ---- 一体化果冻球（苹果形），整体只有这一块主体几何 ----
  const skull = addPart(head, jellyBodyGeometry(), whiteMat, 0, 0, 0, 0.030);
  skull.scale.set(JELLY_R, JELLY_R, JELLY_R);

  // ---- 球面贴花式轻薄喜庆围兜：同心球面略放大，绝不穿模 ----
  const bib = addPart(head, spherePatch(Math.PI * 0.54, Math.PI * 0.33, Math.PI * 0.5 - 0.70, 1.40), bibMat, 0, 0, 0);
  bib.scale.set(JELLY_R * 1.018, JELLY_R * 1.018, JELLY_R * 1.018);
  const hem = pandaTorus(head, trimMat, JELLY_R * 0.985, 0.013, 0, -JELLY_R * 0.30, 0);
  hem.rotation.x = Math.PI / 2;
  hem.scale.set(1, JELLY_Z, 1);
  // 领口小蝴蝶结与一颗盘扣，贴在球面前上方
  const frontPanel = new THREE.Group();
  frontPanel.position.set(0, 0.30, faceZ(0, 0.30) + 0.012);
  head.add(frontPanel);
  for (const sx of [-1, 1]) {
    const wing = pandaSphere(frontPanel, robeMat, sx * 0.058, 0, 0, 0.072, 0.050, 0.026, 0.018, 16);
    wing.rotation.z = -sx * 0.20;
  }
  pandaSphere(frontPanel, trimMat, 0, 0, 0.020, 0.030, 0.032, 0.022, 0, 12);
  pandaSphere(frontPanel, gemMat, 0, -0.115, 0.008, 0.024, 0.024, 0.014, 0, 12);

  // ---- 顶部：果梗 + 一片叶子 + 红色波点头巾（陆小果标志性结构） ----
  const hairGroup = new THREE.Group();
  hairGroup.position.set(0, JELLY_TOP, 0);
  head.add(hairGroup);
  const stem = addPart(hairGroup, cachedGeo('jelly-stem', () => new THREE.CylinderGeometry(0.020, 0.028, 0.17, 10)), stemMat, 0, 0.075, 0, 0.028);
  stem.rotation.z = 0.20;
  const leaf = addPart(hairGroup, leafGeometry(), leafMat, 0.125, 0.165, 0.008, 0.020);
  leaf.rotation.set(-0.28, 0.10, -0.34);
  const vein = pandaCapsule(hairGroup, trimMat, 0.004, 0.17, 0.125, 0.165, 0.020);
  vein.rotation.z = -0.16;
  // 波点头巾带：一条贴合球面的纬度环 + 白波点
  const bandTheta = 0.215 * Math.PI;
  const bandY = JELLY_R * Math.cos(bandTheta);
  const bandR = JELLY_R * Math.sin(bandTheta) * 1.025;
  const band = pandaTorus(head, bandMat, bandR, 0.030, 0, bandY, 0);
  band.rotation.x = Math.PI / 2;
  band.scale.set(1, JELLY_Z, 1);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2;
    pandaSphere(head, dotMat, Math.sin(a) * bandR, bandY + 0.004, Math.cos(a) * bandR * JELLY_Z, 0.021, 0.021, 0.014, 0, 10);
  }
  const ribbonTails = [];
  const tailGroups = [];
  for (const sx of [-1, 1]) {
    const tail = addPart(head, plate(0.105, 0.25, 0.012, 0.035, 0.004), bandMat, sx * 0.14, bandY - 0.13, -bandR * JELLY_Z * 0.92, 0.018);
    tail.rotation.x = -0.22;
    tail.rotation.z = sx * 0.16;
    ribbonTails.push(tail);
    tailGroups.push(tail);
  }

  // ---- 熊猫圆耳：贴在球面上部两侧，不设独立头骨 ----
  const ears = [];
  for (const sx of [-1, 1]) {
    const ear = pandaSphere(head, blackMat, sx * 0.385, 0.455, -0.015, 0.152, 0.150, 0.120, 0.030, 20);
    ears.push(ear);
    pandaSphere(head, blackSoftMat, sx * 0.385, 0.455, faceZ(0.385, 0.455) * 0.42, 0.086, 0.084, 0.030, 0, 14);
  }

  // ---- 浓眉大眼：眼斑、可眨眼睛、独立瞳孔、会动的粗眉、笑嘴与口腔 ----
  const eyes = [];
  const brows = [];
  for (const sx of [-1, 1]) {
    const ex = sx * 0.195, ey = 0.135;
    const patch = pandaSphere(head, blackMat, ex, ey, faceZ(ex, ey) - 0.012, 0.145, 0.180, 0.048, 0, 20);
    patch.rotation.z = -sx * 0.22;
    const eyeRoot = new THREE.Group();
    eyeRoot.position.set(ex, ey + 0.005, faceZ(ex, ey) + 0.030);
    head.add(eyeRoot);
    const lid = new THREE.Group();
    eyeRoot.add(lid);
    pandaSphere(lid, creamMat, 0, 0, 0, 0.085, 0.098, 0.026, 0, 18);
    const pupil = new THREE.Group();
    lid.add(pupil);
    pandaSphere(pupil, irisMat, 0, 0, 0.026, 0.050, 0.060, 0.018, 0, 16);
    pandaSphere(pupil, darkMat, 0, -0.003, 0.043, 0.028, 0.038, 0.012, 0, 14);
    pandaSphere(pupil, glintMat, -0.016, 0.021, 0.055, 0.014, 0.016, 0.008, 0, 10);
    pandaSphere(pupil, glintMat, 0.018, -0.019, 0.055, 0.007, 0.008, 0.005, 0, 8);
    const line = pandaCapsule(eyeRoot, darkMat, 0.008, 0.110, 0, 0, 0.030);
    line.rotation.z = Math.PI / 2;
    line.visible = false;
    const brow = pandaCapsule(head, beard ? blackSoftMat : blackMat, 0.016, 0.125, sx * 0.195, 0.325, faceZ(sx * 0.195, 0.325) + 0.012);
    brow.rotation.z = Math.PI / 2 + sx * 0.16;
    brow.rotation.x = -0.20;
    brows.push(brow);
    pandaSphere(head, pinkMat, sx * 0.330, -0.105, faceZ(0.330, -0.105) * 0.94, 0.070, 0.038, 0.022, 0, 14);
    eyes.push({ group: pupil, lid, line, brow, sx });
  }
  pandaSphere(head, darkMat, 0, -0.035, faceZ(0, -0.035) + 0.008, 0.060, 0.044, 0.034, 0, 16);
  const smile = pandaTorus(head, mouthMat, 0.060, 0.009, 0, -0.135, faceZ(0, -0.135) + 0.012, Math.PI);
  smile.rotation.z = Math.PI;
  const mouthOpen = pandaSphere(head, mouthMat, 0, -0.170, faceZ(0, -0.170) + 0.008, 0.055, 0.010, 0.020, 0, 16);
  const tongue = pandaSphere(head, tongueMat, 0, -0.182, faceZ(0, -0.170) + 0.026, 0.033, 0.009, 0.009, 0, 12);

  // ---- 嵌入式短手短脚：无上臂/前臂/大腿分段，直接长在球体上 ----
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.245, -0.495, 0.015);
    head.add(hip);
    pandaSphere(hip, blackMat, 0, -0.055, 0, 0.155, 0.170, 0.155, 0.026, 18);
    const knee = new THREE.Group();
    knee.position.y = -0.125;
    hip.add(knee);
    const foot = new THREE.Group();
    foot.position.set(0, -0.095, 0.060);
    knee.add(foot);
    pandaSphere(foot, blackMat, 0, -0.030, 0.045, 0.160, 0.090, 0.190, 0.026, 18);
    for (let k = -1; k <= 1; k++) {
      pandaSphere(foot, blackSoftMat, k * 0.045, 0.010, 0.205, 0.024, 0.019, 0.017, 0, 10);
    }
    legs.push({ hip, knee, foot });
  }

  const arms = [];
  const hands = [];
  for (const sx of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 0.555, -0.035, 0.010);
    shoulder.rotation.z = sx * 0.16;
    head.add(shoulder);
    pandaSphere(shoulder, blackMat, 0, -0.045, 0, 0.140, 0.150, 0.140, 0.026, 18);
    const elbow = new THREE.Group();
    elbow.position.y = -0.115;
    shoulder.add(elbow);
    const hand = new THREE.Group();
    hand.position.set(0, -0.060, 0.010);
    elbow.add(hand);
    pandaSphere(hand, blackMat, 0, 0, 0, 0.118, 0.106, 0.120, 0.025, 18);
    pandaSphere(hand, blackSoftMat, 0, -0.012, 0.105, 0.058, 0.045, 0.020, 0, 12);
    arms.push({ shoulder, elbow, hand, baseZ: sx * 0.16, wideSleeve: false });
    hands.push(hand);
  }

  // ---- 身份装饰：全部贴球面或置于耳侧，不压眼睛、不穿耳 ----
  if (crown) {
    const ring = pandaTorus(head, trimMat, bandR * 0.92, 0.014, 0, bandY - 0.055, 0);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(1, JELLY_Z, 1);
    pandaSphere(head, gemMat, 0, 0.415, faceZ(0, 0.415) + 0.010, 0.038, 0.050, 0.020, 0, 12);
  }
  if (hat === 'headband') {
    const extra = pandaTorus(head, shadeMat, bandR * 0.96, 0.013, 0, bandY - 0.075, 0);
    extra.rotation.x = Math.PI / 2;
    extra.scale.set(1, JELLY_Z, 1);
  }
  if (hat === 'scholar' || hat === 'scholarly-cap') {
    const cap = addPart(head, cachedGeo('jelly-cap-hat', () => new THREE.CylinderGeometry(0.175, 0.205, 0.085, 22)), shadeMat, 0, JELLY_TOP + 0.075, -0.015, 0.022);
    cap.rotation.x = -0.05;
    pandaSphere(head, trimMat, 0, JELLY_TOP + 0.125, -0.015, 0.032, 0.024, 0.032, 0, 12);
  }
  if (hat === 'straw') {
    const cone = addPart(head, cachedGeo('jelly-straw', () => new THREE.ConeGeometry(0.36, 0.135, 26, 1, true)), basketMat, 0, JELLY_TOP + 0.045, -0.030, 0.022);
    cone.rotation.x = -0.08;
  }
  if (beard) {
    for (const sx of [-1, 1]) {
      const glass = pandaTorus(head, trimMat, 0.100, 0.009, sx * 0.195, 0.135, faceZ(sx * 0.195, 0.135) + 0.050);
      glass.scale.y = 1.05;
    }
    const bridge = pandaCapsule(head, trimMat, 0.007, 0.085, 0, 0.135, faceZ(0, 0.135) + 0.052);
    bridge.rotation.z = Math.PI / 2;
  }
  if (female || phoenix || child) {
    const bow = new THREE.Group();
    bow.position.set(-0.335, 0.415, 0.045);
    bow.rotation.z = -0.20;
    head.add(bow);
    for (const sx of [-1, 1]) {
      const wing = pandaSphere(bow, robeMat, sx * 0.058, 0, 0, 0.072, 0.047, 0.026, 0.020, 16);
      wing.rotation.z = -sx * 0.25;
    }
    pandaSphere(bow, trimMat, 0, 0, 0.022, 0.027, 0.029, 0.020, 0, 12);
    ribbonTails.push(bow);
  }
  let capeGroup = null;
  if (cape) {
    capeGroup = new THREE.Group();
    capeGroup.position.set(0, 0.20, -JELLY_R * JELLY_Z * 0.86);
    head.add(capeGroup);
    for (const sx of [-1, 1]) {
      const scarf = addPart(capeGroup, plate(0.115, 0.30, 0.012, 0.038, 0.004), shadeMat, sx * 0.095, -0.14, 0, 0.022);
      scarf.rotation.z = sx * 0.14;
      ribbonTails.push(scarf);
    }
  }
  const ornRoot = new THREE.Group();
  ornRoot.position.set(0.36, -0.24, faceZ(0.36, -0.24) * 0.94);
  head.add(ornRoot);
  pandaTorus(ornRoot, trimMat, 0.042, 0.010, 0, 0, 0);
  pandaSphere(ornRoot, gemMat, 0, -0.054, 0.005, 0.026, 0.038, 0.018, 0, 12);

  // ---- 身份道具：缩小到果冻体爪掌尺寸，持握点位于掌内 ----
  if (prop === 'fan') {
    const fan = new THREE.Group();
    fan.position.set(0.01, -0.10, 0.075);
    fan.rotation.set(-0.35, 0.15, 0.12);
    hands[1].add(fan);
    const leaflet = addPart(fan, cachedGeo('panda-fan', () => new THREE.CircleGeometry(0.18, 24, Math.PI * 0.08, Math.PI * 0.84)), creamMat);
    leaflet.material = creamMat.clone(); leaflet.material.side = THREE.DoubleSide;
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * 0.08 + i * Math.PI * 0.84 / 5;
      const rib = pandaCapsule(fan, trimMat, 0.004, 0.17, Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0.004);
      rib.rotation.z = a - Math.PI / 2;
    }
  } else if (prop === 'basket') {
    const basket = new THREE.Group();
    basket.position.set(0, -0.17, 0.035);
    hands[0].add(basket);
    addPart(basket, cachedGeo('panda-basket', () => new THREE.CylinderGeometry(0.14, 0.105, 0.17, 18, 1, true)), basketMat, 0, 0, 0, 0.030);
    const rim = pandaTorus(basket, woodMat, 0.14, 0.012, 0, 0.085, 0); rim.rotation.x = Math.PI / 2;
    pandaTorus(basket, woodMat, 0.115, 0.010, 0, 0.10, 0, Math.PI);
    for (const sx of [-1, 1]) pandaSphere(basket, creamMat, sx * 0.055, 0.09, 0, 0.052, 0.055, 0.050, 0, 14);
  } else if (prop === 'scroll') {
    const scroll = new THREE.Group();
    scroll.position.set(0, -0.10, 0.055);
    scroll.rotation.set(-0.35, 0.15, 0.35);
    hands[1].add(scroll);
    addPart(scroll, cachedGeo('panda-scroll', () => new THREE.CylinderGeometry(0.030, 0.030, 0.29, 14)), creamMat, 0, 0.07, 0, 0.025);
    pandaSphere(scroll, trimMat, 0, 0.225, 0, 0.038, 0.025, 0.038, 0, 12);
    pandaSphere(scroll, trimMat, 0, -0.085, 0, 0.038, 0.025, 0.038, 0, 12);
  } else if (prop === 'brush') {
    const brush = new THREE.Group();
    brush.position.set(0, -0.10, 0.045);
    brush.rotation.set(-0.40, 0.15, -0.25);
    hands[1].add(brush);
    addPart(brush, cachedGeo('panda-brush', () => new THREE.CylinderGeometry(0.010, 0.012, 0.28, 8)), bambooMat, 0, 0.07, 0);
    const tip = addPart(brush, cachedGeo('panda-brush-tip', () => new THREE.ConeGeometry(0.023, 0.075, 10)), darkMat, 0, -0.105, 0);
    tip.rotation.x = Math.PI;
  }

  if (child) {
    head.scale.setScalar(1.04);
    root.scale.setScalar(scale * 0.70);
  } else {
    root.scale.setScalar(scale);
  }
  root.userData = {
    kind: 'panda', figure, model, torso, head, skull, hairGroup,
    eyes, hairStrands: [], ears, brows, mouthOpen, tongue, smile,
    armL: arms[0].shoulder, armR: arms[1].shoulder,
    legL: legs[0].hip, legR: legs[1].hip,
    hands, arms, legs, shadow, cape: capeGroup, hairTail: leaf,
    tailGroups, ribbonTails, frontPanel, ornament: ornRoot,
    prop, wideSleeve: false, height: child ? 1.22 : 1.72,
    radius: 0.62, child: !!child, talkAmount: 0,
  };
  return root;
}

function createSoftPerson(options = {}) {
  return createPandaCharacter(options);
}

/** 果冻体弹性步态：复合低频漂移 + 有重量的摆肢 + 落脚缓冲，避免同频正弦的机械感。 */
function posePerson(ud, t, phase, blend, cfg = {}) {
  if (!ud || !ud.legs || !ud.arms) return;
  const b = THREE.MathUtils.clamp(blend, 0, 1);
  const run = !!cfg.run;
  const seed = cfg.seed || 0;
  const p = phase;
  const amp = run ? 1.16 : 0.88;
  // 两个不成整数比的低频叠加：待机摆动永远不会规律重复
  const drift = Math.sin(t * 0.58 + seed) * 0.10 + Math.sin(t * 0.23 + seed * 1.7) * 0.05;
  const breath = Math.sin(t * 1.65 + seed * 0.6) + 0.28 * Math.sin(t * 0.71 + seed);
  // tanh 摆肢曲线：端点停留更久、中段加速，像有重量的小短肢而非匀速连杆
  const limb = (q) => Math.tanh(Math.sin(q) * 1.35) / Math.tanh(1.35);
  const swing = limb(p);
  const bounce = Math.abs(Math.sin(p));
  for (let i = 0; i < 2; i++) {
    const ld = ud.legs[i];
    const s = limb(i === 0 ? p : p + Math.PI);
    ld.hip.rotation.x = -s * 0.36 * amp * b;
    ld.hip.rotation.z = (i === 0 ? -1 : 1) * 0.030;
    ld.knee.rotation.x = Math.max(0, -s) * 0.34 * amp * b + 0.025;
    ld.foot.rotation.x = -ld.hip.rotation.x * 0.42 - ld.knee.rotation.x * 0.36
      + Math.sin(p * 2 + i * 1.3) * 0.018 * b;
  }
  for (let i = 0; i < 2; i++) {
    const ad = ud.arms[i];
    // 手臂相位略滞后于对侧腿，形成自然的对角协调而非整齐摆拍
    const s = limb(i === 0 ? p + Math.PI + 0.30 : p + 0.30);
    ad.shoulder.rotation.x = s * 0.34 * amp * b + Math.sin(t * 1.25 + seed + i) * 0.020;
    ad.shoulder.rotation.z = ad.baseZ + (i === 0 ? -1 : 1) * 0.045 * b;
    ad.elbow.rotation.x = -0.14 - Math.max(0, -s) * 0.22 * b;
    ad.elbow.rotation.z = Math.sin(t * 0.9 + seed + i) * 0.020;
  }
  // 挤压集中在落脚瞬间（三次方缓冲），其余时间保持果冻球的圆润
  const contact = Math.pow(Math.max(0, Math.cos(p * 2)), 3);
  const squash = contact * 0.034 * b;
  ud.figure.position.set(
    swing * 0.020 * b,
    PANDA_PIVOT + breath * 0.010 * (1 - b) + bounce * 0.060 * amp * b,
    0
  );
  ud.figure.scale.set(1 + squash * 0.62, 1 - squash, 1 + squash * 0.62);
  ud.figure.rotation.x = (run ? -0.050 : -0.016) * b;
  ud.figure.rotation.y = swing * 0.048 * b;
  ud.figure.rotation.z = swing * 0.090 * amp * b + drift * 0.10 * (1 - b);
  ud.torso.rotation.x = 0.014 * breath;
  ud.torso.rotation.y = -swing * 0.045 * b;
  ud.torso.rotation.z = -swing * 0.022 * b;
  const lookY = cfg.lookY ?? drift;
  ud.head.rotation.y = lookY * (1 - b * 0.55);
  ud.head.rotation.x = Math.sin(t * 0.85 + seed) * 0.020 - 0.010;
  ud.head.rotation.z = -ud.figure.rotation.z * 0.40;
  for (let i = 0; i < ud.ribbonTails.length; i++) {
    const r = ud.ribbonTails[i];
    if (r.userData.baseX === undefined) { r.userData.baseX = r.rotation.x; r.userData.baseZ = r.rotation.z; }
    r.rotation.x = r.userData.baseX + Math.sin(t * 2.2 + seed + i) * 0.040 + b * Math.sin(p * 2 + i) * 0.075;
    r.rotation.z = r.userData.baseZ + Math.sin(t * 1.5 + i) * 0.020;
  }
  if (ud.hairGroup) {
    ud.hairGroup.rotation.z = Math.sin(t * 1.7 + seed) * 0.045 + b * Math.sin(p) * 0.055;
    ud.hairGroup.rotation.x = Math.sin(t * 1.1 + seed * 0.7) * 0.030;
  }
  if (ud.cape) ud.cape.rotation.x = 0.08 + b * (0.10 + 0.05 * Math.sin(p * 2));
  if (ud.frontPanel) ud.frontPanel.rotation.x = -0.020 + b * 0.050 * Math.sin(p * 2);
  if (ud.ornament) {
    ud.ornament.rotation.z = Math.sin(t * 1.8 + seed) * 0.04 + b * 0.08 * Math.sin(p);
    ud.ornament.rotation.x = b * 0.06 * Math.sin(p * 2);
  }
  ud.talkAmount = cfg.talking ? (0.5 + 0.5 * Math.sin(t * 7.2 + seed)) : 0;
  updateFace(ud, t, seed, b);
}

/** 果冻体表情演出：错相眨眼、视线游移、浓眉弹性、耳动与说话嘴型。 */
function updateFace(ud, t, seed, movement = 0) {
  if (!ud.eyes) return;
  const gazeX = Math.sin(t * 0.72 + seed * 1.9) * 0.010;
  const gazeY = Math.sin(t * 0.93 + seed * 0.7) * 0.005;
  const cyc = (t + (seed % 5) * 0.83) % 4.1;
  const blink = cyc < 0.18 ? Math.sin(cyc / 0.18 * Math.PI) : 0;
  const happy = 0.5 + 0.5 * Math.sin(t * 0.8 + seed);
  for (const e of ud.eyes) {
    e.group.position.x = gazeX + (ud.lookBias || 0);
    e.group.position.y = gazeY;
    e.lid.scale.y = Math.max(0.07, 1 - blink * 0.93);
    e.line.visible = blink > 0.58;
    e.brow.rotation.z = Math.PI / 2 + e.sx * (0.14 + 0.07 * happy + ud.talkAmount * 0.07);
  }
  if (ud.mouthOpen) {
    const open = 0.010 + ud.talkAmount * 0.045 + happy * 0.006;
    ud.mouthOpen.scale.y = open;
    ud.mouthOpen.scale.x = 0.055 + ud.talkAmount * 0.012;
    ud.tongue.scale.y = Math.max(0.003, open * 0.55);
  }
  if (ud.ears) {
    for (let i = 0; i < ud.ears.length; i++) {
      ud.ears[i].rotation.z = Math.sin(t * 1.6 + seed + i * 1.8) * 0.038 + movement * Math.sin(t * 5 + i) * 0.026;
    }
  }
  if (ud.hairTail) {
    ud.hairTail.rotation.z = -0.34 + Math.sin(t * 2.1 + seed) * 0.09 + movement * Math.sin(t * 5.5 + seed) * 0.05;
  }
}

function updateHair() { /* 果冻体无发丝；保留兼容接口。 */ }

/** 跳跃 / 落地贴地翻滚统一绕果冻球球心变形：翻滚时球心下压贴地，全程绝不腾空。 */
function applyPandaMotion(ud, motion, t) {
  if (!ud || ud.kind !== 'panda') return;
  // 翻滚结束后恢复小短肢尺寸（滚动中收进球体轮廓，避免打地）
  if (motion.roll <= 0) {
    for (const ld of ud.legs) ld.hip.scale.setScalar(1);
    for (const ad of ud.arms) ad.shoulder.scale.setScalar(1);
  }
  if (motion.roll > 0) {
    const progress = THREE.MathUtils.clamp(1 - motion.roll / motion.rollDuration, 0, 1);
    // 贴地滚：球心由站立高度下压到「球半径 + 余量」，只降不升，球体始终接触地面
    const settle = Math.min(1, Math.sin(progress * Math.PI) * 1.6);
    ud.figure.position.set(0, PANDA_PIVOT - settle * (PANDA_PIVOT - (JELLY_R + 0.025)), 0);
    // 转角与水平位移严格按球周长同步（纯滚动，不滑步）
    ud.figure.rotation.x = progress * Math.PI * 2;
    ud.figure.rotation.y = 0;
    ud.figure.rotation.z = 0;
    const wobble = Math.sin(progress * Math.PI * 4) * 0.022 * settle;
    ud.figure.scale.set(1 + wobble, 1 - wobble * 1.4, 1 + wobble);
    const tuck = Math.max(0.001, 1 - settle);
    for (const ld of ud.legs) {
      ld.hip.scale.setScalar(tuck);
      ld.hip.rotation.x = -0.30; ld.knee.rotation.x = 0.55; ld.foot.rotation.x = -0.20;
    }
    for (const ad of ud.arms) {
      ad.shoulder.scale.setScalar(tuck);
      ad.shoulder.rotation.x = -0.30; ad.elbow.rotation.x = -0.40;
    }
    ud.mouthOpen.scale.y = 0.042;
    return; // 贴地滚动期间不叠加腾空拉伸与落地挤压
  }
  if (motion.jump > 0.005 || Math.abs(motion.vy) > 0.05) {
    const stretch = Math.min(1, Math.abs(motion.vy) / 6.2);
    ud.figure.scale.set(1 - stretch * 0.065, 1 + stretch * 0.13, 1 - stretch * 0.065);
    ud.figure.rotation.x = -0.08 + Math.sin(t * 5.5) * 0.055;
    for (const ld of ud.legs) { ld.hip.rotation.x = -0.28; ld.knee.rotation.x = 0.48; ld.foot.rotation.x = -0.20; }
    ud.arms[0].shoulder.rotation.z = ud.arms[0].baseZ - 0.44;
    ud.arms[1].shoulder.rotation.z = ud.arms[1].baseZ + 0.44;
    ud.arms[0].elbow.rotation.x = -0.32;
    ud.arms[1].elbow.rotation.x = -0.32;
    ud.mouthOpen.scale.y = 0.045;
  }
  if (motion.landPulse > 0.001) {
    const s = motion.landPulse;
    ud.figure.scale.x *= 1 + s * 0.13;
    ud.figure.scale.z *= 1 + s * 0.13;
    ud.figure.scale.y *= 1 - s * 0.20;
    ud.figure.position.y -= s * 0.035;
  }
}

/** 身份待机动作：道具仍由果冻体小爪掌握持。 */
function applyIdlePropPose(ud, t, seed = 0) {
  if (!ud || !ud.arms) return;
  const [aL, aR] = ud.arms;
  const br = Math.sin(t * 1.6 + seed) * 0.035;
  if (ud.prop === 'fan') {
    aR.shoulder.rotation.x = -0.42 + br; aR.shoulder.rotation.z = 0.10;
    aR.elbow.rotation.x = -0.80 + Math.sin(t * 1.4 + seed) * 0.08;
    aL.shoulder.rotation.x = 0.14; aL.elbow.rotation.x = -0.24;
  } else if (ud.prop === 'basket') {
    aL.shoulder.rotation.x = -0.10 + br; aL.shoulder.rotation.z = -0.24; aL.elbow.rotation.x = -0.12;
    aR.shoulder.rotation.x = -0.20; aR.elbow.rotation.x = -0.62 + br;
  } else if (ud.prop === 'scroll') {
    aR.shoulder.rotation.x = -0.34 + br; aR.elbow.rotation.x = -0.88;
    aL.shoulder.rotation.x = 0.16; aL.elbow.rotation.x = -0.26;
  } else if (ud.prop === 'brush') {
    aR.shoulder.rotation.x = -0.46 + br; aR.elbow.rotation.x = -0.84 + Math.sin(t * 1.5) * 0.06;
    aL.shoulder.rotation.x = 0.04; aL.elbow.rotation.x = -0.20;
  }
}

/** 对话演出：果冻体微点头、眉眼和小爪手势同步，避免僵硬站桩。 */
function applyTalkPose(ud, t, seed = 0) {
  if (!ud || !ud.arms) return;
  const [aL, aR] = ud.arms;
  const g = Math.sin(t * 2.2 + seed);
  aR.shoulder.rotation.x = -0.50 + g * 0.16;
  aR.shoulder.rotation.z = 0.22 + Math.sin(t * 3.0 + seed) * 0.07;
  aR.elbow.rotation.x = -0.78 + Math.sin(t * 2.8 + seed) * 0.18;
  aL.shoulder.rotation.x = -0.10 + g * 0.08;
  aL.shoulder.rotation.z = -0.16;
  aL.elbow.rotation.x = -0.30;
  ud.head.rotation.x = 0.02 + Math.max(0, Math.sin(t * 2.5 + seed)) * 0.08;
  ud.head.rotation.y = Math.sin(t * 0.9 + seed) * 0.050;
  ud.head.rotation.z = Math.sin(t * 1.4 + seed) * 0.022;
  ud.torso.rotation.y = Math.sin(t * 1.1 + seed) * 0.040;
}

/** 夜市小猫：圆头立耳、大眼、长尾，赛璐璐着色。 */
function createCat({ fur = 0xd98a4a, belly = 0xfff3e0, eye = 0xc8ef6a } = {}) {
  const root = new THREE.Group();
  const furMat = toonMat(fur, 0.18);
  const bellyMat = toonMat(belly, 0.26);
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x241c2c });
  const eyeMat = new THREE.MeshBasicMaterial({ color: eye });
  const pinkMat = new THREE.MeshBasicMaterial({ color: 0xff9aa4 });
  const shadow = addMesh(root, new THREE.CircleGeometry(0.26, 18), MATS.shadow, 0, 0.02, 0);
  shadow.rotation.x = -Math.PI / 2;

  const body = new THREE.Group();
  root.add(body);
  const trunk = addMesh(body, new THREE.CapsuleGeometry(0.105, 0.24, 6, 14), furMat, 0, 0.30, 0);
  trunk.rotation.x = Math.PI / 2;
  addMesh(body, new THREE.SphereGeometry(0.085, 12, 10), bellyMat, 0, 0.255, 0.03).scale.set(0.82, 0.62, 1.25);
  // 脑袋
  const head = new THREE.Group();
  head.position.set(0, 0.43, 0.21);
  body.add(head);
  addMesh(head, new THREE.SphereGeometry(0.125, 18, 14), furMat, 0, 0, 0).scale.set(1.06, 0.95, 0.98);
  addMesh(head, new THREE.SphereGeometry(0.062, 12, 10), bellyMat, 0, -0.035, 0.085).scale.set(1.15, 0.8, 0.8);
  addMesh(head, new THREE.SphereGeometry(0.016, 8, 6), pinkMat, 0, -0.018, 0.138).scale.set(1.1, 0.8, 0.8);
  for (const sx of [-1, 1]) {
    const ear = addMesh(head, new THREE.ConeGeometry(0.048, 0.10, 5), furMat, sx * 0.072, 0.115, -0.005);
    ear.rotation.z = sx * -0.22;
    addMesh(head, new THREE.ConeGeometry(0.025, 0.06, 5), pinkMat, sx * 0.072, 0.108, 0.012).rotation.z = sx * -0.22;
    addMesh(head, new THREE.SphereGeometry(0.027, 10, 8), eyeMat, sx * 0.052, 0.012, 0.106).scale.set(0.82, 1.1, 0.38);
    addMesh(head, new THREE.SphereGeometry(0.012, 8, 6), darkMat, sx * 0.052, 0.012, 0.117).scale.set(0.5, 1.15, 0.4);
    // 胡须
    for (const wy of [-0.014, 0.012]) {
      const w = addMesh(head, new THREE.CylinderGeometry(0.003, 0.003, 0.13, 4), bellyMat, sx * 0.112, -0.03 + wy, 0.088);
      w.rotation.z = Math.PI / 2;
      w.rotation.y = sx * 0.35;
    }
  }
  // 四肢
  const legs = [];
  for (const [lx, lz] of [[-0.075, 0.115], [0.075, 0.115], [-0.075, -0.115], [0.075, -0.115]]) {
    const leg = new THREE.Group();
    leg.position.set(lx, 0.22, lz);
    body.add(leg);
    addMesh(leg, new THREE.CapsuleGeometry(0.032, 0.15, 5, 8), furMat, 0, -0.075, 0);
    addMesh(leg, new THREE.SphereGeometry(0.04, 8, 6), bellyMat, 0, -0.16, 0.015).scale.set(1, 0.62, 1.2);
    legs.push(leg);
  }
  // 尾巴（上翘）
  const tail = new THREE.Group();
  tail.position.set(0, 0.34, -0.185);
  body.add(tail);
  const tailSeg = addMesh(tail, new THREE.CapsuleGeometry(0.028, 0.24, 5, 8), furMat, 0, 0.11, -0.085);
  tailSeg.rotation.x = 0.62;
  addMesh(tail, new THREE.SphereGeometry(0.038, 8, 6), bellyMat, 0, 0.235, -0.155);

  root.userData = { body, head, legs, tail, kind: 'cat' };
  return root;
}

/** 夜市柴犬/土狗：圆头立耳卷尾，赛璐璐着色。 */
function createDog({ fur = 0xd9a05b, belly = 0xfff0d8, eye = 0x3a2a22 } = {}) {
  const root = new THREE.Group();
  const furMat = toonMat(fur, 0.18);
  const bellyMat = toonMat(belly, 0.26);
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x241c2c });
  const eyeMat = new THREE.MeshBasicMaterial({ color: eye });
  const shadow = addMesh(root, new THREE.CircleGeometry(0.36, 20), MATS.shadow, 0, 0.02, 0);
  shadow.rotation.x = -Math.PI / 2;

  const body = new THREE.Group();
  root.add(body);
  const trunk = addMesh(body, new THREE.CapsuleGeometry(0.145, 0.34, 6, 16), furMat, 0, 0.42, 0);
  trunk.rotation.x = Math.PI / 2;
  addMesh(body, new THREE.SphereGeometry(0.12, 12, 10), bellyMat, 0, 0.36, 0.07).scale.set(0.86, 0.66, 1.2);
  const head = new THREE.Group();
  head.position.set(0, 0.60, 0.30);
  body.add(head);
  addMesh(head, new THREE.SphereGeometry(0.158, 18, 14), furMat, 0, 0, 0).scale.set(1.05, 0.96, 1.0);
  addMesh(head, softBox(0.115, 0.095, 0.15, 0.04), bellyMat, 0, -0.035, 0.155);
  addMesh(head, new THREE.SphereGeometry(0.032, 10, 8), darkMat, 0, -0.008, 0.228).scale.set(1.15, 0.9, 0.8);
  for (const sx of [-1, 1]) {
    const ear = addMesh(head, new THREE.ConeGeometry(0.058, 0.115, 5), furMat, sx * 0.086, 0.14, -0.005);
    ear.rotation.z = sx * -0.2;
    addMesh(head, new THREE.SphereGeometry(0.028, 10, 8), eyeMat, sx * 0.062, 0.032, 0.14).scale.set(0.9, 1.05, 0.4);
    addMesh(head, new THREE.SphereGeometry(0.009, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), sx * 0.062 - 0.01, 0.046, 0.15);
    addMesh(head, new THREE.SphereGeometry(0.05, 10, 8), toonMat(0xd98a7a, 0.2), sx * 0.125, -0.03, 0.055).scale.set(0.5, 0.95, 0.8);
  }
  const legs = [];
  for (const [lx, lz] of [[-0.088, 0.17], [0.088, 0.17], [-0.088, -0.16], [0.088, -0.16]]) {
    const leg = new THREE.Group();
    leg.position.set(lx, 0.31, lz);
    body.add(leg);
    addMesh(leg, new THREE.CapsuleGeometry(0.042, 0.21, 5, 8), furMat, 0, -0.10, 0);
    addMesh(leg, new THREE.SphereGeometry(0.05, 8, 6), bellyMat, 0, -0.215, 0.02).scale.set(1, 0.6, 1.25);
    legs.push(leg);
  }
  // 卷尾
  const tail = new THREE.Group();
  tail.position.set(0, 0.50, -0.24);
  body.add(tail);
  addMesh(tail, new THREE.CapsuleGeometry(0.036, 0.20, 5, 8), furMat, 0, 0.12, -0.05).rotation.x = 0.55;
  addMesh(tail, new THREE.SphereGeometry(0.05, 8, 6), bellyMat, 0, 0.235, -0.12);

  root.userData = { body, head, legs, tail, kind: 'dog' };
  return root;
}

// ============================================================================
// 金碧正街建筑、装饰与植被
// ============================================================================

function createRoof(width, depth, color = 0x2f4b4a, roofMat = MATS.tile) {
  const g = new THREE.Group();
  const slope = 0.4;
  const half = depth / 2;
  const panelGeo = softBox(width + 0.8, 0.16, half + 0.45, 0.05);
  const front = addMesh(g, panelGeo, roofMat, 0, slope / 2, half / 2 + 0.12);
  front.rotation.x = Math.atan2(slope, half);
  const back = addMesh(g, panelGeo, roofMat, 0, slope / 2, -half / 2 - 0.12);
  back.rotation.x = -Math.atan2(slope, half);
  // 屋脊、吻兽与翘角
  addMesh(g, new THREE.CylinderGeometry(0.095, 0.095, width + 1.0, 10), MATS.stoneDark, 0, slope + 0.06, 0).rotation.z = Math.PI / 2;
  addMesh(g, new THREE.CylinderGeometry(0.035, 0.035, width + 1.05, 8), MATS.gold, 0, slope + 0.15, 0).rotation.z = Math.PI / 2;
  for (const sx of [-1, 1]) {
    const horn = addMesh(g, new THREE.ConeGeometry(0.11, 0.38, 8), MATS.gold, sx * (width / 2 + 0.5), slope + 0.20, 0);
    horn.rotation.z = -sx * 0.65;
    // 飞檐翘角
    const tip = addMesh(g, new THREE.BoxGeometry(0.42, 0.10, 0.55), roofMat,
      sx * (width / 2 + 0.62), 0.16, half / 2 + 0.16);
    tip.rotation.z = sx * 0.35;
  }
  // 檐下木椽
  const rafters = Math.max(4, Math.round(width / 1.45));
  for (let i = 0; i < rafters; i++) {
    const rx = -width / 2 + (i + 0.5) * (width / rafters);
    addMesh(g, new THREE.BoxGeometry(0.08, 0.10, 0.52), MATS.woodDark, rx, 0.02, half + 0.16);
  }
  return g;
}

function createStiltHouse(z, side, index) {
  const g = new THREE.Group();
  const baseY = groundY(z);
  // 建筑退到花池/绿化带之后：正面立面位于 |x| ≈ 7.8~8.7，给沿街石栏、路缘与花池留出完整空间
  g.position.set(side * (10.6 + (index % 3) * 0.45), baseY, z);
  // 面向街道：左侧建筑正面朝 +X，右侧朝 -X
  g.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;

  const width = 6.6 + (index % 3) * 0.8;
  const depth = 5.6;
  const floors = 2 + (index % 2);
  const floorH = 2.7;

  // 吊脚楼木柱（顺山坡延伸）与斜撑
  for (const px of [-width / 2 + 0.5, 0, width / 2 - 0.5]) {
    for (const pz of [-depth / 2 + 0.5, depth / 2 - 0.5]) {
      addMesh(g, new THREE.CylinderGeometry(0.16, 0.19, 4.6, 8), MATS.woodDark, px, -1.3, pz);
    }
  }
  for (const px of [-width / 2 + 0.5, width / 2 - 0.5]) {
    // 斜撑收在挡墙内侧，避免穿出到石板路面上
    const brace = addMesh(g, new THREE.CylinderGeometry(0.075, 0.075, 1.5, 8), MATS.woodDark,
      px, -0.45, depth / 2 - 0.35);
    brace.rotation.x = 0.55;
  }
  // 沿街石砌挡墙，遮住吊脚楼下方空隙，强化山城层叠感
  addMesh(g, softBox(width + 0.7, 3.0, 0.55, 0.05), MATS.stoneDark, 0, -1.1, depth / 2 + 0.10);
  addMesh(g, softBox(width + 0.9, 0.16, 0.72, 0.04), MATS.stone, 0, 0.42, depth / 2 + 0.10);
  // 石砌台基与阶前苔痕
  addMesh(g, softBox(width + 0.5, 0.62, depth + 0.5, 0.08), MATS.stoneDark, 0, 0.30, 0);
  addMesh(g, softBox(width + 0.4, 0.08, 0.45, 0.03), MATS.moss, 0, -0.02, depth / 2 + 0.25);

  for (let f = 0; f < floors; f++) {
    const y = 0.6 + f * floorH;
    // 白墙与木构
    addMesh(g, softBox(width, floorH - 0.2, depth, 0.06), MATS.plaster, 0, y + floorH / 2, 0);
    // 檐下横梁与竖向木柱
    addMesh(g, softBox(width + 0.2, 0.18, 0.22, 0.04), MATS.woodDark, 0, y + floorH - 0.12, depth / 2 + 0.06);
    for (const px of [-width / 2 + 0.16, width / 2 - 0.16]) {
      addMesh(g, new THREE.CylinderGeometry(0.11, 0.11, floorH, 10), MATS.pillar, px, y + floorH / 2, depth / 2 + 0.04);
    }
    // 窗棂（面向街道，带窗台、花格与暖光窗纸）
    const winCount = 2;
    for (let w = 0; w < winCount; w++) {
      const wx = -width / 2 + (w + 0.5) * (width / winCount);
      const wy = y + floorH * 0.56;
      addMesh(g, softBox(1.14, 1.30, 0.14, 0.04), MATS.woodDark, wx, wy, depth / 2 + 0.05);
      addMesh(g, softBox(0.90, 1.04, 0.14, 0.03), MATS.windowLit, wx, wy, depth / 2 + 0.08);
      for (const gx of [-0.22, 0.22]) {
        addMesh(g, new THREE.BoxGeometry(0.045, 1.04, 0.16), MATS.woodDark, wx + gx, wy, depth / 2 + 0.10);
      }
      for (const gy of [-0.25, 0.25]) {
        addMesh(g, new THREE.BoxGeometry(0.90, 0.045, 0.16), MATS.woodDark, wx, wy + gy, depth / 2 + 0.10);
      }
      addMesh(g, softBox(1.26, 0.09, 0.30, 0.02), MATS.stone, wx, wy - 0.68, depth / 2 + 0.14);
    }
    // 二层挑檐与雕花栏杆
    if (f < floors - 1) {
      const eave = createRoof(width + 0.3, depth + 0.3);
      eave.position.y = y + floorH;
      g.add(eave);
      addMesh(g, softBox(width + 0.1, 0.10, 0.12, 0.03), MATS.woodDark, 0, y + floorH - 0.78, depth / 2 + 0.22);
      const posts = Math.max(4, Math.round(width / 1.15));
      for (let p = 0; p <= posts; p++) {
        addMesh(g, new THREE.CylinderGeometry(0.025, 0.025, 0.62, 6), MATS.wood,
          -width / 2 + p * (width / posts), y + floorH - 0.46, depth / 2 + 0.22);
      }
    }
  }
  // 顶楼大屋檐
  const topRoof = createRoof(width + 0.6, depth + 0.5, index % 2 ? 0x2b4846 : 0x354744);
  topRoof.position.y = 0.6 + floors * floorH;
  g.add(topRoof);

  // 竖排招牌与木托架
  const signs = ['金碧茶肆', '巴渝绣坊', '山城酒楼', '灯笼铺', '百味小吃', '古器物斋', '川江客栈', '竹影书屋'];
  const tex = signTexture(signs[index % signs.length], '#3a2418', '#e7c987', true);
  addMesh(g, softBox(0.72, 2.62, 0.10, 0.04), MATS.woodDark,
    width / 2 - 0.7, 0.6 + floorH + 1.25, depth / 2 + 0.12);
  addMesh(g, new THREE.PlaneGeometry(0.62, 2.5), new THREE.MeshBasicMaterial({ map: tex }),
    width / 2 - 0.7, 0.6 + floorH + 1.25, depth / 2 + 0.18);
  addMesh(g, new THREE.CylinderGeometry(0.035, 0.035, 0.55, 6), MATS.woodDark,
    width / 2 - 0.7, 0.6 + floorH + 2.60, depth / 2 + 0.36).rotation.x = 0.8;

  // 门前灯笼与檐下木花格
  addLantern(g, width / 2 - 1.35, 0.6 + floorH - 0.35, depth / 2 + 0.55);
  addLantern(g, -width / 2 + 1.35, 0.6 + floorH - 0.35, depth / 2 + 0.55);

  // 垂挂三角梅：直接挂在各自立面檐下，避免贴墙偏移导致悬空或埋入墙体
  for (const lx of [-width / 2 + 0.5, width / 2 - 0.6]) {
    createVine(g, lx, 4.15, depth / 2 + 0.14);
  }
  return g;
}

function addLantern(parent, x, y, z, withLight = false) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  addMesh(g, new THREE.CylinderGeometry(0.015, 0.015, 0.36, 6), MATS.gold, 0, 0.18, 0);
  addMesh(g, new THREE.SphereGeometry(0.22, 14, 12), MATS.lantern, 0, -0.06, 0).scale.set(1, 1.18, 1);
  for (const sy of [-0.20, 0.08]) {
    addMesh(g, new THREE.TorusGeometry(0.20, 0.012, 6, 16), MATS.gold, 0, sy, 0).rotation.x = Math.PI / 2;
  }
  addMesh(g, new THREE.CylinderGeometry(0.10, 0.10, 0.06, 10), MATS.gold, 0, 0.19, 0);
  addMesh(g, new THREE.CylinderGeometry(0.10, 0.10, 0.06, 10), MATS.gold, 0, -0.31, 0);
  addMesh(g, new THREE.CylinderGeometry(0.02, 0.02, 0.22, 6), MATS.gold, 0, -0.44, 0);
  // 灯芯暖光与光晕：夜色里的红灯笼自带柔光（加色叠加，不额外增加实体光源）
  addMesh(g, new THREE.SphereGeometry(0.085, 8, 6), MATS.lanternGlow, 0, -0.06, 0.185).scale.set(0.8, 1.2, 0.3);
  const halo = new THREE.Sprite(LANTERN_HALO_MAT);
  halo.scale.set(2.6, 2.6, 1);
  halo.position.set(0, -0.06, 0.05);
  g.add(halo);
  if (withLight) {
    const light = new THREE.PointLight(0xffb066, 26, 16, 2);
    light.position.set(0, -0.06, 0.25);
    g.add(light);
  }
  parent.add(g);
  return g;
}

function createArchway(z, text) {
  const g = new THREE.Group();
  g.position.set(0, groundY(z), z);
  // 牌坊立柱落在路缘石带上（|x|=6.3），不再侵入 10.8m 宽的石板路面
  const PILLAR_X = 6.3;
  for (const sx of [-1, 1]) {
    addMesh(g, new THREE.CylinderGeometry(0.32, 0.36, 7.2, 14), MATS.pillar, sx * PILLAR_X, 3.6, 0);
    addMesh(g, softBox(1.15, 0.40, 1.15, 0.06), MATS.stoneDark, sx * PILLAR_X, 0.20, 0);
    addMesh(g, softBox(1.35, 0.14, 1.35, 0.04), MATS.stone, sx * PILLAR_X, 0.45, 0);
    addMesh(g, new THREE.TorusGeometry(0.35, 0.04, 6, 16), MATS.gold, sx * PILLAR_X, 1.2, 0).rotation.x = Math.PI / 2;
  }
  addMesh(g, softBox(14.2, 0.6, 1.0, 0.08), MATS.woodDark, 0, 6.4, 0);
  addMesh(g, softBox(12.6, 0.24, 0.5, 0.04), MATS.gold, 0, 5.95, 0.25);
  const roof = createRoof(14.6, 2.2, 0x2c4846);
  roof.position.y = 7.0;
  g.add(roof);
  const tex = signTexture(text, '#3d2418', '#f0d290', false);
  addMesh(g, softBox(4.85, 1.35, 0.12, 0.04), MATS.woodDark, 0, 6.4, 0.48);
  addMesh(g, new THREE.PlaneGeometry(4.6, 1.15), new THREE.MeshBasicMaterial({ map: tex }), 0, 6.4, 0.56);
  addLantern(g, -3.8, 5.9, 0.45, true);
  addLantern(g, 3.8, 5.9, 0.45, true);
  return g;
}

/** 重庆黄葛树：粗壮树干、板根、气根与浓密分层树冠；fire=true 时化作火国火桑红叶。 */
function createHuanggeTree(z, side, size = 1, fire = false) {
  const g = new THREE.Group();
  // 落在路缘石与建筑立面之间的绿化带内（|x| 7.1~7.6），不再埋进墙体
  const x = side * (7.15 + rng() * 0.45);
  g.position.set(x, groundAt(x, z), z);
  g.scale.setScalar(size);

  const trunkMat = MATS.bark;
  const trunk = addMesh(g, new THREE.CylinderGeometry(0.26, 0.42, 3.2, 10), trunkMat, 0, 1.6, 0);
  trunk.rotation.z = side * 0.10;
  // 板根与气根
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4;
    const root = addMesh(g, new THREE.CylinderGeometry(0.05, 0.11, 1.1, 6), trunkMat,
      Math.cos(a) * 0.34, 0.5, Math.sin(a) * 0.34);
    root.rotation.z = Math.cos(a) * 0.35;
    root.rotation.x = -Math.sin(a) * 0.35;
  }
  for (let i = 0; i < 3; i++) {
    const rx = (rng() - 0.5) * 1.4;
    const rz = (rng() - 0.5) * 1.0;
    addMesh(g, new THREE.CylinderGeometry(0.022, 0.03, 2.3 + rng(), 6), trunkMat, rx, 1.5, rz);
  }
  // 分枝
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + rng() * 0.5;
    const branch = addMesh(g, new THREE.CylinderGeometry(0.08, 0.16, 2.2, 8), trunkMat,
      Math.cos(a) * 0.65, 3.2 + rng() * 0.4, Math.sin(a) * 0.65);
    branch.rotation.z = -Math.cos(a) * 0.75;
    branch.rotation.x = Math.sin(a) * 0.75;
  }
  // 分层浓密树冠（深浅交错）；火桑为朱红/赤金/绛红
  const crowns = fire ? [
    [0, 4.5, 0, 1.55, MATS.leafFire], [-1.15, 3.9, 0.35, 1.05, MATS.leafFireLight],
    [1.20, 4.0, -0.30, 1.10, MATS.leafFireDark], [0.25, 5.4, -0.45, 0.95, MATS.leafFireLight],
    [-0.45, 5.2, 0.70, 0.90, MATS.leafFireDark], [0.80, 4.5, 0.85, 0.75, MATS.leafFire],
  ] : [
    [0, 4.5, 0, 1.55, MATS.leaf], [-1.15, 3.9, 0.35, 1.05, MATS.leafLight],
    [1.20, 4.0, -0.30, 1.10, MATS.leafDark], [0.25, 5.4, -0.45, 0.95, MATS.leafLight],
    [-0.45, 5.2, 0.70, 0.90, MATS.leafDark], [0.80, 4.5, 0.85, 0.75, MATS.leaf],
  ];
  for (const [cx, cy, cz, r, m] of crowns) {
    const crown = addMesh(g, new THREE.IcosahedronGeometry(r, 1), m, cx, cy, cz);
    crown.scale.set(1.15, 0.82, 1.05);
  }
  return g;
}

/** 竹丛：多竿竹节、细长竹叶，填补建筑间隙。 */
function createBambooClump(z, side, count = 6) {
  const g = new THREE.Group();
  const x = side * (6.98 + rng() * 0.4);
  g.position.set(x, groundAt(x, z), z);
  for (let i = 0; i < count; i++) {
    const h = 2.8 + rng() * 2.2;
    const bx = (i - count / 2) * 0.24 + (rng() - 0.5) * 0.18;
    const bz = (rng() - 0.5) * 0.9;
    const cane = addMesh(g, new THREE.CylinderGeometry(0.038, 0.055, h, 8), MATS.bamboo, bx, h / 2, bz);
    cane.rotation.z = (rng() - 0.5) * 0.12;
    for (let j = 1; j <= 2; j++) {
      addMesh(g, new THREE.TorusGeometry(0.045, 0.012, 5, 10), MATS.bambooNode, bx, h * j / 3, bz).rotation.x = Math.PI / 2;
    }
    for (let j = 0; j < 3; j++) {
      const ly = h * (0.52 + j * 0.16);
      const dir = j % 2 ? 1 : -1;
      const leaf = addMesh(g, new THREE.SphereGeometry(0.24, 7, 5), j % 3 ? MATS.leaf : MATS.leafLight,
        bx + dir * (0.26 + rng() * 0.12), ly, bz + (rng() - 0.5) * 0.3);
      leaf.scale.set(1.6, 0.16, 0.42);
      leaf.rotation.z = dir * (0.25 + rng() * 0.4);
      leaf.rotation.y = rng() * Math.PI;
    }
  }
  return g;
}

/** 草丛：细叶成束，消除地面空隙。 */
function createGrassClump(parent, x, y, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rng() * 0.4;
    const blade = addMesh(g, new THREE.ConeGeometry(0.055, 0.38 + rng() * 0.28, 5),
      i % 2 ? MATS.leafLight : MATS.leaf, Math.cos(a) * 0.12, 0.20, Math.sin(a) * 0.12);
    blade.rotation.z = Math.cos(a) * 0.38;
    blade.rotation.x = -Math.sin(a) * 0.38;
  }
  parent.add(g);
  return g;
}

/** 灌木 / 山茶 / 三角梅花簇。 */
function createShrub(parent, x, y, z, flowers = 'none', scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  for (let i = 0; i < 3; i++) {
    const r = 0.34 + rng() * 0.22;
    const bush = addMesh(g, new THREE.IcosahedronGeometry(r, 1), i % 2 ? MATS.leaf : MATS.leafDark,
      (i - 1) * 0.34, r * 0.72, (rng() - 0.5) * 0.32);
    bush.scale.set(1.1, 0.85, 1.0);
  }
  if (flowers !== 'none') {
    const fm = flowers === 'bougainvillea' ? MATS.flowerPink
      : flowers === 'camellia' ? MATS.flowerRed : MATS.flowerCream;
    for (let i = 0; i < 7; i++) {
      addMesh(g, new THREE.SphereGeometry(0.07 + rng() * 0.045, 7, 5), fm,
        (rng() - 0.5) * 1.2, 0.32 + rng() * 0.55, (rng() - 0.5) * 0.65);
    }
  }
  parent.add(g);
  return g;
}

/** 石砌花池：沿街填满路缘与建筑立面之间的绿化带，不再嵌入墙体或压住石栏。 */
function createFlowerBed(z, side, flowers) {
  const g = new THREE.Group();
  const x = side * (7.02 + rng() * 0.16);
  g.position.set(x, groundAt(x, z), z);
  addMesh(g, softBox(1.30, 0.46, 3.6, 0.06), MATS.stoneDark, 0, 0.16, 0);
  addMesh(g, softBox(1.36, 0.10, 3.68, 0.03), MATS.stone, 0, 0.41, 0);
  addMesh(g, softBox(1.04, 0.08, 3.26, 0.02), MATS.soil, 0, 0.43, 0);
  for (let i = 0; i < 2; i++) {
    createShrub(g, (rng() - 0.5) * 0.3, 0.43, -0.8 + i * 1.6, flowers, 0.95);
  }
  for (let i = 0; i < 4; i++) {
    createGrassClump(g, (rng() - 0.5) * 0.9, 0.45, -1.5 + rng() * 3.0, 0.65);
  }
  return g;
}

/** 垂挂三角梅藤蔓：软化吊脚楼墙面与檐角。 */
function createVine(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  for (let i = 0; i < 4; i++) {
    const drop = 0.5 + rng() * 1.4;
    const vx = (rng() - 0.5) * 1.4;
    addMesh(g, new THREE.CylinderGeometry(0.014, 0.018, drop, 5), MATS.bark, vx, -drop / 2, 0);
    for (let j = 0; j < 3; j++) {
      addMesh(g, new THREE.SphereGeometry(0.06 + rng() * 0.035, 6, 5),
        j % 3 ? MATS.flowerPink : MATS.leafLight,
        vx + (rng() - 0.5) * 0.2, -0.15 - rng() * drop, (rng() - 0.5) * 0.15);
    }
  }
  parent.add(g);
  return g;
}

/** 人物身边的小道具：棋桌、货摊、说书鼓、画架，强化剧情识别。 */
function createNpcProp(id, x, z) {
  const g = new THREE.Group();
  g.position.set(x, groundY(z), z);
  if (id === 'chess') {
    addMesh(g, new THREE.CylinderGeometry(0.55, 0.5, 0.10, 16), MATS.wood, 0, 0.85, 0);
    addMesh(g, new THREE.CylinderGeometry(0.12, 0.16, 0.85, 10), MATS.woodDark, 0, 0.42, 0);
    const board = addMesh(g, new THREE.PlaneGeometry(0.72, 0.80), mat(0xd9b77a), 0, 0.91, 0);
    board.rotation.x = -Math.PI / 2;
    // 两只石鼓凳摆在棋桌临街一侧与临街前侧，避让左侧的老陈（不再与他重叠、也不再用绿叶球充当凳面）
    for (const [sx, sz] of [[1.02, 0], [0, 1.02]]) {
      addMesh(g, new THREE.CylinderGeometry(0.20, 0.24, 0.44, 12), MATS.stone, sx, 0.22, sz);
      addMesh(g, new THREE.CylinderGeometry(0.23, 0.23, 0.05, 12), MATS.woodLight, sx, 0.465, sz);
    }
  } else if (id === 'sheep') {
    addMesh(g, softBox(1.8, 0.14, 0.9, 0.05), MATS.woodLight, 0, 0.90, 0);
    for (const sx of [-0.75, 0.75]) {
      for (const sz of [-0.32, 0.32]) {
        addMesh(g, new THREE.CylinderGeometry(0.07, 0.07, 0.9, 8), MATS.woodDark, sx, 0.45, sz);
      }
    }
    // 软萌小羊玩偶（圆球组合）
    addMesh(g, new THREE.SphereGeometry(0.22, 12, 10), mat(0xf7f2e6), -0.35, 1.16, 0);
    addMesh(g, new THREE.SphereGeometry(0.13, 10, 8), mat(0x4b3e31), -0.35, 1.30, 0.14);
    addMesh(g, new THREE.SphereGeometry(0.20, 12, 10), mat(0xf7f2e6), 0.30, 1.14, 0.1);
    addMesh(g, new THREE.SphereGeometry(0.11, 10, 8), MATS.flowerPink, 0.62, 1.05, 0.06);
  } else if (id === 'story') {
    addMesh(g, new THREE.CylinderGeometry(0.42, 0.48, 0.72, 18), MATS.pillar, 0, 0.36, 0);
    addMesh(g, new THREE.TorusGeometry(0.44, 0.025, 6, 18), MATS.gold, 0, 0.72, 0).rotation.x = Math.PI / 2;
    addMesh(g, new THREE.CylinderGeometry(0.44, 0.44, 0.08, 18), mat(0xe5c98e), 0, 0.74, 0);
    addMesh(g, new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), MATS.bamboo, 0.85, 0.75, 0);
    addMesh(g, new THREE.PlaneGeometry(0.7, 1.0), new THREE.MeshBasicMaterial({
      map: signTexture('说书', '#4a2b1c', '#f0d290', true), transparent: true,
    }), 0.85, 1.55, 0.02);
  } else if (id === 'artist') {
    addMesh(g, new THREE.CylinderGeometry(0.035, 0.035, 1.6, 8), MATS.woodDark, 0, 0.8, 0);
    addMesh(g, softBox(0.9, 0.7, 0.06, 0.03), MATS.clothWhite, 0, 1.25, 0.06).rotation.x = -0.18;
    addMesh(g, new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), MATS.woodDark, 0, 0.45, 0.25).rotation.x = 0.35;
    addMesh(g, new THREE.CylinderGeometry(0.12, 0.10, 0.18, 10), MATS.stone, 0.55, 0.09, 0.25);
  }
  return g;
}

// ============================================================================
// 主场景构建
// ============================================================================

export function createGameScene(container, callbacks = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0f28);
  scene.fog = new THREE.FogExp2(0x161a3e, 0.0072);

  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 320);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // 夜色光照：冷色月光 + 夜蓝环境光，沿街暖色灯火另行点缀（灯火阑珊）
  scene.add(new THREE.HemisphereLight(0x7c90e8, 0x241f38, 0.85));
  const moonLight = new THREE.DirectionalLight(0xb4c4ff, 1.15);
  moonLight.position.set(-34, 70, -62);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  moonLight.shadow.camera.near = 1;
  moonLight.shadow.camera.far = 180;
  moonLight.shadow.camera.left = -42;
  moonLight.shadow.camera.right = 42;
  moonLight.shadow.camera.top = 66;
  moonLight.shadow.camera.bottom = -66;
  moonLight.shadow.bias = -0.0006;
  scene.add(moonLight);
  // 淡紫补光：照亮背光面，保留夜景层次
  const fill = new THREE.DirectionalLight(0x9a86e0, 0.42);
  fill.position.set(26, 22, 44);
  scene.add(fill);
  // 火国暖色逆光：火盆与宫灯方向来的边缘光，勾出发丝、脸颊与肩线，强化立体感
  const rim = new THREE.DirectionalLight(0xff9a5c, 0.62);
  rim.position.set(10, 16, -38);
  scene.add(rim);

  // 深蓝紫夜空：星辰、明月与定时烟花（含闪光灯）
  const nightSky = createNightSky(scene);
  // 火国主题：皇都大殿、御道红毯、火盆与漫天火星（参考七神下界火国皇都/圣皇宫场景）
  const fireKit = createFireKit({ MATS, softBox, addMesh, createRoof, signTexture, groundY, groundAt });
  const fireEnv = fireKit.buildEnvironment(scene);
  const dialogueFx = fireKit.createDialogueFx();
  scene.add(dialogueFx);
  // 街市暖光：席棚与摊位旁的固定暖色点光（真实光源只保留少量，其余用光晕/光池贴图表现）
  const stallLightA = new THREE.PointLight(0xffa65c, 5.5, 9, 2);
  stallLightA.position.set(1.6, groundY(0) + 2.0, 0.5);
  scene.add(stallLightA);
  const stallLightB = new THREE.PointLight(0xffa65c, 4.5, 9, 2);
  stallLightB.position.set(-1.6, groundY(-22) + 1.8, -21.6);
  scene.add(stallLightB);

  // （旧白昼天空穹顶已替换为 sky.js 的深蓝紫夜空、星辰与明月）

  // 远山剪影：前后各两重，山脚沉入夜雾、脊线向上渐融夜空，勾勒山城层次
  function addRidge(z, w, h, seed, tone) {
    const seg = 56;
    const positions = [];
    const colors = [];
    const indices = [];
    const cBase = new THREE.Color(0x121838).lerp(new THREE.Color(tone), 0.35);
    const cTop = new THREE.Color(0x2a2a60).lerp(new THREE.Color(0x3a2c62), 0.45);
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      const x = (t - 0.5) * w;
      let f = 0.60 + 0.24 * Math.sin(t * Math.PI * 4.6 + seed) + 0.15 * Math.sin(t * Math.PI * 9.3 + seed * 1.7) + 0.07 * Math.sin(t * Math.PI * 17.1 + seed * 2.9);
      f = Math.max(0.16, f);
      positions.push(x, -0.5, z, x, h * f, z);
      colors.push(cBase.r, cBase.g, cBase.b, cTop.r, cTop.g, cTop.b);
      if (i < seg) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, fog: false, side: THREE.DoubleSide,
    })));
  }
  // 街尾（-Z）两重：近山略深、远山更淡（夜色藏蓝）
  addRidge(-104, 240, 34, 2.4, 0x252c5e);
  addRidge(-128, 320, 54, 0.8, 0x1d2554);
  // 街口（+Z）两重：与街尾呼应，回望牌坊外也是层叠山影
  addRidge(96, 250, 38, 4.1, 0x252c5e);
  addRidge(118, 330, 56, 1.6, 0x1d2554);

  const midZ = (Z_START + Z_END) / 2;
  const roadLen = Math.abs(Z_START - Z_END);

  // 相机与姓名牌遮挡检测用的粗代理：建筑 AABB + 树冠球体（开销远低于对全部网格做逐帧射线检测）
  const occluders = { boxes: [], spheres: [] };
  function addOccluderBox(obj) {
    obj.updateMatrixWorld(true);
    occluders.boxes.push(new THREE.Box3().setFromObject(obj));
  }
  function addTreeOccluder(tree, size) {
    // 树冠整体包络球（以树根为基准，随缩放同步）
    occluders.spheres.push({
      center: new THREE.Vector3(tree.position.x, tree.position.y + 4.45 * size, tree.position.z),
      radius: 2.85 * size,
    });
  }

  // 两侧连续山坡坡地：加宽到 ±75m 并前后延伸，直接作为山城远景与地平线，不再另铺悬空平板
  const bankW = 150;
  const bankL = roadLen + 96;
  const bankGeo = new THREE.PlaneGeometry(bankW, bankL, 40, 64);
  bankGeo.rotateX(-Math.PI / 2);
  const bpos = bankGeo.attributes.position;
  for (let i = 0; i < bpos.count; i++) {
    const localX = bpos.getX(i);
    const worldZ = bpos.getZ(i) + midZ;
    bpos.setY(i, groundAt(localX, worldZ));
  }
  bankGeo.computeVertexNormals();
  const bank = new THREE.Mesh(bankGeo, MATS.bank);
  bank.position.z = midZ;
  bank.receiveShadow = true;
  scene.add(bank);

  // 石阶街道：按坡度生成带 UV 的斜面 + 台阶横条（两端各延伸 18m 直抵尽端屋舍，避免路面在牌坊后突兀截断成草地）
  const roadExt = 18;
  const roadGeo = new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, roadLen + roadExt * 2, 1, 56);
  roadGeo.rotateX(-Math.PI / 2);
  const pos = roadGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i) + midZ;
    pos.setY(i, groundY(z));
  }
  roadGeo.computeVertexNormals();
  const road = new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({
    map: stoneTexture(), roughness: 0.80, metalness: 0.04,
  }));
  road.position.z = midZ;
  road.receiveShadow = true;
  scene.add(road);

  // 地面暖光池：沿街灯火洒在青石板上的暖色光斑（加色叠加，随坡度倾斜贴合路面）
  const poolGeo = new THREE.PlaneGeometry(1, 1);
  for (let z = Z_START + 14; z > Z_END - 14; z -= 4.7) {
    const seq = Math.round((z + 100) / 4.7);
    const px = (seq % 2 === 0 ? -1 : 1) * (1.2 + (seq % 3) * 0.55);
    const size = 6.2 + (seq % 2) * 1.8;
    const pool = new THREE.Mesh(poolGeo, WARM_POOL_MAT);
    pool.rotation.x = -Math.PI / 2 + 0.055;
    pool.position.set(px, groundY(z) + 0.08, z);
    pool.scale.set(size, size * 1.35, 1);
    pool.renderOrder = 2;
    scene.add(pool);
  }

  // 台阶立面装饰（间隔 3.6，兼顾石阶层次与绘制开销）
  for (let z = Z_START + roadExt - 1.2; z > Z_END - roadExt; z -= 3.6) {
    const step = addMesh(scene, new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2, 0.10, 0.22),
      (Math.round(z) % 2 === 0) ? MATS.stone : MATS.stoneDark, 0, groundY(z) + 0.02, z);
    step.rotation.x = 0.055;
    step.receiveShadow = true;
  }

  // 两侧石栏与沿街石砌路缘：沿坡一整条，避免大量独立 draw call
  for (const sx of [-1, 1]) {
    const rail = addMesh(scene, new THREE.BoxGeometry(0.34, 0.58, roadLen),
      MATS.stone, sx * (ROAD_HALF_WIDTH + 0.18), groundY(midZ) + 0.27, midZ);
    rail.rotation.x = 0.055;
    rail.castShadow = true;
    const curb = addMesh(scene, new THREE.BoxGeometry(0.75, 0.30, roadLen),
      MATS.stoneDark, sx * (ROAD_HALF_WIDTH + 0.68), groundY(midZ) + 0.10, midZ);
    curb.rotation.x = 0.055;
    // 栏顶石柱
    for (let z = Z_START - 3; z > Z_END; z -= 6.5) {
      addMesh(scene, new THREE.CylinderGeometry(0.14, 0.16, 0.78, 8), MATS.stone,
        sx * (ROAD_HALF_WIDTH + 0.18), groundY(z) + 0.36, z);
      addMesh(scene, new THREE.SphereGeometry(0.16, 10, 8), MATS.stoneDark,
        sx * (ROAD_HALF_WIDTH + 0.18), groundY(z) + 0.78, z);
    }
  }

  // 牌坊与街尾楼阁
  scene.add(createArchway(Z_START, '金碧正街'));
  scene.add(createArchway(Z_END - 2, '山城器物'));
  const endPavilion = createStiltHouse(Z_END - 10, -1, 2);
  endPavilion.scale.setScalar(1.35);
  scene.add(endPavilion);
  addOccluderBox(endPavilion);
  const endPavilionR = createStiltHouse(Z_END - 12, 1, 5);
  endPavilionR.scale.setScalar(1.25);
  scene.add(endPavilionR);
  addOccluderBox(endPavilionR);

  // 街道两端远景收口：石砌挡墙 + 层叠屋舍 + 黄葛树
  // dir=+1 表示收在街尾（-Z 端，屋舍朝 +Z 面向街道）；dir=-1 表示收在街口牌坊外（+Z 端，朝 -Z）
  function addStreetVista(z, dir) {
    const winPane = MATS.windowLit;
    // 连排屋舍：错层 2~3 层、带石基、木柱、格窗与层间挑檐，避免尽端只是一面空墙；两侧随坡地抬升成台地式民居
    for (let i = -4; i <= 4; i++) {
      const vx = i * 5.62;
      const baseY = groundAt(vx, z) + 0.05;
      const floors = (Math.abs(i) + (dir > 0 ? 0 : 1)) % 2 === 0 ? 3 : 2;
      const floorH = 2.9;
      const vh = floors * floorH + 0.9;
      const vhouse = addMesh(scene, softBox(5.66, vh, 4.2, 0.05), MATS.plaster, vx, baseY + vh / 2, z);
      addOccluderBox(vhouse);
      addMesh(scene, softBox(5.78, 0.9, 4.34, 0.05), MATS.stoneDark, vx, baseY + 0.45, z);
      for (let f = 0; f < floors; f++) {
        const fy = baseY + 0.9 + f * floorH;
        addMesh(scene, softBox(5.7, 0.2, 0.24, 0.04), MATS.woodDark, vx, fy + floorH - 0.12, z + dir * 2.12);
        for (const px of [-2.68, 2.68]) {
          addMesh(scene, new THREE.CylinderGeometry(0.12, 0.12, floorH, 8), MATS.pillar,
            vx + px, fy + floorH / 2, z + dir * 2.1);
        }
        for (const wx of [-1.35, 1.35]) {
          const wy = fy + floorH * 0.56;
          addMesh(scene, softBox(1.14, 1.30, 0.14, 0.04), MATS.woodDark, vx + wx, wy, z + dir * 2.12);
          addMesh(scene, softBox(0.90, 1.04, 0.14, 0.03), winPane, vx + wx, wy, z + dir * 2.16);
          for (const gx of [-0.22, 0.22]) {
            addMesh(scene, new THREE.BoxGeometry(0.045, 1.04, 0.16), MATS.woodDark, vx + wx + gx, wy, z + dir * 2.18);
          }
          for (const gy of [-0.25, 0.25]) {
            addMesh(scene, new THREE.BoxGeometry(0.90, 0.045, 0.16), MATS.woodDark, vx + wx, wy + gy, z + dir * 2.18);
          }
          addMesh(scene, softBox(1.26, 0.09, 0.30, 0.02), MATS.stone, vx + wx, wy - 0.68, z + dir * 2.2);
        }
        if (f < floors - 1) {
          const eave = createRoof(5.96, 4.7, i % 2 ? 0x2b4846 : 0x354744);
          eave.position.set(vx, fy + floorH, z);
          scene.add(eave);
        }
      }
      const vr = createRoof(6.2, 4.9, i % 2 ? 0x2b4846 : 0x354744);
      vr.position.set(vx, baseY + vh, z);
      scene.add(vr);
    }
    for (const side of [-1, 1]) {
      const vt1 = createHuanggeTree(z + dir * 3.4, side, 1.35);
      scene.add(vt1);
      addTreeOccluder(vt1, 1.35);
      const vt2 = createHuanggeTree(z + dir * 8.6, side, 1.05);
      scene.add(vt2);
      addTreeOccluder(vt2, 1.05);
    }
  }
  addStreetVista(Z_END - 21, 1);
  addStreetVista(Z_START + 21, -1);

  // 两侧吊脚楼（间隔收紧，减少缝隙）
  let idx = 0;
  for (let z = Z_START - 4; z > Z_END - 2; z -= 8.6) {
    const houseL = createStiltHouse(z, -1, idx);
    scene.add(houseL);
    addOccluderBox(houseL);
    const houseR = createStiltHouse(z - 3.8, 1, idx + 3);
    scene.add(houseR);
    addOccluderBox(houseR);
    idx += 1;
  }

  // 后景层叠屋舍剪影：填充吊脚楼背后与街尾，消除建筑间隙露白
  for (let z = Z_START - 1; z > Z_END - 14; z -= 7.4) {
    for (const side of [-1, 1]) {
      const bx = side * (18.2 + (idx % 3) * 1.6);
      const by = groundAt(bx, z);
      const bw = 6.2 + rng() * 2.2;
      const bh = 5.5 + rng() * 3.0;
      const backHouse = addMesh(scene, softBox(bw, bh, 5.2, 0.05), MATS.plaster, bx, by + bh / 2, z);
      addOccluderBox(backHouse);
      const backRoof = createRoof(bw + 0.5, 5.4);
      backRoof.position.set(bx, by + bh, z);
      scene.add(backRoof);
      // 后景小窗：开在临街立面（朝向街道中心的一侧），而非埋在体块内部
      for (const wz of [-1.3, 1.3]) {
        addMesh(scene, softBox(0.10, 0.95, 0.72, 0.02), MATS.woodDark,
          bx - side * (bw / 2 + 0.05), by + bh * 0.62, z + wz);
      }
    }
    idx += 1;
  }

  // 花草树木密集填充：黄葛树、竹丛、山茶、草丛与石花池（建筑立面垂挂的三角梅随各栋建筑挂设）
  let foliage = 0;
  for (let z = Z_START - 1; z > Z_END - 2; z -= 6.4) {
    const side = (Math.round(z / 6.4) % 2 === 0) ? 1 : -1;
    const treeSize = 0.85 + rng() * 0.35;
    // 每隔两株换成火国火桑（红叶），与黄葛绿树相间
    const fireTree = Math.round(z / 6.4) % 3 === 0;
    const tree = createHuanggeTree(z, side, treeSize, fireTree);
    scene.add(tree);
    addTreeOccluder(tree, treeSize);
    foliage += tree.children.length;
    const bamboo = createBambooClump(z - 3.1, -side, 6);
    scene.add(bamboo);
    foliage += bamboo.children.length;
    const bed = createFlowerBed(z - 1.6, side, rng() > 0.45 ? 'bougainvillea' : 'camellia');
    scene.add(bed);
    foliage += bed.children.length;
    // 石栏内沿点缀草丛与山茶
    const edgeX = -side * (ROAD_HALF_WIDTH + 0.85);
    createShrub(scene, edgeX, groundY(z - 4.2) + 0.22, z - 4.2, 'camellia', 0.65);
    createGrassClump(scene, side * (ROAD_HALF_WIDTH + 0.92), groundY(z - 2.3) + 0.20, z - 2.3, 0.9);
    foliage += 4;
  }
  // 牌坊两侧与街尾花木收边（避让牌坊基座）
  for (const az of [Z_START + 1.5, Z_END - 3.5]) {
    for (const side of [-1, 1]) {
      const gateTree = createHuanggeTree(az + 2.8, side, 1.15, true);
      scene.add(gateTree);
      addTreeOccluder(gateTree, 1.15);
      createShrub(scene, side * (ROAD_HALF_WIDTH + 1.1), groundY(az) + 0.2, az - 3.4, 'camellia', 1.1);
      createGrassClump(scene, side * (ROAD_HALF_WIDTH + 0.9), groundY(az) + 0.2, az - 2.2, 1.0);
      foliage += 10;
    }
  }

  // 跨街灯笼串：绳索两端嵌入两侧立面，不再悬空
  for (let z = 30; z > Z_END; z -= 14) {
    addLantern(scene, -5.5, groundY(z) + 4.3, z, z % 20 === 0);
    addLantern(scene, 5.5, groundY(z) + 4.3, z, false);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 15.5, 6), MATS.woodDark);
    rope.rotation.z = Math.PI / 2;
    rope.position.set(0, groundY(z) + 4.55, z);
    scene.add(rope);
  }

  // 主角（石昊式英气少年：朱红交领长衫 + 玄色内衬 + 赤金滚边 + 束发银冠 + 火焰纹前幅）
  const avatar = createSoftPerson({
    robe: 0xa8362e, robe2: 0x4a1a22, trim: 0xf3d79a, hair: 0x2a2230, eye: 0xd9a05a,
    hairStyle: 'ponytail', prop: 'sachet', gem: 0xffb06a, crown: true, scale: 1,
  });
  avatar.position.set(0, groundY(30), 30);
  avatar.rotation.y = Math.PI; // 面向 -Z
  avatar.traverse((o) => { if (o.isMesh && !o.userData.ink) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(avatar);

  // NPC 与道具、光环（火国色谱：绛红、赤金、玄红、紫棠；广袖 / 披风按身份区分）
  const npcs = new Map();
  const NPC_STYLE = {
    chess: { robe: 0x6e2f36, robe2: 0x3d1b26, trim: 0xf0cf8a, hair: 0xb9b2a6, eye: 0xd98a6a, hairStyle: 'bun', gem: 0xffb36b, beard: true, hat: 'scholarly-cap', prop: 'fan', wideSleeve: true },
    sheep: { robe: 0xc0403a, robe2: 0x7a1f26, trim: 0xf7dfa0, hair: 0x3a2430, eye: 0xe08a4a, hairStyle: 'long', gem: 0xffc06a, phoenix: true, prop: 'basket', female: true, wideSleeve: true },
    story: { robe: 0x8a3a34, robe2: 0x4a1e26, trim: 0xe7c987, hair: 0xc2bbae, eye: 0xe0a06a, hairStyle: 'long', gem: 0xffb06a, beard: true, hat: 'scholar', prop: 'scroll', cape: true, wideSleeve: true },
    artist: { robe: 0x7a4468, robe2: 0x46263e, trim: 0xecd196, hair: 0x3d2f5c, eye: 0xb68ae8, hairStyle: 'ponytail', gem: 0xffb0c8, hat: 'headband', prop: 'brush' },
  };
  const labelLayer = document.getElementById('npc-labels');
  NPC_DEFS.forEach((def) => {
    const person = createSoftPerson({ ...NPC_STYLE[def.id], scale: 1.1 });
    person.position.set(def.x, groundY(def.z), def.z);
    person.rotation.y = def.facing;
    person.traverse((o) => { if (o.isMesh && !o.userData.ink) { o.castShadow = true; o.receiveShadow = true; } });
    registerFade(person);
    scene.add(person);

    const label = document.createElement('div');
    label.className = 'npc-label';
    label.textContent = `${def.name} · ${def.title}`;
    labelLayer?.appendChild(label);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.70, 28),
      new THREE.MeshBasicMaterial({ color: 0xe7c987, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(def.x, groundY(def.z) + 0.04, def.z);
    scene.add(ring);

    scene.add(createNpcProp(def.id, def.x > 0 ? def.x - 1.25 : def.x + 1.25, def.z));
    npcs.set(def.id, { def, person, ring, label });
  });

  // ============================================================================
  // 夜市人气：无关路人、孩童与猫狗
  // ============================================================================
  const streetProps = [
    { x: -2.05, z: 20 }, { x: 2.05, z: 0 }, { x: -1.95, z: -22 }, { x: 2.05, z: -42 },
  ];
  const wanderers = [];
  const ctrlRng = makeRng(771233);

  /** 路人：沿街往返踱步，自动绕开摊位道具；到端点停步张望再转身，起停平滑。 */
  const STROLLERS = [
    { robe: 0x9e3b36, robe2: 0x5e2226, trim: 0xe8cf8a, hair: 0x24304e, eye: 0xd98a5a, gem: 0xffb36b, hairStyle: 'ponytail', lane: -1.9, z: 12, dir: -1, speed: 1.35, scale: 0.98 },
    { robe: 0x9e3b4e, robe2: 0x5e2233, trim: 0xf0d290, hair: 0x3c2a2a, eye: 0xc65a5a, gem: 0xffb36b, hairStyle: 'long', lane: 2.1, z: -28, dir: 1, speed: 1.2, scale: 0.96, female: true },
    { robe: 0x2f7a70, robe2: 0x1c4b47, trim: 0xe7c987, hair: 0xb9b6c8, eye: 0x64c8b8, gem: 0x9ff2d0, hairStyle: 'bun', lane: -0.9, z: -46, dir: 1, speed: 1.45, scale: 1.0, cape: true, wideSleeve: true },
    { robe: 0x6b4a9c, robe2: 0x3f2a63, trim: 0xecd196, hair: 0x4a3b66, eye: 0xa678e8, gem: 0xd0a8ff, hairStyle: 'twin', lane: 1.2, z: 34, dir: -1, speed: 1.3, scale: 0.93, female: true },
    { robe: 0xba6a34, robe2: 0x7a3f1d, trim: 0xf3dfae, hair: 0x2b2320, eye: 0xd99a56, gem: 0xffc46b, hairStyle: 'bun', lane: -2.5, z: -6, dir: 1, speed: 1.15, scale: 1.01, apron: true, female: true },
    { robe: 0x4b7a67, robe2: 0x2c4c3f, trim: 0xe7c987, hair: 0x2a2f3a, eye: 0x6fbf8f, gem: 0x9bffc8, hairStyle: 'ponytail', lane: 2.45, z: 22, dir: -1, speed: 1.5, scale: 1.0, cape: true },
    { robe: 0xc9a24a, robe2: 0x8a6a28, trim: 0xfff0c8, hair: 0x6b5a3a, eye: 0xd6b25c, gem: 0xffe08a, hairStyle: 'long', lane: -1.3, z: 40, dir: -1, speed: 1.25, scale: 0.94, female: true },
    { robe: 0x57708f, robe2: 0x33455c, trim: 0xdfe6f3, hair: 0x9aa0b8, eye: 0x8fb4e0, gem: 0xa8d8ff, hairStyle: 'bun', lane: 0.9, z: -14, dir: 1, speed: 1.3, scale: 1.02, wideSleeve: true },
  ];
  // 孩童：矮小、大头圆脸，举着小灯笼/糖葫芦在街上跑跳
  const CHILDREN = [
    { robe: 0xe0684a, robe2: 0x9c3a28, trim: 0xffe6a8, hair: 0x2c2632, eye: 0xb8643a, gem: 0xffd27a, hairStyle: 'kid', child: true, lane: -0.55, z: 16, dir: 1, speed: 2.3, scale: 1.0, run: true, zigzag: true, zMin: -8, zMax: 30 },
    { robe: 0x4f9e8a, robe2: 0x2b6154, trim: 0xf5e3b0, hair: 0x3a2c26, eye: 0x50a890, gem: 0x9fffe0, hairStyle: 'kid', child: true, lane: 0.75, z: -12, dir: -1, speed: 2.5, scale: 0.96, run: true, zigzag: true, zMin: -34, zMax: 6 },
    { robe: 0x7a63b8, robe2: 0x463673, trim: 0xf0dcae, hair: 0x2a2438, eye: 0xa07ee0, gem: 0xd8c4ff, hairStyle: 'kid', child: true, lane: -1.5, z: -34, dir: 1, speed: 2.2, scale: 1.02, run: true, zigzag: true, zMin: -58, zMax: -14 },
    { robe: 0xd6a04a, robe2: 0x8f6a2a, trim: 0xfff1c8, hair: 0x4a3526, eye: 0xd6a04a, gem: 0xffe08a, hairStyle: 'kid', child: true, lane: 1.55, z: 38, dir: -1, speed: 2.4, scale: 0.98, run: true, zigzag: true, zMin: 18, zMax: 50 },
  ];
  /** 缓存某位角色的私有材质，供镜头贴近时柔和淡出，避免圆滚滚熊猫糊住视野。 */
  function registerFade(obj) {
    const mats = new Set(), inks = [];
    obj.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData.ink) { inks.push(o); return; }
      if (o.material && o.material !== MATS.shadow) mats.add(o.material);
    });
    const list = [...mats].map((m) => ({ m, base: m.opacity === undefined ? 1 : m.opacity, transparent: m.transparent }));
    obj.userData.fade = { list, inks, value: 1 };
  }

  function spawnWanderer(cfg) {
    const person = createSoftPerson({ ...cfg, scale: cfg.scale ?? 1 });
    registerFade(person);
    person.position.set(cfg.lane, groundY(cfg.z), cfg.z);
    person.rotation.y = cfg.dir < 0 ? Math.PI : 0;
    person.traverse((o) => { if (o.isMesh && !o.userData.ink) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(person);
    wanderers.push({
      person, cfg, lane: cfg.lane, x: cfg.lane, z: cfg.z, dir: cfg.dir, speed: cfg.speed,
      zMin: cfg.zMin ?? -60, zMax: cfg.zMax ?? 50, phase: ctrlRng() * 6.28,
      seed: ctrlRng() * 6.28, blend: 1, pause: 0, paused: false,
      gait: cfg.run ? 9.6 + ctrlRng() * 0.8 : 5.6 + ctrlRng() * 0.7,
    });
  }
  STROLLERS.forEach(spawnWanderer);
  CHILDREN.forEach(spawnWanderer);

  function updateWanderers(dt, t) {
    // 每帧一次：主角与剧情 NPC 作为圆形障碍物，路人主动让开，避免圆体互穿
    const crowd = [{ x: avatar.position.x, z: avatar.position.z, r: 1.12 }];
    npcs.forEach((n) => crowd.push({ x: n.person.position.x, z: n.person.position.z, r: 1.08 * (n.person.scale.y || 1) }));
    for (const w of wanderers) {
      const { person, cfg } = w;
      const ud = person.userData;
      // 端点停步：慢慢收步 → 停步张望 → 转身再起
      if (w.paused) {
        w.pause -= dt;
        w.blend += (0 - w.blend) * Math.min(1, dt * 6);
        if (w.pause <= 0) {
          w.paused = false;
          w.dir = -w.dir;
        }
      } else {
        w.z += w.dir * w.speed * dt;
        w.blend += (1 - w.blend) * Math.min(1, dt * 5.5);
        if (w.z > w.zMax) { w.z = w.zMax; w.dir = -1; w.paused = true; w.pause = 0.7 + ctrlRng() * 1.1; }
        else if (w.z < w.zMin) { w.z = w.zMin; w.dir = 1; w.paused = true; w.pause = 0.7 + ctrlRng() * 1.1; }
      }
      // 靠近 NPC 摊位时向街心让开，避免穿桌穿摊
      let lane = w.lane;
      if (cfg.zigzag) lane += Math.sin(t * 1.35 + w.phase) * 0.5;
      for (const p of streetProps) {
        if (Math.sign(lane) !== Math.sign(p.x)) continue;
        const d = Math.abs(w.z - p.z);
        if (d < 2.7) lane -= Math.sign(lane) * (1 - d / 2.7) * 1.55;
      }
      for (const c of crowd) {
        const dz = Math.abs(w.z - c.z);
        if (dz > 2.0) continue;
        const gap = c.r;
        const dx = w.x - c.x;
        if (Math.abs(dx) < gap) {
          const push = (gap - Math.abs(dx)) * (1 - dz / 2.0) * 0.95;
          lane += (dx >= 0 ? 1 : -1) * push;
        }
      }
      lane = THREE.MathUtils.clamp(lane, -(ROAD_HALF_WIDTH - 0.5), ROAD_HALF_WIDTH - 0.5);
      w.x += (lane - w.x) * Math.min(1, dt * 3.2);
      person.position.set(w.x, groundY(w.z), w.z);
      const targetRot = w.dir < 0 ? Math.PI : 0;
      let diff = targetRot - person.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      person.rotation.y += diff * Math.min(1, dt * 4.2);
      // 自然步态：相位由步频驱动，起停用 blend 平滑混合，急转 / 停顿都像真人
      w.phase += dt * w.gait * (0.35 + 0.65 * w.blend);
      posePerson(ud, t, w.phase, w.blend, {
        run: !!cfg.run,
        seed: w.seed,
        lookY: w.paused ? Math.sin(t * 1.3 + w.seed) * 0.42 : Math.sin(t * 0.8 + w.seed) * 0.20,
      });
    }
  }

  // 猫狗：在自己的小地盘里闲逛、停步张望摇尾
  const pets = [];
  const PET_DEFS = [
    { kind: 'cat', fur: 0xd98a4a, belly: 0xfff3e0, eye: 0xc8ef6a, home: [-3.9, 13] },
    { kind: 'cat', fur: 0xf3ede2, belly: 0xffffff, eye: 0x7fd0ff, home: [3.9, -6] },
    { kind: 'cat', fur: 0x3a3542, belly: 0x8c8798, eye: 0xffd45c, home: [4.0, -35] },
    { kind: 'dog', fur: 0xd9a05b, belly: 0xfff0d8, eye: 0x3a2a22, home: [-3.7, 31] },
    { kind: 'dog', fur: 0xf2ede4, belly: 0xffffff, eye: 0x4a3a30, home: [-3.8, -33] },
  ];
  for (const d of PET_DEFS) {
    const pet = d.kind === 'cat' ? createCat(d) : createDog(d);
    pet.position.set(d.home[0], groundY(d.home[1]), d.home[1]);
    pet.rotation.y = ctrlRng() * 6.28;
    pet.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(pet);
    pets.push({
      obj: pet, home: d.home, kind: d.kind, x: d.home[0], z: d.home[1],
      tx: d.home[0], tz: d.home[1], speed: d.kind === 'cat' ? 0.62 : 1.05,
      phase: ctrlRng() * 6.28, state: 'idle', timer: 0.8 + ctrlRng() * 2.5, yaw: pet.rotation.y,
    });
  }
  function updatePets(dt, t) {
    for (const p of pets) {
      const ud = p.obj.userData;
      p.timer -= dt;
      if (p.state === 'idle') {
        // 停步：张望、摇尾，四肢缓缓收回站立姿
        ud.head.rotation.y = Math.sin(t * 1.4 + p.phase) * 0.38;
        for (const leg of ud.legs) leg.rotation.x *= 0.86;
        if (ud.tail) ud.tail.rotation.y = Math.sin(t * (p.kind === 'cat' ? 2.2 : 7.0) + p.phase) * (p.kind === 'cat' ? 0.4 : 0.65);
        if (p.timer <= 0) {
          const ang = ctrlRng() * Math.PI * 2;
          const rad = 0.7 + ctrlRng() * 1.7;
          p.tx = THREE.MathUtils.clamp(p.home[0] + Math.cos(ang) * rad, -4.15, 4.15);
          p.tz = THREE.MathUtils.clamp(p.home[1] + Math.sin(ang) * rad * 1.7, p.home[1] - 4.5, p.home[1] + 4.5);
          p.state = 'walk';
          p.timer = 4.2;
        }
      } else {
        const dx = p.tx - p.x;
        const dz = p.tz - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.14 || p.timer <= 0) {
          p.state = 'idle';
          p.timer = 1.4 + ctrlRng() * 3.4;
        } else {
          const step = Math.min(dist, p.speed * dt);
          p.x += (dx / dist) * step;
          p.z += (dz / dist) * step;
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - p.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          p.yaw += diff * Math.min(1, dt * 6);
          p.phase += dt * p.speed * 9.5;
          const sw = Math.sin(p.phase) * 0.62;
          ud.legs[0].rotation.x = sw;
          ud.legs[1].rotation.x = -sw;
          ud.legs[2].rotation.x = -sw;
          ud.legs[3].rotation.x = sw;
          ud.body.position.y = Math.abs(Math.sin(p.phase)) * 0.022;
          ud.head.rotation.y = Math.sin(t * 1.1 + p.phase * 0.1) * 0.12;
          if (ud.tail) ud.tail.rotation.y = Math.sin(t * 3.2 + p.phase) * 0.3;
        }
      }
      p.obj.position.set(p.x, groundY(p.z), p.z);
      p.obj.rotation.y = p.yaw;
    }
  }

  // ============================================================================
  // 第三人称控制器（支持抬头望天、跳跃疾行；V 键切换自由三维观景视角）
  // ============================================================================
  const controls = {
    yaw: 0,          // 0 = 相机在主角身后（+Z），面向 -Z
    pitch: 0.1,      // 负值 = 抬头望天（镜头压低，视线越过主角头顶望向夜空）
    distance: 7.2,
    keys: new Set(),
    dragging: false,
    lastX: 0, lastY: 0,
    walkPhase: 0,
    moveBlend: 0,     // 步态混合：0 待机 ↔ 1 行走，起停平滑过渡
    nearNpc: null,
    enabled: true,
    jump: 0,         // 跳跃离地高度
    vy: 0,           // 跳跃竖直速度
    roll: 0,         // 前滚翻剩余时长（0 = 未在翻滚）
    rollDuration: 0.78,
    landPulse: 0,    // 落地挤压脉冲（1 → 0）
    wasAir: false,
    fly: false,      // 观景视角：相机脱离主角，在三维空间自由飞行
  };
  const sfx = createPandaSfx();
  // 帧率巡检：滚动平均，供调试句柄读取
  let fpsSmooth = 60;

  const MOVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
  const EXTRA_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'c', 'control', 'shift'];
  const PITCH_ORBIT = [-1.0, 1.28];
  const PITCH_FLY = [-1.45, 1.45];
  const WALK_X = ROAD_HALF_WIDTH - 0.5;
  const WALK_Z_MIN = Z_END - roadExt + 2.4;
  const WALK_Z_MAX = Z_START + roadExt - 2.4;

  // 相机防穿模：沿「目标 → 期望机位」方向对建筑 AABB 与树冠球体求交，被遮挡则把机位拉近到遮挡前
  const camTarget = new THREE.Vector3();
  const camDesired = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  const camHit = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const flyPos = new THREE.Vector3();
  const flyDir = new THREE.Vector3();
  const _camRay = new THREE.Ray();
  let camDistSmooth = controls.distance;

  function raySphereFirstHit(origin, dir, center, radius, maxDist) {
    const ox = origin.x - center.x;
    const oy = origin.y - center.y;
    const oz = origin.z - center.z;
    const b = ox * dir.x + oy * dir.y + oz * dir.z;
    const c = ox * ox + oy * oy + oz * oz - radius * radius;
    // 起点在球内或球在身后：无法用解析求交拉出，交给其它代理与视线裁剪处理
    if (c <= 0 || b >= 0) return maxDist;
    const disc = b * b - c;
    if (disc <= 0) return maxDist;
    const t = -b - Math.sqrt(disc);
    return (t > 0.05 && t < maxDist) ? t : maxDist;
  }

  function solveCameraDistance(target, dir, desired) {
    let maxD = desired;
    _camRay.set(target, dir);
    for (const box of occluders.boxes) {
      if (box.containsPoint(target)) continue;
      if (_camRay.intersectBox(box, camHit)) {
        const d = camHit.distanceTo(target);
        if (d > 0.05 && d < maxD) maxD = d - 0.28;
      }
    }
    for (const sp of occluders.spheres) {
      const t = raySphereFirstHit(target, dir, sp.center, sp.radius, maxD);
      if (t < maxD) maxD = t - 0.22;
    }
    return Math.max(1.6, maxD);
  }

  // ============================================================================
  // 对话演出导演：过肩双人 / NPC 特写 / 侧面双人 / 主角反应 + 符文光环与手势
  // ============================================================================
  const dlg = {
    active: false, npc: null, t: 0, shot: 0, cut: 1, resume: 0,
    fromPos: new THREE.Vector3(), fromLook: new THREE.Vector3(),
    shotPos: new THREE.Vector3(), shotLook: new THREE.Vector3(),
    look: new THREE.Vector3(), retPos: new THREE.Vector3(), retQuat: new THREE.Quaternion(),
  };
  const _dvA = new THREE.Vector3(), _dvN = new THREE.Vector3(), _dvF = new THREE.Vector3();
  const _dvR = new THREE.Vector3(), _dvM = new THREE.Vector3();

  function faceToward(obj, target, dt, speed = 6) {
    const yaw = Math.atan2(target.x - obj.position.x, target.z - obj.position.z);
    let d = yaw - obj.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    obj.rotation.y += d * Math.min(1, dt * speed);
  }

  function beginDialogue(npcId) {
    const npc = npcs.get(npcId);
    if (!npc) return;
    if (controls.fly) { controls.fly = false; callbacks.onModeChange?.(false); }
    if (!dlg.active) {
      dlg.shot = 0;
    } else {
      // 同一位 NPC 每推进一句切一个机位，换 NPC 则重新起过肩镜头
      dlg.shot = dlg.npc === npc ? (dlg.shot + 1) % 4 : 0;
    }
    dlg.npc = npc;
    dlg.active = true;
    dlg.t = 0;
    dlg.cut = 0;
    dlg.resume = 0;
    dlg.fromPos.copy(camera.position);
    camera.getWorldDirection(_dvF);
    dlg.fromLook.copy(camera.position).addScaledVector(_dvF, 5);
    dialogueFx.position.copy(npc.person.position);
    dialogueFx.visible = true;
    controls.keys.clear();
    controls.dragging = false;
    controls.moveBlend = 0;
  }

  function endDialogue() {
    if (!dlg.active) return;
    dlg.active = false;
    dialogueFx.visible = false;
    dlg.resume = 1;                       // 1 → 0：平滑回切到第三人称跟随视角
    dlg.retPos.copy(camera.position);
    dlg.retQuat.copy(camera.quaternion);
    camera.fov = 55;
    camera.updateProjectionMatrix();
  }

  function computeShot(t) {
    const npc = dlg.npc;
    const s = npc.person.scale.y || 1;
    _dvN.set(npc.person.position.x, npc.person.position.y + 1.05 * s, npc.person.position.z);
    _dvA.set(avatar.position.x, avatar.position.y + 1.05, avatar.position.z);
    _dvF.subVectors(_dvN, _dvA); _dvF.y = 0;
    const len = Math.max(0.001, _dvF.length());
    _dvF.multiplyScalar(1 / len);
    _dvR.set(-_dvF.z, 0, _dvF.x);
    const side = npc.person.position.x >= 0 ? 1 : -1;
    const push = Math.min(1, t / 9);      // 每个镜头内部缓慢推近
    if (dlg.shot === 0) {
      // 过主角肩头双人镜头
      dlg.shotPos.copy(_dvA).addScaledVector(_dvF, -(2.30 - push * 0.32)).addScaledVector(_dvR, side * 1.15);
      dlg.shotPos.y += 0.30;
      dlg.shotLook.copy(_dvN);
    } else if (dlg.shot === 1) {
      // NPC 近景：表情、金饰与手势特写
      dlg.shotPos.copy(_dvN).addScaledVector(_dvF, -(2.35 - push * 0.34)).addScaledVector(_dvR, side * 0.46);
      dlg.shotPos.y += 0.12;
      dlg.shotLook.copy(_dvN);
    } else if (dlg.shot === 2) {
      // 侧面双人镜头：横向缓移
      _dvM.addVectors(_dvA, _dvN).multiplyScalar(0.5);
      dlg.shotPos.copy(_dvM).addScaledVector(_dvR, side * 3.30).addScaledVector(_dvF, -0.75 + Math.sin(t * 0.25) * 0.35);
      dlg.shotPos.y += 0.50;
      dlg.shotLook.copy(_dvM);
    } else {
      // 主角反应镜头
      dlg.shotPos.copy(_dvA).addScaledVector(_dvF, 2.55 - push * 0.25).addScaledVector(_dvR, side * 0.55);
      dlg.shotPos.y += 0.10;
      dlg.shotLook.copy(_dvA);
    }
    // 不越出街面、不钻入地面
    dlg.shotPos.x = THREE.MathUtils.clamp(dlg.shotPos.x, -5.1, 5.1);
    dlg.shotPos.y = Math.max(dlg.shotPos.y, groundAt(dlg.shotPos.x, dlg.shotPos.z) + 0.5);
  }

  function updateDialogueCamera(dt) {
    dlg.t += dt;
    dlg.cut = Math.min(1, dlg.cut + dt * 1.3);
    computeShot(dlg.t);
    const k0 = dlg.cut;
    const k = k0 * k0 * (3 - 2 * k0);     // 机位切换平滑过渡（约 0.8s）
    camera.position.lerpVectors(dlg.fromPos, dlg.shotPos, k);
    dlg.look.lerpVectors(dlg.fromLook, dlg.shotLook, k);
    camera.lookAt(dlg.look);
    const targetFov = dlg.shot === 0 ? 58 : dlg.shot === 1 ? 47 : dlg.shot === 2 ? 62 : 52;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
  }

  function updateCamera(dt = 0) {
    camTarget.set(avatar.position.x, avatar.position.y + 1.05, avatar.position.z);
    const horiz = Math.cos(controls.pitch) * controls.distance;
    camDesired.set(
      camTarget.x + Math.sin(controls.yaw) * horiz,
      camTarget.y + Math.sin(controls.pitch) * controls.distance + 0.4,
      camTarget.z + Math.cos(controls.yaw) * horiz
    );
    camDir.subVectors(camDesired, camTarget);
    const desiredDist = camDir.length();
    if (desiredDist > 1e-4) camDir.multiplyScalar(1 / desiredDist);
    const allowed = solveCameraDistance(camTarget, camDir, desiredDist);
    // 拉近立即生效（避免穿墙闪烁），回弹平滑过渡
    if (dt <= 0 || allowed < camDistSmooth) camDistSmooth = allowed;
    else camDistSmooth += (allowed - camDistSmooth) * Math.min(1, dt * 6);
    camera.position.copy(camTarget).addScaledVector(camDir, Math.min(camDistSmooth, desiredDist));
    // 相机被屋舍拉近时改为抬高俯视，避免圆滚滚熊猫糊满屏幕（垂直方向是开阔天空，不会穿墙）
    if (camDistSmooth < 2.45) camera.position.y += (2.45 - camDistSmooth) * 0.52;
    // 机位不得低于当前地形（含两侧坡地），避免低头时穿入地面
    const minY = groundAt(camera.position.x, camera.position.z) + 0.42;
    if (camera.position.y < minY) camera.position.y = minY;
    // 抬头望天：俯仰角为负时把视线从主角头顶抬向夜空（明月、星辰与烟花入画）
    const lookUp = Math.max(0, -controls.pitch);
    lookTarget.set(camTarget.x, camTarget.y + lookUp * 6.2, camTarget.z);
    camera.lookAt(lookTarget);
  }

  /** 观景视角：相机脱离主角，WASD 平移、空格上升、C 下降、Shift 加速、滚轮推拉镜头。 */
  function updateFlyCamera(dt) {
    const speed = (controls.keys.has('shift') ? 22 : 10) * dt;
    let fwd = 0, strafe = 0, up = 0;
    if (controls.keys.has('w') || controls.keys.has('arrowup')) fwd += 1;
    if (controls.keys.has('s') || controls.keys.has('arrowdown')) fwd -= 1;
    if (controls.keys.has('d') || controls.keys.has('arrowright')) strafe += 1;
    if (controls.keys.has('a') || controls.keys.has('arrowleft')) strafe -= 1;
    if (controls.keys.has(' ')) up += 1;
    if (controls.keys.has('c') || controls.keys.has('control')) up -= 1;
    const sy = Math.sin(controls.yaw);
    const cy = Math.cos(controls.yaw);
    flyPos.x += (-sy * fwd + cy * strafe) * speed;
    flyPos.z += (-cy * fwd - sy * strafe) * speed;
    flyPos.y += up * speed * 0.85;
    // 观景边界：不飞出山城模型，也不钻入地面
    flyPos.x = THREE.MathUtils.clamp(flyPos.x, -72, 72);
    flyPos.z = THREE.MathUtils.clamp(flyPos.z, -118, 110);
    const floor = Math.max(groundAt(flyPos.x, flyPos.z), 0) + 0.6;
    flyPos.y = THREE.MathUtils.clamp(flyPos.y, floor, 95);
    camera.position.copy(flyPos);
    const cp = Math.cos(controls.pitch);
    flyDir.set(-sy * cp, -Math.sin(controls.pitch), -cy * cp);
    camera.lookAt(flyPos.x + flyDir.x, flyPos.y + flyDir.y, flyPos.z + flyDir.z);
  }

  function toggleFlyMode() {
    controls.fly = !controls.fly;
    if (controls.fly) {
      flyPos.copy(camera.position);
      controls.pitch = THREE.MathUtils.clamp(controls.pitch, -1.15, 1.1);
    } else {
      controls.jump = 0;
      controls.vy = 0;
      controls.roll = 0;
      controls.landPulse = 0;
      controls.wasAir = false;
      controls.pitch = THREE.MathUtils.clamp(controls.pitch, PITCH_ORBIT[0], PITCH_ORBIT[1]);
      camDistSmooth = controls.distance;
      updateCamera(0);
    }
    controls.keys.clear();
    callbacks.onModeChange?.(controls.fly);
  }

  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', (e) => {
    if (!controls.enabled) return;
    sfx.unlock();
    controls.dragging = true;
    controls.lastX = e.clientX;
    controls.lastY = e.clientY;
  });
  window.addEventListener('pointerup', () => { controls.dragging = false; });
  window.addEventListener('pointermove', (e) => {
    if (!controls.dragging || !controls.enabled) return;
    controls.yaw -= (e.clientX - controls.lastX) * 0.0055;
    const lim = controls.fly ? PITCH_FLY : PITCH_ORBIT;
    controls.pitch = THREE.MathUtils.clamp(controls.pitch + (e.clientY - controls.lastY) * 0.004, lim[0], lim[1]);
    controls.lastX = e.clientX;
    controls.lastY = e.clientY;
  });
  dom.addEventListener('wheel', (e) => {
    if (!controls.enabled) return;
    e.preventDefault();
    if (controls.fly) {
      // 观景视角：滚轮沿视线方向推拉镜头
      const cp = Math.cos(controls.pitch);
      const sy = Math.sin(controls.yaw);
      const cy = Math.cos(controls.yaw);
      const d = -e.deltaY * 0.012;
      flyPos.x += -sy * cp * d;
      flyPos.y += -Math.sin(controls.pitch) * d;
      flyPos.z += -cy * cp * d;
    } else {
      controls.distance = THREE.MathUtils.clamp(controls.distance + e.deltaY * 0.004, 2.8, 14.5);
    }
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (!controls.enabled) return;
    sfx.unlock();
    const key = e.key.toLowerCase();
    if (key === 'm') {
      showSfxState(sfx.toggleMute());
      return;
    }
    if (key === 'r' && !controls.fly) {
      // 前滚翻：仅在地面触发，沿当前朝向滚出，不打断镜头
      if (controls.roll <= 0 && controls.jump <= 0.001 && !controls.wasAir) {
        controls.roll = controls.rollDuration;
        sfx.roll();
      }
      return;
    }
    if (key === 'v') {
      e.preventDefault();
      toggleFlyMode();
      return;
    }
    if (key === ' ' || key === 'spacebar') {
      e.preventDefault();
      if (controls.fly) controls.keys.add(' ');
      else if (controls.jump <= 0.001 && controls.roll <= 0) {
        controls.vy = 5.8; // 皮球式起跳
        sfx.jump();
      }
      return;
    }
    if (EXTRA_KEYS.includes(key)) controls.keys.add(key);
    if (MOVE_KEYS.includes(key)) e.preventDefault();
    if (key === 'e' && controls.nearNpc && !controls.fly) {
      e.preventDefault();
      callbacks.onInteract?.(controls.nearNpc.def.id);
    }
  });
  window.addEventListener('keyup', (e) => { controls.keys.delete(e.key.toLowerCase()); });
  window.addEventListener('blur', () => { controls.keys.clear(); controls.dragging = false; });

  function showSfxState(muted) {
    callbacks.onSfxToggle?.(muted);
  }

  function setEnabled(flag) {
    controls.enabled = flag;
    if (!flag) controls.keys.clear();
  }

  /** 导览跳转：把主角放到某位 NPC 身前，便于快速体验主线。 */
  function teleportTo(npcId) {
    const npc = npcs.get(npcId);
    if (!npc) return;
    if (controls.fly) {
      controls.fly = false;
      callbacks.onModeChange?.(false);
    }
    controls.jump = 0;
    controls.vy = 0;
    controls.roll = 0;
    controls.landPulse = 0;
    controls.wasAir = false;
    avatar.position.set(npc.def.x * 0.45, groundY(npc.def.z + 2.6), npc.def.z + 2.6);
    avatar.rotation.y = Math.PI;
    controls.yaw = 0;
    controls.pitch = 0.1;
    controls.distance = 7.2;
    camDistSmooth = controls.distance;
    updateCamera(0);
  }

  const _fadeDir = new THREE.Vector3(), _fadeV = new THREE.Vector3(), _fadeC = new THREE.Vector3();
  let fadeCount = 0, fadeMin = 1, fadeNear = 99;
  /** 镜头贴脸 / 站在相机与主角之间的熊猫柔和淡出，杜绝"卡视野"，淡出后自动还原。 */
  function updateCrowdFade() {
    _fadeC.set(avatar.position.x, avatar.position.y + 1.30, avatar.position.z);
    _fadeDir.subVectors(_fadeC, camera.position);
    const segLen = _fadeDir.length();
    if (segLen > 1e-4) _fadeDir.multiplyScalar(1 / segLen);
    const all = [];
    npcs.forEach((n) => all.push(n.person));
    for (const w of wanderers) all.push(w.person);
    fadeCount = 0; fadeMin = 1; fadeNear = 99;
    for (const obj of all) {
      const f = obj.userData.fade;
      if (!f) continue;
      const sc = obj.scale.y || 1;
      _fadeV.set(obj.position.x, obj.position.y + 1.05 * sc, obj.position.z).sub(camera.position);
      const d = _fadeV.length();
      if (d < fadeNear) fadeNear = d;
      let target = 1;
      if (d < 2.60) target = Math.min(target, THREE.MathUtils.clamp(0.55 + (d - 1.40) * 0.30, 0.06, 1));
      const along = _fadeV.dot(_fadeDir);
      if (along > 0.35 && along < segLen - 0.65) {
        const perp = Math.sqrt(Math.max(0, _fadeV.lengthSq() - along * along));
        if (perp < 0.95 * sc) target = Math.min(target, THREE.MathUtils.clamp((perp - 0.28 * sc) / (0.60 * sc), 0.10, 1));
      }
      if (target < 0.98) { fadeCount += 1; fadeMin = Math.min(fadeMin, target); }
      if (Math.abs(target - f.value) < 0.02) continue;
      f.value += (target - f.value) * 0.55;
      const v = f.value;
      for (const it of f.list) {
        it.m.transparent = v < 0.995 || it.transparent;
        it.m.opacity = it.base * v;
        it.m.depthWrite = v > 0.92;
      }
      for (const ink of f.inks) ink.visible = v > 0.55;
    }
  }

  /** 主角与 NPC / 路人的圆体软避让：贴太近时沿水平方向推开，避免圆滚滚身体互相穿模。 */
  function avoidAvatarOverlap(av, minDist) {
    for (const npc of npcs.values()) {
      const dx = av.position.x - npc.person.position.x;
      const dz = av.position.z - npc.person.position.z;
      const d = Math.hypot(dx, dz);
      const limit = minDist * (npc.person.scale.y || 1);
      if (d < limit && d > 0.001) {
        const push = (limit - d) * 0.75;
        av.position.x = THREE.MathUtils.clamp(av.position.x + dx / d * push, -WALK_X, WALK_X);
        av.position.z = THREE.MathUtils.clamp(av.position.z + dz / d * push, WALK_Z_MIN, WALK_Z_MAX);
      }
    }
  }

  function detectNearNpc() {
    let best = null;
    let bestDist = 3.4;
    npcs.forEach((npc) => {
      const d = avatar.position.distanceTo(npc.person.position);
      if (d < bestDist) { bestDist = d; best = npc; }
    });
    if (best?.def.id !== controls.nearNpc?.def.id) {
      controls.nearNpc = best;
      callbacks.onNearNpc?.(best ? best.def : null);
    }
    npcs.forEach((npc) => {
      const active = best && npc.def.id === best.def.id;
      npc.ring.material.opacity = active ? 0.95 : 0.42;
      npc.ring.scale.setScalar(active ? 1.12 : 1.0);
    });
  }

  const clock = new THREE.Clock();
  const labelPos = new THREE.Vector3();
  const labelWorld = new THREE.Vector3();
  const _segDir = new THREE.Vector3();
  const _segRay = new THREE.Ray();

  /** 视线遮挡检测：相机到 NPC 头顶之间是否被建筑或树冠挡住。 */
  function isSightBlocked(from, to) {
    _segDir.subVectors(to, from);
    const len = _segDir.length();
    if (len < 1e-3) return false;
    _segDir.multiplyScalar(1 / len);
    const maxD = len - 0.35;
    if (maxD <= 0) return false;
    _segRay.set(from, _segDir);
    for (const box of occluders.boxes) {
      if (_segRay.intersectBox(box, camHit)) {
        const d = camHit.distanceTo(from);
        if (d > 0.05 && d < maxD) return true;
      }
    }
    for (const sp of occluders.spheres) {
      if (raySphereFirstHit(from, _segDir, sp.center, sp.radius, maxD) < maxD) return true;
    }
    return false;
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    if (dt > 0.0001) fpsSmooth += (1 / dt - fpsSmooth) * 0.06;
    // 落地挤压脉冲衰减（对话/观景时也要收干净）
    controls.landPulse = Math.max(0, controls.landPulse - dt * 5.2);

    if (dlg.active) {
      // 对话演出：双方对视，主角倾听点头，镜头进入电影机位，锁定行走输入
      faceToward(avatar, dlg.npc.person.position, dt, 7);
      faceToward(dlg.npc.person, avatar.position, dt, 7);
      posePerson(avatar.userData, t, 0, 0, { lookY: 0 });
      avatar.userData.head.rotation.x += Math.max(0, Math.sin(t * 1.7)) * 0.06;
      updateDialogueCamera(dt);
    } else if (controls.enabled && !controls.fly) {
      let forward = 0, strafe = 0;
      if (controls.keys.has('w') || controls.keys.has('arrowup')) forward += 1;
      if (controls.keys.has('s') || controls.keys.has('arrowdown')) forward -= 1;
      if (controls.keys.has('a') || controls.keys.has('arrowleft')) strafe -= 1;
      if (controls.keys.has('d') || controls.keys.has('arrowright')) strafe += 1;

      // 跳跃：空格起跳、重力回落（约 1m 高，像皮球弹起；可边跑边跳）
      if (controls.jump > 0 || controls.vy > 0) {
        controls.vy -= 16.5 * dt;
        controls.jump = Math.max(0, controls.jump + controls.vy * dt);
        controls.wasAir = true;
        if (controls.jump === 0) {
          controls.vy = 0;
          controls.wasAir = false;
          controls.landPulse = 1;
          sfx.land();
        }
      }
      // 前滚翻：沿主角朝向滚出，位移带缓入缓出，滚动期间锁定起跳
      if (controls.roll > 0) {
        const prog = 1 - controls.roll / controls.rollDuration;
        const boost = Math.PI * 0.5 * Math.sin(THREE.MathUtils.clamp(prog, 0, 1) * Math.PI);
        const step = (2 * Math.PI * 0.60 / controls.rollDuration) * boost * dt;
        avatar.position.x = THREE.MathUtils.clamp(avatar.position.x + Math.sin(avatar.rotation.y) * step, -WALK_X, WALK_X);
        avatar.position.z = THREE.MathUtils.clamp(avatar.position.z + Math.cos(avatar.rotation.y) * step, WALK_Z_MIN, WALK_Z_MAX);
        // 贴地滚动：球心随坡面高度走，不因翻滚位移产生悬空或陷地
        avatar.position.y = groundY(avatar.position.z) + controls.jump;
        controls.roll = Math.max(0, controls.roll - dt);
      }

      const moving = !!(forward || strafe);
      // 起步 / 停步平滑过渡：由步态混合值驱动，不再瞬间切入机械摆臂
      controls.moveBlend += ((moving ? 1 : 0) - controls.moveBlend) * Math.min(1, dt * (moving ? 9 : 7));
      const sprint = controls.keys.has('shift') ? 1.7 : 1;
      if (moving) {
        const len = Math.hypot(forward, strafe);
        forward /= len; strafe /= len;
        const speed = 4.4 * sprint * dt;
        // 相对相机方向移动（可沿整条街一直走到两端屋舍前）
        const dx = (-Math.sin(controls.yaw) * forward + Math.cos(controls.yaw) * strafe) * speed;
        const dz = (-Math.cos(controls.yaw) * forward - Math.sin(controls.yaw) * strafe) * speed;
        avatar.position.x = THREE.MathUtils.clamp(avatar.position.x + dx, -WALK_X, WALK_X);
        avatar.position.z = THREE.MathUtils.clamp(avatar.position.z + dz, WALK_Z_MIN, WALK_Z_MAX);
        avatar.position.y = groundY(avatar.position.z) + controls.jump;
        avoidAvatarOverlap(avatar, 1.16);
        // 转身平滑：目标朝向按最短角差插值，急转不甩头
        const targetYaw = Math.atan2(dx, dz);
        let dyaw = targetYaw - avatar.rotation.y;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        avatar.rotation.y += dyaw * Math.min(1, dt * 11);
        controls.walkPhase += dt * (sprint > 1 ? 10.4 : 7.8);
      } else {
        avatar.position.y = groundY(avatar.position.z) + controls.jump;
        controls.walkPhase += dt * 7.8 * 0.35 * controls.moveBlend;
      }
      posePerson(avatar.userData, t, controls.walkPhase, controls.moveBlend, { run: sprint > 1, lookY: 0 });
      // 皮球质感：腾空拉伸、翻滚整体绕身体中心转、落地挤压回弹，全部由 applyPandaMotion 统一施加
      applyPandaMotion(avatar.userData, controls, t);
      if (controls.moveBlend > 0.55 && controls.jump <= 0.001 && controls.roll <= 0) {
        sfx.step(controls.walkPhase);
      }
      detectNearNpc();
    } else if (controls.fly && controls.nearNpc) {
      // 观景视角下收起交互提示与光环高亮
      controls.nearNpc = null;
      callbacks.onNearNpc?.(null);
      npcs.forEach((npc) => {
        npc.ring.material.opacity = 0.42;
        npc.ring.scale.setScalar(1.0);
      });
    }

    // NPC 待机：呼吸、重心微移、环顾，并保持各自执扇 / 提篮 / 抱卷 / 举笔的身份姿态
    let npcIndex = 0;
    npcs.forEach((npc) => {
      const ud = npc.person.userData;
      posePerson(ud, t, 0, 0, { seed: npcIndex * 1.7 });
      if (dlg.active && npc === dlg.npc) {
        applyTalkPose(ud, t, npcIndex * 1.3);
      } else {
        applyIdlePropPose(ud, t, npcIndex * 1.3);
        // 对话结束后缓转回原朝向
        let d = npc.def.facing - npc.person.rotation.y;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        npc.person.rotation.y += d * Math.min(1, dt * 2.5);
      }
      npcIndex += 1;
    });

    // 夜市人气（路人、孩童、猫狗）与夜空（星辰微转、烟花升空绽放、闪光）
    updateWanderers(dt, t);
    updatePets(dt, t);
    nightSky.update(dt, t);
    fireEnv.update(dt, t);
    if (dialogueFx.visible) fireKit.updateDialogueFx(dialogueFx, t);

    // 相机：对话运镜已在上方更新；否则观景自由飞行或第三人称跟随（可抬头望天）
    if (!dlg.active) {
      if (controls.fly) updateFlyCamera(dt);
      else updateCamera(dt);
      // 对话结束：从电影机位平滑回切跟随视角
      if (dlg.resume > 0) {
        dlg.resume = Math.max(0, dlg.resume - dt / 0.85);
        const f = dlg.resume * dlg.resume * (3 - 2 * dlg.resume);
        camera.position.lerp(dlg.retPos, f);
        camera.quaternion.slerp(dlg.retQuat, f);
      }
    }

    // 把 NPC 头顶坐标投影到屏幕，更新悬浮姓名牌：
    // 仅当在画面安全区内、距离适中且视线未被建筑/树冠遮挡时显示，避免远处姓名牌在顶部堆叠
    const vw = container.clientWidth || window.innerWidth;
    const vh = container.clientHeight || window.innerHeight;
    npcs.forEach((npc) => {
      if (!npc.label) return;
      const ud = npc.person.userData;
      labelWorld.set(npc.person.position.x, npc.person.position.y + (ud.height || 1.86) * npc.person.scale.y + 0.30, npc.person.position.z);
      const dist = camera.position.distanceTo(labelWorld);
      labelPos.copy(labelWorld).project(camera);
      const inSafeArea = labelPos.z > -1 && labelPos.z < 1
        && Math.abs(labelPos.x) < 0.92 && labelPos.y < 0.82 && labelPos.y > -0.94;
      const visible = !dlg.active && inSafeArea && dist < 46 && !isSightBlocked(camera.position, labelWorld);
      npc.label.style.display = visible ? 'block' : 'none';
      if (visible) {
        npc.label.style.left = `${(labelPos.x * 0.5 + 0.5) * vw}px`;
        npc.label.style.top = `${(-labelPos.y * 0.5 + 0.5) * vh}px`;
        npc.label.classList.toggle('near', controls.nearNpc?.def.id === npc.def.id);
      }
    });

    updateCrowdFade();
    renderer.render(scene, camera);
  }

  new ResizeObserver(() => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }).observe(container);
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight, false);
  updateCamera();
  animate();

  return {
    setEnabled,
    teleportTo,
    beginDialogue,
    endDialogue,
    launchFirework: () => nightSky.launch(),
    /** 调试/截图：在指定远处坐标立即绽放一发烟花。 */
    burstFirework: (x = 0, y = 48, z = -86, palette = 0, kind = 'chrys') => nightSky.burstNow(x, y, z, palette, kind),
    setFlyMode: (flag) => { if (!!flag !== controls.fly) toggleFlyMode(); },
    /** 观景视角定点取景：把相机放到 (x,y,z) 并朝向 (yaw,pitch)。 */
    setFlyView: (x, y, z, yaw, pitch) => {
      if (!controls.fly) {
        controls.fly = true;
        callbacks.onModeChange?.(true);
      }
      controls.keys.clear();
      flyPos.set(x, y, z);
      controls.yaw = yaw;
      controls.pitch = pitch;
      updateFlyCamera(0);
    },
    getNearNpc: () => controls.nearNpc?.def.id || null,
    getDebug: () => ({
      avatar: avatar.position.toArray(),
      camera: camera.position.toArray(),
      fly: controls.fly,
      jump: controls.jump,
      motion: {
        jump: controls.jump, vy: controls.vy, roll: controls.roll,
        landPulse: controls.landPulse, moveBlend: controls.moveBlend,
        squash: Math.round(avatar.userData.figure.scale.y * 1000) / 1000,
        // 贴地翻滚巡检：球心高度、滚动角、短肢收拢度
        pivotY: Math.round(avatar.userData.figure.position.y * 1000) / 1000,
        rollAngle: Math.round(avatar.userData.figure.rotation.x * 1000) / 1000,
        tuck: Math.round(avatar.userData.legs[0].hip.scale.x * 1000) / 1000,
      },
      audio: { ready: sfx.ready, muted: sfx.muted },
      fps: Math.round(fpsSmooth),
      fade: { count: fadeCount, min: Math.round(fadeMin * 100) / 100, near: Math.round(fadeNear * 100) / 100 },
      camDist: Math.round(camDistSmooth * 100) / 100,
      npcs: [...npcs.values()].map((n) => ({
        id: n.def.id,
        pos: n.person.position.toArray(),
        visible: n.person.visible,
        children: n.person.children.length,
        meshes: (() => { let c = 0; n.person.traverse((o) => { if (o.isMesh) c++; }); return c; })(),
      })),
      crowd: {
        wanderers: wanderers.length,
        children: CHILDREN.length,
        pets: pets.length,
      },
      sky: nightSky.getDebug(),
      dialogue: { active: dlg.active, npc: dlg.npc?.def.id || null, shot: dlg.shot, fov: Math.round(camera.fov * 10) / 10 },
      face: {
        eyes: avatar.userData.eyes?.length || 0,
        lid: avatar.userData.eyes ? Math.round(avatar.userData.eyes[0].lid.scale.y * 1000) / 1000 : 0,
        gaze: avatar.userData.eyes ? Math.round(avatar.userData.eyes[0].group.position.x * 10000) / 10000 : 0,
        silks: avatar.userData.hairStrands?.length || 0,
        sway: avatar.userData.hairStrands?.[0]
          ? Math.round((avatar.userData.hairStrands[0].rotation.x - avatar.userData.hairStrands[0].userData.hair.bx) * 10000) / 10000 : 0,
      },
      stats: {
        sceneChildren: scene.children.length,
        foliageParts: foliage,
        meshes: (() => { let c = 0; scene.traverse((o) => { if (o.isMesh) c++; }); return c; })(),
      },
    }),
  };
}
