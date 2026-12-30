// 課堂工具箱（v0.14.0）：抽籤、計時器、噪音計、隨機分組、倒數煙火（v0.15.1），都可以全螢幕投影
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo } from '../db';
import { Empty } from '../components/ui';
import { awayToday } from '../lib/classtools';
import { Stage } from './tools/Stage';
import { Lottery } from './tools/Lottery';
import { Timer } from './tools/Timer';
import { Noise } from './tools/Noise';
import { Groups } from './tools/Groups';
import { Countdown } from './tools/Countdown';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { OPEN_TOOL_EVT } from '../fx/TimerLayer';

type Tool = 'lottery' | 'timer' | 'noise' | 'groups' | 'countdown';
// 每個工具有自己的顏色（v0.15.8）：卡片、選中的框、工具畫面的淡淡漸層
const TOOLS: { v: Tool; icon: string; name: string; tip: string; on: string; tone: string }[] = [
  { v: 'lottery', icon: '🎯', name: '抽籤', tip: '抽人、抽一排、自訂清單', on: 'border-amber-400 bg-amber-50 ring-amber-200', tone: 'linear-gradient(160deg,#fff7e6 0%,#ffffff 55%)' },
  { v: 'timer', icon: '⏱', name: '計時器', tip: '倒數／碼錶，換頁不會停', on: 'border-sky-400 bg-sky-50 ring-sky-200', tone: 'linear-gradient(160deg,#e8f6ff 0%,#ffffff 55%)' },
  { v: 'noise', icon: '🔊', name: '噪音計', tip: '看教室有多吵', on: 'border-emerald-400 bg-emerald-50 ring-emerald-200', tone: 'linear-gradient(160deg,#e9fbf2 0%,#ffffff 55%)' },
  { v: 'groups', icon: '👥', name: '隨機分組', tip: '一鍵分好組', on: 'border-violet-400 bg-violet-50 ring-violet-200', tone: 'linear-gradient(160deg,#f3efff 0%,#ffffff 55%)' },
  { v: 'countdown', icon: '🎆', name: '倒數煙火', tip: '數到 0 放煙火', on: 'border-indigo-400 bg-indigo-50 ring-indigo-200', tone: 'linear-gradient(160deg,#eef0ff 0%,#ffffff 55%)' },
];
const TOOL_KEY = 'twb-tool';

export function Tools({ cls }: { cls: ClassInfo }) {
  const [tool, setTool] = useState<Tool>(() => {
    const v = localStorage.getItem(TOOL_KEY);
    return TOOLS.some((t) => t.v === v) ? (v as Tool) : 'lottery';
  });
  const [big, setBig] = useState(false);
  const students = useLiveQuery(() => db.students.where('classId').equals(cls.id!).sortBy('seatNo'), [cls.id]);
  const away = useLiveQuery(() => awayToday(cls), [cls.id]);
  // 從角落的計時器小膠囊點回來
  useEffect(() => {
    const on = (e: Event) => {
      const t = (e as CustomEvent).detail as Tool;
      if (TOOLS.some((x) => x.v === t)) setTool(t);
    };
    window.addEventListener(OPEN_TOOL_EVT, on);
    return () => window.removeEventListener(OPEN_TOOL_EVT, on);
  }, []);
  if (!students || !away) return <div className="py-16 text-center text-muted">工具箱準備中…</div>;

  const pick = (t: Tool) => {
    setTool(t);
    localStorage.setItem(TOOL_KEY, t);
  };
  const needStudents = tool === 'lottery' || tool === 'groups';
  const cur = TOOLS.find((t) => t.v === tool) ?? TOOLS[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">課堂工具箱</h1>
          <p className="mt-1 text-sm text-muted">每個工具都可以按「全螢幕」投影給全班看。</p>
        </div>
        <button className="btn-primary" onClick={() => setBig(true)}>
          ⛶ 全螢幕
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {TOOLS.map((t) => {
          const on = t.v === tool;
          return (
            <button
              key={t.v}
              onClick={() => pick(t.v)}
              className={`group flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition ${
                on ? `${t.on} shadow-md ring-4` : 'border-line bg-card hover:-translate-y-0.5 hover:shadow-md'
              }`}
            >
              <span className={`text-3xl transition ${on ? 'scale-110' : 'grayscale-[30%] group-hover:scale-110'}`}>{t.icon}</span>
              <span className="min-w-0">
                <span className="block text-base font-black">{t.name}</span>
                <span className="block truncate text-xs text-muted">{t.tip}</span>
              </span>
            </button>
          );
        })}
      </div>

      <Stage big={big} tone={cur.tone} onClose={() => setBig(false)}>
        <ErrorBoundary key={tool} label={`「${cur.name}」`} compact>
        {needStudents && !students.length ? (
          <Empty>還沒有學生，先到「班級名單」新增。</Empty>
        ) : tool === 'lottery' ? (
          <Lottery cls={cls} students={students} away={away} big={big} />
        ) : tool === 'timer' ? (
          <Timer big={big} />
        ) : tool === 'countdown' ? (
          <Countdown big={big} />
        ) : tool === 'noise' ? (
          <Noise big={big} />
        ) : (
          <Groups cls={cls} students={students} away={away} big={big} />
        )}
        </ErrorBoundary>
      </Stage>
    </div>
  );
}
