// 榮譽榜：從舊集點系統的 JSON 匯入（v0.15.2）。先預覽、勾選，按確定才寫入
import { useRef, useState } from 'react';
import { db, type ClassInfo, type Student } from '../db';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { todayStr } from '../lib/date';
import type { HonorConfig, StudentHonor } from '../lib/honor';
import { IMPORT_REASON, parseOldBackup, planImport, scoreLabel, type ImportRow, type OldBackup } from '../lib/honorImport';

const STATUS: Record<ImportRow['status'], { text: string; cls: string }> = {
  ok: { text: '✓ 對到', cls: 'text-emerald-700' },
  seat: { text: '座號不同', cls: 'text-amber-700' },
  name: { text: '名字不同', cls: 'text-amber-700' },
  none: { text: '找不到，跳過', cls: 'text-muted' },
};

export function HonorImportModal({
  cls,
  students,
  cfg,
  honorOf,
  onSaveCfg,
  onClose,
}: {
  cls: ClassInfo;
  students: Student[];
  cfg: HonorConfig;
  honorOf: (sid: number) => StudentHonor;
  onSaveCfg: (patch: Partial<HonorConfig>) => Promise<unknown>;
  onClose: () => void;
}) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState('');
  const [backup, setBackup] = useState<OldBackup | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [withGoal, setWithGoal] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async (f?: File) => {
    if (!f) return;
    setErr('');
    try {
      const b = parseOldBackup(await f.text());
      const r = planImport(b.students, students, honorOf);
      setFile(f.name);
      setBackup(b);
      setRows(r);
      // 預設勾：完全對到、或名字對到的；名字不同的要老師自己確認
      setChecked(new Set(r.map((x, i) => (x.status === 'ok' || x.status === 'seat' ? i : -1)).filter((i) => i >= 0)));
    } catch (e) {
      setBackup(null);
      setRows([]);
      setErr(e instanceof Error ? e.message : '讀不了這個檔案');
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const toggle = (i: number) =>
    setChecked((s) => {
      const n = new Set(s);
      n.has(i) ? n.delete(i) : n.add(i);
      return n;
    });

  const picked = rows.filter((r, i) => checked.has(i) && r.student);
  const changes = picked.filter((r) => r.delta !== 0);
  const goalChange = !!backup?.goal && withGoal;

  const run = async () => {
    if (!changes.length && !goalChange) return onClose();
    setBusy(true);
    try {
      const date = todayStr();
      if (changes.length)
        await db.points.bulkAdd(
          changes.map((r) => ({
            classId: cls.id!,
            studentId: r.student!.id!,
            date,
            delta: r.delta,
            reason: `${IMPORT_REASON}（${scoreLabel(r.target)}）`,
          })),
        );
      if (goalChange && backup?.goal) {
        const g = backup.goal;
        await onSaveCfg({ goalName: g.title || cfg.goalName, goalTarget: Math.max(1, g.target), classPoints: Math.max(0, Math.min(g.points, Math.max(1, g.target))) });
      }
      toast(`匯入完成：${changes.length} 位同學的分數${goalChange ? '＋全班目標' : ''}`);
      onClose();
    } catch {
      toast('匯入失敗，資料沒有改動', 'error');
      setBusy(false);
    }
  };

  const warn = rows.filter((r) => r.status === 'seat' || r.status === 'name').length;
  const none = rows.filter((r) => r.status === 'none').length;

  return (
    <Modal
      title="從舊集點系統匯入"
      wide
      onClose={onClose}
      footer={
        backup && (
          <div className="flex items-center justify-end gap-2">
            <span className="mr-auto text-sm text-muted">
              {changes.length ? `會補 ${changes.length} 位同學的分數` : '分數都已經一樣，不用補'}
              {goalChange ? '，並更新全班目標' : ''}
            </span>
            <button className="btn" onClick={onClose}>
              取消
            </button>
            <button className="btn-primary" disabled={busy || (!changes.length && !goalChange)} onClick={run}>
              {busy ? '匯入中…' : '確定匯入'}
            </button>
          </div>
        )
      }
    >
      <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => load(e.target.files?.[0])} />
      <div className="space-y-4">
        <div className="rounded-xl bg-paper p-4 text-sm leading-relaxed text-muted">
          選舊系統「匯出備份」的 JSON 檔。會用<b className="text-ink">座號＋姓名</b>對應現在的名單，把每個人的分數
          <b className="text-ink">補到跟舊系統一樣</b>（5 個印章＝1 點）。同一份檔案匯兩次也不會重複加分。舊系統的加分紀錄只有時間沒有日期，而且已經算在總分裡，所以不會匯入。
        </div>
        <div className="flex items-center gap-3">
          <button className="btn-primary" onClick={() => fileRef.current?.click()}>
            📂 選擇 JSON 檔
          </button>
          {file && <span className="truncate text-sm text-muted">{file}</span>}
        </div>
        {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}

        {backup && (
          <>
            {(warn > 0 || none > 0) && (
              <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                {warn > 0 && `有 ${warn} 位座號或名字對不太上，請確認後再勾選。`}
                {none > 0 && `有 ${none} 位在現在的名單找不到，會跳過。`}
              </div>
            )}
            <div className="max-h-[45vh] overflow-auto rounded-xl border border-line">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-card text-left text-muted">
                  <tr className="border-b border-line">
                    <th className="w-10 px-3 py-2">
                      <input
                        type="checkbox"
                        checked={rows.some((r) => r.student) && rows.every((r, i) => !r.student || checked.has(i))}
                        onChange={(e) => setChecked(new Set(e.target.checked ? rows.map((r, i) => (r.student ? i : -1)).filter((i) => i >= 0) : []))}
                        aria-label="全選"
                      />
                    </th>
                    <th className="px-2 py-2">舊系統</th>
                    <th className="px-2 py-2">對到</th>
                    <th className="px-2 py-2">舊系統分數</th>
                    <th className="px-2 py-2">這邊目前</th>
                    <th className="px-2 py-2">要補</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className={`border-b border-line last:border-0 ${!r.student ? 'opacity-50' : ''}`}>
                      <td className="px-3 py-1.5">
                        <input type="checkbox" disabled={!r.student} checked={checked.has(i)} onChange={() => toggle(i)} />
                      </td>
                      <td className="px-2 py-1.5">
                        {r.old.number}號 {r.old.name}
                      </td>
                      <td className="px-2 py-1.5">
                        {r.student && (
                          <span>
                            {r.student.seatNo}號 {r.student.name}{' '}
                          </span>
                        )}
                        <span className={`text-xs ${STATUS[r.status].cls}`}>{STATUS[r.status].text}</span>
                      </td>
                      <td className="px-2 py-1.5 tabular-nums">{scoreLabel(r.target)}</td>
                      <td className="px-2 py-1.5 tabular-nums text-muted">{r.student ? scoreLabel(r.current) : '—'}</td>
                      <td className={`px-2 py-1.5 tabular-nums font-medium ${r.delta > 0 ? 'text-emerald-700' : r.delta < 0 ? 'text-red-600' : 'text-muted'}`}>
                        {!r.student ? '—' : r.delta === 0 ? '一樣' : `${r.delta > 0 ? '+' : ''}${r.delta}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {backup.goal && (
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={withGoal} onChange={(e) => setWithGoal(e.target.checked)} />
                <span>
                  一起匯入全班目標：<b>{backup.goal.title}</b>（目標 {backup.goal.target} 點，目前 {backup.goal.points} 點）
                  <span className="block text-xs text-muted">
                    這邊現在是「{cfg.goalName}」{cfg.goalTarget} 點、目前 {cfg.classPoints} 點
                  </span>
                </span>
              </label>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
