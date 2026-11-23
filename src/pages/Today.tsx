import type { ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, scoreSettings, type ClassInfo, type LedgerEntry, type Student } from '../db';
import { addDays, greeting, mondayOf, semesterWeek, todayStr, weekdayName } from '../lib/date';
import { attendanceRate, consecutiveMissing, homeworkSubmitRate, ROLL_MODULE } from '../lib/stats';
import { buildRows, compareRanks } from '../lib/scores';
import { dayLessons, getTimetable, nowAndNext } from '../lib/timetable';
import { pct } from '../components/ui';
import { Icon } from '../components/Icon';
import type { PageKey } from '../nav';

type Watch = { s: Student; reasons: string[] };

const QUICK: { label: string; icon: string; go: PageKey }[] = [
  { label: '點名', icon: 'leave', go: 'attendance' },
  { label: '登記作業', icon: 'homework', go: 'homework' },
  { label: '記積分', icon: 'discipline', go: 'points' },
  { label: '錄成績', icon: 'scores', go: 'scores' },
  { label: '記談話', icon: 'talks', go: 'talks' },
  { label: '聯絡家長', icon: 'parents', go: 'parents' },
  { label: '新增行程', icon: 'calendar', go: 'schedule' },
  { label: '工作留痕', icon: 'worklog', go: 'worklog' },
];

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
    const exams = await db.exams.where('classId').equals(id).sortBy('date');
    const [prevExam, lastExam] = exams.slice(-2).length === 2 ? exams.slice(-2) : [undefined, exams[exams.length - 1]];
    const lastScores = lastExam ? await db.scores.where('examId').equals(lastExam.id!).toArray() : [];
    const prevScores = prevExam ? await db.scores.where('examId').equals(prevExam.id!).toArray() : [];
    return { students, attendance, rolled, homeworks, hwRecords, points, contacts, todaySchedule, lastExam, prevExam, lastScores, prevScores };
  }, [cls.id, today]);

  if (!data) return null;
  const { students, attendance, rolled, homeworks, hwRecords, points, contacts, todaySchedule, lastExam, prevExam, lastScores, prevScores } = data;
  const st = scoreSettings(cls);

  // ── 數字 ──
  const att = attendanceRate(attendance, rolled.filter((d) => d >= weekStart && d <= today), students.length);
  const recentHwIds = new Set(homeworks.filter((h) => h.date >= since14).map((h) => h.id));
  const hw = homeworkSubmitRate(hwRecords.filter((r) => recentHwIds.has(r.homeworkId)));
  const plus = points.filter((p) => p.delta > 0).reduce((s, p) => s + p.delta, 0);
  const minus = points.filter((p) => p.delta < 0).reduce((s, p) => s + p.delta, 0);
  const rolledToday = rolled.includes(today);
  const todayRecs = attendance.filter((r) => r.date === today);
  const lastRows = lastExam ? buildRows(lastExam, lastScores, students) : [];
  const ranked = lastRows.filter((r) => r.avgPct !== null);
  const examAvg = ranked.length ? ranked.reduce((s, r) => s + r.avgPct!, 0) / ranked.length : null;
  const regress = lastExam && prevExam ? compareRanks(lastRows, buildRows(prevExam, prevScores, students), st).regress : [];

  // ── 值得關注 ──
  const streak = consecutiveMissing(students, homeworks, hwRecords);
  const weekPts = new Map<number, number>();
  points.forEach((p) => weekPts.set(p.studentId, (weekPts.get(p.studentId) ?? 0) + p.delta));
  const watch: Watch[] = students
    .map((s) => {
      const reasons: string[] = [];
      const n = streak.get(s.id!) ?? 0;
      if (n >= 2) reasons.push(`作業連續 ${n} 次未交`);
      const truant = attendance.filter((r) => r.studentId === s.id && r.status === '曠課').length;
      if (truant) reasons.push(`本週曠課 ${truant} 次`);
      const wp = weekPts.get(s.id!) ?? 0;
      if (wp <= -3) reasons.push(`本週積分 ${wp}`);
      const rg = regress.find((c) => c.row.s.id === s.id);
      if (rg) reasons.push(`退了 ${-rg.delta} 名`);
      if (s.tags.includes('需要關注')) reasons.push('需要關注');
      return { s, reasons };
    })
    .filter((w) => w.reasons.length);

  // ── 今天的課 ──
  const tt = getTimetable(cls);
  const dow = now.getDay();
  const isSchoolDay = dow >= 1 && dow <= 5;
  const lessons = isSchoolDay ? dayLessons(tt, dow).filter((l) => l.cell) : [];
  const { current, next } = nowAndNext(tt, now);

  // ── 今天要做的事（會自動打勾） ──
  const hwToday = homeworks.filter((h) => h.date === today);
  const hwTodayDone = hwToday.some((h) => hwRecords.some((r) => r.homeworkId === h.id));
  const todos: { label: ReactNode; done: boolean; sub?: string; go?: PageKey; entry?: LedgerEntry }[] = [
    { label: '點名', done: rolledToday, sub: rolledToday ? `請假 ${todayRecs.filter((r) => ['病假', '事假', '公假'].includes(r.status)).length} 人` : undefined, go: 'attendance' },
    { label: '登記作業', done: hwTodayDone, sub: hwToday.length ? `今天 ${hwToday.length} 份` : undefined, go: 'homework' },
    { label: '記積分', done: points.some((p) => p.date === today), sub: `今天記了 ${points.filter((p) => p.date === today).length} 筆`, go: 'points' },
    ...[...todaySchedule]
      .sort((a, b) => String(a.data.time ?? '').localeCompare(String(b.data.time ?? '')))
      .map((e) => ({ label: `${e.data.time ? `${e.data.time} ` : ''}${e.data.title}`, done: !!e.data.done, entry: e })),
    ...(dow === 5 ? [{ label: '寫每週小結', done: false, sub: 'Sprint 5 推出', go: 'weekly' as PageKey }] : []),
  ];
  const pending = todos.filter((t) => !t.done).length;

  const cards = [
    { label: '本週出勤率', value: att ? pct(att.rate * 1000, 1000) : '—', sub: att ? `已點名 ${att.days} 天` : '這週還沒點名', go: 'attendance' as PageKey },
    { label: '作業繳交率', value: hw ? pct(hw.rate * 1000, 1000) : '—', sub: hw ? `近兩週 ${recentHwIds.size} 份作業` : '近兩週沒有作業紀錄', go: 'homework' as PageKey },
    { label: lastExam ? `${lastExam.name}平均` : '成績平均', value: examAvg !== null ? examAvg.toFixed(1) : '—', sub: lastExam ? `${ranked.length} 人參加` : '還沒有考試', go: 'scores' as PageKey },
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
    { label: '值得關注', value: `${watch.length} 人`, sub: '未交、曠課、退步、積分偏低', danger: watch.length > 0 },
    { label: '聯絡家長', value: `${contacts} 次`, sub: '近 30 天', go: 'parents' as PageKey },
  ];

  return (
    <div className="space-y-5">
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
          {students.length > 0 &&
            (pending ? (
              <>
                ，今天還有<span className="mx-1 rounded bg-brand px-1.5">{pending} 件事</span>
              </>
            ) : (
              '，今天的事都做完了 🎉'
            ))}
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
                key={i}
                disabled={!c.go}
                onClick={() => c.go && onNavigate(c.go)}
                className={`p-5 text-left transition enabled:hover:bg-brand-soft/30 ${i % 3 ? 'border-l border-line' : ''} ${i >= 3 ? 'border-t border-line' : ''}`}
              >
                <div className="text-xs text-muted">{c.label}</div>
                <div className={`mt-1 text-3xl font-bold tabular-nums ${c.danger ? 'text-danger' : ''}`}>{c.value}</div>
                <div className="mt-1 text-xs text-muted/80">{c.sub}</div>
              </button>
            ))}
          </div>

          {/* 今天的課 */}
          <div className="card">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-bold">今天的課</span>
              <button className="text-xs text-muted underline-offset-2 hover:underline" onClick={() => onNavigate('timetable')}>
                課表
              </button>
            </div>
            {!isSchoolDay ? (
              <p className="text-sm text-muted">今天是週末，好好休息 ☕</p>
            ) : !lessons.length ? (
              <p className="text-sm text-muted">
                還沒排課表，
                <button className="underline underline-offset-2" onClick={() => onNavigate('timetable')}>
                  去填課表
                </button>
              </p>
            ) : (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {lessons.map(({ period, index, cell }) => {
                  const live = index === current;
                  const isNext = !live && index === next;
                  const past = current >= 0 ? index < current : next >= 0 ? index < next : true;
                  return (
                    <div
                      key={index}
                      className={`relative min-w-[7rem] flex-1 rounded-xl border px-3 py-2 ${
                        live ? 'border-brand bg-brand font-bold' : isNext ? 'border-ink' : past ? 'border-line text-muted/70' : 'border-line'
                      }`}
                    >
                      {(live || isNext) && (
                        <span className={`absolute -top-2 right-2 rounded px-1.5 text-[10px] ${live ? 'bg-ink text-white' : 'bg-ink text-white'}`}>{live ? '正在上' : '下一節'}</span>
                      )}
                      <div className="text-[11px] font-normal tabular-nums text-muted">
                        {period.start}–{period.end}
                      </div>
                      <div>{cell!.subject}</div>
                      {!cell!.mine && <div className="text-[11px] font-normal text-muted">{cell!.teacher || '科任'}</div>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 快捷入口 */}
          <div className="card">
            <div className="mb-3 font-bold">快捷入口</div>
            <div className="grid grid-cols-8 gap-2">
              {QUICK.map((q) => (
                <button key={q.label} onClick={() => onNavigate(q.go)} className="flex flex-col items-center gap-1.5 rounded-xl py-2 text-sm transition hover:bg-brand-soft/50">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft">
                    <Icon name={q.icon} size={18} />
                  </span>
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* 今天要做的事 */}
            <div className="card">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-bold">今天要做的事</span>
                <span className="text-sm tabular-nums text-muted">
                  {todos.length - pending} / {todos.length}
                </span>
              </div>
              <ul className="space-y-2 text-sm">
                {todos.map((t, i) => (
                  <li key={i} className="flex items-center gap-3">
                    <button
                      onClick={() => (t.entry ? db.ledger.update(t.entry.id!, { data: { ...t.entry.data, done: !t.done } }) : t.go && onNavigate(t.go))}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-xs ${
                        t.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-line hover:border-emerald-500'
                      }`}
                      aria-label={t.done ? '已完成' : '去完成'}
                    >
                      {t.done && '✓'}
                    </button>
                    <button className={`text-left ${t.done ? 'text-muted line-through' : 'font-medium'}`} onClick={() => t.go && onNavigate(t.go)}>
                      {t.label}
                    </button>
                    {t.sub && <span className="text-xs text-muted">{t.sub}</span>}
                  </li>
                ))}
              </ul>
            </div>

            {/* 值得關注 */}
            <div className="card">
              <div className="mb-3 font-bold">值得關注的學生</div>
              {!watch.length ? (
                <p className="text-sm text-muted">目前沒有需要特別留意的學生</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {watch.slice(0, 8).map((w) => (
                    <li key={w.s.id} className="flex items-center gap-2">
                      <span className="w-16 shrink-0 font-medium">{w.s.name}</span>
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
