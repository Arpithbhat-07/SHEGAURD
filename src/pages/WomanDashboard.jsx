import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertOctagon,
  CheckCircle2,
  Clock,
  FileText,
  Info,
  Link2,
  MapPin,
  Mic,
  MicOff,
  Navigation,
  ShieldCheck,
  Users,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import SOSButton from '../components/SOSButton';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../hooks/useAuth';
import { useEmergency } from '../hooks/useEmergency';
import { usePreferences } from '../hooks/usePreferences';
import { useVoiceSOS } from '../hooks/useVoiceSOS';
import {
  getInitialLocationSnapshot,
  useLocationTracking,
} from '../hooks/useLocationTracking';
import {
  cancelEmergencyCallable,
  createEmergency,
  mapFunctionError,
} from '../firebase/firestore';
import { createDemoEmergency, resolveDemoEmergency } from '../demo/demoStore';
import { formatCoordinates, formatTimestamp } from '../utils/formatters';

export default function WomanDashboard() {
  const { authUser, profile, partnerProfile, connectedContacts, isDemoMode } = useAuth();
  const { activeEmergency, history, loading: emergencyLoading, error: emergencyError } =
    useEmergency(authUser?.uid, 'woman');
  const { voiceSosEnabled, voiceTriggerPhrase, t } = usePreferences();

  const [activating, setActivating] = useState(false);
  const [actionError, setActionError] = useState('');
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [resolvedBanner, setResolvedBanner] = useState(null);

  // Voice confirmation countdown state (5s confirmation window to avoid accidental triggers)
  const [voiceConfirmSeconds, setVoiceConfirmSeconds] = useState(null);

  const prevActiveIdRef = useRef(null);

  const selectedContacts = connectedContacts.filter((c) => c.notifyOnSos !== false);
  const hasConnectedRecipient =
    selectedContacts.length > 0 ||
    connectedContacts.length > 0 ||
    Boolean(profile?.caretakerId);

  const isSosActive = Boolean(activeEmergency && activeEmergency.status === 'ACTIVE');

  const trackingState = useLocationTracking({
    emergencyId: activeEmergency?.emergencyId || activeEmergency?.id || null,
    isActive: isSosActive,
    targetType: 'emergency',
  });

  const voiceState = useVoiceSOS({
    enabled: Boolean(voiceSosEnabled && hasConnectedRecipient && !isSosActive),
    triggerPhrase: voiceTriggerPhrase,
    paused: voiceConfirmSeconds !== null || activating,
    onPhraseDetected: () => {
      setVoiceConfirmSeconds(5);
    },
  });

  useEffect(() => {
    if (voiceConfirmSeconds === null) return undefined;
    if (voiceConfirmSeconds <= 0) {
      setVoiceConfirmSeconds(null);
      handleActivateSOS('voice');
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setVoiceConfirmSeconds((s) => (s === null ? null : s - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [voiceConfirmSeconds]);

  // Detect resolution from caretaker or cancellation in real time
  useEffect(() => {
    const currentId = activeEmergency?.emergencyId || activeEmergency?.id || null;
    if (prevActiveIdRef.current && !currentId) {
      const closedRecord = history.find(
        (item) => (item.emergencyId || item.id) === prevActiveIdRef.current
      );
      setResolvedBanner({
        resolvedAt: closedRecord?.resolvedAt || new Date(),
        note: closedRecord?.resolutionNote || 'Emergency resolved',
      });
    }
    if (currentId) {
      setResolvedBanner(null);
    }
    prevActiveIdRef.current = currentId;
  }, [activeEmergency, history]);

  async function handleActivateSOS(triggerMethod = 'button') {
    setActionError('');
    setResolvedBanner(null);
    setVoiceConfirmSeconds(null);

    const contactsToNotify =
      selectedContacts.length > 0 ? selectedContacts : connectedContacts;
    const contactIds = contactsToNotify.map((c) => c.contactUid).filter(Boolean);
    if (contactIds.length === 0 && profile?.caretakerId) {
      contactIds.push(profile.caretakerId);
    }

    if (contactIds.length === 0) {
      setActionError(t('noContactsWarningBody'));
      return;
    }

    if (isSosActive) {
      return;
    }

    const contactsMeta = contactsToNotify.map((c) => ({
      uid: c.contactUid,
      name: c.contactName,
      relationship: c.relationship,
      email: c.contactEmail,
    }));

    setActivating(true);
    try {
      const initialLocation = await getInitialLocationSnapshot(4000);

      if (isDemoMode) {
        createDemoEmergency({
          location: initialLocation,
          notifiedContactIds: contactIds,
          notifiedContacts: contactsMeta,
          triggerMethod,
        });
      } else {
        await createEmergency({
          womanId: authUser.uid,
          caretakerId: contactIds[0],
          womanName: profile.fullName,
          notifiedContactIds: contactIds,
          notifiedContacts: contactsMeta,
          location: initialLocation,
          triggerMethod,
        });
      }
    } catch (err) {
      setActionError(err?.message || 'Failed to send SOS alert. Check your internet connection.');
    } finally {
      setActivating(false);
    }
  }

  async function handleConfirmCancelSOS() {
    const emergencyId = activeEmergency?.emergencyId || activeEmergency?.id;
    if (!emergencyId) return;

    setActionError('');
    setCancelling(true);
    try {
      if (isDemoMode) {
        resolveDemoEmergency(emergencyId, authUser.uid, 'Cancelled by woman', profile?.fullName);
      } else {
        await cancelEmergencyCallable(emergencyId);
      }
      setShowCancelDialog(false);
    } catch (err) {
      setActionError(mapFunctionError(err));
      setShowCancelDialog(false);
    } finally {
      setCancelling(false);
    }
  }

  function renderLocationStatusLabel() {
    if (activeEmergency?.isDemoFallbackLocation && trackingState.status !== 'active') {
      return 'GPS unavailable — using demonstration location in Mangaluru';
    }

    const status =
      trackingState.status !== 'idle'
        ? trackingState.status
        : activeEmergency?.locationStatus;

    if (status === 'active' || status === 'available') {
      return t('gpsActiveLabel');
    }
    if (status === 'acquiring') {
      return t('gpsAcquiringLabel');
    }
    if (status === 'denied') {
      return t('gpsDeniedWarning');
    }
    if (status === 'timeout') {
      return 'GPS signal timed out — retrying automatically';
    }
    return activeEmergency?.locationError || 'Location unavailable — SOS alert remains active';
  }

  const displayLat = trackingState.coords?.latitude ?? activeEmergency?.latitude;
  const displayLng = trackingState.coords?.longitude ?? activeEmergency?.longitude;
  const hasDisplayCoords = typeof displayLat === 'number' && typeof displayLng === 'number';
  const ackEntries = Object.values(activeEmergency?.acknowledgements || {});

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <Navbar />

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {(actionError || emergencyError) && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{actionError || emergencyError}</span>
          </div>
        )}

        {resolvedBanner && !isSosActive && (
          <div className="flex items-start gap-2.5 rounded-md border border-green-200 bg-green-50 p-4 text-sm text-green-900 dark:border-green-800 dark:bg-green-950/50 dark:text-green-200">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700 dark:text-green-400" />
            <div>
              <p className="font-semibold">{resolvedBanner.note}</p>
              <p className="mt-0.5 text-xs text-green-800 dark:text-green-300">
                Closed at {formatTimestamp(resolvedBanner.resolvedAt)}.
              </p>
            </div>
          </div>
        )}

        {/* Voice Confirmation Modal */}
        {voiceConfirmSeconds !== null && (
          <div
            role="alertdialog"
            aria-modal="true"
            className="rounded-lg border-2 border-red-600 bg-red-50 p-5 shadow-md dark:bg-red-950/70"
          >
            <h2 className="text-base font-bold text-red-900 dark:text-red-100">
              {t('voiceConfirmTitle')}
            </h2>
            <p className="mt-1 text-sm text-red-800 dark:text-red-200">
              {t('voiceConfirmBody', {
                phrase: voiceTriggerPhrase,
                seconds: voiceConfirmSeconds,
              })}
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => handleActivateSOS('voice')}
                className="min-h-[44px] rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                {t('activateNow')}
              </button>
              <button
                type="button"
                onClick={() => setVoiceConfirmSeconds(null)}
                className="min-h-[44px] rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
              >
                {t('cancelFalseTrigger')}
              </button>
            </div>
          </div>
        )}

        {emergencyLoading ? (
          <div className="flex justify-center py-20">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-neutral-300 border-t-red-600" />
          </div>
        ) : isSosActive ? (
          <section
            aria-live="assertive"
            className="rounded-lg border-2 border-red-600 bg-white p-6 shadow-sm sm:p-8 dark:bg-neutral-900"
          >
            <div className="flex flex-col items-center border-b border-red-100 pb-6 text-center dark:border-red-900">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white">
                <AlertOctagon className="h-9 w-9 animate-pulse" />
              </div>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1 text-xs font-bold uppercase tracking-widest text-white">
                {t('sosActiveBadge')}
              </span>
              <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-red-700 dark:text-red-400">
                {t('sosActiveHeading')}
              </h1>
              <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-300">
                {t('sosActiveSubtext')}
              </p>
            </div>

            <div className="mt-6 space-y-4 text-sm">
              <div className="flex items-start justify-between gap-4 border-b border-neutral-100 pb-3 dark:border-neutral-800">
                <span className="text-neutral-600 dark:text-neutral-400">
                  {t('notifiedContactsLabel')}
                </span>
                <span className="text-right font-semibold text-neutral-900 dark:text-neutral-100">
                  {Array.isArray(activeEmergency.notifiedContacts) &&
                  activeEmergency.notifiedContacts.length > 0
                    ? activeEmergency.notifiedContacts.map((c) => c.name).join(', ')
                    : partnerProfile?.fullName || 'Assigned Caretaker'}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4 border-b border-neutral-100 pb-3 dark:border-neutral-800">
                <span className="text-neutral-600 dark:text-neutral-400">
                  {t('acknowledgementsLabel')}
                </span>
                <span className="text-right font-medium text-neutral-900 dark:text-neutral-100">
                  {ackEntries.length > 0
                    ? ackEntries
                        .map((a) => t('acknowledgedBy', { name: a.contactName }))
                        .join(', ')
                    : t('noAcknowledgementsYet')}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4 border-b border-neutral-100 pb-3 dark:border-neutral-800">
                <span className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400">
                  <Clock className="h-4 w-4 text-neutral-500" />
                  {t('activationTime')}
                </span>
                <span className="text-right font-medium text-neutral-900 dark:text-neutral-100">
                  {formatTimestamp(activeEmergency.activatedAt)}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4 border-b border-neutral-100 pb-3 dark:border-neutral-800">
                <span className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400">
                  <MapPin className="h-4 w-4 text-neutral-500" />
                  {t('locationSharingStatus')}
                </span>
                <span
                  className={`text-right font-medium ${
                    hasDisplayCoords
                      ? 'text-green-700 dark:text-green-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {renderLocationStatusLabel()}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4 border-b border-neutral-100 pb-3 dark:border-neutral-800">
                <span className="text-neutral-600 dark:text-neutral-400">
                  {t('lastLocationUpdate')}
                </span>
                <span className="text-right font-medium text-neutral-900 dark:text-neutral-100">
                  {hasDisplayCoords
                    ? formatTimestamp(
                        activeEmergency.locationUpdatedAt || trackingState.lastSyncedAt
                      )
                    : 'Not available'}
                </span>
              </div>

              {hasDisplayCoords && (
                <div className="flex items-start justify-between gap-4 border-b border-neutral-100 pb-3 dark:border-neutral-800">
                  <span className="text-neutral-600 dark:text-neutral-400">
                    {activeEmergency?.isDemoFallbackLocation && trackingState.status !== 'active'
                      ? 'Demonstration Coordinates (Mangaluru)'
                      : t('currentCoordinates')}
                  </span>
                  <span className="text-right font-mono text-xs text-neutral-800 dark:text-neutral-200">
                    {formatCoordinates(displayLat, displayLng)}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-5 flex items-start gap-2 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
              <p>{t('gpsBackgroundWarning')}</p>
            </div>

            <div className="mt-8 border-t border-neutral-200 pt-5 text-center dark:border-neutral-800">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Your caretaker should resolve this emergency once your safety is confirmed.
              </p>
              <button
                type="button"
                onClick={() => setShowCancelDialog(true)}
                className="mt-3 min-h-[44px] rounded-md border border-neutral-300 bg-white px-5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
              >
                {t('cancelSos')}
              </button>
            </div>
          </section>
        ) : (
          <>
            <section className="rounded-lg border border-neutral-200 bg-white p-6 sm:p-10 dark:border-neutral-800 dark:bg-neutral-900">
              {!hasConnectedRecipient ? (
                <div className="mb-8 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
                  <p className="font-semibold">{t('noContactsWarningTitle')}</p>
                  <p className="mt-1 text-xs">{t('noContactsWarningBody')}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      to="/contacts"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>{t('manageContacts')}</span>
                    </Link>
                    <Link
                      to="/pair"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      <span>{t('navPair')}</span>
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="mb-6 flex flex-wrap items-center justify-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                  <ShieldCheck className="h-4 w-4 text-green-600" />
                  <span>
                    {t('connectedContactsCount')}:{' '}
                    <strong className="font-semibold text-neutral-900 dark:text-neutral-100">
                      {selectedContacts.length > 0
                        ? selectedContacts.map((c) => c.contactName).join(', ')
                        : partnerProfile?.fullName || 'Connected Caretaker'}
                    </strong>
                  </span>
                  <Link
                    to="/contacts"
                    className="text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
                  >
                    ({t('manageContacts')})
                  </Link>
                </div>
              )}

              <div className="flex justify-center py-4">
                <SOSButton
                  onActivate={() => handleActivateSOS('button')}
                  disabled={!hasConnectedRecipient}
                  activating={activating}
                />
              </div>

              {/* Voice SOS Status Strip (only visible when enabled in Settings) */}
              {voiceSosEnabled && (
                <div className="mt-6 rounded-md border border-neutral-200 bg-neutral-50 p-3.5 text-xs dark:border-neutral-700 dark:bg-neutral-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-900 dark:text-neutral-100">
                      {voiceState.status === 'listening' ? (
                        <Mic className="h-4 w-4 animate-pulse text-red-600" />
                      ) : (
                        <MicOff className="h-4 w-4 text-amber-600" />
                      )}
                      {voiceState.status === 'unsupported'
                        ? t('voiceSosUnsupported')
                        : voiceState.status === 'denied'
                          ? t('voiceSosDenied')
                          : voiceState.status === 'listening'
                            ? t('voiceSosListening', { phrase: voiceTriggerPhrase })
                            : t('voiceSosStopped')}
                    </span>
                    <Link
                      to="/settings"
                      className="font-medium text-red-600 hover:underline dark:text-red-400"
                    >
                      {t('navSettings')}
                    </Link>
                  </div>
                  <p className="mt-1.5 text-neutral-600 dark:text-neutral-400">
                    {t('voiceSosBgDisclosure')}
                  </p>
                </div>
              )}

              <p className="mt-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
                Location permission is requested when activating SOS. If denied, your SOS alert is
                still sent immediately without live GPS coordinates.
              </p>
            </section>

            {/* Quick Safety Tools */}
            <section className="grid gap-3 sm:grid-cols-4">
              <Link
                to="/journey"
                className="flex min-h-[56px] items-center gap-3 rounded-lg border border-neutral-200 bg-white p-3.5 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
              >
                <Navigation className="h-5 w-5 shrink-0 text-red-600" />
                <span>{t('navSafeJourney')}</span>
              </Link>

              <Link
                to="/nearby"
                className="flex min-h-[56px] items-center gap-3 rounded-lg border border-neutral-200 bg-white p-3.5 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
              >
                <MapPin className="h-5 w-5 shrink-0 text-red-600" />
                <span>{t('navNearby')}</span>
              </Link>

              <Link
                to="/contacts"
                className="flex min-h-[56px] items-center gap-3 rounded-lg border border-neutral-200 bg-white p-3.5 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
              >
                <Users className="h-5 w-5 shrink-0 text-red-600" />
                <span>{t('navContacts')}</span>
              </Link>

              <Link
                to="/reports"
                className="flex min-h-[56px] items-center gap-3 rounded-lg border border-neutral-200 bg-white p-3.5 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
              >
                <FileText className="h-5 w-5 shrink-0 text-red-600" />
                <span>{t('navReports')}</span>
              </Link>
            </section>
          </>
        )}
      </main>

      <ConfirmDialog
        open={showCancelDialog}
        title={t('cancelSosTitle')}
        message={t('cancelSosMessage')}
        confirmLabel={t('confirmCancelSos')}
        cancelLabel={t('keepSosActive')}
        confirmVariant="danger"
        loading={cancelling}
        onConfirm={handleConfirmCancelSOS}
        onCancel={() => setShowCancelDialog(false)}
      />
    </div>
  );
}
