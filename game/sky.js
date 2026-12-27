/**
 * 金碧正街 · 山城夜市夜空系统
 *
 * 深蓝紫渐变天穹（不是纯黑）、漫天星辰与银河、高悬明月与光晕、
 * 以及每隔数秒从远山/屋顶后升起绽放的烟花（含瞬时闪光）；
 * 远景楼阁与山影由主场景另行绘制，本模块只负责天空与天象。
 */

import * as THREE from 'three';

/** 柔和光点贴图：星星、烟花与光晕共用。 */
function makeGlowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.45)', size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.32, mid);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function localRng(seed = 884866) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 月色贴图：暖白月面 + 月海阴影 + 边缘柔暗。 */
function makeMoonTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const rng = localRng(20261226);
  const base = ctx.createRadialGradient(S * 0.40, S * 0.38, S * 0.05, S * 0.5, S * 0.5, S * 0.52);
  base.addColorStop(0, '#fffdf0');
  base.addColorStop(0.55, '#f9edc8');
  base.addColorStop(0.88, '#eed9a4');
  base.addColorStop(1, '#d8bf86');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.5 - 2, 0, Math.PI * 2);
  ctx.fill();
  // 月海斑（柔和团块）
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2;
    const rr = Math.sqrt(rng()) * S * 0.36;
    const x = S / 2 + Math.cos(a) * rr;
    const y = S / 2 + Math.sin(a) * rr;
    const rad = 8 + rng() * 26;
    const gg = ctx.createRadialGradient(x, y, 0, x, y, rad);
    gg.addColorStop(0, 'rgba(176,152,108,0.30)');
    gg.addColorStop(1, 'rgba(176,152,108,0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  // 环形山亮点
  for (let i = 0; i < 12; i++) {
    const a = rng() * Math.PI * 2;
    const rr = Math.sqrt(rng()) * S * 0.34;
    const x = S / 2 + Math.cos(a) * rr;
    const y = S / 2 + Math.sin(a) * rr;
    ctx.strokeStyle = 'rgba(214,192,144,0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, 3 + rng() * 7, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 天穹渐变：深蓝打底，中段带深紫，地平线一圈紫色夜霞（非纯黑）。 */
function makeSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 512;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.00, '#060b26');
  grad.addColorStop(0.18, '#0b1338');
  grad.addColorStop(0.34, '#131a48');
  grad.addColorStop(0.44, '#201c58');
  grad.addColorStop(0.495, '#31225f');
  grad.addColorStop(0.525, '#4a2c60');   // 地平线：火国夜霞（紫红过渡）
  grad.addColorStop(0.560, '#5a2c4c');
  grad.addColorStop(0.590, '#3a2340');
  grad.addColorStop(0.70, '#151330');
  grad.addColorStop(1.00, '#080a1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);
  // 细微抖动噪声，打散 8bit 渐变的横向色带
  const img = ctx.getImageData(0, 0, 64, 512);
  const data = img.data;
  let seed = 12345;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const n = (seed / 4294967296 - 0.5) * 5.0;
    data[i] = Math.max(0, Math.min(255, data[i] + n));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 在场景中布置夜空与烟花，返回 { update(dt, t), launch(), getDebug() }。
 */
export function createNightSky(scene) {
  const group = new THREE.Group();
  group.name = 'night-sky';
  scene.add(group);

  // ---------------- 天穹 ----------------
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(200, 32, 28),
    new THREE.MeshBasicMaterial({ map: makeSkyTexture(), side: THREE.BackSide, fog: false, depthWrite: false })
  );
  sky.renderOrder = -20;
  sky.frustumCulled = false;
  group.add(sky);

  // ---------------- 星辰（含银河带） ----------------
  const starTex = makeGlowTexture('rgba(255,255,255,1)', 'rgba(214,228,255,0.55)', 32);
  const starLayers = [];
  const starRng = localRng(31415926);
  const bandNormal = new THREE.Vector3(0.38, 0.72, 0.58).normalize();
  const bandU = new THREE.Vector3(1, 0, 0).cross(bandNormal).normalize();
  const bandV = bandNormal.clone().cross(bandU).normalize();
  const tmpV = new THREE.Vector3();

  function fillStarLayer(count, radius, bandCount) {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const color = new THREE.Color();
    const put = (i, x, y, z, warmChance) => {
      pos[i * 3] = x * radius;
      pos[i * 3 + 1] = y * radius;
      pos[i * 3 + 2] = z * radius;
      // 星色：冷白偏蓝为主，少数暖黄与淡紫，亮度随机拉开层次
      const pick = starRng();
      if (pick < warmChance) color.setHSL(0.09 + starRng() * 0.03, 0.55, 0.82);
      else if (pick < 0.28) color.setHSL(0.72 + starRng() * 0.06, 0.42, 0.82);
      else color.setHSL(0.58 + starRng() * 0.06, 0.22 + starRng() * 0.3, 0.72 + starRng() * 0.26);
      const bright = 0.55 + starRng() * 0.55;
      col[i * 3] = color.r * bright;
      col[i * 3 + 1] = color.g * bright;
      col[i * 3 + 2] = color.b * bright;
    };
    for (let i = 0; i < count; i++) {
      const az = starRng() * Math.PI * 2;
      const y = 0.04 + starRng() * 0.96; // 只铺地平线以上
      const s = Math.sqrt(Math.max(0, 1 - y * y));
      put(i, s * Math.cos(az), y, s * Math.sin(az), 0.14);
    }
    // 银河：沿倾斜大圆聚集的暗星带
    for (let i = 0; i < bandCount; i++) {
      const idx = count - bandCount + i;
      const a = starRng() * Math.PI * 2;
      const off = (starRng() + starRng() + starRng() - 1.5) * 0.115;
      tmpV.copy(bandU).multiplyScalar(Math.cos(a))
        .addScaledVector(bandV, Math.sin(a))
        .addScaledVector(bandNormal, off)
        .normalize();
      if (tmpV.y < 0.03) tmpV.y = 0.03 + starRng() * 0.25;
      tmpV.normalize();
      put(idx, tmpV.x, tmpV.y, tmpV.z, 0.1);
      // 银河偏冷白、偏淡
      col[idx * 3] *= 0.75; col[idx * 3 + 1] *= 0.8; col[idx * 3 + 2] *= 0.95;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  }

  const starLayerSpecs = [
    { count: 1750, band: 920, r: 176, size: 1.12, opacity: 1.0, twinkle: 1.0 },
    { count: 640, band: 260, r: 172, size: 1.85, opacity: 1.0, twinkle: 0.66 },
    { count: 150, band: 40, r: 168, size: 3.2, opacity: 1.0, twinkle: 0.45 },
  ];
  for (const spec of starLayerSpecs) {
    const mat = new THREE.PointsMaterial({
      size: spec.size,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: spec.opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      fog: false,
    });
    const pts = new THREE.Points(fillStarLayer(spec.count, spec.r, spec.band), mat);
    pts.frustumCulled = false;
    pts.renderOrder = -15;
    group.add(pts);
    starLayers.push({ pts, mat, spec });
  }

  // ---------------- 明月与月晕 ----------------
  const moonDir = new THREE.Vector3(-0.33, 0.62, -0.72).normalize();
  const moonPos = moonDir.clone().multiplyScalar(152);
  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(10.5, 56),
    new THREE.MeshBasicMaterial({ map: makeMoonTexture(), fog: false, transparent: true, depthWrite: false })
  );
  moon.position.copy(moonPos);
  moon.lookAt(0, 4, 0);
  moon.renderOrder = -12;
  group.add(moon);
  const haloWarm = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(255,244,214,0.9)', 'rgba(255,232,178,0.35)', 128),
    color: 0xffedc4, transparent: true, opacity: 0.74,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  haloWarm.position.copy(moonPos).multiplyScalar(0.985);
  haloWarm.scale.set(44, 44, 1);
  haloWarm.renderOrder = -11;
  group.add(haloWarm);
  const haloCool = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(150,170,255,0.5)', 'rgba(120,140,240,0.18)', 128),
    color: 0x9fb2ff, transparent: true, opacity: 0.4,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  haloCool.position.copy(moonPos).multiplyScalar(0.97);
  haloCool.scale.set(96, 96, 1);
  haloCool.renderOrder = -13;
  group.add(haloCool);

  // ---------------- 烟花 ----------------
  const fwGroup = new THREE.Group();
  fwGroup.name = 'fireworks';
  group.add(fwGroup);
  const sparkTex = makeGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.6)', 32);
  const PALETTES = [
    [0xffd27a, 0xffe9b0, 0xff9d5c], // 金菊
    [0xff7f9e, 0xffc0d0, 0xffe1ea], // 桃粉
    [0x8fe0ff, 0xb8f0ff, 0xd8fbff], // 冰蓝
    [0xc39bff, 0xe6d4ff, 0xff9ee0], // 紫霞
    [0x98ffc4, 0xd4ffe8, 0xfff3a8], // 青玉
    [0xffb347, 0xff6b6b, 0xffe066], // 灯火橙
  ];
  // 固定两盏闪光灯（强度平时为 0，避免动态增删灯光触发着色器重编译）
  const flashes = [];
  for (let i = 0; i < 2; i++) {
    const l = new THREE.PointLight(0xffc27a, 0, 260, 1.5);
    l.position.set(0, 50, -75);
    group.add(l);
    flashes.push({ light: l, life: 0, dur: 0.55, peak: 420 });
  }
  let flashCursor = 0;
  const rockets = [];
  const bursts = [];
  let nextLaunch = 1.1;
  const rng = localRng(998877);

  function launch() {
    const roll = rng();
    let x, z;
    if (roll < 0.62) {            // 街尾远山之上（最常出现）
      x = (rng() - 0.5) * 74;
      z = -76 - rng() * 26;
    } else if (roll < 0.82) {     // 街口牌坊之外
      x = (rng() - 0.5) * 62;
      z = 70 + rng() * 24;
    } else {                      // 侧方夜空
      const side = rng() > 0.5 ? 1 : -1;
      x = side * (56 + rng() * 20);
      z = (rng() - 0.5) * 96;
    }
    const y0 = 14 + rng() * 5;
    const peak = 42 + rng() * 18;
    const dur = 0.95 + rng() * 0.35;
    const pal = PALETTES[Math.floor(rng() * PALETTES.length)];
    const kind = rng() < 0.3 ? 'willow' : 'chrys';
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sparkTex, color: 0xfff2d2, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    sprite.scale.set(1.7, 1.7, 1);
    sprite.position.set(x, y0, z);
    fwGroup.add(sprite);
    rockets.push({ sprite, x, z, y0, peak, t: 0, dur, pal, kind, wob: rng() * 6.28 });
  }

  function burst(x, y, z, pal, kind) {
    const gold = kind === 'willow';
    const count = gold ? 115 : 130 + Math.floor(rng() * 38);
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const c = new THREE.Color();
    const ringTilt = rng() * Math.PI;
    const ringMode = !gold && rng() < 0.3; // 部分为环形牡丹
    for (let i = 0; i < count; i++) {
      const u = rng() * 2 - 1;
      const th = rng() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      let dx = s * Math.cos(th);
      let dy = u;
      let dz = s * Math.sin(th);
      if (ringMode) {
        // 环形：压扁一个轴并绕 X 倾斜
        const ang = (i / count) * Math.PI * 2 + rng() * 0.05;
        const rx = Math.cos(ang), rz = Math.sin(ang);
        dy = (rng() - 0.5) * 0.14;
        dx = rx; dz = rz;
        const ty = dy * Math.cos(ringTilt) - dz * Math.sin(ringTilt);
        const tz = dy * Math.sin(ringTilt) + dz * Math.cos(ringTilt);
        dy = ty; dz = tz;
      }
      if (gold) dy = Math.abs(dy) * 0.7 + 0.2;
      const speed = (gold ? 10.5 : ringMode ? 16.5 : 12.5) + rng() * (gold ? 5.5 : 7.0);
      vel[i * 3] = dx * speed;
      vel[i * 3 + 1] = dy * speed;
      vel[i * 3 + 2] = dz * speed;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      c.setHex(pal[Math.floor(rng() * pal.length)]);
      base[i * 3] = c.r; base[i * 3 + 1] = c.g; base[i * 3 + 2] = c.b;
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: gold ? 2.0 : 1.7, map: sparkTex, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    fwGroup.add(points);
    bursts.push({
      points, geo, mat, pos, vel, base, count, age: 0,
      life: gold ? 2.35 : 1.7 + rng() * 0.5,
      gravity: gold ? 7.2 : 4.4,
      drag: gold ? 1.4 : ringMode ? 1.95 : 1.15,
      flicker: gold ? 18 : 0,
    });
    // 瞬时闪光：照亮街屋与夜空
    const f = flashes[flashCursor++ % flashes.length];
    f.light.position.set(x, y, z);
    f.light.color.setHex(pal[0]);
    f.light.intensity = f.peak;
    f.life = f.dur;
  }

  function update(dt, t) {
    const step = Math.min(dt, 0.05);

    // 星辰缓慢西移 + 明暗呼吸闪烁
    for (let i = 0; i < starLayers.length; i++) {
      const layer = starLayers[i];
      layer.pts.rotation.y = t * 0.0042;
      layer.mat.opacity = layer.spec.opacity * (0.8 + 0.2 * Math.sin(t * layer.spec.twinkle * 1.9 + i * 1.7));
    }
    haloWarm.material.opacity = 0.6 + 0.05 * Math.sin(t * 0.9);
    haloCool.material.opacity = 0.32 + 0.04 * Math.sin(t * 0.7 + 1.2);

    // 定时升空
    nextLaunch -= step;
    if (nextLaunch <= 0) {
      launch();
      nextLaunch = 3.2 + rng() * 3.0;
    }

    // 上升的烟花弹
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.t += step;
      const k = Math.min(1, r.t / r.dur);
      const y = r.y0 + (r.peak - r.y0) * (1 - (1 - k) * (1 - k));
      r.sprite.position.set(r.x + Math.sin(r.t * 17 + r.wob) * 0.3, y, r.z);
      r.sprite.material.opacity = 0.95;
      if (k >= 1) {
        fwGroup.remove(r.sprite);
        r.sprite.material.dispose();
        rockets.splice(i, 1);
        burst(r.x, r.peak, r.z, r.pal, r.kind);
      }
    }

    // 绽放与消散
    for (let bi = bursts.length - 1; bi >= 0; bi--) {
      const b = bursts[bi];
      b.age += step;
      const k = b.age / b.life;
      if (k >= 1) {
        fwGroup.remove(b.points);
        b.geo.dispose();
        b.mat.dispose();
        bursts.splice(bi, 1);
        continue;
      }
      const damp = Math.exp(-b.drag * step);
      const fade = Math.pow(1 - k, 1.35);
      for (let i = 0; i < b.count; i++) {
        const j = i * 3;
        b.vel[j] *= damp;
        b.vel[j + 1] = b.vel[j + 1] * damp - b.gravity * step;
        b.vel[j + 2] *= damp;
        b.pos[j] += b.vel[j] * step;
        b.pos[j + 1] += b.vel[j + 1] * step;
        b.pos[j + 2] += b.vel[j + 2] * step;
        let bright = fade * 1.05;
        if (b.flicker) bright *= 0.72 + 0.28 * Math.sin(b.age * b.flicker + i * 1.3);
        if (bright < 0) bright = 0;
        b.points.geometry.attributes.color.array[j] = b.base[j] * bright;
        b.points.geometry.attributes.color.array[j + 1] = b.base[j + 1] * bright;
        b.points.geometry.attributes.color.array[j + 2] = b.base[j + 2] * bright;
      }
      b.points.geometry.attributes.position.needsUpdate = true;
      b.points.geometry.attributes.color.needsUpdate = true;
    }

    // 闪光衰减
    for (const f of flashes) {
      if (f.life > 0) {
        f.life = Math.max(0, f.life - step);
        const fk = f.life / f.dur;
        f.light.intensity = f.peak * fk * fk;
      } else if (f.light.intensity !== 0) {
        f.light.intensity = 0;
      }
    }
  }

  return {
    update,
    launch,
    /** 立即在指定位置绽放一发（供调试/截图与特殊事件使用）。 */
    burstNow: (x, y, z, paletteIndex = 0, kind = 'chrys') => {
      burst(x, y, z, PALETTES[paletteIndex % PALETTES.length], kind);
    },
    getDebug: () => ({
      stars: starLayers.reduce((a, l) => a + l.spec.count, 0),
      moon: moonPos.toArray().map((v) => Math.round(v)),
      rockets: rockets.length,
      bursts: bursts.length,
    }),
  };
}
