// 廣播點名（v0.6.0）：叮咚提示音（程式合成）＋瀏覽器內建中文語音＋老師自己錄的口令
import { useEffect, useState } from 'react';
import { db, type ClassInfo } from '../db';

export const BROADCAST_MODULE = 'broadcast';
export const NAME_ONLY = 'name-only'; // 「只叫名字」口令的 id

export interface BroadcastCommand {
  id: string;
  text: string;
  audio?: string; // 老師自己錄的聲音（data URL）；沒有就用電腦語音念 text
}
export interface BroadcastData {
  commands: BroadcastCommand[];
  readings: Record<string, string>; // 學生 id → 念法（破音字念錯時填同音字）
  surname?: Record<string, 0 | 1 | 2>; // 學生 id → 姓有幾個字（自動判斷錯了才填；0＝沒有姓，例如外文名字）
}

const DEFAULT_COMMANDS = ['起立', '注意', '請到前面來', '請安靜', '坐下', '請到老師這裡'];
export const defaultBroadcast = (): BroadcastData => ({
  commands: [{ id: NAME_ONLY, text: '只叫名字' }, ...DEFAULT_COMMANDS.map((text, i) => ({ id: `c${i}`, text }))],
  readings: {},
  surname: {},
});

// ───── 名字：姓、名、念法（v0.7.0） ─────
// 台灣常見的複姓；其他一律當作單姓
const COMPOUND_SURNAMES = [
  '歐陽', '司馬', '諸葛', '上官', '張簡', '范姜', '張廖', '簡張', '西門', '東方', '公孫', '皇甫', '夏侯', '長孫', '端木', '令狐', '慕容',
  '尉遲', '宇文', '司徒', '軒轅', '鍾離', '呼延', '澹臺', '澹台', '南宮', '萬俟', '左丘',
];
const isCJK = (s: string) => /^[㐀-鿿豈-﫿]+$/.test(s);

/** 自動判斷姓有幾個字：複姓 2、一般 1；不是中文名字（或只有一個字）就 0 */
export function autoSurnameLen(name: string): 0 | 1 | 2 {
  const n = name.trim();
  if (n.length < 2 || !isCJK(n)) return 0;
  if (n.length >= 3 && COMPOUND_SURNAMES.includes(n.slice(0, 2))) return 2;
  return 1;
}

/** 念法：全名、名字（不含姓）。念法跟名字一樣長（同音字換字）時，名字也從念法裡切 */
export function spokenNames(name: string, data: BroadcastData, id: number | undefined) {
  const k = String(id);
  const full = data.readings[k]?.trim() || name;
  const len = data.surname?.[k] ?? autoSurnameLen(name);
  const src = full.length === name.length ? full : name;
  const given = src.slice(len) || src;
  return { full, given, givenShown: name.slice(len) || name, surnameLen: len };
}

/** 常見的名字破音字：注音＋讓電腦念對的同音字（hint＝當姓的時候） */
export interface PolyOption {
  zy: string;
  as: string;
  hint?: string;
}
const P = (s: string): PolyOption[] =>
  s.split('|').map((x) => {
    const [zy, as, hint] = x.split(' ');
    return { zy, as, hint };
  });
export const POLYPHONES: Record<string, PolyOption[]> = {
  曾: P('ㄗㄥ 增 姓|ㄘㄥˊ 層'),
  單: P('ㄕㄢˋ 善 姓|ㄉㄢ 丹|ㄔㄢˊ 蟬'),
  樂: P('ㄩㄝˋ 月|ㄌㄜˋ 勒|ㄧㄠˋ 要'),
  解: P('ㄒㄧㄝˋ 謝 姓|ㄐㄧㄝˇ 姐'),
  仇: P('ㄑㄧㄡˊ 求 姓|ㄔㄡˊ 愁'),
  區: P('ㄡ 歐 姓|ㄑㄩ 驅'),
  查: P('ㄓㄚ 渣 姓|ㄔㄚˊ 茶'),
  繆: P('ㄇㄧㄠˋ 妙 姓|ㄇㄡˊ 謀'),
  華: P('ㄏㄨㄚˊ 滑|ㄏㄨㄚˋ 化 姓'),
  長: P('ㄔㄤˊ 常|ㄓㄤˇ 掌'),
  重: P('ㄓㄨㄥˋ 眾|ㄔㄨㄥˊ 崇'),
  行: P('ㄒㄧㄥˊ 形|ㄏㄤˊ 航'),
  柏: P('ㄅㄛˊ 伯|ㄅㄞˇ 百'),
  茜: P('ㄑㄧㄢˋ 倩|ㄒㄧ 希'),
  晟: P('ㄔㄥˊ 成|ㄕㄥˋ 盛'),
  員: P('ㄩㄢˊ 元|ㄩㄣˋ 運 姓'),
  沈: P('ㄕㄣˇ 審 姓|ㄔㄣˊ 陳'),
  翟: P('ㄓㄞˊ 宅 姓|ㄉㄧˊ 笛'),
  尉: P('ㄨㄟˋ 位|ㄩˋ 玉'),
  蔚: P('ㄨㄟˋ 位|ㄩˋ 玉'),
  覃: P('ㄑㄧㄣˊ 琴 姓|ㄊㄢˊ 談'),
  召: P('ㄕㄠˋ 紹 姓|ㄓㄠˋ 照'),
  種: P('ㄓㄨㄥˇ 腫|ㄓㄨㄥˋ 眾|ㄔㄨㄥˊ 蟲 姓'),
  朝: P('ㄓㄠ 招|ㄔㄠˊ 潮'),
  傳: P('ㄔㄨㄢˊ 船|ㄓㄨㄢˋ 賺'),
  和: P('ㄏㄜˊ 河|ㄏㄢˋ 汗'),
  寧: P('ㄋㄧㄥˊ 凝|ㄋㄧㄥˋ 濘'),
  甯: P('ㄋㄧㄥˊ 凝|ㄋㄧㄥˋ 濘'),
  都: P('ㄉㄨ 督|ㄉㄡ 兜'),
  宿: P('ㄙㄨˋ 速|ㄒㄧㄡˋ 秀'),
  祭: P('ㄐㄧˋ 記|ㄓㄞˋ 債 姓'),
  秘: P('ㄇㄧˋ 密|ㄅㄧˋ 必 姓'),
  盛: P('ㄕㄥˋ 勝|ㄔㄥˊ 成'),
  參: P('ㄘㄢ 餐|ㄕㄣ 深'),
  好: P('ㄏㄠˇ 郝|ㄏㄠˋ 號'),
  興: P('ㄒㄧㄥ 星|ㄒㄧㄥˋ 杏'),
  中: P('ㄓㄨㄥ 忠|ㄓㄨㄥˋ 眾'),
  正: P('ㄓㄥˋ 政|ㄓㄥ 征'),
  莘: P('ㄕㄣ 深|ㄒㄧㄣ 新'),
  角: P('ㄐㄧㄠˇ 腳|ㄐㄩㄝˊ 決'),
  載: P('ㄗㄞˋ 在|ㄗㄞˇ 宰'),
  降: P('ㄐㄧㄤˋ 匠|ㄒㄧㄤˊ 祥'),
  強: P('ㄑㄧㄤˊ 牆|ㄑㄧㄤˇ 搶'),
  頡: P('ㄒㄧㄝˊ 協|ㄐㄧㄝˊ 傑'),
  澄: P('ㄔㄥˊ 成|ㄉㄥˋ 鄧'),
  綸: P('ㄌㄨㄣˊ 倫|ㄍㄨㄢ 關'),
  葉: P('ㄧㄝˋ 業|ㄕㄜˋ 射'),
  期: P('ㄑㄧˊ 其|ㄐㄧ 基'),
  奇: P('ㄑㄧˊ 其|ㄐㄧ 基'),
  炅: P('ㄐㄩㄥˇ 炯|ㄍㄨㄟˋ 桂 姓'),
  冠: P('ㄍㄨㄢˋ 貫|ㄍㄨㄢ 官'),
  曲: P('ㄑㄩ 驅|ㄑㄩˇ 取'),
  應: P('ㄧㄥ 英|ㄧㄥˋ 硬'),
  相: P('ㄒㄧㄤ 香|ㄒㄧㄤˋ 向'),
  朴: P('ㄆㄨˊ 葡|ㄆㄧㄠˊ 瓢 姓'),
  蓋: P('ㄍㄞˋ 概|ㄍㄜˇ 葛 姓'),
  薄: P('ㄅㄛˊ 伯|ㄅㄠˊ 雹'),
  賈: P('ㄐㄧㄚˇ 甲 姓|ㄍㄨˇ 古'),
  任: P('ㄖㄣˋ 認|ㄖㄣˊ 人 姓'),
  紀: P('ㄐㄧˋ 記|ㄐㄧˇ 擠'),
  燕: P('ㄧㄢˋ 晏|ㄧㄢ 煙 姓'),
  令: P('ㄌㄧㄥˋ 另|ㄌㄧㄥˊ 玲'),
  屏: P('ㄆㄧㄥˊ 平|ㄅㄧㄥˇ 丙'),
  乘: P('ㄔㄥˊ 成|ㄕㄥˋ 勝'),
  媛: P('ㄩㄢˋ 願|ㄩㄢˊ 元'),
  覺: P('ㄐㄩㄝˊ 決|ㄐㄧㄠˋ 叫'),
  從: P('ㄘㄨㄥˊ 叢|ㄗㄨㄥˋ 縱'),
  雋: P('ㄐㄩㄣˋ 俊|ㄐㄩㄢˋ 倦'),
  筠: P('ㄩㄣˊ 雲|ㄐㄩㄣ 君'),
  楷: P('ㄎㄞˇ 凱|ㄐㄧㄝ 皆'),
  芯: P('ㄒㄧㄣ 心|ㄒㄧㄣˋ 信'),
  禪: P('ㄔㄢˊ 蟬|ㄕㄢˋ 善'),
  泊: P('ㄅㄛˊ 伯|ㄆㄛ 坡'),
};

/** 讀這個班的廣播設定（一個班一筆，存在通用台帳裡，備份和雲端同步會一起帶走） */
export async function loadBroadcast(cls: ClassInfo) {
  const e = await db.ledger.where('[classId+module]').equals([cls.id!, BROADCAST_MODULE]).first();
  return { id: e?.id, data: e ? ({ ...defaultBroadcast(), ...(e.data as Partial<BroadcastData>) } as BroadcastData) : defaultBroadcast() };
}
export async function saveBroadcast(cls: ClassInfo, id: number | undefined, data: BroadcastData) {
  if (id) await db.ledger.update(id, { data: data as unknown as Record<string, unknown> });
  else await db.ledger.add({ classId: cls.id!, module: BROADCAST_MODULE, date: new Date().toISOString().slice(0, 10), data: data as unknown as Record<string, unknown>, createdAt: Date.now() });
}

// ───── 這台電腦的聲音設定（每台電腦的語音不一樣，所以不跟著資料同步） ─────
export interface VoicePrefs {
  voice: string; // voiceURI；空的＝自動挑
  rate: number;
  volume: number;
  callMode: CallMode; // 叫法：座號＋名字／只叫名字／只叫座號
  repeat: 1 | 2; // 名字念幾次
  chime: boolean; // 叮咚
}
export type CallMode = 'both' | 'full' | 'name' | 'no';
export const CALL_MODES: { v: CallMode; label: string }[] = [
  { v: 'both', label: '座號＋全名' },
  { v: 'full', label: '叫全名' },
  { v: 'name', label: '只叫名字' },
  { v: 'no', label: '只叫座號' },
];
/** 要念出來的那句：「3號，王小明」／「王小明」／「小明」／「3號」 */
export function callLine(mode: CallMode, seatNo: number | undefined, full: string, given: string) {
  if (mode === 'name') return given;
  if (mode === 'full' || !seatNo) return full;
  if (mode === 'no') return `${seatNo}號`;
  return `${seatNo}號，${full}`;
}
const PREFS_KEY = 'twb-broadcast-prefs';
const DEFAULT_PREFS: VoicePrefs = { voice: '', rate: 0.9, volume: 1, callMode: 'both', repeat: 1, chime: true };
export function useVoicePrefs() {
  const [p, setP] = useState<VoicePrefs>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
      if (saved.sayNo === false && !saved.callMode) saved.callMode = 'name'; // 舊設定：不念座號
      return { ...DEFAULT_PREFS, ...saved };
    } catch {
      return DEFAULT_PREFS;
    }
  });
  const update = (patch: Partial<VoicePrefs>) =>
    setP((old) => {
      const next = { ...old, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        /* 私密模式忽略 */
      }
      return next;
    });
  return [p, update] as const;
}

// ───── 語音 ─────
const speechOk = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** 台灣國語的語音（語言標 zh-TW，或名字寫著台灣） */
const isTaiwan = (v: SpeechSynthesisVoice) => /zh[-_]TW|cmn[-_]TW/i.test(v.lang) || /臺灣|台灣|Taiwan/i.test(v.name);

/** 語音清單：只列台灣國語，自然語音（Natural）排前面 */
export function useZhVoices() {
  const [list, setList] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!speechOk()) return;
    const load = () => {
      const rank = (v: SpeechSynthesisVoice) => (/natural|neural/i.test(v.name) ? 0 : v.localService ? 1 : 2);
      setList(
        speechSynthesis
          .getVoices()
          .filter(isTaiwan)
          .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)),
      );
    };
    load();
    speechSynthesis.addEventListener('voiceschanged', load);
    return () => speechSynthesis.removeEventListener('voiceschanged', load);
  }, []);
  return list;
}

function pickVoice(uri: string) {
  const all = speechSynthesis.getVoices();
  // 選定的 → 台灣的 →（這台電腦完全沒有台灣語音時）其他中文，至少有聲音
  return all.find((v) => v.voiceURI === uri) ?? all.find(isTaiwan) ?? all.find((v) => /^zh/i.test(v.lang)) ?? null;
}

/** 長句子切成小段：Chrome 一次念太久（約 15 秒）會自己停掉，所以照標點切，每段最多約 40 字 */
export function splitSpeech(text: string, max = 40): string[] {
  const parts = text.replace(/\s*\n+\s*/g, '。').match(/[^。！？!?；;，,、]+[。！？!?；;，,、]*/g) ?? [text];
  const out: string[] = [];
  let cur = '';
  for (const raw of parts) {
    let p = raw.trim();
    if (!p) continue;
    while (p.length > max) {
      if (cur) out.push(cur), (cur = '');
      out.push(p.slice(0, max));
      p = p.slice(max);
    }
    if ((cur + p).length > max) out.push(cur), (cur = p);
    else cur += p;
  }
  if (cur) out.push(cur);
  return out.filter((s) => s.trim());
}

/** 念一段文字（長的會分段念）；廣播被打斷就不再念下一段 */
async function speak(text: string, p: VoicePrefs, alive: () => boolean = () => true): Promise<void> {
  for (const seg of splitSpeech(text)) {
    if (!alive()) return;
    await speakOne(seg, p, alive);
  }
}

// v0.16.0 修 Chrome：第一次按沒聲音、名字被吞掉只念口令
// ① 語音清單還沒載入就念會被吞 → 先等清單（最多 1.5 秒）
// ② Chrome 偶爾「沒開始念就說念完了」或誤報中斷 → 看有沒有真的開始（onstart），沒有就重念一次
// ③ 念到一半的語音物件被 Chrome 回收會斷掉 → 念完之前一直留著
const liveUtterances = new Set<SpeechSynthesisUtterance>();
if (speechOk()) speechSynthesis.getVoices(); // 網頁一打開就先叫 Chrome 載入語音清單

function voicesReady(timeout = 1500): Promise<void> {
  if (!speechOk() || speechSynthesis.getVoices().length) return Promise.resolve();
  return new Promise((res) => {
    const t = window.setTimeout(done, timeout);
    function done() {
      clearTimeout(t);
      speechSynthesis.removeEventListener('voiceschanged', done);
      res();
    }
    speechSynthesis.addEventListener('voiceschanged', done);
  });
}

// v0.15.6 修 Edge：線上的「Natural」語音偶爾念不出來（特別是有表情符號的自訂口令）
// → 念不出來就自動換這台電腦的其他台灣語音，並跳提示；全部都不行也會跳提示
export type VoiceIssue = { kind: 'fallback'; from: string; to: string } | { kind: 'fail' };
const issueListeners = new Set<(i: VoiceIssue) => void>();
export function onVoiceIssue(f: (i: VoiceIssue) => void) {
  issueListeners.add(f);
  return () => void issueListeners.delete(f);
}
const emitIssue = (i: VoiceIssue) => issueListeners.forEach((f) => f(i));
const badVoices = new Set<string>(); // 這次開網頁念不出來的語音，之後直接跳過

/** 表情符號、裝飾符號電腦語音念不出來（Edge 還會整句失敗），念之前拿掉 */
export function cleanSpeech(text: string) {
  return text
    .replace(/\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]/gu, ' ')
    .replace(/[★☆♪♫♥❤✓✔✗✘※→←↑↓]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 依序試的語音：選定的 → 這台電腦內建的台灣語音 → 其他台灣語音 → 其他中文 → 瀏覽器預設 */
function voiceCandidates(uri: string): (SpeechSynthesisVoice | null)[] {
  const all = speechSynthesis.getVoices();
  const first = pickVoice(uri);
  const tw = all.filter(isTaiwan);
  const list = [
    first,
    ...tw.filter((v) => v.localService),
    ...tw,
    ...all.filter((v) => /^zh/i.test(v.lang) && !isTaiwan(v)),
  ].filter((v, i, a) => v && a.indexOf(v) === i && !(i > 0 && badVoices.has(v.voiceURI)));
  return [...list, null];
}
const voiceLabel = (v: SpeechSynthesisVoice | null) => (v ? v.name.replace(/^Microsoft\s+/i, '').replace(/\s*-\s*Chinese.*$/i, '') : '瀏覽器預設語音');

async function speakOne(text: string, p: VoicePrefs, alive: () => boolean): Promise<void> {
  text = cleanSpeech(text);
  if (!speechOk() || !text) return;
  await voicesReady();
  const cands = voiceCandidates(p.voice);
  const chosen = cands[0];
  for (let i = 0; i < cands.length; i++) {
    const v = cands[i];
    if (i === 0 && v && badVoices.has(v.voiceURI) && cands.length > 1) continue; // 已知念不出來，直接換
    // 選定的語音試兩次（Chrome 偶爾第一次沒聲音），其他的各試一次
    for (let attempt = 0; attempt < (i === 0 ? 2 : 1); attempt++) {
      if (!alive()) return;
      if ((await speakOnce(text, p, v)) === 'ok') {
        if (i > 0 && chosen && !badVoices.has(chosen.voiceURI)) {
          badVoices.add(chosen.voiceURI);
          emitIssue({ kind: 'fallback', from: voiceLabel(chosen), to: voiceLabel(v) });
        }
        return;
      }
      if (!alive()) return; // 是老師按了別的廣播打斷的，不用重念
      speechSynthesis.cancel();
      await wait(200);
    }
  }
  emitIssue({ kind: 'fail' });
}

function speakOnce(text: string, p: VoicePrefs, v: SpeechSynthesisVoice | null): Promise<'ok' | 'fail'> {
  return new Promise((res) => {
    const u = new SpeechSynthesisUtterance(text);
    if (v) u.voice = v;
    u.lang = v?.lang ?? 'zh-TW';
    u.rate = p.rate;
    u.volume = p.volume;
    liveUtterances.add(u);
    let started = false;
    const t0 = performance.now();
    const finish = (r: 'ok' | 'fail') => {
      clearTimeout(guard);
      clearTimeout(startGuard);
      liveUtterances.delete(u);
      res(r);
    };
    u.onstart = () => {
      started = true;
      clearTimeout(startGuard);
    };
    // 沒開始就結束（而且很快）＝其實沒念出來
    u.onend = () => finish(!started && performance.now() - t0 < 400 ? 'fail' : 'ok');
    u.onerror = () => finish(started ? 'ok' : 'fail');
    // 3 秒都沒開始念：Chrome 卡住了
    const startGuard = window.setTimeout(() => !started && finish('fail'), 3000);
    // 有些瀏覽器偶爾不會回報念完，最多等這麼久就繼續
    const guard = window.setTimeout(() => finish('ok'), 3000 + text.length * 600);
    if (speechSynthesis.paused) speechSynthesis.resume();
    speechSynthesis.speak(u);
  });
}

// ───── 叮咚（程式合成，沒有版權問題） ─────
let ctx: AudioContext | null = null;
function audioCtx() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
/** 叮咚（課堂工具箱的計時器也用） */
export function chime(volume: number): Promise<void> {
  const c = audioCtx();
  const t0 = c.currentTime + 0.02;
  // 兩個音：叮（E5）咚（C5），加一點泛音讓它像校園廣播的鐘聲
  [
    [659.25, 0],
    [523.25, 0.45],
  ].forEach(([f, at]) => {
    [1, 2, 3].forEach((h, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = f * h;
      const peak = (0.28 * volume) / (i * 2 + 1);
      g.gain.setValueAtTime(0, t0 + at);
      g.gain.linearRampToValueAtTime(peak, t0 + at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 1.1);
      o.connect(g).connect(c.destination);
      o.start(t0 + at);
      o.stop(t0 + at + 1.15);
    });
  });
  return new Promise((r) => setTimeout(r, 1250));
}

let currentAudio: HTMLAudioElement | null = null;
/** 播老師錄的聲音；播不出來回傳 false（Edge 偶爾不支援某些錄音格式） */
function playClip(src: string, volume: number): Promise<boolean> {
  return new Promise((res) => {
    const a = new Audio(src);
    a.volume = Math.min(1, Math.max(0, volume));
    currentAudio = a;
    const done = (ok: boolean) => {
      if (currentAudio === a) currentAudio = null;
      res(ok);
    };
    a.onended = () => done(true);
    a.onerror = () => done(false);
    a.play().catch(() => done(false));
  });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ───── 廣播 ─────
let token = 0;
export function stopBroadcast() {
  token++;
  if (speechOk()) speechSynthesis.cancel();
  currentAudio?.pause();
  currentAudio = null;
}

export interface Person {
  seatNo?: number;
  name: string; // 要念的全名（已經換成念法）
  given: string; // 要念的名字（不含姓）
}
export interface Call {
  people: Person[]; // 一次可以叫好幾位（v0.7.1）；空的＝只播口令
  command?: BroadcastCommand;
}

/** 叮咚 →「3 號，王小明」→ 口令。新的廣播會打斷上一個。播完回傳 true，被打斷回傳 false */
export async function announce(call: Call, p: VoicePrefs): Promise<boolean> {
  stopBroadcast();
  const my = ++token;
  const alive = () => my === token;
  await wait(60); // Chrome 剛取消語音就馬上念，偶爾會沒聲音
  if (p.chime) {
    await chime(p.volume);
    if (!alive()) return false;
  }
  if (call.people.length) {
    // 好幾位：「1號，王小明、2號，陳小華」→ 用頓號串起來（只叫座號時：「1號、2號」）
    const line = call.people.map((x) => callLine(p.callMode, x.seatNo, x.name, x.given)).join('、');
    for (let i = 0; i < p.repeat; i++) {
      await speak(line, p, alive);
      if (!alive()) return false;
      await wait(250);
    }
  }
  const cmd = call.command;
  if (cmd && cmd.id !== NAME_ONLY) {
    if (cmd.audio) {
      // 錄音播不出來，就改用電腦語音念文字
      if (!(await playClip(cmd.audio, p.volume)) && alive() && cmd.text.trim()) await speak(cmd.text, p, alive);
    } else await speak(cmd.text, p, alive);
  }
  return alive();
}

/** 試聽一段文字（設定念法、選語音時用） */
export async function preview(text: string, p: VoicePrefs) {
  stopBroadcast();
  const my = ++token;
  await wait(60);
  await speak(text, p, () => my === token);
}
export async function previewClip(src: string, p: VoicePrefs) {
  stopBroadcast();
  await playClip(src, p.volume);
}

// ───── 錄音 ─────
export const RECORD_MAX_MS = 15000;

export function recordUnavailable(): string | null {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return '這個瀏覽器不支援錄音，請改用 Chrome 或 Edge';
  if (!window.isSecureContext) return '要用網址（https）打開的網頁版才能錄音';
  return null;
}

/** 開始錄音；呼叫 stop() 或時間到（RECORD_MAX_MS）時結束，回傳 data URL */
export async function startRecording(): Promise<{ stop: () => void; result: Promise<string> }> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (e) {
    const name = (e as DOMException)?.name;
    throw new Error(
      name === 'NotAllowedError' ? '麥克風被擋住了：請點網址列左邊的圖示，允許使用麥克風' : name === 'NotFoundError' ? '找不到麥克風' : '無法使用麥克風',
    );
  }
  const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported?.(t));
  const rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const result = new Promise<string>((res, rej) => {
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' });
      if (!blob.size) return rej(new Error('沒有錄到聲音'));
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result));
      fr.onerror = () => rej(new Error('錄音存檔失敗'));
      fr.readAsDataURL(blob);
    };
  });
  rec.start();
  const timer = window.setTimeout(() => rec.state === 'recording' && rec.stop(), RECORD_MAX_MS);
  return {
    stop: () => {
      clearTimeout(timer);
      if (rec.state === 'recording') rec.stop();
    },
    result,
  };
}
