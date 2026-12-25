import { useEffect, useMemo, useRef, useState } from 'react';
import { db, type ClassInfo, type Student } from '../../db';
import { useToast } from '../../components/Toast';
import { todayStr } from '../../lib/date';
import { honorSoundOn, soundPick } from '../../lib/honor';
import { PLUS_SOUNDS, sfx, type PlusSound } from '../../lib/sfx';
import { loadDrawn, saveDrawn, shuffle } from '../../lib/classtools';

type Anim = 'wheel' | 'flash';
const SOUND_KEY = 'twb-draw-sound';
const SPIN_MS = 4000;

/** 轉盤的減速曲線 cubic-bezier(0.17, 0.67, 0.12, 0.99)：給時間進度 0–1，回傳轉了多少比例（跟 CSS 動畫同步，喀喀聲才對得上） */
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

const COLORS = ['#FDE68A', '#BFDBFE', '#FBCFE8', '#BBF7D0', '#FED7AA', '#DDD6FE', '#A5F3FC', '#FECACA'];

export function Lottery({ cls, students, away, big }: { cls: ClassInfo; students: Student[]; away: Set<number>; big: boolean }) {
  const toast = useToast();
  const [drawn, setDrawn] = useState<number[]>(() => loadDrawn(cls));
  const [noRepeat, setNoRepeat] = useState(true);
  const [count, setCount] = useState(1);
  const [anim, setAnim] = useState<Anim>('wheel');
  const [result, setResult] = useState<Student[]>([]);
  const [flashing, setFlashing] = useState<Student[] | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [rot, setRot] = useState(0);
  const [given, setGiven] = useState<number[]>([]);
  const [sound, setSound] = useState(() => localStorage.getItem(SOUND_KEY) !== 'off');
  const timers = useRef<number[]>([]);
  const raf = useRef(0);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      cancelAnimationFrame(raf.current);
    },
    [],
  );
  useEffect(() => localStorage.setItem(SOUND_KEY, sound ? 'on' : 'off'), [sound]);
  useEffect(() => saveDrawn(cls, drawn), [drawn]);

  const present = useMemo(() => students.filter((s) => !away.has(s.id!)), [students, away]);
  const pool = noRepeat ? present.filter((s) => !drawn.includes(s.id!)) : present;
  const useWheel = anim === 'wheel' && count === 1;
  const wheelList = present; // 轉盤上顯示今天在教室的全部同學，抽過的變灰
  const busy = spinning || !!flashing;

  const finish = (picked: Student[]) => {
    setResult(picked);
    setGiven([]);
    setDrawn((d) => [...new Set([...d, ...picked.map((s) => s.id!)])]);
    setSpinning(false);
    setFlashing(null);
    if (sound) sfx.tada();
  };

  const draw = () => {
    if (busy) return;
    let src = pool;
    if (src.length < count) {
      if (!present.length) return toast('今天沒有可以抽的同學', 'error');
      toast('全班都抽過一輪了，重新開始 🔄');
      setDrawn([]);
      src = present;
    }
    const picked = shuffle(src).slice(0, Math.min(count, src.length));
    setResult([]);
    if (useWheel) {
      const n = wheelList.length;
      const i = wheelList.findIndex((s) => s.id === picked[0].id);
      const center = (i + 0.5) * (360 / n);
      const jitter = (Math.random() - 0.5) * (300 / n) * 0.8; // 不要每次都停在正中間
      const target = rot + 360 * 6 + ((((-center - jitter - rot) % 360) + 360) % 360);
      setSpinning(true);
      setRot(target);
      if (sound) {
        // 每轉過一格「喀」一聲，跟著轉盤慢下來
        const from = rot;
        const t0 = performance.now();
        let lastSlice = Math.floor(from / (360 / n));
        let lastTick = 0;
        const loop = (now: number) => {
          const p = Math.min(1, (now - t0) / SPIN_MS);
          const slice = Math.floor((from + (target - from) * ease(p)) / (360 / n));
          if (slice !== lastSlice && now - lastTick > 45) {
            sfx.tick();
            lastTick = now;
          }
          lastSlice = slice;
          if (p < 1) raf.current = requestAnimationFrame(loop);
        };
        raf.current = requestAnimationFrame(loop);
      }
      timers.current.push(window.setTimeout(() => finish(picked), SPIN_MS + 200));
    } else {
      // 跳名字：越跳越慢
      let delay = 50;
      let t = 0;
      const step = () => {
        setFlashing(shuffle(present).slice(0, picked.length));
        if (sound) sfx.tick();
        t += delay;
        delay *= 1.12;
        if (t < 2600) timers.current.push(window.setTimeout(step, delay));
        else timers.current.push(window.setTimeout(() => finish(picked), delay));
      };
      step();
    }
  };

  const addStamp = async (s: Student) => {
    await db.points.add({ classId: cls.id!, studentId: s.id!, date: todayStr(), delta: 1, reason: '課堂抽籤回答' });
    setGiven((g) => [...g, s.id!]);
    if (honorSoundOn()) (PLUS_SOUNDS[soundPick().plus as PlusSound] ?? PLUS_SOUNDS.ding).play();
    toast(`${s.name} ＋1 印章`);
  };

  const shown = flashing ?? result;
  const nameSize = big ? (shown.length > 2 ? 'text-6xl' : 'text-8xl') : shown.length > 2 ? 'text-4xl' : 'text-6xl';

  return (
    <div className="space-y-5">
      {!big && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-muted">動畫</span>
            <div className="seg">
              <button aria-pressed={anim === 'wheel'} onClick={() => setAnim('wheel')}>
                🎡 轉盤
              </button>
              <button aria-pressed={anim === 'flash'} onClick={() => setAnim('flash')}>
                ⚡ 跳名字
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted">一次抽</span>
            <div className="seg">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} aria-pressed={count === n} onClick={() => setCount(n)}>
                  {n}
                </button>
              ))}
            </div>
            <span className="text-muted">人</span>
          </div>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" checked={noRepeat} onChange={(e) => setNoRepeat(e.target.checked)} />
            抽過的不再抽
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />
            🔊 音效
          </label>
          {anim === 'wheel' && count > 1 && <span className="text-xs text-muted">一次抽好幾位時用「跳名字」</span>}
        </div>
      )}

      <div className={`flex flex-wrap items-center justify-center gap-10 ${big ? 'min-h-[70vh]' : 'min-h-[22rem]'}`}>
        {useWheel && wheelList.length > 0 && (
          <Wheel list={wheelList} drawn={noRepeat ? drawn : []} rot={rot} size={big ? 560 : 340} />
        )}
        <div className="flex min-w-[16rem] flex-col items-center gap-5 text-center">
          {shown.length ? (
            <div className="flex flex-wrap justify-center gap-x-8 gap-y-4">
              {shown.map((s, i) => (
                <div key={`${s.id}-${i}`} className="flex flex-col items-center gap-2">
                  <div className={`font-black ${nameSize} ${flashing ? 'opacity-60' : 'animate-[pop_0.35s_ease-out]'}`}>{s.name}</div>
                  <div className="text-sm tabular-nums text-muted">{s.seatNo} 號</div>
                  {!flashing && (
                    <button className="btn py-1 text-xs" disabled={given.includes(s.id!)} onClick={() => addStamp(s)}>
                      {given.includes(s.id!) ? '✓ 已加印章' : '＋1 印章'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className={`font-bold text-muted ${big ? 'text-4xl' : 'text-2xl'}`}>{spinning ? '轉呀轉…' : '準備好了嗎？'}</div>
          )}
          <button className={`btn-primary ${big ? 'px-10 py-4 text-3xl' : 'px-8 py-3 text-xl'}`} disabled={busy} onClick={draw}>
            🎯 抽！
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-muted">
        <span>
          今天在教室 <b className="text-ink">{present.length}</b> 人
          {away.size > 0 && `（請假 ${away.size} 人不抽）`}
          {noRepeat && (
            <>
              ・還沒抽到 <b className="text-ink">{pool.length}</b> 人
            </>
          )}
        </span>
        {noRepeat && drawn.length > 0 && (
          <button className="underline-offset-2 hover:text-ink hover:underline" onClick={() => (setDrawn([]), setResult([]))}>
            重新開始
          </button>
        )}
      </div>
    </div>
  );
}

function Wheel({ list, drawn, rot, size }: { list: Student[]; drawn: number[]; rot: number; size: number }) {
  const n = list.length;
  const r = 100;
  const slice = (i: number) => {
    if (n === 1) return `M0 0 m-${r} 0 a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 -${r * 2} 0`;
    const a0 = ((i * 360) / n - 90) * (Math.PI / 180);
    const a1 = (((i + 1) * 360) / n - 90) * (Math.PI / 180);
    const large = 360 / n > 180 ? 1 : 0;
    return `M0 0 L${r * Math.cos(a0)} ${r * Math.sin(a0)} A${r} ${r} 0 ${large} 1 ${r * Math.cos(a1)} ${r * Math.sin(a1)} Z`;
  };
  const font = n > 30 ? 5 : n > 20 ? 6.5 : n > 12 ? 8 : 10;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <div className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2 text-4xl drop-shadow">🔻</div>
      <svg
        viewBox="-104 -104 208 208"
        width={size}
        height={size}
        style={{ transform: `rotate(${rot}deg)`, transition: `transform ${SPIN_MS}ms cubic-bezier(0.17, 0.67, 0.12, 0.99)` }}
      >
        <circle r="103" fill="#fff" stroke="rgb(var(--ink) / 0.15)" strokeWidth="2" />
        {list.map((s, i) => {
          const mid = ((i + 0.5) * 360) / n;
          const out = drawn.includes(s.id!);
          return (
            <g key={s.id}>
              <path d={slice(i)} fill={out ? '#E5E7EB' : COLORS[i % COLORS.length]} stroke="#fff" strokeWidth="0.8" />
              <text
                transform={`rotate(${mid - 90}) translate(${r * 0.6} 0)`}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={font}
                fontWeight="700"
                fill={out ? '#9CA3AF' : '#1f2937'}
              >
                {s.name}
              </text>
            </g>
          );
        })}
        <circle r="10" fill="rgb(var(--ink))" />
      </svg>
    </div>
  );
}
