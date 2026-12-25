// 側邊欄自訂（v0.14.1）：隱藏不常用的、⭐ 常用的放最上面。只存在這台電腦（學校和家裡可以不一樣）
import { useEffect, useState } from 'react';
import { NAV, type NavItem, type PageKey } from '../nav';

export interface NavPrefs {
  hidden: PageKey[];
  fav: PageKey[]; // 照加入的順序
}
const KEY = 'twb-nav';
const EVT = 'twb:nav';
/** 一定要顯示的：首頁和設定（不然會找不到設定改回來） */
export const LOCKED: PageKey[] = ['today', 'settings'];

const read = (): NavPrefs => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { hidden: Array.isArray(v.hidden) ? v.hidden : [], fav: Array.isArray(v.fav) ? v.fav : [] };
  } catch {
    return { hidden: [], fav: [] };
  }
};

export function useNavPrefs() {
  const [p, setP] = useState<NavPrefs>(read);
  useEffect(() => {
    const on = () => setP(read());
    window.addEventListener(EVT, on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener(EVT, on);
      window.removeEventListener('storage', on);
    };
  }, []);
  const save = (next: NavPrefs) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* 私密模式忽略 */
    }
    window.dispatchEvent(new CustomEvent(EVT));
  };
  return [p, save] as const;
}

/** 依照設定排出側邊欄：今天 → ⭐ 常用 → 原本的分組（去掉隱藏的和已經在常用的） */
export function arrangeNav(p: NavPrefs): { group?: string; items: NavItem[] }[] {
  const all = NAV.flatMap((g) => g.items);
  const known = new Set(all.map((i) => i.key));
  const hidden = new Set(p.hidden.filter((k) => !LOCKED.includes(k)));
  const fav = p.fav.filter((k) => known.has(k) && !hidden.has(k) && !LOCKED.includes(k));
  const favSet = new Set(fav);
  const out: { group?: string; items: NavItem[] }[] = [];
  NAV.forEach((g, gi) => {
    const items = g.items.filter((i) => !hidden.has(i.key) && !favSet.has(i.key));
    if (gi === 0) {
      out.push({ ...g, items });
      if (fav.length) out.push({ group: '⭐ 常用', items: fav.map((k) => all.find((i) => i.key === k)!) });
    } else if (items.length) out.push({ ...g, items });
  });
  return out;
}
