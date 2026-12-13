// 班級榮譽集點（v0.8.0；v0.9.0 改成「整體分數」算法＋倒扣）
//
// 規則：
// - 每位學生只有一個「分數餘額」：加分加上去、扣分扣下來、換獎勵每 1 點扣 5 分
// - 1 顆星（可兌換點數）＝5 個印章：餘額 13 分＝⭐2＋印章 3
// - 扣分時沒有印章就拆一顆星（⭐2 印章 0 扣 1 分 → ⭐1 印章 4）
// - 星星和印章都扣光還要扣，就變成「欠印章」（倒扣），之後加分先補欠的
// - 點數可以換獎勵（老師自訂項目和需要幾點），欠印章的人不能換
// - 全班另有一個團體目標（例：海盜公園活動半節課，6 點），老師手動加減
//
// 分數本身還是存在 db.points（跟以前的紀律積分同一張表，首頁、週報、學生檔案照用），
// 換獎勵存在通用台帳 honor-redeem，兩邊加起來就是餘額，所以補記、刪除、復原都會自動重算。
import { db, type ClassInfo, type LedgerEntry, type Point } from '../db';

export const HONOR_MODULE = 'honor'; // 這個班的集點設定（一個班一筆）
export const REDEEM_MODULE = 'honor-redeem'; // 換獎勵紀錄（一次一筆）
export const STAMPS_PER_POINT = 5;

export interface HonorItem {
  id: string;
  label: string;
  delta: number; // 加印章為正、扣分為負
  note?: string;
  icon?: string;
  group?: string; // 加印章的分類標題
}
export interface RewardItem {
  id: string;
  label: string;
  cost: number; // 需要幾點
  note?: string;
  icon?: string;
}
export interface HonorConfig {
  goalName: string;
  goalTarget: number;
  classPoints: number; // 全班目前累積
  unlocks: string[]; // 達成目標、安排活動的日期
  stamps: HonorItem[];
  deducts: HonorItem[];
  rewards: RewardItem[];
}

let seq = 0;
const id = (p: string) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

export const defaultHonor = (): HonorConfig => ({
  goalName: '海盜公園活動半節課',
  goalTarget: 6,
  classPoints: 0,
  unlocks: [],
  stamps: [
    { id: 's1', group: '上課表現', icon: '🙋', label: '上課發言認真回答', delta: 1 },
    { id: 's2', group: '上課表現', icon: '💡', label: '答對加分題', delta: 2 },
    { id: 's3', group: '上課表現', icon: '👍', label: '科任課表現良好', delta: 2, note: '科任老師稱讚或紀錄優良' },
    { id: 's4', group: '作業與評量表現', icon: '💯', label: '考卷／習作全對', delta: 1 },
    { id: 's5', group: '作業與評量表現', icon: '✅', label: '訂正確實完畢', delta: 1 },
    { id: 's6', group: '作業與評量表現', icon: '🏵️', label: '作業獲得「甲上」', delta: 1 },
    { id: 's7', group: '作業與評量表現', icon: '✍️', label: '字跡工整／造詞好', delta: 1 },
    { id: 's8', group: '常規與特別表現', icon: '🎒', label: '學用品帶齊（每樣）', delta: 1, note: '帶幾樣就按幾次' },
    { id: 's9', group: '常規與特別表現', icon: '🌟', label: '特殊表現', delta: 3, note: '視情況而定' },
  ],
  deducts: [
    { id: 'd1', icon: '📕', label: '作業未交', delta: -1, note: '補交完畢可再加回 1 分' },
    { id: 'd2', icon: '🎒', label: '沒帶作業／學用品', delta: -1, note: '忘記攜帶規定物品' },
    { id: 'd3', icon: '📢', label: '上課吵鬧屢勸不聽', delta: -3, note: '導師課與科任課皆適用' },
  ],
  rewards: [{ id: 'r1', icon: '😴', label: '中午免午休', cost: 3, note: '可以不睡午覺，安靜做自己的事' }],
});
export const newItemId = id;

export async function loadHonor(cls: ClassInfo): Promise<{ id?: number; cfg: HonorConfig }> {
  const e = await db.ledger.where('[classId+module]').equals([cls.id!, HONOR_MODULE]).first();
  return { id: e?.id, cfg: e ? { ...defaultHonor(), ...(e.data as Partial<HonorConfig>) } : defaultHonor() };
}
export async function saveHonor(cls: ClassInfo, entryId: number | undefined, cfg: HonorConfig) {
  const data = cfg as unknown as Record<string, unknown>;
  if (entryId) await db.ledger.update(entryId, { data });
  else await db.ledger.add({ classId: cls.id!, module: HONOR_MODULE, date: new Date().toISOString().slice(0, 10), data, createdAt: Date.now() });
}

export interface StudentHonor {
  balance: number; // 分數餘額（可能是負的）
  points: number; // 可兌換點數（星星）
  stamps: number; // 目前印章（0–4）
  debt: number; // 欠幾個印章（倒扣）
}

export function honorOf(balance: number): StudentHonor {
  if (balance < 0) return { balance, points: 0, stamps: 0, debt: -balance };
  return { balance, points: Math.floor(balance / STAMPS_PER_POINT), stamps: balance % STAMPS_PER_POINT, debt: 0 };
}

/** 每位學生的星星、印章、欠印章 */
export function computeHonor(points: Point[], redeems: LedgerEntry[]): Map<number, StudentHonor> {
  const bal = new Map<number, number>();
  const add = (sid: number, n: number) => bal.set(sid, (bal.get(sid) ?? 0) + n);
  for (const p of points) add(p.studentId, p.delta);
  for (const r of redeems) if (r.studentId) add(r.studentId, -(Number(r.data.cost) || 0) * STAMPS_PER_POINT);
  return new Map([...bal].map(([sid, b]) => [sid, honorOf(b)]));
}

export const EMPTY_HONOR: StudentHonor = honorOf(0);

// 這台電腦的音效開關
const SOUND_KEY = 'twb-honor-sound';
export const honorSoundOn = () => localStorage.getItem(SOUND_KEY) !== 'off';
export const setHonorSound = (on: boolean) => {
  try {
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
  } catch {
    /* 私密模式忽略 */
  }
};

// 這台電腦選的加分／扣分音效（v0.9.0）
const SOUND_PICK_KEY = 'twb-honor-sounds';
export function soundPick(): { plus: string; minus: string } {
  try {
    return { plus: 'ding', minus: 'buzz', ...JSON.parse(localStorage.getItem(SOUND_PICK_KEY) || '{}') };
  } catch {
    return { plus: 'ding', minus: 'buzz' };
  }
}
export function setSoundPick(p: { plus: string; minus: string }) {
  try {
    localStorage.setItem(SOUND_PICK_KEY, JSON.stringify(p));
  } catch {
    /* 私密模式忽略 */
  }
}
