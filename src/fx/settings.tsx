// 主題與動畫開關：整個網站共用
import { MotionConfig } from 'framer-motion';
import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react';
import { usePref } from '../lib/prefs';
import { Snowfall, WarmGlow } from './Snow';
import { CelebrateLayer } from './Celebrate';
import { PirateLayer } from './Pirate';
import { ClickBurstLayer } from './ClickBurst';
import { SantaLayer } from './Santa';
import { CarolPlayer } from './CarolPlayer';
import { FireworksLayer, NewYearButton, NewYearGlow } from './Fireworks';
import { zodiacOf, type Zodiac } from '../lib/zodiac';

export type ThemeChoice = 'auto' | 'default' | 'christmas' | 'newyear';
/** 目前畫好的吉祥物；其他生肖還沒畫的先用小馬 */
export type MascotKind = '馬' | '羊';
export type MascotChoice = 'auto' | MascotKind;
const DRAWN: MascotKind[] = ['馬', '羊'];
export type Season = 'default' | 'christmas' | 'newyear';

/** 自動模式：12/1–12/30 是聖誕，12/31–1/10 是新年 */
export function autoSeason(d = new Date()): Season {
  const m = d.getMonth(), day = d.getDate();
  if (m === 11) return day <= 30 ? 'christmas' : 'newyear';
  if (m === 0 && day <= 10) return 'newyear';
  return 'default';
}

interface FxCtx {
  choice: ThemeChoice;
  setChoice: (v: ThemeChoice) => void;
  season: Season;
  motion: boolean; // 動畫是否開啟（老師關掉、或電腦設定了減少動態效果，都會是 false）
  motionPref: 'on' | 'off';
  setMotionPref: (v: 'on' | 'off') => void;
  mascotChoice: MascotChoice;
  setMascotChoice: (v: MascotChoice) => void;
  mascot: MascotKind; // 實際顯示的吉祥物
  zodiac: Zodiac; // 今年的生肖
}

const Ctx = createContext<FxCtx>({
  choice: 'auto',
  setChoice: () => {},
  season: 'default',
  motion: true,
  motionPref: 'on',
  setMotionPref: () => {},
  mascotChoice: 'auto',
  setMascotChoice: () => {},
  mascot: '馬',
  zodiac: '馬',
});
export const useFx = () => useContext(Ctx);

const systemReduce = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function FxProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = usePref<ThemeChoice>('fxTheme', 'auto');
  const [motionPref, setMotionPref] = usePref<'on' | 'off'>('fxMotion', 'on');
  const season: Season = choice === 'auto' ? autoSeason() : choice;
  const motion = motionPref === 'on' && !systemReduce();
  const [mascotChoice, setMascotChoice] = usePref<MascotChoice>('fxMascot', 'auto');
  const zodiac = zodiacOf();
  const mascot: MascotKind = mascotChoice !== 'auto' ? mascotChoice : DRAWN.includes(zodiac as MascotKind) ? (zodiac as MascotKind) : '馬';

  // 讓 CSS 也知道目前的季節和動畫狀態
  useEffect(() => {
    document.documentElement.dataset.season = season;
    document.documentElement.classList.toggle('calm', !motion);
  }, [season, motion]);

  const value = useMemo(
    () => ({ choice, setChoice, season, motion, motionPref, setMotionPref, mascotChoice, setMascotChoice, mascot, zodiac }),
    [choice, setChoice, season, motion, motionPref, setMotionPref, mascotChoice, setMascotChoice, mascot, zodiac],
  );

  return (
    <Ctx.Provider value={value}>
      <MotionConfig reducedMotion={motion ? 'never' : 'always'}>
        {/* 背景層在最底下（z-0），內容在上面 */}
        {season === 'christmas' && <WarmGlow />}
        {season === 'christmas' && motion && <Snowfall />}
        {season === 'christmas' && motion && <SantaLayer />}
        {season === 'christmas' && <CarolPlayer motion={motion} />}
        {season === 'newyear' && <NewYearGlow motion={motion} />}
        {season === 'newyear' && <NewYearButton />}
        <div className="relative z-10">{children}</div>
        {motion && <ClickBurstLayer />}
        {motion && <CelebrateLayer />}
        <FireworksLayer auto={season === 'newyear' && motion} />
        <PirateLayer motionOn={motion} />
      </MotionConfig>
    </Ctx.Provider>
  );
}
