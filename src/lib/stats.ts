import { ABSENT_STATUSES, type Attendance, type Homework, type HomeworkRecord, type Student } from '../db';

/**
 * 出勤率：只算「已完成點名」的日子。
 * 考勤只存例外（出席不存），缺席＝病假、事假、曠課；半天假算 0.5。
 */
export function attendanceRate(records: Attendance[], rolledDates: string[], studentCount: number) {
  const days = new Set(rolledDates);
  if (!days.size || !studentCount) return null;
  const absent = records
    .filter((r) => days.has(r.date))
    .reduce((sum, r) => sum + (ABSENT_STATUSES.includes(r.status) ? (r.period && r.period !== '全天' ? 0.5 : 1) : 0), 0);
  const total = days.size * studentCount;
  return { rate: 1 - absent / total, days: days.size, absent };
}

/** 已點名的日期（存在台帳 module = 'roll'） */
export const ROLL_MODULE = 'roll';

/** 作業繳交率：免做不算，未交算沒交 */
export function homeworkSubmitRate(records: HomeworkRecord[]) {
  const counted = records.filter((r) => r.grade !== '免做');
  if (!counted.length) return null;
  const missing = counted.filter((r) => r.grade === '未交').length;
  return { rate: 1 - missing / counted.length, missing, total: counted.length };
}

/** 每位學生目前「連續未交」次數（依作業日期由新到舊，遇到有交就停） */
export function consecutiveMissing(students: Student[], homeworks: Homework[], records: HomeworkRecord[]) {
  const sorted = [...homeworks].sort((a, b) => (a.date === b.date ? b.seq - a.seq : b.date.localeCompare(a.date)));
  const byHw = new Map<number, Map<number, HomeworkRecord>>();
  for (const r of records) {
    if (!byHw.has(r.homeworkId)) byHw.set(r.homeworkId, new Map());
    byHw.get(r.homeworkId)!.set(r.studentId, r);
  }
  const out = new Map<number, number>();
  for (const s of students) {
    let n = 0;
    for (const hw of sorted) {
      const r = byHw.get(hw.id!)?.get(s.id!);
      if (!r || r.grade === '免做') continue; // 未登記或免做就略過
      if (r.grade === '未交') n++;
      else break;
    }
    out.set(s.id!, n);
  }
  return out;
}
