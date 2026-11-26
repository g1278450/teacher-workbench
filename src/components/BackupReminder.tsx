// 首頁頂端的備份提醒：超過 7 天沒備份才出現
import { exportBackup } from '../lib/backup';
import { snoozeBackup, useBackupStatus } from '../lib/backupStatus';
import { useToast } from './Toast';

export function backupMessage(days: number, last: number | null) {
  return last ? `已經 ${days} 天沒備份了` : '這台電腦的資料還沒備份過';
}

export function BackupReminder() {
  const st = useBackupStatus();
  const toast = useToast();
  if (!st || !st.due || st.snoozed) return null;
  const lastText = st.last ? `上次備份：${new Date(st.last).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })}` : '';
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3 text-sm text-amber-900">
      <span className="text-lg" aria-hidden>
        💾
      </span>
      <div className="min-w-0 flex-1">
        <span className="font-bold">{backupMessage(st.days, st.last)}</span>
        <span className="ml-2 text-amber-800/80">
          {lastText && `${lastText}・`}資料只存在這台電腦的瀏覽器，電腦壞掉或清掉瀏覽器資料就救不回來。
        </span>
      </div>
      <button className="rounded-full px-3 py-1 text-xs text-amber-800 hover:bg-amber-100" onClick={snoozeBackup}>
        明天再提醒
      </button>
      <button
        className="btn-brand"
        onClick={async () => {
          const r = await exportBackup();
          if (r === 'saved') toast('備份檔已下載，記得存到雲端或隨身碟');
          else if (r === 'declined') toast('已取消下載', 'error');
        }}
      >
        立即備份
      </button>
    </div>
  );
}
