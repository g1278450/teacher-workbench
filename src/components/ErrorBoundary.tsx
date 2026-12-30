// 防白畫面（v0.15.5）：某一頁或某個工具出錯時，只把那一塊換成提示，不會整個網站變空白
import { Component, type ReactNode } from 'react';

type Props = { children: ReactNode; label?: string; compact?: boolean };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error(`[導師工作台] ${this.props.label ?? '畫面'}出錯`, error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const msg = `${error.name}: ${error.message}`;
    return (
      <div className={`card space-y-3 text-center ${this.props.compact ? 'py-8' : 'py-12'}`}>
        <div className="text-4xl">😵</div>
        <div className="text-lg font-bold">{this.props.label ?? '這一頁'}出了點問題</div>
        <p className="text-sm text-muted">資料沒有遺失。可以先按「再試一次」，不行的話重新整理網頁。</p>
        <div className="flex justify-center gap-2">
          <button className="btn-primary" onClick={() => this.setState({ error: null })}>
            🔄 再試一次
          </button>
          <button className="btn" onClick={() => location.reload()}>
            重新整理網頁
          </button>
        </div>
        <details className="mx-auto max-w-xl text-left text-xs text-muted">
          <summary className="cursor-pointer text-center">給開發者看的錯誤訊息（回報問題時請截圖這段）</summary>
          <pre className="mt-2 whitespace-pre-wrap break-all rounded-lg bg-black/5 p-3">{msg}</pre>
        </details>
      </div>
    );
  }
}
