import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useMe } from '../api/hooks';
import { pendingDebrief, type LocalMoment } from '../offline/moments';
import { isAdminish, isFictional, useSpace } from './SpaceContext';
import { Loading } from './ui';

/** Redirects to /login when not authenticated. */
export function RequireAuth() {
  const me = useMe();
  const loc = useLocation();
  if (me.isLoading) return <Loading />;
  if (!me.data) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <Outlet />;
}

function SpaceSwitcher() {
  const { spaces, spaceId, setSpaceId } = useSpace();
  if (spaces.length <= 1) return <span className="truncate text-sm muted">{spaces[0]?.name}</span>;
  return (
    <select
      aria-label="Espace"
      className="max-w-[55vw] truncate rounded-lg border border-slate-300 bg-transparent px-2 py-1 text-sm dark:border-slate-700"
      value={spaceId ?? ''}
      onChange={(e) => setSpaceId(e.target.value)}
    >
      {spaces.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
          {s.role === 'guest' ? ' (pass)' : ''}
        </option>
      ))}
    </select>
  );
}

function DebriefReminder() {
  const [m, setM] = useState<LocalMoment>();
  const loc = useLocation();
  useEffect(() => {
    void pendingDebrief().then(setM);
  }, [loc.pathname]);
  if (!m || loc.pathname.startsWith('/retour')) return null;
  return (
    <Link to={`/retour/${m.client_id}`} className="block bg-relais-700 px-4 py-2 text-center text-sm font-semibold text-white">
      Un moment Relais attend son retour (45 s) →
    </Link>
  );
}

const navCls = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-[56px] flex-1 flex-col items-center justify-center text-xs ${isActive ? 'text-relais-700 dark:text-relais-100 font-semibold' : 'muted'}`;

export function AppLayout() {
  const { space } = useSpace();
  const loc = useLocation();
  const childMatch = loc.pathname.match(/^\/children\/([^/]+)/);
  const relaisHref = childMatch ? `/relais?child=${childMatch[1]}` : '/relais';
  return (
    <div className="flex min-h-screen flex-col">
      {isFictional(space) && (
        <div className="bg-amber-200 px-4 py-1 text-center text-xs font-semibold text-amber-950">Données fictives — démo</div>
      )}
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-2 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <Link to="/home" className="text-lg font-bold text-relais-700 dark:text-relais-100">
          Relais
        </Link>
        <div className="min-w-0 flex-1">
          <SpaceSwitcher />
        </div>
        <Link to="/settings" className="btn-ghost px-2" aria-label="Paramètres">
          ⚙︎
        </Link>
      </header>
      <DebriefReminder />
      <main className="flex-1 pb-24">
        <Outlet />
      </main>
      <nav
        className="fixed inset-x-0 bottom-0 z-20 flex items-end border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-slate-800 dark:bg-slate-950"
        aria-label="Navigation principale"
      >
        <NavLink to="/home" className={navCls}>
          <span aria-hidden className="text-xl">☀︎</span>Aujourd'hui
        </NavLink>
        <NavLink to="/children" end={false} className={navCls}>
          <span aria-hidden className="text-xl">👧</span>Enfants
        </NavLink>
        <div className="flex flex-1 justify-center">
          <Link
            to={relaisHref}
            className="-mt-6 flex h-[72px] w-[72px] flex-col items-center justify-center rounded-full bg-orange-600 text-sm font-bold leading-tight text-white shadow-lg ring-4 ring-white active:scale-95 dark:ring-slate-950"
          >
            Ça
            <br />
            monte
          </Link>
        </div>
        <NavLink to="/cercle" className={navCls}>
          <span aria-hidden className="text-xl">◎</span>Cercle
        </NavLink>
        <NavLink to={isAdminish(space) ? '/team' : '/settings'} className={navCls}>
          <span aria-hidden className="text-xl">{isAdminish(space) ? '📊' : '👤'}</span>
          {isAdminish(space) ? 'Équipe' : 'Profil'}
        </NavLink>
      </nav>
    </div>
  );
}
