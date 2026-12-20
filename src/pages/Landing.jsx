import { Link, useNavigate } from 'react-router-dom';
import { MapPin, ShieldAlert, ArrowRight, UserCheck, Shield } from 'lucide-react';
import Logo from '../components/Logo';
import { useAuth } from '../hooks/useAuth';

export default function Landing() {
  const navigate = useNavigate();
  const { isAuthenticated, profile, isDemoMode, demoLogin } = useAuth();
  const dashboardPath =
    profile?.role === 'caretaker' ? '/caretaker/dashboard' : '/woman/dashboard';

  function handleDemoLogin(role) {
    demoLogin(role);
    navigate(role === 'woman' ? '/woman/dashboard' : '/caretaker/dashboard', {
      replace: true,
    });
  }

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <header className="border-b border-neutral-200">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Logo />
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <Link
                to={dashboardPath}
                className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
                >
                  Login
                </Link>
                {!isDemoMode && (
                  <Link
                    to="/register"
                    className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                  >
                    Create Account
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-20">
        <section className="max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight text-neutral-900 sm:text-4xl">
            Your safety. Your connection. Your peace of mind.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-neutral-600">
            SHEGUARD connects you directly with a trusted caretaker for rapid emergency
            response. Activate a deliberate SOS alert in two seconds to immediately sound an
            alarm, send a notification, and share your live GPS coordinates until help
            arrives.
          </p>

          {isDemoMode && !isAuthenticated && (
            <div className="mt-8 rounded-lg border border-neutral-200 bg-neutral-50 p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                Interactive Demo Access
              </p>
              <p className="mt-1 text-sm text-neutral-700">
                Open two browser tabs in the same browser to test live SOS alerts between{' '}
                <strong>Ananya Sharma</strong> and <strong>Rahul Sharma</strong>.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => handleDemoLogin('woman')}
                  className="inline-flex items-center gap-2 rounded-md bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
                >
                  <Shield className="h-4 w-4" />
                  <span>Login as Woman (Ananya Sharma)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDemoLogin('caretaker')}
                  className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>Login as Caretaker (Rahul Sharma)</span>
                </button>
              </div>
            </div>
          )}

          {(!isDemoMode || isAuthenticated) && (
            <div className="mt-8 flex flex-wrap gap-3">
              {isAuthenticated ? (
                <Link
                  to={dashboardPath}
                  className="inline-flex items-center gap-2 rounded-md bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
                >
                  <span>Go to Your Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="rounded-md bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
                  >
                    Create Account
                  </Link>
                  <Link
                    to="/login"
                    className="rounded-md border border-neutral-300 bg-white px-5 py-2.5 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
                  >
                    Login
                  </Link>
                </>
              )}
            </div>
          )}
        </section>

        <section className="mt-14 grid gap-6 border-t border-neutral-200 pt-10 sm:grid-cols-2">
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-6">
            <div className="inline-flex rounded-md bg-red-600 p-2 text-white">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-neutral-900">Emergency SOS</h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600">
              Press and hold the SOS button for two seconds to prevent accidental triggers.
              Your connected caretaker receives an immediate dashboard alert, audible alarm
              buzzer, and notification.
            </p>
          </div>

          <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-6">
            <div className="inline-flex rounded-md bg-neutral-900 p-2 text-white">
              <MapPin className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-neutral-900">
              Real-Time Location Tracking
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600">
              Once an emergency is active, your live GPS coordinates and accuracy update on
              your caretaker&apos;s interactive map so they can locate you quickly and open
              directions in Google Maps.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
