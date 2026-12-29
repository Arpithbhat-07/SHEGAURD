const crypto = require('node:crypto');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const logger = require('firebase-functions/logger');

initializeApp();

const db = getFirestore();
const PAIRING_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_CONTACTS_PER_WOMAN = 10;

function hashCode(code) {
  return crypto.createHash('sha256').update(code).digest('hex');
}

function generateSixDigitCode() {
  return crypto.randomInt(100000, 1000000).toString();
}

function collectTokensForUser(userData) {
  const tokens = new Set();
  if (typeof userData?.fcmToken === 'string' && userData.fcmToken.trim()) {
    tokens.add(userData.fcmToken.trim());
  }
  if (Array.isArray(userData?.fcmTokens)) {
    userData.fcmTokens.forEach((t) => {
      if (typeof t === 'string' && t.trim()) {
        tokens.add(t.trim());
      }
    });
  }
  return Array.from(tokens);
}

/**
 * Sends FCM notifications to every registered device token of the given contact UIDs
 * and removes invalid/expired tokens from their user profiles.
 */
async function sendPushToContacts(contactUids, payloadBuilder) {
  const uniqueUids = Array.from(new Set((contactUids || []).filter(Boolean)));
  if (uniqueUids.length === 0) {
    return { sentCount: 0, failedCount: 0, noTokenCount: 0 };
  }

  let sentCount = 0;
  let failedCount = 0;
  let noTokenCount = 0;

  await Promise.all(
    uniqueUids.map(async (contactUid) => {
      const userRef = db.collection('users').doc(contactUid);
      const snap = await userRef.get();
      if (!snap.exists) return;

      const userData = snap.data();
      const tokens = collectTokensForUser(userData);
      if (tokens.length === 0) {
        noTokenCount += 1;
        return;
      }

      const invalidTokens = [];
      await Promise.all(
        tokens.map(async (token) => {
          try {
            const msg = payloadBuilder(token);
            await getMessaging().send(msg);
            sentCount += 1;
          } catch (error) {
            failedCount += 1;
            const code = error?.code || '';
            logger.warn('FCM send failed for token', { contactUid, code, error: error.message });
            if (
              code === 'messaging/registration-token-not-registered' ||
              code === 'messaging/invalid-registration-token'
            ) {
              invalidTokens.push(token);
            }
          }
        })
      );

      if (invalidTokens.length > 0) {
        const remaining = tokens.filter((t) => !invalidTokens.includes(t));
        await userRef.update({
          fcmToken: remaining[0] || null,
          fcmTokens: remaining,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    })
  );

  return { sentCount, failedCount, noTokenCount };
}

/**
 * Callable Cloud Function: generatePairingCode
 * Allows a woman account to generate a single-use 6-digit pairing code valid for 10 minutes.
 * Supports adding multiple caretakers (up to MAX_CONTACTS_PER_WOMAN).
 * Only the SHA-256 hash is stored in Firestore.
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

  const contactsSnap = await db
    .collection('emergencyContacts')
    .where('womanId', '==', uid)
    .get();
  if (contactsSnap.size >= MAX_CONTACTS_PER_WOMAN) {
    throw new HttpsError(
      'failed-precondition',
      `You can connect up to ${MAX_CONTACTS_PER_WOMAN} emergency contacts.`
    );
  }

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
      const existingCodeDoc = await tx.get(codeRef);
      if (existingCodeDoc.exists) return false;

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

  return { code: generatedCode, expiresAt: expiresAtMs };
});

/**
 * Callable Cloud Function: redeemPairingCode
 * Allows a caretaker account to redeem a valid, unexpired, unused 6-digit pairing code.
 * Creates an emergencyContacts link (CONNECTED) and keeps primary caretakerId/womanId synced.
 */
exports.redeemPairingCode = onCall({ cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'You must be signed in to connect an account.');
  }

  const rawCode = typeof request.data?.code === 'string' ? request.data.code.trim() : '';
  if (!/^\d{6}$/.test(rawCode)) {
    throw new HttpsError('invalid-argument', 'Please enter a valid 6-digit pairing code.');
  }

  const relationship =
    typeof request.data?.relationship === 'string' && request.data.relationship.trim()
      ? request.data.relationship.trim().slice(0, 40)
      : 'Trusted Caretaker';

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

    const linkId = `${womanUid}_${caretakerUid}`;
    const linkRef = db.collection('emergencyContacts').doc(linkId);
    const linkSnap = await tx.get(linkRef);

    tx.update(codeRef, {
      used: true,
      usedAt: FieldValue.serverTimestamp(),
      usedBy: caretakerUid,
    });

    const linkPayload = {
      linkId,
      womanId: womanUid,
      womanName: womanData.fullName || 'Woman User',
      womanPhone: womanData.phone || '',
      contactUid: caretakerUid,
      contactName: caretakerData.fullName || 'Caretaker',
      contactEmail: caretakerData.email || '',
      contactPhone: caretakerData.phone || '',
      relationship,
      notifyOnSos: true,
      status: 'CONNECTED',
      connectedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (linkSnap.exists) {
      tx.update(linkRef, linkPayload);
    } else {
      tx.set(linkRef, {
        ...linkPayload,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    if (!womanData.caretakerId) {
      tx.update(womanRef, {
        caretakerId: caretakerUid,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    if (!caretakerData.womanId) {
      tx.update(caretakerRef, {
        womanId: womanUid,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    return {
      womanId: womanUid,
      womanName: womanData.fullName || 'Connected User',
    };
  });

  return { success: true, ...result };
});

/**
 * Callable Cloud Function: addEmergencyContactByEmail
 * Woman adds a registered caretaker by email address. Creates a PENDING invitation
 * in emergencyContacts until the caretaker accepts it on their dashboard.
 */
exports.addEmergencyContactByEmail = onCall({ cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'You must be signed in.');
  }

  const womanUid = request.auth.uid;
  const email = typeof request.data?.email === 'string' ? request.data.email.trim().toLowerCase() : '';
  const relationship =
    typeof request.data?.relationship === 'string' && request.data.relationship.trim()
      ? request.data.relationship.trim().slice(0, 40)
      : 'Trusted Contact';
  const customName =
    typeof request.data?.contactName === 'string' ? request.data.contactName.trim().slice(0, 80) : '';
  const notifyOnSos = request.data?.notifyOnSos !== false;

  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    throw new HttpsError('invalid-argument', 'Please provide a valid email address.');
  }

  const womanRef = db.collection('users').doc(womanUid);
  const womanSnap = await womanRef.get();
  if (!womanSnap.exists || womanSnap.data().role !== 'woman') {
    throw new HttpsError('permission-denied', 'Only woman accounts can add emergency contacts.');
  }
  const womanData = womanSnap.data();

  const existingContacts = await db
    .collection('emergencyContacts')
    .where('womanId', '==', womanUid)
    .get();
  if (existingContacts.size >= MAX_CONTACTS_PER_WOMAN) {
    throw new HttpsError(
      'failed-precondition',
      `You can connect up to ${MAX_CONTACTS_PER_WOMAN} emergency contacts.`
    );
  }

  let targetAuthUser;
  try {
    targetAuthUser = await getAuth().getUserByEmail(email);
  } catch {
    throw new HttpsError(
      'not-found',
      'No registered SHEGUARD account found for that email address.'
    );
  }

  const contactUid = targetAuthUser.uid;
  if (contactUid === womanUid) {
    throw new HttpsError('invalid-argument', 'You cannot add your own account as an emergency contact.');
  }

  const contactSnap = await db.collection('users').doc(contactUid).get();
  if (!contactSnap.exists) {
    throw new HttpsError('not-found', 'The target user profile does not exist.');
  }
  const contactData = contactSnap.data();
  if (contactData.role !== 'caretaker') {
    throw new HttpsError(
      'failed-precondition',
      'Only registered Caretaker accounts can be added as emergency contacts.'
    );
  }

  const linkId = `${womanUid}_${contactUid}`;
  const linkRef = db.collection('emergencyContacts').doc(linkId);
  const existingLink = await linkRef.get();
  if (existingLink.exists) {
    const existingStatus = existingLink.data().status;
    throw new HttpsError(
      'already-exists',
      existingStatus === 'CONNECTED'
        ? 'This caretaker is already connected.'
        : 'An invitation has already been sent to this caretaker.'
    );
  }

  await linkRef.set({
    linkId,
    womanId: womanUid,
    womanName: womanData.fullName || 'Woman User',
    womanPhone: womanData.phone || '',
    contactUid,
    contactName: customName || contactData.fullName || 'Caretaker',
    contactEmail: contactData.email || email,
    contactPhone: contactData.phone || '',
    relationship,
    notifyOnSos,
    status: 'PENDING',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  // Notify caretaker via push if they have a token registered
  await sendPushToContacts([contactUid], (token) => ({
    token,
    notification: {
      title: 'SHEGUARD – New Emergency Contact Invitation',
      body: `${womanData.fullName || 'A user'} invited you to be an emergency contact.`,
    },
    data: {
      type: 'CONTACT_INVITE',
      clickAction: '/caretaker/dashboard',
    },
  }));

  return {
    success: true,
    linkId,
    status: 'PENDING',
    contactName: customName || contactData.fullName || email,
  };
});

/**
 * Callable Cloud Function: respondContactInvitation
 * Allows an invited caretaker to accept or decline a PENDING emergency contact invitation.
 */
exports.respondContactInvitation = onCall({ cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'You must be signed in.');
  }

  const uid = request.auth.uid;
  const linkId = typeof request.data?.linkId === 'string' ? request.data.linkId.trim() : '';
  const action = request.data?.action;

  if (!linkId || (action !== 'accept' && action !== 'decline')) {
    throw new HttpsError('invalid-argument', 'Valid linkId and action (accept or decline) required.');
  }

  const linkRef = db.collection('emergencyContacts').doc(linkId);
  await db.runTransaction(async (tx) => {
    const linkSnap = await tx.get(linkRef);
    if (!linkSnap.exists) {
      throw new HttpsError('not-found', 'Invitation not found.');
    }

    const linkData = linkSnap.data();
    if (linkData.contactUid !== uid) {
      throw new HttpsError('permission-denied', 'You can only respond to your own invitations.');
    }

    if (action === 'decline') {
      tx.delete(linkRef);
      return;
    }

    const womanRef = db.collection('users').doc(linkData.womanId);
    const caretakerRef = db.collection('users').doc(uid);
    const [womanSnap, caretakerSnap] = await Promise.all([tx.get(womanRef), tx.get(caretakerRef)]);

    tx.update(linkRef, {
      status: 'CONNECTED',
      connectedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (womanSnap.exists && !womanSnap.data().caretakerId) {
      tx.update(womanRef, {
        caretakerId: uid,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    if (caretakerSnap.exists && !caretakerSnap.data().womanId) {
      tx.update(caretakerRef, {
        womanId: linkData.womanId,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
  });

  return { success: true };
});

/**
 * Callable Cloud Function: removeEmergencyContact
 * Removes an emergency contact link when no SOS involving that woman is active,
 * and updates primary caretakerId/womanId fallbacks cleanly.
 */
exports.removeEmergencyContact = onCall({ cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'You must be signed in.');
  }

  const uid = request.auth.uid;
  const linkId = typeof request.data?.linkId === 'string' ? request.data.linkId.trim() : '';
  if (!linkId) {
    throw new HttpsError('invalid-argument', 'Contact linkId is required.');
  }

  const linkRef = db.collection('emergencyContacts').doc(linkId);
  const linkSnap = await linkRef.get();
  if (!linkSnap.exists) {
    throw new HttpsError('not-found', 'Contact connection not found.');
  }

  const linkData = linkSnap.data();
  if (linkData.womanId !== uid && linkData.contactUid !== uid) {
    throw new HttpsError('permission-denied', 'Not authorised to remove this contact.');
  }

  const activeEmergencies = await db
    .collection('emergencies')
    .where('womanId', '==', linkData.womanId)
    .where('status', '==', 'ACTIVE')
    .limit(1)
    .get();
  if (!activeEmergencies.empty) {
    throw new HttpsError(
      'failed-precondition',
      'Cannot remove an emergency contact while an SOS emergency is active.'
    );
  }

  await linkRef.delete();

  // Refresh legacy primary caretakerId/womanId pointers
  const [womanSnap, caretakerSnap, remainingForWoman, remainingForCaretaker] = await Promise.all([
    db.collection('users').doc(linkData.womanId).get(),
    db.collection('users').doc(linkData.contactUid).get(),
    db
      .collection('emergencyContacts')
      .where('womanId', '==', linkData.womanId)
      .where('status', '==', 'CONNECTED')
      .limit(1)
      .get(),
    db
      .collection('emergencyContacts')
      .where('contactUid', '==', linkData.contactUid)
      .where('status', '==', 'CONNECTED')
      .limit(1)
      .get(),
  ]);

  if (womanSnap.exists && womanSnap.data().caretakerId === linkData.contactUid) {
    const nextCaretakerId = remainingForWoman.empty
      ? null
      : remainingForWoman.docs[0].data().contactUid;
    await womanSnap.ref.update({
      caretakerId: nextCaretakerId,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  if (caretakerSnap.exists && caretakerSnap.data().womanId === linkData.womanId) {
    const nextWomanId = remainingForCaretaker.empty
      ? null
      : remainingForCaretaker.docs[0].data().womanId;
    await caretakerSnap.ref.update({
      womanId: nextWomanId,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  return { success: true };
});

/**
 * Callable Cloud Function: cancelEmergency
 * Allows the woman who activated an SOS to cancel it explicitly after confirmation.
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
      resolvedByName: data.womanName || 'Woman User',
      resolutionNote: 'Cancelled by woman',
    });
  });

  return { success: true };
});

/**
 * Callable Cloud Function: disconnectPairing
 * Backward-compatible helper that removes the primary caretaker connection when no SOS is active.
 */
exports.disconnectPairing = onCall({ cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'You must be signed in.');
  }

  const uid = request.auth.uid;
  const userRef = db.collection('users').doc(uid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    throw new HttpsError('not-found', 'User profile not found.');
  }

  const userData = userSnap.data();
  const partnerId = userData.role === 'woman' ? userData.caretakerId : userData.womanId;
  if (!partnerId) {
    throw new HttpsError('failed-precondition', 'No active connection found.');
  }

  const womanId = userData.role === 'woman' ? uid : partnerId;
  const contactUid = userData.role === 'woman' ? partnerId : uid;

  const activeEmergencies = await db
    .collection('emergencies')
    .where('womanId', '==', womanId)
    .where('status', '==', 'ACTIVE')
    .limit(1)
    .get();
  if (!activeEmergencies.empty) {
    throw new HttpsError(
      'failed-precondition',
      'Cannot disconnect while an SOS emergency is active.'
    );
  }

  const linkRef = db.collection('emergencyContacts').doc(`${womanId}_${contactUid}`);
  const partnerRef = db.collection('users').doc(partnerId);

  await db.runTransaction(async (tx) => {
    const [partnerSnap, linkSnap] = await Promise.all([tx.get(partnerRef), tx.get(linkRef)]);

    if (linkSnap.exists) {
      tx.delete(linkRef);
    }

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
 * Sends FCM push notifications to all connected, selected emergency contacts
 * when a new ACTIVE emergency is created. Deduplicates and cleans expired tokens.
 */
exports.sendSosNotification = onDocumentCreated('emergencies/{emergencyId}', async (event) => {
  const snapshot = event.data;
  if (!snapshot) return;

  const emergencyId = event.params.emergencyId;
  const emergency = snapshot.data();

  if (!emergency || emergency.status !== 'ACTIVE' || emergency.fcmNotificationSent) {
    return;
  }

  const candidateIds = Array.isArray(emergency.notifiedContactIds)
    ? emergency.notifiedContactIds
    : emergency.caretakerId
      ? [emergency.caretakerId]
      : [];

  // Validate against emergencyContacts or legacy caretakerId on server
  const verifiedIds = [];
  const womanSnap = await db.collection('users').doc(emergency.womanId).get();
  const legacyCaretakerId = womanSnap.exists ? womanSnap.data().caretakerId : null;

  for (const contactUid of candidateIds) {
    if (contactUid === legacyCaretakerId) {
      verifiedIds.push(contactUid);
      continue;
    }
    const linkSnap = await db
      .collection('emergencyContacts')
      .doc(`${emergency.womanId}_${contactUid}`)
      .get();
    if (linkSnap.exists && linkSnap.data().status === 'CONNECTED') {
      verifiedIds.push(contactUid);
    }
  }

  if (verifiedIds.length === 0) {
    logger.warn('Emergency created with no verified emergency contacts', { emergencyId });
    return;
  }

  const womanName = emergency.womanName || 'Your connected user';
  const title = 'SHEGUARD – EMERGENCY ALERT';
  const body = `An emergency alert has been activated by ${womanName}.`;

  const stats = await sendPushToContacts(verifiedIds, (token) => ({
    token,
    notification: { title, body },
    data: {
      type: 'SOS_ALERT',
      emergencyId: String(emergencyId),
      womanId: String(emergency.womanId || ''),
      womanName: String(womanName),
      clickAction: '/caretaker/dashboard',
    },
    webpush: {
      headers: { Urgency: 'high' },
      notification: {
        title,
        body,
        tag: `sheguard-sos-${emergencyId}`,
        requireInteraction: true,
        renotify: true,
      },
      fcmOptions: { link: '/caretaker/dashboard' },
    },
  }));

  await snapshot.ref.update({
    fcmNotificationSent: stats.sentCount > 0,
    fcmStatus: stats.sentCount > 0 ? 'sent' : stats.noTokenCount > 0 ? 'no_token' : 'send_failed',
    fcmSentCount: stats.sentCount,
  });
});

/**
 * Scheduled Cloud Function: checkOverdueJourneys
 * Runs every minute to detect active Safe Journeys whose expectedArrivalAt + gracePeriodMinutes
 * has elapsed without arrival confirmation, marks them OVERDUE atomically, and notifies contacts.
 */
exports.checkOverdueJourneys = onSchedule('every 1 minutes', async () => {
  const nowMs = Date.now();
  const activeSnap = await db
    .collection('journeys')
    .where('status', '==', 'ACTIVE')
    .where('overdueAlertSent', '==', false)
    .limit(100)
    .get();

  if (activeSnap.empty) return;

  for (const docSnap of activeSnap.docs) {
    const data = docSnap.data();
    const expectedMs = data.expectedArrivalAt?.toMillis ? data.expectedArrivalAt.toMillis() : 0;
    const graceMin = typeof data.gracePeriodMinutes === 'number' ? data.gracePeriodMinutes : 5;
    const deadlineMs = expectedMs + graceMin * 60 * 1000;

    if (!expectedMs || nowMs < deadlineMs) {
      continue;
    }

    const markedOverdue = await db.runTransaction(async (tx) => {
      const fresh = await tx.get(docSnap.ref);
      if (!fresh.exists) return false;
      const freshData = fresh.data();
      if (freshData.status !== 'ACTIVE' || freshData.overdueAlertSent) {
        return false;
      }

      tx.update(docSnap.ref, {
        status: 'OVERDUE',
        overdueAlertSent: true,
        overdueAlertAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return true;
    });

    if (!markedOverdue) continue;

    const womanName = data.womanName || 'Connected user';
    const destination = data.destination || 'their destination';
    const contacts = Array.isArray(data.notifiedContactIds) ? data.notifiedContactIds : [];

    await sendPushToContacts(contacts, (token) => ({
      token,
      notification: {
        title: 'SHEGUARD – Safe Journey Overdue',
        body: `${womanName} has not confirmed safe arrival at ${destination}.`,
      },
      data: {
        type: 'JOURNEY_OVERDUE',
        journeyId: String(docSnap.id),
        womanId: String(data.womanId || ''),
        womanName: String(womanName),
        clickAction: '/caretaker/dashboard',
      },
      webpush: {
        headers: { Urgency: 'high' },
        notification: {
          title: 'SHEGUARD – Safe Journey Overdue',
          body: `${womanName} has not confirmed safe arrival at ${destination}.`,
          tag: `sheguard-journey-${docSnap.id}`,
          requireInteraction: true,
        },
        fcmOptions: { link: '/caretaker/dashboard' },
      },
    }));

    logger.info('Marked overdue journey and notified contacts', {
      journeyId: docSnap.id,
      womanId: data.womanId,
    });
  }
});
