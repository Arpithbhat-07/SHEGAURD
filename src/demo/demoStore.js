import { isFirebaseConfigured } from '../firebase/config';

const SESSION_ROLE_KEY = 'sheguard_demo_session_role';
const ACTIVE_EMERGENCY_KEY = 'sheguard_demo_active_emergency';
const HISTORY_KEY = 'sheguard_demo_history';
const CHANNEL_NAME = 'sheguard-demo-channel';

export const DEMO_MANGALURU_COORDS = {
  latitude: 12.9141,
  longitude: 74.856,
  label: 'Mangaluru (Demonstration Location — GPS unavailable)',
};

export const DEMO_USERS = {
  woman: {
    uid: 'demo-woman-ananya',
    id: 'demo-woman-ananya',
    fullName: 'Ananya Sharma',
    email: 'ananya.sharma@sheguard.demo',
    phone: '+91 98450 11223',
    role: 'woman',
    caretakerId: 'demo-caretaker-rahul',
    womanId: null,
    isOnline: true,
    lastSeenAt: new Date().toISOString(),
  },
  caretaker: {
    uid: 'demo-caretaker-rahul',
    id: 'demo-caretaker-rahul',
    fullName: 'Rahul Sharma',
    email: 'rahul.sharma@sheguard.demo',
    phone: '+91 98450 44556',
    role: 'caretaker',
    caretakerId: null,
    womanId: 'demo-woman-ananya',
    isOnline: true,
    lastSeenAt: new Date().toISOString(),
  },
};

const authListeners = new Set();
const emergencyListeners = new Set();
let channel = null;

function getChannel() {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event) => {
      if (event?.data?.type === 'EMERGENCY_STATE_CHANGED') {
        notifyEmergencyListeners();
      }
    };
  }
  return channel;
}

if (typeof window !== 'undefined') {
  getChannel();
  window.addEventListener('storage', (event) => {
    if (event.key === ACTIVE_EMERGENCY_KEY || event.key === HISTORY_KEY) {
      notifyEmergencyListeners();
    }
  });
}

function safeReadJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

function notifyAuthListeners() {
  const role = getDemoSessionRole();
  authListeners.forEach((cb) => cb(role));
}

function notifyEmergencyListeners() {
  const state = getDemoEmergencyState();
  emergencyListeners.forEach((cb) => cb(state));
}

function broadcastEmergencyChange() {
  notifyEmergencyListeners();
  const ch = getChannel();
  if (ch) {
    ch.postMessage({ type: 'EMERGENCY_STATE_CHANGED', timestamp: Date.now() });
  }
}

export function getDemoSessionRole() {
  try {
    const role = window.sessionStorage.getItem(SESSION_ROLE_KEY);
    return role === 'woman' || role === 'caretaker' ? role : null;
  } catch {
    return null;
  }
}

export function isDemoSessionActive() {
  return !isFirebaseConfigured || Boolean(getDemoSessionRole());
}

export function loginDemoUser(role) {
  if (role !== 'woman' && role !== 'caretaker') {
    throw new Error('Invalid demo role.');
  }
  try {
    window.sessionStorage.setItem(SESSION_ROLE_KEY, role);
  } catch {
    // Ignore sessionStorage restriction
  }
  notifyAuthListeners();
  return DEMO_USERS[role];
}

export function logoutDemoUser() {
  try {
    window.sessionStorage.removeItem(SESSION_ROLE_KEY);
  } catch {
    // Ignore sessionStorage restriction
  }
  notifyAuthListeners();
}

export function subscribeDemoAuth(callback) {
  authListeners.add(callback);
  callback(getDemoSessionRole());
  return () => {
    authListeners.delete(callback);
  };
}

export function getDemoEmergencyState() {
  const activeEmergency = safeReadJson(ACTIVE_EMERGENCY_KEY, null);
  const history = safeReadJson(HISTORY_KEY, []);
  return {
    activeEmergency,
    history: Array.isArray(history) ? history : [],
  };
}

export function subscribeDemoEmergency(callback) {
  getChannel();
  emergencyListeners.add(callback);
  callback(getDemoEmergencyState());
  return () => {
    emergencyListeners.delete(callback);
  };
}

export function createDemoEmergency({ location }) {
  const existing = safeReadJson(ACTIVE_EMERGENCY_KEY, null);
  if (existing && existing.status === 'ACTIVE') {
    return existing;
  }

  const hasRealCoords =
    location &&
    typeof location.latitude === 'number' &&
    typeof location.longitude === 'number';

  const nowIso = new Date().toISOString();
  const emergencyId = `demo-sos-${Date.now()}`;

  const emergency = {
    id: emergencyId,
    emergencyId,
    womanId: DEMO_USERS.woman.uid,
    caretakerId: DEMO_USERS.caretaker.uid,
    womanName: DEMO_USERS.woman.fullName,
    status: 'ACTIVE',
    latitude: hasRealCoords ? location.latitude : DEMO_MANGALURU_COORDS.latitude,
    longitude: hasRealCoords ? location.longitude : DEMO_MANGALURU_COORDS.longitude,
    accuracy: hasRealCoords && typeof location.accuracy === 'number' ? location.accuracy : null,
    isDemoFallbackLocation: !hasRealCoords,
    locationUpdatedAt: nowIso,
    locationStatus: hasRealCoords ? 'available' : 'demo_fallback',
    locationError: hasRealCoords
      ? null
      : location?.error || 'GPS unavailable — showing demonstration location in Mangaluru.',
    activatedAt: nowIso,
    resolvedAt: null,
    resolvedBy: null,
    resolutionNote: null,
  };

  const history = safeReadJson(HISTORY_KEY, []);
  const nextHistory = [emergency, ...(Array.isArray(history) ? history : [])].slice(0, 25);

  safeWriteJson(ACTIVE_EMERGENCY_KEY, emergency);
  safeWriteJson(HISTORY_KEY, nextHistory);
  broadcastEmergencyChange();

  return emergency;
}

export function updateDemoEmergencyLocation(
  emergencyId,
  { latitude, longitude, accuracy, locationStatus, locationError }
) {
  const current = safeReadJson(ACTIVE_EMERGENCY_KEY, null);
  if (!current || current.emergencyId !== emergencyId || current.status !== 'ACTIVE') {
    return;
  }

  const hasRealCoords = typeof latitude === 'number' && typeof longitude === 'number';
  const nowIso = new Date().toISOString();

  const updated = {
    ...current,
    ...(hasRealCoords
      ? {
          latitude,
          longitude,
          accuracy: typeof accuracy === 'number' ? accuracy : null,
          isDemoFallbackLocation: false,
          locationUpdatedAt: nowIso,
          locationStatus: locationStatus || 'available',
          locationError: null,
        }
      : {
          // Keep Mangaluru demo coordinates if real GPS isn't available, clearly flagged
          latitude: current.latitude ?? DEMO_MANGALURU_COORDS.latitude,
          longitude: current.longitude ?? DEMO_MANGALURU_COORDS.longitude,
          isDemoFallbackLocation: true,
          locationStatus: 'demo_fallback',
          locationError:
            locationError || 'GPS unavailable — showing demonstration location in Mangaluru.',
        }),
  };

  safeWriteJson(ACTIVE_EMERGENCY_KEY, updated);
  broadcastEmergencyChange();
}

export function resolveDemoEmergency(emergencyId, resolvedByUid, resolutionNote = 'Resolved by caretaker') {
  const current = safeReadJson(ACTIVE_EMERGENCY_KEY, null);
  const nowIso = new Date().toISOString();

  const history = safeReadJson(HISTORY_KEY, []);
  const historyArray = Array.isArray(history) ? history : [];

  let updatedRecord = null;
  const nextHistory = historyArray.map((item) => {
    if ((item.emergencyId || item.id) === emergencyId) {
      updatedRecord = {
        ...item,
        status: 'RESOLVED',
        resolvedAt: nowIso,
        resolvedBy: resolvedByUid,
        resolutionNote,
      };
      return updatedRecord;
    }
    return item;
  });

  if (!updatedRecord && current && (current.emergencyId || current.id) === emergencyId) {
    updatedRecord = {
      ...current,
      status: 'RESOLVED',
      resolvedAt: nowIso,
      resolvedBy: resolvedByUid,
      resolutionNote,
    };
    nextHistory.unshift(updatedRecord);
  }

  safeWriteJson(ACTIVE_EMERGENCY_KEY, null);
  safeWriteJson(HISTORY_KEY, nextHistory);
  broadcastEmergencyChange();

  return updatedRecord;
}
