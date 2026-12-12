// 吉祥物：依生肖年自動換（目前畫好的是「馬」）
// 會眨眼、甩尾巴、抖耳朵；聖誕節戴聖誕帽、圍紅綠圍巾。旁邊的泡泡會一個字一個字打出來
import { motion, useAnimationControls } from 'framer-motion';
import { useEffect, useState } from 'react';
import { zodiacOf, type Zodiac } from '../lib/zodiac';
import { useFx } from './settings';

const C = {
  coat: '#c98a4b',
  coatDark: '#a86f38',
  mane: '#6b3f1d',
  muzzle: '#f3d9b1',
  eye: '#3b2414',
  pink: '#f2a3b5',
};

function SantaHat() {
  return (
    <g>
      {/* 戴在兩耳之間，帽尖往右垂 */}
      <path d="M44 36 C 46 16, 66 6, 82 12 C 92 16, 98 26, 96 34 C 92 30, 86 26, 80 26 C 78 30, 78 34, 78 38 Z" fill="#c8322b" />
      <path d="M52 22 C 58 14, 68 11, 76 13" stroke="#e25a4f" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.6" />
      {/* 白色毛邊與毛球 */}
      <path d="M40 38 C 52 31, 68 31, 81 38 C 82 42, 80 45, 77 44 C 66 39, 54 39, 44 44 C 41 45, 39 42, 40 38 Z" fill="#fffaf2" />
      <circle cx="97" cy="36" r="5.5" fill="#fffaf2" />
    </g>
  );
}

/** 原創小馬 */
export function Horse({ size = 120, xmas = false, mood = 'happy' }: { size?: number; xmas?: boolean; mood?: 'happy' | 'cheer' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-label="小馬" className="overflow-visible drop-shadow-[0_4px_6px_rgba(120,80,40,0.18)]">
      {/* 尾巴：繞著根部來回甩 */}
      <path className="horse-tail fx-anim" d="M84 100 C 106 98, 116 80, 108 62 C 104 74, 98 84, 86 90 Z" fill={C.mane} />
      {/* 身體 */}
      <ellipse cx="60" cy="104" rx="27" ry="15" fill={C.coat} />
      {/* 耳朵：葉片形 */}
      <g className="horse-ear-l fx-anim">
        <path d="M43 34 C 37 26, 37 15, 41 8 C 48 15, 52 24, 51 31 Z" fill={C.coat} />
        <path d="M44 30 C 41 24, 41 18, 43 13 C 47 19, 49 24, 48 29 Z" fill={C.pink} opacity="0.75" />
      </g>
      <g className="horse-ear-r fx-anim">
        <path d="M77 34 C 83 26, 83 15, 79 8 C 72 15, 68 24, 69 31 Z" fill={C.coat} />
        <path d="M76 30 C 79 24, 79 18, 77 13 C 73 19, 71 24, 72 29 Z" fill={C.pink} opacity="0.75" />
      </g>
      {/* 頭頂較窄、往下接長口鼻 */}
      <path d="M38 52 C 38 34, 50 26, 60 26 C 70 26, 82 34, 82 52 C 82 62, 80 68, 78 72 L 42 72 C 40 68, 38 62, 38 52 Z" fill={C.coat} />
      {/* 鬃毛：沿著頭頂往右後方垂下 */}
      <path d="M58 26 C 70 20, 86 28, 90 44 C 94 58, 90 74, 84 86 C 84 72, 84 60, 80 50 C 76 40, 68 34, 58 32 Z" fill={C.mane} />
      {/* 瀏海 */}
      <path d="M50 32 C 52 24, 62 22, 66 28 C 64 34, 66 40, 62 44 C 60 38, 56 36, 54 40 C 52 36, 50 36, 50 32 Z" fill={C.mane} />
      {/* 臉頰 */}
      <ellipse cx="41" cy="64" rx="4.5" ry="2.8" fill={C.pink} opacity="0.45" />
      <ellipse cx="79" cy="64" rx="4.5" ry="2.8" fill={C.pink} opacity="0.45" />
      {/* 長口鼻 */}
      <ellipse cx="60" cy="76" rx="19" ry="15" fill={C.muzzle} />
      <ellipse cx="52.5" cy="74" rx="2.6" ry="3.6" fill={C.coatDark} transform="rotate(-12 52.5 74)" />
      <ellipse cx="67.5" cy="74" rx="2.6" ry="3.6" fill={C.coatDark} transform="rotate(12 67.5 74)" />
      {/* 額頭的白色星紋 */}
      <path d="M60 44 L62.5 50 L60 56 L57.5 50 Z" fill="#fffaf2" />
      {/* 眼睛 */}
      <g className="horse-blink fx-anim">
        {mood === 'cheer' ? (
          <>
            <path d="M43 56 q5 -6 10 0" stroke={C.eye} strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M67 56 q5 -6 10 0" stroke={C.eye} strokeWidth="3" fill="none" strokeLinecap="round" />
          </>
        ) : (
          <>
            <ellipse cx="48" cy="55" rx="4.4" ry="5.6" fill={C.eye} />
            <ellipse cx="72" cy="55" rx="4.4" ry="5.6" fill={C.eye} />
            <circle cx="49.5" cy="52.6" r="1.6" fill="#fff" />
            <circle cx="73.5" cy="52.6" r="1.6" fill="#fff" />
          </>
        )}
      </g>
      <path d={mood === 'cheer' ? 'M53 82 q7 8 14 0 Z' : 'M54 83 q6 5 12 0'} stroke={C.coatDark} strokeWidth="1.8" fill={mood === 'cheer' ? '#e87f7f' : 'none'} strokeLinecap="round" />
      {/* 圍巾／聖誕帽 */}
      {xmas ? (
        <>
          <path d="M36 88 C 48 96, 72 96, 84 88 L 86 94 C 72 102, 48 102, 34 94 Z" fill="#1f7a4d" />
          <path d="M42 92 l4 6 M52 95 l3 6 M64 95 l-1 6 M76 92 l-3 6" stroke="#fffaf2" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M74 94 l6 16 l-8 -2 Z" fill="#c8322b" />
          <SantaHat />
        </>
      ) : (
        <>
          <path d="M38 90 C 50 97, 70 97, 82 90 L 83 95 C 70 102, 50 102, 37 95 Z" fill="rgb(var(--brand))" />
          <circle cx="60" cy="99" r="3.2" fill="#e2a400" />
        </>
      )}
    </svg>
  );
}

/** 依生肖選吉祥物。羊年（2027/2/6 起）之前要補畫其他生肖，目前都先用小馬 */
function ZodiacMascot({ zodiac, ...p }: { zodiac: Zodiac; size?: number; xmas?: boolean; mood?: 'happy' | 'cheer' }) {
  switch (zodiac) {
    case '馬':
    default:
      return <Horse {...p} />;
  }
}

/** 泡泡：幾句話輪流換，打字機一樣一個字一個字出來 */
export function SpeechBubble({ text, above }: { text: string; above?: boolean }) {
  const [n, setN] = useState(0);
  const { motion: on } = useFx();
  useEffect(() => {
    if (!on) return setN(text.length);
    setN(0);
    const t: number = window.setInterval(() => setN((x) => (x >= text.length ? (clearInterval(t), x) : x + 1)), 45);
    return () => clearInterval(t);
  }, [text, on]);
  if (!text) return null;
  return (
    <motion.div
      key={text}
      initial={above ? { opacity: 0, scale: 0.85, y: 8 } : { opacity: 0, scale: 0.85, x: 8 }}
      animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 22 }}
      className={`relative rounded-2xl border border-line bg-card px-3 py-2 text-sm font-medium leading-snug shadow-sm ${above ? "max-w-full origin-bottom" : "max-w-[15rem] origin-right"}`}
    >
      {text.slice(0, n)}
      <span className="invisible">{text.slice(n)}</span>
      {above ? (
        <span className="absolute -bottom-1.5 left-10 h-3 w-3 rotate-45 border-b border-r border-line bg-card" />
      ) : (
        <span className="absolute -right-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border-r border-t border-line bg-card" />
      )}
    </motion.div>
  );
}

/** 吉祥物：每 7 秒換一句話，點一下會跳一下、換下一句。above＝泡泡在上面（側邊欄用） */
export function Mascot({ lines, size = 96, above = false }: { lines: string[]; size?: number; above?: boolean }) {
  const { season, motion: on } = useFx();
  const zodiac = zodiacOf();
  const [i, setI] = useState(0);
  const [cheer, setCheer] = useState(false);
  const ctl = useAnimationControls();
  const text = lines.length ? lines[i % lines.length] : '';

  useEffect(() => {
    if (lines.length < 2) return;
    const t = setInterval(() => setI((x) => x + 1), 7000);
    return () => clearInterval(t);
  }, [lines.length]);

  const poke = async () => {
    setI((x) => x + 1);
    setCheer(true);
    setTimeout(() => setCheer(false), 900);
    if (on) await ctl.start({ y: [0, -18, 0, -6, 0], rotate: [0, -6, 4, 0], transition: { duration: 0.7 } });
  };

  return (
    <div className={above ? "flex flex-col items-start gap-1" : "flex items-center gap-1"}>
      <SpeechBubble text={text} above={above} />
      <motion.button
        animate={ctl}
        onClick={poke}
        className="horse-bob fx-anim shrink-0 cursor-pointer"
        title={`${zodiac}年吉祥物（點我）`}
        aria-label="吉祥物，點一下換一句話"
      >
        <ZodiacMascot zodiac={zodiac} size={size} xmas={season === 'christmas'} mood={cheer ? 'cheer' : 'happy'} />
      </motion.button>
    </div>
  );
}
