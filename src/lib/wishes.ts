// 新年新希望（v0.15.3）：一年一筆，存在通用台帳（會雲端同步）
// 每個學生 1–3 個願望；有時光膠囊開箱日（預設 6/30），期中可以打勾「做到了」，可選擇同時加 1 點榮譽點數
import { db, type ClassInfo } from '../db';
import { askAI, maskNames, parseJson, SYSTEM_TEACHER } from './ai';
import { todayStr } from './date';
import { greetingYear } from './zodiac';

export const WISH_MODULE = 'wishes';
export const MAX_WISHES = 3;

export type WishCat = 'study' | 'life' | 'heart' | 'hobby' | 'family';
export const CATS: { v: WishCat; icon: string; label: string; prompts: string[] }[] = [
  { v: 'study', icon: '📚', label: '學習', prompts: ['我希望學會…', '我每天要讀 10 分鐘的課外書', '考試前我要先複習', '我要把字寫得更漂亮'] },
  { v: 'life', icon: '🏠', label: '生活', prompts: ['我每天要自己整理書包', '我要早點睡、早點起床', '我要多喝水、多運動', '我要少看一點電視和手機'] },
  { v: 'heart', icon: '💖', label: '品格', prompts: ['我要多跟同學說謝謝', '我要幫助需要幫忙的同學', '生氣的時候我會先深呼吸', '我要勇敢舉手發言'] },
  { v: 'hobby', icon: '🎨', label: '興趣', prompts: ['我想學會一種樂器', '我想學會游泳或騎腳踏車', '我想畫完一本畫冊', '我想學會做一道菜'] },
  { v: 'family', icon: '👨‍👩‍👧', label: '家人', prompts: ['我想幫家人做家事', '我要每天跟家人說我愛你', '我想和家人一起去旅行', '我要多陪爺爺奶奶聊天'] },
];
export const catOf = (v: WishCat) => CATS.find((c) => c.v === v) ?? CATS[0];

export interface Wish {
  id: string;
  studentId: number;
  cat: WishCat;
  text: string;
  original?: string; // AI 改寫前小朋友寫的原句
  done?: string; // 做到了的日期
  pointId?: number; // 做到了時加的那 1 點（取消打勾會一起刪掉）
  createdAt: number;
}
export interface WishBook {
  year: number;
  openDate: string; // 時光膠囊開箱日
  rewardPoint: boolean; // 做到了要不要加 1 點
  wishes: Wish[];
}

export const currentWishYear = () => greetingYear(new Date());
export const defaultBook = (year: number): WishBook => ({ year, openDate: `${year}-06-30`, rewardPoint: true, wishes: [] });

let seq = 0;
export const wishId = () => `w${Date.now().toString(36)}${(seq++).toString(36)}`;

export async function loadWishes(cls: ClassInfo, year: number) {
  const e = await db.ledger
    .where('[classId+module]')
    .equals([cls.id!, WISH_MODULE])
    .filter((x) => (x.data as Partial<WishBook>).year === year)
    .first();
  return { id: e?.id, book: { ...defaultBook(year), ...(e?.data as Partial<WishBook> | undefined) } as WishBook };
}

/** 存整本（同一年只有一筆）；回傳 id */
export async function saveWishes(cls: ClassInfo, id: number | undefined, book: WishBook): Promise<number> {
  const data = book as unknown as Record<string, unknown>;
  if (id) {
    await db.ledger.update(id, { data });
    return id;
  }
  // 沒有 id 時再確認一次，避免兩個地方同時新增出兩筆
  const again = await loadWishes(cls, book.year);
  if (again.id) {
    await db.ledger.update(again.id, { data });
    return again.id;
  }
  return db.ledger.add({ classId: cls.id!, module: WISH_MODULE, date: `${book.year}-01-01`, data, createdAt: Date.now() }) as Promise<number>;
}

/** 用最新的資料改，避免輪流填寫和老師同時改時蓋掉 */
export async function updateWishes(cls: ClassInfo, year: number, fn: (b: WishBook) => WishBook) {
  const { id, book } = await loadWishes(cls, year);
  return saveWishes(cls, id, fn(book));
}

/** 做到了／取消：可選擇一起加或刪 1 點 */
export async function toggleDone(cls: ClassInfo, year: number, w: Wish) {
  const { book } = await loadWishes(cls, year);
  const cur = book.wishes.find((x) => x.id === w.id);
  if (!cur) return;
  let patch: Partial<Wish>;
  if (cur.done) {
    if (cur.pointId) await db.points.delete(cur.pointId).catch(() => {});
    patch = { done: undefined, pointId: undefined };
  } else {
    let pointId: number | undefined;
    if (book.rewardPoint)
      pointId = (await db.points.add({ classId: cls.id!, studentId: cur.studentId, date: todayStr(), delta: 1, reason: `新年新希望做到了：${cur.text.slice(0, 20)}` })) as number;
    patch = { done: todayStr(), pointId };
  }
  await updateWishes(cls, year, (b) => ({ ...b, wishes: b.wishes.map((x) => (x.id === w.id ? { ...x, ...patch } : x)) }));
}

export function daysUntil(date: string, from = todayStr()) {
  return Math.round((new Date(date + 'T00:00:00').getTime() - new Date(from + 'T00:00:00').getTime()) / 86400000);
}

/** AI：把抽象的願望改成小朋友做得到的小目標。回傳和輸入同順序 */
export async function concretize(items: { text: string; cat: WishCat }[], names: string[]): Promise<{ ok: true; texts: string[] } | { ok: false; reason: string }> {
  const m = maskNames(items.map((x, i) => `${i + 1}. [${catOf(x.cat).label}] ${x.text}`).join('\n'), names);
  const r = await askAI({
    system: SYSTEM_TEACHER,
    json: true,
    temperature: 0.6,
    messages: [
      {
        role: 'user',
        text:
          '下面是國小學生寫的新年新希望。請把每一個改寫成「具體、做得到、可以檢查」的小目標，例如「我要變聰明」→「我每天讀 10 分鐘課外書」、「我要變乖」→「上課想說話先舉手」。\n' +
          '規則：用小朋友的口吻、第一人稱「我」開頭；20 個字以內；保留原本的意思和興趣；本來就很具體的就只稍微修順，不要改意思；不要說教。\n' +
          `只回 JSON：{"items": ["改寫1", "改寫2", ...]}，數量和順序要跟原本一樣（共 ${items.length} 個）。\n\n` +
          m.text,
      },
    ],
  });
  if (!r.ok) return r;
  const j = parseJson<{ items?: unknown }>(r.text);
  const arr = Array.isArray(j?.items) ? (j!.items as unknown[]).map((x) => m.unmask(String(x ?? '').trim())) : [];
  if (arr.length !== items.length || arr.some((x) => !x)) return { ok: false, reason: 'AI 回的格式不對，再試一次' };
  return { ok: true, texts: arr };
}

/** 列印：一張 A4 四張卡（2×2） */
export function printCards(year: number, cards: { seat: number; name: string; wishes: Wish[] }[], className: string) {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const card = (c: (typeof cards)[number]) => `
    <div class="card">
      <div class="top">✨ ${year} 我的新年新希望 ✨</div>
      <div class="who">${esc(className)}　${c.seat} 號　${esc(c.name)}</div>
      <ol>${c.wishes.map((w) => `<li><span class="cat">${catOf(w.cat).icon} ${catOf(w.cat).label}</span>${esc(w.text)}</li>`).join('')}${Array.from({ length: Math.max(0, MAX_WISHES - c.wishes.length) }, () => '<li class="blank"><span class="cat">　</span>　</li>').join('')}</ol>
      <div class="sign"><span>我會努力做到！簽名：＿＿＿＿＿＿</span><span>家長：＿＿＿＿＿＿</span></div>
    </div>`;
  const pages: string[] = [];
  for (let i = 0; i < cards.length; i += 4) pages.push(`<section class="page">${cards.slice(i, i + 4).map(card).join('')}</section>`);
  const html = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>${year} 新年新希望</title><style>
    @page { size: A4; margin: 10mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: "PingFang TC", "Microsoft JhengHei", sans-serif; color: #3a2a12; }
    .page { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; gap: 8mm; height: 277mm; page-break-after: always; }
    .page:last-child { page-break-after: auto; }
    .card { border: 2.5px dashed #d4a017; border-radius: 14px; padding: 7mm 6mm; display: flex; flex-direction: column; background: #fffaf0; }
    .top { text-align: center; font-size: 17pt; font-weight: 900; color: #c4282f; }
    .who { text-align: center; margin: 3mm 0 4mm; font-size: 12pt; }
    ol { list-style: none; padding: 0; margin: 0; flex: 1; display: flex; flex-direction: column; gap: 4mm; }
    li { border-bottom: 1.5px solid #e8d7a8; padding-bottom: 2mm; font-size: 13pt; line-height: 1.5; min-height: 16mm; }
    .cat { display: block; font-size: 9pt; color: #a07a1a; }
    .sign { display: flex; flex-direction: column; gap: 3mm; font-size: 10pt; margin-top: 4mm; }
    @media screen { body { background: #eee; } .page { width: 190mm; margin: 10mm auto; background: #fff; padding: 0; } }
  </style></head><body>${pages.join('')}<script>setTimeout(function(){window.print()},400)</script></body></html>`;
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  return true;
}
