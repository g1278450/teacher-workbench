import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ClassInfo, Student } from '../../db';
import { useToast } from '../../components/Toast';
import { todayStr } from '../../lib/date';
import { loadTools, makeGroups, saveTools, type GroupBy, type ToolsData } from '../../lib/classtools';

const GROUP_COLORS = ['bg-amber-100', 'bg-sky-100', 'bg-pink-100', 'bg-emerald-100', 'bg-orange-100', 'bg-violet-100', 'bg-cyan-100', 'bg-rose-100'];

export function Groups({ cls, students, away, big }: { cls: ClassInfo; students: Student[]; away: Set<number>; big: boolean }) {
  const toast = useToast();
  const tools = useLiveQuery(() => loadTools(cls), [cls.id]);
  const [by, setBy] = useState<GroupBy>('count');
  const [n, setN] = useState(6);
  const [skipAway, setSkipAway] = useState(true);
  const [groups, setGroups] = useState<number[][] | null>(null);
  const [conflicts, setConflicts] = useState(0);
  const [showAvoid, setShowAvoid] = useState(false);
  const [pair, setPair] = useState<[string, string]>(['', '']);

  if (!tools) return null;
  const data = tools.data;
  const save = (next: ToolsData) => saveTools(cls, tools.id, next);
  const byId = new Map(students.map((s) => [s.id!, s]));
  const pool = skipAway ? students.filter((s) => !away.has(s.id!)) : students;
  const shownGroups = groups ?? data.lastGroups?.groups ?? null;
  const isLast = !groups && !!data.lastGroups;

  const run = () => {
    if (pool.length < 2) return toast('人數太少，沒辦法分組', 'error');
    const r = makeGroups(pool, by, n, data.avoid);
    setGroups(r.groups);
    setConflicts(r.conflicts);
    if (r.conflicts) toast(`有 ${r.conflicts} 對「不要同組」沒辦法完全分開，可以再分一次或調整組數`, 'error');
  };
  const keep = async () => {
    if (!groups) return;
    await save({ ...data, lastGroups: { date: todayStr(), groups } });
    toast('存好了，下次打開會先顯示這次的分組');
  };
  const addPair = () => {
    const a = Number(pair[0]);
    const b = Number(pair[1]);
    if (!a || !b || a === b) return;
    if (data.avoid.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) return toast('這兩位已經在名單裡了', 'error');
    void save({ ...data, avoid: [...data.avoid, [a, b]] });
    setPair(['', '']);
  };

  return (
    <div className="space-y-5">
      {!big && (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <div className="seg">
              <button aria-pressed={by === 'count'} onClick={() => setBy('count')}>
                分成幾組
              </button>
              <button aria-pressed={by === 'size'} onClick={() => setBy('size')}>
                每組幾人
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button className="btn px-3 py-1" onClick={() => setN((x) => Math.max(by === 'count' ? 2 : 2, x - 1))}>
                −
              </button>
              <span className="w-16 text-center text-base font-bold tabular-nums">
                {n} {by === 'count' ? '組' : '人'}
              </span>
              <button className="btn px-3 py-1" onClick={() => setN((x) => Math.min(20, x + 1))}>
                ＋
              </button>
            </div>
            {away.size > 0 && (
              <label className="flex cursor-pointer items-center gap-1.5">
                <input type="checkbox" checked={skipAway} onChange={(e) => setSkipAway(e.target.checked)} />
                請假的 {away.size} 人不分
              </label>
            )}
            <button className="text-muted underline-offset-2 hover:text-ink hover:underline" onClick={() => setShowAvoid((v) => !v)}>
              🚫 不要同組（{data.avoid.length}）
            </button>
          </div>

          {showAvoid && (
            <div className="space-y-2 rounded-xl border border-line bg-paper/60 p-3 text-sm">
              <div className="text-xs text-muted">設定哪兩位同學不要分在同一組（例如常吵架、太愛聊天）。這份名單會跟著班級資料雲端同步。</div>
              <div className="flex flex-wrap items-center gap-2">
                {[0, 1].map((k) => (
                  <select
                    key={k}
                    className="input w-36 py-1"
                    value={pair[k]}
                    onChange={(e) => setPair((p) => (k ? [p[0], e.target.value] : [e.target.value, p[1]]))}
                  >
                    <option value="">選同學</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.seatNo} {s.name}
                      </option>
                    ))}
                  </select>
                ))}
                <button className="btn py-1" disabled={!pair[0] || !pair[1] || pair[0] === pair[1]} onClick={addPair}>
                  ＋ 加入
                </button>
              </div>
              {data.avoid.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {data.avoid.map(([a, b], i) => (
                    <span key={i} className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1">
                      {byId.get(a)?.name ?? '（已刪除）'} ✕ {byId.get(b)?.name ?? '（已刪除）'}
                      <button
                        className="ml-1 text-muted hover:text-danger"
                        onClick={() => save({ ...data, avoid: data.avoid.filter((_, j) => j !== i) })}
                        aria-label="移除"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button className={`btn-primary ${big ? 'px-8 py-3 text-2xl' : 'px-6 py-2 text-lg'}`} onClick={run}>
          🎲 {shownGroups ? '再分一次' : '開始分組'}
        </button>
        {groups && !big && (
          <button className="btn" onClick={keep}>
            💾 存成這次的分組
          </button>
        )}
        {isLast && <span className="text-sm text-muted">上次存的分組（{data.lastGroups!.date}）</span>}
        {groups && conflicts > 0 && <span className="text-sm text-danger">⚠ 還有 {conflicts} 對不要同組的分在一起</span>}
      </div>

      {shownGroups ? (
        <div className={`grid gap-4 ${big ? 'grid-cols-[repeat(auto-fill,minmax(16rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]'}`}>
          {shownGroups.map((g, i) => (
            <div key={i} className={`rounded-2xl p-4 ${GROUP_COLORS[i % GROUP_COLORS.length]} animate-[pop_0.35s_ease-out]`}>
              <div className={`mb-2 font-black ${big ? 'text-3xl' : 'text-lg'}`}>第 {i + 1} 組</div>
              <div className={`flex flex-wrap gap-x-3 gap-y-1 font-bold ${big ? 'text-3xl' : 'text-base'}`}>
                {g.map((id) => (
                  <span key={id}>{byId.get(id)?.name ?? '？'}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-muted">選好組數，按「開始分組」</p>
      )}
    </div>
  );
}
