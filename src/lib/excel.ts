import * as XLSX from 'xlsx';
import type { Gender, Student } from '../db';
import { saveFile } from './save';

function saveWorkbook(wb: XLSX.WorkBook, filename: string) {
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  // 不能下載時：改給 Tab 分欄的文字，貼到試算表會自動分欄
  const tsv = XLSX.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]], { FS: '\t', blankrows: false });
  return saveFile(filename, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), tsv);
}

// 名單欄位：Excel 表頭可以用這些名稱之一
const FIELD_ALIASES: Record<string, string[]> = {
  seatNo: ['座號', '座号', '號碼', '学号', '學號', 'No', 'no'],
  name: ['姓名', '名字', '學生姓名', '学生姓名'],
  gender: ['性別', '性别'],
  height: ['身高', '身高(cm)', '身高cm', '身高(公分)'],
  weight: ['體重', '體重(kg)', '體重kg', '體重(公斤)', '体重'],
  role: ['職務', '职务', '幹部', '干部'],
  parentName: ['家長姓名', '家长姓名', '家長', '監護人'],
  parentPhone: ['家長電話', '家长电话', '電話', '联系电话', '聯絡電話'],
  address: ['地址', '住址', '居住地址', '通訊地址'],
  groupNo: ['小組', '組別', '小組編號'],
  note: ['備註', '备注'],
};

export const TEMPLATE_HEADERS = ['座號', '姓名', '性別', '身高', '體重', '職務', '小組', '家長姓名', '家長電話', '地址', '備註'];

export type RosterRow = Omit<Student, 'id' | 'classId' | 'createdAt' | 'tags'> & {
  _row: number; // Excel 第幾列（給老師對照）
  _errors: string[];
};

export function downloadRosterTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([
    TEMPLATE_HEADERS,
    [1, '王小明', '男', 132, 29, '班長', 1, '王大華', '0912-345-678', 'OO 市中山路 1 號', ''],
    [2, '林小美', '女', 128, 26, '學藝股長', 2, '林媽媽', '0923-456-789', 'OO 市民生路 2 號', '過敏體質'],
  ]);
  ws['!cols'] = TEMPLATE_HEADERS.map((h) => ({ wch: h === '備註' || h === '地址' ? 22 : 10 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '班級名單');
  saveWorkbook(wb, '班級名單範本.xlsx');
}

function normGender(v: unknown): Gender {
  const s = String(v ?? '').trim();
  if (['男', 'M', 'm', '男生'].includes(s)) return '男';
  if (['女', 'F', 'f', '女生'].includes(s)) return '女';
  return '';
}

/** 讀取 Excel / CSV，回傳解析後的名單（含逐列錯誤） */
export async function parseRosterFile(file: File): Promise<{ rows: RosterRow[]; missingName: boolean }> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', blankrows: false });

  // 找表頭列：前 10 列中第一個含「姓名」的
  const headerIdx = aoa.slice(0, 10).findIndex((r) => r.some((c) => FIELD_ALIASES.name.includes(String(c).trim())));
  if (headerIdx < 0) return { rows: [], missingName: true };

  const header = aoa[headerIdx].map((c) => String(c).trim());
  const col: Record<string, number> = {};
  for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
    const i = header.findIndex((h) => aliases.includes(h));
    if (i >= 0) col[field] = i;
  }
  const get = (r: unknown[], f: string) => (col[f] === undefined ? '' : r[col[f]]);

  const rows: RosterRow[] = [];
  aoa.slice(headerIdx + 1).forEach((r, i) => {
    const name = String(get(r, 'name')).trim();
    if (!name && r.every((c) => String(c).trim() === '')) return;
    const seatRaw = String(get(r, 'seatNo')).trim();
    const heightRaw = String(get(r, 'height')).trim();
    const weightRaw = String(get(r, 'weight')).trim();
    const errors: string[] = [];
    if (!name) errors.push('缺少姓名');
    const seatNo = seatRaw ? Number(seatRaw) : NaN;
    const height = heightRaw ? Number(heightRaw) : undefined;
    if (heightRaw && (!Number.isFinite(height) || height! < 80 || height! > 230)) errors.push('身高怪怪的');
    const weight = weightRaw ? Number(weightRaw) : undefined;
    if (weightRaw && (!Number.isFinite(weight) || weight! < 10 || weight! > 150)) errors.push('體重怪怪的');
    rows.push({
      _row: headerIdx + i + 2,
      _errors: errors,
      seatNo,
      name,
      gender: normGender(get(r, 'gender')),
      height: height && Number.isFinite(height) ? height : undefined,
      weight: weight && Number.isFinite(weight) ? weight : undefined,
      role: String(get(r, 'role')).trim(),
      parentName: String(get(r, 'parentName')).trim(),
      parentPhone: String(get(r, 'parentPhone')).trim(),
      address: String(get(r, 'address')).trim(),
      groupNo: Number(get(r, 'groupNo')) > 0 ? Number(get(r, 'groupNo')) : undefined,
      note: String(get(r, 'note')).trim(),
    });
  });

  // 沒填座號的依順序補上；重複座號標錯
  let next = Math.max(0, ...rows.map((r) => (Number.isFinite(r.seatNo) ? r.seatNo : 0))) + 1;
  for (const r of rows) if (!Number.isFinite(r.seatNo) || r.seatNo <= 0) r.seatNo = next++;
  const seen = new Map<number, number>();
  rows.forEach((r) => seen.set(r.seatNo, (seen.get(r.seatNo) ?? 0) + 1));
  rows.forEach((r) => seen.get(r.seatNo)! > 1 && r._errors.push(`座號 ${r.seatNo} 重複`));

  return { rows, missingName: false };
}

// ───────── 成績 ─────────

/** 成績範本：已經填好座號和姓名，老師只要填分數 */
export function downloadScoreTemplate(examName: string, subjects: string[], students: Student[]) {
  const ws = XLSX.utils.aoa_to_sheet([['座號', '姓名', ...subjects], ...students.map((s) => [s.seatNo, s.name])]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '成績');
  saveWorkbook(wb, `${examName}_成績範本.xlsx`);
}

/** 讀成績 Excel：用座號或姓名對應學生，表頭名稱對應科目 */
export async function parseScoreFile(file: File, subjects: string[], students: Student[]) {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', blankrows: false });
  const headerIdx = aoa.slice(0, 10).findIndex((r) => r.some((c) => FIELD_ALIASES.name.includes(String(c).trim())));
  if (headerIdx < 0) throw new Error('找不到「姓名」欄');
  const header = aoa[headerIdx].map((c) => String(c).trim());
  const nameCol = header.findIndex((h) => FIELD_ALIASES.name.includes(h));
  const seatCol = header.findIndex((h) => FIELD_ALIASES.seatNo.includes(h));
  const subjectCols = subjects.map((s) => ({ s, i: header.indexOf(s) })).filter((x) => x.i >= 0);
  if (!subjectCols.length) throw new Error(`表頭找不到任何科目（需要：${subjects.join('、')}）`);

  const bySeat = new Map(students.map((s) => [s.seatNo, s]));
  const byName = new Map(students.map((s) => [s.name, s]));
  const matched: { studentId: number; scores: Record<string, number | null> }[] = [];
  const unmatched: string[] = [];
  for (const r of aoa.slice(headerIdx + 1)) {
    const name = String(r[nameCol] ?? '').trim();
    const seat = seatCol >= 0 ? Number(r[seatCol]) : NaN;
    const st = byName.get(name) ?? (Number.isFinite(seat) ? bySeat.get(seat) : undefined);
    if (!name && !Number.isFinite(seat)) continue;
    if (!st) {
      unmatched.push(name || `座號 ${seat}`);
      continue;
    }
    const scores: Record<string, number | null> = {};
    for (const { s, i } of subjectCols) {
      const raw = String(r[i] ?? '').trim();
      const v = Number(raw);
      scores[s] = raw === '' || !Number.isFinite(v) ? null : v;
    }
    matched.push({ studentId: st.id!, scores });
  }
  return { matched, unmatched, foundSubjects: subjectCols.map((x) => x.s), missingSubjects: subjects.filter((s) => !header.includes(s)) };
}

/** 通用：把表格匯出成 Excel */
export function exportRows(fileName: string, headers: string[], rows: unknown[][]) {
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = headers.map(() => ({ wch: 14 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '資料');
  saveWorkbook(wb, fileName);
}

/** 匯出目前名單 */
export function exportRoster(students: Student[], className: string) {
  const ws = XLSX.utils.aoa_to_sheet([
    TEMPLATE_HEADERS,
    ...students.map((s) => [s.seatNo, s.name, s.gender, s.height ?? '', s.weight ?? '', s.role, s.groupNo ?? '', s.parentName, s.parentPhone, s.address, s.note]),
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '班級名單');
  saveWorkbook(wb, `${className}_名單.xlsx`);
}
