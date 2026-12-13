// 雲端同步設定（v0.5.0）。兩個值從 Supabase 專案後台的「Project Settings → API Keys」拿：
//   url：Project URL（https://xxxx.supabase.co）
//   key：publishable key（sb_publishable_…，本來就是公開的，可以放在網頁裡）
// ⚠️ secret / service_role 那一把絕對不能放進來（拿到它的人可以讀寫所有老師的資料）。
// 兩個都空著＝不開雲端同步，跟以前一樣只存在這台電腦。
export const CLOUD_CONFIG = {
  url: 'https://czgcgfjgsjdlvnqqaytc.supabase.co',
  key: 'sb_publishable_U3NdV64_CflNMdLiTEuQ-A_8jkXIepQ',
};
