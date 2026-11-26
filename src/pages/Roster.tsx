import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteStudents, type ClassInfo, type Gender, type Student } from '../db';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { exportRoster } from '../lib/excel';
import type { PageKey } from '../nav';

type Draft = Omit<Student, 'id' | 'classId' | 'createdAt'>;
const emptyDraft = (seatNo: number): Draft => ({
  seatNo,
  name: '',
  gender: '',
  height: undefined,
  weight: undefined,
  role: '',
  tags: [],
  groupNo: undefined,
  parentName: '',
  parentPhone: '',
  address: '',
  note: '',
});

export function Roster({ cls, onNavigate }: { cls: ClassInfo; onNavigate: (p: PageKey) => void }) {
  const toast = useToast();
  const students = useLiveQuery(() => db.students.where('classId').equals(cls.id!).sortBy('seatNo'), [cls.id]) ?? [];
  const [q, setQ] = useState('');
  const [fGender, setFGender] = useState<Gender | 'all'>('all');
  const [fGroup, setFGroup] = useState<number | 'all'>('all');
  const [fTag, setFTag] = useState<string | 'all'>('all');
  const [editing, setEditing] = useState<{ id?: number; draft: Draft } | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [confirmDel, setConfirmDel] = useState<number[] | null>(null);

  const groups = [...new Set(students.map((s) => s.groupNo).filter((g): g is number => !!g))].sort((a, b) => a - b);
  const usedTags = [...new Set(students.flatMap((s) => s.tags))];

  const shown = useMemo(() => {
    const k = q.trim();
    return students.filter(
      (s) =>
        (!k || s.name.includes(k) || String(s.seatNo) === k || s.role.includes(k)) &&
        (fGender === 'all' || s.gender === fGender) &&
        (fGroup === 'all' || s.groupNo === fGroup) &&
        (fTag === 'all' || s.tags.includes(fTag)),
    );
  }, [students, q, fGender, fGroup, fTag]);

  const nextSeat = Math.max(0, ...students.map((s) => s.seatNo)) + 1;
  const stats = [
    { label: '班級人數', value: students.length, unit: '人' },
    {
      label: '男生／女生',
      value: `${students.filter((s) => s.gender === '男').length}／${students.filter((s) => s.gender === '女').length}`,
      unit: '',
    },
    { label: '幹部', value: students.filter((s) => s.role).length, unit: '人' },
    { label: '需要關注', value: students.filter((s) => s.tags.includes('需要關注')).length, unit: '人', alert: true },
  ];

  const save = async () => {
    if (!editing) return;
    const d = { ...editing.draft, name: editing.draft.name.trim() };
    const dup = students.find((s) => s.seatNo === d.seatNo && s.id !== editing.id);
    if (dup) return toast(`座號 ${d.seatNo} 已經是 ${dup.name}`, 'error');
    if (editing.id) await db.students.update(editing.id, d);
    else await db.students.add({ ...d, classId: cls.id!, createdAt: Date.now() });
    toast(editing.id ? '已更新' : `已新增 ${d.name}`);
    setEditing(null);
  };

  const doDelete = async () => {
    if (!confirmDel) return;
    await deleteStudents(confirmDel);
    toast(`已刪除 ${confirmDel.length} 位學生`);
    setSelected(new Set());
    setConfirmDel(null);
  };

  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const allChecked = shown.length > 0 && shown.every((s) => selected.has(s.id!));
  const filtering = fGender !== 'all' || fGroup !== 'all' || fTag !== 'all' || q.trim();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">班級名單</h1>
          <p className="page-sub">其他功能（作業、考勤、座位、評語）都會用這份名單。</p>
        </div>
        <div className="flex gap-2">
          <button className="btn" onClick={() => onNavigate('import')}>
            匯入 Excel
          </button>
          <button className="btn" disabled={!students.length} onClick={() => exportRoster(students, cls.name)}>
            匯出 Excel
          </button>
          <button className="btn-primary" onClick={() => setEditing({ draft: emptyDraft(nextSeat) })}>
            ＋ 新增學生
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 overflow-hidden rounded-2xl border border-line bg-card">
        {stats.map((s, i) => (
          <div key={s.label} className={`px-5 py-4 ${i ? 'border-l border-line' : ''}`}>
            <div className="text-xs text-muted">{s.label}</div>
            <div className={`mt-1 text-2xl font-bold tabular-nums ${s.alert && Number(s.value) > 0 ? 'text-danger' : ''}`}>
              {s.value}
              {s.unit && <span className="ml-1 text-sm font-normal text-ink">{s.unit}</span>}
            </div>
          </div>
        ))}
      </div>

      <div className="card p-0">
        <div className="space-y-2 border-b border-line px-5 py-3">
          <div className="flex items-center gap-3">
            <input className="input max-w-xs" placeholder="搜尋姓名、座號、職務" value={q} onChange={(e) => setQ(e.target.value)} />
            {filtering && (
              <span className="text-xs text-muted">
                符合 {shown.length} 人
                <button
                  className="ml-2 underline-offset-2 hover:underline"
                  onClick={() => {
                    setQ('');
                    setFGender('all');
                    setFGroup('all');
                    setFTag('all');
                  }}
                >
                  清除篩選
                </button>
              </span>
            )}
            {selected.size > 0 && (
              <button className="btn-danger ml-auto" onClick={() => setConfirmDel([...selected])}>
                刪除已選 {selected.size} 人
              </button>
            )}
          </div>
          {students.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <FilterRow label="性別" value={fGender} options={['男', '女'] as Gender[]} onChange={setFGender} />
              {groups.length > 0 && (
                <FilterRow label="小組" value={fGroup} options={groups} format={(g) => `第 ${g} 組`} onChange={setFGroup} />
              )}
              {usedTags.length > 0 && <FilterRow label="標籤" value={fTag} options={usedTags} onChange={setFTag} />}
            </div>
          )}
        </div>

        {students.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted">還沒有學生，按右上角新增或匯入 Excel</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-line">
                <th className="w-10 px-5 py-2">
                  <input
                    type="checkbox"
                    checked={allChecked}
                    onChange={() => setSelected(allChecked ? new Set() : new Set(shown.map((s) => s.id!)))}
                    aria-label="全選"
                  />
                </th>
                <th className="w-12 py-2">座號</th>
                <th className="py-2">姓名</th>
                <th className="w-10 py-2">性別</th>
                <th className="w-12 py-2">身高</th>
                <th className="w-12 py-2">體重</th>
                <th className="py-2">職務</th>
                <th className="w-12 py-2">小組</th>
                <th className="py-2">標籤</th>
                <th className="py-2">家長電話</th>
                <th className="w-24 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.id} className="group border-b border-line/60 last:border-0 hover:bg-brand-soft/30">
                  <td className="px-5 py-2">
                    <input type="checkbox" checked={selected.has(s.id!)} onChange={() => toggle(s.id!)} aria-label={`選取 ${s.name}`} />
                  </td>
                  <td className="tabular-nums text-muted">{s.seatNo}</td>
                  <td>
                    <span className="flex items-center gap-2 font-medium">
                      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-soft text-xs font-bold">{s.name.slice(-1)}</span>
                      {s.name}
                    </span>
                  </td>
                  <td>{s.gender}</td>
                  <td className="tabular-nums">{s.height ?? ''}</td>
                  <td className="tabular-nums">{s.weight ?? ''}</td>
                  <td>{s.role}</td>
                  <td className="tabular-nums">{s.groupNo ?? ''}</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {s.tags.map((t) => (
                        <span key={t} className={`chip ${t === '需要關注' ? 'bg-danger/10 text-danger' : 'bg-paper'}`}>
                          {t}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="tabular-nums text-muted">{s.parentPhone}</td>
                  <td className="pr-5 text-right opacity-0 transition group-hover:opacity-100">
                    <button
                      className="mr-3 text-xs underline-offset-2 hover:underline"
                      onClick={() => {
                        const { id, classId, createdAt, ...draft } = s;
                        setEditing({ id, draft });
                      }}
                    >
                      編輯
                    </button>
                    <button className="text-xs text-danger underline-offset-2 hover:underline" onClick={() => setConfirmDel([s.id!])}>
                      刪除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editing && (
        <StudentModal
          cls={cls}
          title={editing.id ? `編輯 ${editing.draft.name}` : '新增學生'}
          draft={editing.draft}
          onChange={(draft) => setEditing({ ...editing, draft })}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      )}

      {confirmDel && (
        <Modal
          title="確定刪除？"
          onClose={() => setConfirmDel(null)}
          footer={
            <>
              <button className="btn" onClick={() => setConfirmDel(null)}>
                取消
              </button>
              <button className="btn-danger" onClick={doDelete}>
                確定刪除
              </button>
            </>
          }
        >
          <p className="text-sm">
            將刪除 <b>{students.filter((s) => confirmDel.includes(s.id!)).map((s) => s.name).join('、')}</b>
            ，連同他們的考勤、作業、積分、成績和各種台帳紀錄。這個動作無法復原。
          </p>
        </Modal>
      )}
    </div>
  );
}

function FilterRow<T extends string | number>(props: {
  label: string;
  value: T | 'all';
  options: T[];
  format?: (v: T) => string;
  onChange: (v: T | 'all') => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-muted">{props.label}</span>
      <button className="filter-btn" aria-pressed={props.value === 'all'} onClick={() => props.onChange('all')}>
        全部
      </button>
      {props.options.map((o) => (
        <button key={String(o)} className="filter-btn" aria-pressed={props.value === o} onClick={() => props.onChange(o)}>
          {props.format ? props.format(o) : String(o)}
        </button>
      ))}
    </div>
  );
}

function StudentModal(props: {
  cls: ClassInfo;
  title: string;
  draft: Draft;
  onChange: (d: Draft) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const d = props.draft;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => props.onChange({ ...d, [k]: v });
  const [newTag, setNewTag] = useState('');
  const tagChoices = [...new Set([...props.cls.options.tags, ...d.tags])];
  const toggleTag = (t: string) => set('tags', d.tags.includes(t) ? d.tags.filter((x) => x !== t) : [...d.tags, t]);
  const valid = d.name.trim() && d.seatNo > 0;

  return (
    <Modal
      title={props.title}
      onClose={props.onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={props.onClose}>
            取消
          </button>
          <button className="btn-primary" disabled={!valid} onClick={props.onSave}>
            儲存
          </button>
        </>
      }
    >
      <form
        className="grid grid-cols-4 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) props.onSave();
        }}
      >
        <div>
          <label className="label">座號 *</label>
          <input className="input" type="number" min={1} value={d.seatNo || ''} onChange={(e) => set('seatNo', Number(e.target.value))} />
        </div>
        <div className="col-span-2">
          <label className="label">姓名 *</label>
          <input className="input" autoFocus value={d.name} onChange={(e) => set('name', e.target.value)} />
        </div>
        <div>
          <label className="label">性別</label>
          <select className="input" value={d.gender} onChange={(e) => set('gender', e.target.value as Gender)}>
            <option value="">未填</option>
            <option>男</option>
            <option>女</option>
          </select>
        </div>
        <div>
          <label className="label">身高 (cm)</label>
          <input
            className="input"
            type="number"
            value={d.height ?? ''}
            onChange={(e) => set('height', e.target.value ? Number(e.target.value) : undefined)}
          />
        </div>
        <div>
          <label className="label">體重 (kg)</label>
          <input
            className="input"
            type="number"
            step="0.1"
            value={d.weight ?? ''}
            onChange={(e) => set('weight', e.target.value ? Number(e.target.value) : undefined)}
          />
        </div>
        <div>
          <label className="label">職務</label>
          <input className="input" list="role-options" value={d.role} onChange={(e) => set('role', e.target.value)} />
          <datalist id="role-options">
            {props.cls.options.roles.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="label">小組</label>
          <input
            className="input"
            type="number"
            min={1}
            value={d.groupNo ?? ''}
            onChange={(e) => set('groupNo', e.target.value ? Number(e.target.value) : undefined)}
          />
        </div>

        <div className="col-span-4">
          <label className="label">標籤（點一下選取，期末評語和關注名單會用到）</label>
          <div className="flex flex-wrap items-center gap-1.5">
            {tagChoices.map((t) => (
              <button type="button" key={t} className="filter-btn" aria-pressed={d.tags.includes(t)} onClick={() => toggleTag(t)}>
                {t}
              </button>
            ))}
            <input
              className="input w-28 py-1 text-xs"
              placeholder="＋自訂標籤"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const t = newTag.trim();
                  if (t && !d.tags.includes(t)) set('tags', [...d.tags, t]);
                  setNewTag('');
                }
              }}
            />
          </div>
        </div>

        <div>
          <label className="label">家長姓名</label>
          <input className="input" value={d.parentName} onChange={(e) => set('parentName', e.target.value)} />
        </div>
        <div>
          <label className="label">家長電話</label>
          <input className="input" value={d.parentPhone} onChange={(e) => set('parentPhone', e.target.value)} />
        </div>
        <div className="col-span-2">
          <label className="label">地址（家訪用）</label>
          <input className="input" value={d.address} onChange={(e) => set('address', e.target.value)} />
        </div>
        <div className="col-span-4">
          <label className="label">備註</label>
          <textarea className="input" rows={2} value={d.note} onChange={(e) => set('note', e.target.value)} />
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
