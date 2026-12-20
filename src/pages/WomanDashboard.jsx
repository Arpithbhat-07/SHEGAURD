import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertOctagon,
  CheckCircle2,
  Clock,
  Info,
  Link2,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import SOSButton from '../components/SOSButton';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../hooks/useAuth';
import { useEmergency } from '../hooks/useEmergency';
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
  const { authUser, profile, partnerProfile, isDemoMode } = useAuth();
  const { activeEmergency, history, loading: emergencyLoading, error: emergencyError } =
    useEmergency(authUser?.uid, 'woman');

  const [activating, setActivating] = useState(false);
  const [actionError, setActionError] = useState('');
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [resolvedBanner, setResolvedBanner] = useState(null);

  const prevActiveIdRef = useRef(null);

  const isPaired = Boolean(profile?.caretakerId);
  const isSosActive = Boolean(activeEmergency && activeEmergency.status === 'ACTIVE');

  const trackingState = useLocationTracking({
    emergencyId: activeEmergency?.emergencyId || activeEmergency?.id || null,
    isActive: isSosActive,
  });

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

  async function handleActivateSOS() {
    setActionError('');
    setResolvedBanner(null);

    if (!profile?.caretakerId) {
      setActionError('You must pair with a caretaker before activating an SOS alert.');
      return;
    }

    if (isSosActive) {
      return;
    }

    setActivating(true);
    try {
      // Request GPS snapshot, but never block SOS activation if permission is denied or GPS fails
      const initialLocation = await getInitialLocationSnapshot(4000);

      if (isDemoMode) {
        createDemoEmergency({ location: initialLocation });
      } else {
        await createEmergency({
          womanId: authUser.uid,
          caretakerId: profile.caretakerId,
          womanName: profile.fullName,
          location: initialLocation,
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
        resolveDemoEmergency(emergencyId, authUser.uid, 'Cancelled by woman');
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
      return 'Live GPS location sharing active';
    }
    if (status === 'acquiring') {
      return 'Acquiring GPS location...';
    }
    if (status === 'denied') {
      return 'Location permission denied — SOS alert is active without live GPS';
    }
    if (status === 'timeout') {
      return 'GPS signal timed out — retrying automatically';
    }
    return activeEmergency?.locationError || 'Location unavailable — SOS alert remains active';
  }

  const displayLat = trackingState.coords?.latitude ?? activeEmergency?.latitude;
  const displayLng = trackingState.coords?.longitude ?? activeEmergency?.longitude;
  const hasDisplayCoords = typeof displayLat === 'number' && typeof displayLng === 'number';

  return (
    <div className="min-h-screen bg-neutral-50">
      <Navbar />

      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        {(actionError || emergencyError) && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{actionError || emergencyError}</span>
          </div>
        )}

        {resolvedBanner && !isSosActive && (
          <div className="mb-6 flex items-start gap-2.5 rounded-md border border-green-200 bg-green-50 p-4 text-sm text-green-900">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
            <div>
              <p className="font-semibold">{resolvedBanner.note}</p>
              <p className="mt-0.5 text-xs text-green-800">
                Closed at {formatTimestamp(resolvedBanner.resolvedAt)}.
              </p>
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
            className="rounded-lg border-2 border-red-600 bg-white p-6 shadow-sm sm:p-8"
          >
            <div className="flex flex-col items-center border-b border-red-100 pb-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white">
                <AlertOctagon className="h-9 w-9 animate-pulse" />
              </div>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1 text-xs font-bold uppercase tracking-widest text-white">
                SOS ACTIVE
              </span>
              <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-red-700">
                YOUR SOS ALERT IS ACTIVE
              </h1>
              <p className="mt-1.5 text-sm text-neutral-600">
                Your emergency record is active in SHEGUARD and your caretaker has been alerted.
              </p>
            </div>

            <div className="mt-6 space-y-4 text-sm">
              <div className="flex items-start justify-between gap-4 border-b border-neutral-100 pb-3">
                <span className="text-neutral-600">Connected Caretaker</span>
                <span className="text-right font-semibold text-neutral-900">
                  {partnerProfile?.fullName || 'Assigned Caretaker'}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4 border-b border-neutral-100 pb-3">
                <span className="flex items-center gap-1.5 text-neutral-600">
                  <Clock className="h-4 w-4 text-neutral-500" />
                  Activation Time
                </span>
                <span className="text-right font-medium text-neutral-900">
                  {formatTimestamp(activeEmergency.activatedAt)}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4 border-b border-neutral-100 pb-3">
                <span className="flex items-center gap-1.5 text-neutral-600">
                  <MapPin className="h-4 w-4 text-neutral-500" />
                  Location Sharing Status
                </span>
                <span
                  className={`text-right font-medium ${
                    hasDisplayCoords ? 'text-green-700' : 'text-amber-700'
                  }`}
                >
                  {renderLocationStatusLabel()}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4 border-b border-neutral-100 pb-3">
                <span className="text-neutral-600">Last Location Update</span>
                <span className="text-right font-medium text-neutral-900">
                  {hasDisplayCoords
                    ? formatTimestamp(
                        activeEmergency.locationUpdatedAt || trackingState.lastSyncedAt
                      )
                    : 'Not available'}
                </span>
              </div>

              {hasDisplayCoords && (
                <div className="flex items-start justify-between gap-4 border-b border-neutral-100 pb-3">
                  <span className="text-neutral-600">
                    {activeEmergency?.isDemoFallbackLocation && trackingState.status !== 'active'
                      ? 'Demonstration Coordinates (Mangaluru)'
                      : 'Current Coordinates'}
                  </span>
                  <span className="text-right font-mono text-xs text-neutral-800">
                    {formatCoordinates(displayLat, displayLng)}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-5 flex items-start gap-2 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-700">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
              <p>
                Keep this browser window open. Browser-based GPS location updates cannot be
                guaranteed to continue if the browser is closed or suspended by your device.
              </p>
            </div>

            <div className="mt-8 border-t border-neutral-200 pt-5 text-center">
              <p className="text-xs text-neutral-500">
                Your caretaker should resolve this emergency once your safety is confirmed.
              </p>
              <button
                type="button"
                onClick={() => setShowCancelDialog(true)}
                className="mt-3 rounded-md border border-neutral-300 bg-white px-4 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100"
              >
                Cancel SOS
              </button>
            </div>
          </section>
        ) : (
          <section className="rounded-lg border border-neutral-200 bg-white p-6 sm:p-10">
            {!isPaired ? (
              <div className="mb-8 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                <p className="font-semibold">Caretaker connection required</p>
                <p className="mt-1 text-xs text-amber-900">
                  Connect to a caretaker before activating an SOS alert so your emergency reaches
                  a trusted contact.
                </p>
                <Link
                  to="/pair"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Generate Pairing Code</span>
                </Link>
              </div>
            ) : (
              <div className="mb-8 flex items-center justify-center gap-2 text-sm text-neutral-700">
                <ShieldCheck className="h-4 w-4 text-green-600" />
                <span>
                  Connected caretaker:{' '}
                  <strong className="font-semibold text-neutral-900">
                    {partnerProfile?.fullName || 'Connected Caretaker'}
                  </strong>
                </span>
              </div>
            )}

            <div className="flex justify-center py-4">
              <SOSButton
                onActivate={handleActivateSOS}
                disabled={!isPaired}
                activating={activating}
              />
            </div>

            <p className="mt-8 text-center text-xs text-neutral-500">
              Location permission is requested when activating SOS. If denied, your SOS alert is
              still sent immediately without live GPS coordinates.
            </p>
          </section>
        )}
      </main>

      <ConfirmDialog
        open={showCancelDialog}
        title="Cancel active SOS alert?"
        message="Only cancel if you triggered the alert by mistake or are completely safe. Your caretaker will be notified that the alert is closed."
        confirmLabel="Yes, Cancel SOS"
        cancelLabel="Keep SOS Active"
        confirmVariant="danger"
        loading={cancelling}
        onConfirm={handleConfirmCancelSOS}
        onCancel={() => setShowCancelDialog(false)}
      />
    </div>
  );
}
