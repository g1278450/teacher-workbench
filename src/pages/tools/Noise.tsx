import { useEffect, useRef, useState } from 'react';
import { chime } from '../../lib/broadcast';

const LIMIT_KEY = 'twb-noise-limit';
const BEEP_KEY = 'twb-noise-beep';

/** 噪音計：麥克風音量只在瀏覽器裡即時計算，不錄音、不上傳 */
export function Noise({ big }: { big: boolean }) {
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const [level, setLevel] = useState(0); // 0–100
  const [limit, setLimit] = useState(() => Number(localStorage.getItem(LIMIT_KEY)) || 60);
  const [beep, setBeep] = useState(() => localStorage.getItem(BEEP_KEY) === 'on');
  const [loud, setLoud] = useState(false);
  const [quietMs, setQuietMs] = useState(0);
  const stopRef = useRef<() => void>();
  const cfg = useRef({ limit, beep });
  cfg.current = { limit, beep };

  useEffect(() => localStorage.setItem(LIMIT_KEY, String(limit)), [limit]);
  useEffect(() => localStorage.setItem(BEEP_KEY, beep ? 'on' : 'off'), [beep]);
  useEffect(() => () => stopRef.current?.(), []);

  const start = async () => {
    setErr('');
    if (!navigator.mediaDevices?.getUserMedia) return setErr('這個瀏覽器不能用麥克風，請改用 Chrome 或 Edge');
    if (!window.isSecureContext) return setErr('要用網址（https）打開的網頁版才能用麥克風');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      const name = (e as DOMException)?.name;
      return setErr(name === 'NotAllowedError' ? '麥克風被擋住了：請點網址列左邊的圖示，允許使用麥克風' : name === 'NotFoundError' ? '找不到麥克風' : '無法使用麥克風');
    }
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    let smooth = 0;
    let overSince = 0;
    let underSince = 0;
    let isLoud = false;
    let quietStart = Date.now();
    let lastBeep = 0;
    let lastPaint = 0;
    let raf = 0;
    const tick = () => {
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const db = 20 * Math.log10(Math.sqrt(sum / buf.length) || 1e-8);
      const raw = Math.max(0, Math.min(100, ((db + 65) / 55) * 100)); // -65dB→0，-10dB→100
      smooth = raw > smooth ? smooth * 0.6 + raw * 0.4 : smooth * 0.92 + raw * 0.08; // 上升快、下降慢
      const t = Date.now();
      const { limit: lim, beep: bp } = cfg.current;
      if (smooth > lim) {
        underSince = 0;
        overSince ||= t;
        if (!isLoud && t - overSince > 1500) {
          isLoud = true;
          setLoud(true);
          if (bp && t - lastBeep > 8000) {
            lastBeep = t;
            void chime(0.7);
          }
        }
        if (isLoud) quietStart = t;
      } else {
        overSince = 0;
        underSince ||= t;
        if (isLoud && t - underSince > 1000) {
          isLoud = false;
          setLoud(false);
          quietStart = t;
        }
      }
      if (t - lastPaint > 80) {
        lastPaint = t;
        setLevel(smooth);
        setQuietMs(isLoud ? 0 : t - quietStart);
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    stopRef.current = () => {
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((tr) => tr.stop());
      void ctx.close();
      stopRef.current = undefined;
    };
    setOn(true);
  };
  const stop = () => {
    stopRef.current?.();
    setOn(false);
    setLoud(false);
    setLevel(0);
    setQuietMs(0);
  };

  const warnAt = limit * 0.75;
  const face = !on ? '🎤' : loud ? '😣' : level > warnAt ? '😐' : '😊';
  const msg = !on ? '按「開始」偵測教室音量' : loud ? '太吵囉！' : level > warnAt ? '有點大聲喔' : '很安靜，很棒！';
  const qs = Math.floor(quietMs / 1000);
  // 半圓儀表：0（左）→ 100（右）
  const ang = (v: number) => Math.PI * (1 - v / 100);
  const pt = (v: number, r: number) => [100 + r * Math.cos(ang(v)), 100 - r * Math.sin(ang(v))];
  const arc = (a: number, b: number, r = 80) => {
    const [x1, y1] = pt(a, r);
    const [x2, y2] = pt(b, r);
    return `M${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2}`;
  };
  const needle = -90 + Math.min(100, level) * 1.8;
  const gw = big ? 'min(80vw, 60rem)' : '26rem';

  return (
    <div className={`space-y-5 rounded-2xl p-2 transition-colors ${loud ? 'animate-[tooloud_1s_ease-in-out_infinite]' : ''}`}>
      {!big && (
        <div className="tool-bar">
          <label className="flex items-center gap-2">
            <span className="text-muted">安靜標準</span>
            <input type="range" min={20} max={95} value={limit} onChange={(e) => setLimit(Number(e.target.value))} />
            <span className="w-16 text-xs text-muted">{limit < 45 ? '很嚴格' : limit < 70 ? '普通' : '寬鬆'}</span>
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" checked={beep} onChange={(e) => setBeep(e.target.checked)} />
            太吵時「叮咚」提醒
          </label>
          <span className="ml-auto text-xs text-muted">🔒 只在這台電腦即時計算音量，不錄音、不上傳</span>
        </div>
      )}

      <div className={`flex flex-col items-center justify-center text-center ${big ? 'min-h-[75vh]' : 'py-2'}`}>
        <div className="relative" style={{ width: gw }}>
          <svg viewBox="0 0 200 112" className="w-full">
            <path d={arc(0, 100)} fill="none" stroke="rgb(var(--ink) / 0.07)" strokeWidth="20" />
            <path d={arc(0, warnAt)} fill="none" stroke="#34d399" strokeWidth="20" opacity={on ? 1 : 0.45} />
            <path d={arc(warnAt, limit)} fill="none" stroke="#fbbf24" strokeWidth="20" opacity={on ? 1 : 0.45} />
            <path d={arc(limit, 100)} fill="none" stroke="#f87171" strokeWidth="20" opacity={on ? 1 : 0.45} />
            {/* 安靜標準的刻度 */}
            <line x1={pt(limit, 66)[0]} y1={pt(limit, 66)[1]} x2={pt(limit, 94)[0]} y2={pt(limit, 94)[1]} stroke="rgb(var(--ink))" strokeWidth="2.5" />
            <g style={{ transform: `rotate(${needle}deg)`, transformOrigin: '100px 100px', transition: 'transform 0.12s linear' }}>
              <path d="M100 100 L97 100 L100 30 L103 100 Z" fill="rgb(var(--ink))" />
            </g>
            <circle cx="100" cy="100" r="9" fill="rgb(var(--ink))" />
            <text x="18" y="111" fontSize="8" fill="currentColor" opacity="0.5">安靜</text>
            <text x="170" y="111" fontSize="8" fill="currentColor" opacity="0.5">吵</text>
          </svg>
        </div>
        <div className={`mt-3 ${big ? 'text-[9rem] leading-none' : 'text-7xl'} ${loud ? 'animate-bounce' : ''}`}>{face}</div>
        <div className={`mt-3 font-black ${big ? 'text-7xl' : 'text-4xl'} ${loud ? 'text-danger' : level > warnAt && on ? 'text-amber-600' : on ? 'text-emerald-700' : ''}`}>{msg}</div>
        {on && qs >= 3 && !loud && (
          <div className={`mt-3 rounded-full bg-emerald-100 px-5 py-1.5 font-bold text-emerald-800 ${big ? 'text-4xl' : 'text-xl'}`}>
            🤫 已經安靜 {Math.floor(qs / 60)}:{String(qs % 60).padStart(2, '0')}
          </div>
        )}

        <div className="mt-6">
          {on ? (
            <button className={`btn ${big ? 'px-8 py-3 text-2xl' : 'px-6 py-2 text-lg'}`} onClick={stop}>
              ⏹ 停止
            </button>
          ) : (
            <button className={`btn-primary ${big ? 'px-10 py-4 text-2xl' : 'px-8 py-2.5 text-lg'}`} onClick={start}>
              ▶ 開始
            </button>
          )}
        </div>
        {err && <p className="mt-4 text-sm text-danger">{err}</p>}
      </div>
    </div>
  );
}
