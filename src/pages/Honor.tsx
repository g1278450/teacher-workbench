// 班級榮譽集點（v0.8.0）：取代原本的「紀律積分」分頁。規則見 src/lib/honor.ts
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo, type LedgerEntry, type Point, type Student } from '../db';
import { DateNav, Empty } from '../components/ui';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { shortDate, todayStr } from '../lib/date';
import { exportRows } from '../lib/excel';
import { celebrate } from '../fx/Celebrate';
import { MINUS_SOUNDS, PLUS_SOUNDS, sfx, type MinusSound, type PlusSound } from '../lib/sfx';
import { pirateParty } from '../fx/Pirate';
import { HonorImportModal } from './HonorImport';
import {
  computeHonor,
  EMPTY_HONOR,
  honorSoundOn,
  loadHonor,
  newItemId,
  REDEEM_MODULE,
  saveHonor,
  setHonorSound,
  setSoundPick,
  soundPick,
  STAMPS_PER_POINT,
  type HonorConfig,
  type HonorItem,
  type RewardItem,
  type StudentHonor,
} from '../lib/honor';

type PanelTab = 'stamp' | 'deduct' | 'reward';
type Undo =
  | { kind: 'points'; ids: number[]; text: string }
  | { kind: 'redeem'; ids: number[]; text: string }
  | { kind: 'class'; prev: Pick<HonorConfig, 'classPoints' | 'unlocks'>; text: string };

export function Honor({ cls, students }: { cls: ClassInfo; students: Student[] }) {
  const toast = useToast();
  const honor = useLiveQuery(() => loadHonor(cls), [cls.id]);
  const points = useLiveQuery(() => db.points.where('classId').equals(cls.id!).toArray(), [cls.id]);
  const redeems = useLiveQuery(() => db.ledger.where('[classId+module]').equals([cls.id!, REDEEM_MODULE]).toArray(), [cls.id]);
  const [date, setDate] = useState(todayStr());
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [tab, setTab] = useState<PanelTab>('stamp');
  const [sound, setSound] = useState(honorSoundOn);
  const [pick, setPick] = useState(soundPick);
  const [undo, setUndo] = useState<Undo[]>([]);
  const [glow, setGlow] = useState<Set<number>>(new Set());
  const [modal, setModal] = useState<null | 'records' | 'rules' | 'sound' | 'import'>(null);
  const [custom, setCustom] = useState({ label: '', n: '1' });
  const numRef = useRef<HTMLInputElement>(null);
  const glowTimer = useRef<number>();
  useEffect(() => () => clearTimeout(glowTimer.current), []);

  const hmap = useMemo(() => computeHonor(points ?? [], redeems ?? []), [points, redeems]);
  if (!honor || !points || !redeems) return null;
  const cfg = honor.cfg;
  const hOf = (sid: number): StudentHonor => hmap.get(sid) ?? EMPTY_HONOR;
  const groups = [...new Set(students.map((s) => s.groupNo).filter((g): g is number => !!g))].sort((a, b) => a - b);
  const play = (fx: keyof typeof sfx | 'plus' | 'minus') => {
    if (!sound) return;
    if (fx === 'plus') (PLUS_SOUNDS[pick.plus as PlusSound] ?? PLUS_SOUNDS.ding).play();
    else if (fx === 'minus') (MINUS_SOUNDS[pick.minus as MinusSound] ?? MINUS_SOUNDS.buzz).play();
    else sfx[fx]();
  };
  const pushUndo = (u: Undo) => setUndo((xs) => [...xs.slice(-19), u]);
  const sel = students.filter((s) => selected.has(s.id!)); // 照座號

  const toggle = (sid: number) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(sid) ? n.delete(sid) : n.add(sid);
      return n;
    });

  /** 加印章或扣分 */
  /** 點項目右邊的 ✎：把原因帶到上面的自訂框，游標停在分數讓老師改 */
  const fillCustom = (i: HonorItem) => {
    setCustom({ label: i.label, n: String(Math.abs(i.delta)) });
    setTimeout(() => numRef.current?.focus(), 0);
    numRef.current?.closest('.card')?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const give = async (label: string, delta: number) => {
    if (!sel.length) return toast('先點選學生（可以多選、全選或選小組）', 'error');
    if (!label.trim() || !delta) return;
    const rows: Point[] = sel.map((s) => ({ classId: cls.id!, studentId: s.id!, date, delta, reason: label.trim() }));
    const ids = (await db.points.bulkAdd(rows, { allKeys: true })) as number[];
    const after = computeHonor([...points, ...rows.map((r, i) => ({ ...r, id: ids[i] }))], redeems);
    const ups = delta > 0 ? sel.filter((s) => (after.get(s.id!)?.points ?? 0) > hOf(s.id!).points) : [];
    const broke = delta < 0 ? sel.filter((s) => (after.get(s.id!)?.points ?? 0) < hOf(s.id!).points) : []; // 拆了星星
    const owe = delta < 0 ? sel.filter((s) => (after.get(s.id!)?.debt ?? 0) > 0) : []; // 變成欠印章
    const who = sel.length > 3 ? `${sel.length} 人` : sel.map((s) => s.name).join('、');
    pushUndo({ kind: 'points', ids, text: `${who} ${label} ${delta > 0 ? '+' : ''}${delta}` });
    setSelected(new Set());
    if (ups.length) {
      play('levelUp');
      setGlow(new Set(ups.map((s) => s.id!)));
      clearTimeout(glowTimer.current);
      glowTimer.current = window.setTimeout(() => setGlow(new Set()), 1800);
      celebrate({ kind: 'burst', text: '集滿 5 個印章！', sub: `${ups.map((s) => s.name).join('、')} 得到 1 點 ⭐` });
    } else if (delta > 0) {
      play('plus');
      celebrate({ kind: 'stamp', text: '讚', sub: `${label} +${delta}` });
    } else play('minus');
    const notes = [
      broke.length ? `${broke.map((s) => s.name).join('、')} 印章不夠，拆了 1 顆星` : '',
      owe.length ? `${owe.map((s) => s.name).join('、')} 現在欠印章` : '',
    ].filter(Boolean);
    toast(`${who}：${label} ${delta > 0 ? '+' : ''}${delta}${notes.length ? `（${notes.join('；')}）` : ''}`);
  };

  /** 用點數換獎勵：點數夠的人才換 */
  const redeem = async (r: RewardItem) => {
    if (!sel.length) return toast('先點選要換獎勵的學生', 'error');
    const ok = sel.filter((s) => hOf(s.id!).points >= r.cost);
    const short = sel.filter((s) => hOf(s.id!).points < r.cost);
    if (!ok.length) return toast(`點數不夠（要 ${r.cost} 點）`, 'error');
    const ids = (await db.ledger.bulkAdd(
      ok.map((s) => ({ classId: cls.id!, module: REDEEM_MODULE, date, studentId: s.id!, data: { item: r.label, cost: r.cost }, createdAt: Date.now() })),
      { allKeys: true },
    )) as number[];
    pushUndo({ kind: 'redeem', ids, text: `${ok.map((s) => s.name).join('、')} 換「${r.label}」` });
    setSelected(new Set());
    play('redeem');
    celebrate({ kind: 'stamp', text: '兌換', tone: 'gold', sub: `${r.label}（-${r.cost} 點）` });
    toast(
      `${ok.map((s) => s.name).join('、')} 換了「${r.label}」` + (short.length ? `；${short.map((s) => s.name).join('、')} 點數不夠，沒有換` : ''),
      short.length ? 'error' : 'ok',
    );
  };

  const saveCfg = (patch: Partial<HonorConfig>) => saveHonor(cls, honor.id, { ...cfg, ...patch });
  const setClassPoints = async (n: number) => {
    const next = Math.max(0, Math.min(cfg.goalTarget, n));
    if (next === cfg.classPoints) return;
    pushUndo({ kind: 'class', prev: { classPoints: cfg.classPoints, unlocks: cfg.unlocks }, text: `全班 ${cfg.classPoints} → ${next} 點` });
    await saveCfg({ classPoints: next });
    if (next === cfg.goalTarget) {
      if (sound) sfx.cannon();
      pirateParty(cfg.goalName, sound ? sfx.fanfare : undefined);
    } else if (next > cfg.classPoints) play('plus');
  };
  const unlock = async () => {
    pushUndo({ kind: 'class', prev: { classPoints: cfg.classPoints, unlocks: cfg.unlocks }, text: `安排「${cfg.goalName}」` });
    await saveCfg({ classPoints: 0, unlocks: [...cfg.unlocks, todayStr()] });
    toast(`已記下：${shortDate(todayStr())} 安排「${cfg.goalName}」，全班點數從 0 重新開始`);
  };

  const doUndo = async () => {
    const u = undo[undo.length - 1];
    if (!u) return;
    if (u.kind === 'points') await db.points.bulkDelete(u.ids);
    else if (u.kind === 'redeem') await db.ledger.bulkDelete(u.ids);
    else await saveCfg(u.prev);
    setUndo((xs) => xs.slice(0, -1));
    toast(`已復原：${u.text}`);
  };

  const pct = Math.min(100, Math.round((cfg.classPoints / Math.max(1, cfg.goalTarget)) * 100));
  const reached = cfg.classPoints >= cfg.goalTarget;
  const stampGroups = [...new Set(cfg.stamps.map((i) => i.group || '其他'))];

  return (
    <div className="space-y-4">
      {/* 上方：全班目標＋工具列 */}
      <div className="flex flex-wrap items-stretch gap-3">
        <div className={`card flex min-w-[20rem] flex-1 items-center gap-4 py-3 ${reached ? 'ring-2 ring-amber-400' : ''}`}>
          <div className="text-3xl">🏴‍☠️</div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="truncate font-bold">{cfg.goalName}</div>
              <div className="flex shrink-0 items-center gap-1 rounded-full border border-line bg-card px-1">
                <button className="h-7 w-7 rounded-full text-lg hover:bg-paper" onClick={() => setClassPoints(cfg.classPoints - 1)} aria-label="全班點數減 1">
                  −
                </button>
                <span className="min-w-[4rem] text-center font-bold tabular-nums">
                  {cfg.classPoints} / {cfg.goalTarget} 點
                </span>
                <button className="h-7 w-7 rounded-full text-lg hover:bg-paper" onClick={() => setClassPoints(cfg.classPoints + 1)} aria-label="全班點數加 1">
                  ＋
                </button>
              </div>
            </div>
            <div className="mt-2 h-3 overflow-hidden rounded-full bg-paper">
              <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500 transition-all duration-500" style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-muted">
              <span>全班表現好時，老師手動加 1 點{cfg.unlocks.length ? `・已安排過 ${cfg.unlocks.length} 次（最近 ${shortDate(cfg.unlocks[cfg.unlocks.length - 1])}）` : ''}</span>
              {reached && (
                <button className="btn-primary px-3 py-1 text-xs" onClick={unlock}>
                  🎉 解鎖！安排活動
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="btn"
            title={sound ? '音效開著，點一下關掉' : '音效關著，點一下打開'}
            onClick={() => {
              setHonorSound(!sound);
              setSound(!sound);
            }}
          >
            {sound ? '🔊' : '🔇'}
          </button>
          <button className="btn" title="選加分／扣分的聲音" onClick={() => setModal('sound')}>
            🎵 音效
          </button>
          <button className="btn" disabled={!undo.length} title={undo.length ? `復原：${undo[undo.length - 1].text}` : '沒有可以復原的動作'} onClick={doUndo}>
            ↶ 復原
          </button>
          <button className="btn" title="從以前用的網頁版集點系統匯入分數" onClick={() => setModal('import')}>
            📥 匯入
          </button>
          <button className="btn" onClick={() => setModal('records')}>
            🕘 紀錄
          </button>
          <button className="btn-primary" onClick={() => setModal('rules')}>
            ⚙ 規則設定
          </button>
        </div>
      </div>

      <div className="grid grid-cols-[1fr_22rem] items-start gap-4">
        {/* 左：學生卡片 */}
        <div className="space-y-3">
          <div className="card flex flex-wrap items-center gap-2 py-3 text-sm">
            <button className="filter-btn" onClick={() => setSelected(new Set(students.map((s) => s.id!)))}>
              ✓ 全選
            </button>
            <button className="filter-btn" onClick={() => setSelected(new Set())}>
              取消選取
            </button>
            {groups.map((g) => (
              <button key={g} className="filter-btn" onClick={() => setSelected(new Set(students.filter((s) => s.groupNo === g).map((s) => s.id!)))}>
                第 {g} 組
              </button>
            ))}
            <span className="ml-1">
              已選 <b className="text-lg tabular-nums">{selected.size}</b> 人
            </span>
            <span className="ml-auto flex items-center gap-2 text-xs text-muted">
              記在 <DateNav value={date} onChange={setDate} />
            </span>
          </div>

          <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-3">
            {students.map((s) => (
              <StudentCard key={s.id} s={s} h={hOf(s.id!)} on={selected.has(s.id!)} glow={glow.has(s.id!)} onClick={() => toggle(s.id!)} />
            ))}
          </div>
          <p className="text-xs text-muted">
            加 1 分＝蓋 1 個印章，集滿 {STAMPS_PER_POINT} 個自動換成 1 點 ⭐。扣分先扣印章，不夠就拆星星，都沒有了就變成「欠印章」（倒扣）。欠印章的學生不能換獎勵。
          </p>
        </div>

        {/* 右：快速給分操作台 */}
        <div className="card sticky top-4 max-h-[calc(100vh-2rem)] overflow-auto">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">⚡ 快速給分</h2>
            <span className={`chip ${sel.length ? 'bg-brand' : 'bg-paper text-muted'}`}>{sel.length ? `已選 ${sel.length} 人` : '請先點選學生'}</span>
          </div>
          <div className="seg mb-4 w-full" role="tablist">
            {(
              [
                ['stamp', '＋ 加印章'],
                ['deduct', '－ 扣分'],
                ['reward', '🎁 換獎勵'],
              ] as [PanelTab, string][]
            ).map(([v, l]) => (
              <button key={v} className="flex-1" aria-pressed={tab === v} onClick={() => setTab(v)}>
                {l}
              </button>
            ))}
          </div>

          {tab !== 'reward' && (() => {
            const plus = tab === 'stamp';
            const n = Math.min(99, Math.max(1, Math.floor(Number(custom.n)) || 0));
            const ok = !!custom.label.trim() && Number(custom.n) >= 1;
            const submit = () => {
              if (!ok) return;
              void give(custom.label, plus ? n : -n);
              setCustom({ label: '', n: '1' });
            };
            return (
              <div className={`mb-4 rounded-xl border p-3 ${plus ? 'border-emerald-200 bg-emerald-50/40' : 'border-red-200 bg-red-50/40'}`}>
                <div className="mb-1.5 text-xs font-bold text-muted">{plus ? '✏️ 自訂加分（原因、分數都可以改）' : '✏️ 自訂扣分（原因、分數都可以改）'}</div>
                <input
                  className="input mb-2 w-full py-1 text-sm"
                  placeholder="原因（或點下面項目右邊的 ✎ 帶入）"
                  value={custom.label}
                  onChange={(e) => setCustom({ ...custom, label: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && submit()}
                />
                <div className="flex items-center gap-1.5">
                  <input
                    ref={numRef}
                    className="input w-14 py-1 text-center text-sm tabular-nums"
                    inputMode="numeric"
                    value={custom.n}
                    onChange={(e) => setCustom({ ...custom, n: e.target.value.replace(/\D/g, '').slice(0, 2) })}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => e.key === 'Enter' && submit()}
                    aria-label="分數"
                  />
                  {[1, 2, 3, 5, 10].map((v) => (
                    <button key={v} className="filter-btn px-2 py-0.5 text-xs" aria-pressed={custom.n === String(v)} onClick={() => setCustom({ ...custom, n: String(v) })}>
                      {v}
                    </button>
                  ))}
                  <button
                    className={`ml-auto shrink-0 rounded-lg px-3 py-1 text-sm font-black text-white disabled:opacity-40 ${plus ? 'bg-emerald-600' : 'bg-red-500'}`}
                    disabled={!ok}
                    onClick={submit}
                  >
                    {plus ? '+' : '−'}
                    {n}
                  </button>
                </div>
              </div>
            );
          })()}

          {tab === 'stamp' &&
            stampGroups.map((g) => (
              <div key={g} className="mb-4">
                <div className="mb-1.5 text-xs font-bold text-muted">{g}</div>
                <div className="space-y-1.5">
                  {cfg.stamps
                    .filter((i) => (i.group || '其他') === g)
                    .map((i) => (
                      <ItemButton key={i.id} item={i} onClick={() => give(i.label, i.delta)} onEdit={() => fillCustom(i)} />
                    ))}
                </div>
              </div>
            ))}

          {tab === 'deduct' && (
            <div className="space-y-1.5">
              <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">先扣印章；印章不夠就拆 1 顆星（⭐−1、印章變 4 個）；星星也沒有了就變成「欠印章」，之後加分會先補欠的。</p>
              {cfg.deducts.map((i) => (
                <ItemButton key={i.id} item={i} onClick={() => give(i.label, -Math.abs(i.delta))} onEdit={() => fillCustom(i)} />
              ))}
            </div>
          )}

          {tab === 'reward' && (
            <div className="space-y-1.5">
              {!cfg.rewards.length && <p className="text-sm text-muted">還沒有獎勵項目，到「⚙ 規則設定」新增。</p>}
              {cfg.rewards.map((r) => {
                const enough = sel.length > 0 && sel.every((s) => hOf(s.id!).points >= r.cost);
                return (
                  <button
                    key={r.id}
                    onClick={() => redeem(r)}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition hover:brightness-95 ${
                      enough ? 'border-amber-300 bg-amber-50' : 'border-line bg-card'
                    }`}
                  >
                    <span className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-sm font-black text-white">{r.cost} 點</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">
                        {r.icon} {r.label}
                      </span>
                      {r.note && <span className="block truncate text-xs text-muted">{r.note}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

        </div>
      </div>

      {modal === 'records' && <RecordsModal cls={cls} students={students} points={points} redeems={redeems} onClose={() => setModal(null)} />}
      {modal === 'rules' && <RulesModal cfg={cfg} onSave={saveCfg} onClose={() => setModal(null)} />}
      {modal === 'import' && <HonorImportModal cls={cls} students={students} cfg={cfg} honorOf={hOf} onSaveCfg={saveCfg} onClose={() => setModal(null)} />}
      {modal === 'sound' && (
        <Modal title="選音效" onClose={() => setModal(null)} footer={<button className="btn-primary" onClick={() => setModal(null)}>完成</button>}>
          <p className="mb-3 text-xs text-muted">點一下就會試聽並選用。這個設定只存在這台電腦。</p>
          {(
            [
              ['plus', '加印章時', PLUS_SOUNDS],
              ['minus', '扣分時', MINUS_SOUNDS],
            ] as const
          ).map(([k, title, list]) => (
            <div key={k} className="mb-4">
              <div className="label">{title}</div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(list).map(([id, s]) => (
                  <button
                    key={id}
                    className="filter-btn"
                    aria-pressed={pick[k] === id}
                    onClick={() => {
                      const next = { ...pick, [k]: id };
                      setPick(next);
                      setSoundPick(next);
                      s.play();
                    }}
                  >
                    ▶ {s.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {!sound && <p className="text-xs text-amber-700">目前音效是關著的（🔇），要聽到聲音請先打開。</p>}
        </Modal>
      )}
    </div>
  );
}

function StudentCard({ s, h, on, glow, onClick }: { s: Student; h: StudentHonor; on: boolean; glow: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`relative rounded-2xl border-2 bg-card p-3 text-left transition duration-300 ${
        glow ? 'scale-105 border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.8)]' : on ? 'border-ink shadow-md' : 'border-line hover:border-ink/40'
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-paper px-1.5 text-xs tabular-nums text-muted">{s.seatNo}</span>
        <span className="min-w-0 flex-1 truncate text-lg font-bold">{s.name}</span>
        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-xs ${on ? 'border-ink bg-ink text-white' : 'border-line'}`}>{on && '✓'}</span>
      </div>
      <div className="mt-2 flex items-center justify-between rounded-xl bg-amber-50 px-3 py-1.5">
        <span className="text-xs text-amber-800">可兌換</span>
        <span className="text-xl font-black text-amber-600 tabular-nums">⭐ {h.points}</span>
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
        <span>印章</span>
        <span className={`tabular-nums ${h.debt ? 'font-bold text-danger' : ''}`}>{h.debt ? `欠 ${h.debt} 個` : `${h.stamps} / ${STAMPS_PER_POINT}`}</span>
      </div>
      {h.debt > 0 ? (
        <div className="mt-1 flex h-6 items-center justify-center rounded-full bg-red-50 text-xs font-bold text-danger">⚠ 欠 {h.debt} 個印章，加分會先補回來</div>
      ) : (
      <div className="mt-1 flex justify-between">
        {Array.from({ length: STAMPS_PER_POINT }, (_, i) =>
          i < h.stamps ? (
            <span
              key={i}
              className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-red-500 bg-red-50 text-[10px] font-black text-red-600"
              style={{ fontFamily: '"Kaiti TC","BiauKai","DFKai-SB",serif' }}
            >
              讚
            </span>
          ) : (
            <span key={i} className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-line text-[10px] text-line">
              {i + 1}
            </span>
          ),
        )}
      </div>
      )}
    </button>
  );
}

function ItemButton({ item, onClick, onEdit }: { item: HonorItem; onClick: () => void; onEdit?: () => void }) {
  const plus = item.delta > 0;
  const n = Math.abs(item.delta);
  return (
    <div className="flex items-stretch gap-1">
      <button
        onClick={onClick}
        className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl border px-3 py-2 text-left transition hover:brightness-95 active:scale-[0.98] ${
          plus ? 'border-emerald-200 bg-emerald-50/60' : 'border-red-200 bg-red-50/60'
        }`}
      >
        <span className={`flex h-9 w-10 shrink-0 items-center justify-center rounded-lg text-base font-black text-white ${plus ? 'bg-emerald-600' : 'bg-red-500'}`}>
          {plus ? '+' : '−'}
          {n}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">
            {item.icon} {item.label}
          </span>
          {item.note && <span className="block truncate text-xs text-muted">{item.note}</span>}
        </span>
      </button>
      {onEdit && (
        <button className="shrink-0 rounded-xl border border-line bg-card px-2 text-muted transition hover:border-ink/40 hover:text-ink" title="帶到上面，改分數再給" aria-label={`改分數：${item.label}`} onClick={onEdit}>
          ✎
        </button>
      )}
    </div>
  );
}

// ───── 紀錄：每一筆加扣分與兌換，依日期 ─────
function RecordsModal({
  cls,
  students,
  points,
  redeems,
  onClose,
}: {
  cls: ClassInfo;
  students: Student[];
  points: Point[];
  redeems: LedgerEntry[];
  onClose: () => void;
}) {
  const toast = useToast();
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [sid, setSid] = useState<number | 'all'>('all');
  const nameOf = new Map(students.map((s) => [s.id!, s]));
  type Row = { key: string; date: string; id: number; studentId: number; what: string; value: string; tone: string; del: () => Promise<unknown> };
  const rows: Row[] = [
    ...points.map((p) => ({
      key: `p${p.id}`,
      date: p.date,
      id: p.id!,
      studentId: p.studentId,
      what: p.reason,
      value: `${p.delta > 0 ? '+' : ''}${p.delta} 分`,
      tone: p.delta > 0 ? 'text-emerald-600' : 'text-danger',
      del: () => db.points.delete(p.id!),
    })),
    ...redeems.map((r) => ({
      key: `r${r.id}`,
      date: r.date,
      id: r.id!,
      studentId: r.studentId!,
      what: `🎁 換：${String(r.data.item)}`,
      value: `-${Number(r.data.cost)} 點`,
      tone: 'text-amber-600',
      del: () => db.ledger.delete(r.id!),
    })),
  ]
    .filter((r) => (month ? r.date.startsWith(month) : true) && (sid === 'all' || r.studentId === sid))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  const doExport = () => {
    exportRows(
      `${cls.name}_榮譽集點紀錄_${month || '全部'}.xlsx`,
      ['日期', '座號', '學生', '項目', '分數／點數'],
      rows.map((r) => [r.date, nameOf.get(r.studentId)?.seatNo ?? '', nameOf.get(r.studentId)?.name ?? '（已刪除）', r.what, r.value]),
    );
    toast(`已匯出 ${rows.length} 筆`);
  };

  return (
    <Modal title="集點紀錄" wide onClose={onClose}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input type="month" className="input w-40" value={month} onChange={(e) => setMonth(e.target.value)} />
        <button className="filter-btn" aria-pressed={!month} onClick={() => setMonth('')}>
          全部月份
        </button>
        <select className="input w-36" value={sid} onChange={(e) => setSid(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
          <option value="all">全部學生</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.seatNo} {s.name}
            </option>
          ))}
        </select>
        <span className="text-sm text-muted">{rows.length} 筆</span>
        <button className="btn ml-auto" disabled={!rows.length} onClick={doExport}>
          匯出 Excel
        </button>
      </div>
      {!rows.length ? (
        <Empty>這段期間沒有紀錄</Empty>
      ) : (
        <ul className="max-h-[60vh] divide-y divide-line/60 overflow-auto text-sm">
          {rows.slice(0, 500).map((r) => (
            <li key={r.key} className="group flex items-center gap-3 py-1.5">
              <span className="w-14 tabular-nums text-muted">{shortDate(r.date)}</span>
              <span className="w-20 truncate font-medium">{nameOf.get(r.studentId)?.name ?? '（已刪除）'}</span>
              <span className="flex-1 truncate text-muted">{r.what}</span>
              <span className={`w-16 text-right font-bold tabular-nums ${r.tone}`}>{r.value}</span>
              <button
                className="w-10 text-xs text-muted opacity-0 hover:text-danger group-hover:opacity-100"
                onClick={async () => {
                  await r.del();
                  toast('已刪除這筆，印章和點數已重新計算');
                }}
              >
                刪除
              </button>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 500 && <p className="mt-2 text-xs text-muted">只顯示最近 500 筆，完整的請匯出 Excel。</p>}
    </Modal>
  );
}

// ───── 規則設定：全班目標、加印章／扣分／獎勵項目 ─────
function RulesModal({ cfg, onSave, onClose }: { cfg: HonorConfig; onSave: (p: Partial<HonorConfig>) => Promise<unknown>; onClose: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<HonorConfig>(() => structuredClone(cfg));
  const [tab, setTab] = useState<PanelTab>('stamp');
  const upd = <K extends 'stamps' | 'deducts' | 'rewards'>(k: K, i: number, patch: Partial<HonorConfig[K][number]>) =>
    setD((x) => ({ ...x, [k]: x[k].map((it, j) => (j === i ? { ...it, ...patch } : it)) }));
  const del = (k: 'stamps' | 'deducts' | 'rewards', i: number) => setD((x) => ({ ...x, [k]: x[k].filter((_, j) => j !== i) }));

  const save = async () => {
    const clean = (s: string | undefined) => (s ?? '').trim();
    const next: Partial<HonorConfig> = {
      goalName: clean(d.goalName) || '全班目標',
      goalTarget: Math.max(1, Math.round(d.goalTarget) || 1),
      stamps: d.stamps.filter((i) => clean(i.label)).map((i) => ({ ...i, label: clean(i.label), delta: Math.max(1, Math.abs(Math.round(i.delta)) || 1) })),
      deducts: d.deducts.filter((i) => clean(i.label)).map((i) => ({ ...i, label: clean(i.label), delta: -Math.max(1, Math.abs(Math.round(i.delta)) || 1) })),
      rewards: d.rewards.filter((i) => clean(i.label)).map((i) => ({ ...i, label: clean(i.label), cost: Math.max(1, Math.round(i.cost) || 1) })),
    };
    next.classPoints = Math.min(cfg.classPoints, next.goalTarget!);
    await onSave(next);
    toast('規則已儲存');
    onClose();
  };

  const small = 'input py-1 text-sm';
  return (
    <Modal
      title="規則設定"
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" onClick={save}>
            儲存
          </button>
        </>
      }
    >
      <div className="mb-4 grid grid-cols-[1fr_8rem] gap-3 rounded-xl bg-paper p-3">
        <div>
          <label className="label">全班目標（獎勵活動）</label>
          <input className={small} value={d.goalName} onChange={(e) => setD({ ...d, goalName: e.target.value })} />
        </div>
        <div>
          <label className="label">要集幾點</label>
          <input className={small} type="number" min={1} value={d.goalTarget} onChange={(e) => setD({ ...d, goalTarget: Number(e.target.value) })} />
        </div>
        <button
          className="col-span-2 justify-self-start text-xs text-muted underline-offset-2 hover:underline"
          onClick={() => {
            if (honorSoundOn()) sfx.cannon();
            pirateParty(d.goalName || '全班目標', honorSoundOn() ? sfx.fanfare : undefined);
          }}
        >
          ▶ 預覽達成時的海盜動畫
        </button>
      </div>

      <div className="seg mb-3" role="tablist">
        <button aria-pressed={tab === 'stamp'} onClick={() => setTab('stamp')}>
          加印章項目
        </button>
        <button aria-pressed={tab === 'deduct'} onClick={() => setTab('deduct')}>
          扣分項目
        </button>
        <button aria-pressed={tab === 'reward'} onClick={() => setTab('reward')}>
          獎勵項目
        </button>
      </div>

      <div className="mb-1 grid grid-cols-[3rem_1fr_5rem_1fr_7rem_2.5rem] gap-2 text-xs text-muted">
        <span>圖示</span>
        <span>名稱</span>
        <span>{tab === 'reward' ? '要幾點' : tab === 'stamp' ? '加幾分' : '扣幾分'}</span>
        <span>說明（選填）</span>
        <span>{tab === 'stamp' ? '分類' : ''}</span>
        <span />
      </div>
      <div className="max-h-[45vh] space-y-1.5 overflow-auto">
        {tab === 'stamp' &&
          d.stamps.map((it, i) => (
            <div key={it.id} className="grid grid-cols-[3rem_1fr_5rem_1fr_7rem_2.5rem] items-center gap-2">
              <input className={small} value={it.icon ?? ''} onChange={(e) => upd('stamps', i, { icon: e.target.value })} />
              <input className={small} value={it.label} onChange={(e) => upd('stamps', i, { label: e.target.value })} />
              <input className={small} type="number" min={1} value={it.delta} onChange={(e) => upd('stamps', i, { delta: Number(e.target.value) })} />
              <input className={small} value={it.note ?? ''} onChange={(e) => upd('stamps', i, { note: e.target.value })} />
              <input className={small} list="honor-groups" value={it.group ?? ''} onChange={(e) => upd('stamps', i, { group: e.target.value })} />
              <button className="text-sm text-muted hover:text-danger" onClick={() => del('stamps', i)} aria-label="刪除">
                ✕
              </button>
            </div>
          ))}
        {tab === 'deduct' &&
          d.deducts.map((it, i) => (
            <div key={it.id} className="grid grid-cols-[3rem_1fr_5rem_1fr_7rem_2.5rem] items-center gap-2">
              <input className={small} value={it.icon ?? ''} onChange={(e) => upd('deducts', i, { icon: e.target.value })} />
              <input className={small} value={it.label} onChange={(e) => upd('deducts', i, { label: e.target.value })} />
              <input className={small} type="number" min={1} value={Math.abs(it.delta)} onChange={(e) => upd('deducts', i, { delta: -Math.abs(Number(e.target.value)) })} />
              <input className={small} value={it.note ?? ''} onChange={(e) => upd('deducts', i, { note: e.target.value })} />
              <span />
              <button className="text-sm text-muted hover:text-danger" onClick={() => del('deducts', i)} aria-label="刪除">
                ✕
              </button>
            </div>
          ))}
        {tab === 'reward' &&
          d.rewards.map((it, i) => (
            <div key={it.id} className="grid grid-cols-[3rem_1fr_5rem_1fr_7rem_2.5rem] items-center gap-2">
              <input className={small} value={it.icon ?? ''} onChange={(e) => upd('rewards', i, { icon: e.target.value })} />
              <input className={small} value={it.label} onChange={(e) => upd('rewards', i, { label: e.target.value })} />
              <input className={small} type="number" min={1} value={it.cost} onChange={(e) => upd('rewards', i, { cost: Number(e.target.value) })} />
              <input className={small} value={it.note ?? ''} onChange={(e) => upd('rewards', i, { note: e.target.value })} />
              <span />
              <button className="text-sm text-muted hover:text-danger" onClick={() => del('rewards', i)} aria-label="刪除">
                ✕
              </button>
            </div>
          ))}
      </div>
      <datalist id="honor-groups">
        {[...new Set(d.stamps.map((i) => i.group).filter(Boolean))].map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
      <button
        className="btn mt-3 py-1 text-sm"
        onClick={() =>
          setD((x) =>
            tab === 'stamp'
              ? { ...x, stamps: [...x.stamps, { id: newItemId('s'), label: '', delta: 1, group: x.stamps[x.stamps.length - 1]?.group ?? '' }] }
              : tab === 'deduct'
                ? { ...x, deducts: [...x.deducts, { id: newItemId('d'), label: '', delta: -1 }] }
                : { ...x, rewards: [...x.rewards, { id: newItemId('r'), label: '', cost: 1 }] },
          )
        }
      >
        ＋ 新增{tab === 'stamp' ? '加印章' : tab === 'deduct' ? '扣分' : '獎勵'}項目
      </button>
      <p className="mt-3 text-xs text-muted">改項目不會影響已經記下的紀錄。名稱空白的項目存檔時會被略過。</p>
    </Modal>
  );
}
