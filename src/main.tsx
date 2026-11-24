import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ToastProvider } from './components/Toast';
import { ManualSaveLayer } from './components/ManualSave';
import { FxProvider } from './fx/settings';
import './index.css';

// 請瀏覽器不要在空間不足時自動清掉資料
navigator.storage?.persist?.().catch(() => {});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ToastProvider>
      <FxProvider>
        <App />
      </FxProvider>
      <ManualSaveLayer />
    </ToastProvider>
  </React.StrictMode>,
);
