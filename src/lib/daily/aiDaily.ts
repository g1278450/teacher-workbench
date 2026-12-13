// v0.12.1 每日一學 × AI：再來一則、出問答題
import { askAI, parseJson } from '../ai';
import { CATS, type DailyCat, type DailyItem, type Level } from './types';

const LEVEL_DESC: Record<Level, string> = {
  low: '國小一、二年級學生（用字簡單、句子短，大約 60～100 字，避免難字）',
  mid: '國小三、四年級學生（淺顯易懂，大約 80～150 字）',
  high: '國小五、六年級學生（可以稍微深入，大約 100～200 字）',
  teacher: '國小老師（專業但實用，可以馬上用在班上，大約 120～250 字）',
};

// 各類別的欄位說明
const FIELDS: Record<DailyCat, string> = {
  idiom: 'title＝成語；body＝意思（可含典故）；extra＝一句生活化的例句',
  poem: 'title＝詩名；sub＝朝代・作者；body＝全文，每一句換行（用 \\n）；extra＝白話翻譯。只能選真實存在、廣為流傳的古典詩詞，全文必須一字不差，沒把握就選更有名的作品',
  people: 'title＝人物名字；sub＝時代・身分；body＝一個具體的小故事或貢獻',
  onthisday: 'title＝年份或節日名稱；body＝這一天發生的事。必須是確定發生在指定月日的事件',
  english: 'title＝一句英文；body＝中文意思；extra＝用法或單字小提醒',
  music: 'title＝作曲家、曲名或樂器；sub＝國家或補充；body＝小故事或知識',
  art: 'title＝藝術家或作品；sub＝作者・國家；body＝小故事或欣賞重點',
  science: 'title＝一個問題或主題；body＝簡單說明原理',
  math: 'title＝謎題名稱；body＝題目；extra＝答案和簡短解法',
  taiwan: 'title＝主題；body＝介紹台灣的地理、生態、文化或歷史知識',
  classroom: 'title＝主題；body＝觀念說明；extra＝具體做法',
  psych: 'title＝理論或效應名稱；sub＝英文名稱或提出者；body＝說明；extra＝怎麼用在教室',
  parent: 'title＝主題；body＝觀念說明；extra＝可以直接參考的說法',
  quote: 'title＝名言原文；sub＝出處（人名或書名）；body＝意思；extra＝給老師想一想的問題。出處必須正確，有爭議要註明',
  method: 'title＝教學法名稱；sub＝英文名稱（若有）；body＝說明；extra＝試試看的具體做法',
};

const SYS =
  '你是台灣國小的課程內容編輯。一律使用台灣的繁體中文與用語，中文和英文、數字之間加半形空格。' +
  '內容必須正確、適合兒童、沒有爭議；人物、年代、數字、出處都要是確定的事實，不確定就換一個你確定的主題。' +
  '只回傳 JSON，不要其他文字。';

export async function aiNewItem(cat: DailyCat, level: Level, avoid: string[], date: string) {
  const info = CATS.find((c) => c.key === cat)!;
  const [m, d] = date.slice(5).split('-').map(Number);
  const prompt =
    `請為「每日一學」的「${info.label}」類別寫一則新內容，對象是${LEVEL_DESC[level]}。\n` +
    (cat === 'onthisday' ? `日期是 ${m} 月 ${d} 日，請寫歷史上這一天發生的一件適合兒童認識的事（科學、發明、藝術、節日等）。\n` : '') +
    `欄位：${FIELDS[cat]}。\n` +
    `請不要和這些重複：${avoid.slice(0, 80).join('、')}。\n` +
    '回傳格式：{"title":"","sub":"","body":"","extra":""}（沒有用到的欄位給空字串）';
  const r = await askAI({ system: SYS, messages: [{ role: 'user', text: prompt }], json: true, temperature: 1 });
  if (!r.ok) return r;
  const j = parseJson<Partial<DailyItem>>(r.text);
  if (!j?.title || !j.body) return { ok: false as const, reason: 'AI 回傳的格式不對，再試一次' };
  const item: DailyItem = {
    title: String(j.title),
    sub: j.sub ? String(j.sub) : undefined,
    body: String(j.body).replace(/\\n/g, '\n'),
    extra: j.extra ? String(j.extra) : undefined,
    md: cat === 'onthisday' ? date.slice(5) : undefined,
  };
  return { ok: true as const, item };
}

export type QuizQ = { q: string; options?: string[]; a: string };

export async function aiQuiz(cat: DailyCat, level: Level, it: DailyItem) {
  const info = CATS.find((c) => c.key === cat)!;
  const content = [it.title, it.sub, it.body, it.extra].filter(Boolean).join('\n');
  const prompt =
    `以下是今天「每日一學」的「${info.label}」內容：\n---\n${content}\n---\n` +
    `請根據這段內容，出 3 題給${LEVEL_DESC[level]}的小問答，讓全班搶答。` +
    '題目要能從內容找到答案；可以有 1～2 題選擇題（3 個選項）、其他是簡答題；最後一題可以是開放式的想一想。' +
    '回傳格式：{"questions":[{"q":"題目","options":["A","B","C"],"a":"答案（含簡短說明）"}]}，簡答題的 options 給空陣列。';
  const r = await askAI({ system: SYS, messages: [{ role: 'user', text: prompt }], json: true, temperature: 0.7 });
  if (!r.ok) return r;
  const j = parseJson<{ questions?: QuizQ[] }>(r.text);
  const qs = (j?.questions ?? []).filter((q) => q?.q && q?.a).slice(0, 5);
  if (!qs.length) return { ok: false as const, reason: 'AI 回傳的格式不對，再試一次' };
  return { ok: true as const, questions: qs.map((q) => ({ q: String(q.q), options: (q.options ?? []).map(String).filter(Boolean), a: String(q.a) })) };
}
