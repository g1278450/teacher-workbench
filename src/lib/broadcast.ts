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
}

const DEFAULT_COMMANDS = ['起立', '注意', '請到前面來', '請安靜', '坐下', '請到老師這裡'];
export const defaultBroadcast = (): BroadcastData => ({
  commands: [{ id: NAME_ONLY, text: '只叫名字' }, ...DEFAULT_COMMANDS.map((text, i) => ({ id: `c${i}`, text }))],
  readings: {},
});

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
export type CallMode = 'both' | 'name' | 'no';
export const CALL_MODES: { v: CallMode; label: string }[] = [
  { v: 'both', label: '座號＋名字' },
  { v: 'name', label: '只叫名字' },
  { v: 'no', label: '只叫座號' },
];
/** 要念出來的那句：「3號，王小明」／「王小明」／「3號」 */
export function callLine(mode: CallMode, seatNo: number | undefined, name: string) {
  if (mode === 'name' || !seatNo) return name;
  if (mode === 'no') return `${seatNo}號`;
  return `${seatNo}號，${name}`;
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

function speak(text: string, p: VoicePrefs): Promise<void> {
  return new Promise((res) => {
    if (!speechOk() || !text.trim()) return res();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(p.voice);
    if (v) u.voice = v;
    u.lang = v?.lang ?? 'zh-TW';
    u.rate = p.rate;
    u.volume = p.volume;
    const done = () => {
      clearTimeout(guard);
      res();
    };
    // 有些瀏覽器偶爾不會回報念完，最多等這麼久就繼續
    const guard = window.setTimeout(done, 1500 + text.length * 600);
    u.onend = done;
    u.onerror = done;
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
function chime(volume: number): Promise<void> {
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
function playClip(src: string, volume: number): Promise<void> {
  return new Promise((res) => {
    const a = new Audio(src);
    a.volume = Math.min(1, Math.max(0, volume));
    currentAudio = a;
    const done = () => {
      if (currentAudio === a) currentAudio = null;
      res();
    };
    a.onended = done;
    a.onerror = done;
    a.play().catch(done);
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

export interface Call {
  seatNo?: number;
  name?: string; // 要念的名字（已經換成念法）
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
  if (call.name) {
    const line = callLine(p.callMode, call.seatNo, call.name);
    for (let i = 0; i < p.repeat; i++) {
      await speak(line, p);
      if (!alive()) return false;
      await wait(250);
    }
  }
  const cmd = call.command;
  if (cmd && cmd.id !== NAME_ONLY) {
    if (cmd.audio) await playClip(cmd.audio, p.volume);
    else await speak(cmd.text, p);
  }
  return alive();
}

/** 試聽一段文字（設定念法、選語音時用） */
export async function preview(text: string, p: VoicePrefs) {
  stopBroadcast();
  await wait(60);
  await speak(text, p);
}
export async function previewClip(src: string, p: VoicePrefs) {
  stopBroadcast();
  await playClip(src, p.volume);
}

// ───── 錄音 ─────
export const RECORD_MAX_MS = 5000;

export function recordUnavailable(): string | null {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return '這個瀏覽器不支援錄音，請改用 Chrome 或 Edge';
  if (!window.isSecureContext) return '要用網址（https）打開的網頁版才能錄音';
  return null;
}

/** 開始錄音；呼叫 stop() 或滿 5 秒時結束，回傳 data URL */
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
