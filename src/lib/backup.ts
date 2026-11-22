import { ALL_TABLES, db } from '../db';
import { todayStr } from './date';

const FORMAT = 'teacher-workbench-backup';
const FORMAT_VERSION = 1;

/** 把所有資料存成 JSON 檔下載 */
export async function exportBackup() {
  const data: Record<string, unknown[]> = {};
  for (const t of ALL_TABLES) data[t] = await db.table(t).toArray();
  const payload = { format: FORMAT, version: FORMAT_VERSION, exportedAt: new Date().toISOString(), data };
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `導師工作台備份_${todayStr()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** 讀入備份檔：完全取代目前資料 */
export async function importBackup(file: File): Promise<{ classes: number; students: number }> {
  let payload: any;
  try {
    payload = JSON.parse(await file.text());
  } catch {
    throw new Error('這個檔案不是有效的備份檔');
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
  return { classes: payload.data.classes?.length ?? 0, students: payload.data.students?.length ?? 0 };
}

export async function clearAllData() {
  const tables = ALL_TABLES.map((t) => db.table(t));
  await db.transaction('rw', tables, async () => {
    for (const t of ALL_TABLES) await db.table(t).clear();
  });
}
