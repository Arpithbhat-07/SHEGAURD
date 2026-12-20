const crypto = require('node:crypto');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const logger = require('firebase-functions/logger');

initializeApp();

const db = getFirestore();
const PAIRING_TTL_MS = 10 * 60 * 1000; // 10 minutes

function hashCode(code) {
  return crypto.createHash('sha256').update(code).digest('hex');
}

function generateSixDigitCode() {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Callable Cloud Function: generatePairingCode
 * Only an unpaired woman can generate a single-use 6-digit pairing code valid for 10 minutes.
 * Only the SHA-256 hash of the code is persisted in Firestore.
 */
exports.generatePairingCode = onCall({ cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'You must be signed in to generate a pairing code.');
  }

  const uid = request.auth.uid;
  const userRef = db.collection('users').doc(uid);

  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    throw new HttpsError('not-found', 'User profile not found.');
  }

  const userData = userSnap.data();
  if (userData.role !== 'woman') {
    throw new HttpsError('permission-denied', 'Only woman accounts can generate pairing codes.');
  }

  if (userData.caretakerId) {
    throw new HttpsError(
      'failed-precondition',
      'Your account is already connected to a caretaker.'
    );
  }

  // Invalidate any previous unused codes created by this woman
  const existingSnap = await db
    .collection('pairingCodes')
    .where('womanId', '==', uid)
    .where('used', '==', false)
    .get();

  const expiresAtMs = Date.now() + PAIRING_TTL_MS;
  const expiresAt = Timestamp.fromMillis(expiresAtMs);

  let generatedCode = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateSixDigitCode();
    const codeHash = hashCode(candidate);
    const codeRef = db.collection('pairingCodes').doc(codeHash);

    const created = await db.runTransaction(async (tx) => {
      const freshUser = await tx.get(userRef);
      if (!freshUser.exists || freshUser.data().caretakerId) {
        throw new HttpsError(
          'failed-precondition',
          'Your account is already connected to a caretaker.'
        );
      }

      const existingCodeDoc = await tx.get(codeRef);
      if (existingCodeDoc.exists) {
        return false;
      }

      existingSnap.docs.forEach((docSnap) => {
        tx.update(docSnap.ref, {
          used: true,
          invalidatedAt: FieldValue.serverTimestamp(),
        });
      });

      tx.set(codeRef, {
        womanId: uid,
        expiresAt,
        used: false,
        createdAt: FieldValue.serverTimestamp(),
      });

      return true;
    });

    if (created) {
      generatedCode = candidate;
      break;
    }
  }

  if (!generatedCode) {
    throw new HttpsError('internal', 'Unable to generate a unique pairing code. Please try again.');
  }

  return {
    code: generatedCode,
    expiresAt: expiresAtMs,
  };
});

/**
 * Callable Cloud Function: redeemPairingCode
 * Only an unpaired caretaker can redeem a valid, unexpired, unused 6-digit pairing code.
 * Updates both user profiles atomically in a Firestore transaction.
 */
exports.redeemPairingCode = onCall({ cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'You must be signed in to connect an account.');
  }

  const rawCode = typeof request.data?.code === 'string' ? request.data.code.trim() : '';
  if (!/^\d{6}$/.test(rawCode)) {
    throw new HttpsError('invalid-argument', 'Please enter a valid 6-digit pairing code.');
  }

  const caretakerUid = request.auth.uid;
  const codeHash = hashCode(rawCode);
  const codeRef = db.collection('pairingCodes').doc(codeHash);
  const caretakerRef = db.collection('users').doc(caretakerUid);

  const result = await db.runTransaction(async (tx) => {
    const caretakerSnap = await tx.get(caretakerRef);
    if (!caretakerSnap.exists) {
      throw new HttpsError('not-found', 'Caretaker profile not found.');
    }

    const caretakerData = caretakerSnap.data();
    if (caretakerData.role !== 'caretaker') {
      throw new HttpsError('permission-denied', 'Only caretaker accounts can redeem pairing codes.');
    }

    if (caretakerData.womanId) {
      throw new HttpsError(
        'failed-precondition',
        'Your caretaker account is already connected to a woman.'
      );
    }

    const codeSnap = await tx.get(codeRef);
    if (!codeSnap.exists) {
      throw new HttpsError('not-found', 'Invalid pairing code. Please check and try again.');
    }

    const codeData = codeSnap.data();
    if (codeData.used) {
      throw new HttpsError('failed-precondition', 'This pairing code has already been used.');
    }

    if (!codeData.expiresAt || codeData.expiresAt.toMillis() <= Date.now()) {
      throw new HttpsError('deadline-exceeded', 'This pairing code has expired. Request a new code.');
    }

    const womanUid = codeData.womanId;
    if (!womanUid || womanUid === caretakerUid) {
      throw new HttpsError('failed-precondition', 'Invalid pairing code target.');
    }

    const womanRef = db.collection('users').doc(womanUid);
    const womanSnap = await tx.get(womanRef);
    if (!womanSnap.exists) {
      throw new HttpsError('not-found', 'The woman account for this code no longer exists.');
    }

    const womanData = womanSnap.data();
    if (womanData.role !== 'woman') {
      throw new HttpsError('failed-precondition', 'Target account is not a woman profile.');
    }

    if (womanData.caretakerId) {
      throw new HttpsError(
        'failed-precondition',
        'This woman account is already connected to a caretaker.'
      );
    }

    tx.update(codeRef, {
      used: true,
      usedAt: FieldValue.serverTimestamp(),
      usedBy: caretakerUid,
    });

    tx.update(womanRef, {
      caretakerId: caretakerUid,
      updatedAt: FieldValue.serverTimestamp(),
    });

    tx.update(caretakerRef, {
      womanId: womanUid,
      updatedAt: FieldValue.serverTimestamp(),
    });

    return {
      womanId: womanUid,
      womanName: womanData.fullName || 'Connected User',
    };
  });

  return {
    success: true,
    ...result,
  };
});

/**
 * Callable Cloud Function: cancelEmergency
 * Allows the woman who activated an SOS to cancel it explicitly after confirmation.
 * Caretaker resolution via Firestore client rules remains the primary resolution path.
 */
exports.cancelEmergency = onCall({ cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'You must be signed in.');
  }

  const emergencyId = typeof request.data?.emergencyId === 'string' ? request.data.emergencyId.trim() : '';
  if (!emergencyId) {
    throw new HttpsError('invalid-argument', 'Emergency ID is required.');
  }

  const uid = request.auth.uid;
  const emergencyRef = db.collection('emergencies').doc(emergencyId);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(emergencyRef);
    if (!snap.exists) {
      throw new HttpsError('not-found', 'Emergency record not found.');
    }

    const data = snap.data();
    if (data.womanId !== uid) {
      throw new HttpsError('permission-denied', 'You can only cancel your own emergency.');
    }

    if (data.status !== 'ACTIVE') {
      throw new HttpsError('failed-precondition', 'This emergency is already resolved.');
    }

    tx.update(emergencyRef, {
      status: 'RESOLVED',
      resolvedAt: FieldValue.serverTimestamp(),
      resolvedBy: uid,
      resolutionNote: 'Cancelled by woman',
    });
  });

  return { success: true };
});

/**
 * Callable Cloud Function: disconnectPairing
 * Safely removes the pairing link between woman and caretaker when no emergency is active.
 */
exports.disconnectPairing = onCall({ cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'You must be signed in.');
  }

  const uid = request.auth.uid;
  const userRef = db.collection('users').doc(uid);

  await db.runTransaction(async (tx) => {
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) {
      throw new HttpsError('not-found', 'User profile not found.');
    }

    const userData = userSnap.data();
    const partnerId = userData.role === 'woman' ? userData.caretakerId : userData.womanId;
    if (!partnerId) {
      throw new HttpsError('failed-precondition', 'No active connection found.');
    }

    const womanId = userData.role === 'woman' ? uid : partnerId;
    const activeEmergencies = await tx.get(
      db.collection('emergencies').where('womanId', '==', womanId).where('status', '==', 'ACTIVE').limit(1)
    );

    if (!activeEmergencies.empty) {
      throw new HttpsError(
        'failed-precondition',
        'Cannot disconnect while an SOS emergency is active.'
      );
    }

    const partnerRef = db.collection('users').doc(partnerId);
    const partnerSnap = await tx.get(partnerRef);

    if (userData.role === 'woman') {
      tx.update(userRef, { caretakerId: null, updatedAt: FieldValue.serverTimestamp() });
      if (partnerSnap.exists && partnerSnap.data().womanId === uid) {
        tx.update(partnerRef, { womanId: null, updatedAt: FieldValue.serverTimestamp() });
      }
    } else {
      tx.update(userRef, { womanId: null, updatedAt: FieldValue.serverTimestamp() });
      if (partnerSnap.exists && partnerSnap.data().caretakerId === uid) {
        tx.update(partnerRef, { caretakerId: null, updatedAt: FieldValue.serverTimestamp() });
      }
    }
  });

  return { success: true };
});

/**
 * Firestore Trigger: sendSosNotification
 * Sends a single FCM push notification to the connected caretaker when a new ACTIVE emergency is created.
 * Cleans up invalid or expired FCM tokens automatically.
 */
exports.sendSosNotification = onDocumentCreated('emergencies/{emergencyId}', async (event) => {
  const snapshot = event.data;
  if (!snapshot) {
    return;
  }

  const emergencyId = event.params.emergencyId;
  const emergency = snapshot.data();

  if (!emergency || emergency.status !== 'ACTIVE' || emergency.fcmNotificationSent) {
    return;
  }

  const caretakerId = emergency.caretakerId;
  if (!caretakerId) {
    logger.warn('Emergency created without caretakerId', { emergencyId });
    return;
  }

  const caretakerRef = db.collection('users').doc(caretakerId);
  const caretakerSnap = await caretakerRef.get();

  if (!caretakerSnap.exists) {
    logger.warn('Caretaker profile missing for emergency', { emergencyId, caretakerId });
    return;
  }

  const caretakerData = caretakerSnap.data();
  const fcmToken = caretakerData.fcmToken;

  if (!fcmToken) {
    logger.info('Caretaker has no FCM token registered', { emergencyId, caretakerId });
    await snapshot.ref.update({
      fcmNotificationSent: false,
      fcmStatus: 'no_token',
    });
    return;
  }

  const womanName = emergency.womanName || 'Your connected user';
  const title = 'SHEGUARD – EMERGENCY ALERT';
  const body = `An emergency alert has been activated by ${womanName}.`;

  const message = {
    token: fcmToken,
    notification: {
      title,
      body,
    },
    data: {
      type: 'SOS_ALERT',
      emergencyId: String(emergencyId),
      womanId: String(emergency.womanId || ''),
      womanName: String(womanName),
      clickAction: '/caretaker/dashboard',
    },
    webpush: {
      headers: {
        Urgency: 'high',
      },
      notification: {
        title,
        body,
        tag: `sheguard-sos-${emergencyId}`,
        requireInteraction: true,
        renotify: true,
      },
      fcmOptions: {
        link: '/caretaker/dashboard',
      },
    },
  };

  try {
    const messageId = await getMessaging().send(message);
    await snapshot.ref.update({
      fcmNotificationSent: true,
      fcmMessageId: messageId,
      fcmStatus: 'sent',
    });
    logger.info('SOS FCM notification sent', { emergencyId, caretakerId, messageId });
  } catch (error) {
    const code = error?.code || '';
    logger.error('Failed to send SOS FCM notification', { emergencyId, caretakerId, code, error: error.message });

    if (
      code === 'messaging/registration-token-not-registered' ||
      code === 'messaging/invalid-registration-token'
    ) {
      await caretakerRef.update({
        fcmToken: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    await snapshot.ref.update({
      fcmNotificationSent: false,
      fcmStatus: code || 'send_failed',
    });
  }
});
