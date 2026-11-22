import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ClassInfo } from '../db';
import { greeting, semesterWeek, weekdayName } from '../lib/date';
import type { PageKey } from '../nav';

const STAT_PLACEHOLDERS = [
  { label: '本週出勤率', hint: 'Sprint 2 開始記考勤後顯示' },
  { label: '作業繳交率', hint: 'Sprint 2 開始登記作業後顯示' },
  { label: '成績平均', hint: 'Sprint 4 匯入成績後顯示' },
  { label: '本週積分', hint: 'Sprint 2 開始記積分後顯示' },
  { label: '值得關注', hint: '有資料後自動判斷' },
  { label: '聯絡家長', hint: 'Sprint 3 開始記錄後顯示' },
];

export function Today({ cls, onNavigate }: { cls: ClassInfo; onNavigate: (p: PageKey) => void }) {
  const students = useLiveQuery(() => db.students.where('classId').equals(cls.id!).toArray(), [cls.id]) ?? [];
  const now = new Date();
  const week = semesterWeek(cls.startDate, now);
  const boys = students.filter((s) => s.gender === '男').length;
  const girls = students.filter((s) => s.gender === '女').length;

  return (
    <div className="space-y-6">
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
        <p className="pb-1 text-xl font-bold">
          {cls.teacherName || '老師'}，{greeting(now)}
        </p>
      </div>

      {students.length === 0 ? (
        <div className="card flex flex-col items-start gap-3 border-dashed bg-brand-soft/50">
          <p className="text-lg font-bold">第一步：把班級名單放進來</p>
          <p className="text-sm text-muted">有現成的 Excel 名單就直接匯入，不然也可以一個一個加。</p>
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
        <div className="card flex items-center gap-8">
          <div>
            <div className="text-xs text-muted">班級人數</div>
            <div className="text-3xl font-bold">
              {students.length}
              <span className="ml-1 text-base font-normal">人</span>
            </div>
          </div>
          <div className="text-sm text-muted">
            男 {boys}・女 {girls}
            {students.length - boys - girls > 0 && `・未填 ${students.length - boys - girls}`}
          </div>
          <button className="btn ml-auto" onClick={() => onNavigate('roster')}>
            查看名單
          </button>
        </div>
      )}

      <div className="grid grid-cols-3 overflow-hidden rounded-2xl border border-line bg-card">
        {STAT_PLACEHOLDERS.map((s, i) => (
          <div key={s.label} className={`p-5 ${i % 3 ? 'border-l border-line' : ''} ${i >= 3 ? 'border-t border-line' : ''}`}>
            <div className="text-xs text-muted">{s.label}</div>
            <div className="mt-1 text-3xl font-bold text-line">—</div>
            <div className="mt-1 text-xs text-muted/80">{s.hint}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
