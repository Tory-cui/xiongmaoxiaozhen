/**
 * 火国主题场景套件（参考《完美世界》七神下界篇章的火国皇都 / 火桑 / 圣皇宫视觉要素）
 *
 * 朱红宫墙与重檐金瓦大殿、朱红帷幔、火盆与漫天火星、火桑红叶、
 * 火焰纹御道红毯，以及对话演出用的符文光环与灵气火星。
 * 所有贴图均为程序化 Canvas 绘制，无外部资源依赖。
 */

import * as THREE from 'three';

function canvasTex(size, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  return tex;
}

/** 火国鎏金瓦：赤金琉璃、瓦垄与错落明暗。 */
function palaceTileTexture() {
  return canvasTex(256, (ctx, S) => {
    ctx.fillStyle = '#8a3a22';
    ctx.fillRect(0, 0, S, S);
    const cols = 14, rows = 10;
    const cw = S / cols, rh = S / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = 150 + Math.floor(Math.random() * 60);
        ctx.fillStyle = `rgb(${v}, ${Math.floor(v * 0.52)}, ${Math.floor(v * 0.22)})`;
        ctx.fillRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
        ctx.fillStyle = 'rgba(255,224,160,0.30)';
        ctx.fillRect(c * cw + 2, r * rh + 2, cw - 4, 2.5);
        ctx.strokeStyle = 'rgba(80,26,14,0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
      }
    }
  }, [2, 2]);
}

/** 火焰形贴图：火盆与火舌（加色叠加）。 */
function flameTexture() {
  return canvasTex(128, (ctx, S) => {
    ctx.clearRect(0, 0, S, S);
    const drawFlame = (cx, baseY, w, h, stops) => {
      const g = ctx.createRadialGradient(cx, baseY - h * 0.30, 2, cx, baseY - h * 0.35, h * 0.62);
      for (const [o, c] of stops) g.addColorStop(o, c);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx, baseY);
      ctx.bezierCurveTo(cx - w * 0.95, baseY - h * 0.18, cx - w * 0.42, baseY - h * 0.62, cx - w * 0.10, baseY - h * 0.92);
      ctx.bezierCurveTo(cx + w * 0.06, baseY - h * 0.72, cx + w * 0.30, baseY - h * 0.66, cx + w * 0.20, baseY - h);
      ctx.bezierCurveTo(cx + w * 0.75, baseY - h * 0.55, cx + w * 0.80, baseY - h * 0.20, cx, baseY);
      ctx.fill();
    };
    drawFlame(S * 0.5, S * 0.96, S * 0.36, S * 0.86, [
      [0, 'rgba(255,244,190,0.95)'], [0.35, 'rgba(255,196,86,0.85)'],
      [0.68, 'rgba(255,110,40,0.55)'], [1, 'rgba(255,60,20,0)'],
    ]);
    drawFlame(S * 0.5, S * 0.96, S * 0.18, S * 0.60, [
      [0, 'rgba(255,252,224,0.98)'], [0.6, 'rgba(255,214,120,0.75)'], [1, 'rgba(255,160,60,0)'],
    ]);
  });
}

/** 对话符文光环：金红古篆式火焰符点环绕。 */
function runeRingTexture() {
  return canvasTex(512, (ctx, S) => {
    ctx.clearRect(0, 0, S, S);
    const cx = S / 2, cy = S / 2;
    ctx.strokeStyle = 'rgba(255,196,110,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, S * 0.455, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, S * 0.415, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, S * 0.300, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * S * 0.358, cy + Math.sin(a) * S * 0.358);
      ctx.rotate(a + Math.PI / 2);
      // 火焰符：三缕上扬火舌 + 底部符点
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,226,150,0.95)' : 'rgba(255,168,92,0.85)';
      ctx.lineWidth = 2.4;
      for (const off of [-6, 0, 6]) {
        ctx.beginPath();
        ctx.moveTo(off, 8);
        ctx.quadraticCurveTo(off - 5, -2, off, -10);
        ctx.quadraticCurveTo(off + 5, -3, off, 4);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,214,140,0.9)';
      ctx.beginPath(); ctx.arc(0, 13, 2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  });
}

/** 服饰火焰纹：连续卷草火纹金边（透明底，用于袍摆/前幅/腰封）。 */
export function flameScrollTexture() {
  return canvasTex(256, (ctx, S) => {
    ctx.clearRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(255,214,140,0.95)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const cx = S * (0.14 + i * 0.24);
      const cy = S * 0.60;
      ctx.lineWidth = 4.2;
      // 主火舌：S 形卷曲上扬
      ctx.beginPath();
      ctx.moveTo(cx - S * 0.075, cy + S * 0.22);
      ctx.bezierCurveTo(cx - S * 0.10, cy - S * 0.02, cx + S * 0.02, cy - S * 0.10, cx + S * 0.005, cy - S * 0.30);
      ctx.bezierCurveTo(cx + S * 0.055, cy - S * 0.16, cx + S * 0.075, cy - S * 0.02, cx + S * 0.02, cy + S * 0.06);
      ctx.stroke();
      // 内侧小火舌与卷尾
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(cx - S * 0.055, cy + S * 0.16);
      ctx.quadraticCurveTo(cx - S * 0.02, cy + S * 0.02, cx - S * 0.045, cy - S * 0.08);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + S * 0.02, cy + S * 0.06);
      ctx.quadraticCurveTo(cx + S * 0.085, cy + S * 0.16, cx + S * 0.10, cy + S * 0.24);
      ctx.stroke();
      // 底部连珠
      ctx.fillStyle = 'rgba(255,196,120,0.9)';
      ctx.beginPath(); ctx.arc(cx - S * 0.075, cy + S * 0.26, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    // 上下细金线
    ctx.strokeStyle = 'rgba(255,206,130,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, S * 0.94); ctx.lineTo(S, S * 0.94); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, S * 0.06); ctx.lineTo(S, S * 0.06); ctx.stroke();
  });
}

/** 御道红毯：深绛红底 + 两侧火焰纹金边 + 织锦暗纹。 */
function carpetTexture() {
  return canvasTex(256, (ctx, S) => {
    ctx.fillStyle = '#6e1a20';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,120,90,0.05)' : 'rgba(30,6,10,0.08)';
      ctx.fillRect(Math.random() * S, Math.random() * S, 3 + Math.random() * 9, 2 + Math.random() * 6);
    }
    // 中央菱花织纹
    ctx.strokeStyle = 'rgba(255,170,110,0.13)';
    ctx.lineWidth = 1.6;
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 3; x++) {
        const cx = S * (0.30 + x * 0.20), cy = S * (0.10 + y * 0.17);
        ctx.beginPath();
        ctx.moveTo(cx, cy - 12); ctx.lineTo(cx + 9, cy); ctx.lineTo(cx, cy + 12); ctx.lineTo(cx - 9, cy); ctx.closePath();
        ctx.stroke();
      }
    }
    // 两侧金边 + 火焰符号
    for (const bx of [S * 0.05, S * 0.95]) {
      ctx.strokeStyle = 'rgba(255,205,130,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(bx, 0); ctx.lineTo(bx, S); ctx.stroke();
    }
    for (const bx of [S * 0.105, S * 0.895]) {
      for (let i = 0; i < 5; i++) {
        const cy = S * (0.1 + i * 0.2);
        ctx.strokeStyle = 'rgba(255,190,110,0.75)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(bx - 6, cy + 12);
        ctx.quadraticCurveTo(bx - 10, cy - 2, bx, cy - 12);
        ctx.quadraticCurveTo(bx + 10, cy - 2, bx + 6, cy + 12);
        ctx.stroke();
      }
    }
  });
}

/**
 * @param {{MATS:Object, softBox:Function, addMesh:Function, createRoof:Function,
 *          signTexture:Function, groundY:Function, groundAt:Function}} deps
 */
export function createFireKit(deps) {
  const { MATS, softBox, addMesh, createRoof, signTexture, groundY, groundAt } = deps;

  const palaceTile = new THREE.MeshStandardMaterial({ map: palaceTileTexture(), roughness: 0.62, metalness: 0.22 });
  const palaceWall = new THREE.MeshStandardMaterial({ color: 0xa8352c, roughness: 0.86 });
  const palaceWallDark = new THREE.MeshStandardMaterial({ color: 0x7c2422, roughness: 0.9 });
  const silk = new THREE.MeshStandardMaterial({ color: 0xa92226, roughness: 0.82, emissive: 0x4a0c10, emissiveIntensity: 0.35, side: THREE.DoubleSide });
  const goldTrim = MATS.gold;
  const flameTex = flameTexture();
  const runeTex = runeRingTexture();
  const flameMat = new THREE.MeshBasicMaterial({
    map: flameTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });

  /** 火国皇都大殿：三重重檐金瓦、朱红宫墙、金柱、长阶、帷幔与火纹匾额。 */
  function createPalace(z = -92) {
    const g = new THREE.Group();
    const baseY = groundAt(0, z);
    g.position.set(0, baseY, z);

    // 三级白石丹陛与正中长阶
    addMesh(g, softBox(30, 1.5, 17, 0.10), MATS.stoneDark, 0, 0.75, 0);
    addMesh(g, softBox(27, 0.9, 14.5, 0.08), MATS.stone, 0, 1.85, 0);
    for (let i = 0; i < 6; i++) {
      addMesh(g, softBox(9.5, 0.28, 1.05, 0.03), MATS.stone, 0, 0.30 + i * 0.30, 9.4 - i * 0.75);
    }
    // 丹陛两侧朱红栏杆
    for (const sx of [-1, 1]) {
      addMesh(g, softBox(0.5, 1.1, 15, 0.04), palaceWallDark, sx * 13.6, 2.6, 0);
      addMesh(g, softBox(0.7, 0.2, 15.4, 0.03), goldTrim, sx * 13.6, 3.2, 0);
    }

    const tiers = [
      { w: 20, d: 10.5, h: 5.2, y: 2.3 },
      { w: 16.4, d: 8.6, h: 3.6, y: 8.4 },
      { w: 11.6, d: 6.4, h: 3.0, y: 13.0 },
    ];
    tiers.forEach((tr, i) => {
      // 墙体与柱网
      addMesh(g, softBox(tr.w, tr.h, tr.d, 0.06), i === 0 ? palaceWall : palaceWallDark, 0, tr.y + tr.h / 2, 0);
      addMesh(g, softBox(tr.w + 0.4, 0.34, tr.d + 0.4, 0.04), goldTrim, 0, tr.y + 0.18, 0);
      const cols = Math.round(tr.w / 2.6);
      for (let c = 0; c <= cols; c++) {
        const px = -tr.w / 2 + (c * tr.w) / cols;
        addMesh(g, new THREE.CylinderGeometry(0.20, 0.24, tr.h, 10), MATS.pillar, px, tr.y + tr.h / 2, tr.d / 2 + 0.14);
        addMesh(g, new THREE.CylinderGeometry(0.26, 0.26, 0.22, 10), goldTrim, px, tr.y + 0.42, tr.d / 2 + 0.14);
      }
      // 暖光长窗
      for (let w = -1; w <= 1; w++) {
        addMesh(g, softBox(tr.w * 0.22, tr.h * 0.46, 0.16, 0.03), MATS.woodDark, w * tr.w * 0.30, tr.y + tr.h * 0.55, tr.d / 2 + 0.06);
        addMesh(g, softBox(tr.w * 0.20, tr.h * 0.40, 0.16, 0.02), MATS.windowLit, w * tr.w * 0.30, tr.y + tr.h * 0.55, tr.d / 2 + 0.10);
      }
      // 重檐金瓦（含正脊、吻兽与飞檐）
      const roof = createRoof(tr.w + 1.8, tr.d + 1.6, 0x8a3a22, palaceTile);
      roof.position.y = tr.y + tr.h;
      g.add(roof);
      addMesh(g, new THREE.CylinderGeometry(0.10, 0.10, tr.w + 2.4, 10), goldTrim, 0, tr.y + tr.h + 0.62, 0).rotation.z = Math.PI / 2;
      for (const sx of [-1, 1]) {
        const beast = addMesh(g, new THREE.ConeGeometry(0.24, 0.85, 8), goldTrim, sx * (tr.w / 2 + 0.9), tr.y + tr.h + 0.85, 0);
        beast.rotation.z = -sx * 0.55;
      }
      // 檐下朱红帷幔（金绦坠脚）
      if (i === 0) {
        for (const bx of [-7.4, -3.7, 3.7, 7.4]) {
          addMesh(g, new THREE.PlaneGeometry(1.7, 3.9), silk, bx, tr.y + tr.h - 1.9, tr.d / 2 + 0.42);
          addMesh(g, softBox(1.75, 0.16, 0.06, 0.01), goldTrim, bx, tr.y + tr.h - 3.9, tr.d / 2 + 0.44);
        }
      }
    });

    // 正殿火焰纹匾额与竖立火纹环（圣皇宫朱雀火印）
    const sign = signTexture('火国皇都', '#5a1414', '#ffd9a0', false);
    addMesh(g, softBox(6.2, 1.7, 0.2, 0.04), palaceWallDark, 0, 7.35, 5.6);
    addMesh(g, new THREE.PlaneGeometry(5.9, 1.45), new THREE.MeshBasicMaterial({ map: sign }), 0, 7.35, 5.75);
    const emblem = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), new THREE.MeshBasicMaterial({
      map: runeTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.9,
    }));
    emblem.position.set(0, 12.6, 4.6);
    g.add(emblem);
    g.userData.emblem = emblem;

    // 两侧阙楼
    for (const sx of [-1, 1]) {
      const q = new THREE.Group();
      q.position.set(sx * 17.2, 0, 1.5);
      addMesh(q, softBox(5.2, 8.4, 5.2, 0.06), palaceWall, 0, 4.2, 0);
      addMesh(q, softBox(4.4, 2.6, 4.4, 0.05), palaceWallDark, 0, 9.6, 0);
      addMesh(q, softBox(5.4, 0.4, 5.4, 0.04), goldTrim, 0, 8.5, 0);
      const r1 = createRoof(6.4, 6.0, 0x8a3a22, palaceTile); r1.position.y = 8.7; q.add(r1);
      const r2 = createRoof(5.2, 4.9, 0x8a3a22, palaceTile); r2.position.y = 11.1; q.add(r2);
      for (const wy of [3.4, 6.2, 9.7]) {
        addMesh(q, softBox(2.2, 1.5, 0.16, 0.03), MATS.windowLit, 0, wy, 2.7);
      }
      g.add(q);
    }

    // 殿前长明灯火
    const glow = new THREE.PointLight(0xff8a3c, 60, 46, 2);
    glow.position.set(0, 9.5, 10);
    g.add(glow);
    return g;
  }

  /** 青铜火盆：三足炉 + 炭火 + 三道火舌 + 暖光闪烁。 */
  function createBasin(x, z, withLight = true) {
    const g = new THREE.Group();
    const y = groundY(z);
    g.position.set(x, y, z);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = addMesh(g, new THREE.CylinderGeometry(0.045, 0.06, 0.62, 8), MATS.woodDark, Math.cos(a) * 0.26, 0.32, Math.sin(a) * 0.26);
      leg.rotation.z = Math.cos(a) * 0.28;
      leg.rotation.x = -Math.sin(a) * 0.28;
    }
    addMesh(g, new THREE.CylinderGeometry(0.42, 0.26, 0.30, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0x6a4a2c, metalness: 0.45, roughness: 0.5, side: THREE.DoubleSide }), 0, 0.72, 0);
    addMesh(g, new THREE.TorusGeometry(0.42, 0.035, 8, 22), goldTrim, 0, 0.87, 0).rotation.x = Math.PI / 2;
    addMesh(g, new THREE.SphereGeometry(0.30, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff5a1e }), 0, 0.74, 0).scale.set(1, 0.35, 1);
    const flames = [];
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.15), flameMat);
      f.position.set(0, 1.36, 0);
      f.rotation.y = (i / 3) * Math.PI;
      g.add(f);
      flames.push(f);
    }
    let light = null;
    if (withLight) {
      light = new THREE.PointLight(0xff8a36, 15, 11, 2);
      light.position.set(0, 1.7, 0);
      g.add(light);
    }
    return { group: g, flames, light, seed: Math.random() * 10 };
  }

  /** 漫天火星：沿街上浮的暖金火尘。 */
  function createEmbers(count = 230) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const seeds = [];
    for (let i = 0; i < count; i++) {
      seeds.push({
        x: (Math.random() - 0.5) * 15,
        z: -64 + Math.random() * 112,
        h: Math.random() * 8,
        sp: 0.35 + Math.random() * 0.75,
        dr: Math.random() * 6.28,
        amp: 0.25 + Math.random() * 0.6,
      });
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffb054, size: 0.085, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    pts.frustumCulled = false;
    return { points: pts, seeds };
  }

  /** 火国御道红毯：沿坡贴地的长毯与火焰纹金边。 */
  function createCarpet(scene, zFrom = 34, zTo = -62) {
    const tex = carpetTexture();
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, emissive: 0x2a0608, emissiveIntensity: 0.30 });
    for (let z = zFrom; z > zTo; z -= 6) {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 6.05), m);
      q.rotation.x = -Math.PI / 2 + 0.055;
      q.position.set(0, groundY(z - 3) + 0.045, z - 3);
      q.receiveShadow = true;
      scene.add(q);
    }
  }

  /** 场景装配：大殿、红毯、火盆与火星。 */
  function buildEnvironment(scene) {
    const palace = createPalace(-92);
    scene.add(palace);
    createCarpet(scene);
    const basins = [];
    const spots = [[-3.3, 24], [3.3, 4], [-3.3, -18], [3.3, -38], [-4.4, 34.5], [4.4, 34.5]];
    for (const [x, z] of spots) {
      const b = createBasin(x, z, basins.length < 4);
      scene.add(b.group);
      basins.push(b);
    }
    const embers = createEmbers();
    scene.add(embers.points);
    const ep = embers.points.geometry.attributes.position;
    function update(dt, t) {
      for (const b of basins) {
        const f = 1 + Math.sin(t * 8.2 + b.seed) * 0.10 + Math.sin(t * 15.1 + b.seed * 2) * 0.05;
        b.flames.forEach((fl, i) => {
          fl.scale.set(0.95 + Math.sin(t * 6 + i + b.seed) * 0.08, f, 1);
          fl.rotation.y += dt * 0.25;
        });
        if (b.light) b.light.intensity = 14 + Math.sin(t * 7.3 + b.seed) * 3.2 + Math.sin(t * 13.7) * 1.6;
      }
      for (let i = 0; i < embers.seeds.length; i++) {
        const s = embers.seeds[i];
        const h = (s.h + t * s.sp) % 8;
        ep.setXYZ(i,
          s.x + Math.sin(t * 0.5 + s.dr) * s.amp,
          groundY(s.z) + 0.5 + h,
          s.z + Math.cos(t * 0.35 + s.dr) * s.amp * 0.8);
      }
      ep.needsUpdate = true;
      if (palace.userData.emblem) {
        palace.userData.emblem.rotation.z = t * 0.10;
        palace.userData.emblem.material.opacity = 0.72 + Math.sin(t * 1.4) * 0.16;
      }
    }
    return { update, palace };
  }

  /** 对话演出特效：脚下双层旋转符文环、周身灵气火星与暖光补光。 */
  function createDialogueFx() {
    const g = new THREE.Group();
    g.visible = false;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.80, 1.30, 64), new THREE.MeshBasicMaterial({
      map: runeTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.95,
    }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 48), new THREE.MeshBasicMaterial({
      map: runeTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.65,
    }));
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.y = 0.10;
    g.add(ring2);

    const count = 80;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const seeds = [];
    for (let i = 0; i < count; i++) {
      seeds.push({ a: Math.random() * 6.28, r: 0.55 + Math.random() * 0.85, h: Math.random() * 2.6, sp: 0.5 + Math.random() * 0.8 });
    }
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffc27a, size: 0.075, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    pts.frustumCulled = false;
    g.add(pts);
    const light = new THREE.PointLight(0xff9a4c, 0, 7.5, 2);
    light.position.set(0, 1.5, 0.6);
    g.add(light);
    g.userData = { ring, ring2, pts, seeds, light };
    return g;
  }

  function updateDialogueFx(g, t) {
    const { ring, ring2, pts, seeds, light } = g.userData;
    ring.rotation.z = t * 0.42;
    ring2.rotation.z = -t * 0.75;
    ring.material.opacity = 0.75 + Math.sin(t * 2.2) * 0.20;
    ring2.material.opacity = 0.45 + Math.sin(t * 3.1) * 0.20;
    const attr = pts.geometry.attributes.position;
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      const a = s.a + t * 0.35;
      const h = (s.h + t * s.sp) % 2.6;
      attr.setXYZ(i, Math.cos(a) * s.r, 0.15 + h, Math.sin(a) * s.r);
    }
    attr.needsUpdate = true;
    light.intensity = 6.5 + Math.sin(t * 3.4) * 1.6;
  }

  return { buildEnvironment, createDialogueFx, updateDialogueFx, runeRingTexture, flameScrollTexture, flameTexture };
}
