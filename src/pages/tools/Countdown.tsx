// 倒數煙火（v0.15.1）：全班一起倒數，數到 0 放滿版煙火
// 「班級倒數」上課隨時可以按；「真的跨年」倒數到 1/1 00:00
import { useEffect, useMemo, useRef, useState } from 'react';
import { FireworksCanvas, fireworkSoundOn, setFireworkSound, type FireworksHandle } from '../../fx/Fireworks';
import { sfx } from '../../lib/sfx';
import { greetingYear } from '../../lib/zodiac';

type Mode = 'class' | 'midnight';
const SECS = [10, 30, 60];

const pad = (n: number) => String(n).padStart(2, '0');
function defaultMsg(d = new Date()) {
  const m = d.getMonth();
  return m === 11 || (m === 0 && d.getDate() <= 15) ? `${greetingYear(d)} 新年快樂！` : '恭喜大家！';
}

export function Countdown({ big }: { big: boolean }) {
  const [mode, setMode] = useState<Mode>('class');
  const [secs, setSecs] = useState(10);
  const [msg, setMsg] = useState(defaultMsg);
  const [sound, setSound] = useState(fireworkSoundOn);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState(false);
  const fw = useRef<FireworksHandle>(null);
  const lastBeep = useRef(-1);

  const stars = useMemo(
    () => Array.from({ length: 60 }, () => ({ x: Math.random() * 100, y: Math.random() * 75, s: Math.random() < 0.15 ? 3 : 1.5, d: Math.random() * 3 })),
    [],
  );

  // 真的跨年：目標是下一個 1/1 00:00
  const nyTarget = useMemo(() => new Date(new Date().getFullYear() + 1, 0, 1).getTime(), []);
  const nyYear = new Date(nyTarget).getFullYear();

  useEffect(() => {
    if (endAt === null) return;
    const t = window.setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [endAt]);

  const left = endAt === null ? 0 : Math.max(0, Math.ceil((endAt - now) / 1000));

  // 最後 10 秒每秒嗶一聲；到 0 放煙火
  useEffect(() => {
    if (endAt === null || done) return;
    if (left <= 10 && left !== lastBeep.current) {
      lastBeep.current = left;
      if (sound) sfx.countBeep(left === 0);
    }
    if (left === 0) {
      setDone(true);
      if (sound) sfx.fanfare();
      fw.current?.show(20);
    }
  }, [left, endAt, done, sound]);

  const start = () => {
    fw.current?.stop();
    lastBeep.current = -1;
    setDone(false);
    setNow(Date.now());
    setEndAt(mode === 'class' ? Date.now() + secs * 1000 : nyTarget);
  };
  const reset = () => {
    fw.current?.stop();
    setEndAt(null);
    setDone(false);
  };
  const toggleSound = () => {
    setSound(!sound);
    setFireworkSound(!sound);
  };

  const finalMsg = mode === 'midnight' ? `${nyYear} 新年快樂！` : msg;
  const running = endAt !== null && !done;

  let face: JSX.Element;
  if (done) {
    face = (
      <div className="text-center" style={{ animation: 'pop 0.6s ease-out' }}>
        <div className={`${big ? 'text-8xl' : 'text-6xl'} mb-4`}>🎉</div>
        <div className={`shine-text font-black ${big ? 'text-8xl' : 'text-5xl'}`}>{finalMsg}</div>
      </div>
    );
  } else if (running && left <= 10) {
    face = (
      <div key={left} className={`font-black tabular-nums text-white drop-shadow-[0_0_30px_rgba(255,210,80,0.7)] ${big ? 'text-[16rem] leading-none' : 'text-[9rem] leading-none'}`} style={{ animation: 'pop 0.5s ease-out' }}>
        {left}
      </div>
    );
  } else if (running) {
    const d = Math.floor(left / 86400);
    const h = Math.floor((left % 86400) / 3600);
    const m = Math.floor((left % 3600) / 60);
    const s = left % 60;
    face = (
      <div className="text-center text-white">
        <div className="mb-3 text-lg text-white/70">{mode === 'midnight' ? `距離 ${nyYear} 年還有` : '倒數'}</div>
        <div className={`font-black tabular-nums ${big ? 'text-9xl' : 'text-7xl'}`}>
          {d > 0 && <span>{d} 天 </span>}
          {left >= 3600 ? `${pad(h)}:${pad(m)}:${pad(s)}` : left >= 60 ? `${pad(m)}:${pad(s)}` : s}
        </div>
      </div>
    );
  } else {
    face = (
      <div className="text-center text-white">
        <div className={big ? 'text-8xl' : 'text-6xl'}>🎆</div>
        <div className={`mt-3 font-black ${big ? 'text-6xl' : 'text-4xl'}`}>{mode === 'midnight' ? `一起倒數到 ${nyYear} 年` : `倒數 ${secs} 秒`}</div>
        <div className="mt-2 text-white/70">{mode === 'midnight' ? '畫面開著，時間到自動放煙火' : `數到 0 會放煙火：${msg}`}</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="seg">
          {(['class', 'midnight'] as Mode[]).map((m) => (
            <button key={m} aria-pressed={mode === m} disabled={running} className="disabled:opacity-50" onClick={() => setMode(m)}>
              {m === 'class' ? '🎯 班級倒數' : '🕛 真的跨年'}
            </button>
          ))}
        </div>
        {mode === 'class' && (
          <>
            {SECS.map((s) => (
              <button key={s} disabled={running} className={`filter-btn text-sm ${big ? 'px-4 py-1.5' : ''}`} aria-pressed={secs === s} onClick={() => setSecs(s)}>
                {s} 秒
              </button>
            ))}
            <input className="input w-56 py-1 text-sm" value={msg} disabled={running} onChange={(e) => setMsg(e.target.value)} placeholder="數到 0 要顯示的字" maxLength={24} />
          </>
        )}
        <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-sm text-muted">
          <input type="checkbox" checked={sound} onChange={toggleSound} /> 聲音
        </label>
      </div>

      <div
        className="relative flex items-center justify-center overflow-hidden rounded-3xl"
        style={{ minHeight: big ? '72vh' : 420, background: 'radial-gradient(ellipse at 50% 110%, #2b2a6b 0%, #141a44 45%, #070a1f 100%)' }}
      >
        {stars.map((s, i) => (
          <span key={i} className="bulb absolute rounded-full bg-white" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, animationDelay: `${s.d}s` }} />
        ))}
        <FireworksCanvas ref={fw} sound={sound} />
        <div className="relative z-10 px-6">{face}</div>
      </div>

      <div className="flex justify-center gap-3">
        {!running && (
          <button className="btn-primary px-8 py-3 text-lg" onClick={start}>
            {done ? '🔁 再倒數一次' : '▶ 開始倒數'}
          </button>
        )}
        {running && left > 10 && (
          <button className="btn px-6 py-3" onClick={() => setEndAt(Date.now() + 10_000)}>
            ⏩ 跳到最後 10 秒
          </button>
        )}
        {(running || done) && (
          <button className="btn px-6 py-3" onClick={reset}>
            ⏹ 停止
          </button>
        )}
        {!running && (
          <button className="btn px-6 py-3" onClick={() => fw.current?.burst(6)}>
            🎆 先放幾發看看
          </button>
        )}
      </div>
    </div>
  );
}
