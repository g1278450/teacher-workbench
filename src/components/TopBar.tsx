import type { ClassInfo } from '../db';
import type { FontSize, Theme } from '../lib/prefs';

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
