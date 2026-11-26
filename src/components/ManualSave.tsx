// 不能下載時跳出來的「複製保存」視窗
import { useEffect, useRef, useState } from 'react';
import { MANUAL_SAVE_EVT, type ManualSave } from '../lib/save';
import { markBackedUp } from '../lib/backupStatus';
import { Modal } from './Modal';
import { useToast } from './Toast';

export function ManualSaveLayer() {
  const [item, setItem] = useState<ManualSave | null>(null);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const toast = useToast();

  useEffect(() => {
    const on = (e: Event) => {
      setItem((e as CustomEvent<ManualSave>).detail);
      setCopied(false);
    };
    window.addEventListener(MANUAL_SAVE_EVT, on);
    return () => window.removeEventListener(MANUAL_SAVE_EVT, on);
  }, []);

  if (!item) return null;
  const isBackup = item.kind === 'json';
  const kb = Math.max(1, Math.round(new Blob([item.text]).size / 1024));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(item.text);
      setCopied(true);
      if (isBackup) markBackedUp();
      toast('已複製，記得貼上存好');
    } catch {
      ref.current?.focus();
      ref.current?.select();
      toast('已幫你全選，請按 Ctrl+C（Mac 按 ⌘+C）複製', 'error');
    }
  };

  return (
    <Modal title={isBackup ? '這裡不能直接下載，改用複製保存備份' : '這裡不能直接下載，改用複製表格'} onClose={() => setItem(null)} wide>
      <div className="space-y-3 text-sm">
        <p className="text-muted">
          透過連結打開的工作台不能直接下載檔案。
          {isBackup ? '請把下面的備份內容複製起來，貼到安全的地方保存：' : '請複製下面的表格，貼到 Excel 或 Google 試算表，會自動分好欄位：'}
        </p>
        {isBackup ? (
          <ol className="list-decimal space-y-1 pl-5">
            <li>按「複製全部」</li>
            <li>
              貼到<b>記事本存成檔案</b>，或貼到<b>寄給自己的 email</b>、Google 文件都可以
            </li>
            <li>要還原時，到「設定與資料」按「貼上備份文字還原」，把內容貼回來</li>
          </ol>
        ) : (
          <p>
            建議檔名：<span className="font-medium">{item.filename}</span>
          </p>
        )}
        <textarea
          ref={ref}
          id="manual-save-text"
          readOnly
          className="input h-40 font-mono text-xs"
          value={item.text}
          onFocus={(e) => e.currentTarget.select()}
          onCopy={() => isBackup && markBackedUp()}
        />
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted">
            {item.filename}・約 {kb} KB
          </span>
          <button className="btn ml-auto" onClick={() => setItem(null)}>
            關閉
          </button>
          <button className="btn-primary" onClick={copy}>
            {copied ? '✓ 已複製' : '複製全部'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
