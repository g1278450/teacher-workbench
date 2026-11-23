import { DEFAULT_PERIODS, type ClassInfo, type Period, type Timetable, type TimetableCell } from '../db';

export const WEEKDAYS_LABEL = ['一', '二', '三', '四', '五'];

export const getTimetable = (cls: ClassInfo): Timetable => cls.timetable ?? { periods: DEFAULT_PERIODS, cells: {} };

export const cellKey = (day: number, period: number) => `${day}-${period}`;

/** 某天（1=週一…5=週五）的課，依節次排序 */
export function dayLessons(tt: Timetable, day: number): { period: Period; index: number; cell?: TimetableCell }[] {
  return tt.periods.map((period, index) => ({ period, index, cell: tt.cells[cellKey(day, index)] }));
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** 現在是第幾節、下一節是第幾節（都以 index 表示，沒有就是 -1） */
export function nowAndNext(tt: Timetable, d = new Date()) {
  const m = d.getHours() * 60 + d.getMinutes();
  const current = tt.periods.findIndex((p) => toMin(p.start) <= m && m < toMin(p.end));
  const next = tt.periods.findIndex((p) => toMin(p.start) > m);
  return { current, next };
}

/** 刪掉某一節後，後面節次的格子要往前移 */
export function removePeriod(tt: Timetable, index: number): Timetable {
  const cells: Record<string, TimetableCell> = {};
  for (const [k, v] of Object.entries(tt.cells)) {
    const [day, p] = k.split('-').map(Number);
    if (p === index) continue;
    cells[cellKey(day, p > index ? p - 1 : p)] = v;
  }
  return { periods: tt.periods.filter((_, i) => i !== index), cells };
}

export const EXTRA_SUBJECTS = ['晨光時間', '導師時間', '綜合活動', '本土語文', '閱讀', '體育', '音樂', '美勞', '電腦', '彈性課程'];
