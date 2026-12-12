import { useRef, useState } from 'react';
import { LoginModal } from '../components/Cloud';
import { useCloud } from '../lib/sync';
import { db } from '../db';
import { ClassForm, useClassDraft } from '../components/ClassForm';
import { importBackup } from '../lib/backup';
import { useToast } from '../components/Toast';
import { createDemoClass } from '../lib/demo';

/** 第一次打開、還沒有任何班級時顯示 */
export function Onboarding({ onCreated }: { onCreated: (id: number) => void }) {
  const [draft, setDraft] = useClassDraft();
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const cloud = useCloud();
  const [loginOpen, setLoginOpen] = useState(false);

  const create = async () => {
    const id = await db.classes.add({ ...draft, name: draft.name.trim(), createdAt: Date.now() });
    onCreated(id);
  };

  const restore = async (file?: File) => {
    if (!file) return;
    try {
      const r = await importBackup(file);
      const first = await db.classes.toCollection().first();
      toast(`已還原 ${r.classes} 個班級、${r.students} 位學生`);
      if (first?.id) onCreated(first.id);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-lg">
        <div className="mb-1 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-xl font-black">導</div>
          <h1 className="text-2xl font-bold">歡迎使用導師工作台</h1>
        </div>
        {cloud.enabled ? (
          <div className="mb-6 flex items-center justify-between gap-3 rounded-xl bg-paper px-4 py-3 text-sm">
            <span className="text-muted">
              {cloud.auth === 'in' && cloud.state.phase === 'syncing'
                ? '正在從雲端取回你的資料…'
                : cloud.auth === 'in' ? `已登入 ${cloud.email}，雲端還沒有班級資料，先建立一個吧。` : '已經在別台電腦用過？登入就能拿回你的班級資料。'}
            </span>
            {cloud.auth !== 'in' && (
              <button className="btn-primary shrink-0" onClick={() => setLoginOpen(true)}>
                ☁️ 登入
              </button>
            )}
          </div>
        ) : (
          <p className="mb-6 text-sm text-muted">先建立你帶的班級。所有資料只存在這台電腦，不會上傳到任何地方。</p>
        )}
        <ClassForm value={draft} onChange={setDraft} />
        <div className="mt-6 flex items-center justify-between">
          <div className="flex gap-4 text-sm text-muted">
            <button className="underline-offset-2 hover:underline" onClick={async () => onCreated(await createDemoClass())}>
              先用示範班級試玩
            </button>
            <button className="underline-offset-2 hover:underline" onClick={() => fileRef.current?.click()}>
              從備份檔還原
            </button>
          </div>
          <button className="btn-primary" disabled={!draft.name.trim()} onClick={create}>
            建立班級
          </button>
        </div>
        <input ref={fileRef} type="file" accept=".json" hidden onChange={(e) => restore(e.target.files?.[0])} />
      </div>
      {loginOpen && <LoginModal onClose={() => setLoginOpen(false)} />}
    </div>
  );
}
