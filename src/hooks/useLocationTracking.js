import { useEffect, useRef, useState } from 'react';
import { updateEmergencyLocation } from '../firebase/firestore';
import { isDemoSessionActive, updateDemoEmergencyLocation } from '../demo/demoStore';
import { getDistanceMeters } from '../utils/formatters';

const MIN_UPDATE_INTERVAL_MS = 5000;
const MIN_DISTANCE_CHANGE_METERS = 5;

function mapGeolocationError(geoError) {
  if (!geoError) return { status: 'unavailable', error: 'Location is unavailable.' };
  switch (geoError.code) {
    case 1:
      return {
        status: 'denied',
        error: 'Location permission denied. SOS remains active without live GPS.',
      };
    case 2:
      return {
        status: 'unavailable',
        error: 'GPS position is currently unavailable.',
      };
    case 3:
      return {
        status: 'timeout',
        error: 'GPS request timed out. Retrying automatically...',
      };
    default:
      return {
        status: 'error',
        error: geoError.message || 'Unable to read GPS location.',
      };
  }
}

/**
 * Attempts a single fast GPS fix right before creating the SOS document.
 * Never rejects: returns unavailable metadata if permission is denied or GPS fails.
 */
export function getInitialLocationSnapshot(timeoutMs = 4000) {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      resolve({
        latitude: null,
        longitude: null,
        accuracy: null,
        status: 'unsupported',
        error: 'Geolocation is not supported by this browser.',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          status: 'available',
          error: null,
        });
      },
      (geoError) => {
        const mapped = mapGeolocationError(geoError);
        resolve({
          latitude: null,
          longitude: null,
          accuracy: null,
          ...mapped,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 5000,
      }
    );
  });
}

/**
 * Continuously watches browser geolocation while an emergency is ACTIVE.
 * Throttles Firestore writes to ~5s and meaningful movement (>= 5m) to avoid redundant writes.
 */
export function useLocationTracking({ emergencyId, isActive }) {
  const [trackingState, setTrackingState] = useState({
    status: 'idle',
    error: null,
    coords: null,
    lastSyncedAt: null,
  });

  const lastWriteTimeRef = useRef(0);
  const lastWrittenCoordsRef = useRef(null);
  const lastErrorStatusRef = useRef(null);

  useEffect(() => {
    if (!isActive || !emergencyId) {
      lastWriteTimeRef.current = 0;
      lastWrittenCoordsRef.current = null;
      lastErrorStatusRef.current = null;
      setTrackingState({
        status: 'idle',
        error: null,
        coords: null,
        lastSyncedAt: null,
      });
      return undefined;
    }

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      const msg = 'Geolocation is not supported on this device/browser.';
      setTrackingState({
        status: 'unsupported',
        error: msg,
        coords: null,
        lastSyncedAt: null,
      });
      if (isDemoSessionActive()) {
        updateDemoEmergencyLocation(emergencyId, {
          locationStatus: 'demo_fallback',
          locationError: msg,
        });
      } else {
        updateEmergencyLocation(emergencyId, {
          locationStatus: 'unsupported',
          locationError: msg,
        }).catch(() => {});
      }
      return undefined;
    }

    setTrackingState((prev) => ({
      ...prev,
      status: 'acquiring',
      error: null,
    }));

    const watchId = navigator.geolocation.watchPosition(
      async (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        const now = Date.now();
        const prevCoords = lastWrittenCoordsRef.current;

        const elapsed = now - lastWriteTimeRef.current;
        const movedMeters = prevCoords
          ? getDistanceMeters(prevCoords.latitude, prevCoords.longitude, latitude, longitude)
          : Infinity;
        const accuracyImproved =
          prevCoords && typeof accuracy === 'number' && typeof prevCoords.accuracy === 'number'
            ? prevCoords.accuracy - accuracy >= 15
            : false;

        setTrackingState((prev) => ({
          ...prev,
          status: 'active',
          error: null,
          coords: { latitude, longitude, accuracy },
        }));

        const shouldWrite =
          !prevCoords ||
          (elapsed >= MIN_UPDATE_INTERVAL_MS &&
            (movedMeters >= MIN_DISTANCE_CHANGE_METERS || accuracyImproved || elapsed >= 30000));

        if (!shouldWrite) {
          return;
        }

        lastWriteTimeRef.current = now;
        lastWrittenCoordsRef.current = { latitude, longitude, accuracy };
        lastErrorStatusRef.current = null;

        try {
          if (isDemoSessionActive()) {
            updateDemoEmergencyLocation(emergencyId, {
              latitude,
              longitude,
              accuracy,
              locationStatus: 'available',
              locationError: null,
            });
          } else {
            await updateEmergencyLocation(emergencyId, {
              latitude,
              longitude,
              accuracy,
              locationStatus: 'available',
              locationError: null,
            });
          }
          setTrackingState((prev) => ({
            ...prev,
            lastSyncedAt: new Date(),
          }));
        } catch (writeErr) {
          setTrackingState((prev) => ({
            ...prev,
            error: writeErr?.message || 'Failed to sync location to server.',
          }));
        }
      },
      async (geoError) => {
        const mapped = mapGeolocationError(geoError);
        setTrackingState((prev) => ({
          ...prev,
          status: mapped.status,
          error: mapped.error,
        }));

        if (lastErrorStatusRef.current !== mapped.status) {
          lastErrorStatusRef.current = mapped.status;
          try {
            if (isDemoSessionActive()) {
              updateDemoEmergencyLocation(emergencyId, {
                locationStatus: mapped.status,
                locationError: mapped.error,
              });
            } else {
              await updateEmergencyLocation(emergencyId, {
                locationStatus: mapped.status,
                locationError: mapped.error,
              });
            }
          } catch {
            // Ignore secondary error while reporting location failure
          }
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 15000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [emergencyId, isActive]);

  return trackingState;
}
