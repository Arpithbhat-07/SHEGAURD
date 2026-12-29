import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Copy,
  KeyRound,
  Link2,
  Users,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import { useAuth } from '../hooks/useAuth';
import {
  generatePairingCode,
  mapFunctionError,
  redeemPairingCode,
} from '../firebase/firestore';

export default function Pairing() {
  const { profile, connectedContacts, isDemoMode } = useAuth();
  const isWoman = profile?.role === 'woman';
  const dashboardPath = isWoman ? '/woman/dashboard' : '/caretaker/dashboard';

  // Woman state
  const [generatedCode, setGeneratedCode] = useState(null);
  const [expiresAt, setExpiresAt] = useState(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [copied, setCopied] = useState(false);

  // Caretaker state
  const [codeInput, setCodeInput] = useState('');
  const [relationship, setRelationship] = useState('Trusted Caretaker');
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
      const result = await redeemPairingCode(cleaned, relationship);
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
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <Navbar />

      <main className="mx-auto max-w-xl space-y-6 px-4 py-10 sm:px-6">
        <div className="rounded-lg border border-neutral-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex items-center gap-2.5">
            <Link2 className="h-5 w-5 text-red-600" />
            <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
              {isWoman ? 'Pair with Caretaker' : 'Connect to Woman'}
            </h1>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {connectSuccess && (
            <div className="mt-4 flex items-start gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800 dark:border-green-800 dark:bg-green-950/60 dark:text-green-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{connectSuccess}</span>
            </div>
          )}

          {connectedContacts.length > 0 && (
            <div className="mt-5 rounded-md border border-green-200 bg-green-50 p-4 dark:border-green-800 dark:bg-green-950/40">
              <p className="text-xs font-semibold uppercase tracking-wider text-green-800 dark:text-green-300">
                Active Connections ({connectedContacts.length})
              </p>
              <ul className="mt-2 space-y-1 text-sm text-green-900 dark:text-green-100">
                {connectedContacts.map((c) => (
                  <li key={c.linkId || c.id}>
                    • <strong>{isWoman ? c.contactName : c.womanName}</strong> ({c.relationship})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {isDemoMode ? (
            <div className="mt-5 space-y-4">
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                Demo Mode accounts are pre-connected. Return to your dashboard or manage demo
                contacts.
              </p>
              <Link
                to={dashboardPath}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white dark:bg-neutral-100 dark:text-neutral-900"
              >
                <span>Go to Dashboard</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : isWoman ? (
            <div className="mt-5 space-y-5">
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                Generate a one-time 6-digit pairing code to connect another trusted caretaker, or
                add contacts directly by email in{' '}
                <Link to="/contacts" className="font-semibold text-red-600 hover:underline">
                  Emergency Contacts
                </Link>
                .
              </p>

              {generatedCode ? (
                <div className="rounded-md border border-neutral-200 bg-neutral-50 p-5 text-center dark:border-neutral-700 dark:bg-neutral-800">
                  <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Your Pairing Code
                  </p>
                  <p className="mt-2 font-mono text-4xl font-bold tracking-[0.25em] text-neutral-900 dark:text-neutral-100">
                    {generatedCode}
                  </p>
                  <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400">
                    Expires in{' '}
                    <span className="font-mono font-semibold text-neutral-900 dark:text-neutral-100">
                      {formatCountdown(remainingSeconds)}
                    </span>
                  </p>

                  <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-200"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{copied ? 'Copied!' : 'Copy Code'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerateCode}
                      disabled={loading}
                      className="min-h-[40px] rounded-md bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900"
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
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-md bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{loading ? 'Generating...' : 'Generate Pairing Code'}</span>
                </button>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-4 dark:border-neutral-800">
                <Link
                  to="/contacts"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-700 hover:underline dark:text-neutral-300"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Manage Emergency Contacts</span>
                </Link>
                <Link
                  to={dashboardPath}
                  className="text-xs font-medium text-neutral-600 hover:underline dark:text-neutral-400"
                >
                  Return to dashboard
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRedeemCode} className="mt-5 space-y-4">
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                Enter the 6-digit pairing code generated by the woman&apos;s SHEGUARD account.
              </p>

              <div>
                <label
                  htmlFor="pairing-rel"
                  className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                >
                  Your relationship
                </label>
                <input
                  id="pairing-rel"
                  type="text"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                />
              </div>

              <div>
                <label
                  htmlFor="pairing-code"
                  className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                >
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
                  className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2.5 text-center font-mono text-2xl tracking-[0.3em] text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                />
              </div>

              <button
                type="submit"
                disabled={loading || codeInput.length !== 6}
                className="min-h-[46px] w-full rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900"
              >
                {loading ? 'Connecting...' : 'Connect'}
              </button>

              <div className="border-t border-neutral-100 pt-4 dark:border-neutral-800">
                <Link
                  to={dashboardPath}
                  className="text-xs font-medium text-neutral-600 hover:underline dark:text-neutral-400"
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
