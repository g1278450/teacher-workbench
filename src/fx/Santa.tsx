// 聖誕老人發禮物：雪橇從左邊飛到右邊，沿路丟下禮物，禮物落地彈一下就「啵」變成祝福
// 任何地方呼叫 santaFly() 就會飛一趟；聖誕主題時也會每 5 分鐘自己飛一次
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';

const EVT = 'twb:santa';
export function santaFly() {
  window.dispatchEvent(new CustomEvent(EVT));
}

const W = 300; // 雪橇畫面寬度
const DURATION = 11; // 飛越畫面的秒數
const TOP = 64; // 飛行高度（頂部列下方）
const WISHES = ['平安', '快樂', '健康', '好運', '進步', '順心', '加油', '開心', '平安喜樂', '天天開心', '學業進步', '笑口常開'];
const BOX_COLORS = [
  ['#e2453c', '#f5c842'],
  ['#2f9e5b', '#e2453c'],
  ['#4f8fe8', '#fffaf2'],
  ['#f5c842', '#c8322b'],
  ['#9b5de5', '#f5c842'],
];

/** 原創聖誕老人雪橇＋兩隻馴鹿（往右飛） */
function SantaSleigh() {
  return (
    <svg viewBox="0 0 360 130" width={W} height={(W * 130) / 360} className="overflow-visible drop-shadow-[0_6px_8px_rgba(80,40,20,0.2)]" aria-hidden>
      <path d="M150 62 C 200 50, 240 46, 268 50" stroke="#8a5a2b" strokeWidth="1.6" fill="none" />
      <path d="M150 66 C 200 58, 230 62, 250 64" stroke="#8a5a2b" strokeWidth="1.6" fill="none" />
      {[
        { t: 'translate(228 52)', coat: '#9a6233', nose: '#7a4b24', r: 2.6, bell: false },
        { t: 'translate(272 40)', coat: '#a86f38', nose: '#e2453c', r: 3.2, bell: true },
      ].map((d, i) => (
        <g key={i} transform={d.t}>
          {/* 腳：前後交替擺動，像在空中奔跑 */}
          <g className={`reindeer-legs fx-anim ${i ? 'reindeer-legs-b' : ''}`}>
            <path d="M-2 14 L-14 24 M4 16 L-4 30 M30 14 L40 26 M24 16 L30 30" stroke="#7a4b24" strokeWidth="3.2" strokeLinecap="round" />
          </g>
          <ellipse cx="14" cy="10" rx="20" ry="10" fill={d.coat} />
          <path d="M30 4 C 34 -4, 38 -10, 42 -12" stroke={d.coat} strokeWidth="7" strokeLinecap="round" />
          <ellipse cx="46" cy="-14" rx="8" ry="6" fill={d.coat} />
          <path d="M42 -19 L38 -30 M38 -26 L33 -29 M47 -19 L50 -31 M49 -27 L55 -30" stroke="#6b3f1d" strokeWidth="2" strokeLinecap="round" />
          <circle cx={53 + i} cy="-13" r={d.r} fill={d.nose} className={d.bell ? 'nose-glow fx-anim' : ''} />
          <circle cx="46" cy="-16" r="1.2" fill="#2b1a0e" />
          <path d="M-6 6 C -12 2, -14 8, -8 10" fill="#f3e3c8" />
          {d.bell && (
            <>
              <path d="M30 2 C 34 6, 38 4, 40 0" stroke="#c8322b" strokeWidth="3" fill="none" />
              <circle cx="36" cy="6" r="2.4" fill="#f5c842" />
            </>
          )}
        </g>
      ))}
      {/* 禮物袋 */}
      <path d="M30 58 C 22 40, 30 22, 50 22 C 66 22, 72 38, 66 58 Z" fill="#2f7d4f" />
      <path d="M44 22 C 46 18, 52 18, 54 22" stroke="#1f5f3a" strokeWidth="3" fill="none" />
      <rect x="36" y="14" width="12" height="10" rx="1.5" fill="#f5c842" />
      <rect x="41" y="14" width="2.5" height="10" fill="#c8322b" />
      <rect x="52" y="10" width="11" height="13" rx="1.5" fill="#4f8fe8" />
      <rect x="52" y="15" width="11" height="2.5" fill="#fffaf2" />
      {/* 聖誕老人 */}
      <path d="M74 66 C 70 46, 80 34, 98 34 C 116 34, 124 48, 120 66 Z" fill="#c8322b" />
      <rect x="76" y="56" width="42" height="6" fill="#2b1a0e" />
      <rect x="93" y="55" width="8" height="8" rx="1" fill="#f5c842" />
      <path d="M114 46 C 126 50, 136 56, 146 60" stroke="#c8322b" strokeWidth="8" strokeLinecap="round" />
      <circle cx="148" cy="62" r="4.5" fill="#2b1a0e" />
      <circle cx="98" cy="24" r="11" fill="#f6d2b8" />
      <path d="M86 26 C 86 42, 94 48, 99 48 C 104 48, 112 42, 111 26 C 106 30, 92 30, 86 26 Z" fill="#fffaf2" />
      <path d="M93 30 q5 3 10 0" stroke="#e8c9b0" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="94" cy="22" r="1.4" fill="#2b1a0e" />
      <circle cx="103" cy="22" r="1.4" fill="#2b1a0e" />
      <circle cx="99" cy="26" r="2.2" fill="#f0a3a0" />
      <path d="M86 16 C 88 2, 106 -2, 118 6 C 122 9, 124 14, 122 18 C 118 12, 112 10, 110 14 Z" fill="#c8322b" />
      <rect x="84" y="13" width="28" height="6" rx="3" fill="#fffaf2" />
      <circle cx="123" cy="19" r="3.6" fill="#fffaf2" />
      {/* 雪橇 */}
      <path d="M18 54 L 150 54 C 158 54, 162 62, 156 72 C 150 82, 140 86, 120 86 L 36 86 C 22 86, 16 74, 18 54 Z" fill="#b3261e" />
      <path d="M18 54 L 150 54" stroke="#f5c842" strokeWidth="3" />
      <path d="M40 70 C 52 64, 64 76, 76 70 C 88 64, 100 76, 112 70" stroke="#f5c842" strokeWidth="2" fill="none" />
      <path d="M40 86 L 40 96 M120 86 L120 96" stroke="#d4a020" strokeWidth="3" />
      <path d="M14 96 L 140 96 C 156 96, 166 88, 164 78" stroke="#d4a020" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}


function GiftBox({ color, ribbon, size = 30 }: { color: string; ribbon: string; size?: number }) {
  return (
    <svg viewBox="0 0 30 30" width={size} height={size} aria-hidden>
      <rect x="3" y="11" width="24" height="17" rx="2" fill={color} />
      <rect x="1.5" y="7" width="27" height="6" rx="1.5" fill={color} stroke="#00000022" />
      <rect x="13" y="7" width="4" height="21" fill={ribbon} />
      <path d="M15 7 C 9 0, 5 4, 9 7 Z M15 7 C 21 0, 25 4, 21 7 Z" fill={ribbon} />
      <rect x="5" y="13" width="5" height="3" rx="1" fill="#ffffff55" />
    </svg>
  );
}

type Gift = { id: number; x: number; y: number; color: string[]; wish: string; spin: number; size: number; big: boolean };

const CONFETTI = ['#e2453c', '#2f9e5b', '#f5c842', '#4f8fe8', '#9b5de5', '#ff8fab'];

/** 啵！星星、雪花、彩帶四散，中間一圈金色光環 */
function PopBurst({ big }: { big: boolean }) {
  const n = big ? 22 : 14;
  const dist = big ? 70 : 44;
  return (
    <>
      <motion.span
        className="absolute left-1/2 top-1/2 rounded-full border-2 border-amber-400"
        style={{ width: 10, height: 10, marginLeft: -5, marginTop: -5 }}
        initial={{ scale: 0.2, opacity: 0.9 }}
        animate={{ scale: big ? 12 : 7, opacity: 0 }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
      />
      <motion.span
        className="absolute left-1/2 top-1/2 rounded-full bg-amber-200"
        style={{ width: 20, height: 20, marginLeft: -10, marginTop: -10, filter: 'blur(4px)' }}
        initial={{ scale: 0.3, opacity: 1 }}
        animate={{ scale: big ? 4 : 2.6, opacity: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
      />
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
        const d = dist * (0.7 + Math.random() * 0.5);
        const kind = i % 3; // 0 星星、1 雪花、2 彩帶
        return (
          <motion.span
            key={i}
            className={`absolute left-1/2 top-1/2 leading-none ${kind === 0 ? 'text-amber-500' : kind === 1 ? 'text-sky-400' : ''}`}
            style={kind === 2 ? { width: 6, height: 10, background: CONFETTI[i % CONFETTI.length], borderRadius: 1 } : { fontSize: big ? 16 : 13 }}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1, rotate: 0 }}
            animate={{ x: Math.cos(a) * d, y: Math.sin(a) * d + 24, opacity: 0, scale: 0.5, rotate: (Math.random() - 0.5) * 540 }}
            transition={{ duration: 0.9 + Math.random() * 0.4, ease: 'easeOut' }}
          >
            {kind === 0 ? '✦' : kind === 1 ? '❄' : null}
          </motion.span>
        );
      })}
    </>
  );
}

/** 一個禮物：發著光往下掉、彈一下，然後啵一聲變成祝福 */
function FallingGift({ g, onDone }: { g: Gift; onDone: () => void }) {
  const [popped, setPopped] = useState(false);
  return (
    <div className="absolute" style={{ left: g.x, top: 0 }}>
      {!popped ? (
        <motion.div
          style={{ filter: `drop-shadow(0 0 ${g.big ? 10 : 6}px rgba(245,200,66,0.85))` }}
          initial={{ y: TOP + 40, rotate: 0, scale: 0.6 }}
          animate={{ y: [TOP + 40, g.y, g.y - (g.big ? 34 : 22), g.y], x: [0, g.spin * 0.15, g.spin * 0.2, g.spin * 0.2], rotate: [0, g.spin, g.spin * 1.2, 0], scale: [0.6, 1, 1.05, g.big ? 1.15 : 1] }}
          transition={{ duration: g.big ? 2 : 1.6, times: [0, 0.6, 0.8, 1], ease: ['easeIn', 'easeOut', 'easeIn'] }}
          onAnimationComplete={() => {
            setPopped(true);
            setTimeout(onDone, g.big ? 2200 : 1500);
          }}
        >
          <GiftBox color={g.color[0]} ribbon={g.color[1]} size={g.size} />
        </motion.div>
      ) : (
        <div className="absolute" style={{ top: g.y, left: g.spin * 0.2 + g.size / 2, width: 0, height: g.size }}>
          <div className="absolute left-0 top-1/2">
            <PopBurst big={g.big} />
          </div>
          <motion.div
            className={`absolute left-0 top-0 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 font-bold shadow-md ${
              g.big ? 'bg-[#c8322b] text-base text-white' : 'bg-card/95 text-sm text-[#c8322b]'
            }`}
            initial={{ y: 4, opacity: 0, scale: 0.5 }}
            animate={{ y: g.big ? -46 : -30, opacity: [0, 1, 1, 0], scale: [0.5, 1.15, 1, 1] }}
            transition={{ duration: g.big ? 2.1 : 1.5, times: [0, 0.15, 0.75, 1] }}
          >
            {g.wish}
          </motion.div>
        </div>
      )}
    </div>
  );
}

type Dust = { id: number; x: number; y: number; dx: number; char: string; color: string };

/** 雪橇後面拖著一路金色魔法亮粉 */
function MagicTrail({ startedAt, vw }: { startedAt: number; vw: number }) {
  const [dust, setDust] = useState<Dust[]>([]);
  useEffect(() => {
    let n = 0;
    const iv = window.setInterval(() => {
      const t = (Date.now() - startedAt) / (DURATION * 1000);
      if (t > 1) return;
      const x = -W - 20 + (vw + W + 40) * t + 20; // 雪橇尾巴
      const batch: Dust[] = Array.from({ length: 2 }, () => ({
        id: n++,
        x: x + Math.random() * 30,
        y: TOP + 70 + Math.random() * 30,
        dx: (Math.random() - 0.5) * 30,
        char: Math.random() < 0.7 ? '✦' : '•',
        color: Math.random() < 0.75 ? '#e2a400' : '#e2453c',
      }));
      setDust((d) => [...d.slice(-60), ...batch]);
    }, 90);
    return () => clearInterval(iv);
  }, [startedAt, vw]);
  return (
    <>
      {dust.map((p) => (
        <motion.span
          key={p.id}
          className="absolute text-xs leading-none"
          style={{ left: p.x, top: p.y, color: p.color, textShadow: '0 0 6px rgba(245,200,66,0.9)' }}
          initial={{ opacity: 1, scale: 1, y: 0, x: 0 }}
          animate={{ opacity: 0, scale: 0.3, y: 50, x: p.dx }}
          transition={{ duration: 1.4, ease: 'easeOut' }}
        >
          {p.char}
        </motion.span>
      ))}
    </>
  );
}

const GIFT_COUNT = 12; // 一趟丟幾個禮物（其中一個是金色大禮物）

export function SantaLayer() {
  const [flights, setFlights] = useState<{ id: number; at: number; vw: number }[]>([]);
  const [gifts, setGifts] = useState<Gift[]>([]);

  useEffect(() => {
    const timers: number[] = [];
    const fly = () => {
      if (document.hidden) return;
      const at = Date.now();
      const id = at + Math.random();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const startX = -W - 20;
      const endX = vw + 20;
      setFlights((f) => [...f, { id, at, vw }]);
      timers.push(window.setTimeout(() => setFlights((f) => f.filter((x) => x.id !== id)), DURATION * 1000 + 200));
      const bigIndex = Math.floor(GIFT_COUNT / 2) + Math.floor(Math.random() * 3) - 1;
      for (let i = 0; i < GIFT_COUNT; i++) {
        // 平均分布在畫面 15%–88%，再加一點亂數，看起來是隨手丟的
        const p = 0.15 + (0.73 * i) / (GIFT_COUNT - 1) + (Math.random() - 0.5) * 0.04;
        const big = i === bigIndex;
        timers.push(
          window.setTimeout(() => {
            const x = startX + (endX - startX) * p + 40;
            setGifts((gs) => [
              ...gs,
              {
                id: id + i,
                x,
                y: vh * (0.4 + Math.random() * 0.42),
                color: big ? ['#f5c842', '#c8322b'] : BOX_COLORS[(i + Math.floor(Math.random() * 5)) % BOX_COLORS.length],
                wish: big ? '🎄 聖誕快樂！' : `🎁 ${WISHES[Math.floor(Math.random() * WISHES.length)]}`,
                spin: (Math.random() - 0.5) * 120,
                size: big ? 46 : 22 + Math.round(Math.random() * 12),
                big,
              },
            ]);
          }, DURATION * 1000 * p),
        );
      }
    };
    window.addEventListener(EVT, fly);
    // 聖誕主題開著時：20 秒後先飛一次，之後每 5 分鐘一次
    timers.push(window.setTimeout(fly, 20_000));
    const every = window.setInterval(fly, 5 * 60_000);
    return () => {
      window.removeEventListener(EVT, fly);
      timers.forEach(clearTimeout);
      clearInterval(every);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-[55] overflow-hidden" aria-hidden>
      {flights.map((f) => (
        <MagicTrail key={`t${f.id}`} startedAt={f.at} vw={f.vw} />
      ))}
      <AnimatePresence>
        {flights.map((f) => (
          <motion.div
            key={f.id}
            className="absolute left-0"
            style={{ top: TOP }}
            initial={{ x: -W - 20 }}
            animate={{ x: f.vw + 20 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION, ease: 'linear' }}
          >
            {/* 上下輕輕飄 */}
            <motion.div animate={{ y: [0, -10, 0, 8, 0], rotate: [0, -2, 0, 2, 0] }} transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}>
              <SantaSleigh />
            </motion.div>
          </motion.div>
        ))}
      </AnimatePresence>
      {gifts.map((g) => (
        <FallingGift key={g.id} g={g} onDone={() => setGifts((gs) => gs.filter((x) => x.id !== g.id))} />
      ))}
    </div>
  );
}
