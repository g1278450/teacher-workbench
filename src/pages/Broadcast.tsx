import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo, type Student } from '../db';
import { Modal } from '../components/Modal';
import { Empty } from '../components/ui';
import { useToast } from '../components/Toast';
import {
  announce,
  loadBroadcast,
  CALL_MODES,
  NAME_ONLY,
  onVoiceIssue,
  preview,
  previewClip,
  RECORD_MAX_MS,
  recordUnavailable,
  saveBroadcast,
  spokenNames,
  autoSurnameLen,
  POLYPHONES,
  startRecording,
  stopBroadcast,
  useVoicePrefs,
  useZhVoices,
  type BroadcastCommand,
  type BroadcastData,
  type VoicePrefs,
} from '../lib/broadcast';

interface Calling {
  key: number;
  students: Student[]; // 空的＝只播口令（對全班）
  command: BroadcastCommand;
}

export function Broadcast({ cls }: { cls: ClassInfo }) {
  const students = useLiveQuery(() => db.students.where('classId').equals(cls.id!).sortBy('seatNo'), [cls.id]);
  const bc = useLiveQuery(() => loadBroadcast(cls), [cls.id]);
  const [prefs, setPrefs] = useVoicePrefs();
  const [cmdId, setCmdId] = useState(NAME_ONLY);
  const [calling, setCalling] = useState<Calling | null>(null);
  const [last, setLast] = useState<Omit<Calling, 'key'> | null>(null);
  const [editing, setEditing] = useState(false);
  const [modal, setModal] = useState<null | 'voice' | 'readings'>(null);
  const [multi, setMulti] = useState(false); // 多選：先勾好幾位，再一起廣播（v0.7.1）
  const [picked, setPicked] = useState<number[]>([]);
  const hideTimer = useRef<number>();
  const toast = useToast();

  // 語音念不出來：自動換了別的語音，或全部都不行 → 跳提示（v0.15.6）
  useEffect(
    () =>
      onVoiceIssue((i) =>
        i.kind === 'fallback'
          ? toast(`「${i.from}」念不出來，已自動改用「${i.to}」。想固定用這個，可以到「⚙ 聲音設定」選它。`)
          : toast('電腦語音念不出來 😢 請確認喇叭有開，或到「⚙ 聲音設定」換一個語音再試試。', 'error'),
      ),
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && stop();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stopBroadcast();
    };
  }, []);

  if (!students || !bc) return null;
  const data = bc.data;
  const save = (next: BroadcastData) => saveBroadcast(cls, bc.id, next);
  const command = data.commands.find((c) => c.id === cmdId) ?? data.commands[0];
  const shownName = (s: Student) => (prefs.callMode === 'name' ? spokenNames(s.name, data, s.id).givenShown : s.name);

  const play = async (c: Omit<Calling, 'key'>) => {
    clearTimeout(hideTimer.current);
    const key = Date.now();
    setCalling({ ...c, key });
    setLast(c);
    const people = c.students.map((s) => {
      const sp = spokenNames(s.name, data, s.id);
      return { seatNo: s.seatNo, name: sp.full, given: sp.given };
    });
    const finished = await announce({ people, command: c.command }, prefs);
    if (finished) hideTimer.current = window.setTimeout(() => setCalling((cur) => (cur?.key === key ? null : cur)), 1500);
  };
  function stop() {
    stopBroadcast();
    clearTimeout(hideTimer.current);
    setCalling(null);
  }
  const togglePick = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const pickedStudents = students.filter((s) => picked.includes(s.id!)); // 照座號念
  const playPicked = () => {
    if (!pickedStudents.length) return;
    void play({ students: pickedStudents, command });
    setPicked([]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">廣播點名</h1>
          <p className="mt-1 text-sm text-muted">先選口令，再點學生的名字，電腦會「叮咚」一聲後叫名字、說口令。要一次叫好幾位，打開「多選」。按 Esc 可以停止。</p>
        </div>
        <div className="flex gap-2">
          <button className="btn" disabled={!last} onClick={() => last && play(last)}>
            🔁 再播一次
          </button>
          <button className="btn" onClick={() => setModal('readings')}>
            名字念法
          </button>
          <button className="btn" onClick={() => setModal('voice')}>
            ⚙ 聲音設定
          </button>
        </div>
      </div>

      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">口令</h2>
          <button className="text-sm text-muted underline-offset-2 hover:underline" onClick={() => setEditing((v) => !v)}>
            {editing ? '完成' : '編輯口令／錄音'}
          </button>
        </div>
        {editing ? (
          <CommandEditor data={data} onSave={save} prefs={prefs} />
        ) : (
          <div className="flex flex-wrap gap-2">
            {data.commands.map((c) => (
              <button
                key={c.id}
                onClick={() => setCmdId(c.id)}
                title={c.text}
                className={`max-w-xs truncate rounded-full border px-4 py-2 text-base transition ${c.id === command.id ? 'border-ink bg-ink text-white' : 'border-line bg-card hover:border-ink/40'}`}
              >
                {c.text.replace(/\s*\n\s*/g, ' ')}
                {c.audio && <span className="ml-1 text-xs opacity-70">🎙</span>}
              </button>
            ))}
            {command.id !== NAME_ONLY && (
              <button
                className="rounded-full border border-dashed border-line px-4 py-2 text-base text-muted hover:text-ink"
                onClick={() => play({ students: [], command })}
                title="不叫名字，直接對全班說"
              >
                📢 只播口令
              </button>
            )}
          </div>
        )}
      </section>

      <section className="card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h2 className="font-bold">
              全班名單 <span className="text-sm font-normal text-muted">{multi ? '點名字勾選，選好按「廣播」' : '點名字就廣播'}</span>
            </h2>
            <label className="flex cursor-pointer items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                checked={multi}
                onChange={(e) => {
                  setMulti(e.target.checked);
                  setPicked([]);
                }}
              />
              多選
            </label>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted">叫法</span>
            <div className="seg" role="group" aria-label="叫法">
              {CALL_MODES.map((m) => (
                <button key={m.v} aria-pressed={prefs.callMode === m.v} onClick={() => setPrefs({ callMode: m.v })}>
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {multi && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-paper px-3 py-2 text-sm">
            <span>
              已選 <b>{pickedStudents.length}</b> 位
              {pickedStudents.length > 0 && <span className="ml-1 text-muted">：{pickedStudents.map(shownName).join('、')}</span>}
            </span>
            <span className="flex-1" />
            <button className="text-xs text-muted underline-offset-2 hover:underline" disabled={!picked.length} onClick={() => setPicked([])}>
              取消選取
            </button>
            <button className="btn-primary py-1.5" disabled={!pickedStudents.length} onClick={playPicked}>
              📢 廣播{command.id !== NAME_ONLY ? `「${command.text}」` : ''}
            </button>
          </div>
        )}

        {students.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
            {students.map((s) => {
              const active = calling?.students.some((x) => x.id === s.id);
              const on = multi && picked.includes(s.id!);
              return (
                <button
                  key={s.id}
                  onClick={() => (multi ? togglePick(s.id!) : play({ students: [s], command }))}
                  aria-pressed={multi ? on : undefined}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-3 text-left text-lg transition ${
                    active ? 'border-ink bg-brand' : on ? 'border-ink bg-brand-soft' : 'border-line bg-card hover:border-ink/40 hover:bg-paper'
                  }`}
                >
                  <span className="w-7 shrink-0 text-right text-sm tabular-nums text-muted">{multi ? (on ? '✓' : s.seatNo) : s.seatNo}</span>
                  <span className="truncate font-medium">{s.name}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <Empty>還沒有學生，先到「班級名單」新增。</Empty>
        )}
      </section>

      {calling && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-6" onClick={stop}>
          <div className="max-w-5xl rounded-3xl bg-card px-16 py-12 text-center shadow-2xl">
            <div className="text-3xl">📢</div>
            {calling.students.length ? (
              <div className={`mt-3 flex flex-wrap justify-center gap-x-8 gap-y-3 font-black ${calling.students.length > 3 ? 'text-4xl' : 'text-6xl'}`}>
                {calling.students.map((s) => (
                  <span key={s.id} className="whitespace-nowrap">
                    {prefs.callMode === 'no' ? (
                      <span className="tabular-nums">{s.seatNo} 號</span>
                    ) : (
                      <>
                        {prefs.callMode === 'both' && <span className="mr-3 text-[0.65em] text-muted tabular-nums">{s.seatNo} 號</span>}
                        {shownName(s)}
                      </>
                    )}
                  </span>
                ))}
              </div>
            ) : (
              <div className="mt-3 text-3xl font-bold text-muted">全班</div>
            )}
            {calling.command.id !== NAME_ONLY && (
              <div
                className={`mt-4 inline-block max-h-[55vh] overflow-y-auto whitespace-pre-wrap break-words rounded-2xl bg-brand px-6 py-2 font-bold leading-snug ${cmdSize(calling.command.text)} ${calling.command.text.length > 20 ? 'text-left' : ''}`}
              >
                {calling.command.text}
              </div>
            )}
            <div className="mt-6 text-xs text-muted">點一下或按 Esc 停止</div>
          </div>
        </div>
      )}

      {modal === 'voice' && <VoiceModal prefs={prefs} onChange={setPrefs} onClose={() => setModal(null)} />}
      {modal === 'readings' && <ReadingsModal students={students} data={data} onSave={save} prefs={prefs} onClose={() => setModal(null)} />}
    </div>
  );
}

/** 文字框高度跟著字數長 */
const rowsFor = (t: string) => Math.min(6, Math.max(1, t.split('\n').length, Math.ceil(t.length / 28)));

/** 全螢幕顯示時，口令越長字越小 */
function cmdSize(t: string) {
  const n = t.length;
  return n <= 8 ? 'text-5xl' : n <= 20 ? 'text-4xl' : n <= 50 ? 'text-3xl' : n <= 120 ? 'text-2xl' : 'text-xl';
}

/** 編輯口令：改字、錄自己的聲音、新增刪除 */
function CommandEditor({ data, onSave, prefs }: { data: BroadcastData; onSave: (d: BroadcastData) => Promise<unknown>; prefs: VoicePrefs }) {
  const [text, setText] = useState('');
  const setCmd = (id: string, patch: Partial<BroadcastCommand>) =>
    onSave({ ...data, commands: data.commands.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  const add = () => {
    const t = text.trim();
    if (!t) return;
    onSave({ ...data, commands: [...data.commands, { id: `c${Date.now()}`, text: t }] });
    setText('');
  };
  return (
    <div className="space-y-2">
      {data.commands.map((c) =>
        c.id === NAME_ONLY ? null : (
          <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line px-3 py-2">
            <textarea
              className="input min-w-[12rem] flex-1 resize-y py-1 leading-relaxed"
              rows={rowsFor(c.text)}
              defaultValue={c.text}
              onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== c.text && setCmd(c.id, { text: e.target.value.trim() })}
            />
            <button className="btn py-1 text-xs" onClick={() => (c.audio ? previewClip(c.audio, prefs) : preview(c.text, prefs))}>
              ▶ 試聽
            </button>
            <Recorder hasClip={!!c.audio} onDone={(audio) => setCmd(c.id, { audio })} />
            {c.audio && (
              <button className="text-xs text-muted hover:text-danger" onClick={() => setCmd(c.id, { audio: undefined })}>
                刪掉錄音，改回電腦語音
              </button>
            )}
            <button
              className="text-xs text-muted hover:text-danger"
              onClick={() => confirm(`刪除口令「${c.text}」？`) && onSave({ ...data, commands: data.commands.filter((x) => x.id !== c.id) })}
            >
              刪除
            </button>
          </div>
        ),
      )}
      <div className="flex items-start gap-2 pt-1">
        <textarea
          className="input flex-1 resize-y py-1 leading-relaxed"
          rows={rowsFor(text)}
          placeholder="新增口令，例如：請交作業。長一點的公告也可以，Shift＋Enter 換行"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add();
            }
          }}
        />
        <button className="btn shrink-0 py-1" disabled={!text.trim()} onClick={add}>
          ＋ 新增
        </button>
      </div>
      <p className="pt-1 text-xs text-muted">
        長的公告會分段念完，不會念到一半停掉。🎙 錄自己的聲音後，廣播時這個口令會播你的錄音（每段最多 {RECORD_MAX_MS / 1000} 秒）。名字一律用電腦語音念。
      </p>
    </div>
  );
}

function Recorder({ hasClip, onDone }: { hasClip: boolean; onDone: (dataUrl: string) => void }) {
  const toast = useToast();
  const [rec, setRec] = useState<null | { stop: () => void; startedAt: number }>(null);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!rec) return;
    const iv = window.setInterval(() => setLeft(Math.max(0, Math.ceil((RECORD_MAX_MS - (Date.now() - rec.startedAt)) / 1000))), 200);
    return () => clearInterval(iv);
  }, [rec]);

  const start = async () => {
    const why = recordUnavailable();
    if (why) return toast(why, 'error');
    try {
      const r = await startRecording();
      setLeft(RECORD_MAX_MS / 1000);
      setRec({ stop: r.stop, startedAt: Date.now() });
      r.result
        .then((url) => {
          onDone(url);
          toast('錄好了，可以按「試聽」聽聽看');
        })
        .catch((e) => toast((e as Error).message, 'error'))
        .finally(() => setRec(null));
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return rec ? (
    <button className="btn border-danger bg-red-50 py-1 text-xs text-danger" onClick={rec.stop}>
      ⏹ 停止錄音（{left} 秒）
    </button>
  ) : (
    <button className="btn py-1 text-xs" onClick={start}>
      🎙 {hasClip ? '重錄' : '錄自己的聲音'}
    </button>
  );
}

function VoiceModal({ prefs, onChange, onClose }: { prefs: VoicePrefs; onChange: (p: Partial<VoicePrefs>) => void; onClose: () => void }) {
  const voices = useZhVoices();
  const sample = (p: VoicePrefs) => preview('1號，王小明，起立', p);
  return (
    <Modal title="聲音設定" onClose={onClose} footer={<button className="btn-primary" onClick={onClose}>完成</button>}>
      <p className="mb-4 text-xs text-muted">每台電腦內建的語音不一樣，這些設定只存在這台電腦。</p>
      <label className="label">語音</label>
      <div className="flex gap-2">
        <select className="input" value={prefs.voice} onChange={(e) => onChange({ voice: e.target.value })}>
          <option value="">自動</option>
          {voices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name}
              {v.localService ? '' : '（需連網）'}
            </option>
          ))}
        </select>
        <button className="btn shrink-0" onClick={() => sample(prefs)}>
          ▶ 試聽
        </button>
      </div>
      {!voices.length && (
        <p className="mt-2 text-xs text-amber-700">這台電腦找不到台灣國語的語音。Windows 可以到「設定 → 時間與語言 → 語音」加裝「中文（台灣）」語音。</p>
      )}
      <p className="mt-2 text-xs text-muted">想要更自然的聲音：用 Microsoft Edge 打開，會多出「曉臻、曉雨、雲哲」等台灣自然語音（需連網）。</p>

      <label className="label mt-4">語速：{prefs.rate.toFixed(1)}</label>
      <input type="range" className="w-full" min={0.6} max={1.3} step={0.1} value={prefs.rate} onChange={(e) => onChange({ rate: Number(e.target.value) })} />
      <label className="label mt-3">音量：{Math.round(prefs.volume * 100)}%</label>
      <input type="range" className="w-full" min={0.2} max={1} step={0.1} value={prefs.volume} onChange={(e) => onChange({ volume: Number(e.target.value) })} />

      <div className="mt-4 space-y-2 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={prefs.chime} onChange={(e) => onChange({ chime: e.target.checked })} /> 廣播前先「叮咚」一聲
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={prefs.repeat === 2} onChange={(e) => onChange({ repeat: e.target.checked ? 2 : 1 })} /> 名字（座號）念兩次
        </label>
      </div>
    </Modal>
  );
}

/**
 * 名字念法（v0.7.0）：
 * - 破音字：自動找出名字裡常見的破音字，讓老師點注音選念法（背後換成同音字給電腦念）
 * - 姓幾個字：「只叫名字」時要去掉姓，複姓自動判斷，錯了可以改
 * - 也可以自己填整串同音字（字庫裡沒有的字）
 * 畫面上一律顯示原本的名字。
 */
function ReadingsModal({
  students,
  data,
  onSave,
  prefs,
  onClose,
}: {
  students: Student[];
  data: BroadcastData;
  onSave: (d: BroadcastData) => Promise<unknown>;
  prefs: VoicePrefs;
  onClose: () => void;
}) {
  const [readings, setReadings] = useState<Record<string, string>>(data.readings);
  const [surname, setSurname] = useState<Record<string, 0 | 1 | 2>>(data.surname ?? {});
  const [onlyPoly, setOnlyPoly] = useState(false);
  const toast = useToast();
  const draft: BroadcastData = { ...data, readings, surname };

  const done = async () => {
    await onSave({ ...data, readings: Object.fromEntries(Object.entries(readings).filter(([, v]) => v.trim())), surname });
    toast('念法已儲存');
    onClose();
  };

  const setReading = (s: Student, r: string) => setReadings((d) => ({ ...d, [String(s.id)]: r === s.name ? '' : r }));
  /** 第 i 個字改念成 as（null＝電腦預設） */
  const pick = (s: Student, i: number, as: string | null) => {
    const chars = Array.from(s.name);
    const cur = readings[String(s.id)]?.trim();
    const base = cur && Array.from(cur).length === chars.length ? Array.from(cur) : [...chars];
    base[i] = as ?? chars[i];
    setReading(s, base.join(''));
  };
  const chosen = (s: Student, i: number) => {
    const cur = readings[String(s.id)]?.trim();
    const chars = Array.from(s.name);
    if (!cur || Array.from(cur).length !== chars.length) return '';
    const c = Array.from(cur)[i];
    return c === chars[i] ? '' : c;
  };
  const polyIdx = (s: Student) => Array.from(s.name).flatMap((c, i) => (POLYPHONES[c] ? [i] : []));
  const shown = onlyPoly ? students.filter((s) => polyIdx(s).length || readings[String(s.id)]?.trim()) : students;

  return (
    <Modal
      title="名字念法"
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" onClick={done}>
            儲存
          </button>
        </>
      }
    >
      <p className="mb-2 text-sm text-muted">
        名字裡有破音字的，旁邊會出現注音選單，選好按 ▶ 聽聽看。字庫裡沒有的字，可以在最右邊自己填同音字（例如「曾小華」填「增小華」）。
        「只叫名字」會去掉姓，複姓（歐陽、張簡…）會自動判斷，判斷錯了可以改「姓」。
      </p>
      <label className="mb-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={onlyPoly} onChange={(e) => setOnlyPoly(e.target.checked)} />
        只看有破音字（或改過念法）的學生
      </label>
      <div className="divide-y divide-line/60">
        {shown.map((s) => {
          const k = String(s.id);
          const sp = spokenNames(s.name, draft, s.id);
          const chars = Array.from(s.name);
          const auto = autoSurnameLen(s.name);
          return (
            <div key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2 text-sm">
              <span className="w-6 text-right tabular-nums text-muted">{s.seatNo}</span>
              <span className="w-20 truncate font-medium" title={s.name}>
                {s.name}
              </span>
              <button className="btn px-2 py-0.5 text-xs" title={`念：${sp.full}`} onClick={() => preview(sp.full, prefs)}>
                ▶ 全名
              </button>
              <button className="btn px-2 py-0.5 text-xs" title={`念：${sp.given}`} onClick={() => preview(sp.given, prefs)}>
                ▶ {sp.givenShown}
              </button>
              {polyIdx(s).map((i) => (
                <label key={i} className="flex items-center gap-1">
                  <span className="font-bold">{chars[i]}</span>
                  <select className="input w-auto py-0.5 text-xs" value={chosen(s, i)} onChange={(e) => pick(s, i, e.target.value || null)}>
                    <option value="">電腦預設</option>
                    {POLYPHONES[chars[i]].map((o) => (
                      <option key={o.zy} value={o.as}>
                        {o.zy}（同「{o.as}」）{o.hint === '姓' ? '・當姓' : ''}
                      </option>
                    ))}
                    {chosen(s, i) && !POLYPHONES[chars[i]].some((o) => o.as === chosen(s, i)) && <option value={chosen(s, i)}>念成「{chosen(s, i)}」</option>}
                  </select>
                </label>
              ))}
              <span className="flex-1" />
              <label className="flex items-center gap-1 text-xs text-muted">
                姓
                <select
                  className="input w-auto py-0.5 text-xs"
                  value={surname[k] ?? ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSurname((d) => {
                      const next = { ...d };
                      if (v === '') delete next[k];
                      else next[k] = Number(v) as 0 | 1 | 2;
                      return next;
                    });
                  }}
                >
                  <option value="">自動（{auto ? `${auto} 個字` : '不去掉'}）</option>
                  <option value="1">1 個字</option>
                  <option value="2">2 個字</option>
                  <option value="0">不去掉（例如外文名字）</option>
                </select>
              </label>
              <input
                className="input w-28 py-0.5 text-xs"
                placeholder="自己填同音字"
                value={readings[k] ?? ''}
                onChange={(e) => setReadings((d) => ({ ...d, [k]: e.target.value }))}
              />
            </div>
          );
        })}
        {!shown.length && <p className="py-4 text-center text-sm text-muted">沒有名字裡有破音字的學生</p>}
      </div>
    </Modal>
  );
}
