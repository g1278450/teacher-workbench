// 抽籤（v0.14.0；v0.15.7 升級）：五種樣式 × 抽學生／抽一排／自訂清單，臨時不抽、男女輪流、抽籤統計
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo, type Point, type Student } from '../../db';
import { Modal } from '../../components/Modal';
import { useToast } from '../../components/Toast';
import { todayStr } from '../../lib/date';
import { honorSoundOn, soundPick } from '../../lib/honor';
import { PLUS_SOUNDS, sfx, type PlusSound } from '../../lib/sfx';
import { loadDrawn, loadTools, saveDrawn, saveTools, shuffle } from '../../lib/classtools';
import {
  addLog,
  clearLog,
  LIST_PRESETS,
  loadLog,
  loadSeatLayout,
  loadSkip,
  LOT_MS,
  LOT_STYLES,
  newListId,
  parseItems,
  pickStudents,
  saveSkip,
  seatRows,
  studentEntry,
  type CustomList,
  type Entry,
  type LotSource,
  type LotStyle,
  type RowDir,
} from '../../lib/lottery';
import { CardsStyle, GachaStyle, SticksStyle, WheelStyle, type StyleProps } from './LotteryStyles';

const SOUND_KEY = 'twb-draw-sound';
const PREF_KEY = 'twb-lot-prefs';
type Prefs = { style: LotStyle; source: LotSource; alt: boolean; rowDir: RowDir; listId: string };
const DEFAULT_PREFS: Prefs = { style: 'wheel', source: 'students', alt: false, rowDir: 'col', listId: '' };
function loadPrefs(): Prefs {
  try {
    const v = { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') } as Prefs;
    if (!LOT_STYLES.some((s) => s.v === v.style)) v.style = 'wheel';
    if (!['students', 'rows', 'custom'].includes(v.source)) v.source = 'students';
    return v;
  } catch {
    return DEFAULT_PREFS;
  }
}
const WHEEL_MAX = 60;

export function Lottery({ cls, students, away, big }: { cls: ClassInfo; students: Student[]; away: Set<number>; big: boolean }) {
  const toast = useToast();
  const tools = useLiveQuery(() => loadTools(cls), [cls.id]);
  const layout = useLiveQuery(() => loadSeatLayout(cls), [cls.id]);
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs);
  const setPrefs = (p: Partial<Prefs>) =>
    setPrefsState((cur) => {
      const next = { ...cur, ...p };
      localStorage.setItem(PREF_KEY, JSON.stringify(next));
      return next;
    });
  const [drawn, setDrawn] = useState<number[]>(() => loadDrawn(cls)); // 抽過的學生（今天，存這台電腦）
  const [drawnOther, setDrawnOther] = useState<Record<string, string[]>>({}); // 抽過的排／清單項目（這次打開有效）
  const [skip, setSkip] = useState<number[]>(() => loadSkip(cls));
  const [noRepeat, setNoRepeat] = useState(true);
  const [count, setCount] = useState(1);
  const [result, setResult] = useState<Entry[]>([]);
  const [picked, setPicked] = useState<Entry[]>([]);
  const [run, setRun] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [flashing, setFlashing] = useState<Entry[] | null>(null);
  const [given, setGiven] = useState<string[]>([]);
  const [sound, setSound] = useState(() => localStorage.getItem(SOUND_KEY) !== 'off');
  const [modal, setModal] = useState<null | 'lists' | 'stats' | 'skip'>(null);
  const lastGender = useRef('');
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => localStorage.setItem(SOUND_KEY, sound ? 'on' : 'off'), [sound]);
  useEffect(() => saveDrawn(cls, drawn), [drawn]);
  useEffect(() => saveSkip(cls, skip), [skip]);

  const lists = tools?.data.lists ?? [];
  const list = lists.find((l) => l.id === prefs.listId) ?? lists[0];
  const present = useMemo(() => students.filter((s) => !away.has(s.id!) && !skip.includes(s.id!)), [students, away, skip]);
  const byId = useMemo(() => new Map(present.map((s) => [s.id!, s])), [present]);

  // 這次可以抽的全部選項
  const otherKey = prefs.source === 'rows' ? `rows-${prefs.rowDir}` : `list-${list?.id ?? ''}`;
  const all: Entry[] = useMemo(() => {
    if (prefs.source === 'students') return present.map(studentEntry);
    if (prefs.source === 'rows') return layout ? seatRows(layout, prefs.rowDir, byId) : [];
    return (list?.items ?? []).map((t, i) => ({ key: `c${i}-${t}`, label: t }));
  }, [prefs.source, prefs.rowDir, present, layout, byId, list]);
  const outKeys = useMemo(
    () => new Set(prefs.source === 'students' ? drawn.map((id) => `s${id}`) : drawnOther[otherKey] ?? []),
    [prefs.source, drawn, drawnOther, otherKey],
  );
  const pool = noRepeat ? all.filter((e) => !outKeys.has(e.key)) : all;
  const styleInfo = LOT_STYLES.find((s) => s.v === prefs.style)!;
  const wheelTooMany = prefs.style === 'wheel' && all.length > WHEEL_MAX;
  // 轉盤一次只能停一格：一次抽好幾個、或選項太多時改用跳名字
  const style: LotStyle = prefs.style === 'wheel' && (count > 1 || wheelTooMany) ? 'flash' : prefs.style;
  const busy = spinning;

  const markDrawn = (es: Entry[]) => {
    if (prefs.source === 'students') setDrawn((d) => [...new Set([...d, ...es.map((e) => e.student!.id!)])]);
    else setDrawnOther((m) => ({ ...m, [otherKey]: [...new Set([...(m[otherKey] ?? []), ...es.map((e) => e.key)])] }));
  };
  const resetDrawn = () => {
    if (prefs.source === 'students') setDrawn([]);
    else setDrawnOther((m) => ({ ...m, [otherKey]: [] }));
    setResult([]);
  };

  const finish = (es: Entry[]) => {
    setResult(es);
    setGiven([]);
    markDrawn(es);
    setSpinning(false);
    setFlashing(null);
    if (prefs.source === 'students') {
      addLog(cls, es.map((e) => e.student!.id!));
      const g = es[es.length - 1]?.student?.gender;
      if (g) lastGender.current = g;
    }
    if (sound) sfx.tada();
  };

  const draw = () => {
    if (busy) return;
    if (!all.length) return toast(prefs.source === 'custom' ? '這個清單還沒有項目' : '沒有可以抽的對象', 'error');
    let src = pool;
    if (!src.length) {
      toast('全部都抽過一輪了，重新開始 🔄');
      resetDrawn();
      src = all;
    }
    const k = Math.min(count, src.length);
    const es =
      prefs.source === 'students'
        ? pickStudents(
            src.map((e) => e.student!),
            k,
            prefs.alt,
            lastGender.current,
          ).map(studentEntry)
        : shuffle(src).slice(0, k);
    setResult([]);
    setPicked(es);
    setRun((r) => r + 1);
    setSpinning(true);
    if (style === 'flash') {
      let delay = 50;
      let t = 0;
      const step = () => {
        setFlashing(shuffle(all).slice(0, es.length));
        if (sound) sfx.tick();
        t += delay;
        delay *= 1.12;
        if (t < LOT_MS.flash) timers.current.push(window.setTimeout(step, delay));
        else timers.current.push(window.setTimeout(() => finish(es), delay));
      };
      step();
    } else timers.current.push(window.setTimeout(() => finish(es), LOT_MS[style] + 200));
  };

  const addStamp = async (e: Entry) => {
    const who = e.members ?? (e.student ? [e.student] : []);
    if (!who.length) return;
    const reason = e.members ? `課堂抽籤（${e.label}）` : '課堂抽籤回答';
    const rows: Point[] = who.map((s) => ({ classId: cls.id!, studentId: s.id!, date: todayStr(), delta: 1, reason }));
    await db.points.bulkAdd(rows);
    setGiven((g) => [...g, e.key]);
    if (honorSoundOn()) (PLUS_SOUNDS[soundPick().plus as PlusSound] ?? PLUS_SOUNDS.ding).play();
    toast(`${e.members ? `${e.label}（${who.length} 人）` : e.label} ＋1 印章`);
  };

  const saveLists = (next: CustomList[]) => tools && saveTools(cls, tools.id, { ...tools.data, lists: next });

  const shown = flashing ?? result;
  const nameSize = (e: Entry) => {
    const long = e.label.length > 6 || shown.length > 2;
    return big ? (long ? 'text-6xl' : 'text-8xl') : long ? 'text-4xl' : 'text-6xl';
  };
  const sp: StyleProps = { list: style === 'wheel' ? all : all, picked, run, spinning, out: noRepeat ? outKeys : new Set(), big, sound };
  const unit = prefs.source === 'rows' ? '排' : prefs.source === 'custom' ? '項' : '人';

  return (
    <div className="space-y-5">
      {!big && (
        <div className="space-y-2 rounded-2xl border border-white/70 bg-white/60 px-4 py-2.5 text-sm shadow-sm backdrop-blur">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex items-center gap-2">
              <span className="text-muted">抽什麼</span>
              <div className="seg">
                {(
                  [
                    ['students', '🙋 學生'],
                    ['rows', '🪑 一排'],
                    ['custom', '📝 自訂清單'],
                  ] as [LotSource, string][]
                ).map(([v, l]) => (
                  <button key={v} aria-pressed={prefs.source === v} disabled={busy} onClick={() => (setPrefs({ source: v }), setResult([]))}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-muted">樣式</span>
              <div className="seg">
                {LOT_STYLES.map((s) => (
                  <button key={s.v} aria-pressed={prefs.style === s.v} disabled={busy} onClick={() => setPrefs({ style: s.v })}>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex items-center gap-2">
              <span className="text-muted">一次抽</span>
              <div className="seg">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} aria-pressed={count === n} disabled={busy} onClick={() => setCount(n)}>
                    {n}
                  </button>
                ))}
              </div>
              <span className="text-muted">{unit}</span>
            </div>
            {prefs.source === 'rows' && (
              <div className="seg">
                <button aria-pressed={prefs.rowDir === 'col'} onClick={() => (setPrefs({ rowDir: 'col' }), setResult([]))}>
                  直排
                </button>
                <button aria-pressed={prefs.rowDir === 'row'} onClick={() => (setPrefs({ rowDir: 'row' }), setResult([]))}>
                  橫排
                </button>
              </div>
            )}
            {prefs.source === 'custom' && (
              <div className="flex items-center gap-2">
                <select className="input w-44 py-1 text-sm" value={list?.id ?? ''} onChange={(e) => (setPrefs({ listId: e.target.value }), setResult([]))}>
                  {!lists.length && <option value="">（還沒有清單）</option>}
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}（{l.items.length}）
                    </option>
                  ))}
                </select>
                <button className="btn py-1 text-sm" onClick={() => setModal('lists')}>
                  ✏️ 編輯清單
                </button>
              </div>
            )}
            <label className="flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={noRepeat} onChange={(e) => setNoRepeat(e.target.checked)} />
              抽過的不再抽
            </label>
            {prefs.source === 'students' && (
              <label className="flex cursor-pointer items-center gap-1.5" title="男生、女生交替抽；某一邊抽完了就從另一邊補">
                <input type="checkbox" checked={prefs.alt} onChange={(e) => setPrefs({ alt: e.target.checked })} />
                👦👧 男女輪流
              </label>
            )}
            <label className="flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />
              🔊 音效
            </label>
            <span className="ml-auto flex gap-2">
              {prefs.source !== 'custom' && (
                <button className="btn py-1 text-sm" onClick={() => setModal('skip')}>
                  🙈 今天先不抽{skip.length ? `（${skip.length}）` : ''}
                </button>
              )}
              <button className="btn py-1 text-sm" onClick={() => setModal('stats')}>
                📊 抽籤統計
              </button>
            </span>
          </div>
          {prefs.style === 'wheel' && count > 1 && <p className="text-xs text-muted">轉盤一次只能停一格，一次抽好幾{unit}時自動改用「跳名字」。</p>}
          {wheelTooMany && <p className="text-xs text-muted">選項超過 {WHEEL_MAX} 個，轉盤字會太小，自動改用「跳名字」。</p>}
        </div>
      )}

      {prefs.source === 'rows' && !layout ? (
        <div className="py-16 text-center text-muted">還沒有座位表：先到「座位安排」排好座位，就可以一排一排抽。</div>
      ) : prefs.source === 'custom' && !list ? (
        <div className="space-y-3 py-14 text-center">
          <div className="text-muted">自訂清單可以抽題號、獎品、是／否、城市、動物…</div>
          <button className="btn-primary" onClick={() => setModal('lists')}>
            ＋ 建立第一個清單
          </button>
        </div>
      ) : (
        <div className={`flex flex-wrap items-center justify-center gap-10 ${big ? 'min-h-[70vh]' : 'min-h-[22rem]'}`}>
          {all.length > 0 && style === 'wheel' && <WheelStyle {...sp} />}
          {all.length > 0 && style === 'gacha' && <GachaStyle {...sp} />}
          {all.length > 0 && style === 'sticks' && <SticksStyle {...sp} />}
          {all.length > 0 && style === 'cards' && <CardsStyle {...sp} />}
          <div className="flex min-w-[16rem] max-w-xl flex-col items-center gap-5 text-center">
            {shown.length ? (
              <div className="flex flex-wrap justify-center gap-x-8 gap-y-4">
                {shown.map((e, i) => (
                  <div key={`${e.key}-${i}`} className="flex flex-col items-center gap-2">
                    <div className={`font-black ${nameSize(e)} ${flashing ? 'opacity-60' : 'animate-[pop_0.35s_ease-out]'}`}>{e.label}</div>
                    {e.sub && <div className={`text-muted ${e.members ? (big ? 'text-2xl' : 'text-base') : 'text-sm tabular-nums'}`}>{e.sub}</div>}
                    {!flashing && (e.student || e.members) && (
                      <button className="btn py-1 text-xs" disabled={given.includes(e.key)} onClick={() => addStamp(e)}>
                        {given.includes(e.key) ? '✓ 已加印章' : e.members ? '整排 ＋1 印章' : '＋1 印章'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className={`font-bold text-muted ${big ? 'text-4xl' : 'text-2xl'}`}>{spinning ? '抽呀抽…' : '準備好了嗎？'}</div>
            )}
            <button className={`btn-primary ${big ? 'px-10 py-4 text-3xl' : 'px-8 py-3 text-xl'}`} disabled={busy} onClick={draw}>
              🎯 抽！
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-muted">
        <span>
          {prefs.source === 'students' ? (
            <>
              今天可以抽 <b className="text-ink">{present.length}</b> 人
              {away.size > 0 && `（請假 ${away.size} 人）`}
              {skip.length > 0 && `（先不抽 ${skip.length} 人）`}
            </>
          ) : (
            <>
              共 <b className="text-ink">{all.length}</b> {unit}
            </>
          )}
          {noRepeat && (
            <>
              ・還沒抽到 <b className="text-ink">{pool.length}</b> {unit}
            </>
          )}
        </span>
        {noRepeat && outKeys.size > 0 && (
          <button className="underline-offset-2 hover:text-ink hover:underline" disabled={busy} onClick={resetDrawn}>
            重新開始
          </button>
        )}
        {big && <span className="text-xs">（{styleInfo.label}）</span>}
      </div>

      {modal === 'skip' && <SkipModal students={students} away={away} skip={skip} onChange={setSkip} onClose={() => setModal(null)} />}
      {modal === 'stats' && <StatsModal cls={cls} students={students} onClose={() => setModal(null)} />}
      {modal === 'lists' && (
        <ListsModal
          lists={lists}
          current={list?.id}
          groupCount={Math.max(0, ...students.map((s) => s.groupNo ?? 0))}
          onSave={async (next, pick) => {
            await saveLists(next);
            if (pick) setPrefs({ listId: pick, source: 'custom' });
          }}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}

// ───── 今天先不抽 ─────
function SkipModal({ students, away, skip, onChange, onClose }: { students: Student[]; away: Set<number>; skip: number[]; onChange: (ids: number[]) => void; onClose: () => void }) {
  const toggle = (id: number) => onChange(skip.includes(id) ? skip.filter((x) => x !== id) : [...skip, id]);
  return (
    <Modal
      title="🙈 今天先不抽"
      onClose={onClose}
      wide
      footer={
        <>
          {skip.length > 0 && (
            <button className="btn" onClick={() => onChange([])}>
              全部恢復
            </button>
          )}
          <button className="btn-primary" onClick={onClose}>
            完成
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted">點名字切換。去保健室、外出比賽這類臨時情況用，只有今天有效，明天自動恢復。考勤登記請假的同學本來就不會抽到。</p>
      <div className="flex flex-wrap gap-2">
        {students.map((s) => {
          const isAway = away.has(s.id!);
          const off = skip.includes(s.id!);
          return (
            <button
              key={s.id}
              disabled={isAway}
              onClick={() => toggle(s.id!)}
              className={`rounded-full border px-3 py-1.5 text-sm transition ${
                isAway ? 'border-line bg-paper text-muted line-through' : off ? 'border-ink bg-ink text-white' : 'border-line bg-card hover:border-ink/40'
              }`}
            >
              {s.seatNo} {s.name}
              {isAway ? '（請假）' : off ? ' 🙈' : ''}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

// ───── 抽籤統計 ─────
function StatsModal({ cls, students, onClose }: { cls: ClassInfo; students: Student[]; onClose: () => void }) {
  const [log, setLog] = useState(() => loadLog(cls));
  const counts = new Map<number, number>();
  log.forEach((r) => r.ids.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1)));
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...counts.values());
  const g = (gender: string) => {
    const ss = students.filter((s) => s.gender === gender);
    const n = ss.reduce((sum, s) => sum + (counts.get(s.id!) ?? 0), 0);
    return { people: ss.length, n, avg: ss.length ? n / ss.length : 0 };
  };
  const boy = g('男');
  const girl = g('女');
  const days = new Set(log.map((r) => r.d)).size;
  return (
    <Modal
      title="📊 抽籤統計（最近 30 天）"
      onClose={onClose}
      wide
      footer={
        <>
          {total > 0 && (
            <button className="btn" onClick={() => (clearLog(cls), setLog([]))}>
              清除統計
            </button>
          )}
          <button className="btn-primary" onClick={onClose}>
            關閉
          </button>
        </>
      }
    >
      {!total ? (
        <p className="py-8 text-center text-muted">還沒有抽籤紀錄。用「抽學生」抽過之後，這裡會顯示每個人被抽到幾次。</p>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            {days} 天內共抽了 <b className="text-ink">{total}</b> 人次。抽籤是隨機的，每個還沒抽到的人機率一樣；看「平均每人幾次」最準，因為男女人數不一定一樣多。
          </p>
          <div className="grid grid-cols-2 gap-3">
            {[
              ['👦 男生', boy, 'bg-sky-50 border-sky-200'],
              ['👧 女生', girl, 'bg-pink-50 border-pink-200'],
            ].map(([label, v, cls2]) => {
              const x = v as typeof boy;
              return (
                <div key={label as string} className={`rounded-xl border p-3 ${cls2}`}>
                  <div className="font-bold">{label as string}</div>
                  <div className="text-sm">
                    班上 {x.people} 人，被抽 <b>{x.n}</b> 次
                  </div>
                  <div className="text-2xl font-black tabular-nums">
                    平均每人 {x.avg.toFixed(1)} 次
                  </div>
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-x-6 gap-y-1.5 text-sm">
            {students.map((s) => {
              const n = counts.get(s.id!) ?? 0;
              return (
                <div key={s.id} className="flex items-center gap-2">
                  <span className="w-20 truncate">
                    {s.seatNo} {s.name}
                  </span>
                  <span className="h-3 flex-1 overflow-hidden rounded-full bg-paper">
                    <span className={`block h-full rounded-full ${s.gender === '女' ? 'bg-pink-400' : s.gender === '男' ? 'bg-sky-400' : 'bg-line'}`} style={{ width: `${(n / max) * 100}%` }} />
                  </span>
                  <span className="w-6 text-right tabular-nums">{n}</span>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted">統計只存在這台電腦。想讓每個人次數更平均，可以勾「抽過的不再抽」；想男女交替，可以勾「男女輪流」。</p>
        </div>
      )}
    </Modal>
  );
}

// ───── 自訂清單 ─────
function ListsModal({
  lists,
  current,
  groupCount,
  onSave,
  onClose,
}: {
  lists: CustomList[];
  current?: string;
  groupCount: number;
  onSave: (next: CustomList[], pick?: string) => Promise<void>;
  onClose: () => void;
}) {
  const toast = useToast();
  const [sel, setSel] = useState<string | null>(current ?? lists[0]?.id ?? null);
  const cur = lists.find((l) => l.id === sel);
  const [name, setName] = useState(cur?.name ?? '');
  const [text, setText] = useState(cur?.items.join('\n') ?? '');
  const [n, setN] = useState(groupCount || 10);
  const load = (l?: CustomList) => {
    setSel(l?.id ?? null);
    setName(l?.name ?? '');
    setText(l?.items.join('\n') ?? '');
  };
  const items = parseItems(text);
  const save = async () => {
    if (!name.trim()) return toast('幫清單取個名字', 'error');
    if (items.length < 2) return toast('至少要 2 個項目（一行一個）', 'error');
    const id = sel ?? newListId();
    const one = { id, name: name.trim().slice(0, 20), items };
    await onSave(sel ? lists.map((l) => (l.id === sel ? one : l)) : [...lists, one], id);
    setSel(id);
    toast('清單已儲存');
  };
  const remove = async () => {
    if (!sel) return;
    const next = lists.filter((l) => l.id !== sel);
    await onSave(next, next[0]?.id);
    load(next[0]);
  };
  return (
    <Modal
      title="📝 自訂抽籤清單"
      onClose={onClose}
      wide
      footer={
        <>
          {sel && (
            <button className="btn mr-auto text-red-600" onClick={remove}>
              刪除這個清單
            </button>
          )}
          <button className="btn" onClick={onClose}>
            關閉
          </button>
          <button className="btn-primary" onClick={save}>
            儲存
          </button>
        </>
      }
    >
      <div className="grid gap-4 md:grid-cols-[12rem_1fr]">
        <div className="space-y-1.5">
          {lists.map((l) => (
            <button key={l.id} onClick={() => load(l)} className={`block w-full truncate rounded-lg border px-3 py-1.5 text-left text-sm ${l.id === sel ? 'border-ink bg-ink text-white' : 'border-line bg-card hover:border-ink/40'}`}>
              {l.name}（{l.items.length}）
            </button>
          ))}
          <button className="block w-full rounded-lg border border-dashed border-line px-3 py-1.5 text-left text-sm text-muted hover:border-ink/40" onClick={() => load()}>
            ＋ 新清單
          </button>
        </div>
        <div className="space-y-3">
          <input className="input w-full" placeholder="清單名稱，例如：今日題號、獎品、城市" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} />
          <textarea className="input h-56 w-full font-mono text-sm" placeholder={'一行一個項目，例如：\n台北\n台中\n高雄'} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="text-xs text-muted">共 {items.length} 個項目（最多 100 個）</div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">快速填入：</span>
            {LIST_PRESETS.map((p) => (
              <button
                key={p.name}
                className="filter-btn text-xs"
                onClick={() => {
                  setText(p.make(n).join('\n'));
                  if (!name.trim()) setName(p.name.replace('N', String(n)).replace('1–', '1–'));
                }}
              >
                {p.name}
              </button>
            ))}
            <label className="flex items-center gap-1 text-xs text-muted">
              N＝
              <input className="input w-16 py-0.5 text-xs" type="number" min={2} max={100} value={n} onChange={(e) => setN(Math.min(100, Math.max(2, Number(e.target.value) || 2)))} />
            </label>
          </div>
        </div>
      </div>
    </Modal>
  );
}
