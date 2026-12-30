// 計時器全站共用（v0.15.8）：換頁、重新整理都不會停；時間到不管在哪一頁都會跳提示
// 狀態存在這台電腦（localStorage），用 useTimer() 讀
import { useEffect, useState, useSyncExternalStore } from 'react';

export type TimerMode = 'down' | 'up';
export interface TimerState {
  mode: TimerMode;
  total: number; // 倒數總長（毫秒）
  left: number; // 沒在跑時：倒數剩下的／碼錶已經過的
  endAt: number | null; // 在跑時：倒數＝結束時間點；碼錶＝開始時間點（扣掉之前累積的）
  done: boolean; // 倒數到 0，等老師按「知道了」
  doneAt?: number;
}
const KEY = 'twb-timer';
const DEFAULT: TimerState = { mode: 'down', total: 5 * 60_000, left: 5 * 60_000, endAt: null, done: false };

function load(): TimerState {
  try {
    const v = { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || '{}') } as TimerState;
    if (v.mode !== 'down' && v.mode !== 'up') return DEFAULT;
    return v;
  } catch {
    return DEFAULT;
  }
}
let state = load();
const listeners = new Set<() => void>();
function set(next: Partial<TimerState>) {
  state = { ...state, ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* 私密模式忽略 */
  }
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

/** 現在畫面上要顯示的毫秒數（倒數＝剩下的；碼錶＝經過的） */
export function timerValue(s: TimerState, now = Date.now()) {
  if (s.endAt === null) return s.left;
  return s.mode === 'down' ? Math.max(0, s.endAt - now) : now - s.endAt;
}
export const isRunning = (s: TimerState) => s.endAt !== null;

export const timer = {
  get: () => state,
  start() {
    const s = state;
    if (s.mode === 'down' && s.left <= 0) return;
    const t = Date.now();
    set({ endAt: s.mode === 'down' ? t + s.left : t - s.left, done: false });
  },
  pause() {
    if (state.endAt === null) return;
    set({ left: timerValue(state), endAt: null });
  },
  reset() {
    set({ endAt: null, done: false, left: state.mode === 'down' ? state.total : 0 });
  },
  setTotal(ms: number) {
    set({ mode: 'down', total: ms, left: ms, endAt: null, done: false });
  },
  addMin() {
    const s = state;
    if (s.mode !== 'down') return;
    if (s.done) return set({ done: false, total: 60_000, left: 60_000, endAt: Date.now() + 60_000 }); // 時間到後「再 1 分鐘」
    if (s.endAt !== null) set({ endAt: s.endAt + 60_000, total: s.total + 60_000 });
    else set({ left: s.left + 60_000, total: s.total + 60_000 });
  },
  switchMode(m: TimerMode) {
    set({ mode: m, endAt: null, done: false, left: m === 'down' ? state.total : 0 });
  },
  dismiss() {
    set({ done: false, left: state.total });
  },
  /** 每隔一下檢查一次：倒數到 0 → done（全站只要一個地方呼叫，TimerLayer 負責） */
  check(now = Date.now()) {
    const s = state;
    if (s.mode === 'down' && s.endAt !== null && s.endAt <= now) {
      set({ endAt: null, left: 0, done: true, doneAt: now });
      return true;
    }
    return false;
  },
};

export function useTimer() {
  return useSyncExternalStore(subscribe, timer.get);
}

/** 在跑的時候每隔 ms 重畫一次，回傳現在時間 */
export function useNow(active: boolean, ms = 200) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const iv = window.setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(iv);
  }, [active, ms]);
  return now;
}

export const fmtDown = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
export const fmtUp = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${Math.floor((ms % 1000) / 100)}`;
};

// ───── 計時器畫面是不是正開著（開著就不用顯示角落的小膠囊） ─────
let onScreen = 0;
const screenListeners = new Set<() => void>();
const subScreen = (f: () => void) => {
  screenListeners.add(f);
  return () => void screenListeners.delete(f);
};
export function useTimerOnScreen() {
  useEffect(() => {
    onScreen++;
    screenListeners.forEach((f) => f());
    return () => {
      onScreen--;
      screenListeners.forEach((f) => f());
    };
  }, []);
}
export function useIsTimerOnScreen() {
  return useSyncExternalStore(subScreen, () => onScreen > 0);
}
