import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertCircle,
  ExternalLink,
  Hospital,
  MapPin,
  MapPinOff,
  Phone,
  RefreshCw,
  Shield,
  Stethoscope,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import { usePreferences } from '../hooks/usePreferences';
import { fetchNearbyEmergencyServices } from '../utils/nearbyServices';
import { formatDistance } from '../utils/formatters';

const CATEGORY_COLORS = {
  police: '#2563eb',
  hospital: '#dc2626',
  medical: '#16a34a',
};

function createPinIcon(color, size = 14) {
  return L.divIcon({
    className: 'sheguard-service-pin',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,0.45);"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export default function NearbyServices() {
  const { t } = usePreferences();

  const [coords, setCoords] = useState(null);
  const [services, setServices] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [locationDenied, setLocationDenied] = useState(false);
  const [error, setError] = useState('');

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  const loadServices = useCallback(() => {
    setLoading(true);
    setLocationDenied(false);
    setError('');

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setError('Geolocation is not supported by this browser.');
      setLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        setCoords({ latitude, longitude });
        try {
          const results = await fetchNearbyEmergencyServices(latitude, longitude, 5000);
          setServices(results);
        } catch (err) {
          setError(
            err?.message || 'Unable to fetch nearby services from OpenStreetMap right now.'
          );
        } finally {
          setLoading(false);
        }
      },
      (geoError) => {
        if (geoError.code === 1) {
          setLocationDenied(true);
        } else {
          setError(geoError.message || 'Unable to obtain your current GPS coordinates.');
        }
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
    );
  }, []);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const filteredServices =
    filter === 'all' ? services : services.filter((s) => s.category === filter);

  useEffect(() => {
    if (!coords || !mapContainerRef.current) return undefined;

    if (!mapRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [coords.latitude, coords.longitude],
        zoom: 14,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);
      layerGroupRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
    } else {
      mapRef.current.setView([coords.latitude, coords.longitude], 14);
    }

    const group = layerGroupRef.current;
    group.clearLayers();

    // User location marker
    L.marker([coords.latitude, coords.longitude], {
      icon: createPinIcon('#171717', 16),
    })
      .addTo(group)
      .bindPopup('Your Current GPS Location');

    filteredServices.slice(0, 40).forEach((svc) => {
      const color = CATEGORY_COLORS[svc.category] || '#dc2626';
      L.marker([svc.latitude, svc.longitude], {
        icon: createPinIcon(color, 13),
      })
        .addTo(group)
        .bindPopup(
          `<strong>${svc.name}</strong><br/>${svc.address}<br/>${formatDistance(svc.distanceMeters)}`
        );
    });

    return undefined;
  }, [coords, filteredServices]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  function CategoryBadge({ category }) {
    if (category === 'police') {
      return (
        <span className="inline-flex items-center gap-1 rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
          <Shield className="h-3 w-3" />
          Police
        </span>
      );
    }
    if (category === 'hospital') {
      return (
        <span className="inline-flex items-center gap-1 rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800 dark:bg-red-900/40 dark:text-red-300">
          <Hospital className="h-3 w-3" />
          Hospital
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800 dark:bg-green-900/40 dark:text-green-300">
        <Stethoscope className="h-3 w-3" />
        Medical
      </span>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <Navbar />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-neutral-900 dark:text-neutral-100">
              <MapPin className="h-6 w-6 text-red-600" />
              <span>{t('nearbyTitle')}</span>
            </h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {t('nearbySubtitle')}
            </p>
          </div>

          <button
            type="button"
            onClick={loadServices}
            disabled={loading}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-neutral-300 bg-white px-4 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{t('refreshNearby')}</span>
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: t('filterAll') },
            { id: 'police', label: t('filterPolice') },
            { id: 'hospital', label: t('filterHospital') },
            { id: 'medical', label: t('filterMedical') },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[40px] rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                  : 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {locationDenied ? (
          <div className="flex flex-col items-center rounded-lg border border-amber-300 bg-amber-50 p-8 text-center dark:border-amber-800 dark:bg-amber-950/40">
            <MapPinOff className="h-8 w-8 text-amber-700 dark:text-amber-300" />
            <p className="mt-3 text-sm font-semibold text-amber-950 dark:text-amber-100">
              {t('locationDeniedNearby')}
            </p>
            <button
              type="button"
              onClick={loadServices}
              className="mt-4 min-h-[42px] rounded-md bg-neutral-900 px-4 py-2 text-xs font-semibold text-white"
            >
              {t('refreshNearby')}
            </button>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : loading ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-neutral-200 bg-white py-16 dark:border-neutral-800 dark:bg-neutral-900">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-neutral-300 border-t-red-600" />
            <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
              {t('loadingNearby')}
            </p>
          </div>
        ) : (
          <>
            {coords && (
              <div className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                <div
                  ref={mapContainerRef}
                  className="h-72 w-full overflow-hidden rounded-md border border-neutral-200 sm:h-80 dark:border-neutral-700"
                />
              </div>
            )}

            {filteredServices.length === 0 ? (
              <div className="rounded-lg border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
                {t('noNearbyResults')}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {filteredServices.map((svc) => (
                  <div
                    key={svc.id}
                    className="flex flex-col justify-between rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                          {svc.name}
                        </h2>
                        <CategoryBadge category={svc.category} />
                      </div>
                      <p className="mt-1.5 text-xs text-neutral-600 dark:text-neutral-400">
                        {svc.address}
                      </p>
                      <p className="mt-1 text-xs font-medium text-neutral-800 dark:text-neutral-300">
                        {t('distanceAway', { distance: formatDistance(svc.distanceMeters) })}
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2 border-t border-neutral-100 pt-3 dark:border-neutral-800">
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${svc.latitude},${svc.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                      >
                        <span>{t('getDirections')}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>

                      {svc.phone && (
                        <a
                          href={`tel:${svc.phone}`}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span>
                            {t('callService')}: {svc.phone}
                          </span>
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
