// 新年新希望（v0.15.3）：老師總覽＋輪流填寫（小朋友自己打）＋許願牆投影＋時光膠囊＋列印
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo, type Student } from '../db';
import { Empty } from '../components/ui';
import { useToast } from '../components/Toast';
import { shortDate, todayStr } from '../lib/date';
import { aiAvailable } from '../lib/ai';
import { sfx } from '../lib/sfx';
import { FireworksCanvas, type FireworksHandle } from '../fx/Fireworks';
import {
  CATS,
  catOf,
  concretize,
  currentWishYear,
  daysUntil,
  loadWishes,
  MAX_WISHES,
  printCards,
  toggleDone,
  updateWishes,
  wishId,
  type Wish,
  type WishBook,
  type WishCat,
} from '../lib/wishes';

type Filter = 'all' | 'todo' | 'done';

export function Wishes({ cls }: { cls: ClassInfo }) {
  const toast = useToast();
  const [year, setYear] = useState(currentWishYear);
  const data = useLiveQuery(() => loadWishes(cls, year), [cls.id, year]);
  const students = useLiveQuery(() => db.students.where('classId').equals(cls.id!).sortBy('seatNo'), [cls.id]);
  const [mode, setMode] = useState<null | 'kiosk' | 'wall'>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [busy, setBusy] = useState<string | null>(null);
  if (!data || !students) return null;
  const book = data.book;

  const byStudent = new Map<number, Wish[]>();
  for (const w of book.wishes) byStudent.set(w.studentId, [...(byStudent.get(w.studentId) ?? []), w]);
  const hasWish = (sid: number) => !!byStudent.get(sid)?.some((w) => w.text.trim());
  const wrote = students.filter((s) => hasWish(s.id!)).length;
  const doneCount = book.wishes.filter((w) => w.done).length;
  const left = daysUntil(book.openDate);
  const names = students.map((s) => s.name);

  const patch = (fn: (b: WishBook) => WishBook) => updateWishes(cls, year, fn);
  const setWish = (id: string, p: Partial<Wish>) => patch((b) => ({ ...b, wishes: b.wishes.map((w) => (w.id === id ? { ...w, ...p } : w)) }));
  const removeWish = async (w: Wish) => {
    if (w.pointId) await db.points.delete(w.pointId).catch(() => {});
    await patch((b) => ({ ...b, wishes: b.wishes.filter((x) => x.id !== w.id) }));
  };
  const addWish = (sid: number) =>
    patch((b) => ({ ...b, wishes: [...b.wishes, { id: wishId(), studentId: sid, cat: 'study', text: '', createdAt: Date.now() }] }));

  const runAI = async (list: Wish[], key: string) => {
    const items = list.filter((w) => w.text.trim());
    if (!items.length) return toast('沒有可以改寫的願望', 'error');
    setBusy(key);
    const r = await concretize(items.map((w) => ({ text: w.text, cat: w.cat })), names);
    setBusy(null);
    if (!r.ok) return toast(r.reason, 'error');
    const map = new Map(items.map((w, i) => [w.id, r.texts[i]]));
    await patch((b) => ({
      ...b,
      wishes: b.wishes.map((w) => (map.has(w.id) && map.get(w.id) !== w.text ? { ...w, original: w.original ?? w.text, text: map.get(w.id)! } : w)),
    }));
    toast(`AI 改好了 ${items.length} 個願望，原句都留著，可以按「↩ 原句」換回來`);
  };

  const print = () => {
    const cards = students.filter((s) => byStudent.get(s.id!)?.length).map((s) => ({ seat: s.seatNo, name: s.name, wishes: byStudent.get(s.id!)!.filter((w) => w.text.trim()) }));
    if (!cards.length) return toast('還沒有人寫願望', 'error');
    if (!printCards(year, cards, cls.name)) toast('瀏覽器擋住了新視窗，請允許這個網站開啟彈出視窗', 'error');
  };

  const shown = students.filter((s) => {
    const ws = byStudent.get(s.id!) ?? [];
    return filter === 'all' ? true : filter === 'todo' ? !hasWish(s.id!) : ws.some((w) => w.done);
  });
  const notConcrete = book.wishes.filter((w) => w.text.trim() && !w.original);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">✨ {year} 新年新希望</h1>
          <p className="page-sub">
            每個小朋友寫 1～{MAX_WISHES} 個願望，投影成許願牆；到了開箱日一起打開時光膠囊，看看做到了幾個。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => setMode('kiosk')} disabled={!students.length}>
            🧒 輪流填寫
          </button>
          <button className="btn" onClick={() => setMode('wall')} disabled={!book.wishes.length}>
            🌟 投影許願牆
          </button>
          <button className="btn" onClick={print}>
            🖨 列印卡片
          </button>
        </div>
      </div>

      {!students.length ? (
        <Empty>還沒有學生，先到「班級名單」新增。</Empty>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="已經寫了" value={`${wrote} / ${students.length} 人`} />
            <Stat label="願望" value={`${book.wishes.filter((w) => w.text.trim()).length} 個`} />
            <Stat label="做到了" value={`${doneCount} 個`} />
            <div className="card py-3">
              <div className="text-xs text-muted">⏳ 時光膠囊開箱日</div>
              <input
                type="date"
                className="mt-1 w-full bg-transparent text-lg font-bold outline-none"
                value={book.openDate}
                onChange={(e) => e.target.value && patch((b) => ({ ...b, openDate: e.target.value }))}
              />
              <div className="text-xs text-muted">{left > 0 ? `還有 ${left} 天` : left === 0 ? '就是今天！' : '已經可以開箱了'}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'todo', 'done'] as Filter[]).map((f) => (
              <button key={f} className="filter-btn" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f === 'all' ? '全部' : f === 'todo' ? `還沒寫（${students.length - wrote}）` : '有做到的'}
              </button>
            ))}
            <label className="ml-2 flex cursor-pointer items-center gap-1.5 text-sm text-muted">
              <input type="checkbox" checked={book.rewardPoint} onChange={(e) => patch((b) => ({ ...b, rewardPoint: e.target.checked }))} />
              打勾「做到了」同時加 1 點榮譽點數
            </label>
            <div className="ml-auto flex items-center gap-2">
              {aiAvailable() ? (
                <button className="btn" disabled={!!busy || !notConcrete.length} onClick={() => runAI(notConcrete, 'all')} title="把還沒改過的願望一次改成具體的小目標">
                  {busy === 'all' ? '🤖 改寫中…' : `🤖 全部變具體（${notConcrete.length}）`}
                </button>
              ) : (
                <span className="text-xs text-muted">登入雲端後可以用 AI 把願望變具體</span>
              )}
              <select className="input w-auto py-1 text-sm" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="年度">
                {[currentWishYear() - 1, currentWishYear(), currentWishYear() + 1].map((y) => (
                  <option key={y} value={y}>
                    {y} 年
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            {shown.map((s) => (
              <StudentWishes
                key={s.id}
                student={s}
                wishes={byStudent.get(s.id!) ?? []}
                busy={busy}
                ai={aiAvailable()}
                onAdd={() => addWish(s.id!)}
                onChange={setWish}
                onRemove={removeWish}
                onDone={(w) => toggleDone(cls, year, w)}
                onAI={(ws) => runAI(ws, `s${s.id}`)}
              />
            ))}
          </div>
        </>
      )}

      {mode === 'kiosk' && (
        <FullScreen onClose={() => setMode(null)} dark>
          <Kiosk cls={cls} year={year} students={students} byStudent={byStudent} />
        </FullScreen>
      )}
      {mode === 'wall' && (
        <FullScreen onClose={() => setMode(null)} dark>
          <Wall year={year} book={book} students={students} byStudent={byStudent} />
        </FullScreen>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card py-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
    </div>
  );
}

/* ---------------- 老師總覽：一個學生一張卡 ---------------- */

function StudentWishes(p: {
  student: Student;
  wishes: Wish[];
  busy: string | null;
  ai: boolean;
  onAdd: () => void;
  onChange: (id: string, patch: Partial<Wish>) => void;
  onRemove: (w: Wish) => void;
  onDone: (w: Wish) => void;
  onAI: (ws: Wish[]) => void;
}) {
  const { student: s, wishes } = p;
  return (
    <div className="card space-y-2">
      <div className="flex items-center gap-2">
        <span className="font-bold">
          {s.seatNo} 號 {s.name}
        </span>
        {!wishes.length && <span className="chip bg-paper text-muted">還沒寫</span>}
        <div className="ml-auto flex gap-1">
          {p.ai && wishes.some((w) => w.text.trim()) && (
            <button className="btn px-2 py-1 text-xs" disabled={!!p.busy} onClick={() => p.onAI(wishes)}>
              {p.busy === `s${s.id}` ? '改寫中…' : '🤖 變具體'}
            </button>
          )}
          {wishes.length < MAX_WISHES && (
            <button className="btn px-2 py-1 text-xs" onClick={p.onAdd}>
              ＋ 願望
            </button>
          )}
        </div>
      </div>
      {wishes.map((w) => (
        <WishRow key={w.id} w={w} onChange={(x) => p.onChange(w.id, x)} onRemove={() => p.onRemove(w)} onDone={() => p.onDone(w)} />
      ))}
    </div>
  );
}

function WishRow({ w, onChange, onRemove, onDone }: { w: Wish; onChange: (p: Partial<Wish>) => void; onRemove: () => void; onDone: () => void }) {
  const [text, setText] = useState(w.text);
  useEffect(() => setText(w.text), [w.text]);
  const commit = () => text !== w.text && onChange({ text: text.trim() });
  return (
    <div className={`rounded-xl border px-3 py-2 ${w.done ? 'border-emerald-300 bg-emerald-50' : 'border-line'}`}>
      <div className="flex items-center gap-2">
        <select className="rounded-md bg-paper px-1 py-0.5 text-xs outline-none" value={w.cat} onChange={(e) => onChange({ cat: e.target.value as WishCat })} aria-label="分類">
          {CATS.map((c) => (
            <option key={c.v} value={c.v}>
              {c.icon} {c.label}
            </option>
          ))}
        </select>
        <input
          className="min-w-0 flex-1 bg-transparent outline-none"
          value={text}
          placeholder="寫下願望…"
          maxLength={60}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && (e.target as HTMLInputElement).blur()}
        />
        <button
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${w.done ? 'bg-emerald-600 text-white' : 'border border-line text-muted hover:border-emerald-400'}`}
          onClick={onDone}
          disabled={!w.text.trim()}
          title={w.done ? `${shortDate(w.done)} 做到了，再按一下取消` : '做到了就打勾'}
        >
          {w.done ? '✓ 做到了' : '做到了？'}
        </button>
        <button className="shrink-0 text-muted hover:text-red-600" onClick={onRemove} title="刪除這個願望" aria-label="刪除">
          ✕
        </button>
      </div>
      {w.original && (
        <div className="mt-1 flex items-center gap-2 text-xs text-muted">
          <span className="truncate">原本寫：{w.original}</span>
          <button className="shrink-0 underline hover:text-ink" onClick={() => onChange({ text: w.original!, original: undefined })}>
            ↩ 原句
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- 全螢幕外框（深色夜空） ---------------- */

function FullScreen({ onClose, dark, children }: { onClose: () => void; dark?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.requestFullscreen?.().catch(() => {});
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const onFs = () => !document.fullscreenElement && onClose();
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);
  return (
    <div
      ref={ref}
      className="fixed inset-0 z-50 flex flex-col overflow-auto"
      style={dark ? { background: 'radial-gradient(ellipse at 50% 120%, #3b2a6b 0%, #161a46 45%, #070a1f 100%)' } : undefined}
    >
      <Stars />
      <button className="btn fixed right-5 top-5 z-30" onClick={onClose}>
        ✕ 關閉（Esc）
      </button>
      <div className="relative z-10 flex flex-1 flex-col">{children}</div>
    </div>
  );
}

function Stars() {
  const stars = useMemo(() => Array.from({ length: 70 }, () => ({ x: Math.random() * 100, y: Math.random() * 100, s: Math.random() < 0.15 ? 3 : 1.5, d: Math.random() * 3 })), []);
  return (
    <div className="pointer-events-none fixed inset-0" aria-hidden>
      {stars.map((s, i) => (
        <span key={i} className="bulb absolute rounded-full bg-white" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, animationDelay: `${s.d}s` }} />
      ))}
    </div>
  );
}

/* ---------------- 輪流填寫：小朋友點自己的名字、寫願望、送出 ---------------- */

interface Slot {
  id?: string;
  cat: WishCat;
  text: string;
}

function Kiosk({ cls, year, students, byStudent }: { cls: ClassInfo; year: number; students: Student[]; byStudent: Map<number, Wish[]> }) {
  const [who, setWho] = useState<Student | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [active, setActive] = useState(0);
  const [thanks, setThanks] = useState<string | null>(null);
  const fw = useRef<FireworksHandle>(null);

  const pick = (s: Student) => {
    const ws = byStudent.get(s.id!) ?? [];
    setSlots(ws.length ? ws.map((w) => ({ id: w.id, cat: w.cat, text: w.text })) : [{ cat: 'study', text: '' }]);
    setActive(0);
    setWho(s);
  };
  const setSlot = (i: number, p: Partial<Slot>) => setSlots((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));

  const submit = async () => {
    if (!who) return;
    const filled = slots.filter((x) => x.text.trim());
    if (!filled.length) return;
    const sid = who.id!;
    await updateWishes(cls, year, (b) => {
      const old = new Map(b.wishes.filter((w) => w.studentId === sid).map((w) => [w.id, w]));
      const mine: Wish[] = filled.map((x) => {
        const prev = x.id ? old.get(x.id) : undefined;
        const text = x.text.trim();
        // 內容改了就不再算 AI 改寫過
        return prev ? { ...prev, cat: x.cat, text, original: prev.text === text ? prev.original : undefined } : { id: wishId(), studentId: sid, cat: x.cat, text, createdAt: Date.now() };
      });
      return { ...b, wishes: [...b.wishes.filter((w) => w.studentId !== sid), ...mine] };
    });
    // 被刪掉的願望如果有加過點，一起刪
    const kept = new Set(filled.map((x) => x.id).filter(Boolean));
    for (const w of byStudent.get(sid) ?? []) if (!kept.has(w.id) && w.pointId) await db.points.delete(w.pointId).catch(() => {});
    setThanks(who.name);
    setWho(null);
    sfx.levelUp();
    fw.current?.burst(4, 300);
    setTimeout(() => setThanks(null), 2600);
  };

  return (
    <div className="relative flex flex-1 flex-col">
      <FireworksCanvas ref={fw} />
      {thanks ? (
        <div className="relative z-10 m-auto text-center text-white" style={{ animation: 'pop 0.5s ease-out' }}>
          <div className="text-8xl">🌟</div>
          <div className="mt-4 text-5xl font-black">謝謝 {thanks}！</div>
          <div className="mt-3 text-xl text-white/70">你的願望已經放進時光膠囊了</div>
        </div>
      ) : !who ? (
        <div className="relative z-10 mx-auto w-full max-w-6xl px-8 py-16">
          <h2 className="mb-2 text-center text-4xl font-black text-white">✨ {year} 我的新年新希望</h2>
          <p className="mb-8 text-center text-lg text-white/70">點你的名字，寫下新的一年想做到的事</p>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6">
            {students.map((s) => {
              const done = !!byStudent.get(s.id!)?.length;
              return (
                <button
                  key={s.id}
                  onClick={() => pick(s)}
                  className={`relative rounded-2xl px-3 py-4 text-xl font-bold transition hover:scale-105 ${done ? 'bg-amber-300/90 text-amber-950' : 'bg-white/90 text-ink'}`}
                >
                  <span className="block text-sm font-normal opacity-60">{s.seatNo} 號</span>
                  {s.name}
                  {done && <span className="absolute right-2 top-1 text-base">✓</span>}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="relative z-10 mx-auto w-full max-w-4xl px-8 py-14">
          <h2 className="mb-1 text-4xl font-black text-white">嗨，{who.name}！</h2>
          <p className="mb-6 text-lg text-white/70">寫下你 {year} 年的新希望，最多 {MAX_WISHES} 個。不知道寫什麼？點下面的提示看看。</p>
          <div className="space-y-4">
            {slots.map((x, i) => (
              <div key={i} className={`rounded-3xl bg-white p-5 shadow-xl transition ${active === i ? 'ring-4 ring-amber-300' : 'opacity-90'}`} onClick={() => setActive(i)}>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-lg font-bold text-amber-700">願望 {i + 1}</span>
                  {CATS.map((c) => (
                    <button
                      key={c.v}
                      className={`rounded-full border px-3 py-1 text-base ${x.cat === c.v ? 'border-amber-500 bg-amber-100 font-bold' : 'border-line'}`}
                      onClick={() => setSlot(i, { cat: c.v })}
                    >
                      {c.icon} {c.label}
                    </button>
                  ))}
                  {slots.length > 1 && (
                    <button className="ml-auto text-sm text-muted hover:text-red-600" onClick={(e) => (e.stopPropagation(), setSlots((xs) => xs.filter((_, j) => j !== i)), setActive(0))}>
                      刪掉
                    </button>
                  )}
                </div>
                <textarea
                  className="w-full resize-none rounded-2xl border border-line bg-paper px-4 py-3 text-2xl outline-none focus:border-amber-400"
                  rows={2}
                  maxLength={60}
                  placeholder="我希望…"
                  value={x.text}
                  autoFocus={i === active}
                  onFocus={() => setActive(i)}
                  onChange={(e) => setSlot(i, { text: e.target.value })}
                />
                {active === i && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="text-sm text-muted">💡 提示：</span>
                    {catOf(x.cat).prompts.map((t) => (
                      <button key={t} className="rounded-full bg-amber-50 px-3 py-1 text-sm text-amber-900 hover:bg-amber-100" onClick={() => setSlot(i, { text: t.replace(/…$/, '') })}>
                        {t}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {slots.length < MAX_WISHES && (
              <button
                className="rounded-full border-2 border-dashed border-white/60 px-5 py-3 text-lg text-white hover:bg-white/10"
                onClick={() => {
                  setSlots((xs) => [...xs, { cat: 'life', text: '' }]);
                  setActive(slots.length);
                }}
              >
                ＋ 再寫一個
              </button>
            )}
            <button className="btn ml-auto px-6 py-3 text-lg" onClick={() => setWho(null)}>
              ← 回名單
            </button>
            <button className="rounded-full bg-amber-400 px-8 py-3 text-xl font-black text-amber-950 shadow-lg hover:bg-amber-300 disabled:opacity-40" disabled={!slots.some((x) => x.text.trim())} onClick={submit}>
              ✨ 送出
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- 許願牆：夜空裡飄的願望卡；回顧模式顯示做到了 ---------------- */

function Wall({ year, book, students, byStudent }: { year: number; book: WishBook; students: Student[]; byStudent: Map<number, Wish[]> }) {
  const [hideNames, setHideNames] = useState(false);
  const [review, setReview] = useState(false);
  const [zoom, setZoom] = useState<Student | null>(null);
  const fw = useRef<FireworksHandle>(null);
  const list = students.filter((s) => byStudent.get(s.id!)?.some((w) => w.text.trim()));
  const all = book.wishes.filter((w) => w.text.trim());
  const done = all.filter((w) => w.done).length;
  const canOpen = todayStr() >= book.openDate;

  const openCapsule = () => {
    setReview(true);
    fw.current?.show(12);
  };
  const open = (s: Student) => {
    setZoom(s);
    fw.current?.burst(2, 250);
  };

  return (
    <div className="relative flex flex-1 flex-col">
      <FireworksCanvas ref={fw} />
      <div className="relative z-10 px-8 pb-4 pt-6 text-center text-white">
        <h2 className="text-4xl font-black">{review ? `⏳ ${year} 時光膠囊` : `🌟 ${year} 我們的新年新希望`}</h2>
        <p className="mt-2 text-lg text-white/70">
          {review ? `全班做到了 ${done} / ${all.length} 個願望 🎉` : `${list.length} 位小朋友、${all.length} 個願望`}
        </p>
        <div className="mt-3 flex justify-center gap-2 text-sm">
          <button className="rounded-full bg-white/15 px-4 py-1.5 hover:bg-white/25" onClick={() => setHideNames((v) => !v)}>
            {hideNames ? '👀 顯示名字' : '🙈 隱藏名字'}
          </button>
          {review ? (
            <button className="rounded-full bg-white/15 px-4 py-1.5 hover:bg-white/25" onClick={() => setReview(false)}>
              🌟 回到許願牆
            </button>
          ) : (
            <button className={`rounded-full px-4 py-1.5 ${canOpen ? 'bg-amber-400 font-bold text-amber-950' : 'bg-white/15 hover:bg-white/25'}`} onClick={openCapsule}>
              {canOpen ? '⏳ 打開時光膠囊！' : `⏳ 預覽回顧（${shortDate(book.openDate)} 開箱）`}
            </button>
          )}
        </div>
      </div>
      <div className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-2 gap-5 px-8 pb-12 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {list.map((s, i) => {
          const ws = byStudent.get(s.id!)!.filter((w) => w.text.trim());
          const n = ws.filter((w) => w.done).length;
          return (
            <button
              key={s.id}
              onClick={() => open(s)}
              className="wish-float rounded-3xl bg-gradient-to-b from-amber-100 to-amber-200 p-4 text-left text-amber-950 shadow-[0_0_30px_rgba(255,200,80,0.35)] transition hover:scale-105"
              style={{ animationDelay: `${(i % 7) * -0.9}s`, animationDuration: `${5 + (i % 4)}s` }}
            >
              <div className="mb-2 flex items-center justify-between text-sm font-bold text-amber-800">
                <span>{hideNames ? `🌟 ${s.seatNo} 號` : `🌟 ${s.name}`}</span>
                {review && n > 0 && <span className="rounded-full bg-emerald-600 px-2 text-xs text-white">✓ {n}</span>}
              </div>
              <ul className="space-y-1 text-sm leading-snug">
                {ws.map((w) => (
                  <li key={w.id} className={review && w.done ? 'font-bold text-emerald-800' : ''}>
                    {review ? (w.done ? '✅' : '▫️') : catOf(w.cat).icon} {w.text}
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      {zoom && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-8" onClick={() => setZoom(null)}>
          <div className="w-full max-w-3xl rounded-[2rem] bg-gradient-to-b from-amber-50 to-amber-200 p-10 text-amber-950 shadow-2xl" style={{ animation: 'pop 0.4s ease-out' }}>
            <div className="mb-6 text-center text-4xl font-black text-amber-800">{hideNames ? `🌟 ${zoom.seatNo} 號的新年新希望` : `🌟 ${zoom.name} 的新年新希望`}</div>
            <ul className="space-y-4">
              {byStudent
                .get(zoom.id!)!
                .filter((w) => w.text.trim())
                .map((w) => (
                  <li key={w.id} className="flex items-start gap-3 text-3xl leading-snug">
                    <span>{review ? (w.done ? '✅' : '▫️') : catOf(w.cat).icon}</span>
                    <span className={review && w.done ? 'font-bold text-emerald-800' : ''}>{w.text}</span>
                  </li>
                ))}
            </ul>
            <p className="mt-8 text-center text-sm text-amber-800/70">點一下關閉</p>
          </div>
        </div>
      )}
    </div>
  );
}
