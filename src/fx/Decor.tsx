// 裝飾：聖誕燈串、Logo 上的小聖誕帽、數字從 0 跑到目標值
import { animate, useInView } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useFx } from './settings';

const BULBS = ['#e2453c', '#f5c842', '#2f9e5b', '#4f8fe8'];

/** 一串會輪流閃爍的燈泡，掛在側邊欄最上面 */
export function ChristmasLights({ count = 9 }: { count?: number }) {
  const W = 224;
  const step = W / count;
  return (
    <svg viewBox={`0 0 ${W} 30`} className="pointer-events-none absolute inset-x-0 top-0 h-[30px] w-full" aria-hidden>
      {/* 電線：一段一段往下垂 */}
      <path
        d={Array.from({ length: count + 1 }, (_, i) => `${i ? 'Q' : 'M'}${i ? `${i * step - step / 2},14 ` : ''}${i * step},2`).join(' ')}
        stroke="#3f5f45"
        strokeWidth="1.4"
        fill="none"
      />
      {Array.from({ length: count }, (_, i) => {
        const x = i * step + step / 2;
        const color = BULBS[i % BULBS.length];
        return (
          <g key={i} transform={`translate(${x} 8)`}>
            <rect x="-2" y="0" width="4" height="4" rx="1" fill="#3f5f45" />
            <ellipse
              className="bulb fx-anim"
              cx="0"
              cy="10"
              rx="4"
              ry="6"
              fill={color}
              style={{ animationDelay: `${(i % 3) * 0.5}s`, filter: `drop-shadow(0 0 4px ${color})` }}
            />
          </g>
        );
      })}
    </svg>
  );
}

/** Logo 上的小聖誕帽 */
export function MiniHat() {
  return (
    <svg viewBox="0 0 40 30" className="pointer-events-none absolute -right-3 -top-4 h-6 w-8 rotate-[18deg]" aria-hidden>
      <path d="M4 24 C 10 6, 26 0, 34 10 C 30 12, 28 16, 30 24 Z" fill="#c8322b" />
      <rect x="2" y="21" width="30" height="7" rx="3.5" fill="#fffaf2" />
      <circle cx="35" cy="10" r="4" fill="#fffaf2" />
    </svg>
  );
}

/** 數字從 0 加速跑到目標值；資料更新時從目前的數字接著跑 */
export function CountUp({ to, decimals = 0, suffix = '' }: { to: number; decimals?: number; suffix?: string }) {
  const { motion: on } = useFx();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const [v, setV] = useState(on ? 0 : to);
  const cur = useRef(on ? 0 : to);
  useEffect(() => {
    if (!Number.isFinite(to)) return;
    if (!on) {
      cur.current = to;
      setV(to);
      return;
    }
    if (!inView) return;
    const c = animate(cur.current, to, {
      duration: cur.current ? 0.6 : 1.2,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (x) => {
        cur.current = x;
        setV(x);
      },
      onComplete: () => setV((cur.current = to)),
    });
    return () => c.stop();
  }, [inView, to, on]);
  return (
    <span ref={ref} className="tabular-nums">
      {v.toFixed(decimals)}
      {suffix}
    </span>
  );
}
