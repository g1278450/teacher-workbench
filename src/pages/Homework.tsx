import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { classOptions, db, type ClassInfo, type Homework as HW, type HomeworkGrade, type HomeworkRecord, type Student } from '../db';
import { DateNav, Empty, NameBadge, StatRow, Tabs, pct } from '../components/ui';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { addDays, shortDate, todayStr } from '../lib/date';
import { consecutiveMissing, homeworkSubmitRate } from '../lib/stats';
import { celebrate } from '../fx/Celebrate';

const GRADES: HomeworkGrade[] = ['甲', '乙', '丙', '丁', '未交', '免做'];
const GRADE_STYLE: Record<HomeworkGrade, string> = {
  甲: 'border-emerald-400 bg-emerald-50 text-emerald-700',
  乙: 'border-sky-400 bg-sky-50 text-sky-700',
  丙: 'border-amber-400 bg-amber-50 text-amber-700',
  丁: 'border-orange-400 bg-orange-50 text-orange-700',
  未交: 'border-red-500 bg-red-500 text-white',
  免做: 'border-stone-300 bg-stone-100 text-stone-500',
};
type Fix = NonNullable<HomeworkRecord['fixStatus']>;
const FIX_STEPS: Fix[] = ['待訂正', '訂正未複批', '還要再改', '完成'];
const OPEN_FIX: Fix[] = ['待訂正', '訂正未複批', '還要再改'];
type Filter = 'all' | '未交' | Fix;

export function Homework({ cls }: { cls: ClassInfo }) {
  const [tab, setTab] = useState<'grade' | 'overview'>('grade');
  const [date, setDate] = useState(todayStr());
  const subjects = classOptions(cls).subjects;
  const [subject, setSubject] = useState(subjects[0] ?? '國語');
  const [hwId, setHwId] = useState<number | null>(null);
  const students = useLiveQuery(() => db.students.where('classId').equals(cls.id!).sortBy('seatNo'), [cls.id]) ?? [];

  const openHomework = (hw: HW) => {
    setDate(hw.date);
    setSubject(hw.subject);
    setHwId(hw.id!);
    setTab('grade');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">作業登記</h1>
          <p className="page-sub">甲乙丙丁一鍵登記；拿到丁會自動列入待訂正。</p>
        </div>
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { v: 'grade', label: '登記' },
            { v: 'overview', label: '作業總覽' },
          ]}
        />
      </div>

      {!students.length ? (
        <div className="card">
          <Empty>先到「班級名單」加入學生</Empty>
        </div>
      ) : tab === 'grade' ? (
        <GradeView
          cls={cls}
          students={students}
          subjects={subjects}
          date={date}
          setDate={setDate}
          subject={subject}
          setSubject={setSubject}
          hwId={hwId}
          setHwId={setHwId}
        />
      ) : (
        <Overview cls={cls} students={students} onOpen={openHomework} />
      )}
    </div>
  );
}

// ───────── 登記 ─────────

function GradeView(props: {
  cls: ClassInfo;
  students: Student[];
  subjects: string[];
  date: string;
  setDate: (d: string) => void;
  subject: string;
  setSubject: (s: string) => void;
  hwId: number | null;
  setHwId: (id: number | null) => void;
}) {
  const { cls, students, date, subject, hwId, setHwId } = props;
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('all');
  const [restGrade, setRestGrade] = useState<HomeworkGrade>('未交');
  const [confirmDel, setConfirmDel] = useState(false);

  const dayHws =
    useLiveQuery(
      () =>
        db.homeworks
          .where('[classId+date]')
          .equals([cls.id!, date])
          .toArray()
          .then((l) => l.sort((a, b) => a.seq - b.seq)),
      [cls.id, date],
    ) ?? [];
  const subjectHws = dayHws.filter((h) => h.subject === subject);
  const hw = subjectHws.find((h) => h.id === hwId) ?? subjectHws[subjectHws.length - 1];

  useEffect(() => {
    if (hw && hw.id !== hwId) setHwId(hw.id!);
  }, [hw, hwId, setHwId]);

  const records = useLiveQuery(() => (hw ? db.homeworkRecords.where('homeworkId').equals(hw.id!).toArray() : []), [hw?.id]) ?? [];
  const byStudent = new Map(records.map((r) => [r.studentId, r]));

  const addHomework = async () => {
    const seq = Math.max(0, ...subjectHws.map((h) => h.seq)) + 1;
    const id = await db.homeworks.add({ classId: cls.id!, subject, date, seq, title: '' });
    setHwId(id);
    setFilter('all');
  };

  const setGrade = async (s: Student, grade: HomeworkGrade) => {
    if (!hw) return;
    const rec = byStudent.get(s.id!);
    if (rec && rec.grade === grade) return db.homeworkRecords.delete(rec.id!); // 再點一次取消
    const fixStatus = grade === '丁' && !rec?.fixStatus ? '待訂正' : rec?.fixStatus;
    if (rec) await db.homeworkRecords.update(rec.id!, { grade, fixStatus });
    else {
      await db.homeworkRecords.add({ homeworkId: hw.id!, studentId: s.id!, grade, fixStatus });
      // 最後一位登記完、而且沒有人未交 → 蓋「甲上」
      if (unmarked === 1 && grade !== '未交' && !records.some((r) => r.grade === '未交')) cheerAllIn();
    }
  };

  const cheerAllIn = () => celebrate({ kind: 'stamp', text: '甲上', sub: `${subject}作業全班交齊` });

  const setFix = async (s: Student, fixStatus: Fix | undefined) => {
    const rec = byStudent.get(s.id!);
    if (rec) await db.homeworkRecords.update(rec.id!, { fixStatus });
  };

  const markRest = async () => {
    if (!hw) return;
    const rest = students.filter((s) => !byStudent.has(s.id!));
    await db.homeworkRecords.bulkAdd(
      rest.map((s) => ({ homeworkId: hw.id!, studentId: s.id!, grade: restGrade, fixStatus: restGrade === '丁' ? ('待訂正' as const) : undefined })),
    );
    toast(`已把 ${rest.length} 人標為「${restGrade}」`);
    if (restGrade !== '未交' && !records.some((r) => r.grade === '未交')) cheerAllIn();
  };

  const deleteHomework = async () => {
    if (!hw) return;
    await db.transaction('rw', db.homeworks, db.homeworkRecords, async () => {
      await db.homeworkRecords.where('homeworkId').equals(hw.id!).delete();
      await db.homeworks.delete(hw.id!);
    });
    setHwId(null);
    setConfirmDel(false);
    toast('已刪除這份作業');
  };

  const gradeCount = (g: HomeworkGrade) => records.filter((r) => r.grade === g).length;
  const fixCount = (f: Fix) => records.filter((r) => r.fixStatus === f).length;
  const unmarked = students.length - records.length;
  const shown = students.filter((s) => {
    if (filter === 'all') return true;
    const r = byStudent.get(s.id!);
    return filter === '未交' ? r?.grade === '未交' : r?.fixStatus === filter;
  });

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <DateNav value={date} onChange={props.setDate} />
          <div className="flex flex-wrap gap-1.5">
            {props.subjects.map((sub) => {
              const n = dayHws.filter((h) => h.subject === sub).length;
              return (
                <button key={sub} className="filter-btn" aria-pressed={sub === subject} onClick={() => props.setSubject(sub)}>
                  {sub}
                  {n > 0 && <span className="ml-1 opacity-70">·{n}</span>}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm">
          <span className="text-muted">
            {shortDate(date)} {subject}的作業：
          </span>
          {subjectHws.map((h) => (
            <button
              key={h.id}
              onClick={() => setHwId(h.id!)}
              className={`rounded-full border px-3 py-1 text-xs ${h.id === hw?.id ? 'border-brand bg-brand font-bold' : 'border-line bg-card'}`}
            >
              第 {h.seq} 次{h.title && `・${h.title}`}
            </button>
          ))}
          <button className="btn py-1 text-xs" onClick={addHomework}>
            ＋ {subjectHws.length ? '再加一次' : '新增作業'}
          </button>
          {hw && (
            <>
              <input
                key={hw.id}
                className="input w-56 py-1 text-xs"
                placeholder="命名（例：習作 P.32）"
                defaultValue={hw.title}
                onBlur={(e) => e.target.value !== hw.title && db.homeworks.update(hw.id!, { title: e.target.value.trim() })}
              />
              <button className="ml-auto text-xs text-muted underline-offset-2 hover:text-danger hover:underline" onClick={() => setConfirmDel(true)}>
                刪除這份作業
              </button>
            </>
          )}
        </div>
      </div>

      {!hw ? (
        <div className="card">
          <Empty>
            這天的{subject}還沒有作業，按上面的「＋ 新增作業」開始登記
          </Empty>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            <button className="filter-btn" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
              全部 {students.length}
            </button>
            <button className="filter-btn" aria-pressed={filter === '未交'} onClick={() => setFilter('未交')}>
              未交 {gradeCount('未交')}
            </button>
            {OPEN_FIX.map((f) => (
              <button key={f} className="filter-btn" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f} {fixCount(f)}
              </button>
            ))}
          </div>

          <div className="card p-0">
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
              {GRADES.map((g) => (
                <span key={g} className={`chip border ${gradeCount(g) ? GRADE_STYLE[g] : 'border-line text-muted'}`}>
                  {g} {gradeCount(g)}
                </span>
              ))}
              <span className="text-xs text-muted">未登記 {unmarked}</span>
              <div className="ml-auto flex items-center gap-2 text-sm">
                <span className="text-muted">剩下的都標為</span>
                <select className="input w-20 py-1" value={restGrade} onChange={(e) => setRestGrade(e.target.value as HomeworkGrade)}>
                  {GRADES.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
                <button className="btn-primary py-1" disabled={!unmarked} onClick={markRest}>
                  一鍵標記
                </button>
              </div>
            </div>

            {!shown.length ? (
              <Empty>沒有符合的學生</Empty>
            ) : (
              <div className="divide-y divide-line/60">
                {shown.map((s) => {
                  const r = byStudent.get(s.id!);
                  return (
                    <div key={s.id} className="flex items-center gap-3 px-5 py-2">
                      <span className="w-6 text-right text-xs tabular-nums text-muted">{s.seatNo}</span>
                      <NameBadge name={s.name} />
                      <span className="w-20 font-medium">{s.name}</span>
                      <div className="flex gap-1">
                        {GRADES.map((g) => (
                          <button
                            key={g}
                            onClick={() => setGrade(s, g)}
                            className={`min-w-[2.75rem] rounded-lg border px-2 py-1 text-xs transition ${
                              r?.grade === g ? GRADE_STYLE[g] + ' font-bold' : 'border-line text-muted hover:border-ink/40'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                      <div className="ml-auto">
                        {r && r.fixStatus ? (
                          <select
                            className={`input w-32 py-1 text-xs ${r.fixStatus === '完成' ? 'text-emerald-700' : 'text-orange-700'}`}
                            value={r.fixStatus}
                            onChange={(e) => setFix(s, (e.target.value || undefined) as Fix | undefined)}
                          >
                            {FIX_STEPS.map((f) => (
                              <option key={f}>{f}</option>
                            ))}
                            <option value="">不用訂正</option>
                          </select>
                        ) : r && r.grade !== '未交' && r.grade !== '免做' ? (
                          <button className="text-xs text-muted underline-offset-2 hover:underline" onClick={() => setFix(s, '待訂正')}>
                            要訂正
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {confirmDel && hw && (
        <Modal
          title="刪除這份作業？"
          onClose={() => setConfirmDel(false)}
          footer={
            <>
              <button className="btn" onClick={() => setConfirmDel(false)}>
                取消
              </button>
              <button className="btn-danger" onClick={deleteHomework}>
                確定刪除
              </button>
            </>
          }
        >
          <p className="text-sm">
            {shortDate(hw.date)} {hw.subject} 第 {hw.seq} 次{hw.title && `（${hw.title}）`}，以及已登記的 {records.length} 筆紀錄都會刪除。
          </p>
        </Modal>
      )}
    </div>
  );
}

// ───────── 總覽 ─────────

function Overview({ cls, students, onOpen }: { cls: ClassInfo; students: Student[]; onOpen: (hw: HW) => void }) {
  const data = useLiveQuery(async () => {
    const homeworks = await db.homeworks.where('classId').equals(cls.id!).toArray();
    const ids = homeworks.map((h) => h.id!);
    const records = await db.homeworkRecords.where('homeworkId').anyOf(ids).toArray();
    return { homeworks, records };
  }, [cls.id]);

  const stats = useMemo(() => {
    if (!data) return null;
    const since = addDays(todayStr(), -14);
    const recentIds = new Set(data.homeworks.filter((h) => h.date >= since).map((h) => h.id));
    const recent = homeworkSubmitRate(data.records.filter((r) => recentIds.has(r.homeworkId)));
    const streak = consecutiveMissing(students, data.homeworks, data.records);
    const byHw = new Map<number, HomeworkRecord[]>();
    for (const r of data.records) byHw.set(r.homeworkId, [...(byHw.get(r.homeworkId) ?? []), r]);
    return { recent, streak, byHw };
  }, [data, students]);

  if (!data || !stats) return null;
  const list = [...data.homeworks].sort((a, b) => b.date.localeCompare(a.date) || a.subject.localeCompare(b.subject) || b.seq - a.seq).slice(0, 40);
  const watch = students.filter((s) => (stats.streak.get(s.id!) ?? 0) >= 2).sort((a, b) => stats.streak.get(b.id!)! - stats.streak.get(a.id!)!);
  const totalMissing = data.records.filter((r) => r.grade === '未交').length;
  const openFix = data.records.filter((r) => r.fixStatus && OPEN_FIX.includes(r.fixStatus)).length;

  return (
    <div className="space-y-4">
      <StatRow
        items={[
          { label: '近兩週繳交率', value: stats.recent ? pct(stats.recent.rate * 1000, 1000) : '—', sub: stats.recent ? `${stats.recent.total} 人次` : '' },
          { label: '累計作業', value: `${data.homeworks.length} 份` },
          { label: '累計未交', value: `${totalMissing} 人次`, tone: totalMissing ? 'danger' : undefined },
          { label: '尚未訂正完', value: `${openFix} 人次` },
        ]}
      />
      <div className="grid grid-cols-3 gap-4">
        <div className="card col-span-2 p-0">
          <div className="border-b border-line px-5 py-3 font-bold">最近的作業</div>
          {!list.length ? (
            <Empty>還沒有作業紀錄</Empty>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="px-5 py-2">日期</th>
                  <th>科目</th>
                  <th>作業</th>
                  <th>登記進度</th>
                  <th className="text-center">未交</th>
                  <th className="pr-5 text-center">待訂正</th>
                </tr>
              </thead>
              <tbody>
                {list.map((h) => {
                  const recs = stats.byHw.get(h.id!) ?? [];
                  const missing = recs.filter((r) => r.grade === '未交').length;
                  const fix = recs.filter((r) => r.fixStatus && OPEN_FIX.includes(r.fixStatus)).length;
                  const done = Math.min(recs.length, students.length);
                  return (
                    <tr key={h.id} className="cursor-pointer border-b border-line/60 last:border-0 hover:bg-brand-soft/30" onClick={() => onOpen(h)}>
                      <td className="px-5 py-2 tabular-nums">{shortDate(h.date)}</td>
                      <td>{h.subject}</td>
                      <td className="text-muted">
                        第 {h.seq} 次{h.title && `・${h.title}`}
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-paper">
                            <div className="h-full bg-brand" style={{ width: `${(done / students.length) * 100}%` }} />
                          </div>
                          <span className="text-xs tabular-nums text-muted">
                            {done}/{students.length}
                          </span>
                        </div>
                      </td>
                      <td className={`text-center tabular-nums ${missing ? 'font-bold text-danger' : 'text-line'}`}>{missing || '·'}</td>
                      <td className={`pr-5 text-center tabular-nums ${fix ? 'text-orange-700' : 'text-line'}`}>{fix || '·'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className="card self-start">
          <div className="mb-3 font-bold">連續未交</div>
          {!watch.length ? (
            <p className="text-sm text-muted">目前沒有連續未交 2 次以上的學生 👍</p>
          ) : (
            <ul className="space-y-2">
              {watch.map((s) => (
                <li key={s.id} className="flex items-center justify-between text-sm">
                  <span>
                    <span className="text-muted">{s.seatNo}</span> {s.name}
                  </span>
                  <span className="chip bg-red-50 text-red-700">連續 {stats.streak.get(s.id!)} 次未交</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
