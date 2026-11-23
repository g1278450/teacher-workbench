import type { ClassInfo, LedgerEntry, Student } from '../db';
import { addDays, mondayOf, todayStr } from './date';

// ───────── 通用台帳設定 ─────────

export type FieldType = 'text' | 'textarea' | 'select' | 'number' | 'checkbox' | 'date' | 'time';

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  options?: string[]; // select 的預設選項（老師可在設定裡改）
  placeholder?: string;
  required?: boolean;
  inTable?: boolean; // 是否顯示在列表
  wide?: boolean; // 表單佔整行
  suffix?: string; // 例：分鐘
}

export interface StatItem {
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'danger' | 'good';
}

export interface StatCtx {
  students: Student[];
  today: string;
  month: string; // YYYY-MM
}

export interface LedgerConfig {
  module: string;
  title: string;
  subtitle: string;
  student: 'required' | 'optional' | 'none';
  categoryField?: string; // 用來分類篩選與畫圓餅圖
  fields: FieldDef[];
  stats: (entries: LedgerEntry[], ctx: StatCtx) => StatItem[];
  chart?: { title: string; valueField?: string; unit: string }; // 依分類畫環形圖；valueField 不填就算筆數
  templates?: { label: string; data: Record<string, unknown> }[];
  doneField?: string; // 有「完成」勾選的台帳（行程）
  order: 'asc' | 'desc'; // 列表依日期排序
  privacy?: string; // 頁面上的隱私提醒
}

const d = (e: LedgerEntry, k: string) => e.data[k];
const inMonth = (es: LedgerEntry[], m: string) => es.filter((e) => e.date.startsWith(m));
const people = (es: LedgerEntry[]) => new Set(es.map((e) => e.studentId).filter(Boolean)).size;
const sumNum = (es: LedgerEntry[], k: string) => es.reduce((s, e) => s + (Number(d(e, k)) || 0), 0);
const hours = (min: number) => (min >= 60 ? `${(min / 60).toFixed(1)} 小時` : `${min} 分鐘`);

export const LEDGERS: Record<string, LedgerConfig> = {
  talks: {
    module: 'talks',
    title: '談話紀錄',
    subtitle: '和學生的個別或小組談話，需要追蹤的會另外標出來。',
    student: 'required',
    categoryField: 'kind',
    order: 'desc',
    fields: [
      { key: 'kind', label: '談話主題', type: 'select', options: ['學習狀況', '行為表現', '人際關係', '情緒困擾', '家庭狀況', '生活常規', '其他'], inTable: true },
      { key: 'way', label: '方式', type: 'select', options: ['個別談話', '小組談話', '電話'], inTable: true },
      { key: 'content', label: '談話內容', type: 'textarea', wide: true, inTable: true, required: true, placeholder: '學生說了什麼、老師給了什麼建議' },
      { key: 'result', label: '結論與約定', type: 'text', wide: true, inTable: true },
      { key: 'followUp', label: '需要追蹤', type: 'checkbox', inTable: true },
    ],
    stats: (es, c) => [
      { label: '本月談話', value: `${inMonth(es, c.month).length} 次`, sub: `涉及 ${people(inMonth(es, c.month))} 人` },
      { label: '待追蹤', value: `${es.filter((e) => d(e, 'followUp')).length} 筆`, tone: es.some((e) => d(e, 'followUp')) ? 'danger' : undefined },
      { label: '累計談話', value: `${es.length} 次`, sub: `涉及 ${people(es)} 人` },
    ],
  },

  counseling: {
    module: 'counseling',
    title: '心理輔導',
    subtitle: '需要長期關心的學生，記錄輔導過程與轉介狀況。',
    student: 'required',
    categoryField: 'concern',
    order: 'desc',
    privacy: '這頁內容屬於敏感資料，只存在這台電腦。匯出或列印前請留意保密。',
    fields: [
      { key: 'concern', label: '關注類型', type: 'select', options: ['情緒困擾', '人際關係', '家庭變故', '學習壓力', '行為適應', '自我傷害風險', '其他'], inTable: true },
      { key: 'risk', label: '關注程度', type: 'select', options: ['低', '中', '高'], inTable: true },
      { key: 'content', label: '輔導內容', type: 'textarea', wide: true, inTable: true, required: true },
      { key: 'referred', label: '已轉介輔導室', type: 'checkbox', inTable: true },
      { key: 'nextDate', label: '下次追蹤日', type: 'date', inTable: true },
    ],
    stats: (es, c) => {
      // 每位學生以最新一筆紀錄的關注程度為準
      const latest = new Map<number, LedgerEntry>();
      for (const e of [...es].sort((a, b) => a.date.localeCompare(b.date))) if (e.studentId) latest.set(e.studentId, e);
      const list = [...latest.values()];
      const due = es.filter((e) => d(e, 'nextDate') && String(d(e, 'nextDate')) <= addDays(c.today, 7) && String(d(e, 'nextDate')) >= c.today);
      return [
        { label: '關注學生', value: `${latest.size} 人` },
        { label: '高關注', value: `${list.filter((e) => d(e, 'risk') === '高').length} 人`, tone: list.some((e) => d(e, 'risk') === '高') ? 'danger' : undefined },
        { label: '已轉介輔導室', value: `${new Set(es.filter((e) => d(e, 'referred')).map((e) => e.studentId)).size} 人` },
        { label: '7 天內要追蹤', value: `${due.length} 筆` },
        { label: '本月輔導', value: `${inMonth(es, c.month).length} 次` },
      ];
    },
  },

  safety: {
    module: 'safety',
    title: '安全台帳',
    subtitle: '校園意外、就醫、安全宣導與設施隱患，記下處理經過和結案狀況。',
    student: 'optional',
    categoryField: 'kind',
    order: 'desc',
    fields: [
      { key: 'kind', label: '類型', type: 'select', options: ['意外受傷', '身體不適就醫', '交通安全', '設施隱患', '安全宣導', '防災演練', '其他'], inTable: true },
      { key: 'place', label: '地點', type: 'text', inTable: true, placeholder: '例：操場、走廊' },
      { key: 'detail', label: '經過', type: 'textarea', wide: true, inTable: true, required: true },
      { key: 'action', label: '處理方式', type: 'text', wide: true, inTable: true, placeholder: '例：送健康中心、通知家長帶回' },
      { key: 'notifiedParent', label: '已通知家長', type: 'checkbox', inTable: true },
      { key: 'closed', label: '已結案', type: 'checkbox', inTable: true },
    ],
    stats: (es, c) => {
      const m = inMonth(es, c.month);
      const open = es.filter((e) => !d(e, 'closed') && !['安全宣導', '防災演練'].includes(String(d(e, 'kind'))));
      return [
        { label: '本月事件', value: `${m.length} 件` },
        { label: '受傷／就醫', value: `${m.filter((e) => ['意外受傷', '身體不適就醫'].includes(String(d(e, 'kind')))).length} 件`, sub: '本月' },
        { label: '未結案', value: `${open.length} 件`, tone: open.length ? 'danger' : undefined },
        { label: '宣導與演練', value: `${es.filter((e) => ['安全宣導', '防災演練'].includes(String(d(e, 'kind')))).length} 次`, sub: '累計' },
      ];
    },
  },

  events: {
    module: 'events',
    title: '事件記錄',
    subtitle: '班級活動、比賽、表揚和特殊事件，期末寫評語和小結時用得到。',
    student: 'optional',
    categoryField: 'kind',
    order: 'desc',
    fields: [
      { key: 'kind', label: '類型', type: 'select', options: ['班級活動', '比賽成績', '表揚', '特殊事件', '其他'], inTable: true },
      { key: 'title', label: '標題', type: 'text', wide: true, inTable: true, required: true, placeholder: '例：校內朗讀比賽第二名' },
      { key: 'content', label: '內容', type: 'textarea', wide: true, inTable: true },
    ],
    stats: (es, c) => [
      { label: '本月事件', value: `${inMonth(es, c.month).length} 筆` },
      { label: '表揚與得獎', value: `${es.filter((e) => ['表揚', '比賽成績'].includes(String(d(e, 'kind')))).length} 筆`, sub: '累計' },
      { label: '累計', value: `${es.length} 筆` },
    ],
  },

  parents: {
    module: 'parents',
    title: '溝通紀錄',
    subtitle: '電話、聯絡簿、家訪、親師會…每次聯繫都留個紀錄。',
    student: 'optional',
    categoryField: 'way',
    order: 'desc',
    fields: [
      { key: 'way', label: '方式', type: 'select', options: ['電話', '聯絡簿', 'LINE 訊息', '面談', '家訪', '親師會', '班級群組通知'], inTable: true },
      { key: 'topic', label: '主題', type: 'select', options: ['學習狀況', '行為表現', '健康狀況', '請假', '活動通知', '表揚', '其他'], inTable: true },
      { key: 'content', label: '溝通內容', type: 'textarea', wide: true, inTable: true, required: true },
      { key: 'response', label: '家長回應', type: 'text', wide: true, inTable: true },
      { key: 'attendees', label: '出席家長數（親師會用）', type: 'number', suffix: '人' },
    ],
    stats: (es, c) => {
      const since30 = addDays(c.today, -30);
      const visited = new Set(es.filter((e) => d(e, 'way') === '家訪').map((e) => e.studentId));
      const meetings = es.filter((e) => d(e, 'way') === '親師會');
      const att = meetings.filter((e) => Number(d(e, 'attendees')) > 0);
      return [
        { label: '近 30 天聯繫', value: `${es.filter((e) => e.date >= since30).length} 次` },
        { label: '家訪完成', value: `${[...visited].filter(Boolean).length} / ${c.students.length}` },
        { label: '親師會', value: `${meetings.length} 場` },
        {
          label: '親師會出席率',
          value: att.length && c.students.length ? `${Math.round((sumNum(att, 'attendees') / (att.length * c.students.length)) * 100)}%` : '—',
        },
      ];
    },
  },

  worklog: {
    module: 'worklog',
    title: '工作留痕',
    subtitle: '導師做過的每件事都留下紀錄，期末寫成果報告、評鑑資料時直接拿來用。',
    student: 'none',
    categoryField: 'kind',
    order: 'desc',
    chart: { title: '工作時數分布', valueField: 'minutes', unit: '分鐘' },
    fields: [
      { key: 'kind', label: '工作類型', type: 'select', options: ['班級經營', '教學備課', '親師溝通', '學生輔導', '安全教育', '會議研習', '行政事務', '活動辦理'], inTable: true },
      { key: 'title', label: '工作事項', type: 'text', wide: true, inTable: true, required: true },
      { key: 'place', label: '地點', type: 'text', inTable: true },
      { key: 'minutes', label: '時長', type: 'number', suffix: '分鐘', inTable: true },
      { key: 'note', label: '備註', type: 'textarea', wide: true },
    ],
    templates: [
      { label: '班會', data: { kind: '班級經營', title: '主持班會', place: '教室', minutes: 40 } },
      { label: '午餐與打掃指導', data: { kind: '班級經營', title: '午餐與打掃時間指導', place: '教室', minutes: 40 } },
      { label: '備課', data: { kind: '教學備課', title: '國語課備課', place: '辦公室', minutes: 60 } },
      { label: '批改作業', data: { kind: '教學備課', title: '批改作業與訂正', place: '辦公室', minutes: 60 } },
      { label: '學年會議', data: { kind: '會議研習', title: '學年會議', place: '會議室', minutes: 60 } },
      { label: '教師研習', data: { kind: '會議研習', title: '教師研習', place: '視聽教室', minutes: 120 } },
      { label: '電話聯繫家長', data: { kind: '親師溝通', title: '電話聯繫家長', place: '辦公室', minutes: 20 } },
      { label: '個別輔導', data: { kind: '學生輔導', title: '學生個別輔導', place: '教室', minutes: 30 } },
      { label: '安全宣導', data: { kind: '安全教育', title: '班級安全宣導', place: '教室', minutes: 20 } },
      { label: '校外教學', data: { kind: '活動辦理', title: '校外教學帶隊', place: '校外', minutes: 360 } },
    ],
    stats: (es, c) => {
      const m = inMonth(es, c.month);
      return [
        { label: '本月紀錄', value: `${m.length} 筆` },
        { label: '本月時數', value: hours(sumNum(m, 'minutes')) },
        { label: '累計紀錄', value: `${es.length} 筆` },
        { label: '累計時數', value: hours(sumNum(es, 'minutes')) },
      ];
    },
  },

  schedule: {
    module: 'schedule',
    title: '行程安排',
    subtitle: '會議、研習、活動、親師會…排進行程，做完打個勾。',
    student: 'none',
    categoryField: 'kind',
    order: 'asc',
    doneField: 'done',
    fields: [
      { key: 'time', label: '時間', type: 'time', inTable: true },
      { key: 'kind', label: '類型', type: 'select', options: ['備課', '教學研究', '會議', '研習', '親師活動', '學生活動', '行政', '其他'], inTable: true },
      { key: 'title', label: '事項', type: 'text', wide: true, inTable: true, required: true },
      { key: 'minutes', label: '時長', type: 'number', suffix: '分鐘', inTable: true },
      { key: 'place', label: '地點', type: 'text', inTable: true },
      { key: 'done', label: '已完成', type: 'checkbox' },
    ],
    templates: [
      { label: '學年會議', data: { kind: '會議', title: '學年會議', minutes: 60, place: '會議室' } },
      { label: '共同備課', data: { kind: '教學研究', title: '學年共同備課', minutes: 60 } },
      { label: '公開觀課', data: { kind: '教學研究', title: '公開授課／觀課', minutes: 40 } },
      { label: '親師座談', data: { kind: '親師活動', title: '親師座談會', minutes: 90, place: '教室' } },
      { label: '段考監考', data: { kind: '行政', title: '期中評量監考', minutes: 40 } },
      { label: '校外教學', data: { kind: '學生活動', title: '校外教學', minutes: 360 } },
    ],
    stats: (es, c) => {
      const ws = mondayOf(c.today);
      const we = addDays(ws, 6);
      const week = es.filter((e) => e.date >= ws && e.date <= we);
      const overdue = es.filter((e) => e.date < c.today && !d(e, 'done'));
      return [
        { label: '本週行程', value: `${week.length} 項`, sub: `已完成 ${week.filter((e) => d(e, 'done')).length}` },
        { label: '今天', value: `${es.filter((e) => e.date === c.today).length} 項` },
        { label: '會議與研習', value: `${week.filter((e) => ['會議', '研習'].includes(String(d(e, 'kind')))).length} 場`, sub: '本週' },
        { label: '過期未完成', value: `${overdue.length} 項`, tone: overdue.length ? 'danger' : undefined },
      ];
    },
  },
};

/** 某台帳欄位的選項：老師自訂優先，否則用預設 */
export function fieldOptions(cls: ClassInfo, module: string, f: FieldDef): string[] {
  return cls.options.ledgerOptions?.[module]?.[f.key] ?? f.options ?? [];
}

export const thisMonth = () => todayStr().slice(0, 7);
