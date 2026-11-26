import Dexie, { type Table } from 'dexie';

// ───────── 型別 ─────────

/** 每個班級可自行編輯的選項範本 */
export interface PointReason {
  label: string;
  delta: number;
}

export interface ClassOptions {
  roles: string[]; // 幹部職務
  tags: string[]; // 關注與性格標籤
  subjects: string[]; // 作業科目
  pointReasons: PointReason[]; // 常用加減分原因
  violationTypes: string[]; // 違紀類型
  /** 各台帳下拉選項的自訂值：ledgerOptions[台帳][欄位] */
  ledgerOptions?: Record<string, Record<string, string[]>>;
}

export const DEFAULT_OPTIONS: ClassOptions = {
  subjects: ['國語', '數學', '英語', '自然', '社會', '生活', '藝術', '健體'],
  pointReasons: [
    { label: '上課專心', delta: 1 },
    { label: '熱心服務', delta: 1 },
    { label: '作業優良', delta: 1 },
    { label: '打掃認真', delta: 1 },
    { label: '考試進步', delta: 2 },
    { label: '比賽得獎', delta: 3 },
    { label: '上課講話', delta: -1 },
    { label: '忘記帶東西', delta: -1 },
    { label: '作業遲交', delta: -1 },
    { label: '打掃未完成', delta: -1 },
    { label: '與同學衝突', delta: -2 },
  ],
  violationTypes: ['上課秩序', '同學衝突', '不當言語', '破壞公物', '霸凌疑慮', '安全違規', '說謊', '其他'],
  roles: ['班長', '副班長', '學藝股長', '風紀股長', '衛生股長', '總務股長', '康樂股長', '體育股長', '輔導股長', '環保股長', '小組長', '國語小老師', '數學小老師'],
  tags: ['需要關注', '熱心助人', '文靜', '活潑', '愛閱讀', '運動好', '需要鼓勵', '特教生', '單親家庭', '隔代教養', '新住民子女', '過敏體質'],
};

export interface ClassInfo {
  id?: number;
  school: string;
  name: string; // 例：三年二班
  level: string; // 國小
  schoolYear: string; // 民國學年度，例：115
  semester: '上學期' | '下學期';
  startDate: string; // 開學日 YYYY-MM-DD，用來算第幾週
  teacherName: string;
  options: ClassOptions;
  timetable?: Timetable;
  scoreSettings?: ScoreSettings;
  createdAt: number;
}

// ───── 課表 ─────
export interface Period {
  name: string; // 早修、第一節…
  start: string; // HH:MM
  end: string;
}
export interface TimetableCell {
  subject: string;
  teacher?: string; // 科任老師（空白＝導師自己）
  room?: string;
  mine: boolean; // 是不是我上的課
}
export interface Timetable {
  periods: Period[];
  cells: Record<string, TimetableCell>; // key：`${星期1-5}-${節次索引}`
}

export const DEFAULT_PERIODS: Period[] = [
  { name: '早修', start: '07:50', end: '08:30' },
  { name: '第一節', start: '08:40', end: '09:20' },
  { name: '第二節', start: '09:30', end: '10:10' },
  { name: '第三節', start: '10:30', end: '11:10' },
  { name: '第四節', start: '11:20', end: '12:00' },
  { name: '第五節', start: '13:30', end: '14:10' },
  { name: '第六節', start: '14:20', end: '15:00' },
  { name: '第七節', start: '15:10', end: '15:50' },
];

// ───── 成績分析門檻 ─────
export interface ScoreSettings {
  passLine: number; // 及格線
  excellentLine: number; // 優秀線
  progressUp: number; // 名次上升幾名以上算進步
  regressDown: number; // 名次下降幾名以上算退步
  borderGap: number; // 及格線下幾分內算臨界
  biasGap: number; // 單科比自己平均低幾分算偏科
}
export const DEFAULT_SCORE_SETTINGS: ScoreSettings = {
  passLine: 60,
  excellentLine: 90,
  progressUp: 3,
  regressDown: 3,
  borderGap: 5,
  biasGap: 15,
};
export const scoreSettings = (cls: ClassInfo): ScoreSettings => ({ ...DEFAULT_SCORE_SETTINGS, ...cls.scoreSettings });

export type Gender = '男' | '女' | '';

export interface Student {
  id?: number;
  classId: number;
  seatNo: number;
  name: string;
  gender: Gender;
  height?: number; // 公分
  weight?: number; // 公斤
  role: string; // 幹部職務
  tags: string[]; // 關注與性格標籤
  groupNo?: number; // 小組編號
  parentName: string;
  parentPhone: string;
  address: string; // 家訪用
  note: string;
  createdAt: number;
}

export type AttendanceStatus = '出席' | '遲到' | '早退' | '病假' | '事假' | '公假' | '曠課';
export const ATTENDANCE_STATUSES: AttendanceStatus[] = ['出席', '遲到', '早退', '病假', '事假', '公假', '曠課'];
/** 算「缺席」的狀態（出勤率用） */
export const ABSENT_STATUSES: AttendanceStatus[] = ['病假', '事假', '曠課'];
export type LeavePeriod = '全天' | '上午' | '下午';

/** 一天有點名紀錄＝當天每位學生都有一筆；沒有紀錄的日子視為未點名 */
export interface Attendance {
  id?: number;
  classId: number;
  studentId: number;
  date: string;
  status: AttendanceStatus;
  period?: LeavePeriod;
  note?: string; // 事由
}

/** 舊班級可能缺少後來新增的選項，一律從這裡讀 */
export function classOptions(cls: ClassInfo): ClassOptions {
  return { ...DEFAULT_OPTIONS, ...cls.options };
}

export type HomeworkGrade = '甲' | '乙' | '丙' | '丁' | '未交' | '免做';
export interface Homework {
  id?: number;
  classId: number;
  subject: string;
  date: string;
  seq: number;
  title: string;
}
export interface HomeworkRecord {
  id?: number;
  homeworkId: number;
  studentId: number;
  grade: HomeworkGrade;
  fixStatus?: '待訂正' | '訂正未複批' | '還要再改' | '完成';
}

export interface Point {
  id?: number;
  classId: number;
  studentId: number;
  date: string;
  delta: number;
  reason: string;
}

export interface Exam {
  id?: number;
  classId: number;
  name: string;
  date: string;
  subjects: { name: string; full: number }[];
}
export interface Score {
  id?: number;
  examId: number;
  studentId: number;
  scores: Record<string, number | null>;
}

export interface WeeklyReport {
  id?: number;
  classId: number;
  week: number;
  schoolText: string;
  parentText: string;
  extra: { nextWeek: string; needSupport: string };
  savedAt: number;
}

/** 通用台帳紀錄：違紀、談話、心理輔導、安全、家訪、工作留痕、行程…（Sprint 3） */
export interface LedgerEntry {
  id?: number;
  classId: number;
  module: string;
  date: string;
  studentId?: number;
  data: Record<string, unknown>;
  createdAt: number;
}

// ───────── 資料庫 ─────────

class WorkbenchDB extends Dexie {
  classes!: Table<ClassInfo, number>;
  students!: Table<Student, number>;
  attendance!: Table<Attendance, number>;
  homeworks!: Table<Homework, number>;
  homeworkRecords!: Table<HomeworkRecord, number>;
  points!: Table<Point, number>;
  exams!: Table<Exam, number>;
  scores!: Table<Score, number>;
  weeklyReports!: Table<WeeklyReport, number>;
  ledger!: Table<LedgerEntry, number>;

  constructor() {
    super('teacher-workbench');
    this.version(1).stores({
      classes: '++id',
      students: '++id, classId, [classId+seatNo]',
      attendance: '++id, classId, studentId, [classId+date]',
      homeworks: '++id, classId, [classId+date]',
      homeworkRecords: '++id, homeworkId, studentId, [homeworkId+studentId]',
      points: '++id, classId, studentId, [classId+date]',
      exams: '++id, classId',
      scores: '++id, examId, studentId, [examId+studentId]',
      weeklyReports: '++id, [classId+week]',
    });
    // v2：新增通用台帳表，補上班級選項與學生新欄位
    this.version(2)
      .stores({ ledger: '++id, classId, studentId, [classId+module]' })
      .upgrade(async (tx) => {
        await tx.table('classes').toCollection().modify((c: any) => {
          c.school ??= '';
          c.options ??= structuredClone(DEFAULT_OPTIONS);
        });
        await tx.table('students').toCollection().modify((s: any) => {
          s.address ??= '';
          s.tags ??= [];
        });
      });
  }
}

export const db = new WorkbenchDB();

export const ALL_TABLES = [
  'classes',
  'students',
  'attendance',
  'homeworks',
  'homeworkRecords',
  'points',
  'exams',
  'scores',
  'weeklyReports',
  'ledger',
] as const;

/** 刪除學生，連同他的所有紀錄 */
export async function deleteStudents(ids: number[]) {
  if (!ids.length) return;
  await db.transaction('rw', [db.students, db.attendance, db.homeworkRecords, db.points, db.scores, db.ledger], async () => {
    await db.attendance.where('studentId').anyOf(ids).delete();
    await db.homeworkRecords.where('studentId').anyOf(ids).delete();
    await db.points.where('studentId').anyOf(ids).delete();
    await db.scores.where('studentId').anyOf(ids).delete();
    await db.ledger.where('studentId').anyOf(ids).delete();
    await db.students.bulkDelete(ids);
  });
}

/** 刪除整個班級與底下所有資料 */
export async function deleteClass(classId: number) {
  const studentIds = (await db.students.where('classId').equals(classId).primaryKeys()) as number[];
  const homeworkIds = (await db.homeworks.where('classId').equals(classId).primaryKeys()) as number[];
  const examIds = (await db.exams.where('classId').equals(classId).primaryKeys()) as number[];
  await deleteStudents(studentIds);
  await db.transaction(
    'rw',
    [db.classes, db.homeworks, db.homeworkRecords, db.exams, db.scores, db.weeklyReports, db.attendance, db.points, db.ledger],
    async () => {
      await db.homeworkRecords.where('homeworkId').anyOf(homeworkIds).delete();
      await db.scores.where('examId').anyOf(examIds).delete();
      await db.homeworks.where('classId').equals(classId).delete();
      await db.exams.where('classId').equals(classId).delete();
      await db.attendance.where('classId').equals(classId).delete();
      await db.points.where('classId').equals(classId).delete();
      await db.weeklyReports.where('classId').equals(classId).delete();
      await db.ledger.where('classId').equals(classId).delete();
      await db.classes.delete(classId);
    },
  );
}
