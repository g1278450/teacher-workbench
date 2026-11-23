// 主要按鈕（.btn-primary）點下去：漣漪＋粒子爆開；聖誕節是小雪花
// 用一個全站監聽，不用改每顆按鈕
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';

type B = { id: number; x: number; y: number };

export function ClickBurstLayer() {
  const [bursts, setBursts] = useState<B[]>([]);
  useEffect(() => {
    const on = (e: PointerEvent) => {
      const btn = (e.target as HTMLElement | null)?.closest?.('.btn-primary, .btn-brand') as HTMLButtonElement | null;
      if (!btn || btn.disabled) return;
      const b = { id: Date.now() + Math.random(), x: e.clientX, y: e.clientY };
      setBursts((xs) => [...xs, b]);
      setTimeout(() => setBursts((xs) => xs.filter((x) => x.id !== b.id)), 800);
    };
    document.addEventListener('pointerdown', on);
    return () => document.removeEventListener('pointerdown', on);
  }, []);
  const xmas = document.documentElement.dataset.season === 'christmas';

  return (
    <div className="pointer-events-none fixed inset-0 z-[65]" aria-hidden>
      <AnimatePresence>
        {bursts.map((b) => (
          <span key={b.id} className="absolute" style={{ left: b.x, top: b.y }}>
            <motion.span
              className="absolute -left-2 -top-2 block h-4 w-4 rounded-full border-2 border-brand"
              initial={{ scale: 0, opacity: 0.9 }}
              animate={{ scale: 5, opacity: 0 }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
            />
            {Array.from({ length: 10 }, (_, i) => {
              const ang = (i / 10) * Math.PI * 2;
              const d = 30 + (i % 3) * 10;
              return (
                <motion.span
                  key={i}
                  className={`absolute block ${xmas ? '-left-1.5 -top-2 text-[11px] leading-none text-sky-400' : '-left-[3px] -top-[3px] h-1.5 w-1.5 rounded-full bg-brand'}`}
                  initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                  animate={{ x: Math.cos(ang) * d, y: Math.sin(ang) * d, opacity: 0, scale: 0.4, rotate: xmas ? 180 : 0 }}
                  transition={{ duration: 0.65, ease: 'easeOut' }}
                >
                  {xmas ? (i % 2 ? '❄' : '✦') : null}
                </motion.span>
              );
            })}
          </span>
        ))}
      </AnimatePresence>
    </div>
  );
}
