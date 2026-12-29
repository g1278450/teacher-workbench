// v0.12.0 AI 轉接站（Supabase Edge Function，名稱：ai）
// v0.16.0：可以改用 Cloudflare Workers AI；沒設定 Cloudflare 時照舊用 Gemini
// 金鑰只存在 Supabase 的 Secrets，網頁程式碼裡沒有。
// 只有登入的帳號能用，每人每天有次數上限（AI_DAILY_LIMIT，預設 100）。
//
// 部署：Supabase → Edge Functions → ai → Code，貼上這整個檔案 → Deploy（Verify JWT 保持關閉）
// Secrets：
//   Cloudflare（有設就優先用）：CF_ACCOUNT_ID、CF_AI_TOKEN、CF_AI_MODEL（選填，預設 @cf/qwen/qwen3.8-27b）
//   Gemini（沒設 Cloudflare 時用；Cloudflare 出錯時也會自動改用）：GEMINI_API_KEY、GEMINI_MODEL（選填）
//   AI_PROVIDER（選填）：填 gemini 就強制用 Gemini、填 cloudflare 就只用 Cloudflare（出錯不改用 Gemini）
//   AI_DAILY_LIMIT（選填）
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

type Msg = { role: 'user' | 'model'; text: string };
type Req = { system?: string; messages: Msg[]; json?: boolean; temperature?: number };
type Answer = { ok: true; text: string } | { ok: false; error: string };

const ZH_RULE = '請務必使用台灣的繁體中文和台灣用語回答，不可以出現簡體字。';
const JSON_RULE = '只輸出一個合法的 JSON，不要加任何說明文字，也不要用 ``` 包起來。';

/** 去掉推理過程，要 JSON 時只留下 JSON 本體 */
function clean(text: string, wantJson: boolean) {
  let t = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  if (wantJson) {
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    const start = t.search(/[{[]/);
    const end = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (start >= 0 && end > start) t = t.slice(start, end + 1);
  }
  return t;
}

async function askCloudflare(b: Req, account: string, token: string): Promise<Answer> {
  const model = Deno.env.get('CF_AI_MODEL') || '@cf/qwen/qwen3.8-27b';
  const system = [b.system ?? '', ZH_RULE, b.json ? JSON_RULE : ''].filter(Boolean).join('\n');
  const messages = [
    { role: 'system', content: system.slice(0, 9000) },
    ...b.messages.map((m) => ({ role: m.role === 'model' ? 'assistant' : 'user', content: String(m.text ?? '').slice(0, 8000) })),
  ];
  const payload: Record<string, unknown> = {
    messages,
    temperature: typeof b.temperature === 'number' ? b.temperature : 0.7,
  };
  // 新模型用 max_completion_tokens，舊模型用 max_tokens（只送一種，避免格式檢查不過）
  if (/qwen3|gpt-oss|gemma-4|glm|deepseek/i.test(model)) payload.max_completion_tokens = 4096;
  else payload.max_tokens = 4096;
  if (/qwen3/i.test(model)) payload.reasoning_effort = 'low'; // 推理少一點：比較快、比較省
  let r: Response;
  try {
    r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  } catch (e) {
    return { ok: false, error: `連不到 Cloudflare：${e instanceof Error ? e.message : e}` };
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data?.success === false) {
    const msg = data?.errors?.[0]?.message ?? data?.error ?? '未知';
    return { ok: false, error: `Cloudflare Workers AI 回應錯誤（${r.status}）：${msg}` };
  }
  // 不同模型回傳格式不一樣：舊的是 result.response，新的是 OpenAI 格式 choices[0].message.content
  const res = data?.result ?? data;
  const raw =
    (typeof res?.response === 'string' ? res.response : '') ||
    res?.choices?.[0]?.message?.content ||
    res?.output_text ||
    (typeof res?.response === 'object' && res.response ? JSON.stringify(res.response) : '');
  const text = clean(String(raw ?? ''), !!b.json);
  return text ? { ok: true, text } : { ok: false, error: 'Cloudflare AI 沒有回答內容' };
}

async function askGemini(b: Req, key: string): Promise<Answer> {
  const model = Deno.env.get('GEMINI_MODEL') || 'gemini-flash-latest';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: b.system ? { parts: [{ text: String(b.system).slice(0, 8000) }] } : undefined,
      contents: b.messages.map((m) => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: String(m.text ?? '').slice(0, 8000) }] })),
      generationConfig: {
        temperature: typeof b.temperature === 'number' ? b.temperature : 0.8,
        maxOutputTokens: 4096,
        ...(b.json ? { responseMimeType: 'application/json' } : {}),
      },
    }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: `Gemini 回應錯誤（${r.status}）：${data?.error?.message ?? '未知'}` };
  const text = (data?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
  return text ? { ok: true, text } : { ok: false, error: 'AI 沒有回答（可能被安全機制擋下），換個問法試試' };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: '只接受 POST' }, 405);

  const cfAccount = Deno.env.get('CF_ACCOUNT_ID') ?? '';
  const cfToken = Deno.env.get('CF_AI_TOKEN') ?? '';
  const geminiKey = Deno.env.get('GEMINI_API_KEY') ?? '';
  const pref = (Deno.env.get('AI_PROVIDER') ?? '').toLowerCase();
  const useCf = pref !== 'gemini' && !!cfAccount && !!cfToken;
  if (!useCf && !geminiKey) return json({ error: '轉接站還沒設定 AI：請在 Supabase Secrets 設定 CF_ACCOUNT_ID＋CF_AI_TOKEN（或 GEMINI_API_KEY）' }, 500);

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
  const b: Req = { system: body.system, messages: (body.messages ?? []).slice(-20), json: body.json, temperature: body.temperature };
  if (!b.messages.length) return json({ error: '沒有內容' }, 400);

  // 3. 每日次數
  const limit = Number(Deno.env.get('AI_DAILY_LIMIT') ?? 100) || 100;
  const { data: used, error: bumpErr } = await sb.rpc('ai_bump', { max_per_day: limit });
  if (bumpErr) return json({ error: '用量紀錄失敗：' + bumpErr.message }, 500);
  if (used === -1) return json({ error: `今天的 AI 使用次數已達上限（${limit} 次），明天再來吧` }, 429);

  // 4. 問 AI：優先 Cloudflare，出錯而且有 Gemini 就改問 Gemini
  let a: Answer;
  let provider = useCf ? 'cloudflare' : 'gemini';
  if (useCf) {
    a = await askCloudflare(b, cfAccount, cfToken);
    if (!a.ok && geminiKey && pref !== 'cloudflare') {
      console.error('Cloudflare 失敗，改用 Gemini：', a.error);
      a = await askGemini(b, geminiKey);
      provider = 'gemini';
    }
  } else {
    a = await askGemini(b, geminiKey);
  }
  if (!a.ok) return json({ error: a.error }, 502);
  return json({ text: a.text, used, limit, provider });
});
