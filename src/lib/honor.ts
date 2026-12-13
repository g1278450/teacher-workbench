// 班級榮譽集點（v0.8.0）
//
// 規則：
// - 加 1 分＝蓋 1 個印章；集滿 5 個印章自動清空、換成 1 點（可兌換點數）
// - 扣分只扣印章，最低扣到 0，已經換到的點數不會被扣
// - 點數可以換獎勵（老師自訂項目和需要幾點）
// - 全班另有一個團體目標（例：海盜公園活動半節課，6 點），老師手動加減
//
// 分數本身還是存在 db.points（跟以前的紀律積分同一張表，首頁、週報、學生檔案照用），
// 印章和點數是把每位學生的分數「照時間順序重播」算出來的，所以補記、刪除、復原都會自動重算。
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
  stamps: number; // 目前印章（0–4）
  earned: number; // 累計換到的點數
  spent: number; // 已經拿去換獎勵的點數
  points: number; // 可兌換點數＝earned − spent
}

/** 照時間順序重播分數，算出每位學生的印章和點數 */
export function computeHonor(points: Point[], redeems: LedgerEntry[]): Map<number, StudentHonor> {
  const m = new Map<number, StudentHonor>();
  const get = (sid: number) => {
    let h = m.get(sid);
    if (!h) m.set(sid, (h = { stamps: 0, earned: 0, spent: 0, points: 0 }));
    return h;
  };
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date) || a.id! - b.id!);
  for (const p of sorted) {
    const h = get(p.studentId);
    if (p.delta > 0) {
      h.stamps += p.delta;
      h.earned += Math.floor(h.stamps / STAMPS_PER_POINT);
      h.stamps %= STAMPS_PER_POINT;
    } else h.stamps = Math.max(0, h.stamps + p.delta); // 扣分只扣印章，最低 0
  }
  for (const r of redeems) if (r.studentId) get(r.studentId).spent += Number(r.data.cost) || 0;
  for (const h of m.values()) h.points = h.earned - h.spent;
  return m;
}

export const EMPTY_HONOR: StudentHonor = { stamps: 0, earned: 0, spent: 0, points: 0 };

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
