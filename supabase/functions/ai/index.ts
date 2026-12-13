// v0.12.0 AI 轉接站（Supabase Edge Function，名稱：ai）
// Gemini 的 API Key 只存在 Supabase 的 Secrets（GEMINI_API_KEY），網頁程式碼裡沒有。
// 只有登入的帳號能用，每人每天有次數上限（AI_DAILY_LIMIT，預設 100）。
//
// 部署：Supabase → Edge Functions → Deploy a new function → Via Editor，名稱填 ai，貼上這整個檔案
// Secrets：GEMINI_API_KEY（必填）、GEMINI_MODEL（選填，預設 gemini-flash-latest）、AI_DAILY_LIMIT（選填）
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

type Msg = { role: 'user' | 'model'; text: string };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: '只接受 POST' }, 405);

  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) return json({ error: '轉接站還沒設定 GEMINI_API_KEY' }, 500);

  // 1. 確認是登入的使用者
  const authHeader = req.headers.get('Authorization') ?? '';
  const apikey = req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, apikey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return json({ error: '請先登入' }, 401);

  // 2. 讀取請求
  let body: { system?: string; messages?: Msg[]; json?: boolean; temperature?: number };
  try {
    body = await req.json();
  } catch {
    return json({ error: '格式錯誤' }, 400);
  }
  const messages = (body.messages ?? []).slice(-20).map((m) => ({
    role: m.role === 'model' ? 'model' : 'user',
    parts: [{ text: String(m.text ?? '').slice(0, 8000) }],
  }));
  if (!messages.length) return json({ error: '沒有內容' }, 400);

  // 3. 每日次數
  const limit = Number(Deno.env.get('AI_DAILY_LIMIT') ?? 100) || 100;
  const { data: used, error: bumpErr } = await sb.rpc('ai_bump', { max_per_day: limit });
  if (bumpErr) return json({ error: '用量紀錄失敗：' + bumpErr.message }, 500);
  if (used === -1) return json({ error: `今天的 AI 使用次數已達上限（${limit} 次），明天再來吧` }, 429);

  // 4. 問 Gemini
  const model = Deno.env.get('GEMINI_MODEL') || 'gemini-flash-latest';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: body.system ? { parts: [{ text: String(body.system).slice(0, 8000) }] } : undefined,
      contents: messages,
      generationConfig: {
        temperature: typeof body.temperature === 'number' ? body.temperature : 0.8,
        maxOutputTokens: 4096,
        ...(body.json ? { responseMimeType: 'application/json' } : {}),
      },
    }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: `Gemini 回應錯誤（${r.status}）：${data?.error?.message ?? '未知'}` }, 502);
  const text = (data?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
  if (!text) return json({ error: 'AI 沒有回答（可能被安全機制擋下），換個問法試試' }, 502);
  return json({ text, used, limit });
});
