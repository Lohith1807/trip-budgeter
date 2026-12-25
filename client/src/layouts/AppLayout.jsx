import { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  Compass,
  HandCoins,
  Home,
  LogOut,
  Moon,
  Plus,
  ReceiptText,
  Settings,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { tripsApi } from '../api/endpoints';
import { Avatar, DashboardSkeleton } from '../components/ui';
import { formatContactLine, formatPhone } from '../utils/phone';

export function AppLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { tripId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [tripName, setTripName] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const profileWrapRef = useRef(null);

  useEffect(() => {
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!profileOpen) return;
    const onDocClick = (e) => {
      if (profileWrapRef.current && !profileWrapRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [profileOpen]);

  const handleLogout = () => {
    setProfileOpen(false);
    logout();
    navigate('/login');
  };

  useEffect(() => {
    let active = true;
    if (!tripId) {
      setTripName('');
      return;
    }
    tripsApi
      .get(tripId)
      .then((t) => {
        if (active) setTripName(t?.name || '');
      })
      .catch(() => {
        if (active) setTripName('');
      });
    return () => {
      active = false;
    };
  }, [tripId]);

  // Expenses pages: /expenses or /trips/:tripId/expenses*
  const isExpensesRoute =
    location.pathname === '/expenses' ||
    location.pathname.startsWith('/expenses/') ||
    /\/trips\/[^/]+\/expenses(\/|$)/.test(location.pathname);

  const isSettlementsActive = /\/trips\/[^/]+\/settlements(\/|$)/.test(location.pathname);

  // Trips section is active on /trips* EXCLUDING /expenses* and /settlements*
  const isTripsActive =
    location.pathname === '/trips' ||
    location.pathname === '/trips/new' ||
    (location.pathname.startsWith('/trips/') && !isExpensesRoute && !isSettlementsActive);

  const isOverviewActive = location.pathname === '/';
  const isSettingsActive = location.pathname === '/settings';
  const showBackButton = !['/', '/trips', '/expenses', '/settings'].includes(location.pathname);
  const showNewTripButton = !isExpensesRoute && !tripId && location.pathname !== '/trips/new';

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (tripId) {
      navigate(`/trips/${tripId}`);
    } else {
      navigate('/');
    }
  };

  const tripNav = tripId
    ? [
        { to: `/trips/${tripId}/settlements`, label: 'Settlements', icon: HandCoins },
        { to: `/trips/${tripId}/members`, label: 'Members', icon: Users },
        { to: `/trips/${tripId}/analytics`, label: 'Analytics', icon: BarChart3 },
      ]
    : [];

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-canvas text-ink">
      {/* Desktop 240px sidebar / Tablet 64px icon rail */}
      <aside className="hidden h-full shrink-0 flex-col border-r border-line bg-rail md:flex md:w-16 lg:w-60">
        <div className="flex h-14 items-center gap-2.5 px-4">
          <img
            src="/logo.webp"
            alt="TripSplit"
            className="h-7 w-7 shrink-0 rounded-lg object-cover"
          />
          <span className="hidden text-base font-medium tracking-tight text-ink lg:inline">
            TripSplit
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-2 lg:px-3">
          <div className="space-y-1">
            <SidebarItem to="/" label="Home" icon={Home} active={isOverviewActive} />
            <SidebarItem to="/trips" label="Trips" icon={Compass} active={isTripsActive} />
            <SidebarItem to="/expenses" label="Expenses" icon={ReceiptText} active={isExpensesRoute} />
          </div>

          {tripNav.length > 0 && (
            <div className="mt-6 space-y-1">
              <div className="hidden truncate px-2.5 pb-1 text-xs font-normal text-muted lg:block">
                {tripName ? `Trip - ${tripName}` : 'Trip'}
              </div>
              {tripNav.map((item) => (
                <SidebarNavLink key={item.to} {...item} />
              ))}
            </div>
          )}

          <div className="mt-6 space-y-1">
            <SidebarItem to="/settings" label="Settings" icon={Settings} active={isSettingsActive} />
          </div>
        </nav>

        <div className="border-t border-line p-2 lg:p-3">
          <div className="flex flex-col items-center gap-1.5 lg:flex-row lg:items-center lg:justify-between">
            <NavLink
              to="/settings"
              title="My profile"
              className="flex min-w-0 flex-1 items-center justify-center gap-2.5 rounded-lg p-1.5 transition-colors duration-150 ease-calm hover:bg-subtle lg:justify-start"
            >
              <Avatar name={user?.name} size="md" />
              <div className="hidden min-w-0 flex-1 lg:block">
                <div className="truncate text-sm font-medium text-ink">{user?.name}</div>
                <div className="truncate text-xs text-muted">
                  {user?.email || formatPhone(user?.phone)}
                </div>
              </div>
            </NavLink>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Log out"
              title="Log out"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors duration-150 ease-calm hover:bg-subtle hover:text-neg"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main column with independent scroll container */}
      <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <header className="z-20 flex h-14 shrink-0 items-center justify-between border-b border-line bg-surface px-4 sm:px-6">
          <div className="flex items-center gap-2">
            {showBackButton ? (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Go back"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink2 transition-colors duration-150 ease-calm hover:bg-subtle hover:text-ink"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
            ) : (
              <>
                <div className="flex items-center gap-2 md:hidden">
                  <img
                    src="/logo.webp"
                    alt="TripSplit"
                    className="h-7 w-7 shrink-0 rounded-lg object-cover"
                  />
                  <span className="text-base font-medium tracking-tight text-ink">TripSplit</span>
                </div>
                <div className="hidden text-xs font-normal text-muted md:block">
                  {isExpensesRoute ? 'Expenses' : tripId ? 'Trip workspace' : 'All trips'}
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink2 transition-colors duration-150 ease-calm hover:bg-subtle hover:text-ink"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {/* Hide navigation + New trip button on Expenses and inside open trips */}
            {showNewTripButton && (
              <button
                type="button"
                onClick={() => navigate('/trips/new')}
                className="hidden h-8 items-center gap-1.5 rounded-lg bg-ink px-3 text-xs font-medium text-canvas transition-opacity duration-150 ease-calm hover:opacity-90 active:scale-[0.98] sm:inline-flex"
              >
                <Plus className="h-4 w-4" />
                New trip
              </button>
            )}
            <div ref={profileWrapRef} className="relative md:hidden">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-label="Open profile menu"
                className="flex items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                <Avatar name={user?.name} size="sm" />
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-line bg-surface p-1.5 shadow-float toast-enter"
                >
                  <div className="flex items-center gap-2.5 border-b border-line px-2.5 py-2.5">
                    <Avatar name={user?.name} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-ink">{user?.name}</div>
                      <div className="truncate text-xs text-muted">{formatContactLine(user)}</div>
                    </div>
                  </div>
                  <div className="pt-1 space-y-0.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/settings');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-ink2 transition-colors hover:bg-subtle hover:text-ink"
                    >
                      <User className="h-4 w-4 text-muted" />
                      My profile
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-neg transition-colors hover:bg-subtle"
                    >
                      <LogOut className="h-4 w-4 text-neg" />
                      Log out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain">
          <div className="mx-auto w-full max-w-[1440px] px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
            <Suspense fallback={<DashboardSkeleton />}>
              <Outlet />
            </Suspense>
          </div>
        </main>

        {/* Mobile pinned bottom nav bar — distinct tabs, + hidden on Expenses */}
        <nav className="z-30 flex shrink-0 items-center justify-around border-t border-line bg-surface px-1 pt-2 pb-safe md:hidden">
          <MobileTab to="/" label="Home" icon={Home} active={isOverviewActive} />
          <MobileTab to="/trips" label="Trips" icon={Compass} active={isTripsActive} />
          {showNewTripButton && (
            <button
              type="button"
              onClick={() => navigate('/trips/new')}
              aria-label="New trip"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-brand-ink transition-[opacity,transform] duration-150 ease-calm hover:bg-brand-hover active:scale-[0.96]"
            >
              <Plus className="h-5 w-5" />
            </button>
          )}
          <MobileTab to="/expenses" label="Expenses" icon={ReceiptText} active={isExpensesRoute} />
          {tripId ? (
            <MobileTab
              to={`/trips/${tripId}/settlements`}
              label="Settlements"
              icon={HandCoins}
              active={isSettlementsActive}
            />
          ) : (
            <MobileTab to="/settings" label="Settings" icon={Settings} active={isSettingsActive} />
          )}
        </nav>
      </div>
    </div>
  );
}

function SidebarItem({ to, label, icon: Icon, active }) {
  return (
    <NavLink
      to={to}
      title={label}
      className={`flex h-9 items-center justify-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors duration-150 ease-calm lg:justify-start ${
        active
          ? 'bg-subtle font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
          : 'font-normal text-ink2 hover:bg-subtle hover:text-ink'
      }`}
    >
      <Icon className="h-4 w-4 shrink-0 text-muted" />
      <span className="hidden truncate lg:inline">{label}</span>
    </NavLink>
  );
}

function SidebarNavLink({ to, label, icon: Icon }) {
  return (
    <NavLink
      to={to}
      title={label}
      className={({ isActive }) =>
        `flex h-9 items-center justify-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors duration-150 ease-calm lg:justify-start ${
          isActive
            ? 'bg-subtle font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
            : 'font-normal text-ink2 hover:bg-subtle hover:text-ink'
        }`
      }
    >
      <Icon className="h-4 w-4 shrink-0 text-muted" />
      <span className="hidden truncate lg:inline">{label}</span>
    </NavLink>
  );
}

function MobileTab({ to, label, icon: Icon, active }) {
  return (
    <NavLink
      to={to}
      className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 py-1 text-[11px] transition-colors duration-150 ease-calm ${
        active ? 'font-medium text-ink' : 'font-normal text-muted'
      }`}
    >
      <Icon className="h-[18px] w-[18px]" />
      <span className="truncate">{label}</span>
    </NavLink>
  );
}
