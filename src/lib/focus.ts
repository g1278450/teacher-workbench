// 跨頁帶一位學生過去（例如從學生檔案按「寫評語」）：只在這次切頁用一次
let focused: number | null = null;
export const setFocusStudent = (id: number) => {
  focused = id;
};
export const takeFocusStudent = () => {
  const v = focused;
  focused = null;
  return v;
};
