// 每日一學（v0.10.0 起）：共用型別
export type DailyCat =
  | 'idiom' | 'poem' | 'people' | 'onthisday' | 'english' | 'music' | 'art' | 'science' | 'math' | 'taiwan'
  // v0.11.0 老師專區
  | 'classroom' | 'psych' | 'parent' | 'quote' | 'method';

/** v0.11.0 難度：低年級、中年級、高年級、老師 */
export type Level = 'low' | 'mid' | 'high' | 'teacher';
export const LEVELS: { key: Level; label: string; short: string; letter: string }[] = [
  { key: 'low', label: '低年級（1–2）', short: '低年級', letter: 'L' },
  { key: 'mid', label: '中年級（3–4）', short: '中年級', letter: 'M' },
  { key: 'high', label: '高年級（5–6）', short: '高年級', letter: 'H' },
  { key: 'teacher', label: '👩‍🏫 老師', short: '老師', letter: 'T' },
];

/** 一則內容：大標題、副標、內文、補充（例句／白話／答案） */
export interface DailyItem {
  title: string;
  sub?: string;
  body: string;
  extra?: string;
  md?: string; // 歷史上的今天：月-日（MM-DD）
  custom?: boolean; // 老師自己新增的
  lv?: string; // 適合的年級：L、M、H 的組合（沒寫就看 levels.ts 的預設）
}

export interface CatInfo {
  key: DailyCat;
  label: string;
  icon: string;
  extraLabel?: string;
  hideExtra?: boolean;
  teacher?: boolean; // 老師專區的類別
}

export const CATS: CatInfo[] = [
  { key: 'idiom', label: '成語', icon: '📜', extraLabel: '例句' },
  { key: 'poem', label: '古詩', icon: '🏮', extraLabel: '白話' },
  { key: 'people', label: '歷史人物', icon: '🧑‍🏫' },
  { key: 'onthisday', label: '歷史上的今天', icon: '📅' },
  { key: 'english', label: '英文每日一句', icon: '🔤', extraLabel: '小提醒' },
  { key: 'music', label: '音樂', icon: '🎵' },
  { key: 'art', label: '藝術', icon: '🎨' },
  { key: 'science', label: '自然小知識', icon: '🔬' },
  { key: 'math', label: '數學小謎題', icon: '🧮', extraLabel: '答案', hideExtra: true },
  { key: 'taiwan', label: '認識台灣', icon: '🏝️' },
  { key: 'classroom', label: '班級經營', icon: '🧭', extraLabel: '可以這樣做', teacher: true },
  { key: 'psych', label: '教育心理學', icon: '🧠', extraLabel: '用在教室', teacher: true },
  { key: 'parent', label: '親師溝通', icon: '🤝', extraLabel: '可以這樣說', teacher: true },
  { key: 'quote', label: '教育名言', icon: '💬', extraLabel: '想一想', teacher: true },
  { key: 'method', label: '教學法', icon: '🧩', extraLabel: '試試看', teacher: true },
];
