import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  FileText,
  Home,
  Link2,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Navigation,
  Settings,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import Logo from './Logo';
import { useAuth } from '../hooks/useAuth';
import { usePreferences } from '../hooks/usePreferences';
import { logoutUser } from '../firebase/auth';

export default function Navbar() {
  const {
    authUser,
    profile,
    connectedContacts,
    isDemoMode,
    isOnline,
    demoLogout,
  } = useAuth();
  const { theme, language, t, updatePreferences } = usePreferences();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isWoman = profile?.role === 'woman';
  const isPaired =
    connectedContacts.length > 0 ||
    (isWoman ? Boolean(profile?.caretakerId) : Boolean(profile?.womanId));
  const dashboardPath = isWoman ? '/woman/dashboard' : '/caretaker/dashboard';

  const navItems = isWoman
    ? [
        { to: '/woman/dashboard', label: t('navDashboard'), icon: Home },
        { to: '/journey', label: t('navSafeJourney'), icon: Navigation },
        { to: '/nearby', label: t('navNearby'), icon: MapPin },
        { to: '/reports', label: t('navReports'), icon: FileText },
        { to: '/contacts', label: t('navContacts'), icon: Users },
      ]
    : [
        { to: '/caretaker/dashboard', label: t('navDashboard'), icon: Home },
        { to: '/reports', label: t('navReports'), icon: FileText },
        { to: '/nearby', label: t('navNearby'), icon: MapPin },
        { to: '/pair', label: t('navPair'), icon: Link2 },
      ];

  async function handleLogout() {
    setLoggingOut(true);
    try {
      if (isDemoMode) {
        demoLogout();
      } else {
        await logoutUser(authUser?.uid);
      }
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  }

  function toggleTheme() {
    updatePreferences(
      { theme: theme === 'dark' ? 'light' : 'dark' },
      authUser?.uid,
      isDemoMode
    );
  }

  function toggleLanguage() {
    updatePreferences(
      { language: language === 'en' ? 'kn' : 'en' },
      authUser?.uid,
      isDemoMode
    );
  }

  return (
    <header className="border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
      {!isOnline && (
        <div className="bg-amber-600 px-4 py-1.5 text-center text-xs font-medium text-white">
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="h-3.5 w-3.5" />
            {t('offlineBanner')}
          </span>
        </div>
      )}

      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Link to={dashboardPath} className="shrink-0 focus:outline-none">
            <Logo size="sm" />
          </Link>

          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold sm:px-2 sm:text-[11px] ${
              isDemoMode
                ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
                : 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isDemoMode ? 'bg-amber-600' : 'bg-green-600'
              }`}
            />
            <span className="sm:hidden">{isDemoMode ? 'Demo' : 'Live'}</span>
            <span className="hidden sm:inline">
              {isDemoMode ? t('demoMode') : t('liveMode')}
            </span>
          </span>

          <div className="hidden items-center gap-2 text-sm md:flex">
            <span className="font-medium text-neutral-900 dark:text-neutral-100">
              {profile?.fullName || 'Account'}
            </span>
            <span className="rounded border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-xs font-medium text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
              {isWoman ? t('roleWoman') : t('roleCaretaker')}
            </span>
          </div>
        </div>

        {/* Desktop navigation */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                      : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Right actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Link
            to={isWoman ? '/contacts' : '/pair'}
            className={`hidden min-h-[38px] items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors sm:inline-flex ${
              isPaired
                ? 'border-green-200 bg-green-50 text-green-800 hover:bg-green-100 dark:border-green-800 dark:bg-green-950/60 dark:text-green-300'
                : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isPaired ? 'bg-green-600' : 'bg-amber-500'
              }`}
            />
            <span>{isPaired ? t('connected') : t('notConnected')}</span>
          </Link>

          <button
            type="button"
            onClick={toggleLanguage}
            aria-label="Switch language"
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-md border border-neutral-200 bg-white px-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
            title="Switch English / Kannada"
          >
            {language === 'en' ? 'ಕನ್ನಡ' : 'EN'}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? t('lightMode') : t('darkMode')}
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-md border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <Link
            to="/settings"
            aria-label={t('navSettings')}
            className="hidden min-h-[38px] items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 sm:inline-flex dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t('navSettings')}</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            aria-label={t('navLogout')}
            className="hidden min-h-[38px] items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 sm:inline-flex dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden md:inline">
              {loggingOut ? t('navSigningOut') : t('navLogout')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50 lg:hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Navigation */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-neutral-200 bg-neutral-50 px-4 py-3 lg:hidden dark:border-neutral-800 dark:bg-neutral-950"
        >
          <div className="mb-3 flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400">
            <span>
              <strong className="text-neutral-900 dark:text-neutral-100">{profile?.fullName}</strong>{' '}
              ({isWoman ? t('roleWoman') : t('roleCaretaker')})
            </span>
            <span className={isPaired ? 'text-green-700 dark:text-green-400' : 'text-amber-700 dark:text-amber-400'}>
              {isPaired ? t('connected') : t('notConnected')}
            </span>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${
                      isActive
                        ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                        : 'bg-white text-neutral-800 hover:bg-neutral-100 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}

            <NavLink
              to="/settings"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex min-h-[44px] items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${
                  isActive
                    ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                    : 'bg-white text-neutral-800 hover:bg-neutral-100 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800'
                }`
              }
            >
              <Settings className="h-4 w-4" />
              <span>{t('navSettings')}</span>
            </NavLink>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex min-h-[44px] items-center gap-2 rounded-md border border-neutral-200 bg-white px-3 py-2 text-left text-sm font-medium text-red-700 hover:bg-red-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-red-400"
            >
              <LogOut className="h-4 w-4" />
              <span>{loggingOut ? t('navSigningOut') : t('navLogout')}</span>
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
