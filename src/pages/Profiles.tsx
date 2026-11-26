import { useRef, useState } from 'react';
import { db, type ClassInfo, type Student } from '../db';
import { Modal } from '../components/Modal';
import { MODULE_LABEL, recordSummary, useClassFacts, type StudentFacts } from '../lib/facts';
import { setFocusStudent, takeFocusStudent } from '../lib/focus';
import { shortDate } from '../lib/date';
import { Empty } from '../components/ui';
import type { PageKey } from '../nav';

const GRADE_COLOR: Record<string, string> = { 甲: 'bg-emerald-500', 乙: 'bg-sky-400', 丙: 'bg-amber-400', 丁: 'bg-orange-500', 未交: 'bg-danger' };
const MODULE_TONE: Record<string, string> = {
  discipline: 'bg-red-50 text-red-700',
  talks: 'bg-sky-50 text-sky-700',
  counseling: 'bg-violet-50 text-violet-700',
  safety: 'bg-orange-50 text-orange-700',
  events: 'bg-emerald-50 text-emerald-700',
  parents: 'bg-amber-50 text-amber-800',
};

export function Profiles({ cls, onNavigate }: { cls: ClassInfo; onNavigate: (p: PageKey) => void }) {
  const data = useClassFacts(cls);
  const [sel, setSel] = useState<number | null>(() => takeFocusStudent());
  const [q, setQ] = useState('');
  const [measuring, setMeasuring] = useState(false);
  if (!data) return null;
  const { students, facts } = data;

  const head = (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="page-title">學生檔案</h1>
        <p className="page-sub">一位學生這學期的出勤、作業、積分、成績和所有紀錄，集中在一頁。</p>
      </div>
      {!!students.length && (
        <button className="btn" onClick={() => setMeasuring(true)}>
          📏 量身高體重
        </button>
      )}
      {measuring && <MeasureModal students={students} onClose={() => setMeasuring(false)} onSeating={() => onNavigate('seating')} />}
    </div>
  );
  if (!students.length)
    return (
      <div className="space-y-5">
        {head}
        <div className="card">
          <Empty>先到「班級名單」加入學生</Empty>
        </div>
      </div>
    );

  const current = facts.get(sel ?? students[0].id!) ?? facts.get(students[0].id!)!;
  const list = students.filter((s) => !q.trim() || s.name.includes(q.trim()) || String(s.seatNo) === q.trim());

  return (
    <div className="space-y-5">
      {head}
      <div className="flex items-start gap-4">
        {/* 學生清單 */}
        <div className="card sticky top-4 w-52 shrink-0 p-2">
          <input className="input mb-2" placeholder="搜尋姓名或座號" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="max-h-[70vh] space-y-0.5 overflow-y-auto">
            {list.map((s) => {
              const f = facts.get(s.id!)!;
              const flag = s.tags.includes('需要關注') || f.records.some((r) => r.module === 'counseling');
              return (
                <button
                  key={s.id}
                  onClick={() => setSel(s.id!)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${
                    current.s.id === s.id ? 'bg-ink text-white' : 'hover:bg-brand-soft/50'
                  }`}
                >
                  <span className={`w-5 text-right text-xs tabular-nums ${current.s.id === s.id ? 'text-white/70' : 'text-muted'}`}>{s.seatNo}</span>
                  <span className="flex-1">{s.name}</span>
                  {flag && <span className="h-1.5 w-1.5 rounded-full bg-danger" title="需要關注" />}
                </button>
              );
            })}
          </div>
        </div>
        <Detail f={current} onComment={() => (setFocusStudent(current.s.id!), onNavigate('comments'))} onRoster={() => onNavigate('roster')} />
      </div>
    </div>
  );
}

function Detail({ f, onComment, onRoster }: { f: StudentFacts; onComment: () => void; onRoster: () => void }) {
  const { s } = f;
  const last = f.exams.filter((e) => e.avgPct !== null);
  return (
    <div className="min-w-0 flex-1 space-y-4">
      {/* 基本資料 */}
      <div className="card flex flex-wrap items-start gap-5">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand text-2xl font-black">{s.name.slice(-1)}</span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-2xl font-bold">{s.name}</span>
            <span className="text-sm text-muted">
              {s.seatNo} 號・{s.gender || '—'}
              {s.groupNo ? `・第 ${s.groupNo} 組` : ''}
            </span>
            {s.role && <span className="chip bg-ink text-white">{s.role}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <label className="flex items-center gap-1.5">
              <span className="text-muted">身高</span>
              <BodyInput s={s} field="height" />
              <span className="text-muted">cm</span>
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-muted">體重</span>
              <BodyInput s={s} field="weight" />
              <span className="text-muted">kg</span>
            </label>
          </div>
          {!!s.tags.length && (
            <div className="flex flex-wrap gap-1">
              {s.tags.map((t) => (
                <span key={t} className={`chip ${t === '需要關注' ? 'bg-red-50 text-red-700' : 'bg-brand-soft'}`}>
                  {t}
                </span>
              ))}
            </div>
          )}
          <div className="text-sm text-muted">
            家長：{s.parentName || '—'}　{s.parentPhone || ''}　{s.address}
          </div>
          {s.note && <div className="text-sm">備註：{s.note}</div>}
        </div>
        <div className="flex flex-col gap-2">
          <button className="btn-primary" onClick={onComment}>
            寫期末評語
          </button>
          <button className="btn" onClick={onRoster}>
            編輯基本資料
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {/* 出勤 */}
        <div className="card">
          <div className="mb-2 text-sm font-bold">出勤</div>
          {f.attendance.rolledDays ? (
            <>
              <div className="text-3xl font-bold tabular-nums">
                {f.attendance.absentDays ? `${f.attendance.absentDays} 天` : '全勤'}
              </div>
              <div className="mt-1 text-xs text-muted">本學期點名 {f.attendance.rolledDays} 天</div>
              <div className="mt-2 flex flex-wrap gap-1">
                {Object.entries(f.attendance.byStatus).map(([k, v]) => (
                  <span key={k} className="chip bg-paper">
                    {k} {v}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">還沒有點名紀錄</p>
          )}
        </div>
        {/* 作業 */}
        <div className="card">
          <div className="mb-2 text-sm font-bold">作業</div>
          {f.hw.total ? (
            <>
              <div className="text-3xl font-bold tabular-nums">{Math.round((f.hw.rate ?? 0) * 100)}%</div>
              <div className="mt-1 text-xs text-muted">
                繳交率・共 {f.hw.total} 份，未交 {f.hw.missing} 份
              </div>
              <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-paper">
                {(['甲', '乙', '丙', '丁', '未交'] as const).map((g) =>
                  f.hw.grades[g] ? <div key={g} className={GRADE_COLOR[g]} style={{ width: `${(f.hw.grades[g] / f.hw.total) * 100}%` }} title={`${g} ${f.hw.grades[g]}`} /> : null,
                )}
              </div>
              <div className="mt-1.5 flex gap-2 text-[11px] text-muted">
                {(['甲', '乙', '丙', '丁', '未交'] as const).map((g) => (
                  <span key={g}>
                    {g} {f.hw.grades[g]}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">還沒有作業紀錄</p>
          )}
        </div>
        {/* 積分 */}
        <div className="card">
          <div className="mb-2 text-sm font-bold">紀律積分</div>
          <div className={`text-3xl font-bold tabular-nums ${f.points.net < 0 ? 'text-danger' : ''}`}>
            {f.points.net > 0 ? '+' : ''}
            {f.points.net}
          </div>
          <div className="mt-1 text-xs text-muted">
            加 <span className="text-emerald-600">+{f.points.plus}</span>・扣 <span className="text-danger">{f.points.minus}</span>
          </div>
          <div className="mt-2 space-y-0.5 text-xs">
            {f.points.topPlus.map(([r, n]) => (
              <div key={r} className="text-emerald-700">
                👍 {r} × {n}
              </div>
            ))}
            {f.points.topMinus.slice(0, 2).map(([r, n]) => (
              <div key={r} className="text-danger">
                ⚠ {r} × {n}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 成績 */}
      <div className="card">
        <div className="mb-3 text-sm font-bold">考試成績（百分制平均與名次）</div>
        {!last.length ? (
          <p className="text-sm text-muted">還沒有考試成績</p>
        ) : (
          <div className="flex items-end gap-3">
            {f.exams.map((e, i) => {
              const prev = f.exams[i - 1];
              const move = prev?.rank && e.rank ? prev.rank - e.rank : 0;
              return (
                <div key={e.name + e.date} className="flex flex-1 flex-col items-center gap-1">
                  <div className="text-sm font-bold tabular-nums">{e.avgPct !== null ? e.avgPct.toFixed(1) : '缺考'}</div>
                  <div className="flex h-28 w-full max-w-[3.5rem] items-end rounded-lg bg-paper">
                    <div className="w-full rounded-lg bg-brand" style={{ height: `${e.avgPct ?? 0}%` }} />
                  </div>
                  <div className="text-xs">{e.name}</div>
                  <div className="text-[11px] tabular-nums text-muted">
                    {e.rank ? `第 ${e.rank} / ${e.n} 名` : '—'}
                    {move > 0 && <span className="ml-1 text-emerald-600">↑{move}</span>}
                    {move < 0 && <span className="ml-1 text-danger">↓{-move}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 紀錄時間軸 */}
      <div className="card">
        <div className="mb-3 text-sm font-bold">紀錄時間軸（{f.records.length} 筆）</div>
        {!f.records.length ? (
          <p className="text-sm text-muted">這學期還沒有談話、輔導、家長聯絡等紀錄</p>
        ) : (
          <ol className="relative space-y-3 border-l border-line pl-5">
            {f.records.map((r) => (
              <li key={r.id} className="relative">
                <span className="absolute -left-[1.6rem] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-brand" />
                <div className="flex items-center gap-2 text-xs">
                  <span className="tabular-nums text-muted">{shortDate(r.date)}</span>
                  <span className={`chip ${MODULE_TONE[r.module] ?? 'bg-paper'}`}>{MODULE_LABEL[r.module] ?? r.module}</span>
                </div>
                <p className="mt-0.5 text-sm">{recordSummary(r)}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

// ───── 身高體重 ─────

const BODY_RANGE = { height: [80, 230], weight: [10, 150] } as const;
type BodyField = keyof typeof BODY_RANGE;

/** 輸入值轉數字；空白＝清除，超出合理範圍回 null（不存） */
function parseBody(field: BodyField, raw: string): number | undefined | null {
  const t = raw.trim();
  if (!t) return undefined;
  const n = Math.round(Number(t) * 10) / 10;
  const [lo, hi] = BODY_RANGE[field];
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
}

/** 一格身高或體重：離開欄位或按 Enter 就存 */
function BodyInput({
  s,
  field,
  className = '',
  onEnter,
  inputRef,
}: {
  s: Student;
  field: BodyField;
  className?: string;
  onEnter?: () => void;
  inputRef?: (el: HTMLInputElement | null) => void;
}) {
  const [bad, setBad] = useState(false);
  const save = (raw: string) => {
    const v = parseBody(field, raw);
    if (v === null) return setBad(true);
    setBad(false);
    if (v !== s[field]) db.students.update(s.id!, field === 'height' ? { height: v } : { weight: v });
  };
  return (
    <input
      key={`${s.id}-${s[field] ?? ''}`}
      ref={inputRef}
      type="number"
      step={field === 'weight' ? 0.1 : 1}
      inputMode="decimal"
      defaultValue={s[field] ?? ''}
      placeholder="—"
      title={bad ? `數字怪怪的（合理範圍 ${BODY_RANGE[field][0]}–${BODY_RANGE[field][1]}）` : undefined}
      className={`input w-20 py-1 text-right tabular-nums ${bad ? 'border-danger bg-danger/5' : ''} ${className}`}
      onBlur={(e) => save(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          save(e.currentTarget.value);
          onEnter?.();
        }
      }}
    />
  );
}

/** 全班一起量：一列一位，按 Enter 跳到下一位同一欄 */
function MeasureModal({ students, onClose, onSeating }: { students: Student[]; onClose: () => void; onSeating: () => void }) {
  const refs = useRef<Record<string, HTMLInputElement | null>>({});
  const focus = (i: number, f: BodyField) => {
    const el = refs.current[`${i}-${f}`];
    el?.focus();
    el?.select();
  };
  const done = students.filter((s) => s.height && s.weight).length;
  return (
    <Modal
      title="量身高體重"
      wide
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto text-sm text-muted">
            已填 {done} / {students.length} 人
          </span>
          <button className="btn" onClick={onSeating}>
            去排座位
          </button>
          <button className="btn-primary" onClick={onClose}>
            完成
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted">輸入完按 Enter 會跳到下一位，離開欄位就自動存。身高單位公分、體重單位公斤。</p>
      <div className="max-h-[60vh] overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-card text-left text-xs text-muted">
            <tr>
              <th className="w-12 py-2">座號</th>
              <th className="py-2">姓名</th>
              <th className="w-12 py-2">性別</th>
              <th className="w-28 py-2 text-right">身高 (cm)</th>
              <th className="w-28 py-2 text-right">體重 (kg)</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s, i) => (
              <tr key={s.id} className="border-t border-line/60">
                <td className="py-1 tabular-nums text-muted">{s.seatNo}</td>
                <td className="py-1 font-medium">{s.name}</td>
                <td className="py-1">{s.gender}</td>
                {(['height', 'weight'] as const).map((f) => (
                  <td key={f} className="py-1 text-right">
                    <BodyInput
                      s={s}
                      field={f}
                      className="ml-auto"
                      inputRef={(el) => (refs.current[`${i}-${f}`] = el)}
                      onEnter={() => (i + 1 < students.length ? focus(i + 1, f) : f === 'height' && focus(0, 'weight'))}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
