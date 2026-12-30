// 課堂工具箱（v0.14.0）：抽籤、計時器、噪音計、隨機分組
import { db, type ClassInfo, type Student } from '../db';
import { todayStr } from './date';
import type { CustomList } from './lottery';

export const TOOLS_MODULE = 'classtools'; // 一個班一筆：不要同組的名單、上次分組

export interface ToolsData {
  avoid: [number, number][]; // 不要分在同一組的兩位（學生 id）
  lastGroups?: { date: string; groups: number[][] };
  lists?: CustomList[]; // 抽籤的自訂清單（v0.15.7）
}
const defaults = (): ToolsData => ({ avoid: [] });

export async function loadTools(cls: ClassInfo) {
  const e = await db.ledger.where('[classId+module]').equals([cls.id!, TOOLS_MODULE]).first();
  return { id: e?.id, data: { ...defaults(), ...(e?.data as Partial<ToolsData> | undefined) } as ToolsData };
}
export async function saveTools(cls: ClassInfo, id: number | undefined, data: ToolsData) {
  const d = data as unknown as Record<string, unknown>;
  if (id) await db.ledger.update(id, { data: d });
  else await db.ledger.add({ classId: cls.id!, module: TOOLS_MODULE, date: todayStr(), data: d, createdAt: Date.now() });
}

/** 今天請假、不在教室的同學（考勤請假裡記了病假、事假、公假、曠課） */
const AWAY = ['病假', '事假', '公假', '曠課'];
export async function awayToday(cls: ClassInfo): Promise<Set<number>> {
  const t = todayStr();
  const recs = await db.attendance.where('[classId+date]').equals([cls.id!, t]).toArray();
  return new Set(recs.filter((r) => AWAY.includes(r.status)).map((r) => r.studentId));
}

export function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ───── 抽籤：抽過的人記在這台電腦，隔天自動重來 ─────
const drawKey = (cls: ClassInfo) => `twb-drawn-${cls.id}`;
export function loadDrawn(cls: ClassInfo): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(drawKey(cls)) || '{}');
    return v.date === todayStr() && Array.isArray(v.ids) ? v.ids : [];
  } catch {
    return [];
  }
}
export function saveDrawn(cls: ClassInfo, ids: number[]) {
  try {
    localStorage.setItem(drawKey(cls), JSON.stringify({ date: todayStr(), ids }));
  } catch {
    /* 私密模式忽略 */
  }
}

// ───── 分組 ─────
export type GroupBy = 'count' | 'size';

/** 隨機分組，盡量避開「不要同組」；試很多次挑衝突最少的。回傳每組的學生 id，和還剩幾組衝突 */
export function makeGroups(students: Student[], by: GroupBy, n: number, avoid: [number, number][]) {
  const ids = students.map((s) => s.id!);
  const k = Math.max(1, Math.min(ids.length, by === 'count' ? n : Math.ceil(ids.length / Math.max(1, n))));
  const bad = (gs: number[][]) =>
    avoid.reduce((sum, [a, b]) => sum + (gs.some((g) => g.includes(a) && g.includes(b)) ? 1 : 0), 0);
  let best: number[][] = [];
  let bestBad = Infinity;
  for (let t = 0; t < (avoid.length ? 400 : 1); t++) {
    const order = shuffle(ids);
    const gs: number[][] = Array.from({ length: k }, () => []);
    order.forEach((id, i) => gs[i % k].push(id));
    const b = bad(gs);
    if (b < bestBad) {
      best = gs;
      bestBad = b;
      if (!b) break;
    }
  }
  return { groups: best, conflicts: bestBad === Infinity ? 0 : bestBad };
}
