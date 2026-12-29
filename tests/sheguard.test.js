import { beforeEach, describe, expect, it } from 'vitest';
import {
  formatCoordinates,
  formatDistance,
  formatRemainingDuration,
  formatRelativeTime,
  formatTimestamp,
  getDistanceMeters,
} from '../src/utils/formatters';
import { mapAuthError } from '../src/firebase/auth';
import { mapFunctionError } from '../src/firebase/firestore';
import {
  addDemoContact,
  acknowledgeDemoEmergency,
  checkDemoOverdueJourneys,
  createDemoEmergency,
  createDemoJourney,
  DEMO_MANGALURU_COORDS,
  DEMO_USERS,
  getDemoContacts,
  getDemoEmergencyState,
  getDemoJourneys,
  getDemoSessionRole,
  isDemoSessionActive,
  loginDemoUser,
  logoutDemoUser,
  removeDemoContact,
  resolveDemoEmergency,
  updateDemoContact,
  updateDemoEmergencyLocation,
} from '../src/demo/demoStore';
import { parseOverpassElements } from '../src/utils/nearbyServices';
import { buildIncidentsCsv } from '../src/utils/reportExport';
import { translate, translations } from '../src/i18n/translations';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

describe('SHEGUARD formatters', () => {
  it('formats valid coordinates, distances, and remaining durations', () => {
    expect(formatCoordinates(28.613939, 77.209021)).toBe('28.613939, 77.209021');
    expect(formatCoordinates(null, null)).toBe('Unavailable');
    expect(formatDistance(450)).toBe('450 m');
    expect(formatDistance(2450)).toBe('2.45 km');

    const future = new Date(1000000 + 125000);
    const rem = formatRemainingDuration(future, 1000000);
    expect(rem.isOverdue).toBe(false);
    expect(rem.label).toBe('02m 05s');

    const past = new Date(1000000 - 65000);
    const overdue = formatRemainingDuration(past, 1000000);
    expect(overdue.isOverdue).toBe(true);
    expect(overdue.label).toBe('01m 05s');
  });

  it('computes haversine distance accurately', () => {
    expect(getDistanceMeters(28.6139, 77.209, 28.6139, 77.209)).toBe(0);
    const meters = getDistanceMeters(28.6139, 77.209, 28.6149, 77.209);
    expect(meters).toBeGreaterThan(100);
    expect(meters).toBeLessThan(120);
  });

  it('formats timestamps and relative times safely', () => {
    expect(formatTimestamp(null)).toBe('—');
    expect(formatTimestamp(new Date('2026-01-15T10:00:00Z'))).not.toBe('—');
    expect(formatRelativeTime(new Date(Date.now() - 3000))).toBe('Just now');
    expect(formatRelativeTime(new Date(Date.now() - 125000))).toBe('2m ago');
  });
});

describe('SHEGUARD error mapping', () => {
  it('maps Firebase Auth and Cloud Functions errors clearly', () => {
    expect(mapAuthError({ code: 'auth/invalid-credential' })).toBe(
      'Invalid email address or password.'
    );
    expect(mapAuthError({ code: 'auth/email-already-in-use' })).toBe(
      'An account with this email address already exists.'
    );
    expect(mapFunctionError({ code: 'functions/unavailable' })).toContain(
      'Unable to reach SHEGUARD Cloud Functions'
    );
  });
});

describe('SHEGUARD Demo Mode: Auth, Contacts, SOS & Safe Journey', () => {
  beforeEach(() => {
    globalThis.window = {
      localStorage: createMemoryStorage(),
      sessionStorage: createMemoryStorage(),
      addEventListener: () => {},
    };
  });

  it('logs in predefined demo users per tab session', () => {
    const woman = loginDemoUser('woman');
    expect(woman.fullName).toBe('Ananya Sharma');
    expect(getDemoSessionRole()).toBe('woman');
    expect(isDemoSessionActive()).toBe(true);

    logoutDemoUser();
    expect(getDemoSessionRole()).toBeNull();

    const caretaker = loginDemoUser('caretaker');
    expect(caretaker.fullName).toBe('Rahul Sharma');
    expect(getDemoSessionRole()).toBe('caretaker');
  });

  it('supports adding, editing, toggling, and removing emergency contacts', () => {
    const initial = getDemoContacts();
    expect(initial.length).toBe(1);

    const added = addDemoContact({
      email: 'mother@example.com',
      contactName: 'Meera Sharma',
      relationship: 'Mother',
      notifyOnSos: true,
    });
    expect(getDemoContacts().length).toBe(2);

    updateDemoContact(added.linkId, { notifyOnSos: false, relationship: 'Parent' });
    const updated = getDemoContacts().find((c) => c.linkId === added.linkId);
    expect(updated.notifyOnSos).toBe(false);
    expect(updated.relationship).toBe('Parent');

    removeDemoContact(added.linkId);
    expect(getDemoContacts().length).toBe(1);
  });

  it('handles SOS fallback, acknowledgements, and resolution cleanly', () => {
    const sos = createDemoEmergency({
      location: { latitude: null, longitude: null, status: 'denied', error: 'Denied' },
      triggerMethod: 'voice',
    });

    expect(sos.status).toBe('ACTIVE');
    expect(sos.triggerMethod).toBe('voice');
    expect(sos.isDemoFallbackLocation).toBe(true);
    expect(sos.latitude).toBe(DEMO_MANGALURU_COORDS.latitude);

    updateDemoEmergencyLocation(sos.emergencyId, {
      latitude: 12.87,
      longitude: 74.84,
      accuracy: 15,
    });
    expect(getDemoEmergencyState().activeEmergency.isDemoFallbackLocation).toBe(false);

    acknowledgeDemoEmergency(sos.emergencyId, DEMO_USERS.caretaker.uid, 'Rahul Sharma');
    expect(
      getDemoEmergencyState().activeEmergency.acknowledgements[DEMO_USERS.caretaker.uid]
        .contactName
    ).toBe('Rahul Sharma');

    const resolved = resolveDemoEmergency(sos.emergencyId, DEMO_USERS.caretaker.uid);
    expect(resolved.status).toBe('RESOLVED');
    expect(getDemoEmergencyState().activeEmergency).toBeNull();
    expect(getDemoEmergencyState().history[0].status).toBe('RESOLVED');
  });

  it('detects overdue Safe Journeys after grace period elapses', () => {
    const pastArrival = new Date(Date.now() - 10 * 60 * 1000);
    const journey = createDemoJourney({
      destination: 'Mangaluru Junction',
      expectedArrivalDate: pastArrival,
      gracePeriodMinutes: 5,
      notifiedContactIds: [DEMO_USERS.caretaker.uid],
      location: { latitude: 12.91, longitude: 74.85, accuracy: 20 },
    });

    expect(journey.status).toBe('ACTIVE');
    checkDemoOverdueJourneys();

    const updated = getDemoJourneys().find((j) => j.journeyId === journey.journeyId);
    expect(updated.status).toBe('OVERDUE');
    expect(updated.overdueAlertSent).toBe(true);
  });
});

describe('SHEGUARD Nearby Services & Incident Reports', () => {
  it('parses OpenStreetMap Overpass elements without inventing phone numbers', () => {
    const elements = [
      {
        type: 'node',
        id: 1,
        lat: 12.915,
        lon: 74.857,
        tags: {
          amenity: 'police',
          name: 'Mangaluru East Police Station',
          'addr:street': 'Kadri Road',
          phone: '+91-824-2220500',
        },
      },
      {
        type: 'way',
        id: 2,
        center: { lat: 12.92, lon: 74.86 },
        tags: {
          amenity: 'hospital',
          name: 'City Hospital',
        },
      },
      {
        type: 'node',
        id: 3,
        lat: 12.93,
        lon: 74.87,
        tags: {
          amenity: 'clinic',
        }, // Unnamed entries are excluded
      },
    ];

    const parsed = parseOverpassElements(elements, 12.9141, 74.856);
    expect(parsed.length).toBe(2);
    expect(parsed[0].category).toBe('police');
    expect(parsed[0].phone).toBe('+91-824-2220500');
    expect(parsed[0].address).toBe('Kadri Road');
    expect(parsed[1].category).toBe('hospital');
    expect(parsed[1].phone).toBeNull();
    expect(parsed[1].address).toBe('Address not listed in OpenStreetMap');
  });

  it('exports incident reports to properly escaped CSV', () => {
    const csv = buildIncidentsCsv([
      {
        emergencyId: 'emg-1',
        womanName: 'Ananya Sharma',
        status: 'RESOLVED',
        triggerMethod: 'button',
        activatedAt: '2026-12-29T05:00:00Z',
        latitude: 12.9141,
        longitude: 74.856,
        locationStatus: 'available',
        notifiedContacts: [{ name: 'Rahul, Bro', relationship: 'Brother' }],
        acknowledgements: {},
        resolvedAt: '2026-12-29T05:05:00Z',
        resolvedByName: 'Rahul Sharma',
        resolutionNote: 'Safe',
      },
    ]);

    expect(csv).toContain('Emergency ID,Woman Name,Status');
    expect(csv).toContain('"Rahul, Bro (Brother)"');
    expect(csv).toContain('emg-1');
  });
});

describe('SHEGUARD i18n (English & Kannada)', () => {
  it('provides Kannada translations for every English UI key', () => {
    const enKeys = Object.keys(translations.en);
    const missingInKn = enKeys.filter((k) => !translations.kn[k]);
    expect(missingInKn).toEqual([]);
    expect(translate('kn', 'sosButtonText')).toContain('SOS');
    expect(translate('en', 'acknowledgedBy', { name: 'Rahul' })).toBe('Acknowledged by Rahul');
  });
});
