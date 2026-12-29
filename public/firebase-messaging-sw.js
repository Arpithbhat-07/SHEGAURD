/* global importScripts, firebase, clients */
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging-compat.js');

function getConfigFromLocation() {
  try {
    const params = new URL(self.location.href).searchParams;
    const apiKey = params.get('apiKey');
    const authDomain = params.get('authDomain');
    const projectId = params.get('projectId');
    const storageBucket = params.get('storageBucket');
    const messagingSenderId = params.get('messagingSenderId');
    const appId = params.get('appId');

    if (!apiKey || !projectId || !messagingSenderId || !appId) {
      return null;
    }

    return {
      apiKey,
      authDomain: authDomain || '',
      projectId,
      storageBucket: storageBucket || '',
      messagingSenderId,
      appId,
    };
  } catch {
    return null;
  }
}

const firebaseConfig = getConfigFromLocation();

if (firebaseConfig && !firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    const type = payload.data?.type || 'SOS_ALERT';
    const womanName = payload.data?.womanName || 'your connected contact';
    const emergencyId = payload.data?.emergencyId || payload.data?.journeyId || 'active';

    let title = payload.notification?.title || 'SHEGUARD – EMERGENCY ALERT';
    let body =
      payload.notification?.body ||
      `An emergency alert has been activated by ${womanName}.`;
    let tag = `sheguard-sos-${emergencyId}`;

    if (type === 'JOURNEY_OVERDUE') {
      title = payload.notification?.title || 'SHEGUARD – Safe Journey Overdue';
      body =
        payload.notification?.body ||
        `${womanName} has not confirmed safe arrival.`;
      tag = `sheguard-journey-${emergencyId}`;
    } else if (type === 'CONTACT_INVITE') {
      title = payload.notification?.title || 'SHEGUARD – New Emergency Contact Invitation';
      body = payload.notification?.body || 'You have a new emergency contact invitation.';
      tag = 'sheguard-contact-invite';
    }

    self.registration.showNotification(title, {
      body,
      tag,
      requireInteraction: type !== 'CONTACT_INVITE',
      renotify: true,
      data: {
        url: payload.data?.clickAction || '/caretaker/dashboard',
        emergencyId,
      },
    });
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = event.notification.data?.url || '/caretaker/dashboard';
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
