import { useEffect } from 'react';
import { useFx } from '../fx/settings';
import { CountUp } from '../fx/Decor';
import { celebrate } from '../fx/Celebrate';
import { santaFly } from '../fx/Santa';
import { daysToChristmas, daysToNewYear, greetingYear } from '../lib/zodiac';
import { fireworks } from '../fx/Fireworks';
import { db, type ClassInfo } from '../db';
import { greeting, semesterWeek, weekdayName } from '../lib/date';
import { useDashboard } from '../lib/dashboard';
import { Icon } from '../components/Icon';
import { BackupReminder } from '../components/BackupReminder';
import { findNav, type PageKey } from '../nav';
import { useNavPrefs } from '../lib/navPrefs';
import { DailyHomeCard } from './Daily';

const DEFAULT_QUICK: { label: string; icon: string; go: PageKey }[] = [
  { label: '點名', icon: 'leave', go: 'attendance' },
  { label: '登記作業', icon: 'homework', go: 'homework' },
  { label: '榮譽榜', icon: 'discipline', go: 'points' },
  { label: '聯絡簿', icon: 'notebook', go: 'contactbook' },
  { label: '工具箱', icon: 'toolbox', go: 'tools' },
  { label: '廣播', icon: 'megaphone', go: 'broadcast' },
  { label: '聯絡家長', icon: 'parents', go: 'parents' },
  { label: '新增行程', icon: 'calendar', go: 'schedule' },
];

/** 快捷入口：有設定 ⭐ 常用就用常用的（最多 8 個），沒有就用預設 */
function quickItems(fav: PageKey[], hidden: PageKey[]) {
  const favs = fav
    .filter((k) => !hidden.includes(k))
    .map((k) => findNav(k))
    .filter((i): i is NonNullable<typeof i> => !!i)
    .map((i) => ({ label: i.label, icon: i.icon, go: i.key }));
  return favs.length ? favs.slice(0, 8) : DEFAULT_QUICK.filter((q) => !hidden.includes(q.go));
}

/** 今天的事全部做完：放一次金光（一天只放一次） */
function AllDoneCelebration({ done, today }: { done: boolean; today: string }) {
  useEffect(() => {
    if (!done) return;
    try {
      if (localStorage.getItem('allDoneCelebrated') === today) return;
      localStorage.setItem('allDoneCelebrated', today);
    } catch {
      return;
    }
    celebrate({ kind: 'burst', text: '今天辛苦了！', sub: '待辦全部完成' });
    if (document.documentElement.dataset.season === 'christmas') setTimeout(santaFly, 1500); // 聖誕老人來送禮物
    if (document.documentElement.dataset.season === 'newyear') setTimeout(() => fireworks({ count: 4 }), 1200); // 放幾發煙火慶祝
  }, [done, today]);
  return null;
}

export function Today({ cls, onNavigate }: { cls: ClassInfo; onNavigate: (p: PageKey) => void }) {
  const { season } = useFx();
  const d = useDashboard(cls);
  const [navPrefs] = useNavPrefs();
  if (!d) return null;
  const { now, today, students, att, hw, recentHwIds, plus, minus, points, contacts, lastExam, ranked, examAvg, watch, lessons, current, next, isSchoolDay, todos, pending } = d;
  const week = semesterWeek(cls.startDate, now);
  const xmas = season === 'christmas';
  const toXmas = daysToChristmas(now);
  const ny = season === 'newyear';
  const toNy = daysToNewYear(now);
  const banner = xmas
    ? toXmas === 0
      ? '🎄 Merry Christmas！'
      : toXmas <= 25
        ? `🎄 離聖誕節還有 ${toXmas} 天`
        : `🎆 離跨年還有 ${toNy} 天`
    : ny
      ? toNy === 1
        ? '🎆 今晚跨年！'
        : `🎉 Happy New Year ${greetingYear(now)}！`
      : '';

  const cards = [
    {
      label: '本週出勤率',
      value: att ? <CountUp to={att.rate * 100} decimals={1} suffix="%" /> : '—',
      sub: att ? `已點名 ${att.days} 天` : '這週還沒點名',
      go: 'attendance' as PageKey,
    },
    {
      label: '作業繳交率',
      value: hw ? <CountUp to={hw.rate * 100} decimals={1} suffix="%" /> : '—',
      sub: hw ? `近兩週 ${recentHwIds.size} 份作業` : '近兩週沒有作業紀錄',
      go: 'homework' as PageKey,
    },
    {
      label: lastExam ? `${lastExam.name}平均` : '成績平均',
      value: examAvg !== null ? <CountUp to={examAvg} decimals={1} /> : '—',
      sub: lastExam ? `${ranked.length} 人參加` : '還沒有考試',
      go: 'scores' as PageKey,
    },
    {
      label: '本週積分',
      value: (
        <>
          <span className="text-emerald-600">+{plus}</span> <span className="text-danger">{minus}</span>
        </>
      ),
      sub: `記了 ${points.length} 筆`,
      go: 'points' as PageKey,
    },
    { label: '值得關注', value: <CountUp to={watch.length} suffix=" 人" />, sub: '未交、曠課、退步、積分偏低', danger: watch.length > 0 },
    { label: '聯絡家長', value: <CountUp to={contacts} suffix=" 次" />, sub: '近 30 天', go: 'parents' as PageKey },
  ];

  return (
    <div className="space-y-5">
      <AllDoneCelebration done={students.length > 0 && pending === 0} today={today} />
      <BackupReminder />
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <div className="flex items-end gap-3">
          <span className="text-5xl font-black tabular-nums">
            {now.getMonth() + 1}.{String(now.getDate()).padStart(2, '0')}
          </span>
          <span className="pb-1 text-sm leading-tight text-muted">
            {weekdayName(now)}
            <br />
            {week ? `第 ${week} 週` : '尚未設定開學日'}
          </span>
        </div>
        <div className="pb-1">
          {banner && <div className="shine-text text-sm font-bold">{banner}</div>}
          <p className="text-xl font-bold">
            {cls.teacherName || '老師'}，{xmas && toXmas === 0 ? '聖誕快樂' : ny && toNy !== 1 && now.getMonth() === 0 && now.getDate() <= 3 ? '新年快樂' : greeting(now)}
            {students.length > 0 &&
              (pending ? (
                <>
                  ，今天還有<span className="mx-1 rounded bg-brand px-1.5">{pending} 件事</span>
                </>
              ) : (
                '，今天的事都做完了 🎉'
              ))}
          </p>
        </div>
      </div>

      {students.length === 0 ? (
        <div className="card flex flex-col items-start gap-3 border-dashed bg-brand-soft/50">
          <p className="text-lg font-bold">第一步：把班級名單放進來</p>
          <p className="text-sm text-muted">有現成的 Excel 名單就直接匯入，不然也可以一個一個加。也可以到「設定與資料」載入示範班級先試玩。</p>
          <div className="flex gap-2">
            <button className="btn-primary" onClick={() => onNavigate('import')}>
              匯入 Excel 名單
            </button>
            <button className="btn" onClick={() => onNavigate('roster')}>
              手動新增
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 overflow-hidden rounded-2xl border border-line bg-card">
            {cards.map((c, i) => (
              <button
                key={i}
                disabled={!c.go}
                onClick={() => c.go && onNavigate(c.go)}
                className={`p-5 text-left transition enabled:hover:bg-brand-soft/30 ${i % 3 ? 'border-l border-line' : ''} ${i >= 3 ? 'border-t border-line' : ''}`}
              >
                <div className="text-xs text-muted">{c.label}</div>
                <div className={`mt-1 text-3xl font-bold tabular-nums ${c.danger ? 'text-danger' : ''}`}>{c.value}</div>
                <div className="mt-1 text-xs text-muted/80">{c.sub}</div>
              </button>
            ))}
          </div>

          <DailyHomeCard cls={cls} onOpen={() => onNavigate('daily')} />

          {/* 今天的課 */}
          <div className="card">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-bold">今天的課</span>
              <button className="text-xs text-muted underline-offset-2 hover:underline" onClick={() => onNavigate('timetable')}>
                課表
              </button>
            </div>
            {!isSchoolDay ? (
              <p className="text-sm text-muted">今天是週末，好好休息 ☕</p>
            ) : !lessons.length ? (
              <p className="text-sm text-muted">
                還沒排課表，
                <button className="underline underline-offset-2" onClick={() => onNavigate('timetable')}>
                  去填課表
                </button>
              </p>
            ) : (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {lessons.map(({ period, index, cell }) => {
                  const live = index === current;
                  const isNext = !live && index === next;
                  const past = current >= 0 ? index < current : next >= 0 ? index < next : true;
                  return (
                    <div
                      key={index}
                      className={`relative min-w-[7rem] flex-1 rounded-xl border px-3 py-2 ${
                        live ? 'border-brand bg-brand font-bold' : isNext ? 'border-ink' : past ? 'border-line text-muted/70' : 'border-line'
                      }`}
                    >
                      {(live || isNext) && (
                        <span className={`absolute -top-2 right-2 rounded px-1.5 text-[10px] ${live ? 'bg-ink text-white' : 'bg-ink text-white'}`}>{live ? '正在上' : '下一節'}</span>
                      )}
                      <div className="text-[11px] font-normal tabular-nums text-muted">
                        {period.start}–{period.end}
                      </div>
                      <div>{cell!.subject}</div>
                      {!cell!.mine && <div className="text-[11px] font-normal text-muted">{cell!.teacher || '科任'}</div>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 快捷入口 */}
          <div className="card">
            <div className="mb-3 font-bold">快捷入口</div>
            <div className="grid grid-cols-8 gap-2">
              {quickItems(navPrefs.fav, navPrefs.hidden).map((q) => (
                <button key={q.label} onClick={() => onNavigate(q.go)} className="flex flex-col items-center gap-1.5 rounded-xl py-2 text-sm transition hover:bg-brand-soft/50">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft">
                    <Icon name={q.icon} size={18} />
                  </span>
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* 今天要做的事 */}
            <div className="card">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-bold">今天要做的事</span>
                <span className="text-sm tabular-nums text-muted">
                  {todos.length - pending} / {todos.length}
                </span>
              </div>
              <ul className="space-y-2 text-sm">
                {todos.map((t, i) => (
                  <li key={i} className="flex items-center gap-3">
                    <button
                      onClick={() => (t.entry ? db.ledger.update(t.entry.id!, { data: { ...t.entry.data, done: !t.done } }) : t.go && onNavigate(t.go))}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-xs ${
                        t.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-line hover:border-emerald-500'
                      }`}
                      aria-label={t.done ? '已完成' : '去完成'}
                    >
                      {t.done && '✓'}
                    </button>
                    <button className={`text-left ${t.done ? 'text-muted line-through' : 'font-medium'}`} onClick={() => t.go && onNavigate(t.go)}>
                      {t.label}
                    </button>
                    {t.sub && <span className="text-xs text-muted">{t.sub}</span>}
                  </li>
                ))}
              </ul>
            </div>

            {/* 值得關注 */}
            <div className="card">
              <div className="mb-3 font-bold">值得關注的學生</div>
              {!watch.length ? (
                <p className="text-sm text-muted">目前沒有需要特別留意的學生</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {watch.slice(0, 8).map((w) => (
                    <li key={w.s.id} className="flex items-center gap-2">
                      <span className="w-16 shrink-0 font-medium">{w.s.name}</span>
                      <div className="flex flex-wrap gap-1">
                        {w.reasons.map((r) => (
                          <span key={r} className="chip bg-brand-soft">
                            {r}
                          </span>
                        ))}
                      </div>
                    </li>
                  ))}
                  {watch.length > 8 && <li className="text-xs text-muted">還有 {watch.length - 8} 人…</li>}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
