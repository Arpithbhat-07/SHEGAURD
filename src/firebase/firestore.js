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
    return 'Unable to reach SHEGUARD Cloud Functions. Verify your connection and ensure functions are deployed.';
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

export async function generatePairingCode() {
  assertFunctions();
  const callable = httpsCallable(functions, 'generatePairingCode');
  const response = await callable();
  return response.data;
}

export async function redeemPairingCode(code) {
  assertFunctions();
  const callable = httpsCallable(functions, 'redeemPairingCode');
  const response = await callable({ code: code.trim() });
  return response.data;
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

export async function createEmergency({ womanId, caretakerId, womanName, location }) {
  assertDb();

  // Prevent duplicate active SOS records for the same woman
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

  const hasCoords =
    location &&
    typeof location.latitude === 'number' &&
    typeof location.longitude === 'number';

  const payload = {
    emergencyId,
    womanId,
    caretakerId,
    womanName: womanName || 'Connected User',
    status: 'ACTIVE',
    latitude: hasCoords ? location.latitude : null,
    longitude: hasCoords ? location.longitude : null,
    accuracy: hasCoords && typeof location.accuracy === 'number' ? location.accuracy : null,
    locationUpdatedAt: hasCoords ? serverTimestamp() : null,
    locationStatus: location?.status || (hasCoords ? 'available' : 'unavailable'),
    locationError: location?.error || null,
    activatedAt: serverTimestamp(),
    resolvedAt: null,
    resolvedBy: null,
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

export async function resolveEmergency(emergencyId, caretakerUid) {
  assertDb();
  await updateDoc(doc(db, 'emergencies', emergencyId), {
    status: 'RESOLVED',
    resolvedAt: serverTimestamp(),
    resolvedBy: caretakerUid,
    resolutionNote: 'Resolved by caretaker',
  });
}

export function subscribeToActiveEmergency(uid, role, onData, onError) {
  assertDb();
  const field = role === 'woman' ? 'womanId' : 'caretakerId';
  const q = query(
    collection(db, 'emergencies'),
    where(field, '==', uid),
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

export function subscribeToEmergencyHistory(uid, role, onData, onError) {
  assertDb();
  const field = role === 'woman' ? 'womanId' : 'caretakerId';
  const q = query(
    collection(db, 'emergencies'),
    where(field, '==', uid),
    orderBy('activatedAt', 'desc'),
    limit(25)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}
