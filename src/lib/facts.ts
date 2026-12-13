// 學生資料彙整：學生檔案、期末評語共用。把一位學生這學期的出勤、作業、積分、成績、各種紀錄整理在一起
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { ABSENT_STATUSES, db, type ClassInfo, type HomeworkGrade, type LedgerEntry, type Student } from '../db';
import { buildRows } from './scores';
import { ROLL_MODULE } from './stats';

export interface ExamFact {
  name: string;
  date: string;
  avgPct: number | null;
  rank: number | null;
  n: number; // 有成績的人數
}

export interface StudentFacts {
  s: Student;
  attendance: { absentDays: number; byStatus: Record<string, number>; rolledDays: number };
  hw: { total: number; missing: number; rate: number | null; grades: Record<HomeworkGrade, number> };
  points: { plus: number; minus: number; net: number; topPlus: [string, number][]; topMinus: [string, number][] };
  exams: ExamFact[]; // 由舊到新
  records: LedgerEntry[]; // 跟這位學生有關的台帳紀錄，由新到舊
}

export const termKey = (cls: ClassInfo) => `${cls.schoolYear}-${cls.semester}`;

/** 「本學期」的資料：從開學日算起（沒設開學日就全部） */
export function useClassFacts(cls: ClassInfo) {
  const from = cls.startDate || '0000-00-00';
  const raw = useLiveQuery(async () => {
    const [students, attendance, homeworks, points, exams, ledger] = await Promise.all([
      db.students.where('classId').equals(cls.id!).sortBy('seatNo'),
      db.attendance.where('classId').equals(cls.id!).toArray(),
      db.homeworks.where('classId').equals(cls.id!).toArray(),
      db.points.where('classId').equals(cls.id!).toArray(),
      db.exams.where('classId').equals(cls.id!).toArray(),
      db.ledger.where('classId').equals(cls.id!).toArray(),
    ]);
    const hwIds = homeworks.filter((h) => h.date >= from).map((h) => h.id!);
    const examIds = exams.map((e) => e.id!);
    const [hwRecords, scores] = await Promise.all([
      db.homeworkRecords.where('homeworkId').anyOf(hwIds).toArray(),
      db.scores.where('examId').anyOf(examIds).toArray(),
    ]);
    return { students, attendance, points, exams, ledger, hwRecords, scores };
  }, [cls.id, from]);

  return useMemo(() => {
    if (!raw) return undefined;
    const { students, attendance, points, exams, ledger, hwRecords, scores } = raw;
    const rolled = new Set(ledger.filter((e) => e.module === ROLL_MODULE && e.date >= from).map((e) => e.date));
    const examRows = [...exams]
      .filter((e) => e.date >= from)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => {
        const rows = buildRows(
          e,
          scores.filter((x) => x.examId === e.id),
          students,
        );
        return { e, rows: new Map(rows.map((r) => [r.s.id!, r])), n: rows.filter((r) => r.avgPct !== null).length };
      });

    const map = new Map<number, StudentFacts>();
    for (const s of students) {
      const myAtt = attendance.filter((a) => a.studentId === s.id && rolled.has(a.date));
      const byStatus: Record<string, number> = {};
      let absentDays = 0;
      for (const a of myAtt) {
        const w = a.period && a.period !== '全天' ? 0.5 : 1;
        byStatus[a.status] = (byStatus[a.status] ?? 0) + (ABSENT_STATUSES.includes(a.status) ? w : 1);
        if (ABSENT_STATUSES.includes(a.status)) absentDays += w;
      }

      const myHw = hwRecords.filter((r) => r.studentId === s.id && r.grade !== '免做');
      const grades = { 甲: 0, 乙: 0, 丙: 0, 丁: 0, 未交: 0, 免做: 0 } as Record<HomeworkGrade, number>;
      for (const r of myHw) grades[r.grade]++;

      const myPts = points.filter((p) => p.studentId === s.id && p.date >= from);
      const tally = (list: typeof myPts) => {
        const m = new Map<string, number>();
        for (const p of list) m.set(p.reason, (m.get(p.reason) ?? 0) + 1);
        return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
      };
      const plusList = myPts.filter((p) => p.delta > 0);
      const minusList = myPts.filter((p) => p.delta < 0);

      map.set(s.id!, {
        s,
        attendance: { absentDays, byStatus, rolledDays: rolled.size },
        hw: { total: myHw.length, missing: grades.未交, rate: myHw.length ? 1 - grades.未交 / myHw.length : null, grades },
        points: {
          plus: plusList.reduce((a, p) => a + p.delta, 0),
          minus: minusList.reduce((a, p) => a + p.delta, 0),
          net: myPts.reduce((a, p) => a + p.delta, 0),
          topPlus: tally(plusList),
          topMinus: tally(minusList),
        },
        exams: examRows.map(({ e, rows, n }) => ({ name: e.name, date: e.date, avgPct: rows.get(s.id!)?.avgPct ?? null, rank: rows.get(s.id!)?.rank ?? null, n })),
        records: ledger
          .filter((e) => e.studentId === s.id && e.module !== ROLL_MODULE && e.module !== 'comments' && e.date >= from)
          .sort((a, b) => b.date.localeCompare(a.date) || b.id! - a.id!),
      });
    }
    return { students, facts: map };
  }, [raw, cls, from]);
}

// ───────── 期末評語：片語庫與自動草稿 ─────────

import { CLOSINGS, PHRASES } from './phrases';
export { PHRASES, TEMPLATES } from './phrases';

const TAG_LINES: Record<string, string> = {
  熱心助人: '熱心助人，常主動幫忙有需要的同學。',
  文靜: '個性文靜，做事細心又有耐心。',
  活潑: '活潑開朗，為班上帶來許多歡笑。',
  愛閱讀: '喜歡閱讀，知識豐富，常和大家分享讀到的故事。',
  運動好: '運動表現出色，充滿活力。',
  需要鼓勵: '只要多一點自信，你會發現自己其實很棒。',
};


/** 依資料拼出一段評語草稿（老師再自己改） */
export function draftComment(f: StudentFacts, events: LedgerEntry[]): string {
  const out: string[] = [];
  const { s } = f;
  if (s.role) out.push(`擔任${s.role}，做事負責盡職，是老師的好幫手。`);
  for (const t of s.tags) if (TAG_LINES[t] && out.length < 3) out.push(TAG_LINES[t]);

  if (f.hw.rate !== null) {
    const good = f.hw.grades.甲 + f.hw.grades.乙;
    if (f.hw.rate >= 0.95 && f.hw.grades.甲 >= good / 2) out.push('作業按時繳交，字跡工整，態度認真。');
    else if (f.hw.rate >= 0.9) out.push('作業大多能按時完成，學習態度穩定。');
    else out.push('作業偶爾遲交，若能養成每天檢查聯絡簿的習慣會更好。');
  }

  const [top] = f.points.topPlus;
  if (top && top[1] >= 2) out.push(`「${top[0]}」的表現常受到肯定，值得嘉許。`);

  const award = events.find((e) => e.studentId === s.id && ['比賽成績', '表揚'].includes(String(e.data.kind)));
  if (award) out.push(`在「${award.data.title}」中表現亮眼，為班級爭光。`);

  const ex = f.exams.filter((e) => e.rank !== null);
  if (ex.length >= 2 && ex[ex.length - 2].rank! - ex[ex.length - 1].rank! >= 3) out.push('這學期成績進步許多，看得出你的努力。');
  else if (ex.length && (ex[ex.length - 1].avgPct ?? 0) >= 90) out.push('學業表現優異，學習扎實。');
  else if (ex.length && (ex[ex.length - 1].avgPct ?? 100) < 60) out.push('部分科目還需要多加練習，遇到困難記得來問老師。');

  if (f.attendance.rolledDays >= 5 && f.attendance.absentDays === 0) out.push('全勤出席，作息規律。');

  // 資料不多時，從片語庫補幾句（依座號挑，同一班的學生比較不會一模一樣）
  const n = s.seatNo ?? 0;
  for (const [cat, k] of [
    ['學習態度', 3],
    ['品德禮貌', 5],
    ['生活常規', 7],
  ] as const) {
    if (out.length >= 3) break;
    const pool = PHRASES[cat].filter((p) => !out.includes(p));
    if (pool.length) out.push(pool[(n * k) % pool.length]);
  }
  out.push(CLOSINGS[(s.seatNo ?? 0) % CLOSINGS.length]);
  return out.join('');
}

/** 學生檔案時間軸用：台帳名稱與摘要 */
export const MODULE_LABEL: Record<string, string> = {
  discipline: '違紀',
  talks: '談話',
  counseling: '輔導',
  safety: '安全',
  events: '事件',
  parents: '家長聯絡',
  notes: '筆記',
  'honor-redeem': '換獎勵',
};

export function recordSummary(e: LedgerEntry): string {
  const d = e.data as Record<string, any>;
  switch (e.module) {
    case 'discipline':
      return `${d.type}：${d.detail || ''}${d.deduct ? `（扣 ${d.deduct} 分）` : ''}`;
    case 'talks':
      return `${d.kind}｜${d.content}${d.result ? `→ ${d.result}` : ''}`;
    case 'counseling':
      return `${d.concern}（${d.risk}）｜${d.content}`;
    case 'safety':
      return `${d.kind}｜${d.detail}`;
    case 'events':
      return `${d.title}${d.content ? `｜${d.content}` : ''}`;
    case 'parents':
      return `${d.way}・${d.topic}｜${d.content}`;
    case 'honor-redeem':
      return `${d.item}（用掉 ${d.cost} 點）`;
    case 'notes':
      return `${d.title || ''}${d.content ? `｜${d.content}` : ''}`;
    default:
      return String(d.title ?? d.content ?? '');
  }
}
