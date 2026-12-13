// 雲端帳號（v0.5.0，Supabase）：Email 驗證碼登入、設定密碼、登出。
// 做法照 cat-dungeon 的 js/net/cloud.js。資料同步在 sync.ts。
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { CLOUD_CONFIG } from './cloudConfig';

export type AuthStatus = 'off' | 'loading' | 'out' | 'in' | 'error';
type Result = { ok: true } | { ok: false; reason: string };

/** 檔案版（file://）、claude.ai 版、被放在別人框架裡的都不開，維持單機 */
export function cloudEnabled() {
  if (!CLOUD_CONFIG.url || !CLOUD_CONFIG.key) return false;
  if (!/^https?:$/.test(location.protocol)) return false;
  if (/claude\.ai|claudeusercontent|anthropic/.test(location.hostname)) return false;
  try {
    if (window.top !== window.self) return false;
  } catch {
    return false;
  }
  return true;
}

let sb: SupabaseClient | null = null;
let user: User | null = null;
let status: AuthStatus = 'off';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

export const auth = {
  subscribe(f: () => void) {
    listeners.add(f);
    return () => listeners.delete(f);
  },
  status: () => status,
  user: () => user,
  email: () => user?.email ?? '',
  client: () => sb,
  hasPassword: () => !!user?.user_metadata?.has_pw,
};

export async function initAuth() {
  if (!cloudEnabled() || sb) return;
  status = 'loading';
  emit();
  try {
    sb = createClient(CLOUD_CONFIG.url, CLOUD_CONFIG.key, {
      // 我們用驗證碼登入，不走網址；而且網址的 # 是拿來記頁面的
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'twb-auth' },
    });
    const { data } = await sb.auth.getSession();
    user = data.session?.user ?? null;
    status = user ? 'in' : 'out';
    sb.auth.onAuthStateChange((_ev, session) => {
      const next = session?.user ?? null;
      if (next?.id === user?.id && (next ? 'in' : 'out') === status) {
        user = next; // 只是換了新的登入憑證
        return;
      }
      user = next;
      status = user ? 'in' : 'out';
      emit();
    });
  } catch {
    status = 'error';
  }
  emit();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ───── 這台電腦登入過的帳號（v0.7.1，只記 Email，不記密碼） ─────
const ACCOUNTS_KEY = 'twb-accounts';
export function knownAccounts(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function saveAccounts(list: string[]) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {
    /* 私密模式忽略 */
  }
}
function rememberAccount(email: string) {
  const e = email.trim().toLowerCase();
  saveAccounts([e, ...knownAccounts().filter((x) => x !== e)]); // 最近用的排最前面
}
export function forgetAccount(email: string) {
  saveAccounts(knownAccounts().filter((x) => x !== email));
}

// Supabase 的英文錯誤翻成看得懂的話
function mailErr(m: string) {
  const sec = m.match(/after (\d+) seconds?/i);
  if (sec) return `剛剛才寄過，請 ${sec[1]} 秒後再試`;
  if (/rate limit/i.test(m)) return '最近寄出的驗證信太多了，請過一陣子（約 1 小時）再試；已經設過密碼的話，可以直接用密碼登入';
  if (/error sending/i.test(m)) return '驗證信寄不出去，請稍後再試；一直失敗的話請告訴管理者';
  return '寄不出去：' + m;
}

export async function sendCode(email: string): Promise<Result> {
  if (!sb) return { ok: false, reason: '雲端服務還沒準備好，請重新整理頁面' };
  const e = email.trim();
  if (!EMAIL_RE.test(e)) return { ok: false, reason: 'Email 格式好像不對' };
  const { error } = await sb.auth.signInWithOtp({ email: e, options: { shouldCreateUser: true } });
  return error ? { ok: false, reason: mailErr(error.message) } : { ok: true };
}

export async function verifyCode(email: string, code: string): Promise<Result> {
  if (!sb) return { ok: false, reason: '雲端服務還沒準備好，請重新整理頁面' };
  const e = email.trim();
  const c = code.replace(/\D/g, '');
  if (!EMAIL_RE.test(e)) return { ok: false, reason: 'Email 格式好像不對' };
  if (c.length < 6 || c.length > 10) return { ok: false, reason: '驗證碼是信裡的那串數字' };
  const { error } = await sb.auth.verifyOtp({ email: e, token: c, type: 'email' });
  if (error) return { ok: false, reason: /expired|invalid/i.test(error.message) ? '驗證碼不對或已經過期，請重寄一封' : '登入失敗：' + error.message };
  rememberAccount(e);
  return { ok: true };
}

export async function signInPassword(email: string, pw: string): Promise<Result> {
  if (!sb) return { ok: false, reason: '雲端服務還沒準備好，請重新整理頁面' };
  const e = email.trim();
  if (!EMAIL_RE.test(e)) return { ok: false, reason: 'Email 格式好像不對' };
  if (!pw) return { ok: false, reason: '請輸入密碼' };
  const { error } = await sb.auth.signInWithPassword({ email: e, password: pw });
  if (error)
    return { ok: false, reason: /invalid login/i.test(error.message) ? 'Email 或密碼不對（還沒設過密碼、或忘記密碼，請改用驗證碼登入）' : '登入失敗：' + error.message };
  rememberAccount(e);
  return { ok: true };
}

export async function setPassword(pw: string): Promise<Result> {
  if (!sb || status !== 'in') return { ok: false, reason: '要先登入' };
  if (pw.length < 8) return { ok: false, reason: '密碼至少 8 個字' };
  if (pw.length > 72) return { ok: false, reason: '密碼太長了（最多 72 個字）' };
  const { data, error } = await sb.auth.updateUser({ password: pw, data: { has_pw: true } });
  if (error)
    return {
      ok: false,
      reason: /different/i.test(error.message) ? '新密碼跟舊的一樣，換一個吧' : /weak|least/i.test(error.message) ? '密碼太簡單了，加長或混一些數字' : '設定失敗：' + error.message,
    };
  if (data.user) {
    user = data.user;
    emit();
  }
  return { ok: true };
}

export async function signOut() {
  if (sb) await sb.auth.signOut();
  user = null;
  status = 'out';
  emit();
}
