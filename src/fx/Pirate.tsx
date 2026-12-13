// 全班目標達成的海盜動畫（v0.9.0）：海浪 → 海盜船駛進來、骷髏旗飄 → 砲聲冒煙 → 寶箱打開噴金幣 → 大字「出發！」
// 圖都是程式畫的（SVG），點一下或 5 秒後自動關掉。動畫關掉的時候只顯示文字橫幅。
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';

const EVT = 'twb:pirate';
type Party = { id: number; goal: string; fanfare?: () => void };

/** 叫出海盜動畫；fanfare＝船到了之後要播的號角（音效關著就不傳） */
export function pirateParty(goal: string, fanfare?: () => void) {
  window.dispatchEvent(new CustomEvent(EVT, { detail: { id: Date.now(), goal, fanfare } }));
}

export function PirateLayer({ motionOn }: { motionOn: boolean }) {
  const [p, setP] = useState<Party | null>(null);
  useEffect(() => {
    let t: number | undefined;
    let f: number | undefined;
    const on = (e: Event) => {
      const party = (e as CustomEvent<Party>).detail;
      setP(party);
      clearTimeout(t);
      clearTimeout(f);
      if (party.fanfare) f = window.setTimeout(party.fanfare, motionOn ? 1800 : 0);
      t = window.setTimeout(() => setP(null), motionOn ? 5500 : 3500);
    };
    window.addEventListener(EVT, on);
    return () => {
      window.removeEventListener(EVT, on);
      clearTimeout(t);
      clearTimeout(f);
    };
  }, [motionOn]);

  return (
    <AnimatePresence>
      {p && (
        <motion.div
          key={p.id}
          className="fixed inset-0 z-[80] cursor-pointer overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setP(null)}
          style={{ background: motionOn ? 'linear-gradient(#7cc6f2 0%, #bfe6fb 55%, #2a7fb8 56%, #1d5f8f 100%)' : 'rgba(20,30,40,0.55)' }}
        >
          {motionOn ? <Scene goal={p.goal} /> : <Banner goal={p.goal} />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Banner({ goal }: { goal: string }) {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="rounded-3xl bg-card px-12 py-10 text-center shadow-2xl">
        <div className="text-5xl">🏴‍☠️</div>
        <div className="mt-3 text-4xl font-black">全班目標達成！</div>
        <div className="mt-2 text-xl text-muted">出發！{goal}</div>
      </div>
    </div>
  );
}

function Scene({ goal }: { goal: string }) {
  return (
    <>
      {/* 太陽和雲 */}
      <div className="absolute right-[12%] top-[8%] h-24 w-24 rounded-full bg-amber-300 shadow-[0_0_60px_20px_rgba(252,211,77,0.6)]" />
      {[
        [8, 12, 1],
        [30, 6, 0.8],
        [62, 16, 1.2],
      ].map(([x, y, s], i) => (
        <motion.div
          key={i}
          className="absolute h-10 w-28 rounded-full bg-white/90"
          style={{ left: `${x}%`, top: `${y}%`, scale: s }}
          animate={{ x: [0, 30, 0] }}
          transition={{ duration: 6 + i, repeat: Infinity }}
        />
      ))}

      {/* 船：從左邊駛到中間，上下搖 */}
      <motion.div
        className="absolute bottom-[30%] left-0"
        initial={{ x: '-40vw' }}
        animate={{ x: '28vw' }}
        transition={{ duration: 1.8, ease: 'easeOut' }}
      >
        <motion.div animate={{ y: [0, -10, 0], rotate: [-2, 2, -2] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}>
          <Ship />
        </motion.div>
        {/* 砲口冒煙 */}
        {[0, 0.5].map((d, i) => (
          <motion.div
            key={i}
            className="absolute rounded-full bg-white/80"
            style={{ left: 300 + i * 10, top: 150, width: 30, height: 30 }}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: [0, 2.5, 3.5], opacity: [0, 0.9, 0], x: [0, 60, 110], y: [0, -20, -50] }}
            transition={{ delay: 1.9 + d, duration: 1.2 }}
          />
        ))}
      </motion.div>

      {/* 海浪（三層，左右晃） */}
      {[
        ['#2f8ccc', '30%', 0],
        ['#2479b2', '20%', 0.4],
        ['#1b6699', '8%', 0.8],
      ].map(([c, b, d], i) => (
        <motion.svg
          key={i}
          className="absolute left-[-10%] w-[120%]"
          style={{ bottom: b as string }}
          height="70"
          viewBox="0 0 1200 70"
          preserveAspectRatio="none"
          animate={{ x: [0, 60, 0] }}
          transition={{ duration: 3 + i, repeat: Infinity, ease: 'easeInOut', delay: d as number }}
        >
          <path d="M0 35 Q 50 0 100 35 T 200 35 T 300 35 T 400 35 T 500 35 T 600 35 T 700 35 T 800 35 T 900 35 T 1000 35 T 1100 35 T 1200 35 V70 H0 Z" fill={c as string} />
        </motion.svg>
      ))}

      {/* 寶箱跳出來、金幣噴出 */}
      <motion.div
        className="absolute bottom-[6%] right-[14%]"
        initial={{ y: 200, scale: 0.6 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ delay: 2.4, type: 'spring', stiffness: 160, damping: 12 }}
      >
        <Chest />
        {Array.from({ length: 16 }, (_, i) => {
          const a = (Math.PI * (0.15 + (0.7 * i) / 15)) as number;
          return (
            <motion.div
              key={i}
              className="absolute left-[70px] top-[20px] h-6 w-6 rounded-full border-2 border-amber-600 bg-amber-300 text-center text-[10px] font-black leading-5 text-amber-700"
              initial={{ x: 0, y: 0, opacity: 0 }}
              animate={{ x: Math.cos(a) * -220, y: [0, -Math.sin(a) * 260, 80], opacity: [0, 1, 1, 0], rotate: 360 }}
              transition={{ delay: 2.8 + (i % 4) * 0.08, duration: 1.6, ease: 'easeOut' }}
            >
              $
            </motion.div>
          );
        })}
      </motion.div>

      {/* 大字 */}
      <motion.div
        className="absolute inset-x-0 top-[24%] text-center"
        initial={{ scale: 0.3, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 2.2, type: 'spring', stiffness: 200, damping: 10 }}
      >
        <div className="inline-block rounded-3xl bg-white/90 px-10 py-5 shadow-2xl">
          <div className="text-5xl font-black text-[#3b2410]">🏴‍☠️ 全班目標達成！</div>
          <div className="mt-2 text-3xl font-bold text-amber-700">出發！{goal}</div>
        </div>
      </motion.div>
      <div className="absolute bottom-3 inset-x-0 text-center text-xs text-white/80">點一下關閉</div>
    </>
  );
}

/** 原創海盜船（SVG） */
function Ship() {
  return (
    <svg width="340" height="260" viewBox="0 0 340 260">
      {/* 桅杆 */}
      <rect x="160" y="20" width="8" height="170" fill="#5b3a1e" />
      {/* 帆 */}
      <path d="M100 40 Q 165 30 228 40 L 222 150 Q 165 140 106 150 Z" fill="#fbf6ea" stroke="#d8cdb4" strokeWidth="3" />
      <path d="M120 155 Q 165 148 210 155 L 206 185 Q 165 180 124 185 Z" fill="#fbf6ea" stroke="#d8cdb4" strokeWidth="3" />
      {/* 帆上的骷髏 */}
      <circle cx="165" cy="85" r="20" fill="#2b2b2b" />
      <circle cx="158" cy="82" r="5" fill="#fbf6ea" />
      <circle cx="172" cy="82" r="5" fill="#fbf6ea" />
      <rect x="160" y="96" width="10" height="6" rx="2" fill="#fbf6ea" />
      <path d="M138 112 L192 128 M192 112 L138 128" stroke="#2b2b2b" strokeWidth="7" strokeLinecap="round" />
      {/* 旗子（會飄） */}
      <motion.path
        d="M168 20 L 210 26 L 168 36 Z"
        fill="#2b2b2b"
        animate={{ d: ['M168 20 L 210 26 L 168 36 Z', 'M168 20 L 206 30 L 168 36 Z', 'M168 20 L 210 26 L 168 36 Z'] }}
        transition={{ duration: 0.8, repeat: Infinity }}
      />
      {/* 船身 */}
      <path d="M30 185 L 310 185 Q 300 240 250 245 L 90 245 Q 40 240 30 185 Z" fill="#8a4b22" stroke="#5b3a1e" strokeWidth="4" />
      <rect x="40" y="198" width="262" height="6" fill="#c98a3c" />
      {/* 砲口 */}
      {[90, 150, 210, 260].map((x) => (
        <circle key={x} cx={x} cy="222" r="8" fill="#2b2b2b" stroke="#c98a3c" strokeWidth="3" />
      ))}
    </svg>
  );
}

/** 原創寶箱（SVG） */
function Chest() {
  return (
    <svg width="160" height="120" viewBox="0 0 160 120">
      <motion.path
        d="M15 50 Q 80 0 145 50 Z"
        fill="#a85a26"
        stroke="#5b3a1e"
        strokeWidth="4"
        style={{ originX: '15px', originY: '50px' }}
        initial={{ rotate: 0 }}
        animate={{ rotate: -35 }}
        transition={{ delay: 2.7, duration: 0.4 }}
      />
      <rect x="15" y="50" width="130" height="62" rx="6" fill="#a85a26" stroke="#5b3a1e" strokeWidth="4" />
      <rect x="15" y="50" width="130" height="10" fill="#f2c14e" />
      <rect x="72" y="62" width="16" height="22" rx="3" fill="#f2c14e" stroke="#5b3a1e" strokeWidth="2" />
      <ellipse cx="80" cy="50" rx="55" ry="8" fill="#fcd34d" />
    </svg>
  );
}
