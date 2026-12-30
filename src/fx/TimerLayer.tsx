// 計時器常駐層（v0.15.8）：
// ① 全站只有這裡在檢查「倒數到 0 了沒」，所以換到哪一頁都會準時響
// ② 計時器畫面沒開著時，右下角顯示小膠囊（剩幾分幾秒），點一下回到計時器
// ③ 時間到：跳出大大的「⏰ 時間到了！！」＋叮咚；全螢幕投影時也看得到（畫進全螢幕的元素裡）
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { chime } from '../lib/broadcast';
import { fmtDown, fmtUp, isRunning, timer, timerValue, useIsTimerOnScreen, useNow, useTimer } from '../lib/timerStore';

export const OPEN_TOOL_EVT = 'twb:open-tool';

function useFullscreenEl() {
  const [el, setEl] = useState<Element | null>(() => document.fullscreenElement);
  useEffect(() => {
    const on = () => setEl(document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  return el;
}

export function TimerLayer({ onOpenTimer }: { onOpenTimer: () => void }) {
  const s = useTimer();
  const running = isRunning(s);
  const onScreen = useIsTimerOnScreen();
  const now = useNow(running, 250);
  const fsEl = useFullscreenEl();

  // 檢查倒數到了沒（每 250 毫秒）
  useEffect(() => {
    if (!running || s.mode !== 'down') return;
    const iv = window.setInterval(() => timer.check(), 250);
    timer.check();
    return () => clearInterval(iv);
  }, [running, s.mode]);

  // 時間到：叮咚兩次，之後每 8 秒提醒一次（最多 3 輪），按「知道了」就停
  useEffect(() => {
    if (!s.done) return;
    let n = 0;
    const ring = () => void chime(1).then(() => chime(1));
    ring();
    const iv = window.setInterval(() => (++n >= 3 ? clearInterval(iv) : ring()), 8000);
    return () => clearInterval(iv);
  }, [s.done, s.doneAt]);

  const v = timerValue(s, now);
  const warn = s.mode === 'down' && v <= 60_000;
  const showChip = running && !onScreen && !s.done;

  const ui = (
    <>
      <AnimatePresence>
        {showChip && (
          <motion.div
            key="chip"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            className={`fixed bottom-6 left-1/2 z-[65] flex -translate-x-1/2 items-center gap-1 rounded-full border-2 bg-card py-1 pl-2 pr-1 shadow-xl ${
              v <= 10_000 && s.mode === 'down' ? 'animate-pulse border-red-400' : warn ? 'border-orange-300' : 'border-sky-300'
            }`}
          >
            <button className="flex items-center gap-2 rounded-full px-2 py-1 hover:bg-paper" onClick={onOpenTimer} title="回到計時器">
              <span className="text-xl">{s.mode === 'down' ? '⏳' : '⏱'}</span>
              <span className={`text-2xl font-black tabular-nums ${warn ? 'text-danger' : ''}`}>{s.mode === 'down' ? fmtDown(v) : fmtUp(v)}</span>
            </button>
            <button className="rounded-full px-2.5 py-1.5 text-sm hover:bg-paper" onClick={() => timer.pause()} title="暫停">
              ⏸
            </button>
            <button className="rounded-full px-2.5 py-1.5 text-sm text-muted hover:bg-paper" onClick={() => timer.reset()} title="結束計時">
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {s.done && (
          <motion.div
            key="done"
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-6 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              initial={{ scale: 0.5, rotate: -6 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', bounce: 0.55, duration: 0.6 }}
              className="w-full max-w-xl rounded-[2rem] border-4 border-red-300 bg-white p-10 text-center shadow-2xl"
            >
              <motion.div className="text-[7rem] leading-none" animate={{ rotate: [0, -14, 14, -10, 10, 0] }} transition={{ duration: 0.8, repeat: Infinity, repeatDelay: 0.6 }}>
                ⏰
              </motion.div>
              <div className="mt-4 text-6xl font-black text-danger">時間到了！！</div>
              <div className="mt-3 text-lg text-muted">{fmtDown(s.total)} 的倒數結束囉</div>
              <div className="mt-8 flex justify-center gap-3">
                <button className="btn-primary px-10 py-3 text-2xl" onClick={() => timer.dismiss()} autoFocus>
                  知道了
                </button>
                <button className="btn px-6 py-3 text-xl" onClick={() => timer.addMin()}>
                  ＋ 再 1 分鐘
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
  return createPortal(ui, fsEl ?? document.body);
}
