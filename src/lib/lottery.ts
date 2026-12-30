// 抽籤升級（v0.15.7）：抽什麼（學生／一排／自訂清單）、臨時不抽、男女輪流、抽籤統計
import { db, type ClassInfo, type Student } from '../db';
import { todayStr } from './date';
import { shuffle } from './classtools';

export type LotStyle = 'wheel' | 'flash' | 'gacha' | 'sticks' | 'cards';
export const LOT_STYLES: { v: LotStyle; label: string; multi: boolean }[] = [
  { v: 'wheel', label: '🎡 轉盤', multi: false },
  { v: 'flash', label: '⚡ 跳名字', multi: true },
  { v: 'gacha', label: '🥚 轉蛋機', multi: true },
  { v: 'sticks', label: '🎋 抽籤筒', multi: true },
  { v: 'cards', label: '🃏 翻牌', multi: true },
];
/** 每種動畫跑多久（毫秒），跑完才揭曉 */
export const LOT_MS: Record<LotStyle, number> = { wheel: 4000, flash: 2600, gacha: 3400, sticks: 3000, cards: 3200 };

export type LotSource = 'students' | 'rows' | 'custom';

/** 抽籤的一個選項：學生、一排、或自訂清單的一項 */
export interface Entry {
  key: string;
  label: string;
  sub?: string;
  student?: Student;
  members?: Student[]; // 抽一排時，這排的同學
}

export const studentEntry = (s: Student): Entry => ({ key: `s${s.id}`, label: s.name, sub: `${s.seatNo} 號`, student: s });

// ───── 自訂清單（存在 classtools，跟著雲端同步） ─────
export interface CustomList {
  id: string;
  name: string;
  items: string[];
}
export const newListId = () => `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
export const parseItems = (text: string) =>
  text
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 100);
export const LIST_PRESETS: { name: string; make: (n: number) => string[]; needN?: boolean }[] = [
  { name: '是／否', make: () => ['是', '否'] },
  { name: '數字 1–N', make: (n) => Array.from({ length: n }, (_, i) => String(i + 1)), needN: true },
  { name: '第 1–N 組', make: (n) => Array.from({ length: n }, (_, i) => `第 ${i + 1} 組`), needN: true },
  { name: '剪刀石頭布', make: () => ['✌️ 剪刀', '✊ 石頭', '🖐 布'] },
  { name: '國語課活動', make: () => ['朗讀課文', '造句', '說出近義詞', '說出反義詞', '圈出生字', '換個說法'] },
];

// ───── 抽一排：讀「座位安排」最新的座位表 ─────
export type RowDir = 'col' | 'row';
interface SeatLayout {
  rows: number;
  cols: number;
  seats: (number | null)[]; // 從講台那排開始、由左到右（老師視角）
}
export async function loadSeatLayout(cls: ClassInfo): Promise<SeatLayout | null> {
  const all = await db.ledger.where('[classId+module]').equals([cls.id!, 'seating']).toArray();
  if (!all.length) return null;
  const last = all.sort((a, b) => b.createdAt - a.createdAt)[0];
  const d = last.data as unknown as SeatLayout;
  return d && d.rows && d.cols && Array.isArray(d.seats) ? d : null;
}
/** 把座位表切成一排一排（直排＝老師看過去由左到右第幾排；橫排＝從講台算第幾排），只留有人坐的排 */
export function seatRows(layout: SeatLayout, dir: RowDir, byId: Map<number, Student>): Entry[] {
  const out: Entry[] = [];
  const n = dir === 'col' ? layout.cols : layout.rows;
  for (let i = 0; i < n; i++) {
    const ids =
      dir === 'col'
        ? Array.from({ length: layout.rows }, (_, r) => layout.seats[r * layout.cols + i])
        : Array.from({ length: layout.cols }, (_, c) => layout.seats[i * layout.cols + c]);
    const members = ids.map((id) => (id == null ? undefined : byId.get(id))).filter((s): s is Student => !!s);
    if (!members.length) continue;
    out.push({ key: `${dir}${i}`, label: `第 ${i + 1} 排`, sub: members.map((s) => s.name).join('、'), members });
  }
  return out;
}

// ───── 臨時不抽（今天有效，存在這台電腦） ─────
const skipKey = (cls: ClassInfo) => `twb-lot-skip-${cls.id}`;
export function loadSkip(cls: ClassInfo): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(skipKey(cls)) || '{}');
    return v.date === todayStr() && Array.isArray(v.ids) ? v.ids : [];
  } catch {
    return [];
  }
}
export function saveSkip(cls: ClassInfo, ids: number[]) {
  try {
    localStorage.setItem(skipKey(cls), JSON.stringify({ date: todayStr(), ids }));
  } catch {
    /* 私密模式忽略 */
  }
}

// ───── 男女輪流 ─────
/** 從 pool 抽 count 位；alt＝男女輪流，last＝上一位抽到的性別。某個性別抽完了就從另一邊補 */
export function pickStudents(pool: Student[], count: number, alt: boolean, last: string): Student[] {
  if (!alt) return shuffle(pool).slice(0, count);
  const boys = shuffle(pool.filter((s) => s.gender === '男'));
  const girls = shuffle(pool.filter((s) => s.gender === '女'));
  const other = shuffle(pool.filter((s) => s.gender !== '男' && s.gender !== '女'));
  let next = last === '男' ? '女' : last === '女' ? '男' : Math.random() < 0.5 ? '男' : '女';
  const out: Student[] = [];
  while (out.length < count && (boys.length || girls.length || other.length)) {
    const want = next === '男' ? boys : girls;
    const s = want.shift() ?? (next === '男' ? girls : boys).shift() ?? other.shift();
    if (!s) break;
    out.push(s);
    next = next === '男' ? '女' : '男';
  }
  return out;
}

// ───── 抽籤統計（最近 30 天，存在這台電腦） ─────
const logKey = (cls: ClassInfo) => `twb-lot-log-${cls.id}`;
type LogRow = { d: string; ids: number[] };
export function loadLog(cls: ClassInfo): LogRow[] {
  try {
    const v = JSON.parse(localStorage.getItem(logKey(cls)) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
export function addLog(cls: ClassInfo, ids: number[]) {
  if (!ids.length) return;
  const since = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  const rows = [...loadLog(cls).filter((r) => r.d >= since), { d: todayStr(), ids }].slice(-2000);
  try {
    localStorage.setItem(logKey(cls), JSON.stringify(rows));
  } catch {
    /* 滿了就算了 */
  }
}
export function clearLog(cls: ClassInfo) {
  localStorage.removeItem(logKey(cls));
}
