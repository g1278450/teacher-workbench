import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo, type LedgerEntry } from '../db';
import { shortDate, todayStr } from '../lib/date';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { Empty } from '../components/ui';

export const NOTES_MODULE = 'notes';
type NoteData = {
  title: string;
  content: string;
  pinned: boolean;
  color: string;
};
type NEntry = LedgerEntry & { data: NoteData };

const COLORS: Record<string, string> = {
  yellow: 'bg-amber-50 border-amber-200',
  green: 'bg-emerald-50 border-emerald-200',
  blue: 'bg-sky-50 border-sky-200',
  pink: 'bg-pink-50 border-pink-200',
  white: 'bg-card border-line',
};
const SWATCH: Record<string, string> = { yellow: 'bg-amber-200', green: 'bg-emerald-200', blue: 'bg-sky-200', pink: 'bg-pink-200', white: 'bg-card border border-line' };

export function Notes({ cls }: { cls: ClassInfo }) {
  const notes = (useLiveQuery(() => db.ledger.where('[classId+module]').equals([cls.id!, NOTES_MODULE]).toArray(), [cls.id]) ?? []) as NEntry[];
  const students = useLiveQuery(() => db.students.where('classId').equals(cls.id!).sortBy('seatNo'), [cls.id]) ?? [];
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<NEntry | 'new' | null>(null);
  const nameOf = new Map(students.map((s) => [s.id!, s.name]));

  const k = q.trim();
  const shown = notes
    .filter((n) => !k || n.data.title.includes(k) || n.data.content.includes(k) || (n.studentId && nameOf.get(n.studentId)?.includes(k)))
    .sort((a, b) => Number(b.data.pinned) - Number(a.data.pinned) || b.date.localeCompare(a.date) || b.id! - a.id!);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">我的筆記</h1>
          <p className="page-sub">想到什麼就記下來：待辦、靈感、會議重點、要跟某位學生說的話。</p>
        </div>
        <div className="flex gap-2">
          <input className="input w-56" placeholder="搜尋筆記或學生" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn-primary" onClick={() => setEditing('new')}>
            ＋ 新筆記
          </button>
        </div>
      </div>

      {!shown.length ? (
        <div className="card">
          <Empty>{k ? '沒有符合的筆記' : '還沒有筆記，按右上角「新筆記」寫第一張'}</Empty>
        </div>
      ) : (
        <div className="columns-3 gap-4 [&>*]:mb-4">
          {shown.map((n) => (
            <button
              key={n.id}
              onClick={() => setEditing(n)}
              className={`block w-full break-inside-avoid rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${COLORS[n.data.color] ?? COLORS.white}`}
            >
              <div className="flex items-start gap-2">
                <span className="flex-1 font-bold">{n.data.title || '（沒有標題）'}</span>
                {n.data.pinned && <span title="已置頂">📌</span>}
              </div>
              {n.data.content && <p className="mt-1.5 line-clamp-[8] whitespace-pre-wrap text-sm leading-relaxed">{n.data.content}</p>}
              <div className="mt-3 flex items-center gap-2 text-xs text-muted">
                <span className="tabular-nums">{shortDate(n.date)}</span>
                {n.studentId && nameOf.get(n.studentId) && <span className="chip bg-card/80">👤 {nameOf.get(n.studentId)}</span>}
              </div>
            </button>
          ))}
        </div>
      )}

      {editing && <NoteModal cls={cls} note={editing === 'new' ? null : editing} students={students} onClose={() => setEditing(null)} />}
    </div>
  );
}

function NoteModal({ cls, note, students, onClose }: { cls: ClassInfo; note: NEntry | null; students: { id?: number; name: string; seatNo: number }[]; onClose: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<NoteData>(note?.data ?? { title: '', content: '', pinned: false, color: 'yellow' });
  const [studentId, setStudentId] = useState<number | undefined>(note?.studentId);
  const [confirmDel, setConfirmDel] = useState(false);

  const save = async () => {
    if (!d.title.trim() && !d.content.trim()) return toast('寫點什麼再存吧', 'error');
    if (note) await db.ledger.update(note.id!, { data: d, studentId });
    else await db.ledger.add({ classId: cls.id!, module: NOTES_MODULE, date: todayStr(), studentId, data: d, createdAt: Date.now() });
    toast(note ? '已更新' : '已新增');
    onClose();
  };

  return (
    <Modal
      title={note ? '編輯筆記' : '新筆記'}
      onClose={onClose}
      footer={
        <>
          {note &&
            (confirmDel ? (
              <button
                className="btn-danger mr-auto"
                onClick={async () => {
                  await db.ledger.delete(note.id!);
                  toast('已刪除');
                  onClose();
                }}
              >
                確定刪除？
              </button>
            ) : (
              <button className="btn-danger mr-auto" onClick={() => setConfirmDel(true)}>
                刪除
              </button>
            ))}
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" onClick={save}>
            儲存
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <input id="note-title" className="input text-base font-bold" placeholder="標題" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} autoFocus />
        <textarea id="note-content" className="input min-h-[10rem] leading-relaxed" placeholder="內容" value={d.content} onChange={(e) => setD({ ...d, content: e.target.value })} />
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2">
            <span className="text-muted">相關學生</span>
            <select id="note-student" className="input w-auto" value={studentId ?? ''} onChange={(e) => setStudentId(e.target.value ? Number(e.target.value) : undefined)}>
              <option value="">（無）</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.seatNo} {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-1.5">
            <span className="text-muted">顏色</span>
            {Object.keys(SWATCH).map((c) => (
              <button
                key={c}
                className={`h-5 w-5 rounded-full ${SWATCH[c]} ${d.color === c ? 'ring-2 ring-ink ring-offset-1' : ''}`}
                onClick={() => setD({ ...d, color: c })}
                aria-label={`顏色 ${c}`}
              />
            ))}
          </div>
          <label className="ml-auto flex items-center gap-1.5">
            <input type="checkbox" checked={d.pinned} onChange={(e) => setD({ ...d, pinned: e.target.checked })} />
            置頂
          </label>
        </div>
      </div>
    </Modal>
  );
}
