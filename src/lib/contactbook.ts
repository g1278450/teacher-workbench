// 今日聯絡簿（v0.15.0）：一天一筆，存在通用台帳（會雲端同步）
import { db, type ClassInfo } from '../db';
import { shortDate } from './date';

export const CONTACT_MODULE = 'contactbook';

export type Section = 'hw' | 'bring' | 'exam' | 'note';
export const SECTIONS: { key: Section; icon: string; label: string; placeholder: string; quick: string[] }[] = [
  { key: 'hw', icon: '📚', label: '作業', placeholder: '例：國語習作 P.12–13', quick: ['國習', '數習', '國語作業簿', '數學作業簿', '閱讀心得', '生字練習'] },
  { key: 'bring', icon: '🎒', label: '明天要帶', placeholder: '例：直笛', quick: ['水壺', '餐具', '體育服', '直笛', '美勞用具', '室內鞋'] },
  { key: 'exam', icon: '📝', label: '考試', placeholder: '例：國語第 5 課聽寫', quick: ['國語聽寫', '數學小考', '英語單字', '社會小考'] },
  { key: 'note', icon: '📢', label: '提醒事項', placeholder: '例：請家長簽回條', quick: ['請家長簽聯絡簿', '訂正作業', '早點睡覺', '注意交通安全', '回條請簽名'] },
];

export type ContactData = Record<Section, string[]>;
export const emptyContact = (): ContactData => ({ hw: [], bring: [], exam: [], note: [] });

export async function loadContact(cls: ClassInfo, date: string) {
  const e = await db.ledger.where('[classId+module]').equals([cls.id!, CONTACT_MODULE]).filter((x) => x.date === date).first();
  return { id: e?.id, data: { ...emptyContact(), ...(e?.data as Partial<ContactData> | undefined) } as ContactData };
}

/** 往前找最近一天有寫的聯絡簿（「沿用上一次」用） */
export async function loadPrevContact(cls: ClassInfo, date: string) {
  const all = await db.ledger.where('[classId+module]').equals([cls.id!, CONTACT_MODULE]).toArray();
  const prev = all.filter((e) => e.date < date).sort((a, b) => b.date.localeCompare(a.date))[0];
  return prev ? { date: prev.date, data: { ...emptyContact(), ...(prev.data as Partial<ContactData>) } as ContactData } : null;
}

export async function saveContact(cls: ClassInfo, id: number | undefined, date: string, data: ContactData) {
  const d = data as unknown as Record<string, unknown>;
  if (id) await db.ledger.update(id, { data: d });
  else return db.ledger.add({ classId: cls.id!, module: CONTACT_MODULE, date, data: d, createdAt: Date.now() });
  return id;
}

/** 當天「作業登記」裡的作業：國語：習作 P.12 */
export async function homeworkLines(cls: ClassInfo, date: string) {
  const hws = await db.homeworks.where('[classId+date]').equals([cls.id!, date]).sortBy('seq');
  return hws.map((h) => (h.title ? `${h.subject}：${h.title}` : h.subject));
}

export const isEmpty = (d: ContactData) => SECTIONS.every((s) => !d[s.key].some((x) => x.trim()));

/** 複製到 LINE 的文字 */
export function contactText(clsName: string, date: string, d: ContactData) {
  const lines = [`📒 ${clsName} ${shortDate(date)} 聯絡簿`];
  SECTIONS.forEach((s) => {
    const xs = d[s.key].filter((x) => x.trim());
    if (!xs.length) return;
    lines.push('', `${s.icon} ${s.label}`);
    xs.forEach((x, i) => lines.push(`${i + 1}. ${x.trim()}`));
  });
  return lines.join('\n');
}
