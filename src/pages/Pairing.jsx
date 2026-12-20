import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Copy, KeyRound, Link2, AlertCircle, ArrowRight } from 'lucide-react';
import Navbar from '../components/Navbar';
import { useAuth } from '../hooks/useAuth';
import {
  generatePairingCode,
  mapFunctionError,
  redeemPairingCode,
} from '../firebase/firestore';

export default function Pairing() {
  const { profile, partnerProfile } = useAuth();
  const isWoman = profile?.role === 'woman';
  const isPaired = isWoman ? Boolean(profile?.caretakerId) : Boolean(profile?.womanId);
  const dashboardPath = isWoman ? '/woman/dashboard' : '/caretaker/dashboard';

  // Woman state
  const [generatedCode, setGeneratedCode] = useState(null);
  const [expiresAt, setExpiresAt] = useState(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [copied, setCopied] = useState(false);

  // Caretaker state
  const [codeInput, setCodeInput] = useState('');
  const [connectSuccess, setConnectSuccess] = useState('');

  // Shared state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!expiresAt) {
      setRemainingSeconds(0);
      return undefined;
    }

    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
      setRemainingSeconds(diff);
      if (diff === 0) {
        setGeneratedCode(null);
      }
    };

    updateTimer();
    const timer = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  async function handleGenerateCode() {
    setError('');
    setCopied(false);
    setLoading(true);
    try {
      const data = await generatePairingCode();
      setGeneratedCode(data.code);
      setExpiresAt(data.expiresAt);
    } catch (err) {
      setError(mapFunctionError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!generatedCode) return;
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Unable to copy automatically. Please copy the 6-digit code manually.');
    }
  }

  async function handleRedeemCode(e) {
    e.preventDefault();
    setError('');
    setConnectSuccess('');

    const cleaned = codeInput.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setError('Please enter a valid 6-digit numeric pairing code.');
      return;
    }

    setLoading(true);
    try {
      const result = await redeemPairingCode(cleaned);
      setConnectSuccess(`Connected to ${result.womanName}.`);
      setCodeInput('');
    } catch (err) {
      setError(mapFunctionError(err));
    } finally {
      setLoading(false);
    }
  }

  function formatCountdown(totalSec) {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  return (
    <div className="min-h-screen bg-neutral-50">
      <Navbar />

      <main className="mx-auto max-w-xl px-4 py-10 sm:px-6">
        <div className="rounded-lg border border-neutral-200 bg-white p-6 sm:p-8">
          <div className="flex items-center gap-2.5">
            <Link2 className="h-5 w-5 text-red-600" />
            <h1 className="text-xl font-bold text-neutral-900">
              {isWoman ? 'Pair with Caretaker' : 'Connect to Woman'}
            </h1>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isPaired ? (
            <div className="mt-6 space-y-5">
              <div className="rounded-md border border-green-200 bg-green-50 p-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
                  <div>
                    <p className="text-sm font-semibold text-green-900">
                      {connectSuccess || 'Accounts are connected'}
                    </p>
                    <p className="mt-1 text-sm text-green-800">
                      Connected {isWoman ? 'caretaker' : 'woman'}:{' '}
                      <strong>{partnerProfile?.fullName || 'Loading details...'}</strong>
                    </p>
                    {partnerProfile?.phone && (
                      <p className="mt-0.5 text-xs text-green-800">
                        Phone: {partnerProfile.phone}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Link
                  to={dashboardPath}
                  className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800"
                >
                  <span>Go to Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <Link
                  to="/settings"
                  className="text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:underline"
                >
                  Manage connection in Settings
                </Link>
              </div>
            </div>
          ) : isWoman ? (
            <div className="mt-5 space-y-5">
              <p className="text-sm text-neutral-600">
                Generate a secure one-time 6-digit code and share it with your caretaker. The
                code expires after 10 minutes and can only be used once.
              </p>

              {generatedCode ? (
                <div className="rounded-md border border-neutral-200 bg-neutral-50 p-5 text-center">
                  <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                    Your Pairing Code
                  </p>
                  <p className="mt-2 font-mono text-4xl font-bold tracking-[0.25em] text-neutral-900">
                    {generatedCode}
                  </p>
                  <p className="mt-2 text-xs text-neutral-600">
                    Expires in{' '}
                    <span className="font-mono font-semibold text-neutral-900">
                      {formatCountdown(remainingSeconds)}
                    </span>
                  </p>

                  <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{copied ? 'Copied!' : 'Copy Code'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerateCode}
                      disabled={loading}
                      className="rounded-md bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
                    >
                      {loading ? 'Generating...' : 'Generate New Code'}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleGenerateCode}
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{loading ? 'Generating...' : 'Generate Pairing Code'}</span>
                </button>
              )}

              <div className="border-t border-neutral-100 pt-4">
                <Link
                  to="/woman/dashboard"
                  className="text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:underline"
                >
                  Return to dashboard
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRedeemCode} className="mt-5 space-y-4">
              <p className="text-sm text-neutral-600">
                Enter the 6-digit pairing code generated by the woman&apos;s SHEGUARD account.
              </p>

              <div>
                <label htmlFor="pairing-code" className="block text-sm font-medium text-neutral-800">
                  6-digit pairing code
                </label>
                <input
                  id="pairing-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2.5 text-center font-mono text-2xl tracking-[0.3em] text-neutral-900 focus:border-neutral-900 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading || codeInput.length !== 6}
                className="w-full rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? 'Connecting...' : 'Connect'}
              </button>

              <div className="border-t border-neutral-100 pt-4">
                <Link
                  to="/caretaker/dashboard"
                  className="text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:underline"
                >
                  Return to dashboard
                </Link>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
