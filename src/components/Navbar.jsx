import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Link2, LogOut, Settings } from 'lucide-react';
import Logo from './Logo';
import { useAuth } from '../hooks/useAuth';
import { logoutUser } from '../firebase/auth';

export default function Navbar() {
  const { authUser, profile, partnerProfile, isDemoMode, demoLogout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const isWoman = profile?.role === 'woman';
  const isPaired = isWoman ? Boolean(profile?.caretakerId) : Boolean(profile?.womanId);
  const dashboardPath = isWoman ? '/woman/dashboard' : '/caretaker/dashboard';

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

  return (
    <header className="border-b border-neutral-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-4">
          <Link to={dashboardPath} className="focus:outline-none">
            <Logo size="sm" />
          </Link>

          <div className="hidden h-5 w-px bg-neutral-200 sm:block" />

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="font-medium text-neutral-900">
              {profile?.fullName || 'Account'}
            </span>
            <span className="rounded border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-xs font-medium text-neutral-600 capitalize">
              {profile?.role}
            </span>

            {!isWoman && partnerProfile && (
              <span className="text-xs text-neutral-600">
                Connected to:{' '}
                <strong className="font-medium text-neutral-900">
                  {partnerProfile.fullName}
                </strong>
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            to="/pair"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              isPaired
                ? 'border-green-200 bg-green-50 text-green-800 hover:bg-green-100'
                : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isPaired ? 'bg-green-600' : 'bg-amber-500'
              }`}
            />
            <Link2 className="h-3.5 w-3.5" />
            <span>{isPaired ? 'Connected' : 'Not Connected'}</span>
          </Link>

          <Link
            to="/settings"
            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
            title="Account Settings"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Settings</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{loggingOut ? 'Signing out...' : 'Logout'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
