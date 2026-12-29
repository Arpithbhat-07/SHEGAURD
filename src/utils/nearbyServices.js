import { getDistanceMeters } from './formatters';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

function classifyElement(tags = {}) {
  if (tags.amenity === 'police') return 'police';
  if (tags.amenity === 'hospital' || tags.healthcare === 'hospital') return 'hospital';
  return 'medical';
}

function buildAddress(tags = {}) {
  const parts = [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'] || tags['addr:neighbourhood'],
    tags['addr:city'] || tags['addr:town'] || tags['addr:village'],
    tags['addr:postcode'],
  ].filter(Boolean);

  if (parts.length > 0) return parts.join(', ');
  if (tags['addr:full']) return tags['addr:full'];
  return 'Address not listed in OpenStreetMap';
}

function extractPhone(tags = {}) {
  return (
    tags.phone ||
    tags['contact:phone'] ||
    tags['emergency:phone'] ||
    tags.mobile ||
    null
  );
}

export function parseOverpassElements(elements, originLat, originLng) {
  if (!Array.isArray(elements)) return [];

  const seen = new Set();
  const services = [];

  for (const el of elements) {
    const lat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
    const lng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;

    const tags = el.tags || {};
    const name = tags.name || tags['name:en'] || tags.operator;
    if (!name) continue;

    const category = classifyElement(tags);
    const dedupeKey = `${category}:${name.toLowerCase()}:${lat.toFixed(4)},${lng.toFixed(4)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const distanceMeters = getDistanceMeters(originLat, originLng, lat, lng);

    services.push({
      id: `${el.type}-${el.id}`,
      name,
      category,
      address: buildAddress(tags),
      phone: extractPhone(tags),
      latitude: lat,
      longitude: lng,
      distanceMeters,
    });
  }

  return services.sort((a, b) => a.distanceMeters - b.distanceMeters);
}

export async function fetchNearbyEmergencyServices(latitude, longitude, radiusMeters = 5000) {
  const query = `
    [out:json][timeout:12];
    (
      node["amenity"="police"](around:${radiusMeters},${latitude},${longitude});
      way["amenity"="police"](around:${radiusMeters},${latitude},${longitude});
      node["amenity"="hospital"](around:${radiusMeters},${latitude},${longitude});
      way["amenity"="hospital"](around:${radiusMeters},${latitude},${longitude});
      node["healthcare"="hospital"](around:${radiusMeters},${latitude},${longitude});
      way["healthcare"="hospital"](around:${radiusMeters},${latitude},${longitude});
      node["amenity"="clinic"](around:${radiusMeters},${latitude},${longitude});
      node["healthcare"="clinic"](around:${radiusMeters},${latitude},${longitude});
      node["emergency"="yes"](around:${radiusMeters},${latitude},${longitude});
    );
    out center 60;
  `.trim();

  let lastError = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 14000);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`OpenStreetMap Overpass returned HTTP ${response.status}`);
      }

      const data = await response.json();
      return parseOverpassElements(data?.elements, latitude, longitude);
    } catch (error) {
      window.clearTimeout(timeoutId);
      lastError = error;
    }
  }

  throw lastError || new Error('Unable to load nearby emergency services from OpenStreetMap.');
}
