// 主題與動畫開關：整個網站共用
import { MotionConfig } from 'framer-motion';
import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react';
import { usePref } from '../lib/prefs';
import { Snowfall, WarmGlow } from './Snow';
import { CelebrateLayer } from './Celebrate';
import { ClickBurstLayer } from './ClickBurst';
import { SantaLayer } from './Santa';

export type ThemeChoice = 'auto' | 'default' | 'christmas';
export type Season = 'default' | 'christmas';

/** 自動模式：12/1–12/26 是聖誕 */
export function autoSeason(d = new Date()): Season {
  return d.getMonth() === 11 && d.getDate() <= 26 ? 'christmas' : 'default';
}

interface FxCtx {
  choice: ThemeChoice;
  setChoice: (v: ThemeChoice) => void;
  season: Season;
  motion: boolean; // 動畫是否開啟（老師關掉、或電腦設定了減少動態效果，都會是 false）
  motionPref: 'on' | 'off';
  setMotionPref: (v: 'on' | 'off') => void;
}

const Ctx = createContext<FxCtx>({
  choice: 'auto',
  setChoice: () => {},
  season: 'default',
  motion: true,
  motionPref: 'on',
  setMotionPref: () => {},
});
export const useFx = () => useContext(Ctx);

const systemReduce = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function FxProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = usePref<ThemeChoice>('fxTheme', 'auto');
  const [motionPref, setMotionPref] = usePref<'on' | 'off'>('fxMotion', 'on');
  const season: Season = choice === 'auto' ? autoSeason() : choice;
  const motion = motionPref === 'on' && !systemReduce();

  // 讓 CSS 也知道目前的季節和動畫狀態
  useEffect(() => {
    document.documentElement.dataset.season = season;
    document.documentElement.classList.toggle('calm', !motion);
  }, [season, motion]);

  const value = useMemo(() => ({ choice, setChoice, season, motion, motionPref, setMotionPref }), [choice, setChoice, season, motion, motionPref, setMotionPref]);

  return (
    <Ctx.Provider value={value}>
      <MotionConfig reducedMotion={motion ? 'never' : 'always'}>
        {/* 背景層在最底下（z-0），內容在上面 */}
        {season === 'christmas' && <WarmGlow />}
        {season === 'christmas' && motion && <Snowfall />}
        {season === 'christmas' && motion && <SantaLayer />}
        <div className="relative z-10">{children}</div>
        {motion && <ClickBurstLayer />}
        {motion && <CelebrateLayer />}
      </MotionConfig>
    </Ctx.Provider>
  );
}
