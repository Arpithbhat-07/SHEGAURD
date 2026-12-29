import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { arrayUnion, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { app, db, firebaseConfig, isFirebaseConfigured, vapidKey } from './config';

function buildServiceWorkerUrl() {
  const params = new URLSearchParams({
    apiKey: firebaseConfig.apiKey,
    authDomain: firebaseConfig.authDomain,
    projectId: firebaseConfig.projectId,
    storageBucket: firebaseConfig.storageBucket,
    messagingSenderId: firebaseConfig.messagingSenderId,
    appId: firebaseConfig.appId,
  });
  return `/firebase-messaging-sw.js?${params.toString()}`;
}

export async function registerCaretakerPushNotifications(uid) {
  if (!isFirebaseConfigured || !app || !db || !uid) {
    return { supported: false, reason: 'Firebase is not configured.' };
  }

  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return { supported: false, reason: 'This browser does not support push notifications.' };
  }

  const messagingSupported = await isSupported().catch(() => false);
  if (!messagingSupported) {
    return { supported: false, reason: 'Firebase Cloud Messaging is not supported in this browser.' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      supported: true,
      permission,
      token: null,
      reason: 'Notification permission was denied.',
    };
  }

  if (!vapidKey) {
    return {
      supported: true,
      permission,
      token: null,
      reason: 'Missing VITE_FIREBASE_VAPID_KEY environment variable for web push.',
    };
  }

  try {
    const swRegistration = await navigator.serviceWorker.register(buildServiceWorkerUrl(), {
      scope: '/',
    });

    await navigator.serviceWorker.ready;

    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swRegistration,
    });

    if (!token) {
      return {
        supported: true,
        permission,
        token: null,
        reason: 'Could not retrieve an FCM registration token.',
      };
    }

    await updateDoc(doc(db, 'users', uid), {
      fcmToken: token,
      fcmTokens: arrayUnion(token),
      fcmTokenUpdatedAt: serverTimestamp(),
    });

    return {
      supported: true,
      permission,
      token,
      reason: null,
    };
  } catch (error) {
    return {
      supported: true,
      permission,
      token: null,
      reason: error?.message || 'Failed to register push notifications.',
    };
  }
}

export async function subscribeToForegroundPushMessages(callback) {
  if (!isFirebaseConfigured || !app) {
    return () => {};
  }
  const supported = await isSupported().catch(() => false);
  if (!supported) {
    return () => {};
  }
  const messaging = getMessaging(app);
  return onMessage(messaging, callback);
}
