// 生肖：依農曆新年切換（吉祥物會跟著換）
export const ZODIAC = ['鼠', '牛', '虎', '兔', '龍', '蛇', '馬', '羊', '猴', '雞', '狗', '豬'] as const;
export type Zodiac = (typeof ZODIAC)[number];

// 農曆正月初一（國曆）
const LUNAR_NEW_YEAR: Record<number, string> = {
  2024: '2024-02-10',
  2025: '2025-01-29',
  2026: '2026-02-17',
  2027: '2027-02-06',
  2028: '2028-01-26',
  2029: '2029-02-13',
  2030: '2030-02-03',
  2031: '2031-01-23',
  2032: '2032-02-11',
  2033: '2033-01-31',
  2034: '2034-02-19',
  2035: '2035-02-08',
};

/** 今天是哪個生肖年。表格以外的年份用 2 月 4 日（立春附近）估計 */
export function zodiacOf(d = new Date()): Zodiac {
  const y = d.getFullYear();
  const iso = `${y}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const lny = LUNAR_NEW_YEAR[y] ?? `${y}-02-04`;
  const lunarYear = iso >= lny ? y : y - 1;
  return ZODIAC[(((lunarYear - 2020) % 12) + 12) % 12]; // 2020 是鼠年
}

/** 離今年聖誕節還有幾天（過了就算明年） */
export function daysToChristmas(d = new Date()) {
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  let xmas = new Date(d.getFullYear(), 11, 25);
  if (today > xmas) xmas = new Date(d.getFullYear() + 1, 11, 25);
  return Math.round((xmas.getTime() - today.getTime()) / 86400000);
}

/** 離跨年（明年 1/1）還有幾天；12/31 是 1 */
export function daysToNewYear(d = new Date()) {
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const ny = new Date(d.getFullYear() + 1, 0, 1);
  return Math.round((ny.getTime() - today.getTime()) / 86400000);
}

/** 新年快樂要說哪一年：12 月說明年，1 月說今年 */
export function greetingYear(d = new Date()) {
  return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
}
