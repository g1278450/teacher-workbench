// 每日一學（v0.10.0 起）：依日期挑每個類別的「今天這一則」、老師的設定（要哪些類別、自己新增的內容）、念出來
// v0.11.0：分年級（低／中／高）＋老師專區
import { db, type ClassInfo } from '../../db';
import { CATS, LEVELS, type CatInfo, type DailyCat, type DailyItem, type Level } from './types';
import { IDIOMS } from './idioms';
import { POEMS } from './poems';
import { PEOPLE } from './people';
import { ON_THIS_DAY } from './onthisday';
import { ENGLISH } from './english';
import { ART, MUSIC } from './arts';
import { MATH, SCIENCE, TAIWAN } from './science';
import { LOW } from './low';
import { CLASSROOM, METHOD, PARENT, PSYCH, QUOTE } from './teacher';
import { tagLevels } from './levels';

export { CATS, LEVELS, type CatInfo, type DailyCat, type DailyItem, type Level };

const RAW: Record<DailyCat, DailyItem[]> = {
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
  classroom: CLASSROOM,
  psych: PSYCH,
  parent: PARENT,
  quote: QUOTE,
  method: METHOD,
};
const BUILTIN = Object.fromEntries(
  (Object.keys(RAW) as DailyCat[]).map((c) => [c, [...tagLevels(c, RAW[c]), ...(LOW[c] ?? [])]]),
) as Record<DailyCat, DailyItem[]>;

export const isTeacherCat = (c: DailyCat) => !!CATS.find((x) => x.key === c)?.teacher;
const letterOf = (lv: Level) => LEVELS.find((l) => l.key === lv)!.letter;
/** 這一則適不適合這個年級（老師專區不分年級；自己新增、沒標年級的都顯示） */
const fits = (cat: DailyCat, it: DailyItem, lv: Level) => isTeacherCat(cat) || !it.lv || it.lv.includes(letterOf(lv));

export const builtinCount = (c: DailyCat, lv?: Level) => (lv ? BUILTIN[c].filter((i) => fits(c, i, lv)).length : BUILTIN[c].length);

/** 這個類別已經有的標題（請 AI 不要重複） */
export const titlesOf = (c: DailyCat, custom: { cat: DailyCat; title: string }[]) => [...BUILTIN[c].map((i) => i.title), ...custom.filter((x) => x.cat === c).map((x) => x.title)];

/** 這個年級看得到的類別 */
export const catsFor = (cats: DailyCat[], lv: Level) => cats.filter((c) => isTeacherCat(c) === (lv === 'teacher'));

/** 從班級名稱猜年級：「三年二班」→ 中年級 */
export function guessLevel(cls: ClassInfo): Level {
  const name = cls.name.trim();
  const n = '一二三四五六'.indexOf(name[0]) + 1 || Number(name.match(/\d/)?.[0] ?? 0);
  return n === 1 || n === 2 ? 'low' : n === 5 || n === 6 ? 'high' : 'mid';
}

// ───── 老師的設定（一個班一筆，跟著備份和雲端同步） ─────
export const DAILY_MODULE = 'daily';
export type CustomItem = DailyItem & { cat: DailyCat; id: string };
export interface DailyConfig {
  cats: DailyCat[]; // 要顯示的類別（照這個順序）
  custom: CustomItem[];
  level?: Level; // 預設年級（v0.11.0）
}
export const defaultDaily = (): DailyConfig => ({ cats: CATS.map((c) => c.key), custom: [] });

export async function loadDaily(cls: ClassInfo): Promise<{ id?: number; cfg: DailyConfig }> {
  const e = await db.ledger.where('[classId+module]').equals([cls.id!, DAILY_MODULE]).first();
  const cfg: DailyConfig = e ? { ...defaultDaily(), ...(e.data as Partial<DailyConfig>) } : defaultDaily();
  if (!cfg.level) {
    // v0.10.0 存的設定：補上老師專區的類別、從班名猜年級
    cfg.cats = [...cfg.cats, ...CATS.filter((c) => c.teacher && !cfg.cats.includes(c.key)).map((c) => c.key)];
    cfg.level = guessLevel(cls);
  }
  return { id: e?.id, cfg };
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
export function pickItem(cat: DailyCat, date: string, cfg: DailyConfig, offset = 0, level: Level = cfg.level ?? 'mid'): Pick | null {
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
  const all = [...BUILTIN[cat], ...mine];
  const fit = all.filter((i) => fits(cat, i, level));
  const pool = fit.length ? fit : all; // 這個年級沒有內容就全部輪
  if (!pool.length) return null;
  const salt = CATS.findIndex((c) => c.key === cat) * 7; // 不同類別錯開
  return { item: pool[mod(dayNum(date) + salt + offset, pool.length)] };
}

/** 首頁用：今天輪到哪一個類別 */
export function featuredCat(date: string, cfg: DailyConfig, level: Level = cfg.level ?? 'mid'): DailyCat | null {
  const cats = catsFor(cfg.cats, level);
  return cats.length ? cats[mod(dayNum(date), cats.length)] : null;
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
