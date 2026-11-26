import { ALL_TABLES, db } from '../db';
import { todayStr } from './date';
import { saveFile } from './save';
import { markBackedUp } from './backupStatus';

const FORMAT = 'teacher-workbench-backup';
const FORMAT_VERSION = 1;

/** 把所有資料存成 JSON 檔下載 */
export async function exportBackup() {
  const data: Record<string, unknown[]> = {};
  for (const t of ALL_TABLES) data[t] = await db.table(t).toArray();
  const payload = { format: FORMAT, version: FORMAT_VERSION, exportedAt: new Date().toISOString(), data };
  const text = JSON.stringify(payload);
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
  if (payload?.format !== FORMAT || typeof payload.data !== 'object') throw new Error('這個檔案不是導師工作台的備份檔');
  if (payload.version > FORMAT_VERSION) throw new Error('備份檔來自較新版本，請先更新工作台');

  const tables = ALL_TABLES.map((t) => db.table(t));
  await db.transaction('rw', tables, async () => {
    for (const t of ALL_TABLES) {
      await db.table(t).clear();
      const rows = payload.data[t];
      if (Array.isArray(rows) && rows.length) await db.table(t).bulkAdd(rows);
    }
  });
  markBackedUp(); // 剛還原完，資料就是備份裡的那份
  return { classes: payload.data.classes?.length ?? 0, students: payload.data.students?.length ?? 0 };
}

export async function clearAllData() {
  const tables = ALL_TABLES.map((t) => db.table(t));
  await db.transaction('rw', tables, async () => {
    for (const t of ALL_TABLES) await db.table(t).clear();
  });
}
