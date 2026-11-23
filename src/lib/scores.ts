import type { Exam, Score, ScoreSettings, Student } from '../db';

export interface StudentRow {
  s: Student;
  scores: Record<string, number | null>; // 科目 → 分數（null＝缺考）
  taken: number; // 有成績的科目數
  total: number;
  avgPct: number | null; // 各科換算成百分制後的平均
  rank: number | null; // 依百分制平均排名，同分同名次
}

export interface SubjectStat {
  name: string;
  full: number;
  count: number;
  avg: number;
  max: number;
  min: number;
  std: number;
  passRate: number;
  excellentRate: number;
  bands: number[]; // 不及格、及格–69、70–79、80–89、90 以上（百分制）
}

export const BAND_LABELS = ['不及格', '及格–69', '70–79', '80–89', '90–100'];

const pctOf = (v: number, full: number) => (full ? (v / full) * 100 : 0);
const round1 = (n: number) => Math.round(n * 10) / 10;

export function buildRows(exam: Exam, scores: Score[], students: Student[]): StudentRow[] {
  const byStudent = new Map(scores.map((s) => [s.studentId, s.scores]));
  const rows: StudentRow[] = students.map((s) => {
    const sc = byStudent.get(s.id!) ?? {};
    let total = 0;
    let pctSum = 0;
    let taken = 0;
    for (const sub of exam.subjects) {
      const v = sc[sub.name];
      if (v === null || v === undefined || Number.isNaN(v)) continue;
      total += v;
      pctSum += pctOf(v, sub.full);
      taken++;
    }
    return { s, scores: sc, taken, total, avgPct: taken ? pctSum / taken : null, rank: null };
  });
  const ranked = rows.filter((r) => r.avgPct !== null).sort((a, b) => b.avgPct! - a.avgPct!);
  ranked.forEach((r, i) => {
    r.rank = i > 0 && Math.abs(ranked[i - 1].avgPct! - r.avgPct!) < 1e-9 ? ranked[i - 1].rank : i + 1;
  });
  return rows;
}

export function subjectStats(exam: Exam, rows: StudentRow[], st: ScoreSettings): SubjectStat[] {
  return exam.subjects.map((sub) => {
    const vals = rows.map((r) => r.scores[sub.name]).filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    const n = vals.length;
    const avg = n ? vals.reduce((a, b) => a + b, 0) / n : 0;
    const std = n ? Math.sqrt(vals.reduce((a, b) => a + (b - avg) ** 2, 0) / n) : 0;
    const bands = [0, 0, 0, 0, 0];
    for (const v of vals) {
      const p = pctOf(v, sub.full);
      bands[p < st.passLine ? 0 : p < 70 ? 1 : p < 80 ? 2 : p < 90 ? 3 : 4]++;
    }
    return {
      name: sub.name,
      full: sub.full,
      count: n,
      avg: round1(avg),
      max: n ? Math.max(...vals) : 0,
      min: n ? Math.min(...vals) : 0,
      std: round1(std),
      passRate: n ? vals.filter((v) => pctOf(v, sub.full) >= st.passLine).length / n : 0,
      excellentRate: n ? vals.filter((v) => pctOf(v, sub.full) >= st.excellentLine).length / n : 0,
      bands,
    };
  });
}

export interface Change {
  row: StudentRow;
  prevRank: number;
  delta: number; // 正數＝進步幾名
  best?: { subject: string; diff: number }; // 進步最多的科目
  worst?: { subject: string; diff: number }; // 退步最多的科目
}

/** 和前一次考試比較名次（只比兩次都有成績的學生） */
export function compareRanks(rows: StudentRow[], prevRows: StudentRow[], st: ScoreSettings) {
  const prev = new Map(prevRows.map((r) => [r.s.id, r]));
  const changes: Change[] = [];
  for (const r of rows) {
    const p = prev.get(r.s.id);
    if (!r.rank || !p?.rank) continue;
    const diffs = Object.keys(r.scores)
      .filter((k) => typeof r.scores[k] === 'number' && typeof p.scores[k] === 'number')
      .map((k) => ({ subject: k, diff: (r.scores[k] as number) - (p.scores[k] as number) }))
      .sort((a, b) => b.diff - a.diff);
    changes.push({ row: r, prevRank: p.rank, delta: p.rank - r.rank, best: diffs[0], worst: diffs[diffs.length - 1] });
  }
  return {
    progress: changes.filter((c) => c.delta >= st.progressUp).sort((a, b) => b.delta - a.delta),
    regress: changes.filter((c) => -c.delta >= st.regressDown).sort((a, b) => a.delta - b.delta),
  };
}

/** 臨界生：某科在及格線下 borderGap 分內（百分制） */
export function borderline(exam: Exam, rows: StudentRow[], st: ScoreSettings) {
  const out: { row: StudentRow; subjects: { name: string; score: number; gap: number }[] }[] = [];
  for (const r of rows) {
    const subs = exam.subjects
      .map((sub) => ({ sub, v: r.scores[sub.name] }))
      .filter((x): x is { sub: Exam['subjects'][number]; v: number } => typeof x.v === 'number')
      .map(({ sub, v }) => ({ name: sub.name, score: v, p: pctOf(v, sub.full) }))
      .filter((x) => x.p < st.passLine && x.p >= st.passLine - st.borderGap)
      .map((x) => ({ name: x.name, score: x.score, gap: round1(st.passLine - x.p) }));
    if (subs.length) out.push({ row: r, subjects: subs });
  }
  return out;
}

/** 偏科：某科比自己的平均低 biasGap 分以上（百分制） */
export function bias(exam: Exam, rows: StudentRow[], st: ScoreSettings) {
  const out: { row: StudentRow; subjects: { name: string; score: number; below: number }[] }[] = [];
  for (const r of rows) {
    if (r.avgPct === null || r.taken < 2) continue;
    const subs = exam.subjects
      .filter((sub) => typeof r.scores[sub.name] === 'number')
      .map((sub) => {
        const v = r.scores[sub.name] as number;
        return { name: sub.name, score: v, below: round1(r.avgPct! - pctOf(v, sub.full)) };
      })
      .filter((x) => x.below >= st.biasGap);
    if (subs.length) out.push({ row: r, subjects: subs });
  }
  return out;
}

export function failedAny(exam: Exam, r: StudentRow, st: ScoreSettings) {
  return exam.subjects.some((sub) => typeof r.scores[sub.name] === 'number' && pctOf(r.scores[sub.name] as number, sub.full) < st.passLine);
}

/** 給家長的話術（範本，老師可以再改） */
export function talkScript(c: Change, examName: string, kind: 'progress' | 'regress') {
  const name = c.row.s.name;
  const parent = c.row.s.parentName || `${name}的家長`;
  if (kind === 'progress') {
    const best = c.best && c.best.diff > 0 ? `，尤其是${c.best.subject}比上次多了 ${c.best.diff} 分` : '';
    return `${parent}您好！想跟您分享${name}這次${examName}的好消息：班上名次從第 ${c.prevRank} 名進步到第 ${c.row.rank} 名${best}。看得出孩子最近很用心，回家請多多肯定孩子的努力，讓這份進步繼續保持下去 😊`;
  }
  const worst = c.worst && c.worst.diff < 0 ? `，其中${c.worst.subject}比上次少了 ${-c.worst.diff} 分` : '';
  return `${parent}您好，想跟您聊聊${name}這次${examName}的狀況：班上名次從第 ${c.prevRank} 名變成第 ${c.row.rank} 名${worst}。孩子在學校【老師補充觀察】。想請您在家幫忙留意作息和作業完成的情況，我們一起陪孩子找回節奏，有任何狀況都歡迎隨時跟我聯繫。`;
}
