import { useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo, type LedgerEntry, type Student } from '../db';
import { fieldOptions, type FieldDef, type LedgerConfig } from '../lib/ledgers';
import { mondayOf, addDays, shortDate, todayStr } from '../lib/date';
import { exportRows } from '../lib/excel';
import { Empty, StatRow } from './ui';
import { Modal } from './Modal';
import { Donut } from './Donut';
import { useToast } from './Toast';

type Range = 'upcoming' | 'week' | 'month' | 'all';

/** 讀取某台帳的全部紀錄 */
export function useLedger(cls: ClassInfo, module: string) {
  return useLiveQuery(() => db.ledger.where('[classId+module]').equals([cls.id!, module]).toArray(), [cls.id, module]);
}

export function LedgerPage({
  cls,
  config,
  embedded,
  extra,
}: {
  cls: ClassInfo;
  config: LedgerConfig;
  extra?: ReactNode; // 放在統計數字下面的額外區塊（例：輔導月統計）
  embedded?: boolean; // 嵌在其他頁面時不顯示大標題
}) {
  const toast = useToast();
  const today = todayStr();
  const students = useLiveQuery(() => db.students.where('classId').equals(cls.id!).sortBy('seatNo'), [cls.id]) ?? [];
  const entries = useLedger(cls, config.module) ?? [];
  const [range, setRange] = useState<Range>(config.order === 'asc' ? 'upcoming' : 'month');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [cat, setCat] = useState<string>('all');
  const [studentId, setStudentId] = useState<number | 'all'>('all');
  const [q, setQ] = useState('');
  const [hideDone, setHideDone] = useState(false);
  const [editing, setEditing] = useState<LedgerEntry | 'new' | null>(null);

  const nameOf = useMemo(() => new Map(students.map((s) => [s.id!, s])), [students]);
  const catField = config.fields.find((f) => f.key === config.categoryField);
  const tableFields = config.fields.filter((f) => f.inTable && f.type !== 'time');
  const hasTime = config.fields.some((f) => f.type === 'time');

  // 期間篩選
  const ws = mondayOf(today);
  const inRange = (e: LedgerEntry) =>
    range === 'all'
      ? true
      : range === 'month'
        ? e.date.startsWith(month)
        : range === 'week'
          ? e.date >= ws && e.date <= addDays(ws, 6)
          : e.date >= today || (config.doneField ? !e.data[config.doneField] : false); // 即將到來＋過期未完成

  const periodEntries = entries.filter(inRange);
  const shown = periodEntries
    .filter((e) => cat === 'all' || e.data[config.categoryField!] === cat)
    .filter((e) => studentId === 'all' || e.studentId === studentId)
    .filter((e) => !hideDone || !config.doneField || !e.data[config.doneField])
    .filter((e) => {
      const k = q.trim();
      if (!k) return true;
      const name = e.studentId ? nameOf.get(e.studentId)?.name ?? '' : '';
      return name.includes(k) || Object.values(e.data).some((v) => typeof v === 'string' && v.includes(k));
    })
    .sort((a, b) => {
      const ka = a.date + String(a.data.time ?? '');
      const kb = b.date + String(b.data.time ?? '');
      return config.order === 'asc' ? ka.localeCompare(kb) : kb.localeCompare(ka) || b.id! - a.id!;
    });

  const cats = catField ? [...new Set([...fieldOptions(cls, config.module, catField), ...periodEntries.map((e) => String(e.data[catField.key] ?? ''))])].filter(Boolean) : [];
  const stats = config.stats(entries, { students, today, month: today.slice(0, 7) });

  const chartData = useMemo(() => {
    if (!config.chart || !catField) return [];
    const m = new Map<string, number>();
    for (const e of periodEntries) {
      const k = String(e.data[catField.key] || '未分類');
      m.set(k, (m.get(k) ?? 0) + (config.chart.valueField ? Number(e.data[config.chart.valueField]) || 0 : 1));
    }
    return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  }, [periodEntries, config.chart, catField]);

  const toggleDone = (e: LedgerEntry) => db.ledger.update(e.id!, { data: { ...e.data, [config.doneField!]: !e.data[config.doneField!] } });

  const doExport = () => {
    const headers = ['日期', ...(config.student !== 'none' ? ['座號', '學生'] : []), ...config.fields.map((f) => f.label)];
    const rows = shown.map((e) => {
      const s = e.studentId ? nameOf.get(e.studentId) : undefined;
      return [
        e.date,
        ...(config.student !== 'none' ? [s?.seatNo ?? '', s?.name ?? ''] : []),
        ...config.fields.map((f) => (f.type === 'checkbox' ? (e.data[f.key] ? '是' : '') : e.data[f.key] ?? '')),
      ];
    });
    exportRows(`${cls.name}_${config.title}_${today}.xlsx`, headers, rows);
    toast(`已匯出 ${rows.length} 筆`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {embedded ? <h2 className="text-lg font-bold">{config.title}</h2> : <h1 className="page-title">{config.title}</h1>}
          <p className="page-sub">{config.subtitle}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn" disabled={!shown.length} onClick={doExport}>
            匯出 Excel
          </button>
          <button className="btn-primary" disabled={config.student === 'required' && !students.length} onClick={() => setEditing('new')}>
            ＋ 新增紀錄
          </button>
        </div>
      </div>

      {config.privacy && <p className="rounded-xl bg-brand-soft/60 px-4 py-2 text-sm">🔒 {config.privacy}</p>}

      <StatRow items={stats} />

      {extra}

      {config.chart && (
        <div className="card">
          <div className="mb-3 font-bold">
            {config.chart.title}
            <span className="ml-2 text-xs font-normal text-muted">（依下方選的期間）</span>
          </div>
          <Donut
            data={chartData}
            unit={config.chart.unit}
            format={config.chart.unit === '分鐘' ? (v) => (v >= 60 ? `${(v / 60).toFixed(1)} 小時` : `${v} 分鐘`) : undefined}
          />
        </div>
      )}

      <div className="card p-0">
        <div className="space-y-2 border-b border-line px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="seg">
              {(config.order === 'asc' ? (['upcoming', 'week', 'month', 'all'] as Range[]) : (['month', 'all'] as Range[])).map((r) => (
                <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>
                  {{ upcoming: '即將到來', week: '本週', month: '依月份', all: '全部' }[r]}
                </button>
              ))}
            </div>
            {range === 'month' && (
              <input type="month" className="input w-40" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
            )}
            {config.student !== 'none' && (
              <select className="input w-36" value={studentId} onChange={(e) => setStudentId(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
                <option value="all">全部學生</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.seatNo} {s.name}
                  </option>
                ))}
              </select>
            )}
            <input className="input w-44" placeholder="搜尋內容" value={q} onChange={(e) => setQ(e.target.value)} />
            {config.doneField && (
              <label className="ml-1 flex items-center gap-1.5 text-sm text-muted">
                <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />
                隱藏已完成
              </label>
            )}
          </div>
          {cats.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button className="filter-btn" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>
                全部 {periodEntries.length}
              </button>
              {cats.map((c) => (
                <button key={c} className="filter-btn" aria-pressed={cat === c} onClick={() => setCat(c)}>
                  {c} {periodEntries.filter((e) => e.data[config.categoryField!] === c).length}
                </button>
              ))}
            </div>
          )}
        </div>

        {!shown.length ? (
          <Empty>{entries.length ? '沒有符合條件的紀錄' : '還沒有紀錄，按右上角「＋ 新增紀錄」開始'}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr className="border-b border-line">
                  {config.doneField && <th className="w-10 pl-5"></th>}
                  <th className={`py-2 ${config.doneField ? '' : 'pl-5'}`}>日期</th>
                  {config.student !== 'none' && <th>學生</th>}
                  {tableFields.map((f) => (
                    <th key={f.key} className={f.type === 'checkbox' ? 'text-center' : ''}>
                      {f.label}
                    </th>
                  ))}
                  <th className="w-16"></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => {
                  const done = config.doneField ? !!e.data[config.doneField] : false;
                  const overdue = config.doneField && !done && e.date < today;
                  return (
                    <tr
                      key={e.id}
                      className={`group cursor-pointer border-b border-line/60 align-top last:border-0 hover:bg-brand-soft/30 ${
                        e.date === today ? 'bg-brand-soft/20' : ''
                      } ${done ? 'text-muted line-through decoration-muted/40' : ''}`}
                      onClick={() => setEditing(e)}
                    >
                      {config.doneField && (
                        <td className="pl-5 pt-2">
                          <button
                            onClick={(ev) => {
                              ev.stopPropagation();
                              toggleDone(e);
                            }}
                            className={`flex h-5 w-5 items-center justify-center rounded-full border-2 text-xs ${
                              done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-line hover:border-emerald-500'
                            }`}
                            aria-label={done ? '標為未完成' : '標為完成'}
                          >
                            {done && '✓'}
                          </button>
                        </td>
                      )}
                      <td className={`whitespace-nowrap py-2 pr-3 tabular-nums ${config.doneField ? '' : 'pl-5'}`}>
                        {shortDate(e.date)}
                        {hasTime && e.data.time ? <span className="ml-1 text-muted">{String(e.data.time)}</span> : null}
                        {overdue && <span className="chip ml-1 bg-red-50 text-red-700 no-underline">過期</span>}
                      </td>
                      {config.student !== 'none' && (
                        <td className="whitespace-nowrap pr-3 font-medium">{e.studentId ? nameOf.get(e.studentId)?.name ?? '（已刪除）' : <span className="text-muted">全班</span>}</td>
                      )}
                      {tableFields.map((f) => (
                        <td key={f.key} className={`py-2 pr-3 ${f.type === 'checkbox' ? 'text-center' : ''}`}>
                          <Cell f={f} v={e.data[f.key]} />
                        </td>
                      ))}
                      <td className="pr-5 pt-2 text-right text-xs text-muted opacity-0 group-hover:opacity-100">編輯</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <LedgerModal cls={cls} config={config} students={students} entry={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function Cell({ f, v }: { f: FieldDef; v: unknown }) {
  if (v === undefined || v === null || v === '') return <span className="text-line">—</span>;
  switch (f.type) {
    case 'checkbox':
      return v ? <span className="text-emerald-600">✓</span> : null;
    case 'select':
      return <span className={`chip ${v === '高' ? 'bg-red-50 text-red-700' : 'bg-paper'}`}>{String(v)}</span>;
    case 'textarea':
      return <span className="line-clamp-2 whitespace-pre-wrap text-muted">{String(v)}</span>;
    case 'date':
      return <span className="tabular-nums">{shortDate(String(v))}</span>;
    case 'number':
      return (
        <span className="tabular-nums">
          {String(v)}
          {f.suffix && <span className="ml-0.5 text-xs text-muted">{f.suffix}</span>}
        </span>
      );
    default:
      return <span>{String(v)}</span>;
  }
}

/** 新增／編輯紀錄的表單。preset 用來從其他頁面帶入預設值（例如家長名冊點「記一筆」） */
export function LedgerModal({
  cls,
  config,
  students,
  entry,
  preset,
  onClose,
}: {
  cls: ClassInfo;
  config: LedgerConfig;
  students: Student[];
  entry: LedgerEntry | null;
  preset?: { studentId?: number; data?: Record<string, unknown> };
  onClose: () => void;
}) {
  const toast = useToast();
  const [date, setDate] = useState(entry?.date ?? todayStr());
  const [studentId, setStudentId] = useState<number | undefined>(
    entry ? entry.studentId : preset?.studentId ?? (config.student === 'required' ? students[0]?.id : undefined),
  );
  const [data, setData] = useState<Record<string, unknown>>(() => {
    if (entry) return { ...entry.data };
    const init: Record<string, unknown> = {};
    for (const f of config.fields) if (f.type === 'select') init[f.key] = fieldOptions(cls, config.module, f)[0] ?? '';
    return { ...init, ...preset?.data };
  });
  const [confirmDel, setConfirmDel] = useState(false);
  const set = (k: string, v: unknown) => setData((d) => ({ ...d, [k]: v }));

  const missing = config.fields.filter((f) => f.required && !String(data[f.key] ?? '').trim());
  const valid = !!date && !missing.length && (config.student !== 'required' || !!studentId);

  const save = async () => {
    if (entry) await db.ledger.update(entry.id!, { date, studentId, data });
    else await db.ledger.add({ classId: cls.id!, module: config.module, date, studentId, data, createdAt: Date.now() });
    toast(entry ? '已更新' : '已新增');
    onClose();
  };

  const remove = async () => {
    await db.ledger.delete(entry!.id!);
    toast('已刪除');
    onClose();
  };

  return (
    <Modal
      title={`${entry ? '編輯' : '新增'}${config.title}`}
      onClose={onClose}
      wide
      footer={
        <>
          {entry &&
            (confirmDel ? (
              <span className="mr-auto flex items-center gap-2 text-sm">
                確定刪除？
                <button className="btn-danger py-1" onClick={remove}>
                  刪除
                </button>
                <button className="text-xs text-muted" onClick={() => setConfirmDel(false)}>
                  取消
                </button>
              </span>
            ) : (
              <button className="mr-auto text-sm text-muted hover:text-danger" onClick={() => setConfirmDel(true)}>
                刪除這筆
              </button>
            ))}
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" disabled={!valid} onClick={save}>
            儲存
          </button>
        </>
      }
    >
      {!entry && config.templates && (
        <div className="mb-4 rounded-xl bg-paper p-3">
          <div className="mb-2 text-xs text-muted">常用範本（點了會帶入，再自己修改）</div>
          <div className="flex flex-wrap gap-1.5">
            {config.templates.map((t) => (
              <button key={t.label} className="filter-btn bg-card" onClick={() => setData((d) => ({ ...d, ...t.data }))}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">日期 *</label>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        {config.student !== 'none' && (
          <div>
            <label className="label">學生{config.student === 'required' ? ' *' : '（選填，不選代表全班）'}</label>
            <select className="input" value={studentId ?? ''} onChange={(e) => setStudentId(e.target.value ? Number(e.target.value) : undefined)}>
              {config.student === 'optional' && <option value="">全班／不指定</option>}
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.seatNo} {s.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {config.fields.map((f) => (
          <FieldInput key={f.key} f={f} value={data[f.key]} options={fieldOptions(cls, config.module, f)} onChange={(v) => set(f.key, v)} />
        ))}
      </div>
    </Modal>
  );
}

function FieldInput({ f, value, options, onChange }: { f: FieldDef; value: unknown; options: string[]; onChange: (v: unknown) => void }) {
  const label = (
    <label className="label">
      {f.label}
      {f.required && ' *'}
    </label>
  );
  const span = f.wide || f.type === 'textarea' ? 'col-span-2' : '';
  switch (f.type) {
    case 'select': {
      const choices = [...new Set([...options, ...(value ? [String(value)] : [])])];
      return (
        <div className="col-span-2">
          {label}
          <div className="flex flex-wrap gap-1.5">
            {choices.map((o) => (
              <button key={o} type="button" className="filter-btn" aria-pressed={value === o} onClick={() => onChange(o)}>
                {o}
              </button>
            ))}
          </div>
        </div>
      );
    }
    case 'textarea':
      return (
        <div className={span}>
          {label}
          <textarea className="input" rows={3} placeholder={f.placeholder} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
        </div>
      );
    case 'checkbox':
      return (
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
          {f.label}
        </label>
      );
    case 'number':
      return (
        <div className={span}>
          {label}
          <div className="flex items-center gap-2">
            <input
              className="input"
              type="number"
              min={0}
              value={value === undefined || value === '' ? '' : Number(value)}
              onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
            />
            {f.suffix && <span className="shrink-0 text-sm text-muted">{f.suffix}</span>}
          </div>
        </div>
      );
    default:
      return (
        <div className={span}>
          {label}
          <input
            className="input"
            type={f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : 'text'}
            placeholder={f.placeholder}
            value={String(value ?? '')}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      );
  }
}
