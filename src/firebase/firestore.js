import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions, isFirebaseConfigured } from './config';

function assertDb() {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firestore is not configured.');
  }
}

function assertFunctions() {
  if (!isFirebaseConfigured || !functions) {
    throw new Error('Cloud Functions are not configured.');
  }
}

export function mapFunctionError(error) {
  const rawMessage = error?.message || '';
  if (rawMessage.includes('Failed to fetch') || error?.code === 'functions/unavailable') {
    return 'Unable to reach SHEGUARD Cloud Functions. Verify your connection and ensure Cloud Functions are deployed.';
  }
  return rawMessage || 'Operation failed. Please try again.';
}

export function subscribeToUserProfile(uid, onData, onError) {
  assertDb();
  const userRef = doc(db, 'users', uid);
  return onSnapshot(
    userRef,
    (snapshot) => {
      onData(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function updateUserProfileFields(uid, { fullName, phone }) {
  assertDb();
  await updateDoc(doc(db, 'users', uid), {
    fullName: fullName.trim(),
    phone: phone.trim(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateUserPresence(uid, isOnline) {
  if (!isFirebaseConfigured || !db || !uid) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      isOnline,
      lastSeenAt: serverTimestamp(),
    });
  } catch {
    // Presence updates are best-effort
  }
}

// ============================================================================
// Pairing & Multiple Emergency Contacts
// ============================================================================

export async function generatePairingCode() {
  assertFunctions();
  const callable = httpsCallable(functions, 'generatePairingCode');
  const response = await callable();
  return response.data;
}

export async function redeemPairingCode(code, relationship = 'Trusted Caretaker') {
  assertFunctions();
  const callable = httpsCallable(functions, 'redeemPairingCode');
  const response = await callable({ code: code.trim(), relationship });
  return response.data;
}

export async function addEmergencyContactByEmail({
  email,
  contactName,
  relationship,
  notifyOnSos = true,
}) {
  assertFunctions();
  const callable = httpsCallable(functions, 'addEmergencyContactByEmail');
  const response = await callable({
    email: email.trim().toLowerCase(),
    contactName: contactName?.trim() || '',
    relationship: relationship?.trim() || 'Trusted Contact',
    notifyOnSos,
  });
  return response.data;
}

export async function respondContactInvitation(linkId, action) {
  assertFunctions();
  const callable = httpsCallable(functions, 'respondContactInvitation');
  const response = await callable({ linkId, action });
  return response.data;
}

export async function removeEmergencyContact(linkId) {
  assertFunctions();
  const callable = httpsCallable(functions, 'removeEmergencyContact');
  const response = await callable({ linkId });
  return response.data;
}

export async function updateEmergencyContact(linkId, { contactName, relationship, notifyOnSos }) {
  assertDb();
  const payload = {
    updatedAt: serverTimestamp(),
  };
  if (typeof contactName === 'string' && contactName.trim()) {
    payload.contactName = contactName.trim().slice(0, 80);
  }
  if (typeof relationship === 'string' && relationship.trim()) {
    payload.relationship = relationship.trim().slice(0, 40);
  }
  if (typeof notifyOnSos === 'boolean') {
    payload.notifyOnSos = notifyOnSos;
  }
  await updateDoc(doc(db, 'emergencyContacts', linkId), payload);
}

export function subscribeToEmergencyContacts(uid, role, onData, onError) {
  assertDb();
  const field = role === 'woman' ? 'womanId' : 'contactUid';
  const q = query(
    collection(db, 'emergencyContacts'),
    where(field, '==', uid),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function cancelEmergencyCallable(emergencyId) {
  assertFunctions();
  const callable = httpsCallable(functions, 'cancelEmergency');
  const response = await callable({ emergencyId });
  return response.data;
}

export async function disconnectPairingCallable() {
  assertFunctions();
  const callable = httpsCallable(functions, 'disconnectPairing');
  const response = await callable();
  return response.data;
}

// ============================================================================
// Emergencies (SOS, Location, Acknowledgements, Resolution, Reports)
// ============================================================================

export async function createEmergency({
  womanId,
  caretakerId,
  womanName,
  notifiedContactIds,
  notifiedContacts,
  location,
  triggerMethod = 'button',
}) {
  assertDb();

  const activeQuery = query(
    collection(db, 'emergencies'),
    where('womanId', '==', womanId),
    where('status', '==', 'ACTIVE'),
    limit(1)
  );
  const existing = await getDocs(activeQuery);
  if (!existing.empty) {
    const existingDoc = existing.docs[0];
    return { id: existingDoc.id, ...existingDoc.data(), alreadyActive: true };
  }

  const emergencyRef = doc(collection(db, 'emergencies'));
  const emergencyId = emergencyRef.id;

  const uniqueContactIds = Array.from(
    new Set((notifiedContactIds && notifiedContactIds.length ? notifiedContactIds : [caretakerId]).filter(Boolean))
  );
  const primaryCaretakerId = caretakerId || uniqueContactIds[0] || null;

  const hasCoords =
    location &&
    typeof location.latitude === 'number' &&
    typeof location.longitude === 'number';

  const payload = {
    emergencyId,
    womanId,
    caretakerId: primaryCaretakerId,
    notifiedContactIds: uniqueContactIds,
    notifiedContacts: Array.isArray(notifiedContacts) ? notifiedContacts : [],
    acknowledgements: {},
    womanName: womanName || 'Connected User',
    status: 'ACTIVE',
    triggerMethod,
    latitude: hasCoords ? location.latitude : null,
    longitude: hasCoords ? location.longitude : null,
    accuracy: hasCoords && typeof location.accuracy === 'number' ? location.accuracy : null,
    locationUpdatedAt: hasCoords ? serverTimestamp() : null,
    locationStatus: location?.status || (hasCoords ? 'available' : 'unavailable'),
    locationError: location?.error || null,
    activatedAt: serverTimestamp(),
    resolvedAt: null,
    resolvedBy: null,
    resolvedByName: null,
    resolutionNote: null,
  };

  await setDoc(emergencyRef, payload);
  return { id: emergencyId, ...payload, alreadyActive: false };
}

export async function updateEmergencyLocation(
  emergencyId,
  { latitude, longitude, accuracy, locationStatus, locationError }
) {
  assertDb();
  const updatePayload = {
    locationStatus: locationStatus || 'available',
    locationError: locationError || null,
  };

  if (typeof latitude === 'number' && typeof longitude === 'number') {
    updatePayload.latitude = latitude;
    updatePayload.longitude = longitude;
    updatePayload.accuracy = typeof accuracy === 'number' ? accuracy : null;
    updatePayload.locationUpdatedAt = serverTimestamp();
  }

  await updateDoc(doc(db, 'emergencies', emergencyId), updatePayload);
}

export async function acknowledgeEmergency(emergencyId, contactUid, contactName) {
  assertDb();
  await updateDoc(doc(db, 'emergencies', emergencyId), {
    [`acknowledgements.${contactUid}`]: {
      contactName: contactName || 'Emergency Contact',
      acknowledgedAt: serverTimestamp(),
    },
  });
}

export async function resolveEmergency(emergencyId, caretakerUid, caretakerName = 'Caretaker') {
  assertDb();
  await updateDoc(doc(db, 'emergencies', emergencyId), {
    status: 'RESOLVED',
    resolvedAt: serverTimestamp(),
    resolvedBy: caretakerUid,
    resolvedByName: caretakerName,
    resolutionNote: `Resolved by ${caretakerName}`,
  });
}

function sortByActivatedDesc(items) {
  return [...items].sort((a, b) => {
    const aMs = a.activatedAt?.toMillis ? a.activatedAt.toMillis() : new Date(a.activatedAt || 0).getTime();
    const bMs = b.activatedAt?.toMillis ? b.activatedAt.toMillis() : new Date(b.activatedAt || 0).getTime();
    return bMs - aMs;
  });
}

export function subscribeToActiveEmergency(uid, role, onData, onError) {
  assertDb();

  if (role === 'woman') {
    const q = query(
      collection(db, 'emergencies'),
      where('womanId', '==', uid),
      where('status', '==', 'ACTIVE'),
      limit(1)
    );

    return onSnapshot(
      q,
      (snapshot) => {
        if (snapshot.empty) {
          onData(null);
        } else {
          const docSnap = snapshot.docs[0];
          onData({ id: docSnap.id, ...docSnap.data() });
        }
      },
      (error) => {
        if (onError) onError(error);
      }
    );
  }

  // Caretaker: listen to emergencies where uid is in notifiedContactIds OR legacy caretakerId
  const mapById = new Map();
  let legacyItems = [];
  let contactItems = [];

  const emit = () => {
    mapById.clear();
    [...legacyItems, ...contactItems].forEach((item) => {
      mapById.set(item.id, item);
    });
    const merged = sortByActivatedDesc(Array.from(mapById.values()));
    onData(merged[0] || null);
  };

  const qNotified = query(
    collection(db, 'emergencies'),
    where('notifiedContactIds', 'array-contains', uid),
    where('status', '==', 'ACTIVE'),
    limit(5)
  );

  const qLegacy = query(
    collection(db, 'emergencies'),
    where('caretakerId', '==', uid),
    where('status', '==', 'ACTIVE'),
    limit(5)
  );

  const unsub1 = onSnapshot(
    qNotified,
    (snapshot) => {
      contactItems = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      emit();
    },
    (error) => {
      if (onError) onError(error);
    }
  );

  const unsub2 = onSnapshot(
    qLegacy,
    (snapshot) => {
      legacyItems = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      emit();
    },
    () => {
      // Ignore if legacy index/query has no results
    }
  );

  return () => {
    unsub1();
    unsub2();
  };
}

export function subscribeToEmergencyHistory(uid, role, onData, onError) {
  assertDb();

  if (role === 'woman') {
    const q = query(
      collection(db, 'emergencies'),
      where('womanId', '==', uid),
      orderBy('activatedAt', 'desc'),
      limit(100)
    );

    return onSnapshot(
      q,
      (snapshot) => {
        onData(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
      },
      (error) => {
        if (onError) onError(error);
      }
    );
  }

  let contactItems = [];
  let legacyItems = [];

  const emit = () => {
    const map = new Map();
    [...legacyItems, ...contactItems].forEach((item) => map.set(item.id, item));
    onData(sortByActivatedDesc(Array.from(map.values())));
  };

  const qNotified = query(
    collection(db, 'emergencies'),
    where('notifiedContactIds', 'array-contains', uid),
    orderBy('activatedAt', 'desc'),
    limit(100)
  );

  const qLegacy = query(
    collection(db, 'emergencies'),
    where('caretakerId', '==', uid),
    orderBy('activatedAt', 'desc'),
    limit(100)
  );

  const unsub1 = onSnapshot(
    qNotified,
    (snapshot) => {
      contactItems = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      emit();
    },
    (error) => {
      if (onError) onError(error);
    }
  );

  const unsub2 = onSnapshot(
    qLegacy,
    (snapshot) => {
      legacyItems = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      emit();
    },
    () => {}
  );

  return () => {
    unsub1();
    unsub2();
  };
}

// ============================================================================
// Safe Journey Mode
// ============================================================================

export async function createJourney({
  womanId,
  womanName,
  womanPhone,
  destination,
  expectedArrivalDate,
  gracePeriodMinutes = 5,
  notifiedContactIds,
  notifiedContacts,
  location,
}) {
  assertDb();

  const journeyRef = doc(collection(db, 'journeys'));
  const journeyId = journeyRef.id;

  const hasCoords =
    location &&
    typeof location.latitude === 'number' &&
    typeof location.longitude === 'number';

  const payload = {
    journeyId,
    womanId,
    womanName: womanName || 'Woman User',
    womanPhone: womanPhone || '',
    destination: destination.trim(),
    expectedArrivalAt: Timestamp.fromDate(expectedArrivalDate),
    gracePeriodMinutes: Number(gracePeriodMinutes) || 5,
    notifiedContactIds: Array.from(new Set(notifiedContactIds.filter(Boolean))),
    notifiedContacts: Array.isArray(notifiedContacts) ? notifiedContacts : [],
    status: 'ACTIVE',
    overdueAlertSent: false,
    overdueAlertAt: null,
    latitude: hasCoords ? location.latitude : null,
    longitude: hasCoords ? location.longitude : null,
    accuracy: hasCoords && typeof location.accuracy === 'number' ? location.accuracy : null,
    locationUpdatedAt: hasCoords ? serverTimestamp() : null,
    locationStatus: location?.status || (hasCoords ? 'available' : 'unavailable'),
    locationError: location?.error || null,
    startedAt: serverTimestamp(),
    completedAt: null,
    cancelledAt: null,
    updatedAt: serverTimestamp(),
  };

  await setDoc(journeyRef, payload);
  return { id: journeyId, ...payload };
}

export async function updateJourneyLocation(
  journeyId,
  { latitude, longitude, accuracy, locationStatus, locationError }
) {
  assertDb();
  const payload = {
    locationStatus: locationStatus || 'available',
    locationError: locationError || null,
    updatedAt: serverTimestamp(),
  };
  if (typeof latitude === 'number' && typeof longitude === 'number') {
    payload.latitude = latitude;
    payload.longitude = longitude;
    payload.accuracy = typeof accuracy === 'number' ? accuracy : null;
    payload.locationUpdatedAt = serverTimestamp();
  }
  await updateDoc(doc(db, 'journeys', journeyId), payload);
}

export async function extendJourneyArrival(journeyId, newExpectedArrivalDate) {
  assertDb();
  await updateDoc(doc(db, 'journeys', journeyId), {
    expectedArrivalAt: Timestamp.fromDate(newExpectedArrivalDate),
    status: 'ACTIVE',
    overdueAlertSent: false,
    overdueAlertAt: null,
    updatedAt: serverTimestamp(),
  });
}

export async function completeJourney(journeyId) {
  assertDb();
  await updateDoc(doc(db, 'journeys', journeyId), {
    status: 'COMPLETED',
    completedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function cancelJourney(journeyId) {
  assertDb();
  await updateDoc(doc(db, 'journeys', journeyId), {
    status: 'CANCELLED',
    cancelledAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export function subscribeToActiveJourneys(uid, role, onData, onError) {
  assertDb();
  const q =
    role === 'woman'
      ? query(
          collection(db, 'journeys'),
          where('womanId', '==', uid),
          where('status', 'in', ['ACTIVE', 'OVERDUE'])
        )
      : query(
          collection(db, 'journeys'),
          where('notifiedContactIds', 'array-contains', uid),
          where('status', 'in', ['ACTIVE', 'OVERDUE'])
        );

  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export function subscribeToJourneyHistory(uid, role, onData, onError) {
  assertDb();
  const q =
    role === 'woman'
      ? query(
          collection(db, 'journeys'),
          where('womanId', '==', uid),
          orderBy('startedAt', 'desc'),
          limit(20)
        )
      : query(
          collection(db, 'journeys'),
          where('notifiedContactIds', 'array-contains', uid),
          orderBy('startedAt', 'desc'),
          limit(20)
        );

  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}
