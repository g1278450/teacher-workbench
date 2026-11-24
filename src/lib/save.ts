// 下載檔案，依環境走三條路：
// 1. claude.ai 上有下載功能（登入的人）：跳確認視窗後存檔
// 2. 在 claude.ai 或其他網頁框架裡、但不能下載（例如沒登入的公開連結）：跳出「複製保存」視窗
// 3. 自己電腦直接打開檔案：一般下載
type Downloads = { save: (r: { filename: string; data: Blob }) => Promise<unknown> };
export type SaveResult = 'saved' | 'manual' | 'declined';

export interface ManualSave {
  filename: string;
  text: string;
  kind: 'json' | 'table'; // 備份文字、或可以貼到試算表的表格
}
export const MANUAL_SAVE_EVT = 'twb:manual-save';

async function claudeDownloads(): Promise<Downloads | null> {
  const c = (window as any).claude;
  if (!c?.use) return null;
  try {
    return (await c.use('downloads')) as Downloads | null;
  } catch {
    return null;
  }
}

/** 被放在別人的頁面框架裡（claude.ai 就是）：這時網頁自己觸發的下載會被擋 */
const framed = () => {
  try {
    return !!(window as any).claude || window.self !== window.top;
  } catch {
    return true;
  }
};

/**
 * 存檔。fallbackText：不能下載時，改給老師複製的文字（備份 JSON，或用 Tab 分欄的表格）
 */
export async function saveFile(filename: string, data: Blob, fallbackText?: string): Promise<SaveResult> {
  const dl = await claudeDownloads();
  if (dl) {
    try {
      await dl.save({ filename, data });
      return 'saved';
    } catch (e: any) {
      if (e?.code === 'declined') return 'declined';
      // 其他錯誤（不能用、沒授權…）：往下走替代方式
    }
  }
  if (framed() && fallbackText !== undefined) {
    const detail: ManualSave = { filename, text: fallbackText, kind: filename.endsWith('.json') ? 'json' : 'table' };
    window.dispatchEvent(new CustomEvent(MANUAL_SAVE_EVT, { detail }));
    return 'manual';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return 'saved';
}
