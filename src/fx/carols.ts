// 聖誕歌（v0.14.0）：音樂盒風格，用 WebAudio 現場合成，沒有音檔。
// 只收已經是公共領域的傳統曲（作曲者都過世一百多年）。
// 旋律寫法：[音名, 拍數]，R＝休止符。

type Note = [string, number];
export interface Carol {
  id: string;
  title: string;
  bpm: number;
  melody: Note[];
}

const parse = (s: string): Note[] =>
  s
    .trim()
    .split(/\s+/)
    .map((t) => {
      const [n, b] = t.split(':');
      return [n, b ? Number(b) : 1];
    });

export const CAROLS: Carol[] = [
  {
    id: 'jingle',
    title: '〈Jingle Bells〉',
    bpm: 168,
    // 副歌兩次
    melody: parse(`
      E4 E4 E4:2  E4 E4 E4:2  E4 G4 C4:1.5 D4:0.5  E4:4
      F4 F4 F4:1.5 F4:0.5  F4 E4 E4 E4:0.5 E4:0.5  E4 D4 D4 E4  D4:2 G4:2
      E4 E4 E4:2  E4 E4 E4:2  E4 G4 C4:1.5 D4:0.5  E4:4
      F4 F4 F4:1.5 F4:0.5  F4 E4 E4 E4:0.5 E4:0.5  G4 G4 F4 D4  C4:4
    `),
  },
  {
    id: 'wish',
    title: '〈We Wish You a Merry Christmas〉',
    bpm: 150,
    melody: parse(`
      D4
      G4 G4:0.5 A4:0.5 G4:0.5 F#4:0.5  E4 E4 E4
      A4 A4:0.5 B4:0.5 A4:0.5 G4:0.5  F#4 D4 D4
      B4 B4:0.5 C5:0.5 B4:0.5 A4:0.5  G4 E4 D4:0.5 D4:0.5
      E4 A4 F#4  G4:3
    `),
  },
  {
    id: 'silent',
    title: '〈Silent Night 平安夜〉',
    bpm: 150, // 6/8 拍，一拍＝八分音符
    melody: parse(`
      G4:1.5 A4:0.5 G4 E4:3   G4:1.5 A4:0.5 G4 E4:3
      D5:2 D5 B4:3   C5:2 C5 G4:3
      A4:2 A4 C5:1.5 B4:0.5 A4   G4:1.5 A4:0.5 G4 E4:3
      A4:2 A4 C5:1.5 B4:0.5 A4   G4:1.5 A4:0.5 G4 E4:3
      D5:2 D5 F5:1.5 D5:0.5 B4   C5:3 E5:3
      C5:1.5 G4:0.5 E4 G4:1.5 F4:0.5 D4   C4:6
    `),
  },
];

const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function freq(n: string) {
  const m = /^([A-G])(#|b)?(\d)$/.exec(n);
  if (!m) return 0;
  const midi = 12 * (Number(m[3]) + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 440 * 2 ** ((midi - 69) / 12);
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let endTimer = 0;

export function stopCarol() {
  clearTimeout(endTimer);
  if (master && ctx) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(0, t + 0.15);
    const old = master;
    setTimeout(() => old.disconnect(), 200);
  }
  master = null;
}

/** 音樂盒的一個音：基音＋高八度泛音，敲下去很快變小 */
function bell(c: AudioContext, out: AudioNode, f: number, t: number, dur: number, vol: number) {
  [
    [1, 1],
    [2, 0.35],
    [3, 0.12],
  ].forEach(([h, v]) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.value = f * h;
    const len = Math.max(0.6, dur * 1.6) / h;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * v, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + len + 0.05);
  });
}

/** 播一首（或依序播好幾首）。onEnd：自然播完時呼叫 */
export function playCarols(list: Carol[], volume = 0.5, onEnd?: () => void) {
  stopCarol();
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  const c = ctx;
  master = c.createGain();
  master.gain.value = volume;
  master.connect(c.destination);
  let t = c.currentTime + 0.1;
  list.forEach((song, si) => {
    const beat = 60 / song.bpm;
    song.melody.forEach(([n, b]) => {
      const f = freq(n);
      if (f) bell(c, master!, f, t, b * beat, 0.22);
      t += b * beat;
    });
    if (si < list.length - 1) t += beat * 3; // 歌跟歌中間停一下
  });
  endTimer = window.setTimeout(() => {
    master?.disconnect();
    master = null;
    onEnd?.();
  }, (t - c.currentTime + 1) * 1000);
}
