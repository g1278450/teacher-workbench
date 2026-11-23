import { useState } from 'react';
import { classOptions, db, DEFAULT_PERIODS, type ClassInfo, type Period, type Timetable as TT, type TimetableCell } from '../db';
import { Modal } from '../components/Modal';
import { StatRow } from '../components/ui';
import { useToast } from '../components/Toast';
import { cellKey, EXTRA_SUBJECTS, getTimetable, nowAndNext, removePeriod, WEEKDAYS_LABEL } from '../lib/timetable';

export function Timetable({ cls }: { cls: ClassInfo }) {
  const toast = useToast();
  const tt = getTimetable(cls);
  const [editing, setEditing] = useState<{ day: number; p: number } | null>(null);
  const [periodsOpen, setPeriodsOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const save = (next: TT) => db.classes.update(cls.id!, { timetable: next });
  const now = new Date();
  const todayDay = now.getDay(); // 1–5 是上課日
  const { current } = nowAndNext(tt, now);

  const cells = Object.values(tt.cells);
  const mine = cells.filter((c) => c.mine).length;
  const todayCount = todayDay >= 1 && todayDay <= 5 ? tt.periods.filter((_, i) => tt.cells[cellKey(todayDay, i)]).length : 0;

  // 各科節數（拆成我上的、科任）
  const bySubject = new Map<string, { mine: number; other: number }>();
  for (const c of cells) {
    const v = bySubject.get(c.subject) ?? { mine: 0, other: 0 };
    c.mine ? v.mine++ : v.other++;
    bySubject.set(c.subject, v);
  }
  const bars = [...bySubject.entries()].sort((a, b) => b[1].mine + b[1].other - (a[1].mine + a[1].other));
  const maxBar = Math.max(1, ...bars.map(([, v]) => v.mine + v.other));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">我的課表</h1>
          <p className="page-sub">點格子填課；自己上的課會用亮色標出來，首頁會顯示今天的課。</p>
        </div>
        <div className="flex gap-2">
          <button className="btn" onClick={() => setPeriodsOpen(true)}>
            編輯節次時間
          </button>
          <button className="btn-danger" disabled={!cells.length} onClick={() => setConfirmClear(true)}>
            清空課表
          </button>
        </div>
      </div>

      <StatRow
        items={[
          { label: '每週總節數', value: `${cells.length} 節` },
          { label: '我上的課', value: `${mine} 節`, sub: cells.length ? `佔 ${Math.round((mine / cells.length) * 100)}%` : '' },
          { label: '科任課', value: `${cells.length - mine} 節` },
          { label: '今天', value: todayCount ? `${todayCount} 節` : '—', sub: todayDay >= 1 && todayDay <= 5 ? `星期${WEEKDAYS_LABEL[todayDay - 1]}` : '週末' },
        ]}
      />

      <div className="card overflow-x-auto p-0">
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-line text-xs text-muted">
              <th className="w-28 px-4 py-2 text-left font-normal">節次</th>
              {WEEKDAYS_LABEL.map((d, i) => (
                <th key={d} className={`py-2 font-normal ${todayDay === i + 1 ? 'font-bold text-ink' : ''}`}>
                  星期{d}
                  {todayDay === i + 1 && <span className="chip ml-1 bg-brand px-1.5">今天</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tt.periods.map((p, pi) => (
              <tr key={pi} className="border-b border-line/60 last:border-0">
                <td className="px-4 py-1.5 align-middle">
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs tabular-nums text-muted">
                    {p.start}–{p.end}
                  </div>
                </td>
                {WEEKDAYS_LABEL.map((_, di) => {
                  const day = di + 1;
                  const c = tt.cells[cellKey(day, pi)];
                  const live = todayDay === day && current === pi;
                  return (
                    <td key={di} className={`p-1 ${todayDay === day ? 'bg-brand-soft/20' : ''}`}>
                      <button
                        onClick={() => setEditing({ day, p: pi })}
                        className={`group flex h-14 w-full flex-col items-center justify-center rounded-xl border text-center transition ${
                          c ? (c.mine ? 'border-brand bg-brand-soft font-bold' : 'border-line bg-card') : 'border-dashed border-line/70 text-line hover:border-ink/30 hover:text-muted'
                        } ${live ? 'ring-2 ring-ink ring-offset-1' : ''}`}
                      >
                        {c ? (
                          <>
                            <span>{c.subject}</span>
                            {(c.teacher || c.room) && (
                              <span className="text-[11px] font-normal text-muted">{[c.teacher, c.room].filter(Boolean).join('・')}</span>
                            )}
                          </>
                        ) : (
                          <span className="text-lg opacity-0 group-hover:opacity-100">＋</span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {bars.length > 0 && (
        <div className="card">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-bold">各科每週節數</span>
            <span className="flex gap-3 text-xs text-muted">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-brand" />
                我上的
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-stone-300" />
                科任
              </span>
            </span>
          </div>
          <ul className="space-y-1.5 text-sm">
            {bars.map(([subject, v]) => (
              <li key={subject} className="flex items-center gap-3">
                <span className="w-20 shrink-0 text-right">{subject}</span>
                <div className="flex h-4 flex-1 overflow-hidden rounded bg-paper">
                  <div className="bg-brand" style={{ width: `${(v.mine / maxBar) * 100}%` }} />
                  <div className="bg-stone-300" style={{ width: `${(v.other / maxBar) * 100}%` }} />
                </div>
                <span className="w-10 tabular-nums text-muted">{v.mine + v.other} 節</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {editing && (
        <CellModal
          cls={cls}
          title={`星期${WEEKDAYS_LABEL[editing.day - 1]} ${tt.periods[editing.p]?.name}`}
          cell={tt.cells[cellKey(editing.day, editing.p)]}
          onClose={() => setEditing(null)}
          onSave={async (cell, wholeWeek) => {
            const next = { ...tt.cells };
            const days = wholeWeek ? [1, 2, 3, 4, 5] : [editing.day];
            for (const d of days) {
              if (cell) next[cellKey(d, editing.p)] = cell;
              else delete next[cellKey(d, editing.p)];
            }
            await save({ ...tt, cells: next });
            setEditing(null);
          }}
        />
      )}

      {periodsOpen && (
        <PeriodsModal
          periods={tt.periods}
          onClose={() => setPeriodsOpen(false)}
          onSave={async (periods, removed) => {
            let next = tt;
            // 從後面往前刪，index 才不會錯位
            for (const i of [...removed].sort((a, b) => b - a)) next = removePeriod(next, i);
            await save({ ...next, periods });
            setPeriodsOpen(false);
            toast('節次已更新');
          }}
        />
      )}

      {confirmClear && (
        <Modal
          title="清空課表？"
          onClose={() => setConfirmClear(false)}
          footer={
            <>
              <button className="btn" onClick={() => setConfirmClear(false)}>
                取消
              </button>
              <button
                className="btn-danger"
                onClick={async () => {
                  await save({ ...tt, cells: {} });
                  setConfirmClear(false);
                  toast('課表已清空');
                }}
              >
                清空
              </button>
            </>
          }
        >
          <p className="text-sm">所有格子的課都會清掉，節次時間保留。</p>
        </Modal>
      )}
    </div>
  );
}

function CellModal({
  cls,
  title,
  cell,
  onClose,
  onSave,
}: {
  cls: ClassInfo;
  title: string;
  cell?: TimetableCell;
  onClose: () => void;
  onSave: (cell: TimetableCell | null, wholeWeek: boolean) => void;
}) {
  const [c, setC] = useState<TimetableCell>(cell ?? { subject: '', mine: true, teacher: '', room: '' });
  const [wholeWeek, setWholeWeek] = useState(false);
  const [custom, setCustom] = useState('');
  const subjects = [...new Set([...classOptions(cls).subjects, ...EXTRA_SUBJECTS, ...(c.subject ? [c.subject] : [])])];

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          {cell && (
            <button className="mr-auto text-sm text-muted hover:text-danger" onClick={() => onSave(null, wholeWeek)}>
              清除這格
            </button>
          )}
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" disabled={!c.subject.trim()} onClick={() => onSave({ ...c, subject: c.subject.trim() }, wholeWeek)}>
            儲存
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="label">科目</label>
          <div className="flex flex-wrap gap-1.5">
            {subjects.map((s) => (
              <button key={s} className="filter-btn" aria-pressed={c.subject === s} onClick={() => setC({ ...c, subject: s })}>
                {s}
              </button>
            ))}
            <input
              className="input w-28 py-1 text-xs"
              placeholder="＋其他科目"
              value={custom}
              onChange={(e) => {
                setCustom(e.target.value);
                setC({ ...c, subject: e.target.value });
              }}
            />
          </div>
        </div>
        <div>
          <label className="label">誰上課</label>
          <div className="seg">
            <button aria-pressed={c.mine} onClick={() => setC({ ...c, mine: true, teacher: '' })}>
              我上
            </button>
            <button aria-pressed={!c.mine} onClick={() => setC({ ...c, mine: false })}>
              科任老師
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          {!c.mine && (
            <div>
              <label className="label">科任老師</label>
              <input className="input" placeholder="例：陳老師" value={c.teacher ?? ''} onChange={(e) => setC({ ...c, teacher: e.target.value })} />
            </div>
          )}
          <div>
            <label className="label">上課地點（選填）</label>
            <input className="input" placeholder="例：自然教室" value={c.room ?? ''} onChange={(e) => setC({ ...c, room: e.target.value })} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={wholeWeek} onChange={(e) => setWholeWeek(e.target.checked)} />
          整週同一節都套用（例如每天的早修）
        </label>
      </div>
    </Modal>
  );
}

function PeriodsModal({ periods, onClose, onSave }: { periods: Period[]; onClose: () => void; onSave: (p: Period[], removed: number[]) => void }) {
  // 保留原本的 index，才知道刪了哪幾節
  const [rows, setRows] = useState(periods.map((p, i) => ({ ...p, orig: i as number | null })));
  const set = (i: number, k: keyof Period, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const removed = periods.map((_, i) => i).filter((i) => !rows.some((r) => r.orig === i));
  const valid = rows.every((r) => r.name.trim() && r.start && r.end && r.start < r.end);

  return (
    <Modal
      title="編輯節次時間"
      onClose={onClose}
      footer={
        <>
          <button className="mr-auto text-sm text-muted hover:text-ink" onClick={() => setRows(DEFAULT_PERIODS.map((p, i) => ({ ...p, orig: i < periods.length ? i : null })))}>
            恢復預設
          </button>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" disabled={!valid} onClick={() => onSave(rows.map(({ orig, ...p }) => p), removed)}>
            儲存
          </button>
        </>
      }
    >
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-2">
            <input className="input w-28" value={r.name} onChange={(e) => set(i, 'name', e.target.value)} />
            <input className="input w-28" type="time" value={r.start} onChange={(e) => set(i, 'start', e.target.value)} />
            <span className="text-muted">–</span>
            <input className="input w-28" type="time" value={r.end} onChange={(e) => set(i, 'end', e.target.value)} />
            <button className="ml-auto text-sm text-muted hover:text-danger" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="刪除這節">
              刪除
            </button>
          </div>
        ))}
        {/* 新增的節次只能加在最後面，避免格子錯位 */}
        <button
          className="btn mt-2"
          onClick={() => {
            const last = rows[rows.length - 1];
            setRows([...rows, { name: `第${rows.length}節`, start: last?.end ?? '08:00', end: last?.end ?? '08:40', orig: null }]);
          }}
        >
          ＋ 在最後加一節
        </button>
        {removed.length > 0 && <p className="text-xs text-danger">刪掉的節次，課表上那一列的課也會一起刪除。</p>}
      </div>
    </Modal>
  );
}
