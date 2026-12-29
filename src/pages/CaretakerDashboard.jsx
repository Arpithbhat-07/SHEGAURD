import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  Link2,
  Navigation,
  Phone,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import EmergencyAlert from '../components/EmergencyAlert';
import LiveMap from '../components/LiveMap';
import Buzzer from '../components/Buzzer';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../hooks/useAuth';
import { useEmergency } from '../hooks/useEmergency';
import { useJourneys } from '../hooks/useJourneys';
import { usePreferences } from '../hooks/usePreferences';
import {
  acknowledgeEmergency,
  mapFunctionError,
  resolveEmergency,
  respondContactInvitation,
} from '../firebase/firestore';
import {
  acknowledgeDemoEmergency,
  resolveDemoEmergency,
} from '../demo/demoStore';
import {
  registerCaretakerPushNotifications,
  subscribeToForegroundPushMessages,
} from '../firebase/messaging';
import { emergencyBuzzer } from '../utils/audio';
import {
  getNotificationPermission,
  isNotificationSupported,
  requestBrowserNotificationPermission,
  showEmergencyBrowserNotification,
} from '../utils/notifications';
import {
  formatCoordinates,
  formatRemainingDuration,
  formatRelativeTime,
  formatTimestamp,
} from '../utils/formatters';

export default function CaretakerDashboard() {
  const {
    authUser,
    profile,
    partnerProfile,
    connectedContacts,
    pendingInvitations,
    isDemoMode,
  } = useAuth();
  const { activeEmergency, history, loading: emergencyLoading, error: emergencyError } =
    useEmergency(authUser?.uid, 'caretaker');
  const { activeJourneys } = useJourneys(authUser?.uid, 'caretaker');
  const { t } = usePreferences();

  const [buzzerState, setBuzzerState] = useState(() => emergencyBuzzer.getState());
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [audioError, setAudioError] = useState('');

  const [notificationPermission, setNotificationPermission] = useState(() =>
    getNotificationPermission()
  );
  const [pushFeedback, setPushFeedback] = useState('');
  const [enablingPush, setEnablingPush] = useState(false);

  const [acknowledging, setAcknowledging] = useState(false);
  const [respondingInviteId, setRespondingInviteId] = useState(null);
  const [showResolveDialog, setShowResolveDialog] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [resolvedConfirmation, setResolvedConfirmation] = useState(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const handledSosIdsRef = useRef(new Set());
  const handledOverdueJourneysRef = useRef(new Set());
  const prevActiveIdRef = useRef(null);

  const isPaired = connectedContacts.length > 0 || Boolean(profile?.womanId);
  const activeEmergencyId = activeEmergency?.emergencyId || activeEmergency?.id || null;

  useEffect(() => {
    return emergencyBuzzer.subscribe((nextState) => {
      setBuzzerState(nextState);
    });
  }, []);

  useEffect(() => {
    return () => {
      emergencyBuzzer.stop();
    };
  }, []);

  useEffect(() => {
    if (activeJourneys.length === 0) return undefined;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeJourneys.length]);

  // Foreground FCM handler (deduplicated against Firestore listener)
  useEffect(() => {
    if (isDemoMode) return undefined;
    let unsubscribe = () => {};
    subscribeToForegroundPushMessages((payload) => {
      const emergencyId = payload?.data?.emergencyId;
      if (emergencyId && handledSosIdsRef.current.has(emergencyId)) {
        return;
      }
      if (emergencyId) {
        handledSosIdsRef.current.add(emergencyId);
      }
      const womanName = payload?.data?.womanName || partnerProfile?.fullName || 'Connected user';
      showEmergencyBrowserNotification(womanName, emergencyId || 'fcm');
    }).then((unsub) => {
      unsubscribe = unsub;
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [isDemoMode, partnerProfile?.fullName]);

  // React to real-time SOS creation and resolution
  useEffect(() => {
    const previousId = prevActiveIdRef.current;

    if (activeEmergencyId) {
      setResolvedConfirmation(null);

      if (!handledSosIdsRef.current.has(activeEmergencyId)) {
        handledSosIdsRef.current.add(activeEmergencyId);

        showEmergencyBrowserNotification(
          activeEmergency.womanName || partnerProfile?.fullName,
          activeEmergencyId
        );

        emergencyBuzzer.start().then((result) => {
          if (!result.started) {
            setAutoplayBlocked(true);
            setAudioError(
              result.error ||
                'Browser blocked automatic alarm playback. Click "Start Alarm Sound" immediately.'
            );
          } else {
            setAutoplayBlocked(false);
            setAudioError('');
          }
        });
      }
    } else if (previousId) {
      emergencyBuzzer.stop();
      setAutoplayBlocked(false);
      setAudioError('');

      const resolvedRecord = history.find(
        (item) => (item.emergencyId || item.id) === previousId
      );
      setResolvedConfirmation({
        womanName: resolvedRecord?.womanName || partnerProfile?.fullName || 'Connected user',
        resolvedAt: resolvedRecord?.resolvedAt || new Date(),
      });
    }

    prevActiveIdRef.current = activeEmergencyId;
  }, [activeEmergencyId, activeEmergency?.womanName, history, partnerProfile?.fullName]);

  // Notify caretaker when a Safe Journey switches to OVERDUE
  useEffect(() => {
    activeJourneys.forEach((journey) => {
      const jId = journey.journeyId || journey.id;
      if (journey.status === 'OVERDUE' && !handledOverdueJourneysRef.current.has(jId)) {
        handledOverdueJourneysRef.current.add(jId);
        showEmergencyBrowserNotification(
          `${journey.womanName || 'User'} (Safe Journey Overdue)`,
          `journey-${jId}`
        );
      }
    });
  }, [activeJourneys]);

  async function handleEnableSound() {
    setAudioError('');
    setAutoplayBlocked(false);

    if (activeEmergencyId) {
      const result = await emergencyBuzzer.start();
      if (!result.started) {
        setAutoplayBlocked(true);
        setAudioError(result.error || 'Unable to start emergency buzzer.');
      }
    } else {
      const result = await emergencyBuzzer.initAudio({ playConfirmationTone: true });
      if (!result.ready) {
        setAudioError(result.error || 'Unable to initialize emergency audio.');
      }
    }
  }

  function handleStopBuzzer() {
    emergencyBuzzer.stop();
  }

  async function handleEnableNotifications() {
    if (!authUser?.uid) return;
    setEnablingPush(true);
    setPushFeedback('');

    try {
      if (isDemoMode) {
        const perm = await requestBrowserNotificationPermission();
        setNotificationPermission(getNotificationPermission());
        setPushFeedback(
          perm === 'granted'
            ? 'Browser emergency notifications are enabled.'
            : 'Browser notification permission was not granted.'
        );
        return;
      }

      const result = await registerCaretakerPushNotifications(authUser.uid);
      setNotificationPermission(getNotificationPermission());

      if (result.token) {
        setPushFeedback('Browser alerts and background push notifications are active.');
      } else {
        setPushFeedback(
          result.reason ||
            'Browser notifications checked, but background FCM token was not saved.'
        );
      }
    } finally {
      setEnablingPush(false);
    }
  }

  async function handleAcknowledge() {
    if (!activeEmergencyId || !authUser?.uid) return;
    setActionError('');
    setAcknowledging(true);
    try {
      if (isDemoMode) {
        acknowledgeDemoEmergency(activeEmergencyId, authUser.uid, profile?.fullName);
      } else {
        await acknowledgeEmergency(activeEmergencyId, authUser.uid, profile?.fullName);
      }
    } catch (err) {
      setActionError(err?.message || 'Unable to acknowledge alert.');
    } finally {
      setAcknowledging(false);
    }
  }

  async function handleConfirmResolve() {
    if (!activeEmergencyId || !authUser?.uid) return;
    setActionError('');
    setResolving(true);
    try {
      if (isDemoMode) {
        resolveDemoEmergency(
          activeEmergencyId,
          authUser.uid,
          `Resolved by ${profile?.fullName || 'caretaker'}`,
          profile?.fullName
        );
      } else {
        await resolveEmergency(activeEmergencyId, authUser.uid, profile?.fullName);
      }
      emergencyBuzzer.stop();
      setShowResolveDialog(false);
    } catch (err) {
      setActionError(err?.message || 'Failed to resolve emergency.');
      setShowResolveDialog(false);
    } finally {
      setResolving(false);
    }
  }

  async function handleInviteResponse(linkId, action) {
    setActionError('');
    setRespondingInviteId(linkId);
    try {
      await respondContactInvitation(linkId, action);
    } catch (err) {
      setActionError(mapFunctionError(err));
    } finally {
      setRespondingInviteId(null);
    }
  }

  const primaryJourney = !activeEmergency && activeJourneys.length > 0 ? activeJourneys[0] : null;

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <Navbar />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {(actionError || emergencyError) && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{actionError || emergencyError}</span>
          </div>
        )}

        {resolvedConfirmation && !activeEmergency && (
          <div className="flex items-start gap-3 rounded-md border border-green-300 bg-green-50 p-4 text-sm text-green-900 dark:border-green-800 dark:bg-green-950/50 dark:text-green-200">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700 dark:text-green-400" />
            <div>
              <p className="font-semibold">
                {t('emergencyResolvedTitle', { name: resolvedConfirmation.womanName })}
              </p>
              <p className="mt-0.5 text-xs text-green-800 dark:text-green-300">
                {t('emergencyResolvedSub', {
                  time: formatTimestamp(resolvedConfirmation.resolvedAt),
                })}
              </p>
            </div>
          </div>
        )}

        {/* Pending Invitations */}
        {pendingInvitations.length > 0 && (
          <section className="rounded-lg border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40">
            <h2 className="text-sm font-bold text-amber-950 dark:text-amber-100">
              {t('pendingInvitesTitle')}
            </h2>
            <div className="mt-3 space-y-2.5">
              {pendingInvitations.map((inv) => {
                const linkId = inv.linkId || inv.id;
                const busy = respondingInviteId === linkId;
                return (
                  <div
                    key={linkId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 bg-white p-3 dark:border-amber-800 dark:bg-neutral-900"
                  >
                    <div className="text-sm">
                      <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                        {inv.womanName}{' '}
                        <span className="text-xs font-normal text-neutral-500">
                          ({inv.relationship})
                        </span>
                      </p>
                      {inv.womanPhone && (
                        <p className="text-xs text-neutral-600 dark:text-neutral-400">
                          {inv.womanPhone}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleInviteResponse(linkId, 'accept')}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-md bg-green-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{t('acceptInvite')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleInviteResponse(linkId, 'decline')}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>{t('declineInvite')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Priority 1: Emergency Alert Panel */}
        {activeEmergency && (
          <EmergencyAlert
            emergency={activeEmergency}
            currentUid={authUser?.uid}
            onAcknowledge={handleAcknowledge}
            acknowledging={acknowledging}
          />
        )}

        {/* Sound & Notification Controls */}
        <div className="grid gap-4 lg:grid-cols-2">
          <Buzzer
            audioReady={buzzerState.isReady}
            isPlaying={buzzerState.isPlaying}
            autoplayBlocked={autoplayBlocked}
            audioError={audioError}
            onEnableSound={handleEnableSound}
            onStopBuzzer={handleStopBuzzer}
            hasActiveEmergency={Boolean(activeEmergency)}
          />

          <div className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {notificationPermission === 'granted' ? (
                  <Bell className="h-5 w-5 text-green-600" />
                ) : (
                  <BellOff className="h-5 w-5 text-amber-600" />
                )}
                <div>
                  <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    {t('notificationsTitle')}
                  </p>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400">
                    {!isNotificationSupported()
                      ? 'Notifications are not supported in this browser.'
                      : notificationPermission === 'granted' && (isDemoMode || profile?.fcmToken)
                        ? isDemoMode
                          ? 'Browser emergency notifications enabled.'
                          : 'Foreground & background push alerts enabled.'
                        : notificationPermission === 'denied'
                          ? 'Notification permission denied in browser settings.'
                          : 'Enable notifications to receive alerts even when this tab is closed.'}
                  </p>
                </div>
              </div>

              {isNotificationSupported() && notificationPermission !== 'denied' && (
                <button
                  type="button"
                  onClick={handleEnableNotifications}
                  disabled={enablingPush}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>
                    {enablingPush
                      ? 'Enabling...'
                      : notificationPermission === 'granted' && profile?.fcmToken
                        ? t('refreshPushToken')
                        : t('enableNotifications')}
                  </span>
                </button>
              )}
            </div>

            {pushFeedback && (
              <p className="mt-2.5 text-xs text-neutral-700 dark:text-neutral-300">
                {pushFeedback}
              </p>
            )}
          </div>
        </div>

        {/* Priority 2: Live Location Map */}
        {emergencyLoading ? (
          <div className="flex justify-center rounded-lg border border-neutral-200 bg-white py-12 dark:border-neutral-800 dark:bg-neutral-900">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-neutral-300 border-t-red-600" />
          </div>
        ) : (
          <LiveMap
            emergency={activeEmergency || primaryJourney}
            title={primaryJourney && !activeEmergency ? 'Active Journey Location Map' : undefined}
          />
        )}

        {/* Priority 3: Resolve Emergency Button */}
        {activeEmergency && (
          <div className="rounded-lg border border-green-200 bg-white p-5 dark:border-green-800 dark:bg-neutral-900">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                  Emergency Resolution
                </h3>
                <p className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-400">
                  Confirm that {activeEmergency.womanName} is safe before closing the alert.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowResolveDialog(true)}
                className="min-h-[48px] w-full rounded-md bg-green-700 px-6 py-3 text-sm font-bold tracking-wide text-white hover:bg-green-800 sm:w-auto"
              >
                {t('resolveEmergency')}
              </button>
            </div>
          </div>
        )}

        {/* Active Safe Journeys Shared With Caretaker */}
        <section className="rounded-lg border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="flex items-center gap-2 text-base font-semibold text-neutral-900 dark:text-neutral-100">
            <Navigation className="h-4 w-4 text-red-600" />
            <span>{t('activeJourneysCaretaker')}</span>
          </h2>

          {activeJourneys.length === 0 ? (
            <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
              {t('noActiveJourneysCaretaker')}
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {activeJourneys.map((journey) => {
                const rem = formatRemainingDuration(journey.expectedArrivalAt, nowMs);
                const isOverdue = journey.status === 'OVERDUE' || rem.isOverdue;
                const hasCoords =
                  typeof journey.latitude === 'number' &&
                  typeof journey.longitude === 'number';
                return (
                  <div
                    key={journey.id}
                    className={`rounded-md border p-4 ${
                      isOverdue
                        ? 'border-red-500 bg-red-50 dark:bg-red-950/40'
                        : 'border-neutral-200 bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-bold ${
                            isOverdue
                              ? 'bg-red-600 text-white'
                              : 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-200'
                          }`}
                        >
                          {isOverdue && <AlertTriangle className="h-3 w-3" />}
                          {journey.status}
                        </span>
                        <p className="mt-1.5 text-sm font-bold text-neutral-900 dark:text-neutral-100">
                          {journey.womanName} → {journey.destination}
                        </p>
                        <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
                          {t('arrivalTimeLabel')}: {formatTimestamp(journey.expectedArrivalAt)} •{' '}
                          {isOverdue ? t('overdueBy') : t('remainingTime')}:{' '}
                          <strong>{rem.label}</strong>
                        </p>
                      </div>

                      {hasCoords && (
                        <a
                          href={`https://www.google.com/maps?q=${journey.latitude},${journey.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
                        >
                          <span>{formatCoordinates(journey.latitude, journey.longitude)}</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Connection Status */}
        <section className="rounded-lg border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              {t('connectionStatusTitle')}
            </h2>
            <Link
              to="/pair"
              className="text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
            >
              Connect via 6-digit code
            </Link>
          </div>

          {!isPaired ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-md border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40">
              <div>
                <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                  No woman account connected
                </p>
                <p className="mt-0.5 text-xs text-amber-900 dark:text-amber-200">
                  Enter a 6-digit pairing code from a woman&apos;s account or accept an email
                  invitation above.
                </p>
              </div>
              <Link
                to="/pair"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Connect to Woman</span>
              </Link>
            </div>
          ) : connectedContacts.length > 0 ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {connectedContacts.map((conn) => (
                <div
                  key={conn.linkId || conn.id}
                  className="rounded-md border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-700 dark:bg-neutral-800/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                      <UserCheck className="h-4 w-4 text-green-600" />
                      {conn.womanName}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 text-xs text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300">
                      {conn.relationship}
                    </span>
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-400">
                    <Phone className="h-3.5 w-3.5" />
                    <span>{conn.womanPhone || partnerProfile?.phone || '—'}</span>
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-4">
              <div className="rounded-md border border-neutral-100 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-800/60">
                <span className="flex items-center gap-1 text-xs text-neutral-500">
                  <UserCheck className="h-3.5 w-3.5" />
                  Connected Woman
                </span>
                <p className="mt-1 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  {partnerProfile?.fullName || 'Loading...'}
                </p>
              </div>

              <div className="rounded-md border border-neutral-100 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-800/60">
                <span className="flex items-center gap-1 text-xs text-neutral-500">
                  <Phone className="h-3.5 w-3.5" />
                  Phone Number
                </span>
                <p className="mt-1 text-sm font-medium text-neutral-900 dark:text-neutral-100">
                  {partnerProfile?.phone || '—'}
                </p>
              </div>

              <div className="rounded-md border border-neutral-100 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-800/60">
                <span className="block text-xs text-neutral-500">Presence / Last Seen</span>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-neutral-900 dark:text-neutral-100">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      partnerProfile?.isOnline ? 'bg-green-600' : 'bg-neutral-400'
                    }`}
                  />
                  {partnerProfile?.isOnline
                    ? t('online')
                    : `Last seen ${formatRelativeTime(partnerProfile?.lastSeenAt)}`}
                </p>
              </div>

              <div className="rounded-md border border-neutral-100 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-800/60">
                <span className="flex items-center gap-1 text-xs text-neutral-500">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Emergency Status
                </span>
                <p
                  className={`mt-1 text-sm font-bold ${
                    activeEmergency ? 'text-red-600' : 'text-green-700 dark:text-green-400'
                  }`}
                >
                  {activeEmergency ? 'ACTIVE SOS' : 'No Active Emergency'}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Emergency History */}
        <section className="rounded-lg border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              {t('reportsTitle')}
            </h2>
            <Link
              to="/reports"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Filter &amp; Export CSV / PDF</span>
            </Link>
          </div>

          {history.length === 0 ? (
            <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
              No emergency alerts recorded yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                    <th className="py-2.5 pr-4">Woman</th>
                    <th className="py-2.5 pr-4">Activated</th>
                    <th className="py-2.5 pr-4">Resolved</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {history.slice(0, 10).map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4 font-medium text-neutral-900 dark:text-neutral-100">
                        {item.womanName || 'Connected User'}
                      </td>
                      <td className="py-3 pr-4 text-neutral-700 dark:text-neutral-300">
                        {formatTimestamp(item.activatedAt)}
                      </td>
                      <td className="py-3 pr-4 text-neutral-700 dark:text-neutral-300">
                        {item.resolvedAt ? formatTimestamp(item.resolvedAt) : '—'}
                      </td>
                      <td className="py-3">
                        <span
                          className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ${
                            item.status === 'ACTIVE'
                              ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
                              : 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
                          }`}
                        >
                          {item.status}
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
        open={showResolveDialog}
        title={t('resolveConfirmTitle')}
        message={t('resolveConfirmMessage')}
        confirmLabel={t('resolveConfirmBtn')}
        cancelLabel={t('close')}
        confirmVariant="success"
        loading={resolving}
        onConfirm={handleConfirmResolve}
        onCancel={() => setShowResolveDialog(false)}
      />
    </div>
  );
}
