import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { ExternalLink, MapPinOff } from 'lucide-react';
import { formatCoordinates, formatTimestamp } from '../utils/formatters';
import { usePreferences } from '../hooks/usePreferences';

function createMarkerIcon() {
  return L.divIcon({
    className: 'sheguard-gps-marker',
    html: `<div style="width:20px;height:20px;border-radius:9999px;background:#dc2626;border:3px solid #ffffff;box-shadow:0 1px 6px rgba(0,0,0,0.4);"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

export default function LiveMap({ emergency, title }) {
  const { t } = usePreferences();
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const accuracyCircleRef = useRef(null);
  const centeredEmergencyIdRef = useRef(null);

  const hasCoordinates =
    emergency &&
    typeof emergency.latitude === 'number' &&
    typeof emergency.longitude === 'number';

  const latitude = emergency?.latitude;
  const longitude = emergency?.longitude;
  const accuracy = emergency?.accuracy;
  const emergencyId = emergency?.emergencyId || emergency?.journeyId || emergency?.id;

  useEffect(() => {
    if (!hasCoordinates || !mapContainerRef.current) {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
        accuracyCircleRef.current = null;
      }
      return undefined;
    }

    if (!mapRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [latitude, longitude],
        zoom: 16,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      markerRef.current = L.marker([latitude, longitude], {
        icon: createMarkerIcon(),
      })
        .addTo(map)
        .bindPopup(
          emergency?.isDemoFallbackLocation
            ? `${emergency?.womanName || 'User'} — Demonstration Location (Mangaluru)`
            : `${emergency?.womanName || 'User'} — Live Location`
        );

      if (typeof accuracy === 'number' && accuracy > 0) {
        accuracyCircleRef.current = L.circle([latitude, longitude], {
          radius: accuracy,
          color: '#dc2626',
          fillColor: '#dc2626',
          fillOpacity: 0.12,
          weight: 1,
        }).addTo(map);
      }

      mapRef.current = map;
      centeredEmergencyIdRef.current = emergencyId;
    } else {
      markerRef.current?.setLatLng([latitude, longitude]);

      if (typeof accuracy === 'number' && accuracy > 0) {
        if (accuracyCircleRef.current) {
          accuracyCircleRef.current.setLatLng([latitude, longitude]);
          accuracyCircleRef.current.setRadius(accuracy);
        } else {
          accuracyCircleRef.current = L.circle([latitude, longitude], {
            radius: accuracy,
            color: '#dc2626',
            fillColor: '#dc2626',
            fillOpacity: 0.12,
            weight: 1,
          }).addTo(mapRef.current);
        }
      }

      if (centeredEmergencyIdRef.current !== emergencyId) {
        mapRef.current.setView([latitude, longitude], 16, { animate: true });
        centeredEmergencyIdRef.current = emergencyId;
      } else {
        mapRef.current.panTo([latitude, longitude], { animate: true });
      }
    }

    return undefined;
  }, [hasCoordinates, latitude, longitude, accuracy, emergencyId, emergency?.womanName]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
        accuracyCircleRef.current = null;
      }
    };
  }, []);

  if (!emergency) {
    return (
      <div className="rounded-lg border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
        <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
          {title || t('liveMapTitle')}
        </h3>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
          Live GPS tracking activates automatically when an SOS emergency is triggered.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
          {title || t('liveMapTitle')}
        </h3>

        {hasCoordinates && (
          <a
            href={`https://www.google.com/maps?q=${latitude},${longitude}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
          >
            <span>{t('openInGoogleMaps')}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>

      {hasCoordinates ? (
        <>
          {emergency?.isDemoFallbackLocation && (
            <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
              Demonstration Location (Mangaluru): Actual GPS permission was unavailable, so a
              labelled demonstration location is displayed instead of live GPS.
            </div>
          )}
          <div
            ref={mapContainerRef}
            className="mt-4 h-72 w-full overflow-hidden rounded-md border border-neutral-200 sm:h-80 dark:border-neutral-700"
          />
          <div className="mt-4 grid gap-3 border-t border-neutral-100 pt-3 text-xs text-neutral-700 sm:grid-cols-3 dark:border-neutral-800 dark:text-neutral-300">
            <div>
              <span className="block text-neutral-500 dark:text-neutral-400">
                {emergency?.isDemoFallbackLocation
                  ? 'Demo Coordinates (Mangaluru)'
                  : t('coordinatesLabel')}
              </span>
              <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100">
                {formatCoordinates(latitude, longitude)}
              </span>
            </div>
            <div>
              <span className="block text-neutral-500 dark:text-neutral-400">
                {t('accuracyLabel')}
              </span>
              <span className="font-medium text-neutral-900 dark:text-neutral-100">
                {emergency?.isDemoFallbackLocation
                  ? 'Demonstration fallback (not live GPS)'
                  : typeof accuracy === 'number'
                    ? `±${Math.round(accuracy)} meters`
                    : 'Unknown'}
              </span>
            </div>
            <div>
              <span className="block text-neutral-500 dark:text-neutral-400">
                {t('lastUpdatedLabel')}
              </span>
              <span className="font-medium text-neutral-900 dark:text-neutral-100">
                {formatTimestamp(emergency.locationUpdatedAt)}
              </span>
            </div>
          </div>
        </>
      ) : (
        <div className="mt-4 flex flex-col items-center justify-center rounded-md border border-dashed border-neutral-300 bg-neutral-50 px-4 py-10 text-center dark:border-neutral-700 dark:bg-neutral-950">
          <MapPinOff className="h-7 w-7 text-neutral-400" />
          <p className="mt-2 text-sm font-medium text-neutral-800 dark:text-neutral-200">
            {t('locationUnavailableTitle')}
          </p>
          <p className="mt-1 max-w-md text-xs text-neutral-600 dark:text-neutral-400">
            {emergency.locationError ||
              'Waiting for GPS signal from the woman’s browser. Alert remains active.'}
          </p>
        </div>
      )}
    </div>
  );
}
