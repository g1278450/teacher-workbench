import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ToastProvider } from './components/Toast';
import { ManualSaveLayer } from './components/ManualSave';
import { FxProvider } from './fx/settings';
import { ConflictLayer } from './components/Cloud';
import { startSync } from './lib/sync';
import './index.css';

// 請瀏覽器不要在空間不足時自動清掉資料
navigator.storage?.persist?.().catch(() => {});
// 雲端同步（只有自架網站才開；檔案版、claude.ai 版維持單機）
void startSync();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ToastProvider>
      <FxProvider>
        <App />
      </FxProvider>
      <ManualSaveLayer />
      <ConflictLayer />
    </ToastProvider>
  </React.StrictMode>,
);
