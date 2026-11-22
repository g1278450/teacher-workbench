import { useState } from 'react';
import { DEFAULT_OPTIONS, type ClassInfo } from '../db';

export type ClassDraft = Omit<ClassInfo, 'id' | 'createdAt'>;

export function defaultClassDraft(): ClassDraft {
  const now = new Date();
  // 民國學年度：8 月起算新學年；8 月到隔年 1 月是上學期
  const rocYear = now.getFullYear() - 1911 - (now.getMonth() < 7 ? 1 : 0);
  const firstSem = now.getMonth() >= 7 || now.getMonth() === 0;
  return {
    school: '',
    name: '',
    level: '國小',
    schoolYear: String(rocYear),
    semester: firstSem ? '上學期' : '下學期',
    startDate: '',
    teacherName: '',
    options: structuredClone(DEFAULT_OPTIONS),
  };
}

export function ClassForm({ value, onChange }: { value: ClassDraft; onChange: (v: ClassDraft) => void }) {
  const set = <K extends keyof ClassDraft>(k: K, v: ClassDraft[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="grid grid-cols-2 gap-4">
      <div>
        <label className="label">學校名稱</label>
        <input className="input" placeholder="例：OO 國小" value={value.school} onChange={(e) => set('school', e.target.value)} />
      </div>
      <div>
        <label className="label">班級名稱 *</label>
        <input className="input" placeholder="例：三年二班" value={value.name} onChange={(e) => set('name', e.target.value)} />
      </div>
      <div>
        <label className="label">導師稱呼（首頁問候用）</label>
        <input className="input" placeholder="例：王老師" value={value.teacherName} onChange={(e) => set('teacherName', e.target.value)} />
      </div>
      <div>
        <label className="label">開學日（用來算第幾週）</label>
        <input className="input" type="date" value={value.startDate} onChange={(e) => set('startDate', e.target.value)} />
      </div>
      <div>
        <label className="label">學年度</label>
        <input className="input" inputMode="numeric" value={value.schoolYear} onChange={(e) => set('schoolYear', e.target.value)} />
      </div>
      <div>
        <label className="label">學期</label>
        <select className="input" value={value.semester} onChange={(e) => set('semester', e.target.value as ClassDraft['semester'])}>
          <option>上學期</option>
          <option>下學期</option>
        </select>
      </div>
    </div>
  );
}

export function useClassDraft(initial?: ClassDraft) {
  return useState<ClassDraft>(initial ?? defaultClassDraft());
}
