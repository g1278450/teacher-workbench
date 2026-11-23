import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { classOptions, db, type ClassInfo, type LedgerEntry, type Student } from '../db';
import { DateNav, Empty, StatRow, Tabs } from '../components/ui';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { addDays, mondayOf, shortDate, todayStr } from '../lib/date';
import { celebrate } from '../fx/Celebrate';

export const DISCIPLINE_MODULE = 'discipline';

export interface ViolationData {
  type: string;
  detail: string;
  action: string;
  notifiedParent: boolean;
  deduct: number;
  pointId?: number;
}

export function Discipline({ cls }: { cls: ClassInfo }) {
  const [tab, setTab] = useState<'points' | 'violations'>('points');
  const students = useLiveQuery(() => db.students.where('classId').equals(cls.id!).sortBy('seatNo'), [cls.id]) ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">紀律與違紀</h1>
          <p className="page-sub">日常表現用積分快速加減；比較嚴重的事件記到違紀台帳，方便追蹤和跟家長說明。</p>
        </div>
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { v: 'points', label: '紀律積分' },
            { v: 'violations', label: '違紀台帳' },
          ]}
        />
      </div>
      {!students.length ? (
        <div className="card">
          <Empty>先到「班級名單」加入學生</Empty>
        </div>
      ) : tab === 'points' ? (
        <Points cls={cls} students={students} />
      ) : (
        <Violations cls={cls} students={students} />
      )}
    </div>
  );
}

// ───────── 積分 ─────────

function Points({ cls, students }: { cls: ClassInfo; students: Student[] }) {
  const toast = useToast();
  const reasons = classOptions(cls).pointReasons;
  const [date, setDate] = useState(todayStr());
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [custom, setCustom] = useState({ label: '', delta: 1 });

  const weekStart = mondayOf(date);
  const weekPoints =
    useLiveQuery(
      () =>
        db.points
          .where('[classId+date]')
          .between([cls.id!, weekStart], [cls.id!, addDays(weekStart, 6)], true, true)
          .toArray(),
      [cls.id, weekStart],
    ) ?? [];
  const dayPoints = weekPoints.filter((p) => p.date === date).sort((a, b) => b.id! - a.id!);
  const nameOf = new Map(students.map((s) => [s.id!, s]));
  const weekTotal = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of weekPoints) m.set(p.studentId, (m.get(p.studentId) ?? 0) + p.delta);
    return m;
  }, [weekPoints]);
  const groups = [...new Set(students.map((s) => s.groupNo).filter((g): g is number => !!g))].sort((a, b) => a - b);

  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const apply = async (label: string, delta: number) => {
    if (!selected.size) return toast('先點選要加減分的學生', 'error');
    if (!label.trim() || !delta) return;
    await db.points.bulkAdd([...selected].map((studentId) => ({ classId: cls.id!, studentId, date, delta, reason: label.trim() })));
    toast(`${selected.size} 人 ${label} ${delta > 0 ? '+' : ''}${delta}`);
    if (delta > 0) celebrate({ kind: 'stamp', text: '讚', sub: `${label} +${delta}` });
    setSelected(new Set());
  };

  const plus = weekPoints.filter((p) => p.delta > 0).reduce((s, p) => s + p.delta, 0);
  const minus = weekPoints.filter((p) => p.delta < 0).reduce((s, p) => s + p.delta, 0);
  const ranking = [...students].sort((a, b) => (weekTotal.get(b.id!) ?? 0) - (weekTotal.get(a.id!) ?? 0));
  const groupTotals = groups.map((g) => ({
    g,
    total: students.filter((s) => s.groupNo === g).reduce((sum, s) => sum + (weekTotal.get(s.id!) ?? 0), 0),
  }));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <DateNav value={date} onChange={setDate} />
        <span className="text-sm text-muted">
          本週（{shortDate(weekStart)} 起）加 <b className="text-emerald-600">+{plus}</b>、扣 <b className="text-danger">{minus}</b>，共 {weekPoints.length} 筆
        </span>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2 space-y-4">
          <div className="card">
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="font-bold">① 選學生</span>
              <span className="text-muted">已選 {selected.size} 人</span>
              <div className="ml-auto flex flex-wrap gap-1.5">
                <button className="filter-btn" onClick={() => setSelected(new Set(students.map((s) => s.id!)))}>
                  全班
                </button>
                {groups.map((g) => (
                  <button key={g} className="filter-btn" onClick={() => setSelected(new Set(students.filter((s) => s.groupNo === g).map((s) => s.id!)))}>
                    第 {g} 組
                  </button>
                ))}
                <button className="filter-btn" onClick={() => setSelected(new Set())}>
                  清除
                </button>
              </div>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {students.map((s) => {
                const on = selected.has(s.id!);
                const t = weekTotal.get(s.id!) ?? 0;
                return (
                  <button
                    key={s.id}
                    onClick={() => toggle(s.id!)}
                    className={`flex items-center justify-between rounded-lg border px-2 py-1.5 text-left text-sm transition ${
                      on ? 'border-ink bg-ink text-white' : 'border-line hover:border-ink/40'
                    }`}
                  >
                    <span className="truncate">
                      <span className={`mr-1 text-xs ${on ? 'text-white/60' : 'text-muted'}`}>{s.seatNo}</span>
                      {s.name}
                    </span>
                    {t !== 0 && <span className={`text-xs tabular-nums ${on ? '' : t > 0 ? 'text-emerald-600' : 'text-danger'}`}>{t > 0 ? `+${t}` : t}</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="card">
            <div className="mb-3 text-sm font-bold">② 點原因，馬上記錄</div>
            <div className="flex flex-wrap gap-1.5">
              {reasons.map((r) => (
                <button
                  key={r.label + r.delta}
                  onClick={() => apply(r.label, r.delta)}
                  className={`rounded-full border px-3 py-1 text-sm transition hover:brightness-95 ${
                    r.delta > 0 ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-red-300 bg-red-50 text-red-700'
                  }`}
                >
                  {r.label} {r.delta > 0 ? `+${r.delta}` : r.delta}
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
              <input className="input max-w-xs" placeholder="其他原因" value={custom.label} onChange={(e) => setCustom({ ...custom, label: e.target.value })} />
              <input
                className="input w-20"
                type="number"
                value={custom.delta}
                onChange={(e) => setCustom({ ...custom, delta: Number(e.target.value) })}
                aria-label="分數"
              />
              <button className="btn" disabled={!custom.label.trim() || !custom.delta} onClick={() => apply(custom.label, custom.delta)}>
                記錄
              </button>
              <span className="text-xs text-muted">常用原因可以到「設定與資料」修改</span>
            </div>
          </div>

          <div className="card p-0">
            <div className="border-b border-line px-5 py-3 text-sm font-bold">{shortDate(date)} 的紀錄</div>
            {!dayPoints.length ? (
              <Empty>這天還沒有積分紀錄</Empty>
            ) : (
              <ul className="divide-y divide-line/60 text-sm">
                {dayPoints.map((p) => (
                  <li key={p.id} className="group flex items-center gap-3 px-5 py-2">
                    <span className="w-24">{nameOf.get(p.studentId)?.name ?? '（已刪除）'}</span>
                    <span className="flex-1 text-muted">{p.reason}</span>
                    <span className={`font-bold tabular-nums ${p.delta > 0 ? 'text-emerald-600' : 'text-danger'}`}>{p.delta > 0 ? `+${p.delta}` : p.delta}</span>
                    <button className="text-xs text-muted opacity-0 hover:text-danger group-hover:opacity-100" onClick={() => db.points.delete(p.id!)}>
                      撤銷
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {groupTotals.length > 0 && (
            <div className="card">
              <div className="mb-3 text-sm font-bold">本週小組積分</div>
              <ul className="space-y-1.5 text-sm">
                {[...groupTotals]
                  .sort((a, b) => b.total - a.total)
                  .map((g, i) => (
                    <li key={g.g} className="flex items-center justify-between">
                      <span>
                        {i === 0 && g.total > 0 ? '🏆 ' : ''}第 {g.g} 組
                      </span>
                      <span className="font-bold tabular-nums">{g.total}</span>
                    </li>
                  ))}
              </ul>
            </div>
          )}
          <div className="card">
            <div className="mb-3 text-sm font-bold">本週個人排行</div>
            <RankList title="表現最好" list={ranking.slice(0, 5).filter((s) => (weekTotal.get(s.id!) ?? 0) > 0)} totals={weekTotal} />
            <div className="h-3" />
            <RankList
              title="需要提醒"
              list={[...ranking]
                .reverse()
                .slice(0, 5)
                .filter((s) => (weekTotal.get(s.id!) ?? 0) < 0)}
              totals={weekTotal}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function RankList({ title, list, totals }: { title: string; list: Student[]; totals: Map<number, number> }) {
  return (
    <div>
      <div className="mb-1 text-xs text-muted">{title}</div>
      {!list.length ? (
        <p className="text-xs text-muted/70">—</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {list.map((s) => {
            const t = totals.get(s.id!) ?? 0;
            return (
              <li key={s.id} className="flex justify-between">
                <span>{s.name}</span>
                <span className={`tabular-nums ${t > 0 ? 'text-emerald-600' : 'text-danger'}`}>{t > 0 ? `+${t}` : t}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ───────── 違紀台帳 ─────────

type VEntry = LedgerEntry & { data: ViolationData };

function Violations({ cls, students }: { cls: ClassInfo; students: Student[] }) {
  const toast = useToast();
  const types = classOptions(cls).violationTypes;
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [fType, setFType] = useState<string | 'all'>('all');
  const [editing, setEditing] = useState<VEntry | 'new' | null>(null);
  const all = (useLiveQuery(() => db.ledger.where('[classId+module]').equals([cls.id!, DISCIPLINE_MODULE]).toArray(), [cls.id]) ?? []) as VEntry[];
  const nameOf = new Map(students.map((s) => [s.id!, s]));

  const inMonth = all.filter((e) => e.date.startsWith(month));
  const shown = inMonth.filter((e) => fType === 'all' || e.data.type === fType).sort((a, b) => b.date.localeCompare(a.date) || b.id! - a.id!);
  const weekStart = mondayOf(todayStr());
  const usedTypes = [...new Set(inMonth.map((e) => e.data.type))];

  const remove = async (e: VEntry) => {
    await db.transaction('rw', db.ledger, db.points, async () => {
      if (e.data.pointId) await db.points.delete(e.data.pointId);
      await db.ledger.delete(e.id!);
    });
    toast('已刪除');
  };

  return (
    <div className="space-y-4">
      <StatRow
        items={[
          { label: '本週違紀', value: `${all.filter((e) => e.date >= weekStart).length} 筆` },
          { label: '本月違紀', value: `${inMonth.length} 筆`, sub: `涉及 ${new Set(inMonth.map((e) => e.studentId)).size} 人` },
          { label: '已通知家長', value: `${inMonth.filter((e) => e.data.notifiedParent).length} 筆` },
          { label: '累計', value: `${all.length} 筆` },
        ]}
      />
      <div className="card p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
          <input type="month" className="input w-40" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          <div className="flex flex-wrap gap-1.5">
            <button className="filter-btn" aria-pressed={fType === 'all'} onClick={() => setFType('all')}>
              全部 {inMonth.length}
            </button>
            {usedTypes.map((t) => (
              <button key={t} className="filter-btn" aria-pressed={fType === t} onClick={() => setFType(t)}>
                {t} {inMonth.filter((e) => e.data.type === t).length}
              </button>
            ))}
          </div>
          <button className="btn-primary ml-auto" onClick={() => setEditing('new')}>
            ＋ 記錄違紀
          </button>
        </div>
        {!shown.length ? (
          <Empty>這個月沒有違紀紀錄</Empty>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-line">
                <th className="px-5 py-2">日期</th>
                <th>學生</th>
                <th>類型</th>
                <th className="w-1/3">經過</th>
                <th>處理方式</th>
                <th className="text-center">通知家長</th>
                <th className="text-center">扣分</th>
                <th className="w-24"></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e) => (
                <tr key={e.id} className="group border-b border-line/60 align-top last:border-0">
                  <td className="px-5 py-2 tabular-nums">{shortDate(e.date)}</td>
                  <td className="font-medium">{nameOf.get(e.studentId!)?.name ?? '（已刪除）'}</td>
                  <td>
                    <span className="chip bg-red-50 text-red-700">{e.data.type}</span>
                  </td>
                  <td className="whitespace-pre-wrap text-muted">{e.data.detail}</td>
                  <td className="text-muted">{e.data.action}</td>
                  <td className="text-center">{e.data.notifiedParent ? '✓' : ''}</td>
                  <td className="text-center tabular-nums text-danger">{e.data.deduct ? `-${e.data.deduct}` : ''}</td>
                  <td className="pr-5 text-right opacity-0 transition group-hover:opacity-100">
                    <button className="mr-3 text-xs underline-offset-2 hover:underline" onClick={() => setEditing(e)}>
                      編輯
                    </button>
                    <button className="text-xs text-danger underline-offset-2 hover:underline" onClick={() => remove(e)}>
                      刪除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {editing && <ViolationModal cls={cls} students={students} types={types} entry={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ViolationModal({
  cls,
  students,
  types,
  entry,
  onClose,
}: {
  cls: ClassInfo;
  students: Student[];
  types: string[];
  entry: VEntry | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const [date, setDate] = useState(entry?.date ?? todayStr());
  const [studentId, setStudentId] = useState(entry?.studentId ?? students[0]?.id ?? 0);
  const [d, setD] = useState<ViolationData>(
    entry?.data ?? { type: types[0] ?? '其他', detail: '', action: '', notifiedParent: false, deduct: 0 },
  );
  const set = <K extends keyof ViolationData>(k: K, v: ViolationData[K]) => setD({ ...d, [k]: v });

  const save = async () => {
    await db.transaction('rw', db.ledger, db.points, async () => {
      let pointId = d.pointId;
      const reason = `違紀：${d.type}`;
      if (d.deduct > 0) {
        const p = { classId: cls.id!, studentId, date, delta: -d.deduct, reason };
        if (pointId && (await db.points.get(pointId))) await db.points.update(pointId, p);
        else pointId = await db.points.add(p);
      } else if (pointId) {
        await db.points.delete(pointId);
        pointId = undefined;
      }
      const data = { ...d, pointId };
      if (entry) await db.ledger.update(entry.id!, { date, studentId, data });
      else await db.ledger.add({ classId: cls.id!, module: DISCIPLINE_MODULE, date, studentId, data, createdAt: Date.now() });
    });
    toast(entry ? '已更新' : '已記錄');
    onClose();
  };

  return (
    <Modal
      title={entry ? '編輯違紀紀錄' : '記錄違紀'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" disabled={!studentId} onClick={save}>
            儲存
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">日期</label>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label className="label">學生</label>
          <select className="input" value={studentId} onChange={(e) => setStudentId(Number(e.target.value))}>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.seatNo} {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className="label">類型</label>
          <div className="flex flex-wrap gap-1.5">
            {[...new Set([...types, d.type])].map((t) => (
              <button key={t} className="filter-btn" aria-pressed={d.type === t} onClick={() => set('type', t)}>
                {t}
              </button>
            ))}
          </div>
        </div>
        <div className="col-span-2">
          <label className="label">經過</label>
          <textarea className="input" rows={3} placeholder="時間、地點、發生了什麼事" value={d.detail} onChange={(e) => set('detail', e.target.value)} />
        </div>
        <div className="col-span-2">
          <label className="label">處理方式</label>
          <input className="input" placeholder="例：個別談話、寫反省單、聯絡家長" value={d.action} onChange={(e) => set('action', e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={d.notifiedParent} onChange={(e) => set('notifiedParent', e.target.checked)} />
          已通知家長
        </label>
        <div className="flex items-center gap-2 text-sm">
          <span>同時扣分</span>
          <input className="input w-20" type="number" min={0} value={d.deduct} onChange={(e) => set('deduct', Math.max(0, Number(e.target.value)))} />
          <span className="text-xs text-muted">0 表示不扣</span>
        </div>
      </div>
    </Modal>
  );
}
