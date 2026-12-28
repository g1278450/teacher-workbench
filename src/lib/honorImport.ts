// 從舊的網頁版集點系統匯入（v0.15.2）
// 舊檔格式：{ students: [{ number, name, points, stamps }], classPoints, classGoalTarget, classGoalTitle, history: [...] }
// 規則跟我們一樣是 5 個印章＝1 點，所以目標分數＝點數×5＋印章。
// history 只有時間沒有日期、而且已經算在總分裡，不匯入。
import { STAMPS_PER_POINT, type StudentHonor } from './honor';
import type { Student } from '../db';

export const IMPORT_REASON = '舊集點系統匯入';

export interface OldStudent {
  number: number;
  name: string;
  points: number;
  stamps: number;
}
export interface OldBackup {
  students: OldStudent[];
  goal?: { title: string; target: number; points: number };
}

const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && isFinite(Number(v)) ? Number(v) : NaN);
const norm = (s: string) => s.replace(/\s+/g, '');

/** 解析舊系統的 JSON；格式不對丟出看得懂的錯誤 */
export function parseOldBackup(text: string): OldBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('這不是 JSON 檔，或檔案壞掉了');
  }
  const o = raw as Record<string, unknown>;
  if (!o || !Array.isArray(o.students)) throw new Error('檔案裡找不到學生名單（students），可能不是集點系統的備份檔');
  const students: OldStudent[] = [];
  for (const s of o.students as Record<string, unknown>[]) {
    const number = num(s?.number ?? s?.seatNo ?? s?.no);
    const name = typeof s?.name === 'string' ? s.name.trim() : '';
    const points = num(s?.points ?? 0);
    const stamps = num(s?.stamps ?? 0);
    if (!name || isNaN(points) || isNaN(stamps)) continue;
    students.push({ number: isNaN(number) ? 0 : number, name, points, stamps });
  }
  if (!students.length) throw new Error('學生名單是空的');
  const target = num(o.classGoalTarget);
  const goal =
    typeof o.classGoalTitle === 'string' && !isNaN(target)
      ? { title: o.classGoalTitle, target, points: isNaN(num(o.classPoints)) ? 0 : num(o.classPoints) }
      : undefined;
  return { students, goal };
}

export type MatchStatus = 'ok' | 'seat' | 'name' | 'none';
export interface ImportRow {
  old: OldStudent;
  target: number; // 匯入後應該有的分數
  student?: Student;
  status: MatchStatus; // ok＝座號姓名都對；seat＝名字對、座號不同；name＝座號對、名字不同；none＝找不到
  current: number; // 這邊目前的分數
  delta: number; // 要補多少
}

/** 舊名單對到現在的學生，算出每個人要補的差額 */
export function planImport(old: OldStudent[], students: Student[], honorOf: (sid: number) => StudentHonor): ImportRow[] {
  const used = new Set<number>();
  const rows: ImportRow[] = old.map((o) => ({ old: o, target: o.points * STAMPS_PER_POINT + o.stamps, status: 'none' as MatchStatus, current: 0, delta: 0 }));
  const take = (r: ImportRow, s: Student, status: MatchStatus) => {
    used.add(s.id!);
    r.student = s;
    r.status = status;
  };
  // 先配座號＋姓名都對的，再配只有名字對的，最後才配只有座號對的
  for (const r of rows) {
    const s = students.find((x) => !used.has(x.id!) && x.seatNo === r.old.number && norm(x.name) === norm(r.old.name));
    if (s) take(r, s, 'ok');
  }
  for (const r of rows) {
    if (r.student) continue;
    const same = students.filter((x) => !used.has(x.id!) && norm(x.name) === norm(r.old.name));
    if (same.length === 1) take(r, same[0], 'seat');
  }
  for (const r of rows) {
    if (r.student) continue;
    const s = students.find((x) => !used.has(x.id!) && x.seatNo === r.old.number);
    if (s) take(r, s, 'name');
  }
  for (const r of rows) {
    if (!r.student) continue;
    r.current = honorOf(r.student.id!).balance;
    r.delta = r.target - r.current;
  }
  return rows;
}

export function scoreLabel(balance: number) {
  if (balance < 0) return `欠 ${-balance} 印章`;
  return `⭐${Math.floor(balance / STAMPS_PER_POINT)}＋印章 ${balance % STAMPS_PER_POINT}`;
}
