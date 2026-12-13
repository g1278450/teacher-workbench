// 每日一學（v0.10.0）：共用型別
export type DailyCat = 'idiom' | 'poem' | 'people' | 'onthisday' | 'english' | 'music' | 'art' | 'science' | 'math' | 'taiwan';

/** 一則內容：大標題、副標、內文、補充（例句／白話／答案） */
export interface DailyItem {
  title: string;
  sub?: string;
  body: string;
  extra?: string;
  md?: string; // 歷史上的今天：月-日（MM-DD）
  custom?: boolean; // 老師自己新增的
}

export const CATS: { key: DailyCat; label: string; icon: string; extraLabel?: string; hideExtra?: boolean }[] = [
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
];
