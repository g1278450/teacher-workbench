// 加分音效（v0.8.0；v0.9.0 加分／扣分的聲音可以選）：全部用 WebAudio 現場合成，沒有音檔、沒有版權問題
let ctx: AudioContext | null = null;
function ac() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** 一個音：頻率、開始時間（秒）、長度、音量、波形；slideTo＝滑到這個頻率 */
function tone(f: number, at: number, dur: number, vol = 0.18, type: OscillatorType = 'sine', slideTo?: number) {
  const c = ac();
  const t0 = c.currentTime + 0.02 + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

/** 一小段雜訊（砲聲、鼓聲用） */
function noise(at: number, dur: number, vol = 0.3, lowpass = 800) {
  const c = ac();
  const t0 = c.currentTime + 0.02 + at;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = lowpass;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(c.destination);
  src.start(t0);
}

const safe = (fn: () => void) => () => {
  try {
    fn();
  } catch {
    /* 瀏覽器不支援就安靜 */
  }
};

/** 加分可以選的聲音 */
export const PLUS_SOUNDS = {
  ding: { label: '叮（清脆）', play: safe(() => [1046.5, 1568].forEach((f, i) => tone(f, i * 0.07, 0.35, 0.16, 'triangle'))) },
  coin: { label: '金幣', play: safe(() => [987.77, 1318.5].forEach((f, i) => tone(f, i * 0.08, i ? 0.4 : 0.08, 0.14, 'square'))) },
  bell: { label: '鈴鐺', play: safe(() => [1318.5, 1760, 2637].forEach((f) => tone(f, 0, 0.9, 0.08, 'sine'))) },
  xylo: { label: '木琴', play: safe(() => [783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.09, 0.25, 0.2, 'sine'))) },
  magic: { label: '魔法', play: safe(() => [1318.5, 1567.98, 1975.5, 2349.3, 2637].forEach((f, i) => tone(f, i * 0.045, 0.3, 0.08, 'sine'))) },
  up: { label: '上升滑音', play: safe(() => tone(440, 0, 0.3, 0.15, 'triangle', 1320)) },
} as const;

/** 扣分可以選的聲音 */
export const MINUS_SOUNDS = {
  buzz: { label: '嘟嘟（低音）', play: safe(() => [220, 175].forEach((f, i) => tone(f, i * 0.14, 0.25, 0.16, 'square'))) },
  slide: { label: '滑音下降', play: safe(() => tone(520, 0, 0.45, 0.15, 'triangle', 160)) },
  drum: { label: '悶鼓', play: safe(() => { tone(110, 0, 0.3, 0.35, 'sine', 55); noise(0, 0.15, 0.2, 400); }) },
  soft: { label: '輕柔提醒', play: safe(() => [659.25, 523.25].forEach((f, i) => tone(f, i * 0.18, 0.35, 0.1, 'sine'))) },
} as const;

export type PlusSound = keyof typeof PLUS_SOUNDS;
export type MinusSound = keyof typeof MINUS_SOUNDS;

export const sfx = {
  /** 抽籤轉盤／跳名字的「喀」：短促的木頭聲 */
  tick: safe(() => {
    tone(1400, 0, 0.035, 0.12, 'square', 700);
    noise(0, 0.02, 0.08, 3000);
  }),
  /** 抽籤揭曉：小鼓滾奏後「鏘～」 */
  tada: safe(() => {
    for (let i = 0; i < 6; i++) noise(i * 0.045, 0.05, 0.12 + i * 0.02, 1800);
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => tone(f, 0.3, 0.9, 0.09, 'triangle'));
    tone(1568, 0.3, 0.5, 0.05, 'sine');
  }),
  /** 轉蛋機把手「喀啦」 */
  crank: safe(() => {
    tone(320, 0, 0.05, 0.12, 'square', 180);
    noise(0, 0.04, 0.12, 1200);
  }),
  /** 扭蛋打開「啵」 */
  pop: safe(() => {
    tone(500, 0, 0.12, 0.18, 'sine', 1100);
    noise(0, 0.05, 0.1, 2500);
  }),
  /** 籤筒搖晃：竹籤互相敲的沙沙聲 */
  rattle: safe(() => {
    for (let i = 0; i < 4; i++) {
      noise(i * 0.035, 0.03, 0.09, 2200 + Math.random() * 1500);
      tone(900 + Math.random() * 700, i * 0.035, 0.025, 0.04, 'square');
    }
  }),
  /** 翻牌「唰」 */
  flip: safe(() => noise(0, 0.12, 0.14, 4000)),
  /** 集滿 5 個印章升級：往上爬的琶音 */
  levelUp: safe(() => [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.09, 0.5, 0.15, 'triangle'))),
  /** 換獎勵：收銀機感的兩聲 */
  redeem: safe(() => [880, 1318.5].forEach((f, i) => tone(f, i * 0.1, 0.3, 0.15, 'sine'))),
  /** 全班目標達成：號角 */
  fanfare: safe(() =>
    [
      [523.25, 0],
      [523.25, 0.15],
      [523.25, 0.3],
      [698.46, 0.45],
      [880, 0.75],
      [1046.5, 1.0],
    ].forEach(([f, at]) => tone(f, at, 0.6, 0.15, 'sawtooth')),
  ),
  /** 煙火升空：細細往上的哨音 */
  fwLaunch: safe(() => {
    tone(500 + Math.random() * 200, 0, 0.9, 0.025, 'sine', 1800 + Math.random() * 600);
    noise(0, 0.5, 0.03, 2500);
  }),
  /** 煙火炸開：低沉的「碰」；size 0.5–1.5 */
  fwBoom: (size = 1) =>
    safe(() => {
      noise(0, 0.9 * size, 0.32 * Math.min(size, 1.2), 380);
      tone(95, 0, 0.6, 0.22 * Math.min(size, 1.2), 'sine', 38);
    })(),
  /** 炸開後的劈哩啪啦 */
  fwCrackle: safe(() => {
    for (let i = 0; i < 14; i++) noise(0.25 + Math.random() * 0.9, 0.015 + Math.random() * 0.02, 0.06 + Math.random() * 0.06, 7000);
  }),
  /** 倒數的「嗶」，最後一聲（0）比較高 */
  countBeep: (last = false) => safe(() => tone(last ? 1318.5 : 880, 0, last ? 0.8 : 0.18, 0.16, 'triangle'))(),
  /** 海盜船：兩聲砲響＋海浪 */
  cannon: safe(() => {
    noise(0, 0.6, 0.6, 300);
    tone(80, 0, 0.5, 0.4, 'sine', 40);
    noise(0.5, 0.6, 0.5, 300);
    tone(70, 0.5, 0.5, 0.35, 'sine', 35);
  }),
};
