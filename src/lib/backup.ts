import { ALL_TABLES, db } from '../db';
import { todayStr } from './date';
import { saveFile } from './save';
import { markBackedUp } from './backupStatus';

const FORMAT = 'teacher-workbench-backup';
const FORMAT_VERSION = 1;

export interface Snapshot {
  format: string;
  version: number;
  exportedAt: string;
  data: Record<string, unknown[]>;
}

/** 整份資料打包（備份檔和雲端同步用同一個格式） */
export async function collectSnapshot(): Promise<Snapshot> {
  const data: Record<string, unknown[]> = {};
  await db.transaction('r', ALL_TABLES.map((t) => db.table(t)), async () => {
    for (const t of ALL_TABLES) data[t] = await db.table(t).toArray();
  });
  return { format: FORMAT, version: FORMAT_VERSION, exportedAt: new Date().toISOString(), data };
}

/** 檢查格式；不對就丟出看得懂的錯誤 */
export function checkSnapshot(payload: any): Snapshot {
  if (payload?.format !== FORMAT || typeof payload.data !== 'object' || !payload.data) throw new Error('這個檔案不是導師工作台的備份檔');
  if (payload.version > FORMAT_VERSION) throw new Error('資料來自較新版本，請先重新整理頁面更新工作台');
  return payload as Snapshot;
}

/** 用一份資料完全取代這台電腦的資料 */
export async function applySnapshot(payload: Snapshot) {
  const tables = ALL_TABLES.map((t) => db.table(t));
  await db.transaction('rw', tables, async () => {
    for (const t of ALL_TABLES) {
      await db.table(t).clear();
      const rows = payload.data[t];
      if (Array.isArray(rows) && rows.length) await db.table(t).bulkAdd(rows);
    }
  });
}

export const snapshotSummary = (s: Snapshot) => ({
  classes: (s.data.classes as { name?: string }[] | undefined) ?? [],
  students: s.data.students?.length ?? 0,
});

/** 把所有資料存成 JSON 檔下載 */
export async function exportBackup() {
  const text = JSON.stringify(await collectSnapshot());
  const r = await saveFile(`導師工作台備份_${todayStr()}.json`, new Blob([text], { type: 'application/json' }), text);
  if (r === 'saved') markBackedUp(); // 「複製保存」要等老師按了複製才算（在 ManualSave 裡記）
  return r;
}

/** 讀入備份（檔案，或貼上的備份文字）：完全取代目前資料 */
export async function importBackup(src: File | string): Promise<{ classes: number; students: number }> {
  let payload: any;
  try {
    payload = JSON.parse(typeof src === 'string' ? src.trim() : await src.text());
  } catch {
    throw new Error(typeof src === 'string' ? '貼上的內容不完整，請確認有複製到全部的備份文字' : '這個檔案不是有效的備份檔');
  }
  const snap = checkSnapshot(payload);
  await applySnapshot(snap);
  markBackedUp(); // 剛還原完，資料就是備份裡的那份
  return { classes: snap.data.classes?.length ?? 0, students: snap.data.students?.length ?? 0 };
}

export async function clearAllData() {
  const tables = ALL_TABLES.map((t) => db.table(t));
  await db.transaction('rw', tables, async () => {
    for (const t of ALL_TABLES) await db.table(t).clear();
  });
}
