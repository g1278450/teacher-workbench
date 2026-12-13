// 加分音效（v0.8.0）：全部用 WebAudio 現場合成，沒有音檔、沒有版權問題
let ctx: AudioContext | null = null;
function ac() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** 一個音：頻率、開始時間（秒）、長度、音量、波形 */
function tone(f: number, at: number, dur: number, vol = 0.18, type: OscillatorType = 'sine') {
  const c = ac();
  const t0 = c.currentTime + 0.02 + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = f;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

const safe = (fn: () => void) => {
  try {
    fn();
  } catch {
    /* 瀏覽器不支援就安靜 */
  }
};

export const sfx = {
  /** 加印章：清脆的「叮」 */
  plus: () => safe(() => [1046.5, 1568].forEach((f, i) => tone(f, i * 0.07, 0.35, 0.16, 'triangle'))),
  /** 扣分：低沉的兩聲 */
  minus: () => safe(() => [220, 175].forEach((f, i) => tone(f, i * 0.14, 0.25, 0.16, 'square'))),
  /** 集滿 5 個印章升級：往上爬的琶音 */
  levelUp: () => safe(() => [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.09, 0.5, 0.15, 'triangle'))),
  /** 換獎勵：收銀機感的兩聲 */
  redeem: () => safe(() => [880, 1318.5].forEach((f, i) => tone(f, i * 0.1, 0.3, 0.15, 'sine'))),
  /** 全班目標達成：號角 */
  fanfare: () =>
    safe(() =>
      [
        [523.25, 0],
        [523.25, 0.15],
        [523.25, 0.3],
        [698.46, 0.45],
        [880, 0.75],
        [1046.5, 1.0],
      ].forEach(([f, at]) => tone(f, at, 0.6, 0.15, 'sawtooth')),
    ),
};
