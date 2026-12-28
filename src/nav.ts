// 側邊選單設定。ready = false 的頁面先顯示「即將推出」
export type PageKey =
  | 'today'
  | 'timetable'
  | 'attendance'
  | 'homework'
  | 'contactbook'
  | 'points'
  | 'seating'
  | 'broadcast'
  | 'tools'
  | 'daily'
  | 'assistant'
  | 'schedule'
  | 'roster'
  | 'wishes'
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
      { key: 'timetable', label: '我的課表', icon: 'timetable', ready: true },
      { key: 'attendance', label: '考勤請假', icon: 'leave', ready: true },
      { key: 'homework', label: '作業登記', icon: 'homework', ready: true },
      { key: 'contactbook', label: '今日聯絡簿', icon: 'notebook', ready: true },
      { key: 'points', label: '榮譽榜', icon: 'discipline', ready: true },
      { key: 'seating', label: '座位安排', icon: 'seat', ready: true },
      { key: 'broadcast', label: '廣播點名', icon: 'megaphone', ready: true },
      { key: 'tools', label: '課堂工具箱', icon: 'toolbox', ready: true },
      { key: 'daily', label: '每日一學', icon: 'book', ready: true },
      { key: 'assistant', label: 'AI 小幫手', icon: 'sparkles', ready: true },
      { key: 'schedule', label: '行程安排', icon: 'calendar', ready: true },
      { key: 'roster', label: '班級名單', icon: 'students', ready: true },
    ],
  },
  {
    group: '學生與成績',
    items: [
      { key: 'profiles', label: '學生檔案', icon: 'profile', ready: true },
      { key: 'wishes', label: '新年新希望', icon: 'star', ready: true },
      { key: 'scores', label: '成績分析', icon: 'scores', ready: true },
      { key: 'comments', label: '期末評語', icon: 'comments', ready: true },
      { key: 'import', label: '匯入 Excel', icon: 'upload', ready: true },
    ],
  },
  {
    group: '輔導與安全',
    items: [
      { key: 'talks', label: '談話紀錄', icon: 'talks', ready: true },
      { key: 'counseling', label: '心理輔導', icon: 'heart', ready: true },
      { key: 'safety', label: '安全台帳', icon: 'safety', ready: true },
      { key: 'events', label: '事件記錄', icon: 'flag', ready: true },
    ],
  },
  {
    group: '家長與材料',
    items: [
      { key: 'parents', label: '家校溝通', icon: 'parents', ready: true },
      { key: 'weekly', label: '每週小結', icon: 'weekly', ready: true },
      { key: 'worklog', label: '工作留痕', icon: 'worklog', ready: true },
      { key: 'notes', label: '我的筆記', icon: 'note', ready: true },
    ],
  },
  { items: [{ key: 'settings', label: '設定與資料', icon: 'settings', ready: true }] },
];

export const findNav = (key: PageKey) => NAV.flatMap((g) => g.items).find((i) => i.key === key);
