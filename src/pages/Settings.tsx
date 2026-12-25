import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { classOptions, db, deleteClass, DEFAULT_OPTIONS, type ClassInfo, type ClassOptions, type PointReason } from '../db';
import { createDemoClass } from '../lib/demo';
import { fieldOptions, LEDGERS } from '../lib/ledgers';
import { ClassForm, defaultClassDraft, type ClassDraft } from '../components/ClassForm';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { clearAllData, exportBackup, importBackup } from '../lib/backup';
import { useBackupStatus } from '../lib/backupStatus';
import { useCloud } from '../lib/sync';
import { CloudButton } from '../components/Cloud';
import { NAV, type PageKey } from '../nav';
import { LOCKED, useNavPrefs } from '../lib/navPrefs';

export function Settings({ cls, onSwitchClass }: { cls: ClassInfo; onSwitchClass: (id: number | null) => void }) {
  const toast = useToast();
  const cloud = useCloud();
  const classes = useLiveQuery(() => db.classes.toArray()) ?? [];
  const counts = useLiveQuery(async () => {
    const out: Record<number, number> = {};
    for (const c of await db.classes.toArray()) out[c.id!] = await db.students.where('classId').equals(c.id!).count();
    return out;
  }) ?? {};

  const toDraft = (c: ClassInfo): ClassDraft => {
    const { id, createdAt, ...d } = c;
    return d;
  };
  const [draft, setDraft] = useState<ClassDraft>(toDraft(cls));
  useEffect(() => setDraft(toDraft(cls)), [cls]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(cls));

  const [newClass, setNewClass] = useState<ClassDraft | null>(null);
  const [danger, setDanger] = useState<null | { kind: 'deleteClass' | 'restore' | 'clear'; file?: File; text?: string }>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const backup = useBackupStatus();
  const [pasteText, setPasteText] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const opts = classOptions(cls);
  const saveOpts = (patch: Partial<ClassOptions>) => db.classes.update(cls.id!, { options: { ...opts, ...patch } });

  const saveClass = async () => {
    await db.classes.update(cls.id!, { ...draft, name: draft.name.trim() });
    toast('班級資料已儲存');
  };

  const runDanger = async () => {
    if (!danger) return;
    try {
      if (danger.kind === 'deleteClass') {
        await deleteClass(cls.id!);
        const other = classes.find((c) => c.id !== cls.id);
        onSwitchClass(other?.id ?? null);
        toast(`已刪除 ${cls.name}`);
      } else if (danger.kind === 'restore' && (danger.file || danger.text)) {
        const r = await importBackup(danger.file ?? danger.text!);
        setPasteOpen(false);
        setPasteText('');
        const first = await db.classes.toCollection().first();
        onSwitchClass(first?.id ?? null);
        toast(`已還原 ${r.classes} 個班級、${r.students} 位學生`);
      } else if (danger.kind === 'clear') {
        await clearAllData();
        onSwitchClass(null);
      }
    } catch (e) {
      toast((e as Error).message, 'error');
    }
    setDanger(null);
    setConfirmText('');
  };

  const dangerInfo = danger && {
    deleteClass: {
      title: `刪除 ${cls.name}？`,
      body: `這個班級的 ${counts[cls.id!] ?? 0} 位學生和所有紀錄都會刪除。`,
      word: cls.name,
    },
    restore: { title: '從備份還原？', body: `${danger.file ? `「${danger.file.name}」` : "貼上的備份"}會完全取代目前所有班級的資料。`, word: '還原' },
    clear: { title: '清除所有資料？', body: '所有班級、學生、紀錄都會從這台電腦刪除。', word: '清除' },
  }[danger.kind];

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="page-title">設定與資料</h1>

      <section className="card">
        <h2 className="mb-4 font-bold">目前班級</h2>
        <ClassForm value={draft} onChange={setDraft} />
        <div className="mt-5 flex justify-end">
          <button className="btn-primary" disabled={!dirty || !draft.name.trim()} onClick={saveClass}>
            儲存變更
          </button>
        </div>
      </section>

      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">我的班級</h2>
          <div className="flex gap-2">
            <button
              className="btn"
              title="建立一個 28 人的示範班級，可以先試玩各項功能"
              onClick={async () => {
                const id = await createDemoClass();
                onSwitchClass(id);
                toast('已建立示範班級');
              }}
            >
              載入示範班級
            </button>
            <button className="btn" onClick={() => setNewClass(defaultClassDraft())}>
              ＋ 新增班級
            </button>
          </div>
        </div>
        <ul className="divide-y divide-line">
          {classes.map((c) => (
            <li key={c.id} className="flex items-center justify-between py-2.5 text-sm">
              <span>
                <span className="font-medium">{c.name}</span>
                <span className="ml-2 text-muted">
                  {c.level}・{c.schoolYear} {c.semester}・{counts[c.id!] ?? 0} 人
                </span>
              </span>
              {c.id === cls.id ? (
                <span className="text-xs text-muted">使用中</span>
              ) : (
                <button className="text-xs underline-offset-2 hover:underline" onClick={() => onSwitchClass(c.id!)}>
                  切換
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <NavCustomizer />

      <section className="card">
        <h2 className="mb-1 font-bold">選項範本</h2>
        <p className="mb-4 text-sm text-muted">新增或編輯學生時可以直接點選。只影響「{cls.name}」，已經填在學生身上的不會被改掉。</p>
        <div className="space-y-4">
          <OptionList label="幹部職務" items={opts.roles} onChange={(roles) => saveOpts({ roles })} />
          <OptionList label="學生標籤" hint="「需要關注」會出現在首頁的關注名單" items={opts.tags} onChange={(tags) => saveOpts({ tags })} />
          <OptionList label="作業科目" items={opts.subjects} onChange={(subjects) => saveOpts({ subjects })} />
          <OptionList label="違紀類型" items={opts.violationTypes} onChange={(violationTypes) => saveOpts({ violationTypes })} />
          <p className="text-sm text-muted">加印章、扣分、獎勵項目和全班目標，改到「榮譽榜 → ⭐ 榮譽集點 → ⚙ 規則設定」設定。</p>
        </div>
        <div className="mt-4 text-right">
          <button
            className="text-xs text-muted underline-offset-2 hover:underline"
            onClick={async () => {
              await db.classes.update(cls.id!, { options: structuredClone(DEFAULT_OPTIONS) as ClassOptions });
              toast('已恢復預設選項');
            }}
          >
            恢復預設
          </button>
        </div>
      </section>

      <section className="card">
        <h2 className="mb-1 font-bold">台帳分類選項</h2>
        <p className="mb-4 text-sm text-muted">各種台帳裡可以點選的分類。改了之後，舊紀錄的分類不會被改掉。</p>
        <div className="space-y-5">
          {Object.values(LEDGERS).map((cfg) => {
            const selects = cfg.fields.filter((f) => f.type === 'select');
            if (!selects.length) return null;
            return (
              <div key={cfg.module} className="space-y-3 border-t border-line pt-4 first:border-0 first:pt-0">
                <div className="text-sm font-bold">{cfg.module === 'parents' ? '家校溝通' : cfg.title}</div>
                {selects.map((f) => (
                  <OptionList
                    key={f.key}
                    label={f.label}
                    items={fieldOptions(cls, cfg.module, f)}
                    onChange={(items) =>
                      saveOpts({
                        ledgerOptions: {
                          ...opts.ledgerOptions,
                          [cfg.module]: { ...opts.ledgerOptions?.[cfg.module], [f.key]: items },
                        },
                      })
                    }
                  />
                ))}
              </div>
            );
          })}
        </div>
      </section>

      {cloud.enabled && (
        <section className="card">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="mb-1 font-bold">雲端同步</h2>
              <p className="text-sm text-muted">
                {cloud.auth === 'in'
                  ? `已登入 ${cloud.email}。改動會自動上傳，換電腦登入同一個帳號就能接著用。`
                  : '登入後資料會自動存到雲端，換電腦、換瀏覽器都能拿到自己的班級資料。'}
              </p>
            </div>
            <CloudButton />
          </div>
        </section>
      )}

      <section className="card">
        <h2 className="mb-1 font-bold">備份與還原</h2>
        <p className="mb-4 text-sm text-muted">
          {cloud.auth === 'in'
            ? '已經有雲端同步，備份檔可以當作額外的保險，例如學期結束時留一份。'
            : '資料只存在這台電腦的瀏覽器。清除瀏覽器資料、換電腦之前，一定要先備份。建議每週五備份一次。'}
        </p>
        {backup && (
          <p className={`mb-4 text-sm ${backup.due ? 'font-medium text-amber-700' : 'text-muted'}`}>
            {backup.last
              ? `上次備份：${new Date(backup.last).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })}（${backup.days ? `${backup.days} 天前` : '今天'}）`
              : '這台電腦還沒備份過'}
            {backup.due && '・該備份囉 💾'}
          </p>
        )}
        <div className="flex gap-2">
          <button
            className="btn-brand"
            onClick={async () => {
              const r = await exportBackup();
              if (r === 'saved') toast('備份檔已下載');
              else if (r === 'declined') toast('已取消下載', 'error');
            }}
          >
            下載備份檔
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            從備份檔還原
          </button>
          <button className="btn" onClick={() => setPasteOpen(true)}>
            貼上備份文字還原
          </button>
        </div>
        {pasteOpen && (
          <div className="mt-4 space-y-2">
            <p className="text-sm text-muted">把之前用「複製全部」保存的備份文字整段貼進來：</p>
            <textarea
              id="paste-backup"
              className="input h-32 font-mono text-xs"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder='{"format":"teacher-workbench-backup", …'
            />
            <div className="flex justify-end gap-2">
              <button
                className="btn"
                onClick={() => {
                  setPasteOpen(false);
                  setPasteText('');
                }}
              >
                取消
              </button>
              <button className="btn-danger" disabled={!pasteText.trim()} onClick={() => setDanger({ kind: 'restore', text: pasteText })}>
                用這份備份還原…
              </button>
            </div>
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          accept=".json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setDanger({ kind: 'restore', file: f });
            e.target.value = '';
          }}
        />
      </section>

      <section className="card border-danger/30">
        <h2 className="mb-3 font-bold text-danger">危險區域</h2>
        <div className="flex gap-2">
          <button className="btn-danger" onClick={() => setDanger({ kind: 'deleteClass' })}>
            刪除這個班級
          </button>
          <button className="btn-danger" onClick={() => setDanger({ kind: 'clear' })}>
            清除所有資料
          </button>
        </div>
      </section>

      {newClass && (
        <Modal
          title="新增班級"
          onClose={() => setNewClass(null)}
          footer={
            <>
              <button className="btn" onClick={() => setNewClass(null)}>
                取消
              </button>
              <button
                className="btn-primary"
                disabled={!newClass.name.trim()}
                onClick={async () => {
                  const id = await db.classes.add({ ...newClass, name: newClass.name.trim(), createdAt: Date.now() });
                  setNewClass(null);
                  onSwitchClass(id);
                  toast(`已建立並切換到 ${newClass.name}`);
                }}
              >
                建立
              </button>
            </>
          }
        >
          <ClassForm value={newClass} onChange={setNewClass} />
        </Modal>
      )}

      {danger && dangerInfo && (
        <Modal
          title={dangerInfo.title}
          onClose={() => {
            setDanger(null);
            setConfirmText('');
          }}
          footer={
            <>
              <button className="btn" onClick={() => setDanger(null)}>
                取消
              </button>
              <button className="btn-danger" disabled={confirmText.trim() !== dangerInfo.word} onClick={runDanger}>
                確定
              </button>
            </>
          }
        >
          <p className="text-sm">{dangerInfo.body}這個動作無法復原。</p>
          <label className="label mt-4">
            請輸入「<b className="text-ink">{dangerInfo.word}</b>」確認
          </label>
          <input className="input" autoFocus value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
        </Modal>
      )}
    </div>
  );
}

/** 選單顯示（v0.14.1）：勾選要顯示的功能，⭐ 常用的放到最上面；只存在這台電腦 */
function NavCustomizer() {
  const [p, save] = useNavPrefs();
  const hidden = new Set(p.hidden);
  const fav = new Set(p.fav);
  const toggleShow = (k: PageKey) =>
    save(hidden.has(k) ? { ...p, hidden: p.hidden.filter((x) => x !== k) } : { hidden: [...p.hidden, k], fav: p.fav.filter((x) => x !== k) });
  const toggleFav = (k: PageKey) =>
    save(fav.has(k) ? { ...p, fav: p.fav.filter((x) => x !== k) } : { hidden: p.hidden.filter((x) => x !== k), fav: [...p.fav, k] });
  const changed = p.hidden.length > 0 || p.fav.length > 0;
  return (
    <section className="card">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="font-bold">選單顯示</h2>
        <button className="text-sm text-muted underline-offset-2 hover:underline disabled:opacity-40" disabled={!changed} onClick={() => save({ hidden: [], fav: [] })}>
          恢復預設
        </button>
      </div>
      <p className="mb-4 text-xs text-muted">
        取消勾選＝從左邊選單藏起來（資料不會刪掉，勾回來就看得到）；按 ⭐ 會放到最上面的「常用」。這個設定只存在這台電腦，學校和家裡可以設得不一樣。
      </p>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {NAV.filter((g) => g.group).map((g) => (
          <div key={g.group}>
            <div className="mb-1 text-xs text-muted">{g.group}</div>
            {g.items.map((it) => {
              const locked = LOCKED.includes(it.key);
              const shown = !hidden.has(it.key);
              return (
                <div key={it.key} className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-paper">
                  <label className={`flex flex-1 cursor-pointer items-center gap-2 text-sm ${shown ? '' : 'text-muted line-through'}`}>
                    <input type="checkbox" checked={shown} disabled={locked} onChange={() => toggleShow(it.key)} />
                    {it.label}
                  </label>
                  <button
                    className={`text-base transition ${fav.has(it.key) ? '' : 'opacity-25 grayscale hover:opacity-60'}`}
                    onClick={() => toggleFav(it.key)}
                    title={fav.has(it.key) ? '從常用移除' : '加到常用'}
                    aria-label={fav.has(it.key) ? `把${it.label}從常用移除` : `把${it.label}加到常用`}
                  >
                    ⭐
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {p.fav.length > 1 && (
        <p className="mt-3 text-xs text-muted">常用的順序：{p.fav.map((k) => NAV.flatMap((g) => g.items).find((i) => i.key === k)?.label).filter(Boolean).join(' → ')}（照加入的先後）</p>
      )}
    </section>
  );
}

function PointReasonEditor({ items, onChange }: { items: PointReason[]; onChange: (v: PointReason[]) => void }) {
  const [label, setLabel] = useState('');
  const [delta, setDelta] = useState(1);
  const add = () => {
    if (!label.trim() || !delta) return;
    onChange([...items, { label: label.trim(), delta }]);
    setLabel('');
    setDelta(1);
  };
  return (
    <div>
      <div className="label">常用積分原因</div>
      <div className="flex flex-wrap items-center gap-1.5">
        {items.map((r, i) => (
          <span
            key={i}
            className={`chip gap-1 border py-1 pl-3 pr-1.5 text-sm ${r.delta > 0 ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-red-300 bg-red-50 text-red-700'}`}
          >
            {r.label} {r.delta > 0 ? `+${r.delta}` : r.delta}
            <button className="opacity-60 hover:opacity-100" aria-label={`移除 ${r.label}`} onClick={() => onChange(items.filter((_, j) => j !== i))}>
              ×
            </button>
          </span>
        ))}
        <input className="input w-28 py-1 text-xs" placeholder="＋原因" value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <input
          className="input w-16 py-1 text-xs"
          type="number"
          value={delta}
          onChange={(e) => setDelta(Number(e.target.value))}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          aria-label="分數（負數為扣分）"
        />
        <button className="btn py-1 text-xs" disabled={!label.trim() || !delta} onClick={add}>
          新增
        </button>
      </div>
    </div>
  );
}

function OptionList({ label, hint, items, onChange }: { label: string; hint?: string; items: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState('');
  const add = () => {
    const parts = text
      .split(/[、,，\n]+/)
      .map((t) => t.trim())
      .filter((t) => t && !items.includes(t));
    if (parts.length) onChange([...items, ...parts]);
    setText('');
  };
  return (
    <div>
      <div className="label">
        {label}
        {hint && <span className="ml-2 text-muted/70">{hint}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {items.map((t) => (
          <span key={t} className="chip gap-1 border border-line bg-paper py-1 pl-3 pr-1.5 text-sm">
            {t}
            <button className="text-muted hover:text-danger" aria-label={`移除 ${t}`} onClick={() => onChange(items.filter((x) => x !== t))}>
              ×
            </button>
          </span>
        ))}
        <input
          className="input w-36 py-1 text-xs"
          placeholder="＋新增（Enter）"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          onBlur={() => text.trim() && add()}
        />
      </div>
    </div>
  );
}
