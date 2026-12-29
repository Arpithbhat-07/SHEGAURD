import { isFirebaseConfigured } from '../firebase/config';

const SESSION_ROLE_KEY = 'sheguard_demo_session_role';
const ACTIVE_EMERGENCY_KEY = 'sheguard_demo_active_emergency';
const HISTORY_KEY = 'sheguard_demo_history';
const CONTACTS_KEY = 'sheguard_demo_contacts';
const JOURNEYS_KEY = 'sheguard_demo_journeys';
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

const DEFAULT_DEMO_CONTACTS = [
  {
    id: 'demo-woman-ananya_demo-caretaker-rahul',
    linkId: 'demo-woman-ananya_demo-caretaker-rahul',
    womanId: 'demo-woman-ananya',
    womanName: 'Ananya Sharma',
    womanPhone: '+91 98450 11223',
    contactUid: 'demo-caretaker-rahul',
    contactName: 'Rahul Sharma',
    contactEmail: 'rahul.sharma@sheguard.demo',
    contactPhone: '+91 98450 44556',
    relationship: 'Brother',
    notifyOnSos: true,
    status: 'CONNECTED',
    createdAt: new Date().toISOString(),
  },
];

const authListeners = new Set();
const emergencyListeners = new Set();
const contactListeners = new Set();
const journeyListeners = new Set();
let channel = null;

function getChannel() {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event) => {
      const type = event?.data?.type;
      if (type === 'EMERGENCY_STATE_CHANGED') {
        notifyEmergencyListeners();
      } else if (type === 'CONTACTS_STATE_CHANGED') {
        notifyContactListeners();
      } else if (type === 'JOURNEYS_STATE_CHANGED') {
        notifyJourneyListeners();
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
    } else if (event.key === CONTACTS_KEY) {
      notifyContactListeners();
    } else if (event.key === JOURNEYS_KEY) {
      notifyJourneyListeners();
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
    // Ignore storage quota errors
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

function notifyContactListeners() {
  const contacts = getDemoContacts();
  contactListeners.forEach((cb) => cb(contacts));
}

function notifyJourneyListeners() {
  const journeys = getDemoJourneys();
  journeyListeners.forEach((cb) => cb(journeys));
}

function broadcastChange(type) {
  if (type === 'EMERGENCY_STATE_CHANGED') notifyEmergencyListeners();
  if (type === 'CONTACTS_STATE_CHANGED') notifyContactListeners();
  if (type === 'JOURNEYS_STATE_CHANGED') notifyJourneyListeners();

  const ch = getChannel();
  if (ch) {
    ch.postMessage({ type, timestamp: Date.now() });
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

// ============================================================================
// Demo Emergency Contacts
// ============================================================================

export function getDemoContacts() {
  const stored = safeReadJson(CONTACTS_KEY, null);
  if (Array.isArray(stored) && stored.length > 0) {
    return stored;
  }
  return DEFAULT_DEMO_CONTACTS;
}

export function subscribeDemoContacts(callback) {
  getChannel();
  contactListeners.add(callback);
  callback(getDemoContacts());
  return () => {
    contactListeners.delete(callback);
  };
}

export function addDemoContact({ email, contactName, relationship, notifyOnSos = true }) {
  const contacts = getDemoContacts();
  const cleanEmail = (email || '').trim().toLowerCase();
  const id = `demo-contact-${Date.now()}`;
  const entry = {
    id,
    linkId: id,
    womanId: DEMO_USERS.woman.uid,
    womanName: DEMO_USERS.woman.fullName,
    womanPhone: DEMO_USERS.woman.phone,
    contactUid: id,
    contactName: (contactName || '').trim() || cleanEmail.split('@')[0] || 'Contact',
    contactEmail: cleanEmail,
    contactPhone: '',
    relationship: (relationship || '').trim() || 'Trusted Contact',
    notifyOnSos: Boolean(notifyOnSos),
    status: 'CONNECTED',
    createdAt: new Date().toISOString(),
  };
  safeWriteJson(CONTACTS_KEY, [entry, ...contacts]);
  broadcastChange('CONTACTS_STATE_CHANGED');
  return entry;
}

export function updateDemoContact(linkId, patch) {
  const contacts = getDemoContacts().map((c) =>
    c.linkId === linkId || c.id === linkId ? { ...c, ...patch } : c
  );
  safeWriteJson(CONTACTS_KEY, contacts);
  broadcastChange('CONTACTS_STATE_CHANGED');
}

export function removeDemoContact(linkId) {
  const contacts = getDemoContacts().filter(
    (c) => c.linkId !== linkId && c.id !== linkId
  );
  safeWriteJson(CONTACTS_KEY, contacts);
  broadcastChange('CONTACTS_STATE_CHANGED');
}

// ============================================================================
// Demo Emergencies
// ============================================================================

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

export function createDemoEmergency({
  location,
  notifiedContactIds,
  notifiedContacts,
  triggerMethod = 'button',
}) {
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

  const defaultContacts = getDemoContacts().filter((c) => c.notifyOnSos !== false);
  const contactIds =
    Array.isArray(notifiedContactIds) && notifiedContactIds.length > 0
      ? notifiedContactIds
      : defaultContacts.map((c) => c.contactUid);
  const contactsMeta =
    Array.isArray(notifiedContacts) && notifiedContacts.length > 0
      ? notifiedContacts
      : defaultContacts.map((c) => ({
          uid: c.contactUid,
          name: c.contactName,
          relationship: c.relationship,
          email: c.contactEmail,
        }));

  const emergency = {
    id: emergencyId,
    emergencyId,
    womanId: DEMO_USERS.woman.uid,
    caretakerId: contactIds[0] || DEMO_USERS.caretaker.uid,
    notifiedContactIds: contactIds.length ? contactIds : [DEMO_USERS.caretaker.uid],
    notifiedContacts: contactsMeta,
    acknowledgements: {},
    womanName: DEMO_USERS.woman.fullName,
    status: 'ACTIVE',
    triggerMethod,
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
    resolvedByName: null,
    resolutionNote: null,
  };

  const history = safeReadJson(HISTORY_KEY, []);
  const nextHistory = [emergency, ...(Array.isArray(history) ? history : [])].slice(0, 50);

  safeWriteJson(ACTIVE_EMERGENCY_KEY, emergency);
  safeWriteJson(HISTORY_KEY, nextHistory);
  broadcastChange('EMERGENCY_STATE_CHANGED');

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
          latitude: current.latitude ?? DEMO_MANGALURU_COORDS.latitude,
          longitude: current.longitude ?? DEMO_MANGALURU_COORDS.longitude,
          isDemoFallbackLocation: true,
          locationStatus: 'demo_fallback',
          locationError:
            locationError || 'GPS unavailable — showing demonstration location in Mangaluru.',
        }),
  };

  const history = safeReadJson(HISTORY_KEY, []);
  const nextHistory = (Array.isArray(history) ? history : []).map((item) =>
    (item.emergencyId || item.id) === emergencyId ? updated : item
  );

  safeWriteJson(ACTIVE_EMERGENCY_KEY, updated);
  safeWriteJson(HISTORY_KEY, nextHistory);
  broadcastChange('EMERGENCY_STATE_CHANGED');
}

export function acknowledgeDemoEmergency(emergencyId, contactUid, contactName) {
  const current = safeReadJson(ACTIVE_EMERGENCY_KEY, null);
  if (!current || (current.emergencyId || current.id) !== emergencyId || current.status !== 'ACTIVE') {
    return;
  }

  const updated = {
    ...current,
    acknowledgements: {
      ...(current.acknowledgements || {}),
      [contactUid]: {
        contactName: contactName || 'Rahul Sharma',
        acknowledgedAt: new Date().toISOString(),
      },
    },
  };

  const history = safeReadJson(HISTORY_KEY, []);
  const nextHistory = (Array.isArray(history) ? history : []).map((item) =>
    (item.emergencyId || item.id) === emergencyId ? updated : item
  );

  safeWriteJson(ACTIVE_EMERGENCY_KEY, updated);
  safeWriteJson(HISTORY_KEY, nextHistory);
  broadcastChange('EMERGENCY_STATE_CHANGED');
}

export function resolveDemoEmergency(
  emergencyId,
  resolvedByUid,
  resolutionNote = 'Resolved by caretaker',
  resolvedByName = 'Rahul Sharma'
) {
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
        resolvedByName,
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
      resolvedByName,
      resolutionNote,
    };
    nextHistory.unshift(updatedRecord);
  }

  safeWriteJson(ACTIVE_EMERGENCY_KEY, null);
  safeWriteJson(HISTORY_KEY, nextHistory);
  broadcastChange('EMERGENCY_STATE_CHANGED');

  return updatedRecord;
}

// ============================================================================
// Demo Safe Journeys
// ============================================================================

export function getDemoJourneys() {
  const stored = safeReadJson(JOURNEYS_KEY, []);
  return Array.isArray(stored) ? stored : [];
}

export function subscribeDemoJourneys(callback) {
  getChannel();
  journeyListeners.add(callback);
  callback(getDemoJourneys());
  return () => {
    journeyListeners.delete(callback);
  };
}

export function createDemoJourney({
  destination,
  expectedArrivalDate,
  gracePeriodMinutes = 5,
  notifiedContactIds,
  notifiedContacts,
  location,
}) {
  const hasRealCoords =
    location &&
    typeof location.latitude === 'number' &&
    typeof location.longitude === 'number';

  const nowIso = new Date().toISOString();
  const journeyId = `demo-journey-${Date.now()}`;

  const journey = {
    id: journeyId,
    journeyId,
    womanId: DEMO_USERS.woman.uid,
    womanName: DEMO_USERS.woman.fullName,
    womanPhone: DEMO_USERS.woman.phone,
    destination: destination.trim(),
    expectedArrivalAt: expectedArrivalDate.toISOString(),
    gracePeriodMinutes: Number(gracePeriodMinutes) || 5,
    notifiedContactIds: notifiedContactIds?.length
      ? notifiedContactIds
      : [DEMO_USERS.caretaker.uid],
    notifiedContacts: notifiedContacts || [],
    status: 'ACTIVE',
    overdueAlertSent: false,
    overdueAlertAt: null,
    latitude: hasRealCoords ? location.latitude : DEMO_MANGALURU_COORDS.latitude,
    longitude: hasRealCoords ? location.longitude : DEMO_MANGALURU_COORDS.longitude,
    accuracy: hasRealCoords && typeof location.accuracy === 'number' ? location.accuracy : null,
    isDemoFallbackLocation: !hasRealCoords,
    locationUpdatedAt: nowIso,
    locationStatus: hasRealCoords ? 'available' : 'demo_fallback',
    locationError: hasRealCoords ? null : location?.error || null,
    startedAt: nowIso,
    completedAt: null,
    cancelledAt: null,
  };

  const journeys = getDemoJourneys();
  safeWriteJson(JOURNEYS_KEY, [journey, ...journeys].slice(0, 20));
  broadcastChange('JOURNEYS_STATE_CHANGED');
  return journey;
}

export function updateDemoJourney(journeyId, patch) {
  const journeys = getDemoJourneys().map((j) =>
    (j.journeyId || j.id) === journeyId ? { ...j, ...patch } : j
  );
  safeWriteJson(JOURNEYS_KEY, journeys);
  broadcastChange('JOURNEYS_STATE_CHANGED');
}

export function checkDemoOverdueJourneys() {
  const nowMs = Date.now();
  let changed = false;
  const journeys = getDemoJourneys().map((j) => {
    if (j.status === 'ACTIVE' && !j.overdueAlertSent) {
      const expectedMs = new Date(j.expectedArrivalAt).getTime();
      const graceMs = (Number(j.gracePeriodMinutes) || 5) * 60 * 1000;
      if (expectedMs && nowMs >= expectedMs + graceMs) {
        changed = true;
        return {
          ...j,
          status: 'OVERDUE',
          overdueAlertSent: true,
          overdueAlertAt: new Date().toISOString(),
        };
      }
    }
    return j;
  });

  if (changed) {
    safeWriteJson(JOURNEYS_KEY, journeys);
    broadcastChange('JOURNEYS_STATE_CHANGED');
  }
}
