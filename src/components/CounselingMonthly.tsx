import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo, type LedgerEntry, type Student } from '../db';
import { parseDate, shortDate, todayStr } from '../lib/date';
import { exportRows } from '../lib/excel';
import { setFocusStudent } from '../lib/focus';
import { Empty } from './ui';
import { useToast } from './Toast';
import type { PageKey } from '../nav';

type Source = 'all' | 'counseling' | 'talks';
const SOURCE_LABEL = { counseling: '輔導', talks: '談話' } as const;

interface Hit {
  date: string;
  source: 'counseling' | 'talks';
  type: string;
  risk?: string;
}

interface Row {
  s: Student;
  hits: Hit[];
  types: [string, number][];
  high: boolean;
  freq: string;
}

const typeOf = (e: LedgerEntry) => String((e.module === 'counseling' ? e.data.concern : e.data.kind) || '未分類');

function shiftMonth(m: string, n: number) {
  const d = parseDate(m + '-01');
  d.setMonth(d.getMonth() + n);
  return todayStr(d).slice(0, 7);
}

/** 頻率：平均幾天一次；只有 1 次或都在同一天就直接說 */
function frequency(dates: string[]) {
  const uniq = [...new Set(dates)].sort();
  if (dates.length === 1) return '本月 1 次';
  if (uniq.length === 1) return `同一天 ${dates.length} 次`;
  const span = (parseDate(uniq[uniq.length - 1]).getTime() - parseDate(uniq[0]).getTime()) / 86400000;
  const gap = Math.max(1, Math.round(span / (dates.length - 1)));
  return `約每 ${gap} 天 1 次`;
}

/** 心理輔導頁上方：一個月內哪些學生、什麼事情、幾次、多頻繁、哪幾天 */
export function CounselingMonthly({ cls, onNavigate }: { cls: ClassInfo; onNavigate: (p: PageKey) => void }) {
  const toast = useToast();
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [source, setSource] = useState<Source>('all');
  const [open, setOpen] = useState(true);

  const data = useLiveQuery(async () => {
    const [students, counseling, talks] = await Promise.all([
      db.students.where('classId').equals(cls.id!).sortBy('seatNo'),
      db.ledger.where('[classId+module]').equals([cls.id!, 'counseling']).toArray(),
      db.ledger.where('[classId+module]').equals([cls.id!, 'talks']).toArray(),
    ]);
    return { students, all: [...counseling, ...talks] };
  }, [cls.id]);

  const view = useMemo(() => {
    if (!data) return null;
    const entries = data.all.filter((e) => e.studentId && e.date.startsWith(month) && (source === 'all' || e.module === source));
    const byStudent = new Map<number, Hit[]>();
    const byType = new Map<string, { n: number; people: Set<number> }>();
    for (const e of entries) {
      const hit: Hit = { date: e.date, source: e.module as Hit['source'], type: typeOf(e), risk: e.module === 'counseling' ? String(e.data.risk ?? '') : undefined };
      byStudent.set(e.studentId!, [...(byStudent.get(e.studentId!) ?? []), hit]);
      const t = byType.get(hit.type) ?? { n: 0, people: new Set<number>() };
      t.n++;
      t.people.add(e.studentId!);
      byType.set(hit.type, t);
    }
    const rows: Row[] = [];
    for (const s of data.students) {
      const hits = (byStudent.get(s.id!) ?? []).sort((a, b) => a.date.localeCompare(b.date));
      if (!hits.length) continue;
      const tc = new Map<string, number>();
      for (const h of hits) tc.set(h.type, (tc.get(h.type) ?? 0) + 1);
      rows.push({
        s,
        hits,
        types: [...tc.entries()].sort((a, b) => b[1] - a[1]),
        high: hits.some((h) => h.risk === '高'),
        freq: frequency(hits.map((h) => h.date)),
      });
    }
    rows.sort((a, b) => b.hits.length - a.hits.length || Number(b.high) - Number(a.high) || a.s.seatNo - b.s.seatNo);
    const types = [...byType.entries()].map(([type, v]) => ({ type, n: v.n, people: v.people.size })).sort((a, b) => b.n - a.n);
    return { rows, types, total: entries.length };
  }, [data, month, source]);

  if (!view) return null;
  const { rows, types, total } = view;
  const maxType = Math.max(1, ...types.map((t) => t.n));
  const [y, m] = month.split('-').map(Number);
  const isThisMonth = month === todayStr().slice(0, 7);

  const doExport = () => {
    exportRows(
      `${cls.name}_輔導月統計_${y}年${m}月.xlsx`,
      ['座號', '學生', '總次數', '心理輔導', '談話', '頻率', '事情類型', '高關注', '日期'],
      rows.map((r) => [
        r.s.seatNo,
        r.s.name,
        r.hits.length,
        r.hits.filter((h) => h.source === 'counseling').length,
        r.hits.filter((h) => h.source === 'talks').length,
        r.freq,
        r.types.map(([t, n]) => `${t} ×${n}`).join('、'),
        r.high ? '是' : '',
        r.hits.map((h) => `${shortDate(h.date)} ${h.type}`).join('、'),
      ]),
    );
    toast(`已匯出 ${rows.length} 位學生`);
  };

  return (
    <div className="card space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <button className="font-bold" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="mr-1 inline-block w-3 text-muted">{open ? '▾' : '▸'}</span>
          輔導月統計
        </button>
        <div className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-1 py-0.5 text-sm">
          <button className="rounded-full px-2 py-0.5 hover:bg-paper" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="上個月">
            ‹
          </button>
          <span className="px-1 font-medium tabular-nums">
            {y} 年 {m} 月
          </span>
          <button className="rounded-full px-2 py-0.5 hover:bg-paper" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="下個月">
            ›
          </button>
          {!isThisMonth && (
            <button className="rounded-full px-2 py-0.5 text-xs text-muted hover:bg-paper" onClick={() => setMonth(todayStr().slice(0, 7))}>
              本月
            </button>
          )}
        </div>
        <div className="seg">
          {(
            [
              ['all', '輔導＋談話'],
              ['counseling', '只看心理輔導'],
              ['talks', '只看談話紀錄'],
            ] as [Source, string][]
          ).map(([v, l]) => (
            <button key={v} aria-pressed={source === v} onClick={() => setSource(v)}>
              {l}
            </button>
          ))}
        </div>
        <span className="text-sm text-muted">
          共 {total} 筆・{rows.length} 位學生
        </span>
        <button className="btn ml-auto" disabled={!rows.length} onClick={doExport}>
          匯出月統計
        </button>
      </div>

      {open &&
        (!rows.length ? (
          <Empty>
            {y} 年 {m} 月沒有{source === 'talks' ? '談話' : source === 'counseling' ? '輔導' : '輔導或談話'}紀錄
          </Empty>
        ) : (
          <>
            {/* 事情類型 */}
            <div>
              <div className="mb-2 text-xs text-muted">發生了什麼事（次數・涉及人數）</div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
                {types.map((t) => (
                  <div key={t.type} className="flex items-center gap-2 text-sm">
                    <span className="w-20 shrink-0 truncate">{t.type}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-paper">
                      <div className="h-full rounded-full bg-brand" style={{ width: `${(t.n / maxType) * 100}%` }} />
                    </div>
                    <span className="w-24 shrink-0 text-right tabular-nums text-muted">
                      {t.n} 次・{t.people} 人
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 學生 */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-line text-left text-xs text-muted">
                  <tr>
                    <th className="py-2 pr-3">學生</th>
                    <th className="w-16 py-2">次數</th>
                    <th className="w-28 py-2">頻率</th>
                    <th className="py-2">事情</th>
                    <th className="py-2">日期</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.s.id} className="border-b border-line/60 align-top last:border-0">
                      <td className="py-2 pr-3">
                        <button
                          className="flex items-center gap-1.5 font-medium underline-offset-2 hover:underline"
                          title="打開學生檔案"
                          onClick={() => (setFocusStudent(r.s.id!), onNavigate('profiles'))}
                        >
                          <span className="w-5 text-right text-xs tabular-nums text-muted">{r.s.seatNo}</span>
                          {r.s.name}
                          {r.high && <span className="h-1.5 w-1.5 rounded-full bg-danger" title="本月有高關注紀錄" />}
                        </button>
                      </td>
                      <td className="py-2">
                        <span className="text-base font-bold tabular-nums">{r.hits.length}</span>
                        <span className="text-xs text-muted"> 次</span>
                      </td>
                      <td className="py-2 text-xs text-muted">{r.freq}</td>
                      <td className="py-2">
                        <div className="flex flex-wrap gap-1">
                          {r.types.map(([t, n]) => (
                            <span key={t} className="chip bg-brand-soft">
                              {t} ×{n}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2">
                        <div className="flex flex-wrap gap-1">
                          {r.hits.map((h, i) => (
                            <span
                              key={i}
                              className={`chip tabular-nums ${h.source === 'counseling' ? 'bg-violet-50 text-violet-700' : 'bg-sky-50 text-sky-700'}`}
                              title={`${SOURCE_LABEL[h.source]}：${h.type}${h.risk ? `（${h.risk}）` : ''}`}
                            >
                              {shortDate(h.date).replace(/（.）/, '')}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-[11px] text-muted">
                日期顏色：<span className="chip bg-violet-50 text-violet-700">心理輔導</span> <span className="chip bg-sky-50 text-sky-700">談話紀錄</span>
                ・滑鼠移到日期上可以看當天是什麼事・紅點＝本月有「高」關注程度
              </p>
            </div>
          </>
        ))}
    </div>
  );
}
