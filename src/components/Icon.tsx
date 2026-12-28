import type { ReactNode } from 'react';

// 簡約線性圖示（24×24，描邊）
const P = (d: string) => <path d={d} />;

const ICONS: Record<string, ReactNode> = {
  home: P('M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'),
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      {P('M8 2v4M16 2v4M3 10h18M8 14h3M8 17h6')}
    </>
  ),
  timetable: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      {P('M3 9h18M3 15h18M9 3v18M15 3v18')}
    </>
  ),
  leave: P('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9'),
  discipline: (
    <>
      {P('M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z')}
      {P('M12 8v4M12 16h.01')}
    </>
  ),
  homework: P('M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5M9 7h7M9 11h5'),
  seat: (
    <>
      {P('M7 3h10M12 3v3')}
      <rect x="3" y="9" width="7" height="5" rx="1" />
      <rect x="14" y="9" width="7" height="5" rx="1" />
      <rect x="3" y="17" width="7" height="4" rx="1" />
      <rect x="14" y="17" width="7" height="4" rx="1" />
    </>
  ),
  worklog: (
    <>
      <rect x="8" y="2" width="8" height="4" rx="1" />
      {P('M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 12h6M9 16h4')}
    </>
  ),
  students: (
    <>
      <circle cx="9" cy="8" r="4" />
      {P('M2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 9M22 21v-1a6 6 0 0 0-4-5.6')}
    </>
  ),
  scores: P('M3 3v18h18M7 15v2M11 10v7M15 6v11M19 12v5'),
  subjects: P('M16 3h5v5M8 3H3v5M12 22v-8.3a4 4 0 0 0-1.2-2.9L3 3M15 9l6-6'),
  elite: P('M3 17l6-6 4 4 8-8M14 7h7v7'),
  quality: (
    <>
      <circle cx="12" cy="8" r="6" />
      {P('M8.2 13.1 7 22l5-3 5 3-1.2-8.9')}
    </>
  ),
  talks: P('M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5'),
  profile: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="2.5" />
      {P('M5.5 17a3.5 3.5 0 0 1 7 0M15 9h3M15 13h3')}
    </>
  ),
  flag: P('M4 22V4M4 4h13l-2 4 2 4H4'),
  note: P('M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5zM15 3v6h6M8 13h8M8 17h5'),
  heart: P('M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z'),
  career: (
    <>
      <circle cx="12" cy="12" r="10" />
      {P('m16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3z')}
    </>
  ),
  parents: (
    <>
      {P('M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2')}
      <circle cx="9" cy="7" r="4" />
      {P('M17 11l2 2 4-4')}
    </>
  ),
  safety: (
    <>
      {P('M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z')}
      {P('m9 12 2 2 4-4')}
    </>
  ),
  weekly: P('M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8'),
  comments: P('M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'),
  settings: P('M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6'),
  sparkles: P('M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9zM5 2l.7 1.6L7.3 4.3 5.7 5 5 6.6 4.3 5 2.7 4.3l1.6-.7z'),
  book: P('M2 4h7a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H2zM22 4h-7a3 3 0 0 0-3 3v14a2 2 0 0 1 2-2h8z'),
  notebook: P('M5 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5zM5 3v18M9 8h6M9 12h6M9 16h3M3 7h4M3 12h4M3 17h4'),
  star: P('M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z'),
  toolbox: P('M3 8h18v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM8 8V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3M3 13h18M10 13v2h4v-2'),
  megaphone: P('M3 10v4a1 1 0 0 0 1 1h3l6 4V5L7 9H4a1 1 0 0 0-1 1zM16.5 9a3.5 3.5 0 0 1 0 6M19 6a7.5 7.5 0 0 1 0 12'),
  plus: P('M12 5v14M5 12h14'),
  download: P('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3'),
  upload: P('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12'),
  edit: P('M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      {P('m21 21-4.3-4.3')}
    </>
  ),
  check: P('M20 6 9 17l-5-5'),
  warn: P('M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01'),
  x: P('M18 6 6 18M6 6l12 12'),
  trash: P('M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6'),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      {P('M12 7v5l3 2')}
    </>
  ),
};

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18, className = '' }: { name: string; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {ICONS[name] ?? ICONS.dashboard}
    </svg>
  );
}
