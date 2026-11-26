// 備份提醒：記住上次備份的時間，超過 7 天就提醒
// 時間記在瀏覽器 localStorage，跟資料存在同一個地方（資料不見時這個也會一起不見，剛好重新計算）
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';

const KEY = 'lastBackupAt';
const SNOOZE = 'backupSnoozeUntil';
const EVT = 'twb:backup-status';
export const BACKUP_REMIND_DAYS = 7;
const DAY = 86_400_000;

const readNum = (k: string) => {
  try {
    const v = Number(localStorage.getItem(k));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
};
const write = (k: string, v: number) => {
  try {
    localStorage.setItem(k, String(v));
  } catch {
    /* 私密模式等情況忽略 */
  }
  window.dispatchEvent(new Event(EVT));
};

/** 備份成功（下載、複製備份文字、或剛從備份還原）時呼叫 */
export const markBackedUp = () => write(KEY, Date.now());
/** 「明天再提醒」 */
export const snoozeBackup = () => write(SNOOZE, Date.now() + DAY);

export interface BackupStatus {
  last: number | null; // 上次備份時間；null＝從沒備份過
  days: number; // 距離上次備份（或建立第一個班級）幾天
  due: boolean; // 該備份了（有學生資料、超過 7 天）
  snoozed: boolean; // 老師按了「明天再提醒」
}

export function useBackupStatus(): BackupStatus | null {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const on = () => setTick((t) => t + 1);
    window.addEventListener(EVT, on);
    window.addEventListener('storage', on);
    const iv = window.setInterval(on, 60 * 60_000); // 每小時重算一次
    return () => {
      window.removeEventListener(EVT, on);
      window.removeEventListener('storage', on);
      clearInterval(iv);
    };
  }, []);
  const info = useLiveQuery(async () => {
    const [classes, students] = await Promise.all([db.classes.toArray(), db.students.count()]);
    return { since: classes.length ? Math.min(...classes.map((c) => c.createdAt || Date.now())) : null, students };
  });
  if (!info) return null;
  void tick;
  const last = readNum(KEY);
  const from = last ?? info.since ?? Date.now();
  const days = Math.max(0, Math.floor((Date.now() - from) / DAY));
  const snoozed = (readNum(SNOOZE) ?? 0) > Date.now();
  return { last, days, due: info.students > 0 && days >= BACKUP_REMIND_DAYS, snoozed };
}
