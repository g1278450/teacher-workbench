// 下載檔案：放在 claude.ai 上時走平台的下載功能（會跳確認視窗），在自己電腦打開時用一般下載
type Downloads = { save: (r: { filename: string; data: Blob }) => Promise<unknown> };

async function claudeDownloads(): Promise<Downloads | null> {
  const c = (window as any).claude;
  if (!c?.use) return null;
  try {
    return (await c.use('downloads')) as Downloads | null;
  } catch {
    return null;
  }
}

/** 存檔；老師在確認視窗按取消時回傳 false */
export async function saveFile(filename: string, data: Blob): Promise<boolean> {
  const dl = await claudeDownloads();
  if (dl) {
    try {
      await dl.save({ filename, data });
      return true;
    } catch (e: any) {
      if (e?.code === 'declined') return false;
      // 其他錯誤：改用一般下載試試
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return true;
}
