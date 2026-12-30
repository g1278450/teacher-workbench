import type { PageKey } from '../nav';
import { arrangeNav, useNavPrefs } from '../lib/navPrefs';
import { Icon } from './Icon';
import { useFx } from '../fx/settings';
import { ChristmasLights, MiniHat } from '../fx/Decor';
import { RoamingMascot } from '../fx/RoamHorse';
import { santaFly } from '../fx/Santa';
import { fireworks } from '../fx/Fireworks';
import { mascotLines, useDashboard } from '../lib/dashboard';
import type { ClassInfo } from '../db';
import { useBackupStatus } from '../lib/backupStatus';
import { backupMessage } from './BackupReminder';
import { useCloud } from '../lib/sync';

/** 側邊欄最下面的吉祥物：每一頁都看得到 */
function SidebarMascot({ cls }: { cls: ClassInfo }) {
  const { season } = useFx();
  const d = useDashboard(cls);
  const backup = useBackupStatus();
  if (!d) return null;
  // 該備份了：排在第一句輪流說，備份完才停
  const remind = backup?.due ? [`${backupMessage(backup.days, backup.last)}，到「設定與資料」備份一下吧 💾`] : [];
  return (
    <div className="mt-2 px-1">
      <RoamingMascot lines={[...remind, ...mascotLines(d, season)]} />
    </div>
  );
}

export function Sidebar({ cls, page, onNavigate }: { cls: ClassInfo; page: PageKey; onNavigate: (p: PageKey) => void }) {
  const { season, motion } = useFx();
  const cloud = useCloud();
  const [navPrefs] = useNavPrefs();
  const xmas = season === 'christmas';
  const ny = season === 'newyear';
  return (
    <aside className="sticky top-0 flex h-screen w-56 shrink-0 flex-col border-r border-line bg-card/60 px-3 py-5">
      {xmas && <ChristmasLights />}
      <div className="mb-6 flex items-center gap-2 px-2">
        <div
          className={`relative flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-lg font-black ${xmas ? 'mt-3 cursor-pointer' : ny ? 'cursor-pointer' : ''}`}
          onClick={() => (xmas && motion ? santaFly() : ny && motion && fireworks({ count: 3 }))}
          title={xmas ? '點我請聖誕老人來送禮物 🎁' : ny ? '點我放煙火 🎆' : undefined}
        >
          導{xmas && <MiniHat />}
        </div>
        <div>
          <div className="font-bold leading-tight">導師工作台</div>
          <div className="text-xs text-muted">國小版</div>
        </div>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto">
        {arrangeNav(navPrefs).map((g, gi) => (
          <div key={gi} className={g.group ? '' : gi > 0 ? 'border-t border-line pt-3' : ''}>
            {g.group && <div className="mb-1 px-3 text-xs text-muted">{g.group}</div>}
            {g.items.map((item) => {
              const active = item.key === page;
              return (
                <button
                  key={item.key}
                  onClick={() => onNavigate(item.key)}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm transition ${
                    active ? 'nav-active bg-ink font-medium text-white' : 'hover:bg-brand-soft'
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

      <SidebarMascot cls={cls} />
      <p
        className="mt-2 px-2 text-[11px] leading-relaxed text-muted"
        title={cloud.auth === 'in' ? `資料會自動同步到 ${cloud.email} 的雲端帳號` : '學生資料只存在這台電腦的瀏覽器裡，記得定期到「設定與資料」備份'}
      >
        v0.15.6・{cloud.auth === 'in' ? '雲端同步中' : '資料只存在這台電腦'}
      </p>
    </aside>
  );
}
