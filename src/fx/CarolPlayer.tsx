// 聖誕模式時右下角的 🎵 按鈕：按了才播，不會自己出聲（上課中不會突然響）
import { useEffect, useState } from 'react';
import { CAROLS, playCarols, stopCarol, type Carol } from './carols';
import { santaFly } from './Santa';
import { Snowfall } from './Snow';

export function CarolPlayer({ motion }: { motion: boolean }) {
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => () => stopCarol(), []);

  const play = (id: string, list: Carol[]) => {
    playCarols(list, 0.5, () => setPlaying(null));
    setPlaying(id);
    setOpen(false);
    if (motion) santaFly();
  };
  const stop = () => {
    stopCarol();
    setPlaying(null);
  };
  const title = playing === 'all' ? '聖誕組曲' : CAROLS.find((c) => c.id === playing)?.title;

  return (
    <>
      {playing && motion && <Snowfall density={0.00016} />}
      <div className="fixed bottom-5 right-5 z-[58] flex flex-col items-end gap-2">
        {open && (
          <div className="w-72 rounded-2xl border border-line bg-card p-3 shadow-xl">
            <div className="mb-2 px-1 text-sm font-bold">🎄 聖誕音樂盒</div>
            {CAROLS.map((c) => (
              <button key={c.id} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-soft" onClick={() => play(c.id, [c])}>
                🎵 {c.title}
              </button>
            ))}
            <button className="mt-1 block w-full rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-brand-soft" onClick={() => play('all', CAROLS)}>
              🎶 三首連續播放
            </button>
            <p className="mt-2 px-1 text-[11px] leading-relaxed text-muted">都是沒有版權的傳統聖誕歌，用電腦即時合成的音樂盒聲音。</p>
          </div>
        )}
        <div className="flex items-center gap-2">
          {playing && (
            <button className="rounded-full border border-line bg-card px-4 py-2 text-sm shadow-lg hover:border-ink/40" onClick={stop}>
              ⏹ 停止 <span className="text-muted">{title}</span>
            </button>
          )}
          <button
            className={`flex h-12 w-12 items-center justify-center rounded-full bg-[rgb(var(--xmas-red))] text-2xl text-white shadow-lg transition hover:scale-105 ${playing && motion ? 'animate-bounce' : ''}`}
            onClick={() => setOpen((v) => !v)}
            title="聖誕音樂盒"
            aria-label="聖誕音樂盒"
          >
            🎵
          </button>
        </div>
      </div>
    </>
  );
}
