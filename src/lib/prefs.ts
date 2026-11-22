import { useEffect, useState } from 'react';

// 介面偏好只存在瀏覽器 localStorage（壞掉也不影響資料）
function read<T extends string>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(key) as T) || fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* 私密模式等情況忽略 */
  }
}

export type FontSize = 'standard' | 'large' | 'xlarge';
export type Theme = 'warm' | 'mint' | 'sky';

export function usePref<T extends string>(key: string, fallback: T, htmlAttr?: string) {
  const [value, setValue] = useState<T>(() => read(key, fallback));
  useEffect(() => {
    write(key, value);
    if (htmlAttr) document.documentElement.setAttribute(htmlAttr, value);
  }, [key, value, htmlAttr]);
  return [value, setValue] as const;
}

export function useCurrentClassId() {
  const [id, setId] = useState<number | null>(() => {
    const v = Number(read('currentClassId', ''));
    return Number.isFinite(v) && v > 0 ? v : null;
  });
  useEffect(() => write('currentClassId', id ? String(id) : ''), [id]);
  return [id, setId] as const;
}
