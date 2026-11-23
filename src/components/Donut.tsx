// 環形圖（純 SVG，不需要額外套件）
export const CHART_COLORS = ['#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ef4444', '#06b6d4', '#ec4899', '#84cc16', '#78716c'];

export function Donut({ data, unit, format }: { data: { label: string; value: number }[]; unit: string; format?: (v: number) => string }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  let offset = 0;
  const fmt = format ?? ((v: number) => `${v} ${unit}`);

  return (
    <div className="flex items-center gap-6">
      <svg viewBox="0 0 140 140" className="h-36 w-36 shrink-0 -rotate-90">
        <circle cx="70" cy="70" r={R} fill="none" stroke="rgb(var(--line))" strokeWidth="18" />
        {total > 0 &&
          data.map((d, i) => {
            const len = (d.value / total) * C;
            const el = (
              <circle
                key={d.label}
                cx="70"
                cy="70"
                r={R}
                fill="none"
                stroke={CHART_COLORS[i % CHART_COLORS.length]}
                strokeWidth="18"
                strokeDasharray={`${len} ${C - len}`}
                strokeDashoffset={-offset}
              >
                <title>{`${d.label}：${fmt(d.value)}`}</title>
              </circle>
            );
            offset += len;
            return el;
          })}
      </svg>
      <ul className="flex-1 space-y-1.5 text-sm">
        {data.map((d, i) => (
          <li key={d.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
            <span className="flex-1">{d.label}</span>
            <span className="tabular-nums text-muted">{fmt(d.value)}</span>
            <span className="w-10 text-right text-xs tabular-nums text-muted">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
        {!data.length && <li className="text-muted">還沒有資料</li>}
      </ul>
    </div>
  );
}
