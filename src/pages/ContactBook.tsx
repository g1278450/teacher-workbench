// 今日聯絡簿（v0.15.0）：作業、明天要帶、考試、提醒；可以投影給學生抄，或複製貼到 LINE
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ClassInfo } from '../db';
import { DateNav } from '../components/ui';
import { useToast } from '../components/Toast';
import { shortDate, todayStr } from '../lib/date';
import {
  contactText,
  emptyContact,
  homeworkLines,
  isEmpty,
  loadContact,
  loadPrevContact,
  saveContact,
  SECTIONS,
  type ContactData,
  type Section,
} from '../lib/contactbook';
import { Stage } from './tools/Stage';

export function ContactBook({ cls }: { cls: ClassInfo }) {
  const toast = useToast();
  const [date, setDate] = useState(todayStr());
  const [big, setBig] = useState(false);
  const stored = useLiveQuery(() => loadContact(cls, date).then((r) => ({ ...r, date })), [cls.id, date]); // 帶著日期，避免換日期瞬間拿到前一天的
  const hwFromLog = useLiveQuery(() => homeworkLines(cls, date), [cls.id, date]);
  const [data, setData] = useState<ContactData>(emptyContact());
  const [loadedFor, setLoadedFor] = useState('');
  const idRef = useRef<number | undefined>();
  const timer = useRef<number>();

  // 換日期時載入那天的內容
  useEffect(() => {
    if (!stored || stored.date !== date || loadedFor === date) return;
    idRef.current = stored.id;
    setData(stored.data);
    setLoadedFor(date);
  }, [stored, date, loadedFor]);

  // 打字停 0.8 秒自動存；存檔排隊，避免同一天新增兩筆
  const pending = useRef<{ date: string; data: ContactData } | null>(null);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const flush = () => {
    clearTimeout(timer.current);
    const p = pending.current;
    pending.current = null;
    if (!p) return chain.current;
    chain.current = chain.current.then(async () => {
      idRef.current = (await saveContact(cls, idRef.current, p.date, p.data)) as number | undefined;
    });
    return chain.current;
  };
  const update = (next: ContactData) => {
    setData(next);
    pending.current = { date, data: next };
    clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 800);
  };
  const changeDate = async (d: string) => {
    await flush(); // 先把這天的存好，再換日期
    setDate(d);
  };
  useEffect(() => () => void flush(), []);

  if (!stored || loadedFor !== date) return null;

  const setLines = (k: Section, xs: string[]) => update({ ...data, [k]: xs });
  const addLine = (k: Section, text = '') => setLines(k, [...data[k], text]);
  const newHw = (hwFromLog ?? []).filter((x) => !data.hw.includes(x));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(contactText(cls.name, date, data));
      toast('複製好了，可以貼到 LINE 群組');
    } catch {
      toast('複製失敗，請改用投影', 'error');
    }
  };
  const usePrev = async () => {
    const prev = await loadPrevContact(cls, date);
    if (!prev) return toast('之前沒有寫過聯絡簿', 'error');
    // 作業和考試每天不一樣，只沿用「明天要帶」和「提醒事項」
    update({ ...data, bring: [...data.bring, ...prev.data.bring.filter((x) => !data.bring.includes(x))], note: [...data.note, ...prev.data.note.filter((x) => !data.note.includes(x))] });
    toast(`沿用了 ${shortDate(prev.date)} 的「明天要帶」和「提醒事項」`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">今日聯絡簿</h1>
          <p className="mt-1 text-sm text-muted">寫好按「投影」讓學生抄，或「複製文字」貼到 LINE。打字會自動存，換日期可以看以前的。</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateNav value={date} onChange={changeDate} />
          <button className="btn" disabled={isEmpty(data)} onClick={copy}>
            📋 複製文字
          </button>
          <button className="btn-primary" disabled={isEmpty(data)} onClick={() => setBig(true)}>
            ⛶ 投影
          </button>
        </div>
      </div>

      {big ? (
        <Stage big onClose={() => setBig(false)}>
          <BoardView title={`${shortDate(date)} 聯絡簿`} data={data} />
        </Stage>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 text-sm">
            {newHw.length > 0 && (
              <button className="btn border-brand bg-brand-soft" onClick={() => update({ ...data, hw: [...data.hw.filter((x) => x.trim()), ...newHw] })}>
                ⬇ 帶入作業登記的 {newHw.length} 項作業
              </button>
            )}
            <button className="btn" onClick={usePrev}>
              ↻ 沿用上一次的「要帶」和「提醒」
            </button>
            {!isEmpty(data) && (
              <button className="text-muted underline-offset-2 hover:text-danger hover:underline" onClick={() => confirm('清空這天的聯絡簿？') && update(emptyContact())}>
                清空
              </button>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {SECTIONS.map((s) => (
              <section key={s.key} className="card">
                <h2 className="mb-3 font-bold">
                  {s.icon} {s.label}
                </h2>
                <div className="space-y-2">
                  {data[s.key].map((line, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="w-5 text-right text-sm tabular-nums text-muted">{i + 1}.</span>
                      <input
                        className="input flex-1 py-1.5"
                        value={line}
                        placeholder={s.placeholder}
                        autoFocus={!line && i === data[s.key].length - 1}
                        onChange={(e) => setLines(s.key, data[s.key].map((x, j) => (j === i ? e.target.value : x)))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            addLine(s.key);
                          }
                        }}
                      />
                      <button className="px-1 text-muted hover:text-danger" onClick={() => setLines(s.key, data[s.key].filter((_, j) => j !== i))} aria-label="刪除這行">
                        ×
                      </button>
                    </div>
                  ))}
                  <button className="text-sm text-muted hover:text-ink" onClick={() => addLine(s.key)}>
                    ＋ 新增一行
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3">
                  {s.quick.map((q) => (
                    <button
                      key={q}
                      className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted hover:border-ink/40 hover:text-ink"
                      onClick={() => setLines(s.key, [...data[s.key].filter((x) => x.trim()), q])}
                    >
                      ＋{q}
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** 投影給學生抄：大字、編號 */
function BoardView({ title, data }: { title: string; data: ContactData }) {
  const secs = SECTIONS.filter((s) => data[s.key].some((x) => x.trim()));
  const total = secs.reduce((n, s) => n + data[s.key].filter((x) => x.trim()).length, 0);
  const size = total > 14 ? 'text-3xl' : total > 9 ? 'text-4xl' : 'text-5xl';
  return (
    <div className="space-y-8">
      <h2 className="text-center text-5xl font-black">📒 {title}</h2>
      <div className={`grid gap-x-12 gap-y-8 ${secs.length > 1 ? 'md:grid-cols-2' : ''}`}>
        {secs.map((s) => (
          <div key={s.key}>
            <div className="mb-3 text-3xl font-bold text-muted">
              {s.icon} {s.label}
            </div>
            <ol className={`space-y-3 font-bold leading-snug ${size}`}>
              {data[s.key]
                .filter((x) => x.trim())
                .map((x, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="tabular-nums text-muted">{i + 1}.</span>
                    <span>{x}</span>
                  </li>
                ))}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}
