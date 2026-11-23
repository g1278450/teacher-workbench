import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ATTENDANCE_STATUSES,
  db,
  type Attendance as AttendanceRec,
  type AttendanceStatus,
  type ClassInfo,
  type LeavePeriod,
  type Student,
} from '../db';
import { DateNav, Empty, NameBadge, StatRow, Tabs, pct } from '../components/ui';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { isWeekend, monthStart, schoolDays, shortDate, todayStr } from '../lib/date';
import { attendanceRate, ROLL_MODULE } from '../lib/stats';
import { celebrate } from '../fx/Celebrate';

const STATUS_STYLE: Record<AttendanceStatus, string> = {
  出席: 'bg-emerald-50 text-emerald-700 border-emerald-300',
  遲到: 'bg-amber-50 text-amber-700 border-amber-300',
  早退: 'bg-amber-50 text-amber-700 border-amber-300',
  病假: 'bg-sky-50 text-sky-700 border-sky-300',
  事假: 'bg-sky-50 text-sky-700 border-sky-300',
  公假: 'bg-violet-50 text-violet-700 border-violet-300',
  曠課: 'bg-red-50 text-red-700 border-red-300',
};
const NEEDS_DETAIL: AttendanceStatus[] = ['遲到', '早退', '病假', '事假', '公假', '曠課'];
const LEAVE_TYPES: AttendanceStatus[] = ['病假', '事假', '公假', '曠課'];

type Tab = 'roll' | 'records' | 'stats';

export function Attendance({ cls }: { cls: ClassInfo }) {
  const [tab, setTab] = useState<Tab>('roll');
  const [leaveOpen, setLeaveOpen] = useState(false);
  const students = useLiveQuery(() => db.students.where('classId').equals(cls.id!).sortBy('seatNo'), [cls.id]) ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">考勤請假</h1>
          <p className="page-sub">預設全班出席，只要點有狀況的人。請假可以事先登記，點名時會自動帶入。</p>
        </div>
        <div className="flex items-center gap-3">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { v: 'roll', label: '點名' },
              { v: 'records', label: '請假與缺勤紀錄' },
              { v: 'stats', label: '月統計' },
            ]}
          />
          <button className="btn-primary" disabled={!students.length} onClick={() => setLeaveOpen(true)}>
            ＋ 請假登記
          </button>
        </div>
      </div>

      {!students.length ? (
        <div className="card">
          <Empty>先到「班級名單」加入學生</Empty>
        </div>
      ) : tab === 'roll' ? (
        <RollCall cls={cls} students={students} />
      ) : tab === 'records' ? (
        <Records cls={cls} students={students} />
      ) : (
        <MonthStats cls={cls} students={students} />
      )}

      {leaveOpen && <LeaveModal cls={cls} students={students} onClose={() => setLeaveOpen(false)} />}
    </div>
  );
}

// ───────── 點名 ─────────

function RollCall({ cls, students }: { cls: ClassInfo; students: Student[] }) {
  const toast = useToast();
  const [date, setDate] = useState(todayStr());
  const records = useLiveQuery(() => db.attendance.where('[classId+date]').equals([cls.id!, date]).toArray(), [cls.id, date]) ?? [];
  const rolled =
    useLiveQuery(
      () => db.ledger.where('[classId+module]').equals([cls.id!, ROLL_MODULE]).filter((e) => e.date === date).count(),
      [cls.id, date],
    ) ?? 0;
  const byStudent = new Map(records.map((r) => [r.studentId, r]));

  const markRolled = async () => {
    if (rolled) return;
    await db.ledger.add({ classId: cls.id!, module: ROLL_MODULE, date, data: {}, createdAt: Date.now() });
  };

  const setStatus = async (s: Student, status: AttendanceStatus) => {
    const rec = byStudent.get(s.id!);
    if (status === '出席') {
      if (rec) await db.attendance.delete(rec.id!);
    } else if (rec) {
      await db.attendance.update(rec.id!, { status });
    } else {
      await db.attendance.add({ classId: cls.id!, studentId: s.id!, date, status, period: '全天', note: '' });
    }
    await markRolled();
  };

  const updateRec = (rec: AttendanceRec, changes: Partial<AttendanceRec>) => db.attendance.update(rec.id!, changes);

  const unroll = async () => {
    await db.ledger.where('[classId+module]').equals([cls.id!, ROLL_MODULE]).filter((e) => e.date === date).delete();
    toast('已取消這天的點名（請假紀錄保留）');
  };

  const count = (st: AttendanceStatus) => records.filter((r) => r.status === st).length;
  const leave = count('病假') + count('事假') + count('公假');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <DateNav value={date} onChange={setDate} />
        {isWeekend(date) && <span className="chip bg-paper text-muted">週末</span>}
        {rolled ? (
          <span className="chip bg-emerald-50 text-emerald-700">✓ 已完成點名</span>
        ) : (
          <span className="chip bg-brand-soft">尚未點名</span>
        )}
        <div className="ml-auto flex gap-2">
          {rolled ? (
            <button className="text-xs text-muted underline-offset-2 hover:underline" onClick={unroll}>
              取消這天的點名
            </button>
          ) : (
            <button
              className="btn-primary"
              onClick={async () => {
                await markRolled();
                const present = students.length - leave - count('曠課');
                toast(`點名完成：實到 ${present} 人`);
                if (present === students.length) celebrate({ kind: 'stamp', text: '到齊', sub: `${present} 人全到` });
                else celebrate({ kind: 'stamp', text: '點名', sub: `實到 ${present} 人`, tone: 'green' });
              }}
            >
              ✓ 其餘全部出席，完成點名
            </button>
          )}
        </div>
      </div>

      <StatRow
        items={[
          { label: '應到', value: students.length },
          { label: '實到', value: students.length - leave - count('曠課'), tone: 'good' },
          { label: '請假', value: leave, sub: `病 ${count('病假')}・事 ${count('事假')}・公 ${count('公假')}` },
          { label: '遲到／早退', value: `${count('遲到')}／${count('早退')}` },
          { label: '曠課', value: count('曠課'), tone: count('曠課') ? 'danger' : undefined },
        ]}
      />

      <div className="card divide-y divide-line/60 p-0">
        {students.map((s) => {
          const rec = byStudent.get(s.id!);
          const status = rec?.status ?? '出席';
          return (
            <div key={s.id} className={`flex flex-wrap items-center gap-3 px-5 py-2 ${rec ? 'bg-brand-soft/20' : ''}`}>
              <span className="w-6 text-right text-xs tabular-nums text-muted">{s.seatNo}</span>
              <NameBadge name={s.name} />
              <span className="w-20 font-medium">{s.name}</span>
              <div className="flex gap-1">
                {ATTENDANCE_STATUSES.map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatus(s, st)}
                    className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                      status === st ? STATUS_STYLE[st] + ' font-bold' : 'border-line text-muted hover:border-ink/40'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              {rec && NEEDS_DETAIL.includes(rec.status) && (
                <div className="flex flex-1 items-center gap-2">
                  {LEAVE_TYPES.includes(rec.status) && (
                    <select
                      className="input w-20 py-1 text-xs"
                      value={rec.period ?? '全天'}
                      onChange={(e) => updateRec(rec, { period: e.target.value as LeavePeriod })}
                    >
                      <option>全天</option>
                      <option>上午</option>
                      <option>下午</option>
                    </select>
                  )}
                  <input
                    className="input py-1 text-xs"
                    placeholder="事由（選填）"
                    defaultValue={rec.note}
                    key={rec.id}
                    onBlur={(e) => e.target.value !== rec.note && updateRec(rec, { note: e.target.value })}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ───────── 紀錄 ─────────

function Records({ cls, students }: { cls: ClassInfo; students: Student[] }) {
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [filter, setFilter] = useState<AttendanceStatus | 'all'>('all');
  const records =
    useLiveQuery(
      () =>
        db.attendance
          .where('classId')
          .equals(cls.id!)
          .filter((r) => r.date.startsWith(month))
          .toArray(),
      [cls.id, month],
    ) ?? [];
  const nameOf = new Map(students.map((s) => [s.id!, s]));
  const shown = records
    .filter((r) => filter === 'all' || r.status === filter)
    .sort((a, b) => b.date.localeCompare(a.date) || (nameOf.get(a.studentId)?.seatNo ?? 0) - (nameOf.get(b.studentId)?.seatNo ?? 0));

  return (
    <div className="card space-y-4 p-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
        <input type="month" className="input w-40" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        <div className="flex flex-wrap gap-1.5">
          <button className="filter-btn" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
            全部 {records.length}
          </button>
          {ATTENDANCE_STATUSES.filter((s) => s !== '出席').map((st) => (
            <button key={st} className="filter-btn" aria-pressed={filter === st} onClick={() => setFilter(st)}>
              {st} {records.filter((r) => r.status === st).length}
            </button>
          ))}
        </div>
      </div>
      {!shown.length ? (
        <Empty>這個月沒有請假或缺勤紀錄</Empty>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr className="border-b border-line">
              <th className="px-5 py-2">日期</th>
              <th>學生</th>
              <th>狀態</th>
              <th>時段</th>
              <th>事由</th>
              <th className="w-28"></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const s = nameOf.get(r.studentId);
              return (
                <tr key={r.id} className="group border-b border-line/60 last:border-0">
                  <td className="px-5 py-2 tabular-nums">{shortDate(r.date)}</td>
                  <td>
                    <span className="text-muted">{s?.seatNo}</span> {s?.name ?? '（已刪除）'}
                  </td>
                  <td>
                    <span className={`chip border ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                  </td>
                  <td className="text-muted">{LEAVE_TYPES.includes(r.status) ? r.period ?? '全天' : ''}</td>
                  <td className="text-muted">{r.note}</td>
                  <td className="pr-5 text-right">
                    <button
                      className="text-xs text-muted opacity-0 underline-offset-2 transition hover:underline group-hover:opacity-100"
                      onClick={() => db.attendance.delete(r.id!)}
                    >
                      改回出席
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ───────── 月統計 ─────────

function MonthStats({ cls, students }: { cls: ClassInfo; students: Student[] }) {
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const data = useLiveQuery(async () => {
    const records = await db.attendance
      .where('classId')
      .equals(cls.id!)
      .filter((r) => r.date.startsWith(month))
      .toArray();
    const rolled = await db.ledger
      .where('[classId+module]')
      .equals([cls.id!, ROLL_MODULE])
      .filter((e) => e.date.startsWith(month))
      .toArray();
    return { records, rolled: rolled.map((e) => e.date) };
  }, [cls.id, month]);

  const rows = useMemo(() => {
    if (!data) return [];
    return students.map((s) => {
      const mine = data.records.filter((r) => r.studentId === s.id);
      const c = (st: AttendanceStatus) => mine.filter((r) => r.status === st).length;
      return { s, 病假: c('病假'), 事假: c('事假'), 公假: c('公假'), 遲到: c('遲到'), 早退: c('早退'), 曠課: c('曠課'), total: mine.length };
    });
  }, [data, students]);

  if (!data) return null;
  const rate = attendanceRate(data.records, data.rolled, students.length);
  const full = students.length * new Set(data.rolled).size;
  const perfect = rows.filter((r) => !r.病假 && !r.事假 && !r.曠課).length;
  const cols = ['病假', '事假', '公假', '遲到', '早退', '曠課'] as const;
  const monthDays = schoolDays(monthStart(month + '-01'), month === todayStr().slice(0, 7) ? todayStr() : endOfMonth(month)).length;

  return (
    <div className="space-y-4">
      <input type="month" className="input w-40" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
      <StatRow
        items={[
          { label: '出勤率', value: rate ? pct(rate.rate * full, full) : '—', sub: `已點名 ${new Set(data.rolled).size} / ${monthDays} 個上課日` },
          { label: '請假人次', value: rows.reduce((s, r) => s + r.病假 + r.事假 + r.公假, 0) },
          { label: '病假比例', value: pct(rows.reduce((s, r) => s + r.病假, 0), rows.reduce((s, r) => s + r.病假 + r.事假 + r.公假, 0)) },
          { label: '全勤', value: `${perfect} 人`, tone: 'good' },
        ]}
      />
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr className="border-b border-line">
              <th className="px-5 py-2">座號</th>
              <th>姓名</th>
              {cols.map((c) => (
                <th key={c} className="text-center">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.s.id} className="border-b border-line/60 last:border-0">
                <td className="px-5 py-1.5 tabular-nums text-muted">{r.s.seatNo}</td>
                <td className="font-medium">
                  {r.s.name}
                  {!r.total && <span className="chip ml-2 bg-emerald-50 text-emerald-700">全勤</span>}
                </td>
                {cols.map((c) => (
                  <td key={c} className={`text-center tabular-nums ${r[c] ? (c === '曠課' ? 'font-bold text-danger' : '') : 'text-line'}`}>
                    {r[c] || '·'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function endOfMonth(month: string) {
  const [y, m] = month.split('-').map(Number);
  return todayStr(new Date(y, m, 0));
}

// ───────── 請假登記 ─────────

function LeaveModal({ cls, students, onClose }: { cls: ClassInfo; students: Student[]; onClose: () => void }) {
  const toast = useToast();
  const [studentId, setStudentId] = useState<number>(students[0]?.id ?? 0);
  const [status, setStatus] = useState<AttendanceStatus>('病假');
  const [from, setFrom] = useState(todayStr());
  const [to, setTo] = useState(todayStr());
  const [period, setPeriod] = useState<LeavePeriod>('全天');
  const [note, setNote] = useState('');
  const days = from && to && from <= to ? schoolDays(from, to) : [];
  const multi = from !== to;

  const save = async () => {
    await db.transaction('rw', db.attendance, async () => {
      for (const date of days) {
        const existing = await db.attendance.where('[classId+date]').equals([cls.id!, date]).filter((r) => r.studentId === studentId).first();
        const rec = { status, period: multi ? '全天' : period, note } as const;
        if (existing) await db.attendance.update(existing.id!, rec);
        else await db.attendance.add({ classId: cls.id!, studentId, date, ...rec });
      }
    });
    const s = students.find((x) => x.id === studentId);
    toast(`已登記 ${s?.name} ${status} ${days.length} 天`);
    onClose();
  };

  return (
    <Modal
      title="請假登記"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" disabled={!days.length || !studentId} onClick={save}>
            登記 {days.length} 天
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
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
        <div>
          <label className="label">假別</label>
          <div className="flex gap-1">
            {LEAVE_TYPES.map((t) => (
              <button
                key={t}
                className={`flex-1 rounded-lg border px-2 py-1.5 text-sm ${status === t ? STATUS_STYLE[t] + ' font-bold' : 'border-line text-muted'}`}
                onClick={() => setStatus(t)}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="label">從</label>
          <input
            className="input"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              if (e.target.value > to) setTo(e.target.value);
            }}
          />
        </div>
        <div>
          <label className="label">到</label>
          <input className="input" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </div>
        {!multi && (
          <div className="col-span-2">
            <label className="label">時段</label>
            <div className="seg">
              {(['全天', '上午', '下午'] as LeavePeriod[]).map((p) => (
                <button key={p} aria-pressed={period === p} onClick={() => setPeriod(p)}>
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="col-span-2">
          <label className="label">事由</label>
          <input className="input" placeholder="例：發燒看醫生" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
      <p className="mt-3 text-xs text-muted">
        {days.length ? `共 ${days.length} 個上課日（已略過週末）。已經有紀錄的日子會被覆蓋。` : '日期範圍內沒有上課日'}
      </p>
    </Modal>
  );
}
