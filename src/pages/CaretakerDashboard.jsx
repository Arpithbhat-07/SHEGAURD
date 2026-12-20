import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle2,
  Link2,
  Phone,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import EmergencyAlert from '../components/EmergencyAlert';
import LiveMap from '../components/LiveMap';
import Buzzer from '../components/Buzzer';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../hooks/useAuth';
import { useEmergency } from '../hooks/useEmergency';
import { resolveEmergency } from '../firebase/firestore';
import { resolveDemoEmergency } from '../demo/demoStore';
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
import { formatRelativeTime, formatTimestamp } from '../utils/formatters';

export default function CaretakerDashboard() {
  const { authUser, profile, partnerProfile, isDemoMode } = useAuth();
  const { activeEmergency, history, loading: emergencyLoading, error: emergencyError } =
    useEmergency(authUser?.uid, 'caretaker');

  const [buzzerState, setBuzzerState] = useState(() => emergencyBuzzer.getState());
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [audioError, setAudioError] = useState('');

  const [notificationPermission, setNotificationPermission] = useState(() =>
    getNotificationPermission()
  );
  const [pushFeedback, setPushFeedback] = useState('');
  const [enablingPush, setEnablingPush] = useState(false);

  const [showResolveDialog, setShowResolveDialog] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [resolvedConfirmation, setResolvedConfirmation] = useState(null);

  const handledSosIdsRef = useRef(new Set());
  const prevActiveIdRef = useRef(null);

  const isPaired = Boolean(profile?.womanId);
  const activeEmergencyId = activeEmergency?.emergencyId || activeEmergency?.id || null;

  // Keep local UI synced with EmergencyBuzzer singleton
  useEffect(() => {
    return emergencyBuzzer.subscribe((nextState) => {
      setBuzzerState(nextState);
    });
  }, []);

  // Cleanup audio on dashboard unmount
  useEffect(() => {
    return () => {
      emergencyBuzzer.stop();
    };
  }, []);

  // Foreground FCM handler (deduplicated against Firestore listener by emergencyId)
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

      // Only trigger alarm + notification once per unique emergencyId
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
      // Emergency transitioned from ACTIVE -> RESOLVED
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

  async function handleConfirmResolve() {
    if (!activeEmergencyId || !authUser?.uid) return;
    setActionError('');
    setResolving(true);
    try {
      if (isDemoMode) {
        resolveDemoEmergency(activeEmergencyId, authUser.uid);
      } else {
        await resolveEmergency(activeEmergencyId, authUser.uid);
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

  return (
    <div className="min-h-screen bg-neutral-50">
      <Navbar />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {(actionError || emergencyError) && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{actionError || emergencyError}</span>
          </div>
        )}

        {resolvedConfirmation && !activeEmergency && (
          <div className="flex items-start gap-3 rounded-md border border-green-300 bg-green-50 p-4 text-sm text-green-900">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
            <div>
              <p className="font-semibold">
                Emergency resolved for {resolvedConfirmation.womanName}
              </p>
              <p className="mt-0.5 text-xs text-green-800">
                Resolved at {formatTimestamp(resolvedConfirmation.resolvedAt)}. Alarm stopped.
              </p>
            </div>
          </div>
        )}

        {/* Priority 1: Emergency Alert Panel */}
        {activeEmergency && <EmergencyAlert emergency={activeEmergency} />}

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

          <div className="rounded-lg border border-neutral-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {notificationPermission === 'granted' ? (
                  <Bell className="h-5 w-5 text-green-600" />
                ) : (
                  <BellOff className="h-5 w-5 text-amber-600" />
                )}
                <div>
                  <p className="text-sm font-semibold text-neutral-900">
                    Emergency Notifications
                  </p>
                  <p className="text-xs text-neutral-600">
                    {!isNotificationSupported()
                      ? 'Notifications are not supported in this browser.'
                      : notificationPermission === 'granted' && (isDemoMode || profile?.fcmToken)
                        ? isDemoMode
                          ? 'Browser emergency notifications enabled.'
                          : 'Foreground & background push alerts enabled.'
                        : notificationPermission === 'denied'
                          ? 'Notification permission denied in browser settings.'
                          : isDemoMode
                            ? 'Optional: enable browser notifications for foreground alerts.'
                            : 'Enable notifications to receive alerts even when this tab is closed.'}
                  </p>
                </div>
              </div>

              {isNotificationSupported() && notificationPermission !== 'denied' && (
                <button
                  type="button"
                  onClick={handleEnableNotifications}
                  disabled={enablingPush}
                  className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>
                    {enablingPush
                      ? 'Enabling...'
                      : notificationPermission === 'granted' && profile?.fcmToken
                        ? 'Refresh Push Token'
                        : 'Enable Notifications'}
                  </span>
                </button>
              )}
            </div>

            {pushFeedback && (
              <p className="mt-2.5 text-xs text-neutral-700">{pushFeedback}</p>
            )}
          </div>
        </div>

        {/* Priority 2: Live Location Map */}
        {emergencyLoading ? (
          <div className="flex justify-center rounded-lg border border-neutral-200 bg-white py-12">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-neutral-300 border-t-red-600" />
          </div>
        ) : (
          <LiveMap emergency={activeEmergency} />
        )}

        {/* Priority 3: Resolve Emergency Button */}
        {activeEmergency && (
          <div className="rounded-lg border border-green-200 bg-white p-5">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-base font-semibold text-neutral-900">
                  Emergency Resolution
                </h3>
                <p className="mt-0.5 text-sm text-neutral-600">
                  Confirm that {activeEmergency.womanName} is safe before closing the alert.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowResolveDialog(true)}
                className="w-full rounded-md bg-green-700 px-6 py-3.5 text-sm font-bold tracking-wide text-white hover:bg-green-800 sm:w-auto"
              >
                RESOLVE EMERGENCY
              </button>
            </div>
          </div>
        )}

        {/* Priority 4: Connection Status */}
        <section className="rounded-lg border border-neutral-200 bg-white p-5">
          <h2 className="text-base font-semibold text-neutral-900">Connection Status</h2>

          {!isPaired ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-md border border-amber-200 bg-amber-50 p-4">
              <div>
                <p className="text-sm font-semibold text-amber-950">
                  No woman account connected
                </p>
                <p className="mt-0.5 text-xs text-amber-900">
                  Enter the 6-digit pairing code from the woman&apos;s account to receive SOS
                  alerts.
                </p>
              </div>
              <Link
                to="/pair"
                className="inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Connect to Woman</span>
              </Link>
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-4">
              <div className="rounded-md border border-neutral-100 bg-neutral-50 p-3">
                <span className="flex items-center gap-1 text-xs text-neutral-500">
                  <UserCheck className="h-3.5 w-3.5" />
                  Connected Woman
                </span>
                <p className="mt-1 text-sm font-semibold text-neutral-900">
                  {partnerProfile?.fullName || 'Loading...'}
                </p>
              </div>

              <div className="rounded-md border border-neutral-100 bg-neutral-50 p-3">
                <span className="flex items-center gap-1 text-xs text-neutral-500">
                  <Phone className="h-3.5 w-3.5" />
                  Phone Number
                </span>
                <p className="mt-1 text-sm font-medium text-neutral-900">
                  {partnerProfile?.phone || '—'}
                </p>
              </div>

              <div className="rounded-md border border-neutral-100 bg-neutral-50 p-3">
                <span className="block text-xs text-neutral-500">Presence / Last Seen</span>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-neutral-900">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      partnerProfile?.isOnline ? 'bg-green-600' : 'bg-neutral-400'
                    }`}
                  />
                  {partnerProfile?.isOnline
                    ? 'Online'
                    : `Last seen ${formatRelativeTime(partnerProfile?.lastSeenAt)}`}
                </p>
              </div>

              <div className="rounded-md border border-neutral-100 bg-neutral-50 p-3">
                <span className="flex items-center gap-1 text-xs text-neutral-500">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Emergency Status
                </span>
                <p
                  className={`mt-1 text-sm font-bold ${
                    activeEmergency ? 'text-red-600' : 'text-green-700'
                  }`}
                >
                  {activeEmergency ? 'ACTIVE SOS' : 'No Active Emergency'}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Emergency History */}
        <section className="rounded-lg border border-neutral-200 bg-white p-5">
          <h2 className="text-base font-semibold text-neutral-900">Emergency History</h2>

          {history.length === 0 ? (
            <p className="mt-3 text-sm text-neutral-600">No emergency alerts recorded yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    <th className="py-2.5 pr-4">Woman</th>
                    <th className="py-2.5 pr-4">Activated</th>
                    <th className="py-2.5 pr-4">Resolved</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {history.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4 font-medium text-neutral-900">
                        {item.womanName || 'Connected User'}
                      </td>
                      <td className="py-3 pr-4 text-neutral-700">
                        {formatTimestamp(item.activatedAt)}
                      </td>
                      <td className="py-3 pr-4 text-neutral-700">
                        {item.resolvedAt ? formatTimestamp(item.resolvedAt) : '—'}
                      </td>
                      <td className="py-3">
                        <span
                          className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ${
                            item.status === 'ACTIVE'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-green-100 text-green-800'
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
        title="Resolve emergency alert?"
        message="This will mark the emergency as RESOLVED, stop the emergency buzzer, and end live location sharing for this SOS."
        confirmLabel="Resolve Emergency"
        cancelLabel="Cancel"
        confirmVariant="success"
        loading={resolving}
        onConfirm={handleConfirmResolve}
        onCancel={() => setShowResolveDialog(false)}
      />
    </div>
  );
}
