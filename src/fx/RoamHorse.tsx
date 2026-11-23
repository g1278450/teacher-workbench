// 側邊欄底部的吉祥物（小馬或小羊，依生肖年）：自己在草地上走來走去，會散步、小跑、衝刺、低頭吃草、趴下睡覺
// 點牠會跳一下換一句話；睡覺時點牠會被叫醒
import { animate, motion, useAnimationControls, useMotionValue } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

import { useFx } from './settings';
import { SpeechBubble } from './Mascot';

type Act = 'idle' | 'walk' | 'run' | 'sprint' | 'graze' | 'sleep';
const GAIT: Record<Act, string> = { idle: '0s', walk: '0.55s', run: '0.26s', sprint: '0.15s', graze: '0s', sleep: '0s' }; // 腳擺一次的秒數
const SPEED: Partial<Record<Act, number>> = { walk: 26, run: 70, sprint: 160 }; // 每秒幾 px
const HW = 72; // 小馬寬度

const C = { coat: '#c98a4b', dark: '#a86f38', mane: '#6b3f1d', muzzle: '#f3d9b1', eye: '#3b2414', hoof: '#4a2c14' };

/** 側面小馬（面向右） */
function HorseSide({ act, xmas, cheer }: { act: Act; xmas: boolean; cheer: boolean }) {
  const sleeping = act === 'sleep';
  const moving = act in SPEED;
  const headTilt = sleeping ? 28 : act === 'graze' ? 48 : 0;
  const leg = (x: number, b: boolean, back: boolean) => (
    <g className={`hleg ${b ? 'hleg-b' : ''}`}>
      <path d={`M${x} 46 L${x + (back ? -1 : 1)} 60 L${x} 70`} stroke={b ? C.dark : C.coat} strokeWidth="5.5" strokeLinecap="round" fill="none" />
      <rect x={x - 3.2} y="69" width="6.4" height="4" rx="1.5" fill={C.hoof} />
    </g>
  );
  return (
    <svg viewBox="0 0 100 80" width={HW} height={HW * 0.8} className="overflow-visible" aria-hidden>
      {/* 地上的影子 */}
      <ellipse cx="48" cy="75" rx={sleeping ? 30 : 26} ry="3" fill="#7a5a3a" opacity="0.15" />
      <g className="hbody" style={{ transform: sleeping ? 'translateY(14px)' : undefined, transition: 'transform .6s' }}>
        {/* 後面那兩條腿（顏色深一點） */}
        {!sleeping && (
          <>
            {leg(32, true, true)}
            {leg(62, true, false)}
          </>
        )}
        {/* 尾巴 */}
        <path className={`htail ${moving ? 'htail-fly' : ''}`} d="M26 34 C 16 34, 8 44, 10 60 C 16 52, 20 46, 28 40 Z" fill={C.mane} />
        {/* 身體 */}
        <ellipse cx="46" cy="40" rx="24" ry="13" fill={C.coat} />
        <ellipse cx="44" cy="45" rx="16" ry="6" fill="#fff" opacity="0.12" />
        {/* 趴下時腳收在肚子下 */}
        {sleeping && (
          <>
            <ellipse cx="34" cy="52" rx="9" ry="4" fill={C.dark} />
            <ellipse cx="60" cy="52" rx="9" ry="4" fill={C.dark} />
          </>
        )}
        {/* 前面那兩條腿 */}
        {!sleeping && (
          <>
            {leg(28, false, true)}
            {leg(58, false, false)}
          </>
        )}
        {/* 脖子＋頭：吃草、睡覺時往下低 */}
        <g style={{ transformBox: 'view-box', transformOrigin: '62px 38px', transform: `rotate(${headTilt}deg)`, transition: 'transform .7s ease-in-out' }}>
          <path d="M58 42 L 64 18 C 66 12, 76 10, 78 16 L 72 42 Z" fill={C.coat} />
          {/* 鬃毛 */}
          <path d="M63 12 C 56 18, 54 30, 56 40 L 61 38 C 60 30, 62 22, 68 15 Z" fill={C.mane} className={moving ? 'hmane-fly' : ''} />
          {/* 頭 */}
          <path d="M66 12 C 72 4, 84 6, 90 16 C 93 21, 92 26, 87 27 L 74 26 C 68 24, 64 18, 66 12 Z" fill={C.coat} />
          <ellipse cx="87" cy="22" rx="6" ry="5" fill={C.muzzle} />
          <circle cx="89.5" cy="21" r="1" fill={C.dark} />
          {/* 耳朵 */}
          <path d="M70 9 L 71 0 L 76 7 Z" fill={C.coat} />
          <path d="M71.5 7 L 72 2.5 L 74.5 6 Z" fill="#f2a3b5" opacity="0.8" />
          {/* 瀏海 */}
          <path d="M70 8 C 74 6, 78 8, 78 12 C 75 11, 72 12, 70 8 Z" fill={C.mane} />
          {/* 眼睛：睡覺閉眼、開心瞇眼 */}
          {sleeping ? (
            <path d="M76 15 q2.5 2 5 0" stroke={C.eye} strokeWidth="1.6" fill="none" strokeLinecap="round" />
          ) : cheer ? (
            <path d="M76 16 q2.5 -3 5 0" stroke={C.eye} strokeWidth="1.8" fill="none" strokeLinecap="round" />
          ) : (
            <g className="horse-blink fx-anim">
              <ellipse cx="78.5" cy="15" rx="2" ry="2.5" fill={C.eye} />
              <circle cx="79.2" cy="14" r="0.7" fill="#fff" />
            </g>
          )}
          <ellipse cx="80" cy="20" rx="2.4" ry="1.4" fill="#f2a3b5" opacity="0.5" />
          {/* 額頭星紋 */}
          <path d="M83 11 L 84.2 13.5 L 83 16 L 81.8 13.5 Z" fill="#fffaf2" />
          {xmas ? (
            <>
              {/* 聖誕帽＋紅綠圍巾 */}
              <path d="M66 8 C 66 -4, 80 -8, 82 4 Z" fill="#c8322b" />
              <path d="M70 -2 C 62 -6, 58 0, 60 4" stroke="#c8322b" strokeWidth="4" fill="none" strokeLinecap="round" />
              <circle cx="60" cy="5" r="2.6" fill="#fffaf2" />
              <rect x="64" y="5" width="19" height="4" rx="2" fill="#fffaf2" />
              <path d="M58 36 C 62 40, 70 40, 73 36 L 73 40 C 70 44, 62 44, 58 40 Z" fill="#1f7a4d" />
              <path d="M60 40 l -3 9 l 4 -1 Z" fill="#c8322b" />
            </>
          ) : (
            <path d="M58 36 C 62 40, 70 40, 73 36 L 73 40 C 70 44, 62 44, 58 40 Z" fill="rgb(var(--brand))" />
          )}
        </g>
      </g>
    </svg>
  );
}

const G = { wool: '#fbf6ec', woolEdge: '#e2d6c2', face: '#ecd2b0', faceDark: '#d4b48c', horn: '#b98c5a', eye: '#3b2414', hoof: '#5a4030' };

/** 羊毛：一團一團的雲朵（先畫外框色、再蓋上白色，邊緣就有一圈線） */
function Wool({ blobs }: { blobs: [number, number, number][] }) {
  return (
    <>
      {blobs.map(([x, y, r], i) => (
        <circle key={`e${i}`} cx={x} cy={y} r={r + 1.4} fill={G.woolEdge} />
      ))}
      {blobs.map(([x, y, r], i) => (
        <circle key={`w${i}`} cx={x} cy={y} r={r} fill={G.wool} />
      ))}
    </>
  );
}

/** 側面小羊（面向右）：捲捲的角、山羊鬍、一身蓬鬆羊毛 */
function GoatSide({ act, xmas, cheer }: { act: Act; xmas: boolean; cheer: boolean }) {
  const sleeping = act === 'sleep';
  const moving = act in SPEED;
  const headTilt = sleeping ? 24 : act === 'graze' ? 44 : 0;
  const leg = (x: number, b: boolean) => (
    <g className={`hleg ${b ? 'hleg-b' : ''}`}>
      <path d={`M${x} 52 L${x} 70`} stroke={b ? G.faceDark : G.face} strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <rect x={x - 2.8} y="68.5" width="5.6" height="4" rx="1.5" fill={G.hoof} />
    </g>
  );
  return (
    <svg viewBox="0 0 100 80" width={HW} height={HW * 0.8} className="overflow-visible" aria-hidden>
      <ellipse cx="46" cy="75" rx={sleeping ? 30 : 26} ry="3" fill="#7a5a3a" opacity="0.15" />
      <g className="hbody" style={{ transform: sleeping ? 'translateY(14px)' : undefined, transition: 'transform .6s' }}>
        {!sleeping && (
          <>
            {leg(32, true)}
            {leg(60, true)}
          </>
        )}
        {/* 短短的尾巴毛球 */}
        <g className={`htail ${moving ? 'htail-fly' : ''}`}>
          <Wool blobs={[[20, 32, 5]]} />
        </g>
        {/* 身體：一團羊毛 */}
        <Wool
          blobs={[
            [27, 38, 9],
            [34, 30, 10],
            [46, 28, 11],
            [58, 30, 10],
            [65, 38, 9],
            [62, 46, 8],
            [50, 48, 9],
            [38, 48, 9],
            [28, 45, 8],
            [46, 38, 14],
          ]}
        />
        {sleeping && (
          <>
            <ellipse cx="34" cy="55" rx="8" ry="3.5" fill={G.faceDark} />
            <ellipse cx="58" cy="55" rx="8" ry="3.5" fill={G.faceDark} />
          </>
        )}
        {!sleeping && (
          <>
            {leg(27, false)}
            {leg(55, false)}
          </>
        )}
        {/* 頭：吃草、睡覺時往下低 */}
        <g style={{ transformBox: 'view-box', transformOrigin: '64px 34px', transform: `rotate(${headTilt}deg)`, transition: 'transform .7s ease-in-out' }}>
          {/* 捲捲的角（在頭後面） */}
          <path d="M71 13 C 64 4, 53 7, 56 16 C 58 22, 66 20, 64 15 C 63 12, 60 13, 60 15" stroke={G.horn} strokeWidth="4" fill="none" strokeLinecap="round" />
          {/* 脖子 */}
          <path d="M62 36 L 68 20 L 78 22 L 72 38 Z" fill={G.face} />
          {/* 臉 */}
          <path d="M68 16 C 72 8, 84 9, 89 18 C 93 25, 93 31, 88 33 C 83 35, 76 31, 72 27 C 68 24, 66 20, 68 16 Z" fill={G.face} />
          <ellipse cx="88" cy="28" rx="5" ry="4.5" fill="#f4e2cb" />
          <circle cx="90.5" cy="27" r="0.9" fill={G.faceDark} />
          <path d="M86 31.5 q2 1.6 4 0" stroke={G.faceDark} strokeWidth="1" fill="none" strokeLinecap="round" />
          {/* 山羊鬍 */}
          <path d="M84 32 C 83 37, 84 41, 86 43 C 87 40, 88 36, 88 33 Z" fill={G.wool} stroke={G.woolEdge} strokeWidth="1" />
          {/* 往旁邊垂的耳朵 */}
          <g transform="rotate(28 68 21)">
            <ellipse cx="66" cy="21" rx="7" ry="3.2" fill={G.face} />
            <ellipse cx="65.5" cy="21" rx="4.5" ry="1.6" fill="#f2a3b5" opacity="0.8" />
          </g>
          {/* 頭頂的一撮毛 */}
          {!xmas && <Wool blobs={[[73, 11, 4], [78, 9, 4], [82, 12, 3]]} />}
          {/* 眼睛 */}
          {sleeping ? (
            <path d="M77 19 q2.5 2 5 0" stroke={G.eye} strokeWidth="1.6" fill="none" strokeLinecap="round" />
          ) : cheer ? (
            <path d="M77 20 q2.5 -3 5 0" stroke={G.eye} strokeWidth="1.8" fill="none" strokeLinecap="round" />
          ) : (
            <g className="horse-blink fx-anim">
              <ellipse cx="79.5" cy="19" rx="2" ry="2.5" fill={G.eye} />
              <circle cx="80.2" cy="18" r="0.7" fill="#fff" />
            </g>
          )}
          <ellipse cx="81" cy="24.5" rx="2.4" ry="1.4" fill="#f2a3b5" opacity="0.55" />
          {xmas ? (
            <>
              <path d="M68 12 C 68 0, 82 -4, 84 8 Z" fill="#c8322b" />
              <path d="M72 2 C 64 -2, 60 4, 62 8" stroke="#c8322b" strokeWidth="4" fill="none" strokeLinecap="round" />
              <circle cx="62" cy="9" r="2.6" fill="#fffaf2" />
              <rect x="66" y="9" width="19" height="4" rx="2" fill="#fffaf2" />
              <path d="M63 31 C 66 35, 73 36, 76 32 L 75 36 C 72 40, 65 39, 62 35 Z" fill="#1f7a4d" />
              <path d="M64 35 l -3 9 l 4 -1 Z" fill="#c8322b" />
            </>
          ) : (
            <>
              {/* 脖子上的小鈴鐺 */}
              <path d="M63 31 C 66 35, 73 36, 76 32 L 75 36 C 72 40, 65 39, 62 35 Z" fill="rgb(var(--brand))" />
              <circle cx="69" cy="39" r="2.6" fill="#e2a400" />
            </>
          )}
        </g>
      </g>
    </svg>
  );
}

export function RoamingMascot({ lines }: { lines: string[] }) {
  const { season, motion: on } = useFx();
  const { mascot } = useFx();
  const area = useRef<HTMLDivElement>(null);
  const x = useMotionValue(8);
  const hop = useAnimationControls();
  const [act, setAct] = useState<Act>('idle');
  const [dir, setDir] = useState<1 | -1>(1);
  const [i, setI] = useState(0);
  const [cheer, setCheer] = useState(false);
  const wakeUp = useRef<(() => void) | null>(null);
  const awoken = useRef(false);

  // 每 7 秒換一句話
  useEffect(() => {
    if (lines.length < 2) return;
    const t = setInterval(() => setI((v) => v + 1), 7000);
    return () => clearInterval(t);
  }, [lines.length]);

  // 小馬自己決定下一步要做什麼
  useEffect(() => {
    if (!on) {
      setAct('idle');
      return;
    }
    let alive = true;
    let timer = 0;
    let stop: (() => void) | null = null;
    const wait = (ms: number) =>
      new Promise<void>((r) => {
        timer = window.setTimeout(r, ms);
        wakeUp.current = () => {
          clearTimeout(timer);
          r();
        };
      });
    const runTo = (target: number, speed: number) =>
      new Promise<void>((r) => {
        const c = animate(x, target, { duration: Math.abs(target - x.get()) / speed, ease: 'linear', onComplete: r });
        stop = () => {
          c.stop();
          r();
        };
      });
    const pick = (): Act => {
      const r = Math.random();
      if (awoken.current) {
        awoken.current = false;
        return 'run'; // 剛被叫醒：先跑一圈醒醒腦
      }
      return r < 0.22 ? 'idle' : r < 0.47 ? 'walk' : r < 0.65 ? 'run' : r < 0.76 ? 'sprint' : r < 0.89 ? 'graze' : 'sleep';
    };
    (async () => {
      await wait(1200);
      while (alive) {
        const next = pick();
        const max = Math.max(0, (area.current?.clientWidth ?? 200) - HW);
        const speed = SPEED[next];
        if (speed) {
          const cur = x.get();
          let target = next === 'sprint' ? (cur < max / 2 ? max : 0) : Math.random() * max;
          if (Math.abs(target - cur) < 36) target = cur < max / 2 ? max * 0.85 : max * 0.15;
          setDir(target > cur ? 1 : -1);
          setAct(next);
          await runTo(target, speed);
          if (!alive) return;
          // 跑完喘口氣
          setAct('idle');
          await wait(next === 'sprint' ? 1600 : 700);
        } else {
          setAct(next);
          await wait(next === 'sleep' ? 15000 + Math.random() * 10000 : next === 'graze' ? 3500 + Math.random() * 2500 : 2000 + Math.random() * 2500);
        }
      }
    })();
    return () => {
      alive = false;
      clearTimeout(timer);
      stop?.();
    };
  }, [on, x]);

  const poke = () => {
    if (act === 'sleep') {
      awoken.current = true;
      wakeUp.current?.();
    }
    setI((v) => v + 1);
    setCheer(true);
    setTimeout(() => setCheer(false), 900);
    if (on) hop.start({ y: [0, -16, 0, -5, 0], transition: { duration: 0.6 } });
  };

  const text = act === 'sleep' ? '呼…呼…（點我叫醒）' : lines.length ? lines[i % lines.length] : '';
  const moving = act in SPEED;

  return (
    <div className="flex flex-col items-stretch gap-1">
      <SpeechBubble text={text} above />
      <div ref={area} className="relative h-[62px]">
        {/* 草地 */}
        <div className={`absolute inset-x-0 bottom-0 h-1.5 rounded-full ${season === 'christmas' ? 'bg-sky-100' : 'bg-emerald-100'}`} />
        <motion.div className="absolute bottom-0.5 left-0" style={{ x }}>
          <motion.button
            animate={hop}
            onClick={poke}
            className={`relative block cursor-pointer ${moving ? 'gait' : ''} ${act === 'sprint' ? 'sprint' : ''}`}
            style={{ ['--gait' as string]: GAIT[act] }}
            title={`${mascot === "羊" ? "小羊" : "小馬"}（點我）`}
            aria-label="吉祥物，點一下換一句話"
          >
            <div style={{ transform: `scaleX(${dir})`, transition: 'transform .25s' }}>
              {/* 快跑時後面的速度線和揚起的塵土 */}
              {(act === 'run' || act === 'sprint') && (
                <div className="pointer-events-none absolute -left-3 bottom-1">
                  {[0, 1, 2].map((k) => (
                    <span key={k} className="dust absolute rounded-full bg-[#d8c4a8]" style={{ left: -k * 7, bottom: k * 3, width: 7 - k, height: 7 - k, animationDelay: `${k * 0.12}s` }} />
                  ))}
                </div>
              )}
              {act === 'sprint' && (
                <div className="pointer-events-none absolute -left-6 top-4 space-y-1.5">
                  {[16, 10, 14].map((w, k) => (
                    <span key={k} className="speedline block h-0.5 rounded-full bg-muted/50" style={{ width: w, animationDelay: `${k * 0.1}s` }} />
                  ))}
                </div>
              )}
              {mascot === "羊" ? <GoatSide act={act} xmas={season === "christmas"} cheer={cheer} /> : <HorseSide act={act} xmas={season === "christmas"} cheer={cheer} />}
            </div>
            {/* 睡覺的 Zzz（不跟著翻面，字才不會反過來） */}
            {act === 'sleep' && (
              <div className="pointer-events-none absolute -top-3 left-1/2">
                {['z', 'z', 'Z'].map((z, k) => (
                  <span key={k} className="zzz absolute font-bold text-muted" style={{ fontSize: 9 + k * 3, animationDelay: `${k * 0.8}s` }}>
                    {z}
                  </span>
                ))}
              </div>
            )}
          </motion.button>
        </motion.div>
      </div>
    </div>
  );
}
