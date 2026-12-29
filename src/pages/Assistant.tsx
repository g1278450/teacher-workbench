// v0.12.0 AI 小幫手：問 Gemini 各種導師的疑難雜症
// 對話存在這個班的資料裡（跟著帳號同步）；送出前自動把班上學生的姓名換成代號
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo, type LedgerEntry } from '../db';
import { useToast } from '../components/Toast';
import { aiAvailable, askAI, maskNames, SYSTEM_TEACHER, type AiMsg } from '../lib/ai';
import { todayStr } from '../lib/date';

export const CHAT_MODULE = 'ai-chat';
type Chat = { title: string; messages: AiMsg[] };

const QUICK = [
  '班上有孩子常常上課講話、影響別人，有什麼溫和但有效的做法？',
  '幫我寫一則給家長的聯絡簿訊息：孩子最近作業常常缺交，想請家長協助。',
  '幫我設計一個 40 分鐘、適合三年級的「認識情緒」班會活動。',
  '學生在下課時起衝突、打架了，處理流程和要注意什麼？',
  '幫我想 10 個不花錢的班級獎勵。',
  '怎麼跟一位很常在晚上傳訊息的家長，溫和地設定聯絡時間？',
];

export function Assistant({ cls }: { cls: ClassInfo }) {
  const toast = useToast();
  const chats = useLiveQuery(
    () => db.ledger.where('[classId+module]').equals([cls.id!, CHAT_MODULE]).reverse().sortBy('createdAt'),
    [cls.id],
  );
  const names = useLiveQuery(async () => (await db.students.where('classId').equals(cls.id!).toArray()).map((s) => s.name), [cls.id]) ?? [];
  const [openId, setOpenId] = useState<number | null>(null);
  const [draft, setDraft] = useState<AiMsg[]>([]); // 還沒存的新對話
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState<string>('');
  const endRef = useRef<HTMLDivElement>(null);

  const open = chats?.find((c) => c.id === openId);
  const messages: AiMsg[] = open ? ((open.data as unknown as Chat).messages ?? []) : draft;

  useEffect(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), [messages.length, busy]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    if (!aiAvailable()) return toast('要登入後才能使用 AI', 'error');
    setInput('');
    const next: AiMsg[] = [...messages, { role: 'user', text: q }];
    // 先存使用者的問題
    let id = openId;
    if (id) await db.ledger.update(id, { data: { title: (open!.data as unknown as Chat).title, messages: next } });
    else {
      setDraft(next);
      id = (await db.ledger.add({ classId: cls.id!, module: CHAT_MODULE, date: todayStr(), data: { title: q.slice(0, 30), messages: next }, createdAt: Date.now() })) as number;
      setOpenId(id);
      setDraft([]);
    }
    setBusy(true);
    // 隱私：姓名換成代號再送出
    const m = maskNames(next.map((x) => x.text).join('\u0000'), names);
    const masked = m.text.split('\u0000').map((t, i) => ({ role: next[i].role, text: t }));
    const r = await askAI({ system: SYSTEM_TEACHER, messages: masked });
    setBusy(false);
    const reply: AiMsg = r.ok ? { role: 'model', text: m.unmask(r.text) } : { role: 'model', text: `⚠️ ${r.reason}` };
    const cur = await db.ledger.get(id);
    const curMsgs = ((cur?.data as unknown as Chat)?.messages ?? next) as AiMsg[];
    await db.ledger.update(id, { data: { title: (cur?.data as unknown as Chat)?.title ?? q.slice(0, 30), messages: [...curMsgs, reply] } });
    if (r.ok && r.used && r.limit) setUsage(`今天已用 ${r.used} / ${r.limit} 次`);
  };

  const remove = async (c: LedgerEntry) => {
    if (!confirm(`刪除對話「${(c.data as unknown as Chat).title}」？`)) return;
    await db.ledger.delete(c.id!);
    if (openId === c.id) setOpenId(null);
  };

  return (
    <div className="flex h-[calc(100vh-7rem)] gap-4">
      {/* 左：對話列表 */}
      <aside className="card hidden w-60 shrink-0 flex-col overflow-hidden p-3 md:flex">
        <button
          className="btn-primary mb-3 w-full"
          onClick={() => {
            setOpenId(null);
            setDraft([]);
          }}
        >
          ＋ 新對話
        </button>
        <div className="flex-1 space-y-1 overflow-auto text-sm">
          {chats?.map((c) => (
            <div key={c.id} className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 ${c.id === openId ? 'bg-brand-soft' : 'hover:bg-paper'}`}>
              <button className="flex-1 truncate text-left" onClick={() => setOpenId(c.id!)} title={(c.data as unknown as Chat).title}>
                {(c.data as unknown as Chat).title}
              </button>
              <button className="hidden text-xs text-muted hover:text-danger group-hover:block" onClick={() => remove(c)}>
                ✕
              </button>
            </div>
          ))}
          {chats && !chats.length && <p className="px-2 text-xs text-muted">還沒有對話</p>}
        </div>
      </aside>

      {/* 右：對話 */}
      <section className="card flex min-w-0 flex-1 flex-col overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <div>
            <h1 className="text-lg font-black">🤖 AI 小幫手</h1>
            <p className="text-xs text-muted">班級經營、親師溝通、活動設計、教案……什麼都可以問（Cloudflare Workers AI／Google Gemini）</p>
          </div>
          <span className="text-xs text-muted">{usage}</span>
        </div>

        <div className="flex-1 space-y-4 overflow-auto px-5 py-4">
          {!messages.length && (
            <div className="mx-auto max-w-2xl space-y-4 pt-4">
              <div className="rounded-2xl bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
                🔒 <b>隱私提醒</b>：班上學生的姓名，送出前會自動換成「〔學生1〕」這類代號，回答回來再換回名字。
                但其他個資（身分證、住址、電話、家庭狀況細節）請不要輸入。AI 的回答僅供參考，涉及法規、通報請以學校規定為準。
              </div>
              <div className="text-sm font-bold text-muted">可以這樣問：</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {QUICK.map((q) => (
                  <button key={q} className="rounded-xl border border-line p-3 text-left text-sm hover:border-ink/40" onClick={() => send(q)}>
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : ''}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed ${m.role === 'user' ? 'bg-brand-soft' : 'bg-paper'}`}>
                {m.role === 'user' ? <div className="whitespace-pre-wrap">{m.text}</div> : <Markdown text={m.text} />}
                {m.role === 'model' && !m.text.startsWith('⚠️') && (
                  <button
                    className="mt-2 text-xs text-muted hover:text-ink"
                    onClick={() => navigator.clipboard.writeText(m.text).then(() => toast('已複製'))}
                  >
                    📋 複製
                  </button>
                )}
              </div>
            </div>
          ))}
          {busy && <div className="animate-pulse text-sm text-muted">🤖 想一下……</div>}
          <div ref={endRef} />
        </div>

        <form
          className="flex gap-2 border-t border-line p-3"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <textarea
            className="input flex-1 resize-none"
            rows={2}
            placeholder="輸入問題，Enter 送出、Shift+Enter 換行"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(input);
              }
            }}
          />
          <button className="btn-primary self-end" disabled={busy || !input.trim()}>
            送出
          </button>
        </form>
      </section>
    </div>
  );
}

// ───── 簡單的 Markdown 顯示（標題、粗體、條列、編號） ─────
function inline(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : <Fragment key={i}>{p}</Fragment>));
}
export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const L = list;
    out.push(
      L.ordered ? (
        <ol key={out.length} className="my-1 list-decimal space-y-1 pl-6">
          {L.items.map((t, i) => (
            <li key={i}>{inline(t)}</li>
          ))}
        </ol>
      ) : (
        <ul key={out.length} className="my-1 list-disc space-y-1 pl-6">
          {L.items.map((t, i) => (
            <li key={i}>{inline(t)}</li>
          ))}
        </ul>
      ),
    );
    list = null;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    const ul = line.match(/^\s*[-*•]\s+(.*)/);
    const ol = line.match(/^\s*\d+[.)、]\s+(.*)/);
    if (ul || ol) {
      const ordered = !!ol;
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      list.items.push((ul ?? ol)![1]);
      continue;
    }
    flush();
    const h = line.match(/^#{1,4}\s+(.*)/);
    if (h) out.push(<div key={out.length} className="mb-1 mt-3 font-black">{inline(h[1])}</div>);
    else if (line.trim() === '---') out.push(<hr key={out.length} className="my-2 border-line" />);
    else if (line.trim()) out.push(<p key={out.length} className="my-1">{inline(line)}</p>);
  }
  flush();
  return <div>{out}</div>;
}
