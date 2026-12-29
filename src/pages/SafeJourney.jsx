import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  Navigation,
  Plus,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../hooks/useAuth';
import { useJourneys } from '../hooks/useJourneys';
import { usePreferences } from '../hooks/usePreferences';
import {
  getInitialLocationSnapshot,
  useLocationTracking,
} from '../hooks/useLocationTracking';
import {
  cancelJourney,
  completeJourney,
  createJourney,
  extendJourneyArrival,
} from '../firebase/firestore';
import { createDemoJourney, updateDemoJourney } from '../demo/demoStore';
import {
  formatCoordinates,
  formatRemainingDuration,
  formatTimestamp,
  toDateObject,
} from '../utils/formatters';

function getDefaultArrivalInput(minutesAhead = 30) {
  const target = new Date(Date.now() + minutesAhead * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(
    target.getHours()
  )}:${pad(target.getMinutes())}`;
}

export default function SafeJourney() {
  const { authUser, profile, connectedContacts, isDemoMode } = useAuth();
  const { activeJourneys, journeyHistory, loading } = useJourneys(authUser?.uid, 'woman');
  const { t } = usePreferences();

  const activeJourney = activeJourneys[0] || null;
  const activeJourneyId = activeJourney?.journeyId || activeJourney?.id || null;

  const [destination, setDestination] = useState('');
  const [arrivalInput, setArrivalInput] = useState(() => getDefaultArrivalInput(30));
  const [graceMinutes, setGraceMinutes] = useState(5);
  const [selectedContactIds, setSelectedContactIds] = useState([]);
  const [starting, setStarting] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const defaultIds = connectedContacts
      .filter((c) => c.notifyOnSos !== false)
      .map((c) => c.contactUid);
    setSelectedContactIds((prev) => (prev.length > 0 ? prev : defaultIds));
  }, [connectedContacts]);

  useEffect(() => {
    if (!activeJourney) return undefined;
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [Boolean(activeJourney)]);

  const trackingState = useLocationTracking({
    emergencyId: activeJourneyId,
    isActive: Boolean(activeJourneyId),
    targetType: 'journey',
  });

  function toggleContact(uid) {
    setSelectedContactIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  }

  function applyQuickPreset(minutes) {
    setArrivalInput(getDefaultArrivalInput(minutes));
  }

  async function handleStartJourney(e) {
    e.preventDefault();
    setError('');
    setStatusMessage('');

    if (!destination.trim()) {
      setError('Please enter your destination.');
      return;
    }

    const expectedDate = new Date(arrivalInput);
    if (Number.isNaN(expectedDate.getTime()) || expectedDate.getTime() <= Date.now()) {
      setError('Please select a valid future arrival time.');
      return;
    }

    const effectiveIds =
      selectedContactIds.length > 0
        ? selectedContactIds
        : profile?.caretakerId
          ? [profile.caretakerId]
          : [];

    if (effectiveIds.length === 0) {
      setError('Connect and select at least one emergency contact before starting a journey.');
      return;
    }

    const contactsMeta = connectedContacts
      .filter((c) => effectiveIds.includes(c.contactUid))
      .map((c) => ({
        uid: c.contactUid,
        name: c.contactName,
        relationship: c.relationship,
        email: c.contactEmail,
      }));

    setStarting(true);
    try {
      const initialLocation = await getInitialLocationSnapshot(4000);
      if (isDemoMode) {
        createDemoJourney({
          destination,
          expectedArrivalDate: expectedDate,
          gracePeriodMinutes: graceMinutes,
          notifiedContactIds: effectiveIds,
          notifiedContacts: contactsMeta,
          location: initialLocation,
        });
      } else {
        await createJourney({
          womanId: authUser.uid,
          womanName: profile.fullName,
          womanPhone: profile.phone,
          destination,
          expectedArrivalDate: expectedDate,
          gracePeriodMinutes: graceMinutes,
          notifiedContactIds: effectiveIds,
          notifiedContacts: contactsMeta,
          location: initialLocation,
        });
      }
      setDestination('');
    } catch (err) {
      setError(err?.message || 'Unable to start Safe Journey.');
    } finally {
      setStarting(false);
    }
  }

  async function handleArrivedSafely() {
    if (!activeJourneyId) return;
    setError('');
    setActionBusy(true);
    try {
      if (isDemoMode) {
        updateDemoJourney(activeJourneyId, {
          status: 'COMPLETED',
          completedAt: new Date().toISOString(),
        });
      } else {
        await completeJourney(activeJourneyId);
      }
      setStatusMessage('Safe arrival confirmed. Your contacts can see you arrived safely.');
    } catch (err) {
      setError(err?.message || 'Failed to confirm arrival.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleExtend(extraMinutes) {
    if (!activeJourneyId || !activeJourney) return;
    const currentExpected = toDateObject(activeJourney.expectedArrivalAt) || new Date();
    const baseMs = Math.max(Date.now(), currentExpected.getTime());
    const nextDate = new Date(baseMs + extraMinutes * 60 * 1000);

    setError('');
    setActionBusy(true);
    try {
      if (isDemoMode) {
        updateDemoJourney(activeJourneyId, {
          expectedArrivalAt: nextDate.toISOString(),
          status: 'ACTIVE',
          overdueAlertSent: false,
          overdueAlertAt: null,
        });
      } else {
        await extendJourneyArrival(activeJourneyId, nextDate);
      }
      setStatusMessage(`Arrival time extended by ${extraMinutes} minutes.`);
    } catch (err) {
      setError(err?.message || 'Failed to extend arrival time.');
    } finally {
      setActionBusy(false);
    }
  }

  async function handleCancelJourney() {
    if (!activeJourneyId) return;
    setError('');
    setActionBusy(true);
    try {
      if (isDemoMode) {
        updateDemoJourney(activeJourneyId, {
          status: 'CANCELLED',
          cancelledAt: new Date().toISOString(),
        });
      } else {
        await cancelJourney(activeJourneyId);
      }
      setShowCancelDialog(false);
      setStatusMessage('Journey cancelled.');
    } catch (err) {
      setError(err?.message || 'Failed to cancel journey.');
      setShowCancelDialog(false);
    } finally {
      setActionBusy(false);
    }
  }

  const remaining = activeJourney
    ? formatRemainingDuration(activeJourney.expectedArrivalAt, nowMs)
    : null;
  const startedDate = activeJourney ? toDateObject(activeJourney.startedAt) : null;
  const expectedDate = activeJourney ? toDateObject(activeJourney.expectedArrivalAt) : null;
  const progressPct =
    startedDate && expectedDate && expectedDate.getTime() > startedDate.getTime()
      ? Math.min(
          100,
          Math.max(
            0,
            ((nowMs - startedDate.getTime()) /
              (expectedDate.getTime() - startedDate.getTime())) *
              100
          )
        )
      : 0;

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <Navbar />

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-neutral-900 dark:text-neutral-100">
            <Navigation className="h-6 w-6 text-red-600" />
            <span>{t('journeyPageTitle')}</span>
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            {t('journeyPageSubtitle')}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {statusMessage && (
          <div className="flex items-start gap-2 rounded-md border border-green-200 bg-green-50 p-3.5 text-sm text-green-800 dark:border-green-800 dark:bg-green-950/60 dark:text-green-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-14">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-neutral-300 border-t-red-600" />
          </div>
        ) : activeJourney ? (
          <section
            className={`rounded-lg border-2 bg-white p-6 dark:bg-neutral-900 ${
              activeJourney.status === 'OVERDUE' || remaining?.isOverdue
                ? 'border-red-600'
                : 'border-green-600'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-white ${
                    activeJourney.status === 'OVERDUE' || remaining?.isOverdue
                      ? 'bg-red-600'
                      : 'bg-green-700'
                  }`}
                >
                  {activeJourney.status === 'OVERDUE' ? (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  ) : (
                    <Navigation className="h-3.5 w-3.5" />
                  )}
                  {activeJourney.status === 'OVERDUE'
                    ? t('journeyOverdueStatus')
                    : t('journeyActiveStatus')}
                </span>
                <h2 className="mt-2.5 text-xl font-bold text-neutral-900 dark:text-neutral-100">
                  {activeJourney.destination}
                </h2>
              </div>

              <div className="text-right">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {remaining?.isOverdue ? t('overdueBy') : t('remainingTime')}
                </p>
                <p
                  className={`font-mono text-2xl font-bold ${
                    remaining?.isOverdue
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-neutral-900 dark:text-neutral-100'
                  }`}
                >
                  {remaining?.label}
                </p>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mt-4">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                <div
                  className={`h-full transition-all ${
                    remaining?.isOverdue ? 'bg-red-600' : 'bg-green-600'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="mt-5 grid gap-3 border-t border-neutral-100 pt-4 text-sm sm:grid-cols-3 dark:border-neutral-800">
              <div>
                <span className="flex items-center gap-1 text-xs text-neutral-500 dark:text-neutral-400">
                  <Clock className="h-3.5 w-3.5" />
                  {t('arrivalTimeLabel')}
                </span>
                <p className="mt-0.5 font-medium text-neutral-900 dark:text-neutral-100">
                  {formatTimestamp(activeJourney.expectedArrivalAt)}
                </p>
              </div>

              <div>
                <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                  {t('gracePeriodLabel')}
                </span>
                <p className="mt-0.5 font-medium text-neutral-900 dark:text-neutral-100">
                  {activeJourney.gracePeriodMinutes || 5} min
                </p>
              </div>

              <div>
                <span className="flex items-center gap-1 text-xs text-neutral-500 dark:text-neutral-400">
                  <MapPin className="h-3.5 w-3.5" />
                  {t('currentCoordinates')}
                </span>
                <p className="mt-0.5 font-mono text-xs text-neutral-800 dark:text-neutral-200">
                  {formatCoordinates(
                    trackingState.coords?.latitude ?? activeJourney.latitude,
                    trackingState.coords?.longitude ?? activeJourney.longitude
                  )}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-start gap-2 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
              <p>{t('gpsBackgroundWarning')}</p>
            </div>

            {/* Actions */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-5 dark:border-neutral-800">
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleArrivedSafely}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-md bg-green-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-green-800 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{t('arrivedSafelyBtn')}</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  {t('extendTimeLabel')}:
                </span>
                {[10, 15, 30].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleExtend(mins)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{mins}m</span>
                  </button>
                ))}

                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => setShowCancelDialog(true)}
                  className="min-h-[40px] rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-800 dark:bg-neutral-800 dark:text-red-400"
                >
                  {t('cancelJourneyBtn')}
                </button>
              </div>
            </div>
          </section>
        ) : (
          <section className="rounded-lg border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              {t('startJourney')}
            </h2>

            {connectedContacts.length === 0 && !profile?.caretakerId ? (
              <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                <p className="font-semibold">{t('noContactsWarningTitle')}</p>
                <p className="mt-1 text-xs">{t('noContactsWarningBody')}</p>
                <Link
                  to="/contacts"
                  className="mt-3 inline-flex min-h-[40px] items-center rounded-md bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white"
                >
                  {t('manageContacts')}
                </Link>
              </div>
            ) : (
              <form onSubmit={handleStartJourney} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="journey-dest"
                    className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                  >
                    {t('destinationLabel')}
                  </label>
                  <input
                    id="journey-dest"
                    type="text"
                    required
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder={t('destinationPlaceholder')}
                    className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="journey-arrival"
                      className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                    >
                      {t('arrivalTimeLabel')}
                    </label>
                    <input
                      id="journey-arrival"
                      type="datetime-local"
                      required
                      value={arrivalInput}
                      onChange={(e) => setArrivalInput(e.target.value)}
                      className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {[15, 30, 60].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => applyQuickPreset(m)}
                          className="rounded border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                        >
                          +{m} min
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="journey-grace"
                      className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                    >
                      {t('gracePeriodLabel')}
                    </label>
                    <select
                      id="journey-grace"
                      value={graceMinutes}
                      onChange={(e) => setGraceMinutes(Number(e.target.value))}
                      className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                    >
                      <option value={5}>5 minutes</option>
                      <option value={10}>10 minutes</option>
                      <option value={15}>15 minutes</option>
                      <option value={30}>30 minutes</option>
                    </select>
                  </div>
                </div>

                {connectedContacts.length > 0 && (
                  <div>
                    <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                      {t('shareWithContactsLabel')}
                    </p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {connectedContacts.map((c) => (
                        <label
                          key={c.contactUid}
                          className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-800"
                        >
                          <input
                            type="checkbox"
                            checked={selectedContactIds.includes(c.contactUid)}
                            onChange={() => toggleContact(c.contactUid)}
                            className="h-4 w-4 rounded border-neutral-300 text-red-600"
                          />
                          <span className="text-neutral-900 dark:text-neutral-100">
                            {c.contactName}{' '}
                            <span className="text-xs text-neutral-500">({c.relationship})</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={starting}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-md bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  <Navigation className="h-4 w-4" />
                  <span>{starting ? 'Starting...' : t('startJourney')}</span>
                </button>
              </form>
            )}
          </section>
        )}

        {/* Recent Journeys */}
        <section className="rounded-lg border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            {t('journeyHistoryTitle')}
          </h2>
          {journeyHistory.length === 0 ? (
            <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
              No journeys recorded yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-xs font-semibold uppercase text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                    <th className="py-2.5 pr-4">{t('destinationLabel')}</th>
                    <th className="py-2.5 pr-4">Started</th>
                    <th className="py-2.5 pr-4">{t('arrivalTimeLabel')}</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {journeyHistory.map((j) => (
                    <tr key={j.id}>
                      <td className="py-3 pr-4 font-medium text-neutral-900 dark:text-neutral-100">
                        {j.destination}
                      </td>
                      <td className="py-3 pr-4 text-neutral-600 dark:text-neutral-400">
                        {formatTimestamp(j.startedAt)}
                      </td>
                      <td className="py-3 pr-4 text-neutral-600 dark:text-neutral-400">
                        {formatTimestamp(j.expectedArrivalAt)}
                      </td>
                      <td className="py-3">
                        <span
                          className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ${
                            j.status === 'COMPLETED'
                              ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
                              : j.status === 'OVERDUE'
                                ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
                                : j.status === 'CANCELLED'
                                  ? 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                                  : 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                          }`}
                        >
                          {j.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <ConfirmDialog
        open={showCancelDialog}
        title="Cancel Safe Journey?"
        message="This will end live location sharing for this journey and stop the arrival timer."
        confirmLabel={t('cancelJourneyBtn')}
        confirmVariant="danger"
        loading={actionBusy}
        onConfirm={handleCancelJourney}
        onCancel={() => setShowCancelDialog(false)}
      />
    </div>
  );
}
