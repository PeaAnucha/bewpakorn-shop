import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { NAV } from '../nav';
import { supabase } from '../lib/supabase';
import { useAccountPresence, useAppUsers } from '../lib/data';
import { onlineUserIds } from '../lib/presence';
import ChangePin from './ChangePin';
import HangingLight from './HangingLight';
import ProfileAvatarModal from './ProfileAvatarModal';
import StaticBackground from './StaticBackground';
import useLiquidGlassSurfaces from './useLiquidGlassSurfaces';
import { Avatar, ErrorBoundary, Spinner } from './ui';

function formatLastOnline(value: string | undefined) {
  if (!value) return 'ยังไม่เคยออนไลน์';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'ไม่ทราบเวลา';
  return new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date);
}

export default function Layout() {
  const { profile, can, signOut } = useAuth();
  const [pinOpen, setPinOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const [navOrder, setNavOrder] = useState<string[]>([]);
  const location = useLocation();
  const menuRef = useRef<HTMLDivElement>(null);
  const [activeMenuRect, setActiveMenuRect] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const navOrderKey = profile ? `sidebar-order:${profile.id}` : null;
  const [loadedOrderKey, setLoadedOrderKey] = useState<string | null>(null);
  const { rootRef, surfaceCallbacks } = useLiquidGlassSurfaces(1);
  const isAdmin = !!profile?.isAdmin;
  const statusAccounts = useAppUsers(isAdmin);
  const statusRecords = useAccountPresence(isAdmin);
  const onlineAccountIds = useMemo(() => onlineUserIds(statusRecords.data ?? []), [statusRecords.data]);
  const accountList = statusAccounts.data ?? [];
  const statusError = !!(statusAccounts.error || statusRecords.error);

  // เปลี่ยนหน้าแล้วเริ่มจากบนสุด และชื่อแท็บตรงกับหน้าที่เปิด
  useEffect(() => {
    window.scrollTo(0, 0);
    const page = NAV.find((n) => `/${n.path}` === location.pathname);
    document.title = page ? `${page.label} · BewStock` : 'BewStock';
    return () => { document.title = 'BewStock'; };
  }, [location.pathname]);

  useEffect(() => {
    if (!profile?.id) return;
    let warned = false;
    const sendHeartbeat = async () => {
      const { error } = await supabase.from('account_presence').upsert({ user_id: profile.id }, { onConflict: 'user_id' });
      if (error && !warned) {
        warned = true;
        console.warn('Online status is unavailable. Apply Supabase migration 013_account_presence.sql.', error);
      }
    };
    void sendHeartbeat();
    const interval = window.setInterval(() => { void sendHeartbeat(); }, 30_000);
    return () => window.clearInterval(interval);
  }, [profile?.id]);

  useEffect(() => {
    if (!navOrderKey) return;
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(navOrderKey) ?? '[]');
      setNavOrder(Array.isArray(saved) ? saved.filter((path): path is string => typeof path === 'string') : []);
    } catch {
      setNavOrder([]);
    }
    setLoadedOrderKey(navOrderKey);
  }, [navOrderKey]);

  useEffect(() => {
    if (!navOrderKey || loadedOrderKey !== navOrderKey) return;
    try { localStorage.setItem(navOrderKey, JSON.stringify(navOrder)); } catch { /* Keep the current order for this session. */ }
  }, [navOrder, navOrderKey, loadedOrderKey]);

  const items = useMemo(() => {
    const visible = NAV.filter((n) => !n.perm || can(n.perm[0], n.perm[1]));
    const rank = new Map(navOrder.map((path, index) => [path, index]));
    return visible
      .map((item, originalIndex) => ({ item, originalIndex }))
      .sort((a, b) => (rank.get(a.item.path) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.item.path) ?? Number.MAX_SAFE_INTEGER) || a.originalIndex - b.originalIndex)
      .map(({ item }) => item);
  }, [can, navOrder]);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const measure = () => {
      const active = menu.querySelector<HTMLElement>('[aria-current="page"]');
      setActiveMenuRect(active ? { x: active.offsetLeft, y: active.offsetTop, width: active.offsetWidth, height: active.offsetHeight } : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(menu);
    const active = menu.querySelector<HTMLElement>('[aria-current="page"]');
    if (active) observer.observe(active);
    return () => observer.disconnect();
  }, [location.pathname, items, reorderMode]);

  function moveNavItem(path: string, direction: -1 | 1) {
    const current = items.map((item) => item.path);
    const index = current.indexOf(path);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return;
    [current[index], current[nextIndex]] = [current[nextIndex], current[index]];
    const visiblePaths = new Set(current);
    const hiddenPaths = NAV.map((item) => item.path).filter((itemPath) => !visiblePaths.has(itemPath));
    setNavOrder([...current, ...hiddenPaths]);
  }

  return (
    <div ref={rootRef} className="vanta-page flex min-h-screen flex-col md:flex-row">
      <StaticBackground theme="app" />
      <HangingLight profileId={profile?.id} />
      <aside ref={surfaceCallbacks[0]} className="liquid-surface liquid-surface-sidebar relative z-10 backdrop-blur-sm md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col">
        <div className="flex items-center justify-between gap-3 px-4 py-3 md:block md:py-4">
          <div className="flex min-w-0 items-center gap-2 font-head text-sm font-extrabold text-accent sm:text-lg">
            <img src="/brand-logo.jpg" alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
            <span className="truncate">BewpakornShop</span>
          </div>
          <div className="flex shrink-0 items-center gap-2 md:mt-4 md:shrink">
            <Avatar src={profile?.avatarUrl} name={profile?.displayName ?? '?'} className="h-11 w-11 text-lg md:h-16 md:w-16 md:text-2xl" />
            <div className="text-sm leading-tight">
              <div className="font-bold">{profile?.displayName}</div>
              <div className="text-xs text-mute">{profile?.roles.join(', ')}</div>
              <button type="button" className="mt-1 whitespace-nowrap text-xs font-semibold text-accent hover:underline" aria-label="เปลี่ยนรูปของฉัน" onClick={() => setAvatarOpen(true)}>🖼️ เปลี่ยนรูป<span className="hidden md:inline">ของฉัน</span></button>
            </div>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-y-auto">
          <button
            type="button"
            className={`btn btn-g btn-sm shrink-0 !justify-start ${reorderMode ? 'text-accent' : ''}`}
            aria-pressed={reorderMode}
            onClick={() => setReorderMode((value) => !value)}
          >
            {reorderMode ? '✅ เสร็จสิ้นการจัดเมนู' : '↕️ จัดเรียงเมนู'}
          </button>
          {reorderMode && <button type="button" className="btn btn-g btn-sm shrink-0 !justify-start" onClick={() => setNavOrder([])}>คืนค่าเริ่มต้น</button>}
          <div ref={menuRef} className="sidebar-menu relative flex shrink-0 gap-1 md:flex-col">
          <div aria-hidden="true" className="sidebar-active-indicator" style={activeMenuRect ? { width: activeMenuRect.width, height: activeMenuRect.height, transform: `translate3d(${activeMenuRect.x}px, ${activeMenuRect.y}px, 0)`, opacity: 1 } : { opacity: 0 }} />
          {items.map((n, index) => (
            <div key={n.path} className="sidebar-nav-item flex shrink-0 items-center gap-1 md:w-full" style={{ '--nav-delay': `${Math.min(index, 8) * 35}ms` } as CSSProperties}>
              <NavLink
                to={`/${n.path}`}
                className={({ isActive }) =>
                  `sidebar-link relative flex min-w-0 flex-1 items-center gap-2 whitespace-nowrap rounded-lg border-l-[3px] border-transparent px-3 py-2 text-sm font-bold transition duration-200 ${
                    isActive ? 'text-accent' : 'text-mute hover:text-white'
                  }`
                }
              >
                <span className="sidebar-icon" aria-hidden="true">{n.icon}</span>
                {n.label}
              </NavLink>
              {reorderMode && <div className="flex shrink-0 gap-0.5">
                <button type="button" className="rounded px-1.5 py-1 text-xs text-mute hover:bg-s2 hover:text-white disabled:opacity-30" aria-label={`ย้าย ${n.label} ขึ้น`} title="ย้ายขึ้น" disabled={items[0]?.path === n.path} onClick={() => moveNavItem(n.path, -1)}>↑</button>
                <button type="button" className="rounded px-1.5 py-1 text-xs text-mute hover:bg-s2 hover:text-white disabled:opacity-30" aria-label={`ย้าย ${n.label} ลง`} title="ย้ายลง" disabled={items[items.length - 1]?.path === n.path} onClick={() => moveNavItem(n.path, 1)}>↓</button>
              </div>}
            </div>
          ))}
          </div>
        </nav>
        <div className="shrink-0 border-t border-white/10 px-3 pt-2 pb-3">
          {/* มือถือ: ดูสถานะได้ที่หน้าพนักงาน ไม่ต้องกินที่หัวทุกหน้า */}
          {isAdmin && <section aria-label="สถานะบัญชี" className="mb-2 hidden md:block">
            <div className="mb-1 flex items-center justify-between px-2 text-xs font-semibold">
              <span className="text-white">สถานะบัญชี</span>
              <span className={statusError ? 'text-warn' : 'text-mute'}>{statusError ? 'ยังไม่พร้อม' : statusAccounts.isLoading || statusRecords.isLoading ? 'กำลังตรวจ…' : `${onlineAccountIds.size}/${accountList.length} ออนไลน์`}</span>
            </div>
            <div className="max-h-36 space-y-0.5 overflow-y-auto rounded-lg bg-black/20 p-1">
              {statusError ? <p className="px-2 py-1.5 text-xs text-warn">โหลดสถานะไม่สำเร็จ ระบบจะลองใหม่ให้อัตโนมัติ</p>
                : statusAccounts.isLoading || statusRecords.isLoading ? <p className="px-2 py-1.5 text-xs text-mute">กำลังโหลดสถานะ…</p>
                  : accountList.length === 0 ? <p className="px-2 py-1.5 text-xs text-mute">ยังไม่มีบัญชี</p>
                    : [...accountList].sort((a, b) => Number(onlineAccountIds.has(b.id)) - Number(onlineAccountIds.has(a.id)) || (a.displayName || a.username).localeCompare(b.displayName || b.username)).map((account) => {
                      const online = onlineAccountIds.has(account.id);
                      const lastSeen = statusRecords.data?.find((record) => record.userId === account.id)?.lastSeenAt;
                      return <div key={account.id} className="flex items-center gap-2 rounded px-2 py-1.5 text-xs">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ring-1 ${online ? 'bg-lime-300 ring-lime-100/70 shadow-[0_0_9px_rgba(190,242,100,0.95)]' : 'bg-gray-400 ring-white/25'}`} />
                        <span className="min-w-0 flex-1 truncate text-white" title={account.username}>{account.displayName || account.username}</span>
                        <span className="flex shrink-0 flex-col items-end leading-tight">
                          <span className={online ? 'text-green-300' : 'text-mute'}>{online ? 'ออนไลน์' : 'ออฟไลน์'}</span>
                          {!online && <span className="text-[10px] text-faint" title={lastSeen ? `ออนไลน์ล่าสุด ${formatLastOnline(lastSeen)}` : 'บัญชีนี้ยังไม่เคยออนไลน์'}>{lastSeen ? `ล่าสุด ${formatLastOnline(lastSeen)}` : 'ยังไม่เคยออนไลน์'}</span>}
                        </span>
                      </div>;
                    })}
            </div>
          </section>}
          <div className="flex gap-1 md:flex-col">
            <button type="button" onClick={() => setPinOpen(true)} className="btn btn-g btn-sm w-full">🔒 เปลี่ยน PIN</button>
            <button type="button" onClick={() => void signOut()} className="btn btn-g btn-sm w-full">ออกจากระบบ</button>
          </div>
        </div>
      </aside>
      <main className="relative z-10 min-w-0 flex-1 p-4 md:p-8">
        {/* Suspense อยู่นอกกล่องที่มีแอนิเมชัน: ระหว่างโหลดโค้ดหน้าแสดง Spinner เฉยๆ
            แล้วค่อยเล่นแอนิเมชันเข้าหน้าครั้งเดียวตอนเนื้อหาจริงขึ้น */}
        <ErrorBoundary key={location.pathname}>
          <Suspense fallback={<div className="mx-auto max-w-6xl"><Spinner /></div>}>
            <div className="page-enter mx-auto max-w-6xl">
              <Outlet />
            </div>
          </Suspense>
        </ErrorBoundary>
      </main>
      {pinOpen && <ChangePin onClose={() => setPinOpen(false)} />}
      {avatarOpen && <ProfileAvatarModal onClose={() => setAvatarOpen(false)} />}
    </div>
  );
}
