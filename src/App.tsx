import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { findNav, type PageKey } from './nav';
import { useCurrentClassId, usePref, type FontSize, type Theme } from './lib/prefs';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { Onboarding } from './pages/Onboarding';
import { Today } from './pages/Today';
import { Roster } from './pages/Roster';
import { ImportExcel } from './pages/ImportExcel';
import { Settings } from './pages/Settings';
import { ComingSoon } from './pages/ComingSoon';
import { Attendance } from './pages/Attendance';
import { Homework } from './pages/Homework';
import { Discipline } from './pages/Discipline';
import { Parents } from './pages/Parents';
import { Timetable } from './pages/Timetable';
import { Scores } from './pages/Scores';
import { LedgerPage } from './components/LedgerPage';
import { CounselingMonthly } from './components/CounselingMonthly';
import { LEDGERS } from './lib/ledgers';
import { Profiles } from './pages/Profiles';
import { Comments } from './pages/Comments';
import { Weekly } from './pages/Weekly';
import { Seating } from './pages/Seating';
import { Notes } from './pages/Notes';
import { Broadcast } from './pages/Broadcast';
import { Tools } from './pages/Tools';
import { Wishes } from './pages/Wishes';
import { ContactBook } from './pages/ContactBook';
import { Daily } from './pages/Daily';
import { Assistant } from './pages/Assistant';
import { GateMessage, LoginPage } from './components/Cloud';
import { useCloud } from './lib/sync';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OPEN_TOOL_EVT, TimerLayer } from './fx/TimerLayer';

// 用網址 # 記住目前頁面，重新整理不會跳回首頁
// claude.ai 保留了 #settings，所以設定頁的網址用 #setup
const HASH_ALIAS: Partial<Record<PageKey, string>> = { settings: 'setup' };
const readHash = (): PageKey => {
  const raw = location.hash.slice(1);
  const k = ((Object.entries(HASH_ALIAS).find(([, v]) => v === raw)?.[0] ?? raw) as PageKey);
  return findNav(k) ? k : 'today';
};

export default function App() {
  const [page, setPage] = useState<PageKey>(readHash);
  const [fontSize, setFontSize] = usePref<FontSize>('fontSize', 'standard', 'data-size');
  const [theme, setTheme] = usePref<Theme>('theme', 'warm', 'data-theme');
  const [classId, setClassId] = useCurrentClassId();
  const classes = useLiveQuery(() => db.classes.toArray());
  const cloud = useCloud();
  const [holdLogin, setHoldLogin] = useState(false); // 登入頁還在問「要不要設密碼」

  useEffect(() => {
    const onHash = () => setPage(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const navigate = (p: PageKey) => {
    location.hash = HASH_ALIAS[p] ?? p;
    setPage(p);
    window.scrollTo(0, 0);
  };

  // 網頁版（有開雲端）一定要登入才能用；檔案版不受影響
  if (cloud.enabled) {
    if (cloud.auth === 'off' || cloud.auth === 'loading') return <GateMessage text="連線中…" />;
    if (cloud.auth === 'error') return <GateMessage text="連不上雲端服務，請確認網路後重新整理。" retry />;
    if (cloud.auth !== 'in' || holdLogin) return <LoginPage onHold={setHoldLogin} />;
    if (!cloud.state.ready) return <GateMessage text="正在取回你的班級資料…" />;
  }

  if (classes === undefined) return null; // 資料庫載入中
  const cls = classes.find((c) => c.id === classId) ?? classes[0];
  if (!cls) return <Onboarding onCreated={(id) => setClassId(id)} />;

  const item = findNav(page)!;
  let content;
  switch (page) {
    case 'today':
      content = <Today cls={cls} onNavigate={navigate} />;
      break;
    case 'roster':
      content = <Roster cls={cls} onNavigate={navigate} />;
      break;
    case 'import':
      content = <ImportExcel cls={cls} onNavigate={navigate} />;
      break;
    case 'attendance':
      content = <Attendance cls={cls} />;
      break;
    case 'homework':
      content = <Homework cls={cls} />;
      break;
    case 'points':
      content = <Discipline cls={cls} />;
      break;
    case 'talks':
    case 'counseling':
    case 'safety':
    case 'events':
    case 'worklog':
    case 'schedule':
      // key 讓切換台帳時重置篩選狀態
      content = (
        <LedgerPage key={page} cls={cls} config={LEDGERS[page]} extra={page === 'counseling' ? <CounselingMonthly cls={cls} onNavigate={navigate} /> : undefined} />
      );
      break;
    case 'timetable':
      content = <Timetable cls={cls} />;
      break;
    case 'scores':
      content = <Scores cls={cls} />;
      break;
    case 'parents':
      content = <Parents cls={cls} onNavigate={navigate} />;
      break;
    case 'settings':
      content = <Settings cls={cls} onSwitchClass={setClassId} />;
      break;
    case 'profiles':
      content = <Profiles cls={cls} onNavigate={navigate} />;
      break;
    case 'comments':
      content = <Comments cls={cls} />;
      break;
    case 'weekly':
      content = <Weekly cls={cls} />;
      break;
    case 'seating':
      content = <Seating key={cls.id} cls={cls} />;
      break;
    case 'broadcast':
      content = <Broadcast key={cls.id} cls={cls} />;
      break;
    case 'contactbook':
      content = <ContactBook key={cls.id} cls={cls} />;
      break;
    case 'tools':
      content = <Tools key={cls.id} cls={cls} />;
      break;
    case 'assistant':
      content = <Assistant key={cls.id} cls={cls} />;
      break;
    case 'daily':
      content = <Daily key={cls.id} cls={cls} />;
      break;
    case 'wishes':
      content = <Wishes key={cls.id} cls={cls} />;
      break;
    case 'notes':
      content = <Notes cls={cls} />;
      break;
    default:
      content = <ComingSoon item={item} />;
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar cls={cls} page={page} onNavigate={navigate} />
      <div className="min-w-0 flex-1">
        <TopBar
          classes={classes}
          current={cls}
          onSwitchClass={setClassId}
          fontSize={fontSize}
          onFontSize={setFontSize}
          theme={theme}
          onTheme={setTheme}
        />
        <main className="mx-auto max-w-6xl px-8 py-8">
          <ErrorBoundary key={`${page}-${cls.id}`}>{content}</ErrorBoundary>
        </main>
      </div>
      <TimerLayer
        onOpenTimer={() => {
          localStorage.setItem('twb-tool', 'timer');
          window.dispatchEvent(new CustomEvent(OPEN_TOOL_EVT, { detail: 'timer' }));
          navigate('tools');
        }}
      />
    </div>
  );
}
