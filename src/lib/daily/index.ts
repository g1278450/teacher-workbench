// 每日一學（v0.10.0）：依日期挑每個類別的「今天這一則」、老師的設定（要哪些類別、自己新增的內容）、念出來
import { db, type ClassInfo } from '../../db';
import { CATS, type DailyCat, type DailyItem } from './types';
import { IDIOMS } from './idioms';
import { POEMS } from './poems';
import { PEOPLE } from './people';
import { ON_THIS_DAY } from './onthisday';
import { ENGLISH } from './english';
import { ART, MUSIC } from './arts';
import { MATH, SCIENCE, TAIWAN } from './science';

export { CATS, type DailyCat, type DailyItem };

const BUILTIN: Record<DailyCat, DailyItem[]> = {
  idiom: IDIOMS,
  poem: POEMS,
  people: PEOPLE,
  onthisday: ON_THIS_DAY,
  english: ENGLISH,
  music: MUSIC,
  art: ART,
  science: SCIENCE,
  math: MATH,
  taiwan: TAIWAN,
};
export const builtinCount = (c: DailyCat) => BUILTIN[c].length;

// ───── 老師的設定（一個班一筆，跟著備份和雲端同步） ─────
export const DAILY_MODULE = 'daily';
export type CustomItem = DailyItem & { cat: DailyCat; id: string };
export interface DailyConfig {
  cats: DailyCat[]; // 要顯示的類別（照這個順序）
  custom: CustomItem[];
}
export const defaultDaily = (): DailyConfig => ({ cats: CATS.map((c) => c.key), custom: [] });

export async function loadDaily(cls: ClassInfo): Promise<{ id?: number; cfg: DailyConfig }> {
  const e = await db.ledger.where('[classId+module]').equals([cls.id!, DAILY_MODULE]).first();
  return { id: e?.id, cfg: e ? { ...defaultDaily(), ...(e.data as Partial<DailyConfig>) } : defaultDaily() };
}
export async function saveDaily(cls: ClassInfo, entryId: number | undefined, cfg: DailyConfig) {
  const data = cfg as unknown as Record<string, unknown>;
  if (entryId) await db.ledger.update(entryId, { data });
  else await db.ledger.add({ classId: cls.id!, module: DAILY_MODULE, date: new Date().toISOString().slice(0, 10), data, createdAt: Date.now() });
}

// ───── 今天是哪一則 ─────
const dayNum = (date: string) => Math.floor(Date.parse(date + 'T00:00:00Z') / 86_400_000);
const mod = (a: number, n: number) => ((a % n) + n) % n;

export interface Pick {
  item: DailyItem;
  note?: string; // 例：「今天沒有收錄，介紹 3 天後的…」
}

/** 某類別在某一天要顯示的那一則；offset＝老師按「換一則」 */
export function pickItem(cat: DailyCat, date: string, cfg: DailyConfig, offset = 0): Pick | null {
  const mine = cfg.custom.filter((c) => c.cat === cat);
  if (cat === 'onthisday') {
    const all = [...mine, ...BUILTIN.onthisday].filter((i) => i.md);
    if (!all.length) return null;
    const md = date.slice(5);
    const today = all.filter((i) => i.md === md);
    if (today.length) return { item: today[mod(offset, today.length)] };
    // 今天沒有收錄：介紹接下來最近的那一天
    const y = Number(date.slice(0, 4));
    const t0 = Date.parse(date + 'T00:00:00Z');
    const next = all
      .map((i) => {
        let t = Date.parse(`${y}-${i.md}T00:00:00Z`);
        if (t < t0) t = Date.parse(`${y + 1}-${i.md}T00:00:00Z`);
        return { i, days: Math.round((t - t0) / 86_400_000) };
      })
      .filter((x) => !Number.isNaN(x.days))
      .sort((a, b) => a.days - b.days);
    const x = next[mod(offset, next.length)];
    const [m, d] = x.i.md!.split('-').map(Number);
    return { item: x.i, note: `今天沒有收錄，先介紹 ${m} 月 ${d} 日（再過 ${x.days} 天）` };
  }
  const pool = [...BUILTIN[cat], ...mine];
  if (!pool.length) return null;
  const salt = CATS.findIndex((c) => c.key === cat) * 7; // 不同類別錯開
  return { item: pool[mod(dayNum(date) + salt + offset, pool.length)] };
}

/** 首頁用：今天輪到哪一個類別 */
export function featuredCat(date: string, cfg: DailyConfig): DailyCat | null {
  return cfg.cats.length ? cfg.cats[mod(dayNum(date), cfg.cats.length)] : null;
}

// ───── 念出來 ─────
function voiceFor(lang: 'zh' | 'en') {
  const all = speechSynthesis.getVoices();
  if (lang === 'en') return all.find((v) => /^en[-_]US/i.test(v.lang)) ?? all.find((v) => /^en/i.test(v.lang)) ?? null;
  return all.find((v) => /zh[-_]TW|cmn[-_]TW/i.test(v.lang)) ?? all.find((v) => /^zh/i.test(v.lang)) ?? null;
}
function utter(text: string, lang: 'zh' | 'en', rate: number) {
  const u = new SpeechSynthesisUtterance(text);
  const v = voiceFor(lang);
  if (v) u.voice = v;
  u.lang = v?.lang ?? (lang === 'en' ? 'en-US' : 'zh-TW');
  u.rate = rate;
  return u;
}
export function speakItem(cat: DailyCat, it: DailyItem, withExtra: boolean) {
  if (!('speechSynthesis' in window)) return false;
  speechSynthesis.cancel();
  if (cat === 'english') {
    speechSynthesis.speak(utter(it.title, 'en', 0.8));
    speechSynthesis.speak(utter(it.body, 'zh', 0.95));
    speechSynthesis.speak(utter(it.title, 'en', 0.8));
    return true;
  }
  const parts = [it.title, it.sub, it.body.replace(/\n/g, ''), withExtra ? it.extra : ''].filter(Boolean);
  speechSynthesis.speak(utter(parts.join('。'), 'zh', 0.9));
  return true;
}
export const stopSpeak = () => 'speechSynthesis' in window && speechSynthesis.cancel();
