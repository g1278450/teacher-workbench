import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo, type Student } from '../db';
import { LEDGERS } from '../lib/ledgers';
import { LedgerModal, LedgerPage, useLedger } from '../components/LedgerPage';
import { Empty, NameBadge, StatRow, Tabs } from '../components/ui';
import { shortDate, todayStr } from '../lib/date';
import { exportRows } from '../lib/excel';
import type { PageKey } from '../nav';

const config = LEDGERS.parents;

export function Parents({ cls, onNavigate }: { cls: ClassInfo; onNavigate: (p: PageKey) => void }) {
  const [tab, setTab] = useState<'roster' | 'log'>('roster');
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">家校溝通</h1>
          <p className="page-sub">家長聯絡資料、家訪狀況和每一次溝通紀錄。</p>
        </div>
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { v: 'roster', label: '家長名冊' },
            { v: 'log', label: '溝通紀錄' },
          ]}
        />
      </div>
      {tab === 'roster' ? <ParentRoster cls={cls} onNavigate={onNavigate} /> : <LedgerPage cls={cls} config={config} embedded />}
    </div>
  );
}

function ParentRoster({ cls, onNavigate }: { cls: ClassInfo; onNavigate: (p: PageKey) => void }) {
  const students = useLiveQuery(() => db.students.where('classId').equals(cls.id!).sortBy('seatNo'), [cls.id]) ?? [];
  const entries = useLedger(cls, config.module) ?? [];
  const [onlyUnvisited, setOnlyUnvisited] = useState(false);
  const [q, setQ] = useState('');
  const [modal, setModal] = useState<{ s: Student; way?: string } | null>(null);
  const today = todayStr();

  const info = (s: Student) => {
    const mine = entries.filter((e) => e.studentId === s.id).sort((a, b) => b.date.localeCompare(a.date));
    const visit = mine.find((e) => e.data.way === '家訪');
    return { count: mine.length, last: mine[0]?.date, visit: visit?.date };
  };

  const rows = students
    .map((s) => ({ s, ...info(s) }))
    .filter((r) => !onlyUnvisited || !r.visit)
    .filter((r) => {
      const k = q.trim();
      return !k || r.s.name.includes(k) || r.s.parentName.includes(k) || r.s.parentPhone.includes(k) || r.s.address.includes(k);
    });

  const doExport = () =>
    exportRows(
      `${cls.name}_家長名冊_${today}.xlsx`,
      ['座號', '學生', '家長', '電話', '地址', '聯繫次數', '最近聯繫', '家訪日期'],
      students.map((s) => {
        const i = info(s);
        return [s.seatNo, s.name, s.parentName, s.parentPhone, s.address, i.count, i.last ?? '', i.visit ?? ''];
      }),
    );

  if (!students.length)
    return (
      <div className="card">
        <Empty>先到「班級名單」加入學生，家長資料也在那裡填</Empty>
      </div>
    );

  return (
    <div className="space-y-4">
      <StatRow items={config.stats(entries, { students, today, month: today.slice(0, 7) })} />
      <div className="card p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
          <input className="input w-56" placeholder="搜尋學生、家長、電話、地址" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="flex items-center gap-1.5 text-sm text-muted">
            <input type="checkbox" checked={onlyUnvisited} onChange={(e) => setOnlyUnvisited(e.target.checked)} />
            只看還沒家訪的
          </label>
          <div className="ml-auto flex gap-2">
            <button className="btn" onClick={() => onNavigate('roster')}>
              編輯家長資料
            </button>
            <button className="btn" onClick={doExport}>
              匯出 Excel
            </button>
          </div>
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr className="border-b border-line">
              <th className="px-5 py-2">學生</th>
              <th>家長</th>
              <th>電話</th>
              <th>地址</th>
              <th className="text-center">聯繫次數</th>
              <th>最近聯繫</th>
              <th>家訪</th>
              <th className="w-40"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ s, count, last, visit }) => (
              <tr key={s.id} className="group border-b border-line/60 last:border-0 hover:bg-brand-soft/20">
                <td className="px-5 py-2">
                  <span className="flex items-center gap-2 font-medium">
                    <NameBadge name={s.name} />
                    <span className="text-xs text-muted">{s.seatNo}</span>
                    {s.name}
                  </span>
                </td>
                <td>{s.parentName || <span className="text-line">—</span>}</td>
                <td className="tabular-nums">{s.parentPhone || <span className="text-line">—</span>}</td>
                <td className="max-w-[14rem] truncate text-muted" title={s.address}>
                  {s.address || <span className="text-line">—</span>}
                </td>
                <td className="text-center tabular-nums">{count || <span className="text-line">0</span>}</td>
                <td className="tabular-nums text-muted">{last ? shortDate(last) : '—'}</td>
                <td>
                  {visit ? (
                    <span className="chip bg-emerald-50 text-emerald-700">✓ {shortDate(visit)}</span>
                  ) : (
                    <span className="chip bg-paper text-muted">未家訪</span>
                  )}
                </td>
                <td className="pr-5 text-right">
                  <button className="mr-3 text-xs underline-offset-2 hover:underline" onClick={() => setModal({ s })}>
                    記一筆
                  </button>
                  {!visit && (
                    <button className="text-xs underline-offset-2 hover:underline" onClick={() => setModal({ s, way: '家訪' })}>
                      記家訪
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <Empty>沒有符合的學生</Empty>}
      </div>
      {modal && (
        <LedgerModal
          cls={cls}
          config={config}
          students={students}
          entry={null}
          preset={{ studentId: modal.s.id, data: modal.way ? { way: modal.way } : undefined }}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
