// 每日一學（v0.10.0）：成語、古詩、歷史人物、歷史上的今天、英文、音樂、藝術、自然、數學、台灣
// 每天自動換一則，可以投影（全螢幕）給全班看、用語音念出來；老師可以選類別、自己新增內容
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ClassInfo } from '../db';
import { DateNav } from '../components/ui';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { todayStr } from '../lib/date';
import {
  builtinCount,
  CATS,
  catsFor,
  LEVELS,
  type Level,
  featuredCat,
  loadDaily,
  pickItem,
  saveDaily,
  speakItem,
  stopSpeak,
  type CustomItem,
  type DailyCat,
  type DailyConfig,
  type DailyItem,
} from '../lib/daily';
import { titlesOf } from '../lib/daily';
import { aiNewItem, aiQuiz, type QuizQ } from '../lib/daily/aiDaily';
import { aiAvailable } from '../lib/ai';

const catInfo = (c: DailyCat) => CATS.find((x) => x.key === c)!;

export function Daily({ cls }: { cls: ClassInfo }) {
  const toast = useToast();
  const d = useLiveQuery(() => loadDaily(cls), [cls.id]);
  const [date, setDate] = useState(todayStr());
  const [cat, setCat] = useState<DailyCat | null>(null);
  const [lv, setLv] = useState<Level | null>(null);
  const [offsets, setOffsets] = useState<Partial<Record<DailyCat, number>>>({});
  const [reveal, setReveal] = useState(false);
  const [big, setBig] = useState(false);
  const [modal, setModal] = useState<null | 'settings' | 'add'>(null);
  // v0.12.1 AI
  const [aiItem, setAiItem] = useState<{ cat: DailyCat; item: DailyItem; saved?: boolean } | null>(null);
  const [quiz, setQuiz] = useState<{ key: string; qs: QuizQ[] } | null>(null);
  const [shownAns, setShownAns] = useState<number[]>([]);
  const [aiBusy, setAiBusy] = useState<'' | 'item' | 'quiz'>('');

  useEffect(() => () => void stopSpeak(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setBig(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => setReveal(false), [cat, date, offsets, lv, aiItem]);
  useEffect(() => {
    setAiItem(null);
  }, [cat, date, offsets, lv]);

  if (!d) return null;
  const cfg = d.cfg;
  const save = (next: DailyConfig) => saveDaily(cls, d.id, next);
  const level: Level = lv ?? cfg.level ?? 'mid';
  const shown = catsFor(cfg.cats, level);
  const current = cat && shown.includes(cat) ? cat : featuredCat(date, cfg, level);
  const basePick = current ? pickItem(current, date, cfg, offsets[current] ?? 0, level) : null;
  const usingAi = !!(aiItem && aiItem.cat === current);
  const pick = usingAi ? { item: aiItem!.item, note: '🤖 AI 寫的，請老師先確認內容正確' } : basePick;
  const info = current ? catInfo(current) : null;
  const quizKey = pick && current ? `${current}|${pick.item.title}|${level}` : '';
  const curQuiz = quiz && quiz.key === quizKey ? quiz.qs : null;

  const genItem = async () => {
    if (!current || aiBusy) return;
    if (!aiAvailable()) return toast('要登入後才能使用 AI', 'error');
    setAiBusy('item');
    const r = await aiNewItem(current, level, titlesOf(current, cfg.custom), date);
    setAiBusy('');
    if (!r.ok) return toast(r.reason, 'error');
    setAiItem({ cat: current, item: r.item });
  };
  const genQuiz = async () => {
    if (!current || !pick || aiBusy) return;
    if (!aiAvailable()) return toast('要登入後才能使用 AI', 'error');
    setAiBusy('quiz');
    const r = await aiQuiz(current, level, pick.item);
    setAiBusy('');
    if (!r.ok) return toast(r.reason, 'error');
    setQuiz({ key: quizKey, qs: r.questions });
    setShownAns([]);
  };
  const saveAi = async () => {
    if (!aiItem || aiItem.saved) return;
    const letter = LEVELS.find((l) => l.key === level)!.letter;
    const item: CustomItem = { ...aiItem.item, cat: aiItem.cat, id: `ai${Date.now().toString(36)}`, custom: true, lv: letter === 'T' ? undefined : letter };
    await save({ ...cfg, custom: [...cfg.custom, item] });
    setAiItem({ ...aiItem, saved: true });
    toast('已收藏，之後會輪流出現在這個類別');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">📚 每日一學</h1>
          <p className="page-sub">每天自動換一則，可以投影給全班看，也可以讓電腦念出來。</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateNav value={date} onChange={setDate} skipWeekend={false} />
          <button className="btn" onClick={() => setModal('add')}>
            ＋ 自己新增
          </button>
          <button className="btn" onClick={() => setModal('settings')}>
            ⚙ 年級與類別
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-sm text-muted">適合：</span>
        {LEVELS.map((l) => (
          <button key={l.key} className="filter-btn" aria-pressed={l.key === level} onClick={() => setLv(l.key)}>
            {l.short}
          </button>
        ))}
      </div>

      {!shown.length ? (
        <div className="card text-center text-muted">還沒有選任何類別，按右上角「⚙ 年級與類別」挑幾個吧。</div>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {shown.map((c) => (
              <button key={c} className="filter-btn" aria-pressed={c === current} onClick={() => setCat(c)}>
                {catInfo(c).icon} {catInfo(c).label}
              </button>
            ))}
          </div>

          {pick && info && current && (
            <div className="card">
              <ItemView cat={current} pick={pick} reveal={reveal} onReveal={() => setReveal(true)} />
              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                <button
                  className="btn"
                  onClick={() => speakItem(current, pick.item, !info.hideExtra || reveal) || toast('這個瀏覽器不支援語音', 'error')}
                >
                  🔊 念出來
                </button>
                <button className="btn" onClick={() => stopSpeak()}>
                  ⏹ 停止
                </button>
                <button className="btn" onClick={() => setOffsets((o) => ({ ...o, [current]: (o[current] ?? 0) + 1 }))} title="今天想看別的">
                  🔀 換一則
                </button>
                <button className="btn" disabled={!!aiBusy} onClick={genItem} title="請 AI 依照這個類別和年級，現寫一則新的">
                  {aiBusy === 'item' ? '🤖 寫寫看……' : '🤖 AI 再來一則'}
                </button>
                <button className="btn" disabled={!!aiBusy} onClick={genQuiz} title="請 AI 根據這一則出 3 題小問答">
                  {aiBusy === 'quiz' ? '🤖 出題中……' : '🤖 出問答題'}
                </button>
                {usingAi && (
                  <>
                    <button className="btn" disabled={aiItem!.saved} onClick={saveAi}>
                      {aiItem!.saved ? '✓ 已收藏' : '⭐ 收藏這則'}
                    </button>
                    <button className="btn" onClick={() => setAiItem(null)}>
                      ↩ 回到今天這則
                    </button>
                  </>
                )}
                <span className="flex-1" />
                <button className="btn-primary" onClick={() => setBig(true)}>
                  📺 投影（全螢幕）
                </button>
              </div>
            </div>
          )}

          {curQuiz && (
            <div className="card">
              <div className="mb-3 flex items-center justify-between">
                <div className="font-bold">🙋 小問答（AI 出題）</div>
                <button className="text-xs text-muted hover:text-ink" onClick={() => setQuiz(null)}>
                  收起
                </button>
              </div>
              <QuizView qs={curQuiz} shown={shownAns} onShow={(i) => setShownAns((s) => (s.includes(i) ? s : [...s, i]))} />
            </div>
          )}
        </>
      )}

      {big && pick && current && (
        <div className="fixed inset-0 z-50 overflow-auto bg-paper p-10" onDoubleClick={() => setBig(false)}>
          <button className="btn fixed right-6 top-6" onClick={() => setBig(false)}>
            ✕ 關閉（Esc）
          </button>
          <div className="mx-auto max-w-5xl">
            <ItemView cat={current} pick={pick} reveal={reveal} onReveal={() => setReveal(true)} big />
            {curQuiz && (
              <div className="mt-12 border-t border-line pt-8">
                <div className="mb-6 text-3xl font-black">🙋 小問答</div>
                <QuizView big qs={curQuiz} shown={shownAns} onShow={(i) => setShownAns((s) => (s.includes(i) ? s : [...s, i]))} />
              </div>
            )}
          </div>
        </div>
      )}

      {modal === 'settings' && <SettingsModal cfg={cfg} onSave={save} onClose={() => setModal(null)} />}
      {modal === 'add' && <AddModal cfg={cfg} onSave={save} onClose={() => setModal(null)} defaultCat={current ?? 'idiom'} />}
    </div>
  );
}

function QuizView({ qs, shown, onShow, big }: { qs: QuizQ[]; shown: number[]; onShow: (i: number) => void; big?: boolean }) {
  return (
    <ol className={big ? 'space-y-8' : 'space-y-4'}>
      {qs.map((q, i) => (
        <li key={i} className={big ? 'text-3xl' : 'text-base'}>
          <div className="font-bold">
            {i + 1}. {q.q}
          </div>
          {!!q.options?.length && (
            <div className={`mt-1 flex flex-wrap gap-x-6 ${big ? 'text-2xl' : 'text-sm'}`}>
              {q.options.map((o, k) => (
                <span key={k}>
                  {'ABCDE'[k]}. {o}
                </span>
              ))}
            </div>
          )}
          {shown.includes(i) ? (
            <div className={`mt-2 rounded-xl bg-brand-soft/60 ${big ? 'p-4 text-2xl' : 'p-2 text-sm'}`}>✅ {q.a}</div>
          ) : (
            <button className={`mt-2 text-muted hover:text-ink ${big ? 'text-xl' : 'text-xs'}`} onClick={() => onShow(i)}>
              👀 看答案
            </button>
          )}
        </li>
      ))}
    </ol>
  );
}

function ItemView({ cat, pick, reveal, onReveal, big }: { cat: DailyCat; pick: { item: DailyItem; note?: string }; reveal: boolean; onReveal: () => void; big?: boolean }) {
  const info = catInfo(cat);
  const it = pick.item;
  const hidden = info.hideExtra && !reveal;
  return (
    <div className={big ? 'space-y-6' : 'space-y-3'}>
      <div className={`flex items-center gap-2 text-muted ${big ? 'text-2xl' : 'text-sm'}`}>
        <span>
          {info.icon} {info.label}
        </span>
        {it.custom && <span className="chip bg-brand-soft text-xs">老師新增</span>}
        {pick.note && <span className={`chip bg-amber-50 text-amber-800 ${big ? 'text-base' : 'text-xs'}`}>{pick.note}</span>}
      </div>
      <h2 className={`font-black leading-tight ${big ? 'text-7xl' : 'text-4xl'}`}>{it.title}</h2>
      {it.sub && <div className={`text-muted ${big ? 'text-3xl' : 'text-lg'}`}>{it.sub}</div>}
      <div
        className={`whitespace-pre-line leading-relaxed ${cat === 'poem' ? 'font-bold tracking-wider' : ''} ${big ? (cat === 'poem' ? 'text-5xl leading-[1.7]' : 'text-4xl') : cat === 'poem' ? 'text-2xl leading-loose' : 'text-xl'}`}
        style={cat === 'poem' ? { fontFamily: '"Kaiti TC","BiauKai","DFKai-SB","STKaiti",serif' } : undefined}
      >
        {it.body}
      </div>
      {it.extra &&
        (hidden ? (
          <button className={`btn-primary ${big ? 'px-8 py-4 text-3xl' : ''}`} onClick={onReveal}>
            👀 看{info.extraLabel ?? '答案'}
          </button>
        ) : (
          <div className={`rounded-2xl bg-brand-soft/60 ${big ? 'p-8 text-3xl' : 'p-4 text-base'} leading-relaxed`}>
            {info.extraLabel && <span className="mr-2 font-bold">{info.extraLabel}：</span>}
            {it.extra}
          </div>
        ))}
    </div>
  );
}

function SettingsModal({ cfg, onSave, onClose }: { cfg: DailyConfig; onSave: (c: DailyConfig) => Promise<unknown>; onClose: () => void }) {
  const toast = useToast();
  const [cats, setCats] = useState<DailyCat[]>(cfg.cats);
  const [custom, setCustom] = useState<CustomItem[]>(cfg.custom);
  const [level, setLevel] = useState<Level>(cfg.level ?? 'mid');
  const stuLv: Level = level === 'teacher' ? 'mid' : level;
  const toggle = (c: DailyCat) => setCats((xs) => (xs.includes(c) ? xs.filter((x) => x !== c) : CATS.map((x) => x.key).filter((k) => k === c || xs.includes(k))));
  return (
    <Modal
      title="年級、類別與自己的內容"
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn-primary"
            onClick={async () => {
              await onSave({ cats, custom, level });
              toast('已儲存');
              onClose();
            }}
          >
            儲存
          </button>
        </>
      }
    >
      <label className="label">這個班預設的年級</label>
      <div className="mb-1 flex flex-wrap gap-1.5">
        {LEVELS.map((l) => (
          <button key={l.key} className="filter-btn" aria-pressed={l.key === level} onClick={() => setLevel(l.key)}>
            {l.label}
          </button>
        ))}
      </div>
      <p className="mb-4 text-xs text-muted">首頁的「每日一學」卡片會用這個年級，每天輪流介紹一類。在每日一學頁面上也可以隨時切換。</p>
      {[
        { title: '給學生的類別', list: CATS.filter((c) => !c.teacher) },
        { title: '👩‍🏫 老師專區', list: CATS.filter((c) => c.teacher) },
      ].map((g) => (
        <div key={g.title} className="mb-4">
          <div className="mb-2 font-bold">{g.title}</div>
          <div className="grid grid-cols-2 gap-2">
            {g.list.map((c) => {
              const mine = custom.filter((x) => x.cat === c.key).length;
              return (
                <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm">
                  <input type="checkbox" checked={cats.includes(c.key)} onChange={() => toggle(c.key)} />
                  <span className="flex-1">
                    {c.icon} {c.label}
                  </span>
                  <span className="text-xs text-muted">
                    {c.teacher ? `內建 ${builtinCount(c.key)} 則` : `${LEVELS.find((l) => l.key === stuLv)!.short} ${builtinCount(c.key, stuLv)} 則`}
                    {mine ? `＋自己 ${mine} 則` : ''}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      ))}
      {custom.length > 0 && (
        <>
          <div className="mb-2 mt-5 font-bold">自己新增的內容</div>
          <ul className="max-h-60 divide-y divide-line/60 overflow-auto text-sm">
            {custom.map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-1.5">
                <span className="chip bg-paper text-xs">{catInfo(c.cat).label}</span>
                <span className="flex-1 truncate">{c.title}</span>
                <button className="text-xs text-muted hover:text-danger" onClick={() => setCustom((xs) => xs.filter((x) => x.id !== c.id))}>
                  刪除
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}

function AddModal({ cfg, onSave, onClose, defaultCat }: { cfg: DailyConfig; onSave: (c: DailyConfig) => Promise<unknown>; onClose: () => void; defaultCat: DailyCat }) {
  const toast = useToast();
  const [it, setIt] = useState<Omit<CustomItem, 'id'>>({ cat: defaultCat, title: '', sub: '', body: '', extra: '', md: '' });
  const set = (p: Partial<CustomItem>) => setIt((x) => ({ ...x, ...p }));
  const info = catInfo(it.cat);
  const otd = it.cat === 'onthisday';
  const ok = it.title.trim() && it.body.trim() && (!otd || /^\d{2}-\d{2}$/.test(it.md ?? ''));
  const add = async () => {
    const item: CustomItem = {
      ...it,
      id: `u${Date.now().toString(36)}`,
      title: it.title.trim(),
      body: it.body.trim(),
      sub: it.sub?.trim() || undefined,
      extra: it.extra?.trim() || undefined,
      md: otd ? it.md : undefined,
      custom: true,
    };
    await onSave({ ...cfg, custom: [...cfg.custom, item], cats: cfg.cats.includes(it.cat) ? cfg.cats : [...cfg.cats, it.cat] });
    toast('已新增，會輪流出現在這個類別裡');
    onClose();
  };
  return (
    <Modal
      title="自己新增一則"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" disabled={!ok} onClick={add}>
            新增
          </button>
        </>
      }
    >
      <label className="label">類別</label>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {CATS.map((c) => (
          <button key={c.key} className="filter-btn" aria-pressed={it.cat === c.key} onClick={() => set({ cat: c.key })}>
            {c.icon} {c.label}
          </button>
        ))}
      </div>
      {otd && (
        <>
          <label className="label">哪一天（月-日）*</label>
          <input
            className="input mb-3"
            type="date"
            onChange={(e) => set({ md: e.target.value ? e.target.value.slice(5) : '' })}
          />
        </>
      )}
      <label className="label">{otd ? '標題（例：1969 年）' : '標題'} *</label>
      <input className="input mb-3" value={it.title} onChange={(e) => set({ title: e.target.value })} />
      <label className="label">副標（選填，例：作者、年代）</label>
      <input className="input mb-3" value={it.sub} onChange={(e) => set({ sub: e.target.value })} />
      <label className="label">內容 *</label>
      <textarea className="input mb-3" rows={4} value={it.body} onChange={(e) => set({ body: e.target.value })} />
      <label className="label">{info.extraLabel ?? '補充'}（選填）</label>
      <textarea className="input" rows={2} value={it.extra} onChange={(e) => set({ extra: e.target.value })} />
    </Modal>
  );
}

/** 首頁的小卡片：今天輪到的那一類 */
export function DailyHomeCard({ cls, onOpen }: { cls: ClassInfo; onOpen: () => void }) {
  const d = useLiveQuery(() => loadDaily(cls), [cls.id]);
  if (!d) return null;
  const date = todayStr();
  const c = featuredCat(date, d.cfg);
  const p = c ? pickItem(c, date, d.cfg) : null;
  if (!c || !p) return null;
  const info = catInfo(c);
  return (
    <button className="card block w-full text-left transition hover:border-ink/40" onClick={onOpen}>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className="font-bold">📚 每日一學</span>
        <span className="text-xs text-muted">看更多 →</span>
      </div>
      <div className="text-xs text-muted">
        {info.icon} {info.label}
        {p.note ? `・${p.note}` : ''}
      </div>
      <div className="mt-1 text-2xl font-black">{p.item.title}</div>
      {p.item.sub && <div className="text-sm text-muted">{p.item.sub}</div>}
      <p className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-muted">{p.item.body}</p>
    </button>
  );
}
