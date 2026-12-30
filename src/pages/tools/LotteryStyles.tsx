// 抽籤的動畫樣式（v0.15.7）：轉盤、轉蛋機、抽籤筒、翻牌。跳名字在 Lottery.tsx 裡
// 每個樣式都吃同樣的 props：run 每抽一次 +1，spinning＝動畫中，picked＝這次抽到的（動畫一開始就知道答案）
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { sfx } from '../../lib/sfx';
import { shuffle } from '../../lib/classtools';
import { LOT_MS, type Entry } from '../../lib/lottery';

export interface StyleProps {
  list: Entry[];
  picked: Entry[];
  run: number;
  spinning: boolean;
  out: Set<string>; // 抽過的（變灰）
  big: boolean;
  sound: boolean;
}

const COLORS = ['#FDE68A', '#BFDBFE', '#FBCFE8', '#BBF7D0', '#FED7AA', '#DDD6FE', '#A5F3FC', '#FECACA'];
const SOLID = ['#f59e0b', '#3b82f6', '#ec4899', '#10b981', '#f97316', '#8b5cf6', '#06b6d4', '#ef4444'];

/** 動畫期間定時做某件事（喀喀聲） */
function useTicker(active: boolean, ms: number, fn: () => void, stopAfter?: number) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    const t0 = Date.now();
    const iv = window.setInterval(() => {
      if (stopAfter && Date.now() - t0 > stopAfter) return;
      ref.current();
    }, ms);
    return () => clearInterval(iv);
  }, [active, ms, stopAfter]);
}

/** 依動畫開始後的時間切換階段 */
function usePhase(run: number, spinning: boolean, marks: [string, number][]) {
  const [phase, setPhase] = useState('idle');
  useEffect(() => {
    if (!run) return;
    if (!spinning) return setPhase('done');
    setPhase(marks[0][0]);
    const ts = marks.slice(1).map(([p, at]) => window.setTimeout(() => setPhase(p), at));
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, spinning]);
  return phase;
}

// ───── 轉盤 ─────
function ease(t: number) {
  const [x1, y1, x2, y2] = [0.17, 0.67, 0.12, 0.99];
  const bx = (u: number) => 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u;
  const by = (u: number) => 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 25; i++) {
    const mid = (lo + hi) / 2;
    if (bx(mid) < t) lo = mid;
    else hi = mid;
  }
  return by((lo + hi) / 2);
}

export function WheelStyle({ list, picked, run, spinning, out, big, sound }: StyleProps) {
  const [rot, setRot] = useState(0);
  const raf = useRef(0);
  const n = list.length;
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => {
    if (!run || !spinning || !picked[0] || !n) return;
    const i = Math.max(0, list.findIndex((e) => e.key === picked[0].key));
    const center = (i + 0.5) * (360 / n);
    const jitter = (Math.random() - 0.5) * (300 / n) * 0.8;
    const from = rot;
    const target = from + 360 * 6 + ((((-center - jitter - from) % 360) + 360) % 360);
    setRot(target);
    if (!sound) return;
    const t0 = performance.now();
    let lastSlice = Math.floor(from / (360 / n));
    let lastTick = 0;
    const loop = (now: number) => {
      const p = Math.min(1, (now - t0) / LOT_MS.wheel);
      const slice = Math.floor((from + (target - from) * ease(p)) / (360 / n));
      if (slice !== lastSlice && now - lastTick > 45) {
        sfx.tick();
        lastTick = now;
      }
      lastSlice = slice;
      if (p < 1) raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  if (!n) return null;
  const size = big ? 560 : 340;
  const r = 100;
  const slice = (i: number) => {
    if (n === 1) return `M0 0 m-${r} 0 a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 -${r * 2} 0`;
    const a0 = ((i * 360) / n - 90) * (Math.PI / 180);
    const a1 = (((i + 1) * 360) / n - 90) * (Math.PI / 180);
    const large = 360 / n > 180 ? 1 : 0;
    return `M0 0 L${r * Math.cos(a0)} ${r * Math.sin(a0)} A${r} ${r} 0 ${large} 1 ${r * Math.cos(a1)} ${r * Math.sin(a1)} Z`;
  };
  const longest = Math.max(...list.map((e) => e.label.length));
  const font = Math.min(n > 30 ? 5 : n > 20 ? 6.5 : n > 12 ? 8 : 10, 46 / Math.max(3, longest));
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <div className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2 text-4xl drop-shadow">🔻</div>
      <svg
        viewBox="-104 -104 208 208"
        width={size}
        height={size}
        style={{ transform: `rotate(${rot}deg)`, transition: `transform ${LOT_MS.wheel}ms cubic-bezier(0.17, 0.67, 0.12, 0.99)` }}
      >
        <circle r="103" fill="#fff" stroke="rgb(var(--ink) / 0.15)" strokeWidth="2" />
        {list.map((e, i) => {
          const mid = ((i + 0.5) * 360) / n;
          const gone = out.has(e.key);
          return (
            <g key={e.key}>
              <path d={slice(i)} fill={gone ? '#E5E7EB' : COLORS[i % COLORS.length]} stroke="#fff" strokeWidth="0.8" />
              <text
                transform={`rotate(${mid - 90}) translate(${r * 0.6} 0)`}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={font}
                fontWeight="700"
                fill={gone ? '#9CA3AF' : '#1f2937'}
              >
                {e.label}
              </text>
            </g>
          );
        })}
        <circle r="10" fill="rgb(var(--ink))" />
      </svg>
    </div>
  );
}

// ───── 轉蛋機 ─────
export function GachaStyle({ list, picked, run, spinning, big, sound }: StyleProps) {
  const phase = usePhase(run, spinning, [
    ['crank', 0],
    ['drop', 1900],
    ['open', 2700],
  ]);
  useTicker(spinning && phase === 'crank', 280, () => sound && sfx.crank());
  useEffect(() => {
    if (sound && phase === 'open' && spinning) sfx.pop();
  }, [phase, sound, spinning]);
  const s = big ? 1.5 : 1;
  const balls = useMemo(
    () => Array.from({ length: 14 }, (_, i) => ({ x: 18 + ((i * 37) % 64), y: 30 + ((i * 53) % 50), c: SOLID[i % SOLID.length] })),
    [],
  );
  const shaking = spinning && phase === 'crank';
  const showCaps = phase === 'drop' || phase === 'open' || phase === 'done';
  const opened = phase === 'open' || phase === 'done';
  return (
    <div className="flex flex-col items-center" style={{ width: 300 * s }}>
      {/* 透明圓罩 */}
      <div className="relative overflow-hidden rounded-full border-4 border-sky-200 bg-sky-50/70" style={{ width: 230 * s, height: 230 * s }}>
        {balls.map((b, i) => (
          <motion.div
            key={i}
            className="absolute rounded-full shadow-inner"
            style={{ left: `${b.x}%`, top: `${b.y}%`, width: 34 * s, height: 34 * s, background: `linear-gradient(180deg, ${b.c} 50%, #fff 50%)`, border: '2px solid rgba(0,0,0,.12)' }}
            animate={shaking ? { x: [0, (i % 2 ? 1 : -1) * 18 * s, 0, (i % 3 ? -1 : 1) * 14 * s, 0], y: [0, -26 * s, 6 * s, -14 * s, 0], rotate: [0, 120, 240, 360] } : { x: 0, y: 0, rotate: 0 }}
            transition={shaking ? { duration: 0.5 + (i % 4) * 0.08, repeat: Infinity } : { duration: 0.4 }}
          />
        ))}
        <div className="pointer-events-none absolute left-[18%] top-[10%] h-[22%] w-[14%] rotate-[-30deg] rounded-full bg-white/70" />
      </div>
      {/* 機身 */}
      <div className="relative -mt-3 flex items-center justify-between rounded-2xl bg-red-500 px-6 shadow-lg" style={{ width: 260 * s, height: 110 * s }}>
        <motion.div
          className="flex items-center justify-center rounded-full border-4 border-red-200 bg-white"
          style={{ width: 64 * s, height: 64 * s }}
          animate={{ rotate: shaking ? 1080 : 0 }}
          transition={{ duration: shaking ? 1.8 : 0, ease: 'easeInOut' }}
        >
          <div className="rounded-full bg-red-300" style={{ width: 14 * s, height: 50 * s }} />
        </motion.div>
        <div className="flex flex-col items-center gap-1 text-white">
          <div className="font-black" style={{ fontSize: 18 * s }}>
            GACHA
          </div>
          <div className="rounded-lg bg-red-700/70" style={{ width: 70 * s, height: 46 * s }} />
        </div>
      </div>
      {/* 出口：扭蛋掉出來、打開 */}
      <div className="relative flex flex-wrap items-start justify-center gap-4" style={{ minHeight: 150 * s, paddingTop: 48 * s }}>
        {showCaps &&
          picked.map((e, i) => (
            <motion.div
              key={`${run}-${e.key}`}
              initial={{ y: -80 * s, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: 'spring', bounce: 0.55, duration: 0.7, delay: i * 0.15 }}
              className="relative flex flex-col items-center"
            >
              <motion.div
                className="rounded-t-full border-2 border-black/10"
                style={{ width: 70 * s, height: 35 * s, background: SOLID[(i + 2) % SOLID.length], transformOrigin: 'left bottom' }}
                animate={opened ? { rotate: -35, y: 6 * s, x: -26 * s } : { rotate: 0 }}
                transition={{ duration: 0.35 }}
              />
              <div className="relative rounded-b-full border-2 border-t-0 border-black/20 bg-white shadow" style={{ width: 70 * s, height: 35 * s }}>
                {opened && (
                  <motion.div
                    initial={{ scale: 0, y: 10 }}
                    animate={{ scale: 1, y: -30 * s }}
                    className="absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-300 px-3 py-1 font-black text-ink shadow"
                    style={{ fontSize: (picked.length > 2 ? 14 : 18) * s }}
                  >
                    {e.label}
                  </motion.div>
                )}
              </div>
            </motion.div>
          ))}
        {!showCaps && <div className="pt-6 text-sm text-muted">{list.length} 顆扭蛋等你轉</div>}
      </div>
    </div>
  );
}

// ───── 抽籤筒 ─────
export function SticksStyle({ list, picked, run, spinning, big, sound }: StyleProps) {
  const phase = usePhase(run, spinning, [
    ['shake', 0],
    ['rise', 2200],
  ]);
  useTicker(spinning && phase === 'shake', 170, () => sound && sfx.rattle());
  useEffect(() => {
    if (sound && phase === 'rise' && spinning) sfx.pop();
  }, [phase, sound, spinning]);
  const s = big ? 1.5 : 1;
  const shaking = spinning && phase === 'shake';
  const risen = phase === 'rise' || phase === 'done';
  const filler = useMemo(() => Array.from({ length: 13 }, (_, i) => ({ h: 70 + ((i * 29) % 45), x: i })), []);
  const W = 190 * s;
  return (
    <div className="flex flex-col items-center" style={{ width: 300 * s }}>
      <motion.div
        className="relative"
        style={{ width: W, height: 380 * s, transformOrigin: '50% 100%' }}
        animate={shaking ? { rotate: [0, -9, 8, -7, 9, -5, 0], y: [0, -8, 0, -6, 0] } : { rotate: 0, y: 0 }}
        transition={shaking ? { duration: 0.45, repeat: Infinity } : { duration: 0.3 }}
      >
        {/* 籤 */}
        <div className="absolute inset-x-0 bottom-[150px]" style={{ bottom: 150 * s }}>
          {filler.map((f) => (
            <motion.div
              key={f.x}
              className="absolute bottom-0 rounded-t-md bg-amber-100 shadow-sm"
              style={{ left: 18 * s + f.x * 12 * s, width: 10 * s, height: f.h * s, border: '1px solid #d6b77a' }}
              animate={shaking ? { y: [0, -10 * s, 0] } : { y: 0 }}
              transition={shaking ? { duration: 0.3 + (f.x % 3) * 0.07, repeat: Infinity } : {}}
            >
              <div className="h-3 rounded-t-md bg-red-500" />
            </motion.div>
          ))}
          {risen &&
            picked.map((e, i) => (
              <motion.div
                key={`${run}-${e.key}`}
                className="absolute bottom-0 flex flex-col items-center rounded-t-lg border border-amber-500 bg-amber-200 shadow-lg"
                style={{ left: W / 2 - 22 * s + (i - (picked.length - 1) / 2) * 50 * s, width: 44 * s, height: 190 * s, zIndex: 5 }}
                initial={{ y: 120 * s }}
                animate={{ y: -10 * s, rotate: (i - (picked.length - 1) / 2) * 8 }}
                transition={{ type: 'spring', bounce: 0.4, duration: 0.8, delay: i * 0.12 }}
              >
                <div className="h-5 w-full rounded-t-lg bg-red-500" />
                <div className="mt-2 font-black text-ink" style={{ writingMode: 'vertical-rl', fontSize: (e.label.length > 5 ? 16 : 22) * s, letterSpacing: 2 }}>
                  {e.label}
                </div>
              </motion.div>
            ))}
        </div>
        {/* 筒身 */}
        <div
          className="absolute inset-x-0 bottom-0 rounded-b-3xl rounded-t-xl shadow-lg"
          style={{ height: 170 * s, background: 'linear-gradient(90deg,#7c4a1e,#b8773a 30%,#d79a55 50%,#b8773a 70%,#7c4a1e)', zIndex: 4 }}
        >
          <div className="absolute inset-x-0 top-6 h-2 bg-black/20" style={{ top: 24 * s }} />
          <div className="absolute inset-x-0 bottom-8 h-2 bg-black/20" style={{ bottom: 30 * s }} />
          <div className="absolute inset-0 flex items-center justify-center font-black text-amber-100" style={{ fontSize: 34 * s }}>
            籤
          </div>
        </div>
      </motion.div>
      {!risen && <div className="pt-3 text-sm text-muted">{list.length} 支籤</div>}
    </div>
  );
}

// ───── 翻牌 ─────
export function CardsStyle({ list, picked, run, spinning, big, sound }: StyleProps) {
  const N = Math.min(list.length, big ? 15 : 12);
  const phase = usePhase(run, spinning, [
    ['shuffle', 0],
    ['flip', 2300],
  ]);
  useTicker(spinning && phase === 'shuffle', 260, () => sound && sfx.flip());
  // 每次抽：把抽中的放進隨機位置，其他位置補別的選項
  const deck = useMemo(() => {
    const pk = new Set(picked.map((e) => e.key));
    const rest = shuffle(list.filter((e) => !pk.has(e.key))).slice(0, Math.max(0, N - picked.length));
    return shuffle([...picked.slice(0, N), ...rest]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, N]);
  const shown = run ? deck : list.slice(0, N);
  const flipped = phase === 'flip' || phase === 'done';
  const pk = new Set(picked.map((e) => e.key));
  const cw = big ? 130 : 88;
  const shuffling = spinning && phase === 'shuffle';
  const cols = N <= 4 ? N : N <= 9 ? Math.ceil(N / 2) : Math.ceil(N / 3);
  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, ${cw}px)`, perspective: 900 }}>
      {shown.map((e, i) => {
        const hit = run > 0 && pk.has(e.key);
        const face = flipped && hit;
        return (
          <motion.div
            key={`${run}-${i}`}
            style={{ width: cw, height: cw * 1.4, transformStyle: 'preserve-3d' }}
            animate={
              shuffling
                ? { x: [0, (Math.random() - 0.5) * 90, (Math.random() - 0.5) * 60, 0], y: [0, (Math.random() - 0.5) * 70, (Math.random() - 0.5) * 50, 0], rotateY: 0 }
                : { x: 0, y: 0, rotateY: face ? 180 : 0, scale: face ? 1.08 : flipped && !hit ? 0.92 : 1, opacity: flipped && !hit ? 0.45 : 1 }
            }
            transition={shuffling ? { duration: 0.75, repeat: Infinity, delay: (i % 5) * 0.05 } : { duration: 0.6, delay: face ? 0.15 * [...pk].indexOf(e.key) : 0 }}
            className="relative"
          >
            {/* 背面 */}
            <div
              className="absolute inset-0 flex items-center justify-center rounded-xl border-4 border-white text-3xl shadow-md"
              style={{ backfaceVisibility: 'hidden', background: 'repeating-linear-gradient(45deg,#6366f1 0 10px,#818cf8 10px 20px)' }}
            >
              <span className="rounded-full bg-white/90 px-2 font-black text-indigo-600">?</span>
            </div>
            {/* 正面 */}
            <div
              className="absolute inset-0 flex flex-col items-center justify-center rounded-xl border-4 border-amber-300 bg-amber-50 p-1 text-center shadow-lg"
              style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
            >
              <div className="font-black leading-tight text-ink" style={{ fontSize: (e.label.length > 4 ? 0.17 : 0.24) * cw }}>
                {e.label}
              </div>
              {e.sub && !e.members && <div className="mt-1 text-xs text-muted">{e.sub}</div>}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
