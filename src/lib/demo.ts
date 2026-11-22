import { db, DEFAULT_OPTIONS, type Gender, type Student } from '../db';
import { defaultClassDraft } from '../components/ClassForm';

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
  await db.students.bulkAdd(students);
  return classId;
}
