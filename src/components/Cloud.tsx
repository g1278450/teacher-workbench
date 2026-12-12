// 雲端同步的畫面（v0.5.0）：右上角帳號按鈕、登入視窗、帳號視窗、衝突視窗
import { useState } from 'react';
import { Modal } from './Modal';
import { useToast } from './Toast';
import { sendCode, setPassword, signInPassword, verifyCode } from '../lib/cloud';
import { logout, resolveUseCloud, resolveUseLocal, syncNow, useCloud, type SideSummary } from '../lib/sync';
import { exportBackup } from '../lib/backup';

const timeText = (t: number | null) =>
  t ? new Date(t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '—';

/** 右上角：沒登入＝「登入同步」；登入後＝同步狀態 */
export function CloudButton() {
  const v = useCloud();
  const [open, setOpen] = useState<null | 'login' | 'account'>(null);
  if (!v.enabled || v.auth === 'off') return null;

  let label: string;
  let tone = 'border-line bg-card';
  if (v.auth === 'loading') label = '☁️ 連線中…';
  else if (v.auth !== 'in') {
    label = '☁️ 登入同步';
    tone = 'border-ink bg-ink text-white';
  } else if (v.state.phase === 'conflict') {
    label = '⚠️ 要選擇資料';
    tone = 'border-amber-400 bg-amber-50 text-amber-800';
  } else if (v.state.phase === 'error') {
    label = '⚠️ 同步失敗';
    tone = 'border-danger/40 bg-red-50 text-danger';
  } else if (v.state.phase === 'syncing') label = '☁️ 同步中…';
  else if (v.state.dirty) label = '☁️ 等待上傳';
  else label = '☁️ 已同步';

  return (
    <>
      <button
        className={`rounded-full border px-3 py-1 text-xs transition ${tone}`}
        onClick={() => setOpen(v.auth === 'in' ? 'account' : 'login')}
        title={v.auth === 'in' ? `${v.email}・上次同步 ${timeText(v.state.syncedAt)}` : '登入後，換電腦也能拿到自己的班級資料'}
      >
        {label}
      </button>
      {open === 'login' && <LoginModal onClose={() => setOpen(null)} />}
      {open === 'account' && <AccountModal onClose={() => setOpen(null)} />}
    </>
  );
}

/** 登入：Email＋密碼，或寄驗證碼到信箱 */
export function LoginModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<'password' | 'code'>('code');
  const [step, setStep] = useState<'form' | 'code' | 'setpw'>('form');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const run = async (fn: () => Promise<{ ok: boolean; reason?: string }>, next: () => void) => {
    setBusy(true);
    setErr('');
    const r = await fn();
    setBusy(false);
    if (r.ok) next();
    else setErr(r.reason ?? '發生錯誤');
  };

  const loggedIn = () => {
    toast('登入成功，正在同步資料');
    onClose();
  };

  return (
    <Modal title={step === 'setpw' ? '設定密碼（選填）' : '登入導師工作台'} onClose={onClose}>
      {step === 'form' && (
        <>
          <div className="seg mb-4" role="tablist">
            <button aria-pressed={mode === 'code'} onClick={() => setMode('code')}>
              用 Email 驗證碼
            </button>
            <button aria-pressed={mode === 'password'} onClick={() => setMode('password')}>
              用密碼
            </button>
          </div>
          <label className="label">Email</label>
          <input className="input" type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          {mode === 'password' && (
            <>
              <label className="label mt-3">密碼</label>
              <input
                className="input"
                type="password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && run(() => signInPassword(email, pw), loggedIn)}
              />
            </>
          )}
          <p className="mt-3 text-xs text-muted">
            {mode === 'code'
              ? '第一次使用、或忘記密碼，都用驗證碼登入：我們會寄一封有 6 位數字的信給你，沒有帳號會自動建立。'
              : '還沒設過密碼的話，請先用驗證碼登入，登入後可以設定密碼。'}
          </p>
          {err && <p className="mt-3 text-sm text-danger">{err}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button className="btn" onClick={onClose}>
              取消
            </button>
            {mode === 'code' ? (
              <button className="btn-primary" disabled={busy || !email.trim()} onClick={() => run(() => sendCode(email), () => setStep('code'))}>
                {busy ? '寄送中…' : '寄驗證碼'}
              </button>
            ) : (
              <button className="btn-primary" disabled={busy || !email.trim() || !pw} onClick={() => run(() => signInPassword(email, pw), loggedIn)}>
                {busy ? '登入中…' : '登入'}
              </button>
            )}
          </div>
        </>
      )}

      {step === 'code' && (
        <>
          <p className="text-sm">
            驗證碼已寄到 <b>{email.trim()}</b>，請輸入信裡的數字。沒收到的話看一下垃圾郵件匣。
          </p>
          <input
            className="input mt-3 text-center text-2xl tracking-[0.4em] tabular-nums"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={10}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            onKeyDown={(e) => e.key === 'Enter' && run(() => verifyCode(email, code), () => setStep('setpw'))}
          />
          {err && <p className="mt-3 text-sm text-danger">{err}</p>}
          <div className="mt-5 flex justify-between gap-2">
            <button className="text-sm text-muted underline-offset-2 hover:underline" onClick={() => { setStep('form'); setCode(''); setErr(''); }}>
              ← 換一個 Email／重寄
            </button>
            <button className="btn-primary" disabled={busy || code.length < 6} onClick={() => run(() => verifyCode(email, code), () => setStep('setpw'))}>
              {busy ? '確認中…' : '登入'}
            </button>
          </div>
        </>
      )}

      {step === 'setpw' && <SetPasswordForm onDone={loggedIn} skipLabel="先不用，之後再設" />}
    </Modal>
  );
}

function SetPasswordForm({ onDone, skipLabel }: { onDone: () => void; skipLabel: string }) {
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    if (pw !== pw2) return setErr('兩次輸入的密碼不一樣');
    setBusy(true);
    setErr('');
    const r = await setPassword(pw);
    setBusy(false);
    if (!r.ok) return setErr(r.reason);
    toast('密碼已設定，下次可以直接用密碼登入');
    onDone();
  };
  return (
    <>
      <p className="text-sm text-muted">設了密碼之後，下次用 Email＋密碼就能登入，不用每次收信。至少 8 個字。</p>
      <label className="label mt-3">新密碼</label>
      <input className="input" type="password" autoFocus autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
      <label className="label mt-3">再輸入一次</label>
      <input className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
      {err && <p className="mt-3 text-sm text-danger">{err}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn" onClick={onDone}>
          {skipLabel}
        </button>
        <button className="btn-primary" disabled={busy || pw.length < 8} onClick={save}>
          {busy ? '設定中…' : '設定密碼'}
        </button>
      </div>
    </>
  );
}

/** 登入後：同步狀態、設定密碼、登出 */
export function AccountModal({ onClose }: { onClose: () => void }) {
  const v = useCloud();
  const toast = useToast();
  const [pwOpen, setPwOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const s = v.state;

  const doLogout = async (clear: boolean) => {
    setBusy(true);
    const r = await logout(clear);
    setBusy(false);
    if (!r.ok) return toast(r.reason ?? '登出失敗', 'error');
    toast(clear ? '已登出，這台電腦的資料已清除' : '已登出');
    onClose();
  };

  return (
    <Modal title="雲端同步" onClose={onClose}>
      {pwOpen ? (
        <SetPasswordForm onDone={() => setPwOpen(false)} skipLabel="取消" />
      ) : (
        <>
          <dl className="grid grid-cols-[6rem_1fr] gap-y-2 text-sm">
            <dt className="text-muted">帳號</dt>
            <dd className="font-medium">{v.email}</dd>
            <dt className="text-muted">狀態</dt>
            <dd className={s.phase === 'error' ? 'text-danger' : ''}>
              {s.phase === 'error' ? s.error : s.phase === 'syncing' ? '同步中…' : s.dirty ? '有改動等待上傳（約 5 秒）' : '已同步 ✓'}
            </dd>
            <dt className="text-muted">上次同步</dt>
            <dd>{timeText(s.syncedAt)}</dd>
          </dl>
          <p className="mt-4 rounded-xl bg-paper px-4 py-3 text-xs text-muted">
            資料會先存在這台電腦，改動後約 5 秒自動上傳。換電腦、換瀏覽器時，登入同一個帳號就會拿到同一份班級資料。
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              className="btn"
              disabled={busy || s.phase === 'syncing'}
              onClick={async () => {
                setBusy(true);
                const ok = await syncNow();
                setBusy(false);
                toast(ok ? '已同步' : '同步沒有完成，請看狀態說明', ok ? 'ok' : 'error');
              }}
            >
              立即同步
            </button>
            <button className="btn" onClick={() => setPwOpen(true)}>
              {v.hasPw ? '修改密碼' : '設定密碼'}
            </button>
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-line pt-4">
            <button className="btn" disabled={busy} onClick={() => doLogout(false)}>
              登出
            </button>
            <button className="btn-danger" disabled={busy} onClick={() => doLogout(true)} title="學校公用電腦用：登出後這台電腦不會留下學生資料">
              登出並清除這台電腦的資料
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

function SideCard({ title, side, empty }: { title: string; side: SideSummary | null; empty: string }) {
  return (
    <div className="flex-1 rounded-xl border border-line p-4 text-sm">
      <div className="mb-2 font-bold">{title}</div>
      {side && (side.classes.length || side.students) ? (
        <>
          <div>
            {side.classes.length} 個班級・{side.students} 位學生
          </div>
          <div className="mt-1 truncate text-xs text-muted">{side.classes.join('、')}</div>
          <div className="mt-1 text-xs text-muted">最後修改：{timeText(side.at)}</div>
        </>
      ) : (
        <div className="text-muted">{empty}</div>
      )}
    </div>
  );
}

/** 這台電腦和雲端的資料對不起來時，讓老師選要留哪一份 */
export function ConflictLayer() {
  const v = useCloud();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const c = v.state.conflict;
  if (!c || v.state.phase !== 'conflict') return null;

  const intro = {
    both: '這台電腦和雲端都有還沒合併的改動（可能是兩台電腦同時在用）。',
    first: '這台電腦裡已經有資料，雲端也有一份。',
    otherUser: '這台電腦裡的資料屬於另一個帳號。',
  }[c.kind];

  const choose = async (fn: () => Promise<void>, msg: string) => {
    setBusy(true);
    await fn();
    setBusy(false);
    toast(msg);
  };

  return (
    <Modal title="要用哪一份資料？" onClose={() => {}} wide>
      <p className="text-sm">{intro}只能留下一份，另一份會被取代。</p>
      <div className="mt-4 flex gap-3">
        <SideCard title="💻 這台電腦" side={c.local} empty="沒有資料" />
        <SideCard title="☁️ 雲端（你的帳號）" side={c.cloud} empty="雲端還沒有資料" />
      </div>
      <p className="mt-4 text-xs text-muted">
        不確定的話，先按「下載這台電腦的備份」留一份，之後還可以從設定頁還原。
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <button
          className="btn"
          disabled={busy}
          onClick={async () => {
            const r = await exportBackup();
            if (r === 'saved') toast('備份檔已下載');
          }}
        >
          💾 下載這台電腦的備份
        </button>
        <div className="flex gap-2">
          <button className="btn" disabled={busy} onClick={() => choose(resolveUseLocal, '已用這台電腦的資料更新雲端')}>
            用這台電腦的（上傳）
          </button>
          <button className="btn-primary" disabled={busy} onClick={() => choose(resolveUseCloud, '已換成雲端的資料')}>
            {c.cloud ? '用雲端的（取代這台電腦）' : '清空這台電腦，從頭開始'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
