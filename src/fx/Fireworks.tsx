// 跨年煙火（v0.15.1）：canvas 畫的煙火、新年背景、右下角 🎆 按鈕
// fireworks() 任何地方呼叫都會在畫面上放一輪；倒數工具用 <FireworksCanvas> 自己放（全螢幕時才看得到）
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { sfx } from '../lib/sfx';

const EVT = 'twb:fireworks';
const SOUND_KEY = 'twb-fw-sound';

export function setFireworkSound(on: boolean) {
  localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
}

export function fireworkSoundOn() {
  return localStorage.getItem(SOUND_KEY) !== 'off';
}

/** 在整個畫面放一輪煙火；count＝幾發，show＝煙火秀（約 20 秒） */
export function fireworks(opts: { count?: number; show?: boolean; sound?: boolean } = {}) {
  window.dispatchEvent(new CustomEvent(EVT, { detail: opts }));
}

/* ---------------- 煙火引擎 ---------------- */

const PALETTE = [
  ['#ff4d4d', '#ffb3b3'],
  ['#ffd23f', '#fff3b0'],
  ['#3fa9ff', '#bfe3ff'],
  ['#5ee37a', '#c9f7d3'],
  ['#c77dff', '#ecd6ff'],
  ['#ff8c42', '#ffd5b8'],
  ['#ff5fa2', '#ffd0e4'],
];
type Shape = 'peony' | 'ring' | 'willow' | 'heart' | 'double';
const SHAPES: Shape[] = ['peony', 'peony', 'ring', 'willow', 'heart', 'double'];

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ty: number;
  color: string[];
  shape: Shape;
  size: number;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  r: number;
  drag: number;
  g: number;
  twinkle: boolean;
}

class Engine {
  rockets: Rocket[] = [];
  sparks: Spark[] = [];
  raf = 0;
  last = 0;
  w = 0;
  h = 0;
  dpr = 1;
  sound = true;
  constructor(private cv: HTMLCanvasElement) {
    this.resize();
  }
  resize() {
    const r = this.cv.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = r.width;
    this.h = r.height;
    this.cv.width = Math.round(r.width * this.dpr);
    this.cv.height = Math.round(r.height * this.dpr);
  }
  launch(opt: { x?: number; size?: number; shape?: Shape } = {}) {
    if (!this.w) this.resize();
    const x = opt.x ?? this.w * (0.15 + Math.random() * 0.7);
    const ty = this.h * (0.12 + Math.random() * 0.33);
    const dist = this.h - ty;
    const vy = -Math.sqrt(2 * 520 * dist); // 剛好飛到 ty 速度變 0
    this.rockets.push({
      x,
      y: this.h + 6,
      vx: (Math.random() - 0.5) * 60,
      vy,
      ty,
      color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
      shape: opt.shape ?? SHAPES[Math.floor(Math.random() * SHAPES.length)],
      size: opt.size ?? 0.8 + Math.random() * 0.5,
    });
    if (this.sound) sfx.fwLaunch();
    this.start();
  }
  explode(r: Rocket) {
    const s = Math.min(this.w, this.h) / 700; // 畫面越大炸越開
    const base = 260 * r.size * Math.max(0.6, s);
    const add = (vx: number, vy: number, color: string, o: Partial<Spark> = {}) =>
      this.sparks.push({ x: r.x, y: r.y, vx, vy, life: 0, max: 1.4 + Math.random() * 0.7, color, r: 2.2 * r.size, drag: 0.985, g: 90, twinkle: Math.random() < 0.3, ...o });
    const n = Math.round(90 * r.size);
    if (r.shape === 'heart') {
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        const hx = 16 * Math.sin(t) ** 3;
        const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        add((hx / 16) * base * 0.9, (hy / 16) * base * 0.9, i % 2 ? r.color[0] : '#ff5fa2', { g: 40, drag: 0.975 });
      }
    } else if (r.shape === 'ring') {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        add(Math.cos(a) * base, Math.sin(a) * base * 0.75, r.color[0], { drag: 0.978 });
      }
    } else if (r.shape === 'willow') {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = Math.random() ** 0.5 * base * 0.8;
        add(Math.cos(a) * v, Math.sin(a) * v, i % 3 ? '#ffd27a' : '#fff1c2', { max: 2.6 + Math.random(), g: 60, drag: 0.968, r: 1.8 * r.size, twinkle: true });
      }
    } else {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = Math.random() ** 0.4 * base;
        add(Math.cos(a) * v, Math.sin(a) * v, Math.random() < 0.7 ? r.color[0] : r.color[1]);
      }
      if (r.shape === 'double') {
        const c2 = PALETTE[Math.floor(Math.random() * PALETTE.length)][0];
        for (let i = 0; i < n / 2; i++) {
          const a = (i / (n / 2)) * Math.PI * 2;
          add(Math.cos(a) * base * 0.45, Math.sin(a) * base * 0.45, c2, { drag: 0.975 });
        }
      }
    }
    // 中心一團亮光
    for (let i = 0; i < 12; i++) add((Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, '#ffffff', { max: 0.35, r: 4 * r.size });
    if (this.sound) {
      sfx.fwBoom(r.size);
      if (r.shape === 'willow' || Math.random() < 0.4) sfx.fwCrackle();
    }
  }
  start() {
    if (this.raf) return;
    this.last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.draw();
      if (this.rockets.length || this.sparks.length) this.raf = requestAnimationFrame(step);
      else {
        this.raf = 0;
        this.cv.getContext('2d')?.clearRect(0, 0, this.cv.width, this.cv.height);
      }
    };
    this.raf = requestAnimationFrame(step);
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.rockets = [];
    this.sparks = [];
  }
  update(dt: number) {
    const keep: Rocket[] = [];
    for (const r of this.rockets) {
      r.vy += 520 * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      // 尾巴的小火花
      this.sparks.push({ x: r.x, y: r.y, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 30, life: 0, max: 0.4, color: '#ffe2a8', r: 1.6, drag: 0.95, g: 40, twinkle: false });
      if (r.vy >= 0 || r.y <= r.ty) this.explode(r);
      else keep.push(r);
    }
    this.rockets = keep;
    const k = 60 * dt;
    this.sparks = this.sparks.filter((p) => {
      p.life += dt;
      p.vx *= p.drag ** k;
      p.vy = p.vy * p.drag ** k + p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return p.life < p.max;
    });
  }
  draw() {
    const c = this.cv.getContext('2d');
    if (!c) return;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // 讓上一格慢慢淡掉，留下拖尾
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = 'rgba(0,0,0,0.28)';
    c.fillRect(0, 0, this.w, this.h);
    c.globalCompositeOperation = 'source-over';
    for (const p of this.sparks) {
      const t = 1 - p.life / p.max;
      let a = Math.min(1, t * 1.6);
      if (p.twinkle && Math.random() < 0.3) a *= 0.2;
      c.globalAlpha = a;
      c.fillStyle = p.color;
      c.beginPath();
      c.arc(p.x, p.y, p.r * (0.5 + t * 0.5), 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }
}

export interface FireworksHandle {
  /** 放 n 發，間隔 gap 毫秒 */
  burst: (n?: number, gap?: number) => void;
  /** 煙火秀：seconds 秒內越放越密，最後一起炸 */
  show: (seconds?: number) => void;
  stop: () => void;
}

/** 一塊煙火畫布，大小跟著父層（父層要 relative） */
export const FireworksCanvas = forwardRef<FireworksHandle, { sound?: boolean; className?: string }>(function FireworksCanvas({ sound = true, className }, ref) {
  const cv = useRef<HTMLCanvasElement>(null);
  const eng = useRef<Engine | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    if (!cv.current) return;
    const e = new Engine(cv.current);
    eng.current = e;
    const onResize = () => e.resize();
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onResize);
      timers.current.forEach(clearTimeout);
      e.stop();
    };
  }, []);
  useEffect(() => {
    if (eng.current) eng.current.sound = sound;
  }, [sound]);

  useImperativeHandle(ref, () => {
    const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
    const burst = (n = 5, gap = 350) => {
      eng.current?.resize();
      for (let i = 0; i < n; i++) later(i * gap + Math.random() * gap * 0.5, () => eng.current?.launch());
    };
    return {
      burst,
      show: (seconds = 20) => {
        eng.current?.resize();
        const end = seconds * 1000;
        let t = 0;
        while (t < end - 2500) {
          later(t, () => eng.current?.launch());
          t += 1100 - (700 * t) / end + Math.random() * 300; // 越後面越密
        }
        // 壓軸：一排齊放＋大顆柳樹
        for (let i = 0; i < 7; i++) later(end - 2500 + i * 90, () => eng.current && eng.current.launch({ x: eng.current.w * (0.1 + i * 0.13), size: 1.1 }));
        later(end - 1200, () => eng.current?.launch({ x: (eng.current?.w ?? 0) / 2, size: 1.7, shape: 'willow' }));
      },
      stop: () => {
        timers.current.forEach(clearTimeout);
        timers.current = [];
        eng.current?.stop();
      },
    };
  }, []);

  return <canvas ref={cv} className={className ?? 'pointer-events-none absolute inset-0 h-full w-full'} aria-hidden />;
});

/** 全站的煙火層：接 fireworks() 的呼叫；auto＝新年主題時每 4 分鐘自己放幾發（不出聲） */
export function FireworksLayer({ auto }: { auto: boolean }) {
  const ref = useRef<FireworksHandle>(null);
  const [sound, setSound] = useState(true);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail ?? {};
      setSound(d.sound ?? fireworkSoundOn());
      // 等 sound 生效再放
      setTimeout(() => (d.show ? ref.current?.show(20) : ref.current?.burst(d.count ?? 5)), 30);
    };
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  useEffect(() => {
    if (!auto) return;
    const quiet = () => {
      if (document.hidden) return;
      setSound(false);
      setTimeout(() => ref.current?.burst(3, 700), 30);
    };
    const first = window.setTimeout(quiet, 15_000);
    const every = window.setInterval(quiet, 4 * 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, [auto]);
  return (
    <div className="pointer-events-none fixed inset-0 z-[56]" aria-hidden>
      <FireworksCanvas ref={ref} sound={sound} />
    </div>
  );
}

/** 新年背景：金紅暖光＋幾盞慢慢往上飄的燈籠 */
export function NewYearGlow({ motion }: { motion: boolean }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
      <div className="glow ny1" />
      <div className="glow ny2" />
      <div className="glow g3" />
      {motion &&
        [8, 27, 63, 86].map((left, i) => (
          <span key={left} className="lantern" style={{ left: `${left}%`, animationDelay: `${i * 7}s`, animationDuration: `${26 + i * 4}s` }}>
            🏮
          </span>
        ))}
    </div>
  );
}

/** 新年主題右下角的 🎆 按鈕 */
export function NewYearButton() {
  const [open, setOpen] = useState(false);
  const [sound, setSound] = useState(fireworkSoundOn);
  const toggleSound = () => {
    const v = !sound;
    setSound(v);
    localStorage.setItem(SOUND_KEY, v ? 'on' : 'off');
  };
  const go = (show: boolean) => {
    fireworks({ show, count: 6 });
    setOpen(false);
  };
  return (
    <div className="fixed bottom-5 right-5 z-[58] flex flex-col items-end gap-2">
      {open && (
        <div className="w-64 rounded-2xl border border-line bg-card p-3 shadow-xl">
          <div className="mb-2 px-1 text-sm font-bold">🎆 新年煙火</div>
          <button className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-soft" onClick={() => go(false)}>
            🎆 放一輪（6 發）
          </button>
          <button className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-soft" onClick={() => go(true)}>
            🎇 煙火秀（20 秒）
          </button>
          <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-brand-soft">
            <input type="checkbox" checked={sound} onChange={toggleSound} /> 煙火聲音
          </label>
          <p className="mt-2 px-1 text-[11px] leading-relaxed text-muted">想全班一起倒數，到「課堂工具箱 → 倒數煙火」投影。</p>
        </div>
      )}
      <button
        className="flex h-12 w-12 items-center justify-center rounded-full bg-[rgb(var(--ny-red))] text-2xl text-white shadow-lg transition hover:scale-105"
        onClick={() => setOpen((v) => !v)}
        title="新年煙火"
        aria-label="新年煙火"
      >
        🎆
      </button>
    </div>
  );
}
