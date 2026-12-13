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
