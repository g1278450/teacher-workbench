import type { NavItem } from '../nav';

export function ComingSoon({ item }: { item: NavItem }) {
  return (
    <div>
      <h1 className="page-title">{item.label}</h1>
      <div className="card mt-6 flex flex-col items-center py-16 text-center">
        <div className="mb-3 text-4xl">🚧</div>
        <p className="font-medium">這個功能還在做</p>
        <p className="mt-1 text-sm text-muted">預計在 {item.sprint} 完成</p>
      </div>
    </div>
  );
}
