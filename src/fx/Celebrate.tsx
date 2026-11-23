// 全站慶祝層：老師批改用的紅色印章「碰」一聲蓋下去（stamp）、金光閃閃（burst）
// 任何地方呼叫 celebrate(...) 就會出現，不用自己放元件
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';

type Stamp = { kind: 'stamp'; text: string; sub?: string; tone?: 'red' | 'green' | 'gold' };
type Burst = { kind: 'burst'; text: string; sub?: string };
type Fx = (Stamp | Burst) & { id: number };

const EVT = 'twb:celebrate';
export function celebrate(fx: Stamp | Burst) {
  window.dispatchEvent(new CustomEvent(EVT, { detail: { ...fx, id: Date.now() + Math.random() } }));
}

const TONE = { red: '#c8322b', green: '#1f7a4d', gold: '#b8860b' };

function StampFx({ fx }: { fx: Stamp }) {
  const color = TONE[fx.tone ?? 'red'];
  const xmas = document.documentElement.dataset.season === 'christmas';
  return (
    <motion.div
      className="relative flex h-44 w-44 flex-col items-center justify-center rounded-full border-[6px] font-black"
      style={{
        borderColor: color,
        color,
        background: '#fffdf8ee',
        boxShadow: `0 0 0 3px ${color}22 inset, 0 10px 30px ${color}33`,
        fontFamily: '"Kaiti TC","BiauKai","DFKai-SB","STKaiti",serif',
      }}
      initial={{ scale: 2.6, opacity: 0, rotate: -30 }}
      animate={{ scale: [2.6, 0.92, 1], opacity: 1, rotate: -12 }}
      exit={{ opacity: 0, scale: 1.1, transition: { duration: 0.4 } }}
      transition={{ duration: 0.38, ease: [0.2, 0.9, 0.3, 1.2] }}
    >
      {/* 內圈虛線＋一點點印泥斑駁，像真的印章 */}
      <div className="absolute inset-2 rounded-full border-2 border-dashed" style={{ borderColor: `${color}88` }} />
      <div className="absolute inset-0 rounded-full opacity-30 mix-blend-screen grain-ink" />
      <div className="relative text-5xl tracking-widest">{fx.text}</div>
      {fx.sub && <div className="relative mt-1 text-sm font-bold">{fx.sub}</div>}
      <div className="relative mt-1 text-[10px] tracking-[0.3em] opacity-70">{xmas ? '★ MERRY XMAS ★' : '導師工作台'}</div>
    </motion.div>
  );
}

function BurstFx({ fx }: { fx: Burst }) {
  const xmas = document.documentElement.dataset.season === 'christmas';
  const bits = Array.from({ length: 16 }, (_, i) => i);
  return (
    <motion.div className="relative flex h-[420px] w-[420px] items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.6 } }}>
      {/* 旋轉的金色光芒 */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{
          background: 'repeating-conic-gradient(from 0deg, #f5c84299 0deg 6deg, transparent 6deg 22deg)',
          maskImage: 'radial-gradient(circle, #000 18%, transparent 66%)',
          WebkitMaskImage: 'radial-gradient(circle, #000 18%, transparent 66%)',
        }}
        animate={{ rotate: 360 }}
        transition={{ duration: 9, repeat: Infinity, ease: 'linear' }}
      />
      <motion.div className="absolute h-48 w-48 rounded-full bg-[radial-gradient(circle,#fffbe8,#f5c84288_45%,transparent_70%)]" animate={{ scale: [0.6, 1.15, 1] }} transition={{ duration: 0.8 }} />
      {/* 四周的星星（聖誕節換成禮物和雪花） */}
      {bits.map((i) => {
        const a = (i / bits.length) * Math.PI * 2;
        const r = 120 + (i % 3) * 40;
        const glyph = xmas ? ['🎁', '❄️', '⭐', '🎄'][i % 4] : null;
        return (
          <motion.div
            key={i}
            className="absolute text-xl"
            style={{ left: `calc(50% + ${Math.cos(a) * r}px - 12px)`, top: `calc(50% + ${Math.sin(a) * r}px - 12px)` }}
            animate={{ scale: [0, 1.3, 0], rotate: [0, 90] }}
            transition={{ duration: 1.2, repeat: 2, delay: (i % 5) * 0.15 }}
          >
            {glyph ?? (
              <svg viewBox="0 0 20 20" className="h-6 w-6">
                <path d="M10 0 L12 8 L20 10 L12 12 L10 20 L8 12 L0 10 L8 8 Z" fill="#f5c842" />
              </svg>
            )}
          </motion.div>
        );
      })}
      <motion.div className="relative text-center" initial={{ scale: 0.4, y: 10 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.15 }}>
        <div className="shine-text text-5xl font-black drop-shadow-[0_2px_8px_#f5c84288]">{fx.text}</div>
        {fx.sub && <div className="mt-2 text-lg font-bold text-amber-800">{fx.sub}</div>}
      </motion.div>
    </motion.div>
  );
}

export function CelebrateLayer() {
  const [list, setList] = useState<Fx[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const fx = (e as CustomEvent<Fx>).detail;
      setList((xs) => [...xs.filter((x) => x.kind !== fx.kind), fx]);
      setTimeout(() => setList((xs) => xs.filter((x) => x.id !== fx.id)), fx.kind === 'burst' ? 3000 : 1500);
    };
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return (
    <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center" aria-live="polite">
      <AnimatePresence>
        {list.map((fx) => (
          <div key={fx.id} className="absolute">
            {fx.kind === 'stamp' ? <StampFx fx={fx} /> : <BurstFx fx={fx} />}
          </div>
        ))}
      </AnimatePresence>
    </div>
  );
}
