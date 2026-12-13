// 雲端同步（v0.5.0）：資料平常存在這台電腦（離線也能用），有改動約 5 秒後整份上傳到雲端；
// 換電腦登入時把雲端那份抓下來。兩邊都有、又對不起來時，跳出視窗讓老師選，不會自動覆蓋。
//
// 「有沒有被別台電腦改過」看雲端那一列的 updated_at（資料庫自己填，見 supabase/v1_workbench.sql）：
// 這台電腦記住上次同步時的 updated_at（rev），上傳時用「updated_at 還是 rev 才更新」，被改過就不會蓋掉。
import { useSyncExternalStore } from 'react';
import Dexie from 'dexie';
import { db } from '../db';
import { auth, cloudEnabled, initAuth, signOut } from './cloud';
import { applySnapshot, checkSnapshot, clearAllData, collectSnapshot, snapshotSummary, type Snapshot } from './backup';
import { markBackedUp } from './backupStatus';

const TABLE = 'workbench_data';
const PUSH_DELAY = 5000;
const META_KEY = 'twb-sync';

// ───── 這台電腦記住的同步狀態（localStorage，每個分頁共用） ─────
interface Meta {
  owner: string | null; // 這台電腦的資料屬於哪個帳號
  rev: string | null; // 上次同步時雲端的 updated_at
  dirty: boolean; // 有還沒上傳的改動
  changedAt: number | null; // 這台電腦最後一次改動
  syncedAt: number | null; // 上次同步成功
}
const EMPTY_META: Meta = { owner: null, rev: null, dirty: false, changedAt: null, syncedAt: null };
function readMeta(): Meta {
  try {
    return { ...EMPTY_META, ...JSON.parse(localStorage.getItem(META_KEY) || '{}') };
  } catch {
    return { ...EMPTY_META };
  }
}
function writeMeta(patch: Partial<Meta>) {
  const m = { ...readMeta(), ...patch };
  try {
    localStorage.setItem(META_KEY, JSON.stringify(m));
  } catch {
    /* 私密模式等情況忽略 */
  }
  return m;
}

// ───── 畫面看得到的狀態 ─────
export interface SideSummary {
  classes: string[];
  students: number;
  at: number | null; // 最後修改時間
}
export interface Conflict {
  // 兩邊都改過／第一次登入兩邊都有資料／這台電腦是別的帳號的資料／這台電腦有登入前留下、不知道是誰的資料
  kind: 'both' | 'first' | 'otherUser' | 'unowned';
  local: SideSummary;
  cloud: SideSummary | null; // null＝雲端還沒有資料
  cloudSnap: Snapshot | null;
  cloudRev: string | null;
}
export type Phase = 'off' | 'idle' | 'syncing' | 'error' | 'conflict';
interface State {
  phase: Phase;
  dirty: boolean;
  syncedAt: number | null;
  error: string;
  conflict: Conflict | null;
  ready: boolean; // 登入後第一次跟雲端對完了（還沒對完時畫面先顯示「取回資料中」）
}
let state: State = { phase: 'off', dirty: false, syncedAt: null, error: '', conflict: null, ready: true };
const listeners = new Set<() => void>();
let version = 0;
const bump = () => {
  version++;
  listeners.forEach((f) => f());
};
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  bump();
};
auth.subscribe(bump); // 登入狀態變了，畫面也要更新
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

type View = { state: State; auth: ReturnType<typeof auth.status>; email: string; hasPw: boolean; enabled: boolean };
let cached: View | null = null;
let cachedVersion = -1;
function getSnapshot(): View {
  if (!cached || cachedVersion !== version) {
    cachedVersion = version;
    cached = { state, auth: auth.status(), email: auth.email(), hasPw: auth.hasPassword(), enabled: cloudEnabled() };
  }
  return cached;
}

/** 畫面用：登入狀態＋同步狀態 */
export function useCloud() {
  return useSyncExternalStore(subscribe, getSnapshot);
}

// ───── 本機改動 ─────
let changeSeq = 0;
let suppressUntil = 0; // 剛套用雲端資料時，那次寫入不算老師的改動
let pushTimer: number | undefined;

function onLocalChange() {
  if (Date.now() < suppressUntil) return;
  changeSeq++;
  writeMeta({ dirty: true, changedAt: Date.now() });
  set({ dirty: true });
  if (auth.status() === 'in' && state.phase !== 'conflict') schedulePush();
}
function schedulePush(delay = PUSH_DELAY) {
  clearTimeout(pushTimer);
  pushTimer = window.setTimeout(() => void push(), delay);
}

// ───── 雲端讀寫 ─────
const client = () => auth.client()!;
const uid = () => auth.user()!.id;

async function fetchRow(withData: boolean) {
  const { data, error } = await client()
    .from(TABLE)
    .select(withData ? 'data, updated_at' : 'updated_at')
    .eq('user_id', uid())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as { data?: unknown; updated_at: string } | null;
}

async function localSummary(): Promise<SideSummary> {
  const [classes, students] = await Promise.all([db.classes.toArray(), db.students.count()]);
  return { classes: classes.map((c) => c.name), students, at: readMeta().changedAt };
}
function cloudSummary(snap: Snapshot, rev: string): SideSummary {
  const s = snapshotSummary(snap);
  return { classes: s.classes.map((c) => c.name ?? ''), students: s.students, at: Date.parse(rev) || null };
}

async function showConflict(kind: Conflict['kind'], row: { data?: unknown; updated_at: string } | null) {
  const cloudSnap = row ? checkSnapshot(row.data) : null;
  set({
    phase: 'conflict',
    conflict: {
      kind,
      local: await localSummary(),
      cloud: cloudSnap && row ? cloudSummary(cloudSnap, row.updated_at) : null,
      cloudSnap,
      cloudRev: row?.updated_at ?? null,
    },
  });
}

async function pull(snap: Snapshot, rev: string) {
  suppressUntil = Date.now() + 2000;
  await applySnapshot(snap);
  const now = Date.now();
  writeMeta({ owner: uid(), rev, dirty: false, changedAt: null, syncedAt: now });
  markBackedUp(); // 雲端那份就是備份
  set({ phase: 'idle', dirty: false, syncedAt: now, error: '', conflict: null });
}

let pushing = false;
async function push(): Promise<boolean> {
  clearTimeout(pushTimer);
  if (auth.status() !== 'in' || state.phase === 'conflict') return false;
  if (pushing) {
    schedulePush(1000);
    return false;
  }
  pushing = true;
  set({ phase: 'syncing' });
  try {
    const seq = changeSeq;
    const meta = readMeta();
    const snap = await collectSnapshot();
    let rev: string | null = null;
    if (meta.rev && meta.owner === uid()) {
      // 只有雲端還是上次那份時才更新（被別台電腦改過就不會蓋掉）
      const { data, error } = await client().from(TABLE).update({ data: snap }).eq('user_id', uid()).eq('updated_at', meta.rev).select('updated_at');
      if (error) throw new Error(error.message);
      rev = (data as { updated_at: string }[])[0]?.updated_at ?? null;
    }
    if (!rev) {
      const row = await fetchRow(true);
      if (row) {
        await showConflict(meta.owner && meta.owner !== uid() ? 'otherUser' : 'both', row);
        return false;
      }
      const { data, error } = await client().from(TABLE).insert({ user_id: uid(), data: snap }).select('updated_at').single();
      if (error) throw new Error(error.message);
      rev = (data as { updated_at: string }).updated_at;
    }
    const now = Date.now();
    const stillDirty = changeSeq !== seq; // 上傳途中又改了
    writeMeta({ owner: uid(), rev, dirty: stillDirty, syncedAt: now });
    markBackedUp();
    set({ phase: 'idle', dirty: stillDirty, syncedAt: now, error: '' });
    if (stillDirty) schedulePush();
    return true;
  } catch (e) {
    set({ phase: 'error', error: errText(e) });
    schedulePush(60_000); // 一分鐘後再試
    return false;
  } finally {
    pushing = false;
  }
}

function errText(e: unknown) {
  const m = (e as Error)?.message ?? String(e);
  if (/failed to fetch|network/i.test(m)) return '連不上網路，恢復連線後會自動上傳';
  if (/workbench_size/.test(m)) return '資料超過雲端上限（5 MB），請刪掉不用的班級';
  if (/JWT|token/i.test(m)) return '登入已過期，請重新登入';
  return m;
}

/** 登入後、切回這個分頁時：對一下這台電腦和雲端 */
let reconciling = false;
async function reconcile() {
  if (auth.status() !== 'in' || reconciling || pushing || state.phase === 'conflict') return;
  reconciling = true;
  set({ phase: 'syncing' });
  try {
    const me = uid();
    const meta = readMeta();
    const localHas = (await db.classes.count()) > 0;
    const sameOwner = meta.owner === me;
    const head = await fetchRow(false);

    if (!head) {
      // 雲端還沒有資料
      if (!localHas) {
        writeMeta({ owner: me, rev: null });
        set({ phase: 'idle', error: '' });
      } else if (sameOwner) {
        writeMeta({ owner: me, rev: null });
        reconciling = false;
        await push(); // 雲端那份不見了：用這台電腦的補回去
      } else {
        // 這台電腦的資料不是這個帳號的（或不知道是誰的）：問老師，不自動傳到他的帳號
        await showConflict(meta.owner ? 'otherUser' : 'unowned', null);
      }
      return;
    }
    if (sameOwner && head.updated_at === meta.rev) {
      // 雲端沒被別台改過
      if (meta.dirty) {
        reconciling = false;
        await push();
      } else set({ phase: 'idle', error: '', syncedAt: meta.syncedAt });
      return;
    }
    const row = await fetchRow(true);
    if (!row) return;
    const snap = checkSnapshot(row.data);
    if (!localHas && !(sameOwner && meta.dirty)) await pull(snap, row.updated_at); // 新電腦：直接抓下來
    else if (sameOwner && !meta.dirty) await pull(snap, row.updated_at); // 別台電腦改過、這台沒動：跟上
    else await showConflict(sameOwner ? 'both' : meta.owner ? 'otherUser' : 'first', row);
  } catch (e) {
    set({ phase: 'error', error: errText(e) });
  } finally {
    reconciling = false;
    if (!state.ready) set({ ready: true });
  }
}

// ───── 老師的操作 ─────

/** 衝突視窗：用雲端那份取代這台電腦 */
export async function resolveUseCloud() {
  const c = state.conflict;
  if (!c) return;
  set({ phase: 'syncing', conflict: null });
  try {
    if (c.cloudSnap && c.cloudRev) await pull(c.cloudSnap, c.cloudRev);
    else {
      // 雲端是空的：清掉這台電腦（別的帳號的資料）
      suppressUntil = Date.now() + 2000;
      await clearAllData();
      writeMeta({ owner: uid(), rev: null, dirty: false, changedAt: null });
      set({ phase: 'idle', dirty: false, error: '' });
    }
  } catch (e) {
    set({ phase: 'error', error: errText(e) });
  }
}

/** 衝突視窗：用這台電腦的資料覆蓋雲端 */
export async function resolveUseLocal() {
  const c = state.conflict;
  if (!c) return;
  writeMeta({ owner: uid(), rev: c.cloudRev, dirty: true });
  set({ phase: 'idle', conflict: null });
  await push();
}

export const syncNow = async () => {
  if (readMeta().dirty) return push();
  await reconcile();
  return state.phase === 'idle';
};

/**
 * 登出（v0.6.1）：先把還沒上傳的改動傳完，再清掉這台電腦的資料，回到登入畫面。
 * 傳不上去時不登出（回傳 canForce）；force＝老師確定要放棄那些改動。
 */
export async function logout(force = false): Promise<{ ok: boolean; reason?: string; canForce?: boolean }> {
  if (state.phase === 'conflict') return { ok: false, reason: '請先在跳出的視窗選擇要用哪一份資料' };
  if (readMeta().dirty && !force) {
    const ok = await push();
    if (!ok)
      return {
        ok: false,
        canForce: (state.phase as Phase) !== 'conflict',
        reason: (state.phase as Phase) === 'conflict' ? '雲端的資料被別台電腦改過，請先在跳出的視窗選擇要用哪一份' : `還有改動沒傳到雲端（${state.error || '請確認網路'}）`,
      };
  }
  clearTimeout(pushTimer);
  await signOut();
  suppressUntil = Date.now() + 2000;
  await clearAllData();
  writeMeta({ ...EMPTY_META });
  set({ phase: 'idle', conflict: null, error: '', dirty: false, syncedAt: null });
  return { ok: true };
}

// ───── 啟動 ─────
let started = false;
export async function startSync() {
  if (started || !cloudEnabled()) return;
  started = true;
  const meta = readMeta();
  set({ phase: 'idle', dirty: meta.dirty, syncedAt: meta.syncedAt });

  // 每次寫入資料庫（新增、修改、刪除、清除）都會收到通知
  Dexie.on('storagemutated', onLocalChange);

  let wasIn = false;
  auth.subscribe(() => {
    const isIn = auth.status() === 'in';
    // Supabase 規定不能在登入通知裡直接呼叫它，所以延後一下
    if (isIn && !wasIn) {
      set({ ready: false });
      setTimeout(async () => {
        await reconcile();
        if (!state.ready) set({ ready: true }); // reconcile 沒跑（例如正在上傳）也不要卡在載入畫面
      }, 0);
    }
    if (!isIn) clearTimeout(pushTimer);
    wasIn = isIn;
  });

  document.addEventListener('visibilitychange', () => {
    if (auth.status() !== 'in') return;
    if (document.visibilityState === 'hidden') {
      if (readMeta().dirty) void push(); // 切走或關分頁前先傳
    } else void reconcile(); // 切回來時看看別台電腦有沒有改
  });
  window.addEventListener('online', () => auth.status() === 'in' && void syncNow());
  window.addEventListener('beforeunload', (e) => {
    if (auth.status() === 'in' && readMeta().dirty) {
      void push();
      e.preventDefault();
      e.returnValue = '';
    }
  });

  await initAuth();
}
