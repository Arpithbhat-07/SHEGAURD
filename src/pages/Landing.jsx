import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  MapPin,
  Moon,
  Shield,
  ShieldAlert,
  Sun,
  UserCheck,
} from 'lucide-react';
import Logo from '../components/Logo';
import { useAuth } from '../hooks/useAuth';
import { usePreferences } from '../hooks/usePreferences';

export default function Landing() {
  const navigate = useNavigate();
  const { isAuthenticated, profile, isConfigured, isDemoMode, demoLogin } = useAuth();
  const { theme, language, t, updatePreferences } = usePreferences();
  const dashboardPath =
    profile?.role === 'caretaker' ? '/caretaker/dashboard' : '/woman/dashboard';

  function handleDemoLogin(role) {
    demoLogin(role);
    navigate(role === 'woman' ? '/woman/dashboard' : '/caretaker/dashboard', {
      replace: true,
    });
  }

  return (
    <div className="min-h-screen bg-white text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <header className="border-b border-neutral-200 dark:border-neutral-800">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo />
            <span
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                isDemoMode || !isConfigured
                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
                  : 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200'
              }`}
            >
              {isDemoMode || !isConfigured ? t('demoMode') : t('liveMode')}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() =>
                updatePreferences({ language: language === 'en' ? 'kn' : 'en' })
              }
              aria-label="Switch language"
              className="inline-flex min-h-[40px] items-center rounded-md border border-neutral-200 bg-white px-2.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
            >
              {language === 'en' ? 'ಕನ್ನಡ' : 'EN'}
            </button>

            <button
              type="button"
              onClick={() =>
                updatePreferences({ theme: theme === 'dark' ? 'light' : 'dark' })
              }
              aria-label={theme === 'dark' ? t('lightMode') : t('darkMode')}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {isAuthenticated ? (
              <Link
                to={dashboardPath}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                <span>{t('openDashboard')}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex min-h-[40px] items-center rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
                >
                  {t('login')}
                </Link>
                <Link
                  to="/register"
                  className="inline-flex min-h-[40px] items-center rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                >
                  {t('createAccount')}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <section className="max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight text-neutral-900 sm:text-4xl dark:text-white">
            {t('tagline')}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-neutral-600 dark:text-neutral-300">
            {t('landingDesc')}
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            {isAuthenticated ? (
              <Link
                to={dashboardPath}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-md bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
              >
                <span>{t('goToDashboard')}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/register"
                  className="inline-flex min-h-[46px] items-center rounded-md bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
                >
                  {t('createAccount')}
                </Link>
                <Link
                  to="/login"
                  className="inline-flex min-h-[46px] items-center rounded-md border border-neutral-300 bg-white px-5 py-2.5 text-sm font-medium text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
                >
                  {t('login')}
                </Link>
              </>
            )}
          </div>

          {!isAuthenticated && !isConfigured && (
            <div className="mt-8 rounded-lg border border-neutral-200 bg-neutral-50 p-5 dark:border-neutral-800 dark:bg-neutral-900">
              <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                {t('demoAccessTitle')}
              </p>
              <p className="mt-1 text-sm text-neutral-700 dark:text-neutral-300">
                {t('demoAccessHint')}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => handleDemoLogin('woman')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
                >
                  <Shield className="h-4 w-4" />
                  <span>{t('loginAsWoman')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDemoLogin('caretaker')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>{t('loginAsCaretaker')}</span>
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="mt-14 grid gap-6 border-t border-neutral-200 pt-10 sm:grid-cols-2 dark:border-neutral-800">
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-6 dark:border-neutral-800 dark:bg-neutral-900">
            <div className="inline-flex rounded-md bg-red-600 p-2 text-white">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-neutral-900 dark:text-neutral-100">
              {t('featureSosTitle')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              {t('featureSosDesc')}
            </p>
          </div>

          <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-6 dark:border-neutral-800 dark:bg-neutral-900">
            <div className="inline-flex rounded-md bg-neutral-900 p-2 text-white dark:bg-neutral-100 dark:text-neutral-900">
              <MapPin className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-neutral-900 dark:text-neutral-100">
              {t('featureTrackTitle')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              {t('featureTrackDesc')}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
