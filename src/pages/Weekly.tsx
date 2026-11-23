import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ABSENT_STATUSES, db, type ClassInfo, type WeeklyReport } from '../db';
import { addDays, mondayOf, semesterWeek, shortDate, todayStr } from '../lib/date';
import { attendanceRate, consecutiveMissing, homeworkSubmitRate, ROLL_MODULE } from '../lib/stats';
import { useToast } from '../components/Toast';
import { Empty, StatRow } from '../components/ui';

const md = (s: string) => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}`;
const pctText = (r: number) => `${(r * 100).toFixed(1)}%`;

/** 這一週的資料彙整 */
function useWeek(cls: ClassInfo, from: string, to: string) {
  return useLiveQuery(async () => {
    const [students, attendance, homeworks, points, ledger] = await Promise.all([
      db.students.where('classId').equals(cls.id!).sortBy('seatNo'),
      db.attendance.where('[classId+date]').between([cls.id!, from], [cls.id!, to], true, true).toArray(),
      db.homeworks.where('[classId+date]').between([cls.id!, from], [cls.id!, to], true, true).toArray(),
      db.points.where('[classId+date]').between([cls.id!, from], [cls.id!, to], true, true).toArray(),
      db.ledger.where('classId').equals(cls.id!).filter((e) => e.date >= from && e.date <= to).toArray(),
    ]);
    const records = await db.homeworkRecords.where('homeworkId').anyOf(homeworks.map((h) => h.id!)).toArray();
    return { from, students, attendance, homeworks, points, ledger, records };
  }, [cls.id, from, to]);
}

type WeekData = NonNullable<ReturnType<typeof useWeek>>;

function summarize(d: WeekData) {
  const name = new Map(d.students.map((s) => [s.id!, s.name]));
  const rolled = d.ledger.filter((e) => e.module === ROLL_MODULE).map((e) => e.date);
  const att = attendanceRate(d.attendance, rolled, d.students.length);
  const byStatus: Record<string, number> = {};
  for (const a of d.attendance) if (rolled.includes(a.date)) byStatus[a.status] = (byStatus[a.status] ?? 0) + 1;
  const hw = homeworkSubmitRate(d.records);
  const streak = consecutiveMissing(d.students, d.homeworks, d.records);
  const missingNames = d.students.filter((s) => (streak.get(s.id!) ?? 0) >= 2).map((s) => s.name);
  const plus = d.points.filter((p) => p.delta > 0);
  const minus = d.points.filter((p) => p.delta < 0);
  const net = new Map<number, number>();
  for (const p of d.points) net.set(p.studentId, (net.get(p.studentId) ?? 0) + p.delta);
  const stars = [...net.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id]) => name.get(id)!).filter(Boolean);
  const mod = (m: string) => d.ledger.filter((e) => e.module === m);
  const violations = mod('discipline');
  const vTypes: Record<string, number> = {};
  for (const v of violations) vTypes[String(v.data.type)] = (vTypes[String(v.data.type)] ?? 0) + 1;
  const parents = mod('parents');
  const safety = mod('safety');
  return {
    att,
    byStatus,
    hw,
    hwCount: d.homeworks.length,
    missingNames,
    plus: plus.reduce((a, p) => a + p.delta, 0),
    minus: minus.reduce((a, p) => a + p.delta, 0),
    pointCount: d.points.length,
    stars,
    violations: violations.length,
    vTypes,
    talks: mod('talks').length,
    counseling: mod('counseling').length,
    safety: safety.length,
    safetyOpen: safety.filter((e) => !e.data.closed).length,
    parents: parents.length,
    visits: parents.filter((e) => e.data.way === '家訪').length,
    events: mod('events').map((e) => String(e.data.title)),
    scheduleDone: mod('schedule').filter((e) => e.data.done).map((e) => String(e.data.title)),
    workMinutes: mod('worklog').reduce((a, e) => a + (Number(e.data.minutes) || 0), 0),
  };
}

type Sum = ReturnType<typeof summarize>;
const list = (o: Record<string, number>) =>
  Object.entries(o)
    .map(([k, v]) => `${k} ${v}`)
    .join('、');

function schoolDraft(cls: ClassInfo, week: number, from: string, to: string, s: Sum, extra: WeeklyReport['extra']) {
  const absent = Object.fromEntries(Object.entries(s.byStatus).filter(([k]) => ABSENT_STATUSES.includes(k as never) || ['遲到', '早退'].includes(k)));
  const lines = [
    `【${cls.name} 第 ${week} 週班級小結（${md(from)}–${md(to)}）】`,
    `一、出勤：${s.att ? `點名 ${s.att.days} 天，出勤率 ${pctText(s.att.rate)}` : '本週未點名'}${Object.keys(absent).length ? `；${list(absent)} 人次` : '，全班全勤'}。`,
    `二、作業：${s.hwCount ? `共 ${s.hwCount} 份，繳交率 ${s.hw ? pctText(s.hw.rate) : '—'}` : '本週無作業紀錄'}${s.missingNames.length ? `；連續未交需追蹤：${s.missingNames.join('、')}` : ''}。`,
    `三、常規：加分 ${s.plus}、扣分 ${s.minus}（共 ${s.pointCount} 筆）${s.violations ? `；違紀 ${s.violations} 件（${list(s.vTypes)}）` : '；無違紀事件'}。`,
    `四、輔導與安全：個別談話 ${s.talks} 次、輔導紀錄 ${s.counseling} 次、安全事件 ${s.safety} 件${s.safetyOpen ? `（${s.safetyOpen} 件未結案）` : ''}。`,
    `五、親師溝通：聯繫家長 ${s.parents} 次${s.visits ? `（含家訪 ${s.visits} 次）` : ''}。`,
  ];
  if (s.events.length) lines.push(`六、班級活動與表現：${s.events.join('；')}。`);
  if (extra.needSupport.trim()) lines.push(`需要協助：${extra.needSupport.trim()}`);
  if (extra.nextWeek.trim()) lines.push(`下週重點：${extra.nextWeek.trim()}`);
  return lines.join('\n');
}

function parentDraft(cls: ClassInfo, from: string, to: string, s: Sum, extra: WeeklyReport['extra']) {
  const lines = ['各位家長好：', ''];
  const good: string[] = [];
  if (s.att && s.att.rate >= 0.97) good.push('出勤狀況很好');
  if (s.hw && s.hw.rate >= 0.95) good.push(`作業繳交率達 ${Math.round(s.hw.rate * 100)}%`);
  if (s.violations === 0) good.push('班級秩序良好');
  lines.push(`這週（${md(from)}–${md(to)}）孩子們${good.length ? good.join('、') + '，' : ''}謝謝家長在家的督促與陪伴。`);
  if (s.stars.length) lines.push(`本週表現特別棒的小朋友：${s.stars.join('、')}，給他們拍拍手 👏`);
  if (s.events.length) lines.push(`本週班級大小事：${s.events.join('；')}。`);
  if (s.hw && s.hw.rate < 0.9) lines.push('最近有些作業忘了交，麻煩家長每天幫忙看一下聯絡簿，謝謝！');
  if (extra.nextWeek.trim()) lines.push('', `下週提醒：${extra.nextWeek.trim()}`);
  lines.push('', `有任何問題都歡迎透過聯絡簿或電話和我聯繫。`, `${cls.teacherName || '導師'} 敬上`);
  return lines.join('\n');
}

export function Weekly({ cls }: { cls: ClassInfo }) {
  const toast = useToast();
  const thisWeek = semesterWeek(cls.startDate) ?? 1;
  const [week, setWeek] = useState(thisWeek);
  const from = cls.startDate ? addDays(mondayOf(cls.startDate), (week - 1) * 7) : mondayOf(todayStr());
  const to = addDays(from, 4);
  const d = useWeek(cls, from, to);
  // 包一層，才分得出「還在讀」和「這週沒存過」
  const savedQ = useLiveQuery(async () => ({ week, r: await db.weeklyReports.where('[classId+week]').equals([cls.id!, week]).first() }), [cls.id, week]);
  const saved = savedQ?.week === week ? savedQ.r : undefined;
  const history = useLiveQuery(() => db.weeklyReports.where('[classId+week]').between([cls.id!, 0], [cls.id!, 999]).toArray(), [cls.id]) ?? [];
  const sum = useMemo(() => (d ? summarize(d) : null), [d]);

  const [extra, setExtra] = useState<WeeklyReport['extra']>({ nextWeek: '', needSupport: '' });
  const [schoolText, setSchoolText] = useState('');
  const [parentText, setParentText] = useState('');
  const [tab, setTab] = useState<'school' | 'parent'>('parent');
  const [loadedFor, setLoadedFor] = useState<string>('');

  // 換週時：有存過就載入存檔，沒有就用資料產生草稿
  useEffect(() => {
    // 等這一週的資料和存檔都讀好了才載入
    if (!sum || !d || d.from !== from || savedQ?.week !== week) return;
    const key = `${week}`;
    if (loadedFor === key) return;
    if (saved) {
      setExtra(saved.extra);
      setSchoolText(saved.schoolText);
      setParentText(saved.parentText);
    } else {
      const e = { nextWeek: '', needSupport: '' };
      setExtra(e);
      setSchoolText(schoolDraft(cls, week, from, to, sum, e));
      setParentText(parentDraft(cls, from, to, sum, e));
    }
    setLoadedFor(key);
  }, [sum, d, savedQ, saved, week, loadedFor, cls, from, to]);

  const regenerate = () => {
    if (!sum) return;
    setSchoolText(schoolDraft(cls, week, from, to, sum, extra));
    setParentText(parentDraft(cls, from, to, sum, extra));
    toast('已依最新資料重新產生');
  };
  const save = async () => {
    const rec = { classId: cls.id!, week, schoolText, parentText, extra, savedAt: Date.now() };
    if (saved) await db.weeklyReports.update(saved.id!, rec);
    else await db.weeklyReports.add(rec);
    toast(`第 ${week} 週小結已存檔`);
  };
  const copy = async (t: string) => {
    try {
      await navigator.clipboard.writeText(t);
      toast('已複製，可以貼到 LINE 或公文系統');
    } catch {
      toast('複製失敗，請手動選取文字', 'error');
    }
  };

  const text = tab === 'school' ? schoolText : parentText;
  const setText = tab === 'school' ? setSchoolText : setParentText;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">每週小結</h1>
          <p className="page-sub">自動整理這週的點名、作業、積分和各種紀錄，產生給學校和給家長的兩份文字。</p>
        </div>
        <div className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-1 py-0.5 text-sm">
          <button className="rounded-full px-2 py-0.5 hover:bg-paper disabled:opacity-30" disabled={week <= 1} onClick={() => setWeek((w) => w - 1)} aria-label="上一週">
            ‹
          </button>
          <span className="px-1 font-medium tabular-nums">
            第 {week} 週・{shortDate(from).replace(/（.）/, '')}–{shortDate(to).replace(/（.）/, '')}
          </span>
          <button className="rounded-full px-2 py-0.5 hover:bg-paper" onClick={() => setWeek((w) => w + 1)} aria-label="下一週">
            ›
          </button>
          {week !== thisWeek && (
            <button className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted hover:text-ink" onClick={() => setWeek(thisWeek)}>
              本週
            </button>
          )}
        </div>
      </div>

      {!cls.startDate && <div className="card bg-brand-soft/50 text-sm">還沒設定開學日，週次會不準，請到「設定與資料」填開學日。</div>}

      {!d || !sum ? null : !d.students.length ? (
        <div className="card">
          <Empty>先到「班級名單」加入學生</Empty>
        </div>
      ) : (
        <>
          <StatRow
            items={[
              { label: '出勤率', value: sum.att ? pctText(sum.att.rate) : '—', sub: sum.att ? `點名 ${sum.att.days} 天` : '這週沒點名' },
              { label: '作業繳交率', value: sum.hw ? pctText(sum.hw.rate) : '—', sub: `${sum.hwCount} 份作業` },
              { label: '積分', value: <><span className="text-emerald-600">+{sum.plus}</span> <span className="text-danger">{sum.minus}</span></>, sub: `${sum.pointCount} 筆` },
              { label: '違紀', value: `${sum.violations} 件`, tone: sum.violations ? 'danger' : undefined },
              { label: '聯繫家長', value: `${sum.parents} 次`, sub: sum.visits ? `家訪 ${sum.visits} 次` : undefined },
            ]}
          />

          <div className="grid grid-cols-[1fr_18rem] gap-4">
            <div className="card space-y-3">
              <div className="flex items-center justify-between">
                <div className="seg">
                  <button aria-pressed={tab === 'parent'} onClick={() => setTab('parent')}>
                    給家長（聯絡簿／LINE）
                  </button>
                  <button aria-pressed={tab === 'school'} onClick={() => setTab('school')}>
                    給學校（週報）
                  </button>
                </div>
                <span className="text-xs text-muted">{saved ? `已存檔・${new Date(saved.savedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '尚未存檔'}</span>
              </div>
              <textarea id="weekly-text" className="input min-h-[20rem] font-mono text-sm leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                <button className="btn" onClick={regenerate}>
                  依最新資料重新產生
                </button>
                <button className="btn" onClick={() => copy(text)}>
                  複製這份
                </button>
                <button className="btn-primary ml-auto" onClick={save}>
                  存檔
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <div className="card space-y-3">
                <div className="text-sm font-bold">補充（會放進文字裡）</div>
                <label className="block">
                  <span className="label">下週重點／提醒</span>
                  <textarea id="weekly-next" className="input min-h-[4.5rem]" value={extra.nextWeek} onChange={(e) => setExtra({ ...extra, nextWeek: e.target.value })} placeholder="例：週三校外教學，請帶水壺和午餐" />
                </label>
                <label className="block">
                  <span className="label">需要學校協助（只放給學校的版本）</span>
                  <textarea id="weekly-support" className="input min-h-[4.5rem]" value={extra.needSupport} onChange={(e) => setExtra({ ...extra, needSupport: e.target.value })} placeholder="例：教室後門門把鬆動待修" />
                </label>
                <p className="text-xs text-muted">填完按左邊「依最新資料重新產生」才會放進文字。</p>
              </div>
              <div className="card">
                <div className="mb-2 text-sm font-bold">這週值得一提</div>
                <ul className="space-y-1 text-sm">
                  {sum.stars.length > 0 && <li>⭐ 積分最多：{sum.stars.join('、')}</li>}
                  {sum.missingNames.length > 0 && <li className="text-danger">⚠ 連續未交：{sum.missingNames.join('、')}</li>}
                  {sum.events.map((e) => (
                    <li key={e}>🎉 {e}</li>
                  ))}
                  {sum.scheduleDone.map((e) => (
                    <li key={e} className="text-muted">
                      ✓ {e}
                    </li>
                  ))}
                  {!sum.stars.length && !sum.missingNames.length && !sum.events.length && !sum.scheduleDone.length && <li className="text-muted">這週還沒有特別的紀錄</li>}
                </ul>
              </div>
              {history.length > 0 && (
                <div className="card">
                  <div className="mb-2 text-sm font-bold">已存檔的週次</div>
                  <div className="flex flex-wrap gap-1">
                    {[...history]
                      .sort((a, b) => b.week - a.week)
                      .map((h) => (
                        <button key={h.id} className="filter-btn" aria-pressed={h.week === week} onClick={() => setWeek(h.week)}>
                          第 {h.week} 週
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
