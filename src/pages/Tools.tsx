// 課堂工具箱（v0.14.0）：抽籤、計時器、噪音計、隨機分組、倒數煙火（v0.15.1），都可以全螢幕投影
import { useState } from 'react';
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

type Tool = 'lottery' | 'timer' | 'noise' | 'groups' | 'countdown';
const TOOLS: { v: Tool; label: string; tip: string }[] = [
  { v: 'lottery', label: '🎯 抽籤', tip: '抽同學回答問題，請假的不會抽到' },
  { v: 'timer', label: '⏱ 計時器', tip: '倒數或碼錶，時間到會叮咚' },
  { v: 'noise', label: '🔊 噪音計', tip: '用麥克風看教室有多吵' },
  { v: 'groups', label: '👥 隨機分組', tip: '一鍵分組，可以設定誰跟誰不要同組' },
  { v: 'countdown', label: '🎆 倒數煙火', tip: '全班一起倒數，數到 0 放煙火；也可以真的倒數到跨年' },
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
          <p className="mt-1 text-sm text-muted">{cur.tip}。每個工具都可以按「全螢幕」投影給全班看。</p>
        </div>
        <button className="btn-primary" onClick={() => setBig(true)}>
          ⛶ 全螢幕
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {TOOLS.map((t) => (
          <button
            key={t.v}
            onClick={() => pick(t.v)}
            className={`rounded-full border px-5 py-2 text-base transition ${t.v === tool ? 'border-ink bg-ink text-white' : 'border-line bg-card hover:border-ink/40'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Stage big={big} onClose={() => setBig(false)}>
        <ErrorBoundary key={tool} label={`「${cur.label}」`} compact>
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
