// 計時器（v0.14.0；v0.15.8 改成全站共用＋大圓環）：狀態在 lib/timerStore，換頁也會繼續跑
import { useState } from 'react';
import { fmtDown, fmtUp, isRunning, timer, timerValue, useNow, useTimer, useTimerOnScreen } from '../../lib/timerStore';

const PRESETS = [1, 3, 5, 10];

export function Timer({ big }: { big: boolean }) {
  useTimerOnScreen();
  const s = useTimer();
  const running = isRunning(s);
  const now = useNow(running, s.mode === 'up' ? 100 : 200);
  const [custom, setCustom] = useState({ m: '', s: '' });
  const value = timerValue(s, now);
  const down = s.mode === 'down';

  const red = down && running && value <= 10_000;
  const orange = down && running && value <= 60_000 && !red;
  const pct = down && s.total ? Math.max(0, Math.min(1, value / s.total)) : (value % 60_000) / 60_000;
  const color = s.done || red ? '#dc2626' : orange ? '#f97316' : down ? '#0ea5e9' : '#8b5cf6';
  const size = big ? 'min(72vh, 46rem)' : '22rem';
  const R = 92;
  const C = 2 * Math.PI * R;
  const atStart = value === (down ? s.total : 0);
  const btn = big ? 'px-8 py-4 text-2xl' : 'px-6 py-2.5 text-lg';

  return (
    <div className="space-y-5">
      {!big && (
        <div className="tool-bar">
          <div className="seg">
            <button aria-pressed={down} onClick={() => timer.switchMode('down')}>
              ⏳ 倒數
            </button>
            <button aria-pressed={!down} onClick={() => timer.switchMode('up')}>
              ⏱ 碼錶
            </button>
          </div>
          {down && (
            <>
              <div className="flex gap-1.5">
                {PRESETS.map((m) => (
                  <button
                    key={m}
                    className={`rounded-xl border-2 px-4 py-1.5 text-base font-bold transition ${s.total === m * 60_000 ? 'border-sky-500 bg-sky-500 text-white' : 'border-sky-200 bg-white hover:border-sky-400'}`}
                    onClick={() => timer.setTotal(m * 60_000)}
                  >
                    {m} 分
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <input className="input w-14 py-1 text-center" inputMode="numeric" placeholder="分" value={custom.m} onChange={(e) => setCustom((c) => ({ ...c, m: e.target.value.replace(/\D/g, '') }))} />
                :
                <input className="input w-14 py-1 text-center" inputMode="numeric" placeholder="秒" value={custom.s} onChange={(e) => setCustom((c) => ({ ...c, s: e.target.value.replace(/\D/g, '') }))} />
                <button
                  className="btn py-1"
                  disabled={!(Number(custom.m) || Number(custom.s))}
                  onClick={() => timer.setTotal((Number(custom.m) * 60 + Math.min(59, Number(custom.s))) * 1000)}
                >
                  設定
                </button>
              </div>
            </>
          )}
          <span className="ml-auto text-xs text-muted">換到別頁也會繼續計時，時間到會跳提示</span>
        </div>
      )}

      <div className={`flex flex-col items-center justify-center ${big ? 'min-h-[75vh]' : 'py-2'}`}>
        <div className={`relative ${red ? 'animate-[pop_1s_ease-in-out_infinite]' : ''}`} style={{ width: size, height: size }}>
          <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full -rotate-90">
            <circle cx="100" cy="100" r={R} fill="white" stroke="rgb(var(--ink) / 0.07)" strokeWidth="12" />
            <circle
              cx="100"
              cy="100"
              r={R}
              fill="none"
              stroke={color}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - pct)}
              style={{ transition: 'stroke-dashoffset 0.25s linear, stroke 0.4s' }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="text-muted" style={{ fontSize: big ? '2.2vh' : '0.9rem' }}>
              {s.done ? '⏰' : down ? (running ? '倒數中' : atStart ? '準備好了' : '暫停中') : running ? '碼錶計時中' : '碼錶'}
            </div>
            <div className="font-black leading-none tabular-nums tracking-tight" style={{ color: s.done || red || orange ? color : undefined, fontSize: big ? 'min(16vh, 10rem)' : '4.6rem' }}>
              {down ? fmtDown(value) : fmtUp(value)}
            </div>
            {s.done && <div className={`mt-2 font-black text-danger ${big ? 'text-5xl' : 'text-2xl'}`}>時間到！</div>}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {running ? (
            <button className={`btn-primary ${btn}`} onClick={() => timer.pause()}>
              ⏸ 暫停
            </button>
          ) : (
            <button className={`btn-primary ${btn}`} disabled={down && s.left <= 0} onClick={() => timer.start()}>
              ▶ {!atStart && !s.done ? '繼續' : '開始'}
            </button>
          )}
          {down && (
            <button className={`btn ${btn}`} onClick={() => timer.addMin()}>
              ＋1 分
            </button>
          )}
          <button className={`btn ${btn}`} onClick={() => timer.reset()}>
            ↺ 重來
          </button>
        </div>
      </div>
    </div>
  );
}
