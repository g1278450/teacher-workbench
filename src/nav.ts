// 側邊選單設定。ready = false 的頁面先顯示「即將推出」
export type PageKey =
  | 'today'
  | 'timetable'
  | 'attendance'
  | 'homework'
  | 'points'
  | 'seating'
  | 'schedule'
  | 'roster'
  | 'profiles'
  | 'scores'
  | 'comments'
  | 'import'
  | 'talks'
  | 'counseling'
  | 'safety'
  | 'events'
  | 'parents'
  | 'weekly'
  | 'worklog'
  | 'notes'
  | 'settings';

export interface NavItem {
  key: PageKey;
  label: string;
  icon: string;
  ready: boolean;
  sprint?: string; // 預計在哪個階段完成
}

export const NAV: { group?: string; items: NavItem[] }[] = [
  { items: [{ key: 'today', label: '今天', icon: 'home', ready: true }] },
  {
    group: '每天要做',
    items: [
      { key: 'timetable', label: '我的課表', icon: 'timetable', ready: false, sprint: 'Sprint 4' },
      { key: 'attendance', label: '考勤請假', icon: 'leave', ready: false, sprint: 'Sprint 2' },
      { key: 'homework', label: '作業登記', icon: 'homework', ready: false, sprint: 'Sprint 2' },
      { key: 'points', label: '紀律與違紀', icon: 'discipline', ready: false, sprint: 'Sprint 2' },
      { key: 'seating', label: '座位安排', icon: 'seat', ready: false, sprint: 'Sprint 5' },
      { key: 'schedule', label: '行程安排', icon: 'calendar', ready: false, sprint: 'Sprint 3' },
      { key: 'roster', label: '班級名單', icon: 'students', ready: true },
    ],
  },
  {
    group: '學生與成績',
    items: [
      { key: 'profiles', label: '學生檔案', icon: 'profile', ready: false, sprint: 'Sprint 5' },
      { key: 'scores', label: '成績分析', icon: 'scores', ready: false, sprint: 'Sprint 4' },
      { key: 'comments', label: '期末評語', icon: 'comments', ready: false, sprint: 'Sprint 5' },
      { key: 'import', label: '匯入 Excel', icon: 'upload', ready: true },
    ],
  },
  {
    group: '輔導與安全',
    items: [
      { key: 'talks', label: '談話紀錄', icon: 'talks', ready: false, sprint: 'Sprint 3' },
      { key: 'counseling', label: '心理輔導', icon: 'heart', ready: false, sprint: 'Sprint 3' },
      { key: 'safety', label: '安全台帳', icon: 'safety', ready: false, sprint: 'Sprint 3' },
      { key: 'events', label: '事件記錄', icon: 'flag', ready: false, sprint: 'Sprint 3' },
    ],
  },
  {
    group: '家長與材料',
    items: [
      { key: 'parents', label: '家校溝通', icon: 'parents', ready: false, sprint: 'Sprint 3' },
      { key: 'weekly', label: '每週小結', icon: 'weekly', ready: false, sprint: 'Sprint 5' },
      { key: 'worklog', label: '工作留痕', icon: 'worklog', ready: false, sprint: 'Sprint 3' },
      { key: 'notes', label: '我的筆記', icon: 'note', ready: false, sprint: 'Sprint 5' },
    ],
  },
  { items: [{ key: 'settings', label: '設定與資料', icon: 'settings', ready: true }] },
];

export const findNav = (key: PageKey) => NAV.flatMap((g) => g.items).find((i) => i.key === key);
