import type { ReactNode } from 'react';
import { addDays, shortDate, todayStr } from '../lib/date';

/** 日期切換：← 11/22（日）→ 今天 */
export function DateNav({ value, onChange, skipWeekend = true }: { value: string; onChange: (d: string) => void; skipWeekend?: boolean }) {
  const step = (dir: 1 | -1) => {
    let d = addDays(value, dir);
    if (skipWeekend) while ([0, 6].includes(new Date(d + 'T00:00:00').getDay())) d = addDays(d, dir);
    onChange(d);
  };
  const isToday = value === todayStr();
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-1 py-0.5 text-sm">
      <button className="rounded-full px-2 py-0.5 hover:bg-paper" onClick={() => step(-1)} aria-label="前一天">
        ‹
      </button>
      <label className="relative cursor-pointer px-1 font-medium tabular-nums">
        {shortDate(value)}
        <input
          type="date"
          className="absolute inset-0 cursor-pointer opacity-0"
          value={value}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          aria-label="選擇日期"
        />
      </label>
      <button className="rounded-full px-2 py-0.5 hover:bg-paper" onClick={() => step(1)} aria-label="後一天">
        ›
      </button>
      {!isToday && (
        <button className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted hover:text-ink" onClick={() => onChange(todayStr())}>
          今天
        </button>
      )}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { v: T; label: ReactNode }[] }) {
  return (
    <div className="seg" role="tablist">
      {items.map((it) => (
        <button key={it.v} role="tab" aria-pressed={value === it.v} onClick={() => onChange(it.v)}>
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** 一排統計格 */
export function StatRow({ items }: { items: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'danger' | 'good' }[] }) {
  return (
    <div className="flex overflow-hidden rounded-2xl border border-line bg-card">
      {items.map((s, i) => (
        <div key={s.label} className={`flex-1 px-5 py-4 ${i ? 'border-l border-line' : ''}`}>
          <div className="text-xs text-muted">{s.label}</div>
          <div
            className={`mt-1 text-2xl font-bold tabular-nums ${s.tone === 'danger' ? 'text-danger' : s.tone === 'good' ? 'text-emerald-600' : ''}`}
          >
            {s.value}
          </div>
          {s.sub && <div className="mt-0.5 text-xs text-muted">{s.sub}</div>}
        </div>
      ))}
    </div>
  );
}

export function NameBadge({ name }: { name: string }) {
  return <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-soft text-xs font-bold">{name.slice(-1)}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-14 text-center text-sm text-muted">{children}</p>;
}

export const pct = (n: number, d: number) => (d ? `${((n / d) * 100).toFixed(1)}%` : '—');
