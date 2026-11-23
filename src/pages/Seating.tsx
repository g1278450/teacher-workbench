import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo, type LedgerEntry, type Student } from '../db';
import { todayStr, shortDate } from '../lib/date';
import { exportRows } from '../lib/excel';
import { useToast } from '../components/Toast';
import { Empty } from '../components/ui';

export const SEATING_MODULE = 'seating';
interface Layout {
  name: string;
  rows: number;
  cols: number;
  seats: (number | null)[]; // 由講台那一排開始，一排一排由左到右（老師視角）
}
type SEntry = LedgerEntry & { data: Layout };

const GENDER_DOT: Record<string, string> = { 男: 'bg-sky-400', 女: 'bg-pink-400', '': 'bg-line' };

/** 依某種順序，從講台前面開始一排一排排進去 */
function fill(order: Student[], rows: number, cols: number): (number | null)[] {
  const seats: (number | null)[] = Array(rows * cols).fill(null);
  order.slice(0, rows * cols).forEach((s, i) => (seats[i] = s.id!));
  return seats;
}

function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

const ARRANGE: { key: string; label: string; run: (st: Student[], rows: number, cols: number) => (number | null)[] }[] = [
  { key: 'seat', label: '依座號', run: (st, r, c) => fill([...st].sort((a, b) => a.seatNo - b.seatNo), r, c) },
  { key: 'height', label: '矮的坐前面', run: (st, r, c) => fill([...st].sort((a, b) => (a.height ?? 999) - (b.height ?? 999)), r, c) },
  { key: 'random', label: '隨機', run: (st, r, c) => fill(shuffle(st), r, c) },
  {
    key: 'mix',
    label: '男女交錯',
    run: (st, r, c) => {
      // 棋盤格：一格男一格女，不夠的再補
      const boys = shuffle(st.filter((s) => s.gender === '男'));
      const girls = shuffle(st.filter((s) => s.gender !== '男'));
      const seats: (number | null)[] = Array(r * c).fill(null);
      for (let i = 0; i < r * c; i++) {
        const want = (Math.floor(i / c) + (i % c)) % 2 ? girls : boys;
        const other = want === boys ? girls : boys;
        const s = want.shift() ?? other.shift();
        seats[i] = s?.id ?? null;
      }
      return seats;
    },
  },
  {
    key: 'group',
    label: '依小組',
    run: (st, r, c) => fill([...st].sort((a, b) => (a.groupNo ?? 99) - (b.groupNo ?? 99) || a.seatNo - b.seatNo), r, c),
  },
];

function defaultSize(n: number) {
  const cols = n > 30 ? 7 : 6;
  return { rows: Math.max(1, Math.ceil(n / cols)), cols };
}

export function Seating({ cls }: { cls: ClassInfo }) {
  const toast = useToast();
  const students = useLiveQuery(() => db.students.where('classId').equals(cls.id!).sortBy('seatNo'), [cls.id]);
  const versions = (useLiveQuery(() => db.ledger.where('[classId+module]').equals([cls.id!, SEATING_MODULE]).toArray(), [cls.id]) ?? []) as SEntry[];
  const sorted = useMemo(() => [...versions].sort((a, b) => b.createdAt - a.createdAt), [versions]);
  const [currentId, setCurrentId] = useState<number | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [dirty, setDirty] = useState(false);
  const [studentView, setStudentView] = useState(false);
  const [picked, setPicked] = useState<number | null>(null); // 點兩下交換：先點的格子
  const [dragFrom, setDragFrom] = useState<number | 'pool' | null>(null);
  const [dragStudent, setDragStudent] = useState<number | null>(null);
  const [show, setShow] = useState<'seat' | 'height' | 'group'>('seat');

  // 第一次進來：載入最新的版本；沒有就依座號排一份
  useEffect(() => {
    if (!students || layout) return;
    if (sorted.length) {
      setCurrentId(sorted[0].id!);
      setLayout(sorted[0].data);
    } else if (students.length) {
      const { rows, cols } = defaultSize(students.length);
      setLayout({ name: '第一版', rows, cols, seats: ARRANGE[0].run(students, rows, cols) });
      setDirty(true);
    }
  }, [students, sorted, layout]);

  if (!students) return null;
  const byId = new Map(students.map((s) => [s.id!, s]));

  const head = (
    <div>
      <h1 className="page-title">座位安排</h1>
      <p className="page-sub">拖拉學生換位子，或點兩個位子互換。可以存成好幾個版本，換座位時切回來看。</p>
    </div>
  );
  if (!students.length || !layout)
    return (
      <div className="space-y-5">
        {head}
        <div className="card">
          <Empty>先到「班級名單」加入學生</Empty>
        </div>
      </div>
    );

  const seats = layout.seats.map((id) => (id !== null && byId.has(id) ? id : null)); // 已刪除的學生當空位
  const seated = new Set(seats.filter((x): x is number => x !== null));
  const pool = students.filter((s) => !seated.has(s.id!));

  const update = (l: Layout) => {
    setLayout(l);
    setDirty(true);
  };
  const setSeats = (next: (number | null)[]) => update({ ...layout, seats: next });

  const swap = (a: number, b: number) => {
    const next = [...seats];
    [next[a], next[b]] = [next[b], next[a]];
    setSeats(next);
  };
  const placeFromPool = (sid: number, idx: number) => {
    const next = [...seats];
    next[idx] = sid; // 原本坐這裡的人回到未安排
    setSeats(next);
  };
  const removeSeat = (idx: number) => {
    const next = [...seats];
    next[idx] = null;
    setSeats(next);
  };

  const resize = (rows: number, cols: number) => {
    if (rows < 1 || cols < 1 || rows > 10 || cols > 10) return;
    // 保留原本位置：依 (排, 行) 搬過去，放不下的回到未安排
    const next: (number | null)[] = Array(rows * cols).fill(null);
    for (let r = 0; r < Math.min(rows, layout.rows); r++) for (let c = 0; c < Math.min(cols, layout.cols); c++) next[r * cols + c] = seats[r * layout.cols + c];
    update({ ...layout, rows, cols, seats: next });
  };

  const save = async (asNew: boolean) => {
    if (asNew || !currentId) {
      const name = asNew && currentId ? `第 ${sorted.length + 1} 版` : layout.name;
      const data = { ...layout, name, seats };
      const id = await db.ledger.add({ classId: cls.id!, module: SEATING_MODULE, date: todayStr(), data, createdAt: Date.now() });
      setCurrentId(id);
      setLayout(data);
      toast(`已存成「${name}」`);
    } else {
      await db.ledger.update(currentId, { data: { ...layout, seats }, date: todayStr() });
      toast('已儲存');
    }
    setDirty(false);
  };

  const exportExcel = () => {
    const grid: string[][] = [];
    for (let r = 0; r < layout.rows; r++) grid.push(Array.from({ length: layout.cols }, (_, c) => byId.get(seats[r * layout.cols + c] ?? -1)?.name ?? ''));
    const body = studentView ? [...grid].reverse().map((row) => [...row].reverse()) : grid;
    const podium = ['講台', ...Array(layout.cols - 1).fill('')];
    exportRows(`${cls.name}_座位表_${todayStr()}.xlsx`, studentView ? Array(layout.cols).fill('') : podium, studentView ? [...body, podium] : body);
  };

  // 畫面順序：老師視角＝講台在上；學生視角＝講台在下、左右也相反
  const order: number[] = [];
  for (let r = 0; r < layout.rows; r++) for (let c = 0; c < layout.cols; c++) order.push(r * layout.cols + c);
  const displayed = studentView ? [...order].reverse() : order;

  const podium = <div className="mx-auto w-1/3 rounded-lg bg-ink py-1.5 text-center text-sm font-bold tracking-[0.5em] text-white">講台</div>;

  const onDrop = (idx: number) => {
    if (dragFrom === 'pool' && dragStudent !== null) placeFromPool(dragStudent, idx);
    else if (typeof dragFrom === 'number' && dragFrom !== idx) swap(dragFrom, idx);
    setDragFrom(null);
    setDragStudent(null);
  };

  const label = (s: Student) => (show === 'height' ? (s.height ? `${s.height}` : '—') : show === 'group' ? (s.groupNo ? `${s.groupNo} 組` : '—') : `${s.seatNo}`);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {head}
        <div className="flex flex-wrap items-center gap-2">
          {sorted.length > 0 && (
            <select
              className="input w-auto"
              value={currentId ?? ''}
              onChange={(e) => {
                const v = sorted.find((x) => x.id === Number(e.target.value));
                if (!v) return;
                setCurrentId(v.id!);
                setLayout(v.data);
                setDirty(false);
              }}
              aria-label="座位表版本"
            >
              {sorted.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.data.name}（{shortDate(v.date)}）
                </option>
              ))}
            </select>
          )}
          <button className="btn" onClick={exportExcel}>
            匯出 Excel
          </button>
          <button className="btn" onClick={() => save(true)}>
            另存新版本
          </button>
          <button className="btn-primary" onClick={() => save(false)} disabled={!dirty && !!currentId}>
            {dirty ? '儲存' : '已儲存'}
          </button>
        </div>
      </div>

      <div className="card flex flex-wrap items-center gap-x-5 gap-y-3 py-3 text-sm">
        <div className="flex items-center gap-2">
          <span className="text-muted">一鍵排位</span>
          {ARRANGE.map((a) => (
            <button key={a.key} className="filter-btn" onClick={() => setSeats(a.run(students, layout.rows, layout.cols))}>
              {a.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-muted">大小</span>
          <button className="filter-btn" onClick={() => resize(layout.rows - 1, layout.cols)}>
            −
          </button>
          <span className="tabular-nums">{layout.rows} 排</span>
          <button className="filter-btn" onClick={() => resize(layout.rows + 1, layout.cols)}>
            ＋
          </button>
          <button className="filter-btn" onClick={() => resize(layout.rows, layout.cols - 1)}>
            −
          </button>
          <span className="tabular-nums">{layout.cols} 行</span>
          <button className="filter-btn" onClick={() => resize(layout.rows, layout.cols + 1)}>
            ＋
          </button>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-muted">名字旁顯示</span>
          <div className="seg">
            {(
              [
                ['seat', '座號'],
                ['height', '身高'],
                ['group', '小組'],
              ] as const
            ).map(([v, l]) => (
              <button key={v} aria-pressed={show === v} onClick={() => setShow(v)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <label className="ml-auto flex items-center gap-1.5">
          <input type="checkbox" checked={studentView} onChange={(e) => setStudentView(e.target.checked)} />
          學生視角（講台在下）
        </label>
      </div>

      <div className="flex items-start gap-4">
        <div className="card min-w-0 flex-1 space-y-4">
          {!studentView && podium}
          <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))` }}>
            {displayed.map((idx) => {
              const s = seats[idx] !== null ? byId.get(seats[idx]!) : undefined;
              const isPicked = picked === idx;
              return (
                <div
                  key={idx}
                  draggable={!!s}
                  onDragStart={() => {
                    setDragFrom(idx);
                    setDragStudent(s?.id ?? null);
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => onDrop(idx)}
                  onClick={() => {
                    if (picked === null) setPicked(idx);
                    else {
                      if (picked !== idx) swap(picked, idx);
                      setPicked(null);
                    }
                  }}
                  className={`group relative flex h-16 cursor-pointer select-none flex-col items-center justify-center rounded-xl border-2 text-sm transition ${
                    isPicked ? 'border-brand bg-brand-soft' : s ? 'border-line bg-card hover:border-ink/40' : 'border-dashed border-line bg-paper/60 text-muted'
                  }`}
                >
                  {s ? (
                    <>
                      <span className={`absolute left-1.5 top-1.5 h-2 w-2 rounded-full ${GENDER_DOT[s.gender]}`} />
                      {s.tags.includes('需要關注') && <span className="absolute right-1.5 top-1 text-[10px] text-danger" title="需要關注">⚑</span>}
                      <span className="font-bold">{s.name}</span>
                      <span className="text-[11px] tabular-nums text-muted">{label(s)}</span>
                      <button
                        className="absolute -right-1.5 -top-1.5 hidden h-5 w-5 items-center justify-center rounded-full bg-ink text-xs text-white group-hover:flex"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeSeat(idx);
                        }}
                        aria-label={`${s.name} 移出座位`}
                      >
                        ×
                      </button>
                    </>
                  ) : (
                    <span className="text-xs">空位</span>
                  )}
                </div>
              );
            })}
          </div>
          {studentView && podium}
          <p className="text-xs text-muted">
            {picked !== null ? '再點另一個位子就會互換（點同一格取消）' : '小技巧：點一個位子、再點另一個位子，兩人就會互換'}
            ・<span className="inline-block h-2 w-2 rounded-full bg-sky-400" /> 男 <span className="inline-block h-2 w-2 rounded-full bg-pink-400" /> 女
          </p>
        </div>

        <div className="card w-48 shrink-0" onDragOver={(e) => e.preventDefault()} onDrop={() => typeof dragFrom === 'number' && (removeSeat(dragFrom), setDragFrom(null))}>
          <div className="mb-2 text-sm font-bold">未安排（{pool.length}）</div>
          {!pool.length ? (
            <p className="text-xs text-muted">全部都有位子了。把座位上的人拖到這裡可以移出。</p>
          ) : (
            <div className="space-y-1">
              {pool.map((s) => (
                <div
                  key={s.id}
                  draggable
                  onDragStart={() => {
                    setDragFrom('pool');
                    setDragStudent(s.id!);
                  }}
                  onClick={() => {
                    const empty = seats.findIndex((x) => x === null);
                    if (empty >= 0) placeFromPool(s.id!, empty);
                    else toast('沒有空位了，先把位子加大', 'error');
                  }}
                  className="flex cursor-grab items-center gap-2 rounded-lg border border-line px-2 py-1 text-sm hover:border-ink/40"
                  title="拖到座位上，或點一下放到第一個空位"
                >
                  <span className={`h-2 w-2 rounded-full ${GENDER_DOT[s.gender]}`} />
                  {s.name}
                  <span className="ml-auto text-xs text-muted">{s.seatNo}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
