import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { classOptions, db, scoreSettings, type ClassInfo, type Exam, type ScoreSettings, type Student } from '../db';
import { Empty, StatRow, Tabs, pct } from '../components/ui';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { shortDate, todayStr } from '../lib/date';
import { downloadScoreTemplate, exportRows, parseScoreFile } from '../lib/excel';
import { BAND_LABELS, bias, borderline, buildRows, compareRanks, failedAny, subjectStats, talkScript, type Change, type StudentRow } from '../lib/scores';

type Tab = 'table' | 'subjects' | 'change' | 'border' | 'bias';
const BAND_COLORS = ['#ef4444', '#f59e0b', '#a3a3a3', '#60a5fa', '#10b981'];

export function Scores({ cls }: { cls: ClassInfo }) {
  const toast = useToast();
  const st = scoreSettings(cls);
  const students = useLiveQuery(() => db.students.where('classId').equals(cls.id!).sortBy('seatNo'), [cls.id]) ?? [];
  const exams = useLiveQuery(() => db.exams.where('classId').equals(cls.id!).sortBy('date'), [cls.id]);
  const [examId, setExamId] = useState<number | null>(null);
  const [compareId, setCompareId] = useState<number | 'auto' | 'none'>('auto');
  const [tab, setTab] = useState<Tab>('table');
  const [entry, setEntry] = useState(false);
  const [examModal, setExamModal] = useState<Exam | 'new' | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [script, setScript] = useState<{ c: Change; kind: 'progress' | 'regress' } | null>(null);
  const [showRank, setShowRank] = useState(true);

  const exam = exams?.find((e) => e.id === examId) ?? exams?.[exams.length - 1];
  const prevExam =
    compareId === 'none' ? undefined : compareId === 'auto' ? exams?.filter((e) => exam && e.date <= exam.date && e.id !== exam.id).pop() : exams?.find((e) => e.id === compareId);

  const scores = useLiveQuery(() => (exam ? db.scores.where('examId').equals(exam.id!).toArray() : []), [exam?.id]) ?? [];
  const prevScores = useLiveQuery(() => (prevExam ? db.scores.where('examId').equals(prevExam.id!).toArray() : []), [prevExam?.id]) ?? [];

  const a = useMemo(() => {
    if (!exam) return null;
    const rows = buildRows(exam, scores, students);
    const prevRows = prevExam ? buildRows(prevExam, prevScores, students) : [];
    const subj = subjectStats(exam, rows, st);
    const change = prevExam ? compareRanks(rows, prevRows, st) : { progress: [], regress: [] };
    const border = borderline(exam, rows, st);
    const bi = bias(exam, rows, st);
    return { rows, subj, change, border, bi };
  }, [exam, scores, prevExam, prevScores, students, st]);

  if (!exams) return null;

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="page-title">成績分析</h1>
        <p className="page-sub">成績一輸入，進退步、臨界生、偏科自動出來。</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={() => setSettingsOpen(true)}>
          門檻設定
        </button>
        <button className="btn-primary" disabled={!students.length} onClick={() => setExamModal('new')}>
          ＋ 新增考試
        </button>
      </div>
    </div>
  );

  if (!students.length || !exam || !a)
    return (
      <div className="space-y-5">
        {header}
        <div className="card">
          <Empty>{students.length ? '還沒有考試，按右上角「＋ 新增考試」開始' : '先到「班級名單」加入學生'}</Empty>
        </div>
        {examModal && <ExamModal cls={cls} exam={null} onClose={() => setExamModal(null)} onSaved={(id) => (setExamId(id), setEntry(true))} />}
        {settingsOpen && <SettingsModal cls={cls} st={st} onClose={() => setSettingsOpen(false)} />}
      </div>
    );

  const taken = a.rows.filter((r) => r.taken > 0);
  const partial = a.rows.filter((r) => r.taken < exam.subjects.length).length;
  const avgs = taken.map((r) => r.avgPct!);
  const classAvg = avgs.length ? avgs.reduce((x, y) => x + y, 0) / avgs.length : 0;
  const allPass = taken.filter((r) => !failedAny(exam, r, st)).length;
  const excellent = taken.filter((r) => r.avgPct! >= st.excellentLine).length;
  const watchIds = new Set([...a.change.regress.map((c) => c.row.s.id), ...a.border.map((b) => b.row.s.id), ...a.bi.map((b) => b.row.s.id)]);

  return (
    <div className="space-y-5">
      {header}

      <div className="card flex flex-wrap items-center gap-3 py-3">
        <select className="input w-56 font-bold" value={exam.id} onChange={(e) => (setExamId(Number(e.target.value)), setEntry(false))}>
          {[...exams].reverse().map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}（{shortDate(e.date)}）
            </option>
          ))}
        </select>
        <span className="text-sm text-muted">
          {exam.subjects.length} 科・對比
          <select
            className="ml-1 rounded border border-line bg-card px-1 py-0.5 text-sm"
            value={compareId}
            onChange={(e) => setCompareId(e.target.value === 'auto' || e.target.value === 'none' ? e.target.value : Number(e.target.value))}
          >
            <option value="auto">上一次（{exams.filter((e) => e.date <= exam.date && e.id !== exam.id).pop()?.name ?? '無'}）</option>
            {exams
              .filter((e) => e.id !== exam.id)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            <option value="none">不比較</option>
          </select>
        </span>
        <div className="ml-auto flex gap-2">
          <button className="btn" onClick={() => setExamModal(exam)}>
            編輯考試
          </button>
          <button className="btn" onClick={() => setImportOpen(true)}>
            匯入 Excel
          </button>
          <button className={entry ? 'btn-primary' : 'btn'} onClick={() => setEntry(!entry)}>
            {entry ? '✓ 輸入完成' : '輸入成績'}
          </button>
        </div>
      </div>

      {entry ? (
        <ScoreEntry exam={exam} students={students} rows={a.rows} st={st} />
      ) : (
        <>
          <StatRow
            items={[
              { label: '參加人數', value: `${taken.length} 人`, sub: partial ? `有缺考 ${partial} 人` : '沒有缺考' },
              { label: '班級平均', value: taken.length ? classAvg.toFixed(1) : '—', sub: avgs.length ? `最高 ${Math.max(...avgs).toFixed(1)}・最低 ${Math.min(...avgs).toFixed(1)}` : '' },
              { label: '全科及格率', value: pct(allPass, taken.length), sub: `優秀率 ${pct(excellent, taken.length)}` },
              {
                label: '需要關注',
                value: `${watchIds.size} 人`,
                sub: `退步 ${a.change.regress.length}・臨界 ${a.border.length}・偏科 ${a.bi.length}`,
                tone: watchIds.size ? 'danger' : undefined,
              },
            ]}
          />

          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { v: 'table', label: '成績總表' },
              { v: 'subjects', label: '學科統計' },
              { v: 'change', label: `進退步（${a.change.progress.length}/${a.change.regress.length}）` },
              { v: 'border', label: `臨界生（${a.border.length}）` },
              { v: 'bias', label: `偏科（${a.bi.length}）` },
            ]}
          />

          {tab === 'table' && <TableView exam={exam} rows={a.rows} st={st} showRank={showRank} setShowRank={setShowRank} cls={cls} />}
          {tab === 'subjects' && <SubjectView stats={a.subj} st={st} />}
          {tab === 'change' &&
            (prevExam ? (
              <div className="space-y-3">
                <p className="text-sm text-muted">
                  對比「{prevExam.name}」：名次上升 {st.progressUp} 名以上算進步，下降 {st.regressDown} 名以上算退步。
                </p>
                <div className="grid grid-cols-2 gap-4">
                  <ChangeList title="進步榜" list={a.change.progress} kind="progress" onScript={(c) => setScript({ c, kind: 'progress' })} />
                  <ChangeList title="退步預警" list={a.change.regress} kind="regress" onScript={(c) => setScript({ c, kind: 'regress' })} />
                </div>
              </div>
            ) : (
              <div className="card">
                <Empty>需要兩次以上的考試才能比較進退步</Empty>
              </div>
            ))}
          {tab === 'border' && (
            <FlagList
              hint={`某一科在及格線（${st.passLine} 分）下 ${st.borderGap} 分以內，再拉一把就能及格。`}
              items={a.border.map((b) => ({ row: b.row, chips: b.subjects.map((x) => `${x.name} ${x.score}（差 ${x.gap} 分）`) }))}
            />
          )}
          {tab === 'bias' && (
            <FlagList
              hint={`某一科比自己的平均低 ${st.biasGap} 分以上（換算成百分制比較）。`}
              items={a.bi.map((b) => ({ row: b.row, chips: b.subjects.map((x) => `${x.name} ${x.score}（低於平均 ${x.below} 分）`) }))}
            />
          )}
        </>
      )}

      {examModal && (
        <ExamModal cls={cls} exam={examModal === 'new' ? null : examModal} onClose={() => setExamModal(null)} onSaved={(id, isNew) => (setExamId(id), isNew && setEntry(true))} onDeleted={() => setExamId(null)} />
      )}
      {importOpen && <ImportModal exam={exam} students={students} onClose={() => setImportOpen(false)} />}
      {settingsOpen && <SettingsModal cls={cls} st={st} onClose={() => setSettingsOpen(false)} />}
      {script && (
        <ScriptModal
          cls={cls}
          text={talkScript(script.c, exam.name, script.kind)}
          student={script.c.row.s}
          onClose={() => setScript(null)}
          onLogged={() => toast('已記到家校溝通')}
        />
      )}
    </div>
  );
}

// ───────── 成績總表 ─────────

function TableView({
  cls,
  exam,
  rows,
  st,
  showRank,
  setShowRank,
}: {
  cls: ClassInfo;
  exam: Exam;
  rows: StudentRow[];
  st: ScoreSettings;
  showRank: boolean;
  setShowRank: (v: boolean) => void;
}) {
  const [sort, setSort] = useState<'seat' | 'rank'>('seat');
  const sorted = [...rows].sort((a, b) => (sort === 'seat' ? a.s.seatNo - b.s.seatNo : (a.rank ?? 999) - (b.rank ?? 999)));
  const doExport = () =>
    exportRows(
      `${cls.name}_${exam.name}_成績.xlsx`,
      ['座號', '姓名', ...exam.subjects.map((s) => s.name), '總分', '平均', '名次'],
      sorted.map((r) => [r.s.seatNo, r.s.name, ...exam.subjects.map((s) => r.scores[s.name] ?? '缺考'), r.total, r.avgPct?.toFixed(1) ?? '', r.rank ?? '']),
    );
  return (
    <div className="card overflow-x-auto p-0">
      <div className="flex items-center gap-3 border-b border-line px-5 py-3 text-sm">
        <div className="seg">
          <button aria-pressed={sort === 'seat'} onClick={() => setSort('seat')}>
            依座號
          </button>
          <button aria-pressed={sort === 'rank'} onClick={() => setSort('rank')}>
            依名次
          </button>
        </div>
        <label className="flex items-center gap-1.5 text-muted">
          <input type="checkbox" checked={showRank} onChange={(e) => setShowRank(e.target.checked)} />
          顯示名次
        </label>
        <span className="text-xs text-muted">紅字＝不及格</span>
        <button className="btn ml-auto" onClick={doExport}>
          匯出 Excel
        </button>
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted">
          <tr className="border-b border-line">
            <th className="px-5 py-2">座號</th>
            <th>姓名</th>
            {exam.subjects.map((s) => (
              <th key={s.name} className="text-center">
                {s.name}
                {s.full !== 100 && <span className="text-[10px]">/{s.full}</span>}
              </th>
            ))}
            <th className="text-center">總分</th>
            <th className="text-center">平均</th>
            {showRank && <th className="pr-5 text-center">名次</th>}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.s.id} className="border-b border-line/60 last:border-0">
              <td className="px-5 py-1.5 tabular-nums text-muted">{r.s.seatNo}</td>
              <td className="font-medium">{r.s.name}</td>
              {exam.subjects.map((s) => {
                const v = r.scores[s.name];
                const fail = typeof v === 'number' && (v / s.full) * 100 < st.passLine;
                return (
                  <td key={s.name} className={`text-center tabular-nums ${fail ? 'font-bold text-danger' : ''}`}>
                    {typeof v === 'number' ? v : <span className="text-xs text-muted">缺考</span>}
                  </td>
                );
              })}
              <td className="text-center tabular-nums">{r.taken ? r.total : '—'}</td>
              <td className="text-center tabular-nums">{r.avgPct?.toFixed(1) ?? '—'}</td>
              {showRank && <td className="pr-5 text-center tabular-nums">{r.rank ?? '—'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ───────── 學科統計 ─────────

function SubjectView({ stats, st }: { stats: ReturnType<typeof subjectStats>; st: ScoreSettings }) {
  return (
    <div className="space-y-4">
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr className="border-b border-line">
              <th className="px-5 py-2">科目</th>
              <th className="text-center">人數</th>
              <th className="text-center">平均</th>
              <th className="text-center">最高</th>
              <th className="text-center">最低</th>
              <th className="text-center">標準差</th>
              <th className="text-center">及格率</th>
              <th className="pr-5 text-center">優秀率（≥{st.excellentLine}）</th>
            </tr>
          </thead>
          <tbody>
            {stats.map((s) => (
              <tr key={s.name} className="border-b border-line/60 last:border-0">
                <td className="px-5 py-2 font-medium">{s.name}</td>
                <td className="text-center tabular-nums">{s.count}</td>
                <td className="text-center font-bold tabular-nums">{s.avg}</td>
                <td className="text-center tabular-nums">{s.max}</td>
                <td className="text-center tabular-nums">{s.min}</td>
                <td className="text-center tabular-nums text-muted">{s.std}</td>
                <td className={`text-center tabular-nums ${s.passRate < 0.8 ? 'text-danger' : ''}`}>{pct(s.passRate * 1000, 1000)}</td>
                <td className="pr-5 text-center tabular-nums">{pct(s.excellentRate * 1000, 1000)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold">分數段分布</span>
          <span className="flex flex-wrap gap-3 text-xs text-muted">
            {BAND_LABELS.map((l, i) => (
              <span key={l} className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: BAND_COLORS[i] }} />
                {l}
              </span>
            ))}
          </span>
        </div>
        <ul className="space-y-2 text-sm">
          {stats.map((s) => (
            <li key={s.name} className="flex items-center gap-3">
              <span className="w-14 shrink-0 text-right">{s.name}</span>
              <div className="flex h-6 flex-1 overflow-hidden rounded-lg bg-paper">
                {s.bands.map((n, i) =>
                  n ? (
                    <div
                      key={i}
                      className="flex items-center justify-center text-[11px] font-bold text-white"
                      style={{ width: `${(n / s.count) * 100}%`, background: BAND_COLORS[i] }}
                      title={`${BAND_LABELS[i]}：${n} 人`}
                    >
                      {n}
                    </div>
                  ) : null,
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ───────── 進退步、臨界、偏科 ─────────

function ChangeList({ title, list, kind, onScript }: { title: string; list: Change[]; kind: 'progress' | 'regress'; onScript: (c: Change) => void }) {
  return (
    <div className="card">
      <div className={`mb-3 font-bold ${kind === 'regress' ? 'text-danger' : ''}`}>{title}</div>
      {!list.length ? (
        <p className="text-sm text-muted">{kind === 'progress' ? '這次沒有明顯進步的同學' : '這次沒有明顯退步的同學 👍'}</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {list.map((c) => (
            <li key={c.row.s.id} className="flex items-center gap-3">
              <span className="w-16 font-medium">{c.row.s.name}</span>
              <span className="w-28 tabular-nums text-muted">
                第 {c.prevRank} → 第 {c.row.rank}
              </span>
              <span className={`w-12 font-bold tabular-nums ${kind === 'progress' ? 'text-emerald-600' : 'text-danger'}`}>
                {kind === 'progress' ? `↑${c.delta}` : `↓${-c.delta}`}
              </span>
              <button className="btn ml-auto py-0.5 text-xs" onClick={() => onScript(c)}>
                寫話術
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FlagList({ hint, items }: { hint: string; items: { row: StudentRow; chips: string[] }[] }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{hint}</p>
      <div className="card">
        {!items.length ? (
          <Empty>這次沒有符合的學生</Empty>
        ) : (
          <ul className="divide-y divide-line/60 text-sm">
            {items.map(({ row, chips }) => (
              <li key={row.s.id} className="flex items-center gap-3 py-2">
                <span className="w-6 text-right text-xs text-muted">{row.s.seatNo}</span>
                <span className="w-16 font-medium">{row.s.name}</span>
                <div className="flex flex-wrap gap-1">
                  {chips.map((c) => (
                    <span key={c} className="chip bg-brand-soft">
                      {c}
                    </span>
                  ))}
                </div>
                <span className="ml-auto text-xs text-muted">平均 {row.avgPct?.toFixed(1)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ───────── 輸入成績 ─────────

function ScoreEntry({ exam, students, rows, st }: { exam: Exam; students: Student[]; rows: StudentRow[]; st: ScoreSettings }) {
  const toast = useToast();
  const tableRef = useRef<HTMLTableElement>(null);
  const byStudent = new Map(rows.map((r) => [r.s.id!, r.scores]));

  const saveCell = async (studentId: number, subject: string, raw: string) => {
    const full = exam.subjects.find((s) => s.name === subject)?.full ?? 100;
    const v = raw.trim() === '' ? null : Number(raw);
    if (v !== null && (!Number.isFinite(v) || v < 0 || v > full)) return toast(`分數要在 0–${full} 之間`, 'error');
    const existing = await db.scores.where('[examId+studentId]').equals([exam.id!, studentId]).first();
    if (existing) await db.scores.update(existing.id!, { scores: { ...existing.scores, [subject]: v } });
    else await db.scores.add({ examId: exam.id!, studentId, scores: { [subject]: v } });
  };

  // Enter 往下一格、像試算表一樣
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>, r: number, c: number) => {
    if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const nr = e.key === 'ArrowUp' ? r - 1 : r + 1;
    tableRef.current?.querySelector<HTMLInputElement>(`input[data-r="${nr}"][data-c="${c}"]`)?.focus();
  };

  const filled = rows.reduce((n, r) => n + exam.subjects.filter((s) => typeof r.scores[s.name] === 'number').length, 0);

  return (
    <div className="card overflow-x-auto p-0">
      <div className="flex items-center gap-3 border-b border-line px-5 py-3 text-sm text-muted">
        <span>
          已填 {filled} / {students.length * exam.subjects.length} 格
        </span>
        <span>・按 Enter 跳到下一位，空白代表缺考，離開格子就自動儲存</span>
      </div>
      <table ref={tableRef} className="w-full text-sm">
        <thead className="text-left text-xs text-muted">
          <tr className="border-b border-line">
            <th className="px-5 py-2">座號</th>
            <th>姓名</th>
            {exam.subjects.map((s) => (
              <th key={s.name} className="text-center">
                {s.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {students.map((s, ri) => (
            <tr key={s.id} className="border-b border-line/60 last:border-0">
              <td className="px-5 py-1 tabular-nums text-muted">{s.seatNo}</td>
              <td className="font-medium">{s.name}</td>
              {exam.subjects.map((sub, ci) => {
                const v = byStudent.get(s.id!)?.[sub.name];
                const fail = typeof v === 'number' && (v / sub.full) * 100 < st.passLine;
                return (
                  <td key={sub.name} className="px-1 py-1 text-center">
                    <input
                      key={`${s.id}-${sub.name}-${v ?? ''}`}
                      data-r={ri}
                      data-c={ci}
                      className={`input w-20 py-1 text-center tabular-nums ${fail ? 'text-danger' : ''}`}
                      inputMode="decimal"
                      defaultValue={typeof v === 'number' ? v : ''}
                      onKeyDown={(e) => onKey(e, ri, ci)}
                      onBlur={(e) => {
                        const before = typeof v === 'number' ? String(v) : '';
                        if (e.target.value.trim() !== before) saveCell(s.id!, sub.name, e.target.value);
                      }}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ───────── 新增／編輯考試 ─────────

const EXAM_NAMES = ['第一次評量', '期中評量', '第二次評量', '期末評量', '平時小考'];

function ExamModal({
  cls,
  exam,
  onClose,
  onSaved,
  onDeleted,
}: {
  cls: ClassInfo;
  exam: Exam | null;
  onClose: () => void;
  onSaved: (id: number, isNew: boolean) => void;
  onDeleted?: () => void;
}) {
  const toast = useToast();
  const allSubjects = classOptions(cls).subjects;
  const [name, setName] = useState(exam?.name ?? EXAM_NAMES[0]);
  const [date, setDate] = useState(exam?.date ?? todayStr());
  const [subjects, setSubjects] = useState(exam?.subjects ?? allSubjects.slice(0, 5).map((s) => ({ name: s, full: 100 })));
  const [confirmDel, setConfirmDel] = useState(false);

  const toggle = (s: string) =>
    setSubjects(subjects.some((x) => x.name === s) ? subjects.filter((x) => x.name !== s) : [...subjects, { name: s, full: 100 }]);

  const save = async () => {
    const data = { name: name.trim(), date, subjects };
    if (exam) {
      await db.exams.update(exam.id!, data);
      onSaved(exam.id!, false);
    } else {
      const id = await db.exams.add({ ...data, classId: cls.id! });
      onSaved(id, true);
    }
    toast(exam ? '已更新考試' : '已建立，開始輸入成績吧');
    onClose();
  };

  const remove = async () => {
    await db.transaction('rw', db.exams, db.scores, async () => {
      await db.scores.where('examId').equals(exam!.id!).delete();
      await db.exams.delete(exam!.id!);
    });
    toast('已刪除考試');
    onDeleted?.();
    onClose();
  };

  return (
    <Modal
      title={exam ? '編輯考試' : '新增考試'}
      onClose={onClose}
      footer={
        <>
          {exam &&
            (confirmDel ? (
              <span className="mr-auto flex items-center gap-2 text-sm">
                連同成績一起刪除？
                <button className="btn-danger py-1" onClick={remove}>
                  刪除
                </button>
              </span>
            ) : (
              <button className="mr-auto text-sm text-muted hover:text-danger" onClick={() => setConfirmDel(true)}>
                刪除這次考試
              </button>
            ))}
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" disabled={!name.trim() || !subjects.length} onClick={save}>
            儲存
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">考試名稱</label>
            <input className="input" list="exam-names" value={name} onChange={(e) => setName(e.target.value)} />
            <datalist id="exam-names">
              {EXAM_NAMES.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="label">日期</label>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="label">考哪些科目</label>
          <div className="flex flex-wrap gap-1.5">
            {[...new Set([...allSubjects, ...subjects.map((s) => s.name)])].map((s) => (
              <button key={s} className="filter-btn" aria-pressed={subjects.some((x) => x.name === s)} onClick={() => toggle(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
        {subjects.length > 0 && (
          <div>
            <label className="label">滿分（大部分是 100）</label>
            <div className="flex flex-wrap gap-3">
              {subjects.map((s, i) => (
                <label key={s.name} className="flex items-center gap-1.5 text-sm">
                  {s.name}
                  <input
                    className="input w-16 py-1 text-center"
                    type="number"
                    min={1}
                    value={s.full}
                    onChange={(e) => setSubjects(subjects.map((x, j) => (j === i ? { ...x, full: Math.max(1, Number(e.target.value)) } : x)))}
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ───────── 匯入 ─────────

function ImportModal({ exam, students, onClose }: { exam: Exam; students: Student[]; onClose: () => void }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof parseScoreFile>> | null>(null);

  const load = async (f?: File) => {
    if (!f) return;
    try {
      setResult(await parseScoreFile(f, exam.subjects.map((s) => s.name), students));
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  const run = async () => {
    if (!result) return;
    await db.transaction('rw', db.scores, async () => {
      for (const m of result.matched) {
        const existing = await db.scores.where('[examId+studentId]').equals([exam.id!, m.studentId]).first();
        if (existing) await db.scores.update(existing.id!, { scores: { ...existing.scores, ...m.scores } });
        else await db.scores.add({ examId: exam.id!, studentId: m.studentId, scores: m.scores });
      }
    });
    toast(`已匯入 ${result.matched.length} 位學生的成績`);
    onClose();
  };

  return (
    <Modal
      title={`匯入「${exam.name}」成績`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" disabled={!result?.matched.length} onClick={run}>
            匯入 {result?.matched.length ?? 0} 人
          </button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <p className="text-muted">
          Excel 第一列要有「座號」或「姓名」，以及科目名稱（{exam.subjects.map((s) => s.name).join('、')}）。空白格會當成缺考，已經輸入的成績會被覆蓋。
        </p>
        <div className="flex gap-2">
          <button className="btn" onClick={() => downloadScoreTemplate(exam.name, exam.subjects.map((s) => s.name), students)}>
            下載範本（已填好名單）
          </button>
          <button className="btn-primary" onClick={() => fileRef.current?.click()}>
            選擇檔案
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            hidden
            onChange={(e) => {
              load(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
        {result && (
          <div className="space-y-1 rounded-xl bg-paper p-3">
            <p>✓ 對應到 {result.matched.length} 位學生</p>
            <p>✓ 讀到科目：{result.foundSubjects.join('、')}</p>
            {result.missingSubjects.length > 0 && <p className="text-amber-700">⚠ 檔案裡沒有：{result.missingSubjects.join('、')}（這些科目不會變動）</p>}
            {result.unmatched.length > 0 && <p className="text-danger">✗ 對不到名單的：{result.unmatched.join('、')}</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}

// ───────── 門檻設定 ─────────

function SettingsModal({ cls, st, onClose }: { cls: ClassInfo; st: ScoreSettings; onClose: () => void }) {
  const [v, setV] = useState(st);
  const field = (k: keyof ScoreSettings, label: string, unit: string) => (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <span className="flex items-center gap-1.5">
        <input className="input w-20 py-1 text-center" type="number" min={0} value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} />
        <span className="w-8 text-muted">{unit}</span>
      </span>
    </label>
  );
  return (
    <Modal
      title="成績分析門檻"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn-primary"
            onClick={async () => {
              await db.classes.update(cls.id!, { scoreSettings: v });
              onClose();
            }}
          >
            儲存
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {field('passLine', '及格線', '分')}
        {field('excellentLine', '優秀線', '分')}
        {field('progressUp', '名次上升幾名以上算進步', '名')}
        {field('regressDown', '名次下降幾名以上算退步', '名')}
        {field('borderGap', '及格線下幾分內算臨界', '分')}
        {field('biasGap', '單科比自己平均低幾分算偏科', '分')}
        <p className="text-xs text-muted">滿分不是 100 的科目，會先換算成百分制再比較。</p>
      </div>
    </Modal>
  );
}

// ───────── 話術 ─────────

function ScriptModal({ cls, text, student, onClose, onLogged }: { cls: ClassInfo; text: string; student: Student; onClose: () => void; onLogged: () => void }) {
  const toast = useToast();
  const [t, setT] = useState(text);
  return (
    <Modal
      title={`給 ${student.name} 家長的話`}
      onClose={onClose}
      footer={
        <>
          <button
            className="btn mr-auto"
            onClick={async () => {
              await db.ledger.add({
                classId: cls.id!,
                module: 'parents',
                date: todayStr(),
                studentId: student.id,
                data: { way: 'LINE 訊息', topic: '學習狀況', content: t, response: '' },
                createdAt: Date.now(),
              });
              onLogged();
              onClose();
            }}
          >
            記到家校溝通
          </button>
          <button
            className="btn-primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(t);
                toast('已複製，可以貼到 LINE 或聯絡簿');
              } catch {
                toast('複製失敗，請手動選取文字', 'error');
              }
            }}
          >
            複製
          </button>
        </>
      }
    >
      <p className="mb-2 text-xs text-muted">這是範本，可以直接修改。【】裡的地方記得換成你的觀察。</p>
      <textarea className="input leading-relaxed" rows={7} value={t} onChange={(e) => setT(e.target.value)} />
    </Modal>
  );
}
