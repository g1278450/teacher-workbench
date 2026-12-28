import type { ClassInfo } from '../db';
import type { FontSize, Theme } from '../lib/prefs';
import { useFx, type MascotChoice, type ThemeChoice } from '../fx/settings';
import { CloudButton } from './Cloud';

const SIZES: { v: FontSize; label: string }[] = [
  { v: 'standard', label: '標準' },
  { v: 'large', label: '大' },
  { v: 'xlarge', label: '特大' },
];
const THEMES: { v: Theme; label: string; color: string }[] = [
  { v: 'warm', label: '暖黃', color: '#facc15' },
  { v: 'mint', label: '薄荷', color: '#34d399' },
  { v: 'sky', label: '天空', color: '#60a5fa' },
];

/** 主題（自動／一般／聖誕／新年）和動畫開關 */
function FxControls() {
  const { choice, setChoice, season, motionPref, setMotionPref, mascotChoice, setMascotChoice, mascot } = useFx();
  return (
    <div className="flex items-center gap-2 text-sm">
      <select
        className="cursor-pointer rounded-full border border-line bg-card px-2 py-1 text-sm outline-none"
        value={choice}
        onChange={(e) => setChoice(e.target.value as ThemeChoice)}
        aria-label="主題"
        title="自動：12/1–12/30 聖誕主題，12/31–1/10 新年主題"
      >
        <option value="auto">🗓 自動（{season === 'christmas' ? '聖誕' : season === 'newyear' ? '新年' : '一般'}）</option>
        <option value="default">一般主題</option>
        <option value="christmas">🎄 聖誕主題</option>
        <option value="newyear">🎆 新年主題</option>
      </select>
      <select
        className="cursor-pointer rounded-full border border-line bg-card px-2 py-1 text-sm outline-none"
        value={mascotChoice}
        onChange={(e) => setMascotChoice(e.target.value as MascotChoice)}
        aria-label="吉祥物"
        title="自動：跟著生肖年換（農曆新年那天切換）"
      >
        <option value="auto">🐾 吉祥物：自動（{mascot === '羊' ? '小羊' : '小馬'}）</option>
        <option value="馬">🐴 小馬</option>
        <option value="羊">🐑 小羊</option>
      </select>
      <button
        className={`rounded-full border px-2.5 py-1 text-xs transition ${motionPref === 'on' ? 'border-line bg-card' : 'border-ink bg-ink text-white'}`}
        onClick={() => setMotionPref(motionPref === 'on' ? 'off' : 'on')}
        title="投影上課時可以關掉動畫，避免學生分心"
      >
        {motionPref === 'on' ? '✨ 動畫開' : '動畫關'}
      </button>
    </div>
  );
}

export function TopBar(props: {
  classes: ClassInfo[];
  current: ClassInfo;
  onSwitchClass: (id: number) => void;
  fontSize: FontSize;
  onFontSize: (v: FontSize) => void;
  theme: Theme;
  onTheme: (v: Theme) => void;
}) {
  const { classes, current } = props;
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-paper/90 px-8 py-3 backdrop-blur">
      <label className="flex items-center gap-2">
        {current.school && <span className="text-sm text-muted">{current.school}</span>}
        <select
          className="cursor-pointer bg-transparent font-bold outline-none"
          value={current.id}
          onChange={(e) => props.onSwitchClass(Number(e.target.value))}
          aria-label="切換班級"
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <span className="text-sm text-muted">
          {current.level}・{current.schoolYear} 學年度{current.semester}
        </span>
      </label>

      <div className="flex items-center gap-4">
        <CloudButton />
        <FxControls />
        <div className="seg" role="group" aria-label="字體大小">
          {SIZES.map((s) => (
            <button key={s.v} aria-pressed={props.fontSize === s.v} onClick={() => props.onFontSize(s.v)}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5" role="group" aria-label="配色">
          {THEMES.map((t) => (
            <button
              key={t.v}
              title={t.label}
              onClick={() => props.onTheme(t.v)}
              className={`h-5 w-5 rounded-full border-2 transition ${props.theme === t.v ? 'border-ink' : 'border-transparent'}`}
              style={{ background: t.color }}
            />
          ))}
        </div>
      </div>
    </header>
  );
}
