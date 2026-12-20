import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Shield, UserCheck } from 'lucide-react';
import Logo from '../components/Logo';
import { loginUser, mapAuthError } from '../firebase/auth';
import { useAuth } from '../hooks/useAuth';

export default function Login() {
  const navigate = useNavigate();
  const { isAuthenticated, profile, isConfigured, isDemoMode, demoLogin } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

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
    <div className="flex min-h-screen flex-col justify-center bg-neutral-50 px-4 py-10">
      <div className="mx-auto w-full max-w-md rounded-lg border border-neutral-200 bg-white p-6 sm:p-8">
        <div className="mb-6">
          <Link to="/">
            <Logo />
          </Link>
          <h1 className="mt-5 text-xl font-bold text-neutral-900">Sign in to SHEGUARD</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Access your safety dashboard or caretaker monitor.
          </p>
        </div>

        {isDemoMode ? (
          <div className="space-y-4">
            <div className="rounded-md border border-neutral-200 bg-neutral-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                Demo Mode Active
              </p>
              <p className="mt-1 text-sm text-neutral-700">
                Select a pre-paired account below. No registration or pairing required.
              </p>

              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => handleDemoLogin('woman')}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
                >
                  <Shield className="h-4 w-4" />
                  <span>Login as Woman (Ananya Sharma)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDemoLogin('caretaker')}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>Login as Caretaker (Rahul Sharma)</span>
                </button>
              </div>
            </div>

            <p className="text-center text-xs text-neutral-500">
              Open a second tab in this same browser and sign in as the other role to test
              real-time SOS alerts and live map updates.
            </p>
          </div>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-neutral-800">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-neutral-800"
                >
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
                  placeholder="Enter your password"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !isConfigured}
                className="w-full rounded-md bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Signing in...' : 'Login'}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-neutral-600">
              Need an account?{' '}
              <Link to="/register" className="font-semibold text-red-600 hover:underline">
                Create Account
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
