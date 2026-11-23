import { db, DEFAULT_OPTIONS, type Gender, type HomeworkGrade, type Student } from '../db';
import { defaultClassDraft } from '../components/ClassForm';
import { addDays, isWeekend, todayStr } from './date';
import { ROLL_MODULE } from './stats';
import { DISCIPLINE_MODULE } from '../pages/Discipline';

// 固定亂數種子：每次產生的示範班級都一樣，方便教學與截圖
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const SURNAMES = '陳林黃張李王吳劉蔡楊許鄭謝郭洪曾邱廖賴周徐蘇葉莊呂江何蕭羅高'.split('');
const BOY = ['宇翔', '承恩', '冠廷', '柏宇', '宥辰', '品睿', '家豪', '彥廷', '昱翔', '子騫', '浩宇', '睿恩', '晨皓', '宸希', '育誠'];
const GIRL = ['語彤', '品妍', '芷晴', '子涵', '宥蓁', '詠晴', '欣妤', '若希', '恩熙', '心妍', '苡晴', '可昕', '雨潔', '思妤', '亮妍'];
const ROADS = ['中山路', '民生路', '中正路', '復興路', '和平路', '建國路', '文化路', '光明街'];

export async function createDemoClass(): Promise<number> {
  const r = rng(20261122);
  const pick = <T,>(arr: T[]) => arr[Math.floor(r() * arr.length)];

  const classId = await db.classes.add({
    ...defaultClassDraft(),
    school: 'OO 國小',
    name: '示範・三年二班',
    teacherName: '王老師',
    startDate: '2026-08-31',
    options: structuredClone(DEFAULT_OPTIONS),
    createdAt: Date.now(),
  });

  const roles = ['班長', '副班長', '學藝股長', '風紀股長', '衛生股長', '總務股長', '康樂股長', '體育股長', '國語小老師', '數學小老師'];
  const tagPool = DEFAULT_OPTIONS.tags;
  const used = new Set<string>();
  const students: Student[] = [];

  for (let i = 1; i <= 28; i++) {
    const gender: Gender = i % 2 ? '男' : '女';
    let name = '';
    do name = pick(SURNAMES) + pick(gender === '男' ? BOY : GIRL);
    while (used.has(name));
    used.add(name);
    const surname = name[0];
    const tags = r() < 0.45 ? [pick(tagPool)] : [];
    if (r() < 0.15) tags.push(pick(tagPool));
    students.push({
      classId,
      seatNo: i,
      name,
      gender,
      height: Math.round(124 + r() * 20 + (gender === '男' ? 1 : 0)),
      role: i <= roles.length ? roles[(i * 7) % roles.length] : '',
      tags: [...new Set(tags)],
      groupNo: ((i - 1) % 6) + 1,
      parentName: `${surname}${r() < 0.5 ? '爸爸' : '媽媽'}`,
      parentPhone: `0900-000-${String(100 + i).padStart(3, '0')}`, // 明顯是假號碼
      address: `示範市${pick(ROADS)}${Math.floor(r() * 300) + 1}號`,
      note: '',
      createdAt: Date.now(),
    });
  }
  // 幹部不重複
  const seen = new Set<string>();
  for (const s of students) {
    if (s.role && seen.has(s.role)) s.role = '';
    if (s.role) seen.add(s.role);
  }
  const ids = (await db.students.bulkAdd(students, { allKeys: true })) as number[];
  await addDemoHistory(classId, ids, r);
  return classId;
}

/** 過去 10 個上課日的考勤、作業、積分、違紀（不含今天，留給老師自己點名） */
async function addDemoHistory(classId: number, ids: number[], r: () => number) {
  const pick = <T,>(arr: T[]) => arr[Math.floor(r() * arr.length)];
  const days: string[] = [];
  for (let d = addDays(todayStr(), -1); days.length < 10; d = addDays(d, -1)) if (!isWeekend(d)) days.unshift(d);
  const lazy = [ids[4], ids[17]]; // 兩位常常沒交作業的學生，讓「連續未交」有東西看

  await db.transaction('rw', [db.attendance, db.ledger, db.homeworks, db.homeworkRecords, db.points], async () => {
    for (const date of days) {
      await db.ledger.add({ classId, module: ROLL_MODULE, date, data: {}, createdAt: Date.now() });
      const absentees = new Set(Array.from({ length: Math.floor(r() * 3) }, () => pick(ids))); // 同一天每人最多一筆
      for (const studentId of absentees) {
        const status = pick(['病假', '病假', '事假', '遲到', '遲到', '早退', '公假'] as const);
        await db.attendance.add({
          classId,
          studentId,
          date,
          status,
          period: '全天',
          note: status === '病假' ? pick(['感冒發燒', '腸胃炎', '看牙醫']) : status === '事假' ? '家庭因素' : '',
        });
      }

      for (const subject of ['國語', '數學']) {
        const hwId = await db.homeworks.add({ classId, subject, date, seq: 1, title: subject === '國語' ? '習作' : '數學練習本' });
        await db.homeworkRecords.bulkAdd(
          ids.map((studentId) => {
            const x = r();
            const grade: HomeworkGrade = lazy.includes(studentId) && x < 0.75 ? '未交' : x < 0.3 ? '甲' : x < 0.65 ? '乙' : x < 0.85 ? '丙' : x < 0.93 ? '丁' : '未交';
            const fixStatus = grade === '丁' ? pick(['待訂正', '訂正未複批', '完成', '完成'] as const) : undefined;
            return { homeworkId: hwId, studentId, grade, fixStatus };
          }),
        );
      }

      const reasons = DEFAULT_OPTIONS.pointReasons;
      for (let k = 0; k < 3 + Math.floor(r() * 4); k++) {
        const reason = pick(reasons);
        await db.points.add({ classId, studentId: pick(ids), date, delta: reason.delta, reason: reason.label });
      }
    }

    const violations = [
      { type: '同學衝突', detail: '下課時在走廊推擠，造成同學跌倒。', action: '個別談話，向同學道歉', notifiedParent: true, deduct: 2 },
      { type: '上課秩序', detail: '自然課多次離開座位，提醒後仍未改善。', action: '個別談話', notifiedParent: false, deduct: 1 },
      { type: '不當言語', detail: '午餐時對同學說不禮貌的話。', action: '寫反省單，聯絡家長', notifiedParent: true, deduct: 0 },
    ];
    for (const [i, v] of violations.entries()) {
      const date = days[2 + i * 3];
      const studentId = ids[(i * 9 + 4) % ids.length];
      const pointId = v.deduct ? await db.points.add({ classId, studentId, date, delta: -v.deduct, reason: `違紀：${v.type}` }) : undefined;
      await db.ledger.add({ classId, module: DISCIPLINE_MODULE, date, studentId, data: { ...v, pointId }, createdAt: Date.now() });
    }
  });
}
