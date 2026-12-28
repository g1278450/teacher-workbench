// 首頁與吉祥物共用的「今天」資料：數字、待辦、值得關注，兩邊才會一致
import { useLiveQuery } from 'dexie-react-hooks';
import { db, scoreSettings, type ClassInfo, type LedgerEntry, type Student } from '../db';
import { addDays, mondayOf, todayStr } from './date';
import { attendanceRate, consecutiveMissing, homeworkSubmitRate, ROLL_MODULE } from './stats';
import { buildRows, compareRanks } from './scores';
import { dayLessons, getTimetable, nowAndNext } from './timetable';
import { daysToChristmas, daysToNewYear, greetingYear, zodiacOf } from './zodiac';
import type { PageKey } from '../nav';

export type Watch = { s: Student; reasons: string[] };
export type Todo = { label: string; done: boolean; sub?: string; go?: PageKey; entry?: LedgerEntry };

export function useDashboard(cls: ClassInfo) {
  const now = new Date();
  const today = todayStr(now);
  const weekStart = mondayOf(today);

  const data = useLiveQuery(async () => {
    const id = cls.id!;
    const students = await db.students.where('classId').equals(id).sortBy('seatNo');
    const attendance = await db.attendance.where('[classId+date]').between([id, weekStart], [id, today], true, true).toArray();
    const rolled = (await db.ledger.where('[classId+module]').equals([id, ROLL_MODULE]).toArray()).map((e) => e.date);
    const homeworks = await db.homeworks.where('classId').equals(id).toArray();
    const hwRecords = await db.homeworkRecords.where('homeworkId').anyOf(homeworks.map((h) => h.id!)).toArray();
    const points = await db.points.where('[classId+date]').between([id, weekStart], [id, today], true, true).toArray();
    const contacts = await db.ledger
      .where('[classId+module]')
      .equals([id, 'parents'])
      .filter((e) => e.date >= addDays(today, -30) && e.date <= today)
      .count();
    const todaySchedule = await db.ledger
      .where('[classId+module]')
      .equals([id, 'schedule'])
      .filter((e) => e.date === today)
      .toArray();
    const exams = await db.exams.where('classId').equals(id).sortBy('date');
    const [prevExam, lastExam] = exams.slice(-2).length === 2 ? exams.slice(-2) : [undefined, exams[exams.length - 1]];
    const lastScores = lastExam ? await db.scores.where('examId').equals(lastExam.id!).toArray() : [];
    const prevScores = prevExam ? await db.scores.where('examId').equals(prevExam.id!).toArray() : [];
    return { students, attendance, rolled, homeworks, hwRecords, points, contacts, todaySchedule, lastExam, prevExam, lastScores, prevScores };
  }, [cls.id, today]);

  if (!data) return null;
  const { students, attendance, rolled, homeworks, hwRecords, points, contacts, todaySchedule, lastExam, prevExam, lastScores, prevScores } = data;
  const st = scoreSettings(cls);

  // ── 數字 ──
  const att = attendanceRate(attendance, rolled.filter((d) => d >= weekStart && d <= today), students.length);
  const recentHwIds = new Set(homeworks.filter((h) => h.date >= addDays(today, -14)).map((h) => h.id));
  const hw = homeworkSubmitRate(hwRecords.filter((r) => recentHwIds.has(r.homeworkId)));
  const plus = points.filter((p) => p.delta > 0).reduce((s, p) => s + p.delta, 0);
  const minus = points.filter((p) => p.delta < 0).reduce((s, p) => s + p.delta, 0);
  const rolledToday = rolled.includes(today);
  const todayRecs = attendance.filter((r) => r.date === today);
  const lastRows = lastExam ? buildRows(lastExam, lastScores, students) : [];
  const ranked = lastRows.filter((r) => r.avgPct !== null);
  const examAvg = ranked.length ? ranked.reduce((s, r) => s + r.avgPct!, 0) / ranked.length : null;
  const regress = lastExam && prevExam ? compareRanks(lastRows, buildRows(prevExam, prevScores, students), st).regress : [];

  // ── 值得關注 ──
  const streak = consecutiveMissing(students, homeworks, hwRecords);
  const weekPts = new Map<number, number>();
  points.forEach((p) => weekPts.set(p.studentId, (weekPts.get(p.studentId) ?? 0) + p.delta));
  const watch: Watch[] = students
    .map((s) => {
      const reasons: string[] = [];
      const n = streak.get(s.id!) ?? 0;
      if (n >= 2) reasons.push(`作業連續 ${n} 次未交`);
      const truant = attendance.filter((r) => r.studentId === s.id && r.status === '曠課').length;
      if (truant) reasons.push(`本週曠課 ${truant} 次`);
      const wp = weekPts.get(s.id!) ?? 0;
      if (wp <= -3) reasons.push(`本週積分 ${wp}`);
      const rg = regress.find((c) => c.row.s.id === s.id);
      if (rg) reasons.push(`退了 ${-rg.delta} 名`);
      if (s.tags.includes('需要關注')) reasons.push('需要關注');
      return { s, reasons };
    })
    .filter((w) => w.reasons.length);

  // ── 今天的課 ──
  const tt = getTimetable(cls);
  const dow = now.getDay();
  const isSchoolDay = dow >= 1 && dow <= 5;
  const lessons = isSchoolDay ? dayLessons(tt, dow).filter((l) => l.cell) : [];
  const { current, next } = nowAndNext(tt, now);

  // ── 今天要做的事（會自動打勾） ──
  const hwToday = homeworks.filter((h) => h.date === today);
  const todos: Todo[] = [
    {
      label: '點名',
      done: rolledToday,
      sub: rolledToday ? `請假 ${todayRecs.filter((r) => ['病假', '事假', '公假'].includes(r.status)).length} 人` : undefined,
      go: 'attendance',
    },
    { label: '登記作業', done: hwToday.some((h) => hwRecords.some((r) => r.homeworkId === h.id)), sub: hwToday.length ? `今天 ${hwToday.length} 份` : undefined, go: 'homework' },
    { label: '記積分', done: points.some((p) => p.date === today), sub: `今天記了 ${points.filter((p) => p.date === today).length} 筆`, go: 'points' },
    ...[...todaySchedule]
      .sort((a, b) => String(a.data.time ?? '').localeCompare(String(b.data.time ?? '')))
      .map((e) => ({ label: `${e.data.time ? `${e.data.time} ` : ''}${e.data.title}`, done: !!e.data.done, entry: e })),
    ...(dow === 5 ? [{ label: '寫每週小結', done: false, sub: 'Sprint 5 推出', go: 'weekly' as PageKey }] : []),
  ];
  const pending = todos.filter((t) => !t.done).length;

  return { now, today, students, att, hw, recentHwIds, plus, minus, points, contacts, rolledToday, lastExam, ranked, examAvg, watch, lessons, current, next, isSchoolDay, todos, pending };
}

export type Dashboard = NonNullable<ReturnType<typeof useDashboard>>;

/** 吉祥物要說的話 */
export function mascotLines(d: Dashboard, season: 'default' | 'christmas' | 'newyear'): string[] {
  const xmas = season === 'christmas';
  const toNy = daysToNewYear(d.now);
  const toXmas = daysToChristmas(d.now);
  const z = zodiacOf(d.now);
  const nextLesson = d.next >= 0 ? d.lessons.find((l) => l.index === d.next) : undefined;
  if (!d.students.length) return ['先把班級名單放進來吧，我等你喔～', `${z}年行大運！`];
  return [
    !d.rolledToday && d.isSchoolDay ? '今天還沒點名喔，我在等你～' : '',
    d.pending ? `今天還有 ${d.pending} 件事，一起加油！` : '今天的事都做完了，辛苦了！',
    d.watch.length ? `有 ${d.watch.length} 位同學值得多關心一下` : '',
    nextLesson ? `下一節是${nextLesson.cell!.subject}` : '',
    xmas && toXmas <= 25 ? (toXmas ? `離聖誕節還有 ${toXmas} 天 🎄` : '聖誕快樂！今天也別忘了照顧自己 🎁') : '',
    xmas && toXmas > 25 ? `再 ${toNy} 天就跨年囉 🎆` : '',
    season === 'newyear' ? (toNy === 1 ? '今晚就跨年了，一起倒數吧 🎆' : `${greetingYear(d.now)} 新年快樂！新的一年也一起加油 🎉`) : '',
    season === 'newyear' ? '點右下角的 🎆 可以放煙火喔' : '',
    `${z}年行大運，${z === '馬' ? '馬到成功' : z === '羊' ? '三羊開泰' : '萬事如意'}！`,
  ].filter(Boolean);
}
