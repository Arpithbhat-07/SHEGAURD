import { beforeEach, describe, expect, it } from 'vitest';
import {
  formatCoordinates,
  formatRelativeTime,
  formatTimestamp,
  getDistanceMeters,
} from '../src/utils/formatters';
import { mapAuthError } from '../src/firebase/auth';
import { mapFunctionError } from '../src/firebase/firestore';
import {
  createDemoEmergency,
  DEMO_MANGALURU_COORDS,
  DEMO_USERS,
  getDemoEmergencyState,
  getDemoSessionRole,
  isDemoSessionActive,
  loginDemoUser,
  logoutDemoUser,
  resolveDemoEmergency,
  updateDemoEmergencyLocation,
} from '../src/demo/demoStore';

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
  it('formats valid coordinates to 6 decimal places', () => {
    expect(formatCoordinates(28.613939, 77.209021)).toBe('28.613939, 77.209021');
  });

  it('returns Unavailable when coordinates are missing', () => {
    expect(formatCoordinates(null, null)).toBe('Unavailable');
    expect(formatCoordinates(undefined, 77.2)).toBe('Unavailable');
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
  it('maps Firebase Auth error codes to readable messages', () => {
    expect(mapAuthError({ code: 'auth/invalid-credential' })).toBe(
      'Invalid email address or password.'
    );
    expect(mapAuthError({ code: 'auth/email-already-in-use' })).toBe(
      'An account with this email address already exists.'
    );
    expect(mapAuthError({ code: 'auth/weak-password' })).toBe(
      'Password must be at least 6 characters long.'
    );
  });

  it('maps Cloud Function unavailability clearly', () => {
    expect(mapFunctionError({ code: 'functions/unavailable' })).toContain(
      'Unable to reach SHEGUARD Cloud Functions'
    );
  });
});

describe('SHEGUARD Demo Mode store', () => {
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

  it('uses labelled Mangaluru fallback when GPS is unavailable and resolves cleanly', () => {
    const sos = createDemoEmergency({
      location: { latitude: null, longitude: null, status: 'denied', error: 'Denied' },
    });

    expect(sos.status).toBe('ACTIVE');
    expect(sos.womanName).toBe('Ananya Sharma');
    expect(sos.isDemoFallbackLocation).toBe(true);
    expect(sos.latitude).toBe(DEMO_MANGALURU_COORDS.latitude);
    expect(sos.longitude).toBe(DEMO_MANGALURU_COORDS.longitude);

    updateDemoEmergencyLocation(sos.emergencyId, {
      latitude: 12.87,
      longitude: 74.84,
      accuracy: 15,
    });
    const updated = getDemoEmergencyState().activeEmergency;
    expect(updated.isDemoFallbackLocation).toBe(false);
    expect(updated.latitude).toBe(12.87);

    const resolved = resolveDemoEmergency(sos.emergencyId, DEMO_USERS.caretaker.uid);
    expect(resolved.status).toBe('RESOLVED');
    expect(getDemoEmergencyState().activeEmergency).toBeNull();
    expect(getDemoEmergencyState().history[0].status).toBe('RESOLVED');
  });
});
