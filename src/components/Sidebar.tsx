import { NAV, type PageKey } from '../nav';
import { Icon } from './Icon';

export function Sidebar({ page, onNavigate }: { page: PageKey; onNavigate: (p: PageKey) => void }) {
  return (
    <aside className="sticky top-0 flex h-screen w-56 shrink-0 flex-col border-r border-line bg-card/60 px-3 py-5">
      <div className="mb-6 flex items-center gap-2 px-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-lg font-black">導</div>
        <div>
          <div className="font-bold leading-tight">導師工作台</div>
          <div className="text-xs text-muted">國小版</div>
        </div>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto">
        {NAV.map((g, gi) => (
          <div key={gi} className={g.group ? '' : gi > 0 ? 'border-t border-line pt-3' : ''}>
            {g.group && <div className="mb-1 px-3 text-xs text-muted">{g.group}</div>}
            {g.items.map((item) => {
              const active = item.key === page;
              return (
                <button
                  key={item.key}
                  onClick={() => onNavigate(item.key)}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm transition ${
                    active ? 'bg-ink font-medium text-white' : 'hover:bg-brand-soft'
                  } ${!item.ready && !active ? 'text-muted' : ''}`}
                >
                  <Icon name={item.icon} size={15} className={active ? '' : 'opacity-60'} />
                  <span className="flex-1">{item.label}</span>
                  {!item.ready && <span className={`text-[10px] ${active ? 'text-white/60' : 'text-muted/70'}`}>即將</span>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <p className="mt-4 px-2 text-[11px] leading-relaxed text-muted">
        v0.2.0
        <br />
        學生資料只存在這台電腦的瀏覽器裡，記得定期到「設定與資料」備份。
      </p>
    </aside>
  );
}
