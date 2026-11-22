// 日期工具：一律以瀏覽器本地時間（台灣 UTC+8）計算

export function todayStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
export const weekdayName = (d = new Date()) => WEEKDAYS[d.getDay()];

/** 從學期第一天算起是第幾週（第一天所在的那週＝第 1 週，週一為一週開始） */
export function semesterWeek(startDate: string, d = new Date()): number | null {
  if (!startDate) return null;
  const start = new Date(startDate + 'T00:00:00');
  if (isNaN(start.getTime())) return null;
  const monday = (x: Date) => {
    const t = new Date(x.getFullYear(), x.getMonth(), x.getDate());
    t.setDate(t.getDate() - ((t.getDay() + 6) % 7));
    return t;
  };
  const diff = Math.round((monday(d).getTime() - monday(start).getTime()) / 86400000);
  const w = Math.floor(diff / 7) + 1;
  return w >= 1 ? w : null;
}

export function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 11) return '早安';
  if (h < 14) return '午安';
  if (h < 18) return '午安';
  return '晚安';
}
