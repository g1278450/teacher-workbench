import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteStudents, type ClassInfo } from '../db';
import { downloadRosterTemplate, parseRosterFile, type RosterRow } from '../lib/excel';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import type { PageKey } from '../nav';

type Mode = 'merge' | 'replace';

export function ImportExcel({ cls, onNavigate }: { cls: ClassInfo; onNavigate: (p: PageKey) => void }) {
  const toast = useToast();
  const existing = useLiveQuery(() => db.students.where('classId').equals(cls.id!).toArray(), [cls.id]) ?? [];
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<RosterRow[] | null>(null);
  const [mode, setMode] = useState<Mode>('merge');
  const [dragging, setDragging] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async (file?: File) => {
    if (!file) return;
    try {
      const { rows, missingName } = await parseRosterFile(file);
      if (missingName) return toast('找不到「姓名」欄，請用範本格式', 'error');
      if (!rows.length) return toast('檔案裡沒有學生資料', 'error');
      setFileName(file.name);
      setRows(rows);
    } catch {
      toast('讀不了這個檔案，請確認是 Excel 或 CSV', 'error');
    }
  };

  // 合併模式：同名的更新、新名字的新增；檢查座號是否撞到其他現有學生
  const plan = useMemo(() => {
    if (!rows) return null;
    const byName = new Map(existing.map((s) => [s.name, s]));
    return rows.map((r) => {
      const errors = [...r._errors];
      let action: '新增' | '更新' = '新增';
      if (mode === 'merge') {
        const match = byName.get(r.name);
        if (match) action = '更新';
        const seatOwner = existing.find((s) => s.seatNo === r.seatNo && s.name !== r.name);
        // 如果座號主人也在這次匯入裡換了座號，就不算衝突
        if (seatOwner && !rows.some((x) => x.name === seatOwner.name && x.seatNo !== r.seatNo))
          errors.push(`座號 ${r.seatNo} 已經是 ${seatOwner.name}`);
      }
      return { ...r, action, errors };
    });
  }, [rows, existing, mode]);

  const okRows = plan?.filter((r) => !r.errors.length) ?? [];
  const badRows = plan?.filter((r) => r.errors.length) ?? [];

  const run = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      if (mode === 'replace') await deleteStudents(existing.map((s) => s.id!));
      const byName = new Map(mode === 'merge' ? existing.map((s) => [s.name, s]) : []);
      let added = 0;
      let updated = 0;
      await db.transaction('rw', db.students, async () => {
        for (const { _row, _errors, errors, action, ...r } of okRows) {
          const match = byName.get(r.name);
          if (match) {
            // 只更新 Excel 有填的欄位，空白的保留原本資料
            const changes = Object.fromEntries(Object.entries(r).filter(([, v]) => v !== "" && v !== undefined)) as Partial<typeof r>;
            await db.students.update(match.id!, changes);
            updated++;
          } else {
            await db.students.add({ ...r, tags: [], classId: cls.id!, createdAt: Date.now() });
            added++;
          }
        }
      });
      toast(`匯入完成：新增 ${added} 人${updated ? `、更新 ${updated} 人` : ''}`);
      setRows(null);
      setConfirmReplace(false);
      onNavigate('roster');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">匯入 Excel</h1>
        <p className="page-sub">把學校系統匯出的名單、或自己整理的 Excel 直接放進來。</p>
      </div>

      <div className="flex gap-2">
        <span className="rounded-full bg-ink px-4 py-1.5 text-sm text-white">班級名單</span>
        <span className="rounded-full bg-card px-4 py-1.5 text-sm text-muted" title="Sprint 4 開放">
          成績（Sprint 4）
        </span>
      </div>

      {!rows ? (
        <div className="card space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="text-sm">
              <p className="font-medium">支援的欄位</p>
              <p className="mt-1 text-muted">
                座號、<b className="text-ink">姓名（必填）</b>、性別、身高、體重、職務、小組、家長姓名、家長電話、地址、備註
                <br />
                欄位順序不拘，表頭名稱對得上就好；沒有座號會依順序自動編。
              </p>
            </div>
            <button className="btn shrink-0" onClick={downloadRosterTemplate}>
              下載範本
            </button>
          </div>

          <div
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              load(e.dataTransfer.files[0]);
            }}
            className={`flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed py-14 transition ${
              dragging ? 'border-ink bg-brand-soft' : 'border-line hover:border-ink/40'
            }`}
          >
            <div className="text-3xl">📄</div>
            <p className="mt-2 font-medium">把 Excel 拖到這裡，或點一下選檔案</p>
            <p className="mt-1 text-xs text-muted">支援 .xlsx、.xls、.csv</p>
          </div>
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
      ) : (
        <div className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              <span className="font-medium">{fileName}</span>
              <span className="ml-3 text-muted">
                讀到 {rows.length} 人・可匯入 {okRows.length} 人
                {badRows.length > 0 && <span className="text-danger">・有問題 {badRows.length} 人（會略過）</span>}
              </span>
            </div>
            {existing.length > 0 && (
              <div className="seg">
                <button aria-pressed={mode === 'merge'} onClick={() => setMode('merge')}>
                  合併到現有名單
                </button>
                <button aria-pressed={mode === 'replace'} onClick={() => setMode('replace')}>
                  整份取代
                </button>
              </div>
            )}
          </div>
          {existing.length > 0 && (
            <p className="rounded-lg bg-paper px-3 py-2 text-xs text-muted">
              {mode === 'merge'
                ? `目前有 ${existing.length} 人。同名的學生會更新資料，新名字會新增，沒出現在檔案裡的人保持不變。`
                : `會先刪除目前 ${existing.length} 位學生和他們的所有紀錄，再匯入這份名單。`}
            </p>
          )}

          <div className="max-h-[50vh] overflow-auto rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-paper text-left text-xs text-muted">
                <tr>
                  <th className="px-3 py-2">列</th>
                  <th className="py-2">座號</th>
                  <th className="py-2">姓名</th>
                  <th className="py-2">性別</th>
                  <th className="py-2">身高</th>
                  <th className="py-2">體重</th>
                  <th className="py-2">職務</th>
                  <th className="py-2">家長電話</th>
                  <th className="py-2 pr-3">狀態</th>
                </tr>
              </thead>
              <tbody>
                {plan!.map((r) => (
                  <tr key={r._row} className={`border-t border-line/60 ${r.errors.length ? 'bg-danger/5' : ''}`}>
                    <td className="px-3 py-1.5 text-xs text-muted">{r._row}</td>
                    <td className="tabular-nums">{r.seatNo}</td>
                    <td className="font-medium">{r.name || '—'}</td>
                    <td>{r.gender}</td>
                    <td className="tabular-nums">{r.height ?? ''}</td>
                    <td className="tabular-nums">{r.weight ?? ''}</td>
                    <td>{r.role}</td>
                    <td className="tabular-nums text-muted">{r.parentPhone}</td>
                    <td className="pr-3 text-xs">
                      {r.errors.length ? (
                        <span className="text-danger">{r.errors.join('；')}</span>
                      ) : (
                        <span className={r.action === '更新' ? 'text-muted' : ''}>{r.action}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2">
            <button className="btn" onClick={() => setRows(null)}>
              重新選檔
            </button>
            <button
              className="btn-primary"
              disabled={!okRows.length || busy}
              onClick={() => (mode === 'replace' && existing.length ? setConfirmReplace(true) : run())}
            >
              匯入 {okRows.length} 人
            </button>
          </div>
        </div>
      )}

      {confirmReplace && (
        <Modal
          title="確定整份取代？"
          onClose={() => setConfirmReplace(false)}
          footer={
            <>
              <button className="btn" onClick={() => setConfirmReplace(false)}>
                取消
              </button>
              <button className="btn-danger" disabled={busy} onClick={run}>
                刪除現有名單並匯入
              </button>
            </>
          }
        >
          <p className="text-sm">
            目前的 {existing.length} 位學生，以及他們的考勤、作業、積分、成績紀錄都會被刪除，無法復原。建議先到「設定與資料」備份。
          </p>
        </Modal>
      )}
    </div>
  );
}
