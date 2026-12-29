import { useEffect, useRef, useState } from 'react';
import { updateEmergencyLocation, updateJourneyLocation } from '../firebase/firestore';
import {
  isDemoSessionActive,
  updateDemoEmergencyLocation,
  updateDemoJourney,
} from '../demo/demoStore';
import { getDistanceMeters } from '../utils/formatters';

const MIN_UPDATE_INTERVAL_MS = 5000;
const MIN_DISTANCE_CHANGE_METERS = 5;

function mapGeolocationError(geoError) {
  if (!geoError) return { status: 'unavailable', error: 'Location is unavailable.' };
  switch (geoError.code) {
    case 1:
      return {
        status: 'denied',
        error: 'Location permission denied. Alert remains active without live GPS.',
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
 * Continuously watches browser geolocation while an emergency or Safe Journey is active.
 * targetType: 'emergency' | 'journey'
 */
export function useLocationTracking({ emergencyId, isActive, targetType = 'emergency' }) {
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
    async function persistLocation(payload) {
      if (isDemoSessionActive()) {
        if (targetType === 'journey') {
          const hasCoords =
            typeof payload.latitude === 'number' && typeof payload.longitude === 'number';
          updateDemoJourney(emergencyId, {
            ...(hasCoords
              ? {
                  latitude: payload.latitude,
                  longitude: payload.longitude,
                  accuracy: payload.accuracy ?? null,
                  isDemoFallbackLocation: false,
                  locationUpdatedAt: new Date().toISOString(),
                }
              : {}),
            locationStatus: payload.locationStatus || 'available',
            locationError: payload.locationError || null,
          });
        } else {
          updateDemoEmergencyLocation(emergencyId, payload);
        }
        return;
      }

      if (targetType === 'journey') {
        await updateJourneyLocation(emergencyId, payload);
      } else {
        await updateEmergencyLocation(emergencyId, payload);
      }
    }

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
      persistLocation({
        locationStatus: isDemoSessionActive() ? 'demo_fallback' : 'unsupported',
        locationError: msg,
      }).catch(() => {});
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

        if (!shouldWrite) return;

        lastWriteTimeRef.current = now;
        lastWrittenCoordsRef.current = { latitude, longitude, accuracy };
        lastErrorStatusRef.current = null;

        try {
          await persistLocation({
            latitude,
            longitude,
            accuracy,
            locationStatus: 'available',
            locationError: null,
          });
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
            await persistLocation({
              locationStatus: mapped.status,
              locationError: mapped.error,
            });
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
  }, [emergencyId, isActive, targetType]);

  return trackingState;
}
