// 雲端同步的畫面：登入頁、右上角帳號按鈕、帳號視窗、衝突視窗
// v0.6.1：網頁版一定要登入才能用（App.tsx 把沒登入的人擋在登入頁）
import { useState, type ReactNode } from 'react';
import { Modal } from './Modal';
import { useToast } from './Toast';
import { sendCode, setPassword, signInPassword, verifyCode } from '../lib/cloud';
import { logout, resolveUseCloud, resolveUseLocal, syncNow, useCloud, type SideSummary } from '../lib/sync';
import { exportBackup } from '../lib/backup';

const timeText = (t: number | null) =>
  t ? new Date(t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '—';

/** 右上角：同步狀態，點了開帳號視窗 */
export function CloudButton() {
  const v = useCloud();
  const [open, setOpen] = useState(false);
  if (!v.enabled || v.auth !== 'in') return null;

  let label: string;
  let tone = 'border-line bg-card';
  if (v.state.phase === 'conflict') {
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
      <button className={`rounded-full border px-3 py-1 text-xs transition ${tone}`} onClick={() => setOpen(true)} title={`${v.email}・上次同步 ${timeText(v.state.syncedAt)}`}>
        {label}
      </button>
      {open && <AccountModal onClose={() => setOpen(false)} />}
    </>
  );
}

/** 整頁的外框：登入頁、載入中都用這個 */
export function GateShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-md">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-xl font-black">導</div>
          <h1 className="text-2xl font-bold">導師工作台</h1>
        </div>
        {children}
      </div>
    </div>
  );
}

/** 載入中／連不上 */
export function GateMessage({ text, retry }: { text: string; retry?: boolean }) {
  return (
    <GateShell>
      <p className="text-sm text-muted">{text}</p>
      {retry && (
        <button className="btn-primary mt-4" onClick={() => location.reload()}>
          重新整理
        </button>
      )}
    </GateShell>
  );
}

/**
 * 登入頁：Email 驗證碼或密碼。
 * onHold：用驗證碼登入成功後還要問「要不要設密碼」，這段期間請 App 不要切走（hold=true）。
 */
export function LoginPage({ onHold }: { onHold: (hold: boolean) => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<'password' | 'code'>('code');
  const [step, setStep] = useState<'form' | 'code' | 'setpw'>('form');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const run = async (fn: () => Promise<{ ok: boolean; reason?: string }>, next: () => void, fail?: () => void) => {
    setBusy(true);
    setErr('');
    const r = await fn();
    setBusy(false);
    if (r.ok) next();
    else {
      fail?.();
      setErr(r.reason ?? '發生錯誤');
    }
  };

  const loggedIn = () => {
    toast('登入成功');
    onHold(false);
  };
  const submitCode = () => {
    onHold(true); // 要在登入「之前」先說好，不然一登入 App 就會把這頁換掉
    run(() => verifyCode(email, code), () => setStep('setpw'), () => onHold(false));
  };

  return (
    <GateShell>
      {step === 'form' && (
        <>
          <p className="mb-4 text-sm text-muted">登入後，班級資料會存在你的雲端帳號，換電腦、換瀏覽器登入都拿得到。</p>
          <div className="seg mb-4" role="tablist">
            <button aria-pressed={mode === 'code'} onClick={() => setMode('code')}>
              用 Email 驗證碼
            </button>
            <button aria-pressed={mode === 'password'} onClick={() => setMode('password')}>
              用密碼
            </button>
          </div>
          <label className="label">Email</label>
          <input
            className="input"
            type="email"
            autoFocus
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && mode === 'code' && email.trim() && run(() => sendCode(email), () => setStep('code'))}
            placeholder="you@example.com"
          />
          {mode === 'password' && (
            <>
              <label className="label mt-3">密碼</label>
              <input
                className="input"
                type="password"
                autoComplete="current-password"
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
          <div className="mt-5 flex justify-end">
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
            onKeyDown={(e) => e.key === 'Enter' && code.length >= 6 && submitCode()}
          />
          {err && <p className="mt-3 text-sm text-danger">{err}</p>}
          <div className="mt-5 flex justify-between gap-2">
            <button
              className="text-sm text-muted underline-offset-2 hover:underline"
              onClick={() => {
                setStep('form');
                setCode('');
                setErr('');
              }}
            >
              ← 換一個 Email／重寄
            </button>
            <button className="btn-primary" disabled={busy || code.length < 6} onClick={submitCode}>
              {busy ? '確認中…' : '登入'}
            </button>
          </div>
        </>
      )}

      {step === 'setpw' && (
        <>
          <h2 className="mb-2 font-bold">設定密碼（選填）</h2>
          <SetPasswordForm onDone={loggedIn} skipLabel="先不用，之後再設" />
        </>
      )}
    </GateShell>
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
  const [blocked, setBlocked] = useState<null | { reason: string; canForce: boolean }>(null);
  const s = v.state;

  const doLogout = async (force = false) => {
    setBusy(true);
    const r = await logout(force);
    setBusy(false);
    if (!r.ok) return setBlocked({ reason: r.reason ?? '登出失敗', canForce: !!r.canForce });
    toast('已登出，這台電腦不會留下班級資料');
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
          <div className="mt-5 border-t border-line pt-4">
            {blocked && (
              <div className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-danger">
                <p>{blocked.reason}，所以先不登出，以免改動不見。</p>
                {blocked.canForce && (
                  <button
                    className="mt-2 text-xs underline underline-offset-2"
                    disabled={busy}
                    onClick={() => confirm('還沒上傳的改動會不見，確定要登出嗎？') && doLogout(true)}
                  >
                    仍然登出（放棄還沒上傳的改動）
                  </button>
                )}
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted">登出時會先把改動傳到雲端，再清掉這台電腦裡的資料。</p>
              <button className="btn shrink-0" disabled={busy} onClick={() => doLogout()}>
                {busy ? '上傳中…' : '登出'}
              </button>
            </div>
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
    unowned: '這台電腦裡有登入之前留下的班級資料（不確定是誰的）。是你的就上傳到你的帳號；不是的話就清掉，從頭開始。',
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
