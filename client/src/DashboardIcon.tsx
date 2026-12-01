export type DashboardIconKind = 'edit' | 'trash' | 'close' | 'heart' | 'request' | 'shield' | 'public' | 'sports' | 'games' | 'technology' | 'arts' | 'food' | 'other' | 'camera' | 'settings' | 'bell' | 'calendar'
export default function DashboardIcon({ kind }: { kind: DashboardIconKind }) {
  const paths: Record<DashboardIconKind, string> = {
    settings:'m9 3 1-2h4l1 2 3 2 2 0 2 4-1 2v3l1 2-2 4-2 0-3 2-1 2h-4l-1-2-3-2-2 0-2-4 1-2v-3L2 9l2-4h2l3-2Zm7 9a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
    calendar:'M4 5h16v16H4V5Zm0 5h16M8 2v6m8-6v6',
    camera:'M8 6 10 3h4l2 3h5v15H3V6h5Zm8 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    edit:'m4 16-.8 5 5-.8L21 7l-4-4L4 16Zm10-10 4 4',trash:'M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7m4-7v7',close:'m6 6 12 12M6 18 18 6',
    heart:'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',request:'M15 21v-2a6 6 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M19 8v8m-4-4h8',shield:'m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z',public:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z',
    sports:'M3 9v6m3-9v12h3V6H6Zm3 6h6m0-6v12h3V6h-3Zm6 3v6',games:'M7 6h10c4 0 6 12 3 13-2 1-4-4-6-4h-4c-2 0-4 5-6 4C1 18 3 6 7 6Zm1 3v5m-2-2h4m6-2h.1m2 3h.1',technology:'M5 4h14v13H5V4Zm-2 13h18v3H3v-3Z',arts:'M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 0-4h-1a2 2 0 0 1 0-4h4a4 4 0 0 0 4-4c0-4-5-6-9-6ZM7 8h.1M12 6h.1M17 8h.1M6 13h.1',food:'M4 3v7m3-7v7m3-7v7M4 7h6m-3 3v11M19 3c-4 3-4 8 0 9V3Zm0 9v9',other:'m12 3 3 6 6 3-6 3-3 6-3-6-6-3 6-3 3-6Z',
  }
  return <svg className="dashboard-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[kind]}/></svg>
}
