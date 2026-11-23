// 日期工具：一律以瀏覽器本地時間（台灣 UTC+8）計算

export function todayStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const parseDate = (s: string) => new Date(s + 'T00:00:00');

export function addDays(s: string, n: number) {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return todayStr(d);
}

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
const WEEKDAYS_SHORT = ['日', '一', '二', '三', '四', '五', '六'];
export const weekdayName = (d = new Date()) => WEEKDAYS[d.getDay()];
export const isWeekend = (s: string) => [0, 6].includes(parseDate(s).getDay());

/** 11/22（日） */
export function shortDate(s: string) {
  const d = parseDate(s);
  return `${d.getMonth() + 1}/${d.getDate()}（${WEEKDAYS_SHORT[d.getDay()]}）`;
}

/** 該日所在週的星期一 */
export function mondayOf(s: string) {
  const d = parseDate(s);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return todayStr(d);
}

export const monthStart = (s: string) => s.slice(0, 8) + '01';

/** 起訖之間（含）的上課日（週一到週五） */
export function schoolDays(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (!isWeekend(d)) out.push(d);
  return out;
}

/** 從學期第一天算起是第幾週（第一天所在的那週＝第 1 週，週一為一週開始） */
export function semesterWeek(startDate: string, d = new Date()): number | null {
  if (!startDate) return null;
  const start = parseDate(startDate);
  if (isNaN(start.getTime())) return null;
  const diff = Math.round((parseDate(mondayOf(todayStr(d))).getTime() - parseDate(mondayOf(startDate)).getTime()) / 86400000);
  const w = Math.floor(diff / 7) + 1;
  return w >= 1 ? w : null;
}

export function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 11) return '早安';
  if (h < 18) return '午安';
  return '晚安';
}
