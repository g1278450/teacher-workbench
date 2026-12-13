// v0.11.0：內建內容適合哪些年級。沒列出的＝中、高年級（MH）
import type { DailyCat, DailyItem } from './types';

// 低年級也適合（LMH）
const ALL: Partial<Record<DailyCat, string[]>> = {
  idiom: ['守株待兔', '畫蛇添足', '亡羊補牢', '井底之蛙', '對牛彈琴', '揠苗助長', '自相矛盾', '鐵杵磨成針', '一心一意', '三心二意', '七上八下', '五花八門', '興高采烈', '手忙腳亂', '津津有味', '同心協力', '一舉兩得', '半途而廢', '全神貫注', '助人為樂'],
  poem: ['靜夜思', '春曉', '登鸛雀樓', '憫農', '詠鵝', '江南', '畫', '所見', '梅花', '小池', '村居', '尋隱者不遇', '相思', '賦得古原草送別（節選）', '詠柳'],
  people: ['曹沖', '司馬光', '孟子', '愛迪生', '萊特兄弟', '海倫・凱勒', '南丁格爾', '牛頓'],
  english: ['Good morning!', 'How are you today?', 'Nice to meet you.', 'Thank you very much.', "I'm sorry.", "Let's go!", 'You can do it!', 'Well done!', "I'm hungry.", 'Please be quiet.', 'Line up, please.', 'Wash your hands.', 'Happy birthday to you!', 'See you tomorrow!', 'Excuse me.', 'I can swim.', "It's sunny today."],
  music: ['莫札特《小星星變奏曲》', '聖桑《動物狂歡節》', '普羅高菲夫《彼得與狼》', '布拉姆斯〈搖籃曲〉', '貝多芬《給愛麗絲》', '鋼琴有幾個鍵？', '柴可夫斯基《胡桃鉗》', '管弦樂團的四大家族'],
  art: ['《星夜》', '《向日葵》', '三原色', '冷色與暖色', '草間彌生的圓點', '馬諦斯的剪紙', '翠玉白菜', '《睡蓮》'],
  science: ['為什麼天空是藍色的？', '彩虹是怎麼來的？', '閃電和雷聲', '最大的動物', '跑最快的陸上動物', '蝴蝶的一生', '昆蟲有幾隻腳？', '種子怎麼旅行？', '水的三種樣子', '為什麼要刷牙？', '睡覺很重要', '磁鐵', '珊瑚是動物', '變色龍為什麼會變色？', '月亮為什麼會變形狀？'],
  math: ['腦筋急轉彎', '重量', '找規律 2', '分糖果', '排隊', '爬樓梯'],
  taiwan: ['玉山', '日月潭', '台灣黑熊', '台灣藍鵲', '石虎', '珍珠奶茶', '台灣獼猴', '黑面琵鷺', '台北 101', '野柳女王頭', '布袋戲'],
};

// 只適合高年級（H）
const HIGH: Partial<Record<DailyCat, string[]>> = {
  idiom: ['入木三分', '杯弓蛇影', '不恥下問'],
  poem: ['春夜喜雨', '出塞', '涼州詞', '送元二使安西', '飲湖上初晴後雨', '惠崇春江晚景', '楓橋夜泊', '題西林壁'],
  people: ['司馬遷', '達爾文', '愛因斯坦', '祖沖之', '諾貝爾'],
  english: ['Knowledge is power.', 'Teamwork makes the dream work.', 'Better late than never.', 'Time flies.'],
  music: ['節拍與速度', '德布西〈月光〉', '巴哈'],
  art: ['透視法', '《谿山行旅圖》', '《富春山居圖》', '畢卡索與立體派', '《拾穗》'],
  science: ['光年是時間嗎？', '為什麼會有四季？', '為什麼冰會浮在水上？', '地震是怎麼發生的？'],
  math: ['雞兔同籠', '翻書', '魔方陣', '影子問題', '撲滿', '青蛙爬井', '年齡'],
  taiwan: ['安平古堡', '赤崁樓', '台灣的國家公園'],
};

/** 幫內建內容補上年級標記 */
export function tagLevels(cat: DailyCat, items: DailyItem[]): DailyItem[] {
  if (cat === 'onthisday') return items.map((i) => ({ lv: 'LMH', ...i }));
  const all = new Set(ALL[cat] ?? []);
  const high = new Set(HIGH[cat] ?? []);
  return items.map((i) => ({ lv: all.has(i.title) ? 'LMH' : high.has(i.title) ? 'H' : 'MH', ...i }));
}
