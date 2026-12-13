// v0.13.0 期末評語 × AI：把這學期的資料整理成「不含姓名、不含敏感資訊」的摘要，請 AI 寫草稿
import type { LedgerEntry } from '../db';
import { askAI, maskNames } from './ai';
import type { StudentFacts } from './facts';

export type Tone = 'warm' | 'concrete' | 'brief' | 'humor';
export const TONES: { key: Tone; label: string; desc: string }[] = [
  { key: 'warm', label: '溫暖鼓勵', desc: '語氣溫暖、多鼓勵，對孩子說話（用「你」）' },
  { key: 'concrete', label: '具體客觀', desc: '具體描述表現與建議，適合給家長看（用「該生」或「孩子」）' },
  { key: 'brief', label: '簡潔正式', desc: '簡潔、正式，適合成績單評語欄' },
  { key: 'humor', label: '活潑有趣', desc: '輕鬆活潑、有一點幽默，但不失禮' },
];

// 只送個性類的標籤；家庭、特教、健康相關的一律不送
const SAFE_TAGS = new Set(['熱心助人', '文靜', '活潑', '愛閱讀', '運動好', '需要鼓勵']);

/** 這學期的重點（不含姓名、家庭、輔導內容） */
export function factLines(f: StudentFacts, events: LedgerEntry[]): string[] {
  const L: string[] = [];
  const { s } = f;
  if (s.gender) L.push(`性別：${s.gender}`);
  if (s.role) L.push(`擔任幹部：${s.role}`);
  const tags = s.tags.filter((t) => SAFE_TAGS.has(t));
  if (tags.length) L.push(`個性特質：${tags.join('、')}`);
  if (f.attendance.rolledDays >= 5) L.push(f.attendance.absentDays ? `出勤：缺席 ${f.attendance.absentDays} 天` : '出勤：全勤');
  if (f.hw.rate !== null) L.push(`作業繳交率：${Math.round(f.hw.rate * 100)}%（評甲 ${f.hw.grades.甲} 次）`);
  if (f.points.topPlus.length) L.push(`常被肯定的表現：${f.points.topPlus.map(([r, n]) => `${r}（${n} 次）`).join('、')}`);
  if (f.points.topMinus.length) L.push(`需要加強的地方：${f.points.topMinus.map(([r, n]) => `${r}（${n} 次）`).join('、')}`);
  const ex = f.exams.filter((e) => e.avgPct !== null);
  if (ex.length) {
    const last = ex[ex.length - 1];
    L.push(`最近考試平均：${last.avgPct!.toFixed(0)} 分`);
    if (ex.length >= 2) {
      const diff = last.avgPct! - ex[ex.length - 2].avgPct!;
      if (Math.abs(diff) >= 3) L.push(`成績趨勢：比上次${diff > 0 ? '進步' : '退步'} ${Math.abs(diff).toFixed(0)} 分`);
    }
  }
  const mine = events.filter((e) => e.studentId === s.id).slice(0, 5);
  for (const e of mine) L.push(`事件：${String(e.data.kind ?? '')} ${String(e.data.title ?? '')}`.trim());
  return L;
}

export async function aiComment(opts: {
  f: StudentFacts;
  events: LedgerEntry[];
  allNames: string[];
  tone: Tone;
  length: number;
  note: string; // 老師補充
  current: string; // 目前已經寫的（有的話就請 AI 潤飾）
}) {
  const { f, tone, length } = opts;
  const t = TONES.find((x) => x.key === tone)!;
  const facts = factLines(f, opts.events);
  const raw =
    `請幫我寫一段國小學生的期末評語。\n` +
    `【這學期的資料】\n${facts.length ? facts.map((x) => '・' + x).join('\n') : '（資料不多）'}\n` +
    (opts.note.trim() ? `【老師補充】\n${opts.note.trim()}\n` : '') +
    (opts.current.trim() ? `【老師已經寫的草稿，請以它為基礎潤飾、補充，保留原本的重點】\n${opts.current.trim()}\n` : '') +
    `【要求】\n・語氣：${t.desc}\n・長度：約 ${length} 字（正負 15 字），寫成一段，不要條列、不要標題\n` +
    '・先寫優點，再溫和地提一個可以努力的方向，最後給祝福或期許\n' +
    '・根據資料寫具體的內容，不要編造資料裡沒有的事件或比賽\n' +
    '・不要提到名字、座號、分數數字、家庭狀況；要稱呼時用「你」或「孩子」\n' +
    '・只回傳評語本身';
  // 姓名一律換成代號（老師補充、草稿裡可能會打到名字）
  const m = maskNames(raw, opts.allNames);
  const r = await askAI({
    system:
      '你是經驗豐富的台灣國小導師，擅長寫溫暖、具體、不制式的期末評語。一律使用台灣繁體中文與用語，中文和英文、數字之間加半形空格。',
    messages: [{ role: 'user', text: m.text }],
    temperature: 0.9,
  });
  if (!r.ok) return r;
  const text = m.unmask(r.text).trim().replace(/^["「]|["」]$/g, '');
  return { ok: true as const, text };
}
