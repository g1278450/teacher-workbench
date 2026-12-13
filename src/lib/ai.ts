// v0.12.0 AI（Gemini）：透過 Supabase 上的轉接站（Edge Function「ai」）問，網頁裡沒有任何 API Key
import { auth, cloudEnabled } from './cloud';

export type AiMsg = { role: 'user' | 'model'; text: string };
export type AiResult = { ok: true; text: string; used?: number; limit?: number } | { ok: false; reason: string };

export const aiAvailable = () => cloudEnabled() && auth.status() === 'in';

export async function askAI(opts: { system?: string; messages: AiMsg[]; json?: boolean; temperature?: number }): Promise<AiResult> {
  const sb = auth.client();
  if (!sb || auth.status() !== 'in') return { ok: false, reason: '要登入後才能使用 AI' };
  try {
    const { data, error } = await sb.functions.invoke('ai', { body: opts });
    if (error) {
      // 轉接站回的錯誤訊息在 response 裡
      let msg = error.message;
      const res = (error as { context?: Response }).context;
      if (res && typeof res.json === 'function') {
        const j = await res.json().catch(() => null);
        if (j?.error) msg = j.error;
        else if (res.status === 404) msg = 'AI 轉接站還沒架好（Supabase 上找不到 ai 這個 Function）';
      }
      if (/Failed to send a request/i.test(msg))
        msg = '連不到 AI 轉接站。請確認：① Supabase 上有名稱為 ai 的 Edge Function 且已 Deploy；② ai 的 Verify JWT 已關閉；③ 到 Edge Functions → ai → Logs 看有沒有錯誤。';
      return { ok: false, reason: msg };
    }
    if (data?.error) return { ok: false, reason: data.error };
    return { ok: true, text: String(data?.text ?? ''), used: data?.used, limit: data?.limit };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : String(e) };
  }
}

/** 要 AI 回 JSON 時用：去掉 ```json 包裝再解析 */
export function parseJson<T>(text: string): T | null {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(t) as T;
  } catch {
    return null;
  }
}

/** 隱私：把文字裡的學生姓名換成代號（送出前用），回來再換回去 */
export function maskNames(text: string, names: string[]): { text: string; unmask: (s: string) => string } {
  const list = [...new Set(names.filter((n) => n && n.length >= 2))].sort((a, b) => b.length - a.length);
  const map: [string, string][] = list.map((n, i) => [n, `〔學生${i + 1}〕`]);
  let out = text;
  for (const [n, tag] of map) out = out.split(n).join(tag);
  return {
    text: out,
    unmask: (s) => map.reduce((acc, [n, tag]) => acc.split(tag).join(n), s),
  };
}

export const SYSTEM_TEACHER =
  '你是台灣國小導師的 AI 小幫手。一律使用台灣的繁體中文與用語（例如：學生、家長、輔導室、聯絡簿、108 課綱）。' +
  '中文和英文、數字之間加半形空格。回答要具體、可以馬上用，條列為主、不要太長；不確定的事要說不確定，不要編造法規條文或數據。' +
  '涉及法規、特教、通報（例如家暴、性平、霸凌）時，提醒老師依學校規定並和行政、輔導室確認。';
