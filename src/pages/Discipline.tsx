import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { classOptions, db, type ClassInfo, type LedgerEntry, type Student } from '../db';
import { Empty, StatRow, Tabs } from '../components/ui';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { mondayOf, shortDate, todayStr } from '../lib/date';
import { Honor } from './Honor';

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
          <p className="page-sub">日常表現用榮譽集點加印章、扣分、換獎勵；比較嚴重的事件記到違紀台帳，方便追蹤和跟家長說明。</p>
        </div>
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { v: 'points', label: '⭐ 榮譽集點' },
            { v: 'violations', label: '違紀台帳' },
          ]}
        />
      </div>
      {!students.length ? (
        <div className="card">
          <Empty>先到「班級名單」加入學生</Empty>
        </div>
      ) : tab === 'points' ? (
        <Honor cls={cls} students={students} />
      ) : (
        <Violations cls={cls} students={students} />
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
