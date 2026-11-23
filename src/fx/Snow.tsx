// 聖誕背景：緩緩飄落的雪（偶爾有雪橇劃過天空）＋紅綠暖光
import { useEffect, useRef } from 'react';

export function Snowfall({ density = 0.00009 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    let w = 0;
    let h = 0;
    let raf = 0;
    type Flake = { x: number; y: number; r: number; vy: number; phase: number; sway: number; a: number };
    let flakes: Flake[] = [];
    let sleigh: { x: number; y: number; vx: number } | null = null;

    const spawn = (y?: number): Flake => ({
      x: Math.random() * w,
      y: y ?? Math.random() * h,
      r: (Math.random() * 2.2 + 0.8) * dpr,
      vy: (Math.random() * 0.5 + 0.35) * dpr,
      phase: Math.random() * Math.PI * 2,
      sway: Math.random() * 0.6 + 0.2,
      a: Math.random() * 0.5 + 0.45,
    });
    const resize = () => {
      w = cv.width = window.innerWidth * dpr;
      h = cv.height = window.innerHeight * dpr;
      flakes = Array.from({ length: Math.floor((w * h * density) / dpr) }, () => spawn());
    };
    resize();
    window.addEventListener('resize', resize);

    // 米白底上的雪要帶一點藍灰，才看得到
    const drawSleigh = (x: number, y: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(dpr * 0.9, dpr * 0.9);
      ctx.fillStyle = 'rgba(120,90,70,0.35)';
      // 兩隻馴鹿＋雪橇的剪影
      for (const dx of [0, 26]) {
        ctx.beginPath();
        ctx.ellipse(dx + 10, 6, 9, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(dx + 17, -3, 3, 8);
        ctx.fillRect(dx + 4, 8, 2, 6);
        ctx.fillRect(dx + 14, 8, 2, 6);
      }
      ctx.fillRect(-26, 2, 22, 10);
      ctx.fillRect(-30, 13, 30, 2);
      ctx.strokeStyle = 'rgba(120,90,70,0.3)';
      ctx.beginPath();
      ctx.moveTo(-4, 6);
      ctx.lineTo(4, 6);
      ctx.stroke();
      ctx.restore();
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.vy;
        f.x += Math.sin(f.phase + t / 1600) * f.sway * 0.4 * dpr;
        if (f.y > h + 5) Object.assign(f, spawn(-5));
        ctx.fillStyle = `rgba(170,190,215,${f.a})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // 雪橇改由 Santa.tsx 的聖誕老人負責，這裡的剪影只在 sleigh 被手動設定時才畫
      if (sleigh) {
        drawSleigh(sleigh.x, sleigh.y + Math.sin(sleigh.x / (60 * dpr)) * 8 * dpr);
        sleigh.x += sleigh.vx;
        if (sleigh.x > w + 100 * dpr) sleigh = null;
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    // 分頁在背景時停下來，省電
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(draw);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [density]);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-0 h-full w-full" aria-hidden />;
}

export function WarmGlow() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
      <div className="glow g1" />
      <div className="glow g2" />
      <div className="glow g3" />
    </div>
  );
}
