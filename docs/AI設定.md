# AI 轉接站設定（v0.12.0）

Gemini 的 API Key **只放在 Supabase 的 Secrets**，網頁程式碼裡沒有，所以別人看不到、也偷不走。

## 1. 建立用量表（一次就好）
Supabase → **SQL Editor** → New query → 貼上 `supabase/v2_ai.sql` 全部內容 → **Run**。

## 2. 建立 Edge Function
1. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**
2. Function name 填 `ai`
3. 把編輯器裡的範例全部刪掉，貼上 `supabase/functions/ai/index.ts` 全部內容
4. 按 **Deploy function**
5. 部署好後進到 `ai` 的 **Details / Settings**，把 **Verify JWT（Enforce JWT verification）關掉**
   （程式裡自己會檢查是不是登入的帳號；新版 publishable key 搭配這個開關有時會誤擋）

## 3. 設定 Secrets
Supabase → **Edge Functions** → **Secrets**（或 Project Settings → Edge Functions）→ Add new secret：

| Name | Value | 必填 |
|---|---|---|
| `GEMINI_API_KEY` | 你在 Google AI Studio 產生的 Key | ✅ |
| `GEMINI_MODEL` | 例如 `gemini-flash-latest`（不填就是這個） | |
| `AI_DAILY_LIMIT` | 每個帳號每天可以用幾次，例如 `100` | |

> Key 不要貼在聊天、Email、程式碼裡。如果不小心外流，到 Google AI Studio 刪掉重新產生，再更新這裡就好。

## 4. 測試
登入工作台 → 左邊「AI 小幫手」→ 點一個範例問題。

常見錯誤：
- 「找不到 ai 這個 Function」：步驟 2 的名稱不是 `ai`，或還沒 Deploy。
- 「轉接站還沒設定 GEMINI_API_KEY」：步驟 3 沒填，或名稱拼錯。
- 「Gemini 回應錯誤（400／403）」：Key 錯誤或沒啟用；（404）模型名稱不存在，改 `GEMINI_MODEL`。
- 「用量紀錄失敗」：步驟 1 的 SQL 還沒跑。
- 一直是 401：步驟 2-5 的 Verify JWT 沒關。

---

# 改用 Cloudflare Workers AI（v0.16.0）

轉接站還是 Supabase 上的 `ai`，只是改成去問 Cloudflare 的 Workers AI。網頁不用改，所有 AI 功能（AI 小幫手、AI 評語、每日一學、新年新希望變具體）都會跟著換。

- 有設定 Cloudflare 的 Secrets → 用 Workers AI
- Workers AI 出錯、而且還留著 `GEMINI_API_KEY` → 自動改問 Gemini 當備援
- 想切回 Gemini → 加一個 Secret `AI_PROVIDER` = `gemini`（刪掉就切回 Cloudflare）

## 1. 拿 Cloudflare 的 Account ID
Cloudflare 後台 → 左邊 **Workers & Pages**（或帳號首頁）→ 右邊欄位的 **Account ID** → 複製。

## 2. 建一把只能用 Workers AI 的 API Token
1. Cloudflare 右上角頭像 → **My Profile** → **API Tokens** → **Create Token**
2. 找到 **Workers AI** 範本 → **Use template**
   （沒有範本的話選 Custom token，Permissions 設 `Account` → `Workers AI` → `Read`，以及 `Account` → `Workers AI` → `Edit`）
3. Account Resources 選你的帳號 → **Continue to summary** → **Create Token**
4. 複製 Token（只會顯示這一次）

> Token 不要貼在聊天、Email、程式碼裡，只貼到 Supabase Secrets。外流的話到同一頁 Roll／Delete 重發。

## 3. 放進 Supabase Secrets
Supabase → **Edge Functions** → **Secrets** → Add new secret：

| Name | Value | 必填 |
|---|---|---|
| `CF_ACCOUNT_ID` | 步驟 1 的 Account ID | ✅ |
| `CF_AI_TOKEN` | 步驟 2 的 Token | ✅ |
| `CF_AI_MODEL` | 模型名稱，不填就是 `@cf/qwen/qwen3.8-27b` | |
| `AI_PROVIDER` | `gemini`＝強制用 Gemini；`cloudflare`＝只用 Cloudflare、出錯不改問 Gemini | |

`GEMINI_API_KEY` 可以先留著當備援，確定 Cloudflare 好用再刪。

## 4. 更新 ai 這個 Function
Supabase → **Edge Functions** → `ai` → **Code** → 全部換成新的 `supabase/functions/ai/index.ts` → **Deploy**。
Verify JWT 一樣保持**關閉**。

複製檔案內容可以在 Claude Code 輸入：`! pbcopy < ~/teacher-workbench/supabase/functions/ai/index.ts`

## 5. 測試
到「AI 小幫手」問一句話。想確認是不是 Cloudflare 回答的：Supabase → Edge Functions → `ai` → **Logs**，如果有「Cloudflare 失敗，改用 Gemini」就代表 Cloudflare 沒接好，訊息後面會寫原因。

常見錯誤：
- 「Cloudflare Workers AI 回應錯誤（401／403）」：Token 錯了或權限不是 Workers AI。
- 「（404）／No such model」：`CF_AI_MODEL` 名稱打錯，到 Cloudflare 文件 Workers AI → Models 複製正確名稱（要包含 `@cf/` 開頭）。
- 回答出現簡體字：換模型試試，或切回 Gemini。

## 費用
Workers AI 每天有免費額度（10,000 Neurons），超過才計費，可以在 Cloudflare 後台 **AI → Workers AI** 看用量。
