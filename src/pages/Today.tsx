import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo, type Student } from '../db';
import { addDays, greeting, mondayOf, semesterWeek, todayStr, weekdayName } from '../lib/date';
import { attendanceRate, consecutiveMissing, homeworkSubmitRate, ROLL_MODULE } from '../lib/stats';
import { pct } from '../components/ui';
import type { PageKey } from '../nav';

type Watch = { s: Student; reasons: string[] };

export function Today({ cls, onNavigate }: { cls: ClassInfo; onNavigate: (p: PageKey) => void }) {
  const now = new Date();
  const today = todayStr(now);
  const week = semesterWeek(cls.startDate, now);
  const weekStart = mondayOf(today);
  const since14 = addDays(today, -14);

  const data = useLiveQuery(async () => {
    const id = cls.id!;
    const students = await db.students.where('classId').equals(id).sortBy('seatNo');
    const attendance = await db.attendance.where('[classId+date]').between([id, weekStart], [id, today], true, true).toArray();
    const rolled = (await db.ledger.where('[classId+module]').equals([id, ROLL_MODULE]).toArray()).map((e) => e.date);
    const homeworks = await db.homeworks.where('classId').equals(id).toArray();
    const hwRecords = await db.homeworkRecords.where('homeworkId').anyOf(homeworks.map((h) => h.id!)).toArray();
    const points = await db.points.where('[classId+date]').between([id, weekStart], [id, today], true, true).toArray();
    const contacts = await db.ledger
      .where('[classId+module]')
      .equals([id, 'parents'])
      .filter((e) => e.date >= addDays(today, -30) && e.date <= today)
      .count();
    const todaySchedule = await db.ledger
      .where('[classId+module]')
      .equals([id, 'schedule'])
      .filter((e) => e.date === today)
      .toArray();
    return { students, attendance, rolled, homeworks, hwRecords, points, contacts, todaySchedule };
  }, [cls.id, today]);

  if (!data) return null;
  const { students, attendance, rolled, homeworks, hwRecords, points, contacts, todaySchedule } = data;
  const pendingToday = todaySchedule.filter((e) => !e.data.done).sort((a, b) => String(a.data.time ?? '').localeCompare(String(b.data.time ?? '')));

  const att = attendanceRate(attendance, rolled.filter((d) => d >= weekStart && d <= today), students.length);
  const recentHwIds = new Set(homeworks.filter((h) => h.date >= since14).map((h) => h.id));
  const hw = homeworkSubmitRate(hwRecords.filter((r) => recentHwIds.has(r.homeworkId)));
  const plus = points.filter((p) => p.delta > 0).reduce((s, p) => s + p.delta, 0);
  const minus = points.filter((p) => p.delta < 0).reduce((s, p) => s + p.delta, 0);
  const rolledToday = rolled.includes(today);
  const todayRecs = attendance.filter((r) => r.date === today);

  // 值得關注：連續未交、本週曠課、本週積分偏低、有「需要關注」標籤
  const streak = consecutiveMissing(students, homeworks, hwRecords);
  const weekPts = new Map<number, number>();
  points.forEach((p) => weekPts.set(p.studentId, (weekPts.get(p.studentId) ?? 0) + p.delta));
  const watch: Watch[] = students
    .map((s) => {
      const reasons: string[] = [];
      const st = streak.get(s.id!) ?? 0;
      if (st >= 2) reasons.push(`作業連續 ${st} 次未交`);
      const truant = attendance.filter((r) => r.studentId === s.id && r.status === '曠課').length;
      if (truant) reasons.push(`本週曠課 ${truant} 次`);
      const wp = weekPts.get(s.id!) ?? 0;
      if (wp <= -3) reasons.push(`本週積分 ${wp}`);
      if (s.tags.includes('需要關注')) reasons.push('需要關注');
      return { s, reasons };
    })
    .filter((w) => w.reasons.length);

  const cards = [
    {
      label: '本週出勤率',
      value: att ? pct(att.rate * 1000, 1000) : '—',
      sub: att ? `已點名 ${att.days} 天` : '這週還沒點名',
      go: 'attendance' as PageKey,
    },
    {
      label: '作業繳交率',
      value: hw ? pct(hw.rate * 1000, 1000) : '—',
      sub: hw ? `近兩週 ${recentHwIds.size} 份作業` : '近兩週沒有作業紀錄',
      go: 'homework' as PageKey,
    },
    { label: '成績平均', value: '—', sub: 'Sprint 4 匯入成績後顯示', placeholder: true },
    {
      label: '本週積分',
      value: (
        <>
          <span className="text-emerald-600">+{plus}</span> <span className="text-danger">{minus}</span>
        </>
      ),
      sub: `記了 ${points.length} 筆`,
      go: 'points' as PageKey,
    },
    { label: '值得關注', value: `${watch.length} 人`, sub: '未交、曠課、積分偏低', danger: watch.length > 0 },
    { label: '聯絡家長', value: `${contacts} 次`, sub: '近 30 天', go: 'parents' as PageKey },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <div className="flex items-end gap-3">
          <span className="text-5xl font-black tabular-nums">
            {now.getMonth() + 1}.{String(now.getDate()).padStart(2, '0')}
          </span>
          <span className="pb-1 text-sm leading-tight text-muted">
            {weekdayName(now)}
            <br />
            {week ? `第 ${week} 週` : '尚未設定開學日'}
          </span>
        </div>
        <p className="pb-1 text-xl font-bold">
          {cls.teacherName || '老師'}，{greeting(now)}
          {!rolledToday && students.length > 0 && (
            <>
              ，今天還沒<span className="mx-1 rounded bg-brand px-1.5">點名</span>
            </>
          )}
          {pendingToday.length > 0 && (
            <>
              ，今天還有<span className="mx-1 rounded bg-brand px-1.5">{pendingToday.length} 件事</span>
            </>
          )}
        </p>
      </div>

      {students.length === 0 ? (
        <div className="card flex flex-col items-start gap-3 border-dashed bg-brand-soft/50">
          <p className="text-lg font-bold">第一步：把班級名單放進來</p>
          <p className="text-sm text-muted">有現成的 Excel 名單就直接匯入，不然也可以一個一個加。也可以到「設定與資料」載入示範班級先試玩。</p>
          <div className="flex gap-2">
            <button className="btn-primary" onClick={() => onNavigate('import')}>
              匯入 Excel 名單
            </button>
            <button className="btn" onClick={() => onNavigate('roster')}>
              手動新增
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 overflow-hidden rounded-2xl border border-line bg-card">
            {cards.map((c, i) => (
              <button
                key={c.label}
                disabled={!c.go}
                onClick={() => c.go && onNavigate(c.go)}
                className={`p-5 text-left transition enabled:hover:bg-brand-soft/30 ${i % 3 ? 'border-l border-line' : ''} ${i >= 3 ? 'border-t border-line' : ''}`}
              >
                <div className="text-xs text-muted">{c.label}</div>
                <div className={`mt-1 text-3xl font-bold tabular-nums ${c.placeholder ? 'text-line' : c.danger ? 'text-danger' : ''}`}>{c.value}</div>
                <div className="mt-1 text-xs text-muted/80">{c.sub}</div>
              </button>
            ))}
          </div>

          {todaySchedule.length > 0 && (
            <div className="card">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-bold">今天的行程</span>
                <button className="text-xs text-muted underline-offset-2 hover:underline" onClick={() => onNavigate('schedule')}>
                  全部行程
                </button>
              </div>
              <ul className="space-y-1.5 text-sm">
                {[...todaySchedule]
                  .sort((a, b) => String(a.data.time ?? '').localeCompare(String(b.data.time ?? '')))
                  .map((e) => (
                    <li key={e.id} className="flex items-center gap-3">
                      <button
                        onClick={() => db.ledger.update(e.id!, { data: { ...e.data, done: !e.data.done } })}
                        className={`flex h-5 w-5 items-center justify-center rounded-full border-2 text-xs ${
                          e.data.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-line hover:border-emerald-500'
                        }`}
                        aria-label="切換完成"
                      >
                        {e.data.done ? '✓' : ''}
                      </button>
                      <span className="w-12 tabular-nums text-muted">{String(e.data.time ?? '')}</span>
                      <span className={e.data.done ? 'text-muted line-through' : ''}>{String(e.data.title ?? '')}</span>
                      {e.data.kind ? <span className="chip bg-paper">{String(e.data.kind)}</span> : null}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="card">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-bold">今天的出缺勤</span>
                <button className="text-xs text-muted underline-offset-2 hover:underline" onClick={() => onNavigate('attendance')}>
                  {rolledToday ? '查看' : '去點名'}
                </button>
              </div>
              {!rolledToday && !todayRecs.length ? (
                <p className="text-sm text-muted">還沒點名</p>
              ) : !todayRecs.length ? (
                <p className="text-sm text-emerald-700">全班到齊 👍</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {todayRecs.map((r) => (
                    <li key={r.id} className="flex justify-between">
                      <span>{students.find((s) => s.id === r.studentId)?.name}</span>
                      <span className="text-muted">
                        {r.status}
                        {r.period && r.period !== '全天' && `（${r.period}）`}
                        {r.note && `・${r.note}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="card">
              <div className="mb-3 font-bold">值得關注的學生</div>
              {!watch.length ? (
                <p className="text-sm text-muted">目前沒有需要特別留意的學生</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {watch.slice(0, 8).map((w) => (
                    <li key={w.s.id} className="flex items-center gap-2">
                      <span className="w-16 font-medium">{w.s.name}</span>
                      <div className="flex flex-wrap gap-1">
                        {w.reasons.map((r) => (
                          <span key={r} className="chip bg-brand-soft">
                            {r}
                          </span>
                        ))}
                      </div>
                    </li>
                  ))}
                  {watch.length > 8 && <li className="text-xs text-muted">還有 {watch.length - 8} 人…</li>}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
