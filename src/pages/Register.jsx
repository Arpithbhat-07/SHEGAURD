import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Shield, UserCheck } from 'lucide-react';
import Logo from '../components/Logo';
import { mapAuthError, registerUser } from '../firebase/auth';
import { useAuth } from '../hooks/useAuth';
import { usePreferences } from '../hooks/usePreferences';

export default function Register() {
  const navigate = useNavigate();
  const { isAuthenticated, profile, isConfigured, demoLogin } = useAuth();
  const { t } = usePreferences();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('woman');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isAuthenticated && profile) {
      const isPaired = profile.role === 'woman' ? profile.caretakerId : profile.womanId;
      if (!isPaired) {
        navigate(profile.role === 'woman' ? '/contacts' : '/pair', { replace: true });
      } else {
        navigate(
          profile.role === 'woman' ? '/woman/dashboard' : '/caretaker/dashboard',
          { replace: true }
        );
      }
    }
  }, [isAuthenticated, profile, navigate]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!phone.trim() || phone.trim().length < 7) {
      setError('Please enter a valid phone number.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await registerUser({
        fullName,
        email,
        password,
        phone,
        role,
      });
    } catch (err) {
      setError(mapAuthError(err));
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-neutral-50 px-4 py-10 dark:bg-neutral-950">
      <div className="mx-auto w-full max-w-md rounded-lg border border-neutral-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="mb-6">
          <Link to="/">
            <Logo />
          </Link>
          <h1 className="mt-5 text-xl font-bold text-neutral-900 dark:text-neutral-100">
            {t('createAccountTitle')}
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            {t('createAccountSubtitle')}
          </p>
        </div>

        {!isConfigured ? (
          <div className="space-y-4">
            <div className="rounded-md border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-700 dark:bg-neutral-800">
              <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                Registration is not needed in Demo Mode.
              </p>
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                Choose a pre-paired demo account to enter immediately:
              </p>
              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    demoLogin('woman');
                    navigate('/woman/dashboard', { replace: true });
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
                >
                  <Shield className="h-4 w-4" />
                  <span>{t('loginAsWoman')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    demoLogin('caretaker');
                    navigate('/caretaker/dashboard', { replace: true });
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>{t('loginAsCaretaker')}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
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
                <label className="block text-sm font-medium text-neutral-800 dark:text-neutral-200">
                  {t('accountTypeLabel')}
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRole('woman')}
                    className={`min-h-[44px] rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                      role === 'woman'
                        ? 'border-red-600 bg-red-50 text-red-800 dark:bg-red-950/60 dark:text-red-200'
                        : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                    }`}
                  >
                    {t('roleWoman')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('caretaker')}
                    className={`min-h-[44px] rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                      role === 'caretaker'
                        ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900'
                        : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                    }`}
                  >
                    {t('roleCaretaker')}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-name"
                  className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                >
                  {t('fullNameLabel')}
                </label>
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                  placeholder="Enter full name"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                >
                  {t('emailLabel')}
                </label>
                <input
                  id="reg-email"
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
                  htmlFor="reg-phone"
                  className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                >
                  {t('phoneLabel')}
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                  placeholder="+91 98450 00000"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                >
                  {t('passwordLabel')}
                </label>
                <input
                  id="reg-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                  placeholder="Minimum 6 characters"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-confirm-password"
                  className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                >
                  {t('confirmPasswordLabel')}
                </label>
                <input
                  id="reg-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                  placeholder="Re-enter password"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[46px] w-full rounded-md bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? t('creatingAccount') : t('createAccount')}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
              {t('alreadyRegistered')}{' '}
              <Link to="/login" className="font-semibold text-red-600 hover:underline">
                {t('login')}
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
