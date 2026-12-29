import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Shield, UserCheck } from 'lucide-react';
import Logo from '../components/Logo';
import { loginUser, mapAuthError } from '../firebase/auth';
import { useAuth } from '../hooks/useAuth';
import { usePreferences } from '../hooks/usePreferences';

export default function Login() {
  const navigate = useNavigate();
  const { isAuthenticated, profile, isConfigured, demoLogin } = useAuth();
  const { t } = usePreferences();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showDevDemo, setShowDevDemo] = useState(!isConfigured);

  useEffect(() => {
    if (isAuthenticated && profile) {
      const target =
        profile.role === 'woman' ? '/woman/dashboard' : '/caretaker/dashboard';
      navigate(target, { replace: true });
    }
  }, [isAuthenticated, profile, navigate]);

  function handleDemoLogin(role) {
    demoLogin(role);
    navigate(role === 'woman' ? '/woman/dashboard' : '/caretaker/dashboard', {
      replace: true,
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      await loginUser({ email, password });
    } catch (err) {
      setError(mapAuthError(err));
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-neutral-50 px-4 py-10 dark:bg-neutral-950">
      <div className="mx-auto w-full max-w-md rounded-lg border border-neutral-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="mb-6">
          <div className="flex items-center justify-between">
            <Link to="/">
              <Logo />
            </Link>
            <span
              className={`rounded px-2 py-0.5 text-xs font-semibold ${
                isConfigured
                  ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200'
                  : 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
              }`}
            >
              {isConfigured ? t('liveMode') : t('demoMode')}
            </span>
          </div>

          <h1 className="mt-5 text-xl font-bold text-neutral-900 dark:text-neutral-100">
            {t('signInTitle')}
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            {t('signInSubtitle')}
          </p>
        </div>

        {isConfigured && (
          <>
            {error && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                >
                  {t('emailLabel')}
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                >
                  {t('passwordLabel')}
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                  placeholder="Enter your password"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[46px] w-full rounded-md bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? t('signingIn') : t('login')}
              </button>
            </form>

            <p className="mt-5 text-center text-sm text-neutral-600 dark:text-neutral-400">
              {t('needAccount')}{' '}
              <Link to="/register" className="font-semibold text-red-600 hover:underline">
                {t('createAccount')}
              </Link>
            </p>
          </>
        )}

        <div className={isConfigured ? 'mt-6 border-t border-neutral-200 pt-4 dark:border-neutral-800' : ''}>
          {isConfigured && !showDevDemo ? (
            <button
              type="button"
              onClick={() => setShowDevDemo(true)}
              className="w-full text-center text-xs font-medium text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200"
            >
              {t('demoAccessTitle')} ▾
            </button>
          ) : (
            <div className="space-y-3 rounded-md border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-700 dark:bg-neutral-800/60">
              <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                {t('demoAccessTitle')}
              </p>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                {t('demoAccessHint')}
              </p>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => handleDemoLogin('woman')}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                >
                  <Shield className="h-4 w-4" />
                  <span>{t('loginAsWoman')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDemoLogin('caretaker')}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>{t('loginAsCaretaker')}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
