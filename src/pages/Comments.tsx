import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo, type LedgerEntry } from '../db';
import { draftComment, PHRASES, TEMPLATES, termKey, useClassFacts, type StudentFacts } from '../lib/facts';

const WHOLE = '__whole'; // 片語庫的「整段範本」分頁
import { takeFocusStudent } from '../lib/focus';
import { todayStr } from '../lib/date';
import { exportRows } from '../lib/excel';
import { useToast } from '../components/Toast';
import { Empty } from '../components/ui';
import { celebrate } from '../fx/Celebrate';

export const COMMENTS_MODULE = 'comments';
type CEntry = LedgerEntry & { data: { term: string; text: string } };

const TARGET = { min: 60, max: 150 }; // 建議字數

export function Comments({ cls }: { cls: ClassInfo }) {
  const toast = useToast();
  const data = useClassFacts(cls);
  const term = termKey(cls);
  const entries = (useLiveQuery(() => db.ledger.where('[classId+module]').equals([cls.id!, COMMENTS_MODULE]).toArray(), [cls.id]) ?? []) as CEntry[];
  const events = useLiveQuery(() => db.ledger.where('[classId+module]').equals([cls.id!, 'events']).toArray(), [cls.id]) ?? [];
  const mine = useMemo(() => new Map(entries.filter((e) => e.data.term === term).map((e) => [e.studentId!, e])), [entries, term]);
  const [sel, setSel] = useState<number | null>(() => takeFocusStudent());
  const [filter, setFilter] = useState<'all' | 'todo' | 'done'>('all');

  if (!data) return null;
  const { students, facts } = data;
  const done = students.filter((s) => mine.get(s.id!)?.data.text.trim()).length;

  const head = (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="page-title">期末評語</h1>
        <p className="page-sub">
          {cls.schoolYear} 學年度{cls.semester}・左邊看這位學生的重點，右邊寫評語。可以用片語庫或「依資料產生草稿」起個頭。
        </p>
      </div>
      {!!students.length && (
        <button
          className="btn"
          onClick={() =>
            exportRows(
              `${cls.name}_期末評語_${todayStr()}.xlsx`,
              ['座號', '姓名', '評語', '字數'],
              students.map((s) => {
                const t = mine.get(s.id!)?.data.text ?? '';
                return [s.seatNo, s.name, t, t.length];
              }),
            )
          }
        >
          匯出 Excel
        </button>
      )}
    </div>
  );

  if (!students.length)
    return (
      <div className="space-y-5">
        {head}
        <div className="card">
          <Empty>先到「班級名單」加入學生</Empty>
        </div>
      </div>
    );

  const current = facts.get(sel ?? -1) ?? facts.get(students.find((s) => !mine.get(s.id!)?.data.text.trim())?.id ?? students[0].id!)!;
  const list = students.filter((s) => {
    const has = !!mine.get(s.id!)?.data.text.trim();
    return filter === 'all' || (filter === 'done' ? has : !has);
  });
  const idx = students.findIndex((s) => s.id === current.s.id);
  const goNext = () => {
    const rest = [...students.slice(idx + 1), ...students.slice(0, idx)];
    const n = rest.find((s) => !mine.get(s.id!)?.data.text.trim()) ?? students[(idx + 1) % students.length];
    setSel(n.id!);
  };

  const save = async (text: string) => {
    const e = mine.get(current.s.id!);
    const wasDone = done;
    if (e) await db.ledger.update(e.id!, { data: { ...e.data, text }, date: todayStr() });
    else await db.ledger.add({ classId: cls.id!, module: COMMENTS_MODULE, date: todayStr(), studentId: current.s.id!, data: { term, text }, createdAt: Date.now() });
    const nowDone = wasDone + (e?.data.text.trim() ? 0 : text.trim() ? 1 : 0);
    if (nowDone === students.length && wasDone < students.length) celebrate({ kind: 'burst', text: '全班評語寫完了！', sub: `${students.length} 位同學` });
  };

  return (
    <div className="space-y-5">
      {head}
      {/* 進度 */}
      <div className="card flex items-center gap-4 py-3">
        <span className="text-sm font-bold">進度</span>
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-paper">
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(done / students.length) * 100}%` }} />
        </div>
        <span className="text-sm tabular-nums">
          {done} / {students.length} 位
        </span>
      </div>

      <div className="flex items-start gap-4">
        <div className="card sticky top-4 w-48 shrink-0 p-2">
          <div className="mb-2 flex gap-1">
            {(
              [
                ['all', '全部'],
                ['todo', '未寫'],
                ['done', '已寫'],
              ] as const
            ).map(([v, l]) => (
              <button key={v} className="filter-btn flex-1" aria-pressed={filter === v} onClick={() => setFilter(v)}>
                {l}
              </button>
            ))}
          </div>
          <div className="max-h-[65vh] space-y-0.5 overflow-y-auto">
            {list.map((s) => {
              const has = !!mine.get(s.id!)?.data.text.trim();
              return (
                <button
                  key={s.id}
                  onClick={() => setSel(s.id!)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${current.s.id === s.id ? 'bg-ink text-white' : 'hover:bg-brand-soft/50'}`}
                >
                  <span className={`w-5 text-right text-xs tabular-nums ${current.s.id === s.id ? 'text-white/70' : 'text-muted'}`}>{s.seatNo}</span>
                  <span className="flex-1">{s.name}</span>
                  {has && <span className="text-xs text-emerald-500">✓</span>}
                </button>
              );
            })}
            {!list.length && <p className="py-4 text-center text-xs text-muted">{filter === 'todo' ? '全部寫完了 🎉' : '還沒有'}</p>}
          </div>
        </div>

        <FactsPanel f={current} />

        <Editor
          key={current.s.id}
          f={current}
          initial={mine.get(current.s.id!)?.data.text ?? ''}
          onSave={save}
          onNext={goNext}
          onDraft={() => draftComment(current, events)}
          toast={toast}
        />
      </div>
    </div>
  );
}

/** 寫評語時參考的重點 */
function FactsPanel({ f }: { f: StudentFacts }) {
  const lastEx = [...f.exams].reverse().find((e) => e.avgPct !== null);
  const items: [string, string][] = [
    ['職務', f.s.role || '—'],
    ['標籤', f.s.tags.join('、') || '—'],
    ['出勤', f.attendance.rolledDays ? (f.attendance.absentDays ? `缺席 ${f.attendance.absentDays} 天` : '全勤') : '—'],
    ['作業', f.hw.rate !== null ? `繳交 ${Math.round(f.hw.rate * 100)}%・甲 ${f.hw.grades.甲} 次` : '—'],
    ['積分', `${f.points.net > 0 ? '+' : ''}${f.points.net}（加 ${f.points.plus}／扣 ${f.points.minus}）`],
    ['常被加分', f.points.topPlus.map(([r, n]) => `${r}×${n}`).join('、') || '—'],
    ['常被扣分', f.points.topMinus.map(([r, n]) => `${r}×${n}`).join('、') || '—'],
    ['最近考試', lastEx ? `${lastEx.name} ${lastEx.avgPct!.toFixed(1)} 分・第 ${lastEx.rank} 名` : '—'],
  ];
  const highlights = f.records.filter((r) => r.module === 'events' || r.module === 'talks').slice(0, 3);
  return (
    <div className="card w-64 shrink-0 space-y-3">
      <div>
        <div className="text-xl font-bold">{f.s.name}</div>
        <div className="text-xs text-muted">{f.s.seatNo} 號・這學期的重點</div>
      </div>
      <dl className="space-y-1.5 text-sm">
        {items.map(([k, v]) => (
          <div key={k} className="flex gap-2">
            <dt className="w-16 shrink-0 text-xs leading-5 text-muted">{k}</dt>
            <dd className="min-w-0 flex-1">{v}</dd>
          </div>
        ))}
      </dl>
      {!!highlights.length && (
        <div className="border-t border-line pt-2">
          <div className="mb-1 text-xs text-muted">相關紀錄</div>
          <ul className="space-y-1 text-xs">
            {highlights.map((r) => (
              <li key={r.id} className="line-clamp-2">
                ・{String(r.data.title ?? r.data.content ?? '')}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Editor({
  f,
  initial,
  onSave,
  onNext,
  onDraft,
  toast,
}: {
  f: StudentFacts;
  initial: string;
  onSave: (t: string) => Promise<void>;
  onNext: () => void;
  onDraft: () => string;
  toast: (t: string, k?: 'ok' | 'error') => void;
}) {
  const [text, setText] = useState(initial);
  const [cat, setCat] = useState(Object.keys(PHRASES)[0]);
  const [askReplace, setAskReplace] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const dirty = text !== initial;

  // 停止打字 1.5 秒自動存
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => onSave(text), 1500);
    return () => clearTimeout(t);
  }, [text, dirty, onSave]);
  // 切到別的學生時，還沒存的先存起來
  const latest = useRef({ text, dirty, onSave });
  latest.current = { text, dirty, onSave };
  useEffect(
    () => () => {
      const l = latest.current;
      if (l.dirty) l.onSave(l.text);
    },
    [],
  );

  const insert = (p: string) => {
    const el = ref.current;
    if (!el) return setText((t) => t + p);
    const { selectionStart: a, selectionEnd: b } = el;
    const next = text.slice(0, a) + p + text.slice(b);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + p.length, a + p.length);
    });
  };

  const draft = () => {
    if (text.trim() && !askReplace) return setAskReplace(true);
    setText(onDraft());
    setAskReplace(false);
  };

  const len = text.length;
  return (
    <div className="card min-w-0 flex-1 space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-bold">{f.s.name} 的評語</span>
        <span className={`text-xs tabular-nums ${len > TARGET.max ? 'text-danger' : len >= TARGET.min ? 'text-emerald-600' : 'text-muted'}`}>
          {len} 字（建議 {TARGET.min}–{TARGET.max} 字）
        </span>
      </div>
      <textarea
        ref={ref}
        id="comment-text"
        className="input min-h-[11rem] text-base leading-relaxed"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="從片語庫點一句開始，或按「依資料產生草稿」"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-brand" onClick={draft}>
          {askReplace ? '確定要取代目前內容？再按一次' : '✨ 依資料產生草稿'}
        </button>
        {askReplace && (
          <button className="btn" onClick={() => setAskReplace(false)}>
            取消
          </button>
        )}
        <span className="ml-auto text-xs text-muted">{dirty ? '輸入中…' : initial ? '已自動儲存' : ''}</span>
        <button
          className="btn"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              toast('已複製');
            } catch {
              ref.current?.select();
              toast('請按 Ctrl+C 複製', 'error');
            }
          }}
          disabled={!text}
        >
          複製
        </button>
        <button
          className="btn-primary"
          onClick={async () => {
            await onSave(text);
            onNext();
          }}
        >
          存好，下一位 →
        </button>
      </div>

      {/* 片語庫 */}
      <div className="rounded-xl bg-paper p-3">
        <div className="mb-2 flex flex-wrap items-center gap-1">
          {Object.keys(PHRASES).map((c) => (
            <button key={c} className="filter-btn" aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c}
            </button>
          ))}
          <span className="mx-1 h-5 w-px bg-line" />
          <button className="filter-btn" aria-pressed={cat === WHOLE} onClick={() => setCat(WHOLE)}>
            📄 整段範本
          </button>
          {cat !== WHOLE && (
            <button
              className="ml-auto rounded-lg border border-line bg-card px-2 py-1 text-xs hover:border-ink/40"
              title="從這個分類隨機挑一句（不會挑已經用過的）"
              onClick={() => {
                const pool = PHRASES[cat].filter((p) => !text.includes(p));
                if (!pool.length) return toast('這個分類的句子都用過了', 'error');
                insert(pool[Math.floor(Math.random() * pool.length)]);
              }}
            >
              🎲 隨機一句
            </button>
          )}
        </div>
        {cat === WHOLE ? (
          <div className="space-y-3">
            <p className="text-xs text-muted">挑一段最像這位學生的，點了會放進上面（原本有內容的話接在後面），再微調就好。</p>
            {Object.entries(TEMPLATES).map(([type, list]) => (
              <div key={type}>
                <div className="mb-1 text-xs font-bold text-muted">{type}</div>
                <div className="space-y-1.5">
                  {list.map((p) => (
                    <button
                      key={p}
                      onClick={() => setText((t) => (t.trim() ? t + p : p))}
                      className="block w-full rounded-lg border border-line bg-card px-3 py-2 text-left text-xs leading-relaxed transition hover:border-ink/40"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {PHRASES[cat].map((p) => (
              <button
                key={p}
                onClick={() => insert(p)}
                className={`rounded-lg border px-2 py-1 text-left text-xs transition hover:border-ink/40 ${text.includes(p) ? 'border-emerald-300 bg-emerald-50 text-muted' : 'border-line bg-card'}`}
              >
                {text.includes(p) ? '✓' : '+'} {p}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
