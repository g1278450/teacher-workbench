import { useEffect, useRef, type ReactNode } from 'react';

/** 工具的外框：一般顯示在卡片裡；big＝鋪滿螢幕（投影用），Esc 或右上角關閉 */
export function Stage({ big, tone, onClose, children }: { big: boolean; tone?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!big) return;
    const el = ref.current;
    el?.requestFullscreen?.().catch(() => {});
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const onFs = () => !document.fullscreenElement && onClose();
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [big]);
  if (!big) return <div className="card shadow-sm" style={tone ? { background: tone } : undefined}>{children}</div>;
  return (
    <div ref={ref} className="fixed inset-0 z-50 flex flex-col overflow-auto bg-paper p-8" style={tone ? { background: tone.replace("#ffffff 55%", "#fbf8f3 70%") } : undefined}>
      <button className="btn fixed right-6 top-6 z-10" onClick={onClose}>
        ✕ 關閉（Esc）
      </button>
      <div className="m-auto w-full max-w-6xl">{children}</div>
    </div>
  );
}
