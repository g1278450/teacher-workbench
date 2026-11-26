import { db, DEFAULT_OPTIONS, DEFAULT_PERIODS, type Gender, type HomeworkGrade, type Student } from '../db';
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
      weight: Math.round((22 + r() * 14) * 10) / 10,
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
  await addDemoLedgers(classId, ids, days);
  await addDemoTimetableAndExams(classId, ids, r);
  await addDemoSprint5(classId, ids, days);
}

/** 示範課表與兩次評量（第二次有人進步、有人退步） */
async function addDemoTimetableAndExams(classId: number, ids: number[], r: () => number) {
  // 課表：mine＝導師自己上；週三下午沒課
  const M = (subject: string) => ({ subject, mine: true });
  const T = (subject: string, teacher: string, room?: string) => ({ subject, mine: false, teacher, room });
  const week = [
    [M('晨光時間'), M('國語'), M('數學'), T('英語', '林老師'), M('國語'), M('綜合活動'), T('體育', '張老師', '操場')],
    [M('導師時間'), M('數學'), M('國語'), T('自然', '陳老師', '自然教室'), M('社會'), T('音樂', '黃老師', '音樂教室'), M('國語')],
    [M('晨光時間'), M('國語'), M('數學'), T('本土語文', '吳老師'), M('閱讀')],
    [M('導師時間'), M('國語'), T('自然', '陳老師', '自然教室'), M('數學'), M('社會'), T('美勞', '李老師', '美勞教室'), T('美勞', '李老師', '美勞教室')],
    [M('晨光時間'), M('數學'), M('國語'), T('英語', '林老師'), T('體育', '張老師', '操場'), M('綜合活動'), M('彈性課程')],
  ];
  const cells: Record<string, { subject: string; mine: boolean; teacher?: string; room?: string }> = {};
  week.forEach((lessons, d) => lessons.forEach((c, p) => (cells[`${d + 1}-${p}`] = c)));
  await db.classes.update(classId, { timetable: { periods: DEFAULT_PERIODS, cells } });

  // 每個學生有一個「程度」，兩次考試在程度附近波動
  const subjects = ['國語', '數學', '英語', '自然', '社會'];
  const ability = ids.map(() => 62 + r() * 33);
  const swing = ids.map((_, i) => (i === 3 || i === 11 ? 9 : i === 8 || i === 20 ? -10 : (r() - 0.5) * 4)); // 幾位明顯進步、退步
  const clamp = (n: number) => Math.max(20, Math.min(100, Math.round(n)));
  const exam1 = await db.exams.add({ classId, name: '第一次評量', date: addDays(todayStr(), -42), subjects: subjects.map((name) => ({ name, full: 100 })) });
  const exam2 = await db.exams.add({ classId, name: '期中評量', date: addDays(todayStr(), -7), subjects: subjects.map((name) => ({ name, full: 100 })) });
  await db.scores.bulkAdd([
    ...ids.map((studentId, i) => ({
      examId: exam1,
      studentId,
      scores: Object.fromEntries(subjects.map((s) => [s, clamp(ability[i] + (r() - 0.5) * 16)])) as Record<string, number>,
    })),
    ...ids.map((studentId, i) => ({
      examId: exam2,
      studentId,
      // 第 15 位數學考特別低（偏科）、第 26 位這次自然缺考
      scores: Object.fromEntries(
        subjects.map((s) => [s, i === 25 && s === '自然' ? null : i === 14 && s === '數學' ? 52 : clamp(ability[i] + swing[i] + (r() - 0.5) * 16)]),
      ) as Record<string, number | null>,
    })),
  ]);
}

/** Sprint 3 各台帳的範例紀錄 */
async function addDemoLedgers(classId: number, ids: number[], days: string[]) {
  const today = todayStr();
  const L = (module: string, date: string, data: Record<string, unknown>, studentId?: number) => ({
    classId,
    module,
    date,
    studentId,
    data,
    createdAt: Date.now(),
  });
  const ahead = (n: number) => {
    let d = today;
    for (let i = 0; i < n; ) {
      d = addDays(d, 1);
      if (!isWeekend(d)) i++;
    }
    return d;
  };

  await db.ledger.bulkAdd([
    // 談話
    L('talks', days[3], { kind: '學習狀況', way: '個別談話', content: '最近數學作業常沒交，問了原因是回家後先玩手機。', result: '約定先寫完作業再用手機，每天放學前檢查聯絡簿', followUp: true }, ids[4]),
    L('talks', days[6], { kind: '人際關係', way: '小組談話', content: '和同組同學因為分工吵架，一起討論怎麼分配工作。', result: '輪流當組長', followUp: false }, ids[9]),
    L('talks', days[8], { kind: '情緒困擾', way: '個別談話', content: '上課常發呆，說家裡最近在搬家，晚上睡不好。', result: '請輔導老師多關心，持續觀察', followUp: true }, ids[13]),
    // 心理輔導
    L('counseling', days[4], { concern: '家庭變故', risk: '中', content: '父母分居中，學生表示想念爸爸。給予情緒支持，鼓勵寫日記。', referred: true, nextDate: ahead(3) }, ids[13]),
    L('counseling', days[7], { concern: '人際關係', risk: '低', content: '下課常一個人，安排熱心同學邀請一起玩。', referred: false, nextDate: ahead(6) }, ids[21]),
    L('counseling', days[9], { concern: '家庭變故', risk: '中', content: '追蹤：搬家後睡眠改善，但仍提到想念爸爸。', referred: true, nextDate: ahead(5) }, ids[13]),
    L('counseling', days[1], { concern: '情緒困擾', risk: '高', content: '因同學玩笑大哭，說「大家都討厭我」。陪伴冷靜，通報輔導室。', referred: true, nextDate: ahead(2) }, ids[18]),
    L('counseling', days[5], { concern: '情緒困擾', risk: '高', content: '追蹤：情緒較穩定，願意在下課和同學說話。', referred: true, nextDate: ahead(4) }, ids[18]),
    L('talks', days[0], { kind: '學習狀況', way: '個別談話', content: '作業又沒交，說忘記帶回家。', result: '放學前在聯絡簿上打勾確認', followUp: true }, ids[4]),
    L('talks', days[7], { kind: '學習狀況', way: '個別談話', content: '追蹤：這週作業交了 3 次，給予鼓勵。', result: '繼續保持', followUp: false }, ids[4]),
    L('talks', days[2], { kind: '人際關係', way: '個別談話', content: '下課一個人在走廊，問了說不知道怎麼加入遊戲。', result: '請小組長邀請一起玩', followUp: true }, ids[21]),
    L('talks', days[4], { kind: '行為表現', way: '個別談話', content: '上課和隔壁同學講話被提醒 3 次。', result: '暫時調整座位', followUp: false }, ids[9]),
    // 安全
    L('safety', days[2], { kind: '意外受傷', place: '操場', detail: '跑步時跌倒，膝蓋擦傷。', action: '送健康中心擦藥，聯絡簿告知家長', notifiedParent: true, closed: true }, ids[7]),
    L('safety', days[5], { kind: '設施隱患', place: '教室後門', detail: '門把鬆動，容易夾到手。', action: '已通報總務處', notifiedParent: false, closed: false }),
    L('safety', days[9], { kind: '安全宣導', place: '教室', detail: '冬季用電安全與防一氧化碳中毒宣導。', action: '', notifiedParent: false, closed: true }),
    // 事件
    L('events', days[1], { kind: '比賽成績', title: '校內朗讀比賽第二名', content: '代表班級參加中年級組。' }, ids[2]),
    L('events', days[6], { kind: '班級活動', title: '班級慶生會', content: '為 11 月壽星慶生，大家一起準備卡片。' }),
    // 家校溝通
    L('parents', days[0], { way: '親師會', topic: '其他', content: '說明本學期班級經營方式與評量重點。', response: '家長關心作業量', attendees: 21 }),
    L('parents', days[2], { way: '聯絡簿', topic: '健康狀況', content: '在操場跌倒擦傷，已擦藥。', response: '家長已讀' }, ids[7]),
    L('parents', days[3], { way: '電話', topic: '學習狀況', content: '數學作業常沒交，請家長協助督促。', response: '媽媽會每天檢查' }, ids[4]),
    L('parents', days[4], { way: '家訪', topic: '其他', content: '了解家中近況，父母分居中，由媽媽照顧。', response: '媽媽希望老師多關心' }, ids[13]),
    L('parents', days[6], { way: 'LINE 訊息', topic: '表揚', content: '朗讀比賽得獎，跟家長分享好消息。', response: '家長很開心' }, ids[2]),
    L('parents', days[8], { way: '家訪', topic: '學習狀況', content: '了解學生在家寫作業的環境。', response: '' }, ids[4]),
    L('parents', days[9], { way: '班級群組通知', topic: '活動通知', content: '下週三校外教學，請準備午餐與水壺。', response: '' }),
    // 工作留痕
    ...days.flatMap((d, i) => [
      L('worklog', d, { kind: '班級經營', title: '午餐與打掃時間指導', place: '教室', minutes: 40 }),
      L('worklog', d, i % 2 ? { kind: '教學備課', title: '批改作業與訂正', place: '辦公室', minutes: 60 } : { kind: '教學備課', title: '國語課備課', place: '辦公室', minutes: 50 }),
    ]),
    L('worklog', days[0], { kind: '親師溝通', title: '親師座談會', place: '教室', minutes: 90 }),
    L('worklog', days[4], { kind: '學生輔導', title: '學生家訪', place: '學生家中', minutes: 60 }),
    L('worklog', days[5], { kind: '會議研習', title: '學年會議', place: '會議室', minutes: 60 }),
    L('worklog', days[9], { kind: '安全教育', title: '冬季用電安全宣導', place: '教室', minutes: 20 }),
    // 行程
    L('schedule', days[5], { time: '15:30', kind: '會議', title: '學年會議', minutes: 60, place: '會議室', done: true }),
    L('schedule', days[8], { time: '13:30', kind: '研習', title: '班級經營研習', minutes: 120, place: '視聽教室', done: false }),
    L('schedule', today, { time: '08:00', kind: '行政', title: '繳交校外教學同意書', minutes: 10, place: '教務處', done: false }),
    L('schedule', today, { time: '12:40', kind: '親師活動', title: '回覆家長聯絡簿', minutes: 20, place: '教室', done: false }),
    L('schedule', ahead(1), { time: '10:00', kind: '教學研究', title: '公開授課（國語）', minutes: 40, place: '三年二班' }),
    L('schedule', ahead(2), { time: '08:00', kind: '學生活動', title: '校外教學', minutes: 360, place: '科學博物館' }),
    L('schedule', ahead(4), { time: '15:30', kind: '會議', title: '學年共同備課', minutes: 60, place: '會議室' }),
  ]);
}

/** Sprint 5：座位表、筆記、幾則期末評語 */
async function addDemoSprint5(classId: number, ids: number[], days: string[]) {
  const cls = await db.classes.get(classId);
  const term = `${cls?.schoolYear}-${cls?.semester}`;
  const at = (date: string, module: string, data: Record<string, unknown>, studentId?: number) => ({ classId, module, date, studentId, data, createdAt: Date.now() });
  const seats: (number | null)[] = [...ids, null, null]; // 5 排 × 6 行，最後兩個空位
  await db.ledger.bulkAdd([
    at(days[0], 'seating', { name: '開學座位', rows: 5, cols: 6, seats }),
    at(days[1], 'notes', { title: '校外教學要準備', content: '・同意書收齊（還差 3 份）\n・確認遊覽車時間\n・提醒帶水壺、午餐、薄外套', pinned: true, color: 'yellow' }),
    at(days[5], 'notes', { title: '學年會議重點', content: '1. 期末評量範圍下週五前交\n2. 聖誕節活動各班自行規劃\n3. 寒假作業統一份量', pinned: false, color: 'blue' }),
    at(days[8], 'notes', { title: '多鼓勵他上台', content: '朗讀比賽表現很好，但平常上課不太敢舉手，可以多給機會。', pinned: false, color: 'green' }, ids[2]),
    at(days[9], 'comments', { term, text: '擔任班長，做事負責盡職，是老師的好幫手。上課專心聆聽，常主動舉手發表意見。作業按時繳交，字跡工整，態度認真。希望下學期繼續保持，更上一層樓！' }, ids[0]),
    at(days[9], 'comments', { term, text: '喜歡閱讀，知識豐富，在「校內朗讀比賽第二名」中表現亮眼，為班級爭光。若能更勇敢上台發表，一定會更有自信，加油！' }, ids[2]),
  ]);
}
