/**
 * 熊猫动作音效（Web Audio 程序化合成，无外部音频资源）。
 * 以「皮球弹跳」为声音设计核心：起跳上滑音、落地低频回弹、翻滚摩擦气声、轻脚步。
 * AudioContext 只在首次用户手势时创建，符合浏览器自动播放策略；不支持时静默降级。
 */

export function createPandaSfx() {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let available = true;
  let muted = false;
  let lastStep = -1;

  function ensure() {
    if (!available || muted) return null;
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { available = false; return null; }
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.30;
        master.connect(ctx.destination);
        const len = Math.max(1, Math.floor(ctx.sampleRate * 0.55));
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    } catch (err) {
      available = false;
      return null;
    }
  }

  /** 单振荡器滑音：皮球"啵嘤"的骨架。 */
  function tone(type, f0, f1, dur, gain, delay = 0) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + Math.min(0.018, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g); g.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  /** 带低通扫频的气声：弹跳的软质触感与翻滚摩擦。 */
  function air(dur, gain, f0, f1, delay = 0) {
    const c = ensure();
    if (!c || !noiseBuf) return;
    const now = c.currentTime + delay;
    const src = c.createBufferSource();
    const lp = c.createBiquadFilter();
    const g = c.createGain();
    src.buffer = noiseBuf;
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(f0, now);
    lp.frequency.exponentialRampToValueAtTime(Math.max(60, f1), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + Math.min(0.03, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(lp); lp.connect(g); g.connect(master);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  return {
    /** 首次按键/点击时解锁音频（自动播放策略）。 */
    unlock: ensure,
    get ready() { return !!ctx; },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.30;
      return muted;
    },
    /** 起跳：上滑"啵"音 + 轻微泛音，像皮球被弹起。 */
    jump() {
      tone('sine', 190, 640, 0.23, 0.52);
      tone('triangle', 380, 980, 0.16, 0.16, 0.02);
      air(0.13, 0.075, 700, 2400);
    },
    /** 落地：低频回弹 + 软触声，配合 squash 形变。 */
    land() {
      tone('sine', 430, 115, 0.20, 0.42);
      tone('sine', 260, 90, 0.13, 0.16, 0.01);
      air(0.11, 0.11, 1400, 300);
    },
    /** 翻滚：持续摩擦气声 + 低音滚动。 */
    roll() {
      air(0.40, 0.10, 420, 2100);
      tone('triangle', 280, 165, 0.34, 0.14);
    },
    /** 行走弹性脚步：极轻的"咚"，按步相位节流，避免连成噪音。 */
    step(phase) {
      const beat = Math.floor(phase / Math.PI);
      if (beat === lastStep) return;
      lastStep = beat;
      tone('sine', 156, 96, 0.085, 0.085);
    },
  };
}
