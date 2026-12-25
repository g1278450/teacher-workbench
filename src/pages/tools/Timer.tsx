import { useEffect, useRef, useState } from 'react';
import { chime } from '../../lib/broadcast';

type Mode = 'down' | 'up';
const PRESETS = [1, 3, 5, 10];

const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
const fmtUp = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${Math.floor((ms % 1000) / 100)}`;
};

export function Timer({ big }: { big: boolean }) {
  const [mode, setMode] = useState<Mode>('down');
  const [total, setTotal] = useState(5 * 60_000); // 倒數總長
  const [left, setLeft] = useState(5 * 60_000); // 暫停時剩下的（倒數）／已經過的（碼錶）
  const [endAt, setEndAt] = useState<number | null>(null); // 倒數：結束的時間點；碼錶：開始的時間點
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState(false);
  const [custom, setCustom] = useState({ m: '', s: '' });
  const rang = useRef(false);

  const running = endAt !== null;
  const value = mode === 'down' ? (running ? endAt - now : left) : running ? now - endAt + left : left;

  useEffect(() => {
    if (!running) return;
    const iv = window.setInterval(() => setNow(Date.now()), mode === 'up' ? 100 : 200);
    return () => clearInterval(iv);
  }, [running, mode]);

  useEffect(() => {
    if (mode === 'down' && running && value <= 0 && !rang.current) {
      rang.current = true;
      setEndAt(null);
      setLeft(0);
      setDone(true);
      void chime(1).then(() => chime(1));
    }
  }, [value, running, mode]);

  const start = () => {
    if (mode === 'down' && left <= 0) return;
    rang.current = false;
    setDone(false);
    const t = Date.now();
    setNow(t);
    setEndAt(mode === 'down' ? t + left : t);
  };
  const pause = () => {
    setLeft(value);
    setEndAt(null);
  };
  const reset = (ms = total) => {
    setEndAt(null);
    setDone(false);
    setLeft(mode === 'down' ? ms : 0);
  };
  const setPreset = (ms: number) => {
    setTotal(ms);
    setEndAt(null);
    setDone(false);
    setLeft(ms);
  };
  const addMin = () => {
    if (running) setEndAt((e) => (e ?? 0) + 60_000);
    else setLeft((l) => l + 60_000);
    setTotal((t) => t + 60_000);
    setDone(false);
    rang.current = false;
  };
  const switchMode = (m: Mode) => {
    setMode(m);
    setEndAt(null);
    setDone(false);
    setLeft(m === 'down' ? total : 0);
  };

  const warn = mode === 'down' && value <= 10_000 && value > 0 && running;
  const pct = mode === 'down' && total ? Math.max(0, Math.min(1, value / total)) : 0;
  const digits = big ? 'text-[min(28vw,22rem)]' : 'text-8xl';

  return (
    <div className={`space-y-5 rounded-2xl transition-colors ${done ? 'animate-[tooloud_1s_ease-in-out_infinite]' : ''}`}>
      {!big && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <div className="seg">
            <button aria-pressed={mode === 'down'} onClick={() => switchMode('down')}>
              ⏳ 倒數
            </button>
            <button aria-pressed={mode === 'up'} onClick={() => switchMode('up')}>
              ⏱ 碼錶
            </button>
          </div>
          {mode === 'down' && (
            <>
              <div className="flex gap-1.5">
                {PRESETS.map((m) => (
                  <button key={m} className={`btn py-1 ${total === m * 60_000 ? 'border-ink' : ''}`} onClick={() => setPreset(m * 60_000)}>
                    {m} 分
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <input
                  className="input w-14 py-1 text-center"
                  inputMode="numeric"
                  placeholder="分"
                  value={custom.m}
                  onChange={(e) => setCustom((c) => ({ ...c, m: e.target.value.replace(/\D/g, '') }))}
                />
                :
                <input
                  className="input w-14 py-1 text-center"
                  inputMode="numeric"
                  placeholder="秒"
                  value={custom.s}
                  onChange={(e) => setCustom((c) => ({ ...c, s: e.target.value.replace(/\D/g, '') }))}
                />
                <button
                  className="btn py-1"
                  disabled={!(Number(custom.m) || Number(custom.s))}
                  onClick={() => setPreset((Number(custom.m) * 60 + Math.min(59, Number(custom.s))) * 1000)}
                >
                  設定
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <div className={`flex flex-col items-center justify-center ${big ? 'min-h-[75vh]' : 'py-6'}`}>
        <div
          className={`font-black leading-none tabular-nums tracking-tight ${digits} ${done ? 'text-danger' : warn ? 'text-danger animate-pulse' : ''}`}
        >
          {mode === 'down' ? fmt(value) : fmtUp(value)}
        </div>
        {done && <div className={`mt-4 font-black text-danger ${big ? 'text-6xl' : 'text-3xl'}`}>⏰ 時間到！</div>}
        {mode === 'down' && (
          <div className={`mt-6 h-3 overflow-hidden rounded-full bg-line ${big ? 'w-[70vw]' : 'w-full max-w-xl'}`}>
            <div className={`h-full rounded-full transition-[width] duration-200 ${warn ? 'bg-danger' : 'bg-brand'}`} style={{ width: `${pct * 100}%` }} />
          </div>
        )}
        <div className={`mt-8 flex flex-wrap justify-center gap-3 ${big ? 'text-2xl' : ''}`}>
          {running ? (
            <button className={`btn-primary ${big ? 'px-10 py-4 text-2xl' : 'px-8 py-2.5 text-lg'}`} onClick={pause}>
              ⏸ 暫停
            </button>
          ) : (
            <button className={`btn-primary ${big ? 'px-10 py-4 text-2xl' : 'px-8 py-2.5 text-lg'}`} disabled={mode === 'down' && left <= 0} onClick={start}>
              ▶ {value !== (mode === 'down' ? total : 0) && !done ? '繼續' : '開始'}
            </button>
          )}
          {mode === 'down' && (
            <button className={`btn ${big ? 'px-6 py-4 text-2xl' : 'px-5 py-2.5 text-lg'}`} onClick={addMin}>
              ＋1 分
            </button>
          )}
          <button className={`btn ${big ? 'px-6 py-4 text-2xl' : 'px-5 py-2.5 text-lg'}`} onClick={() => reset()}>
            ↺ 重來
          </button>
        </div>
      </div>
    </div>
  );
}
