# SHEGUARD — Women's Safety & Emergency Response Platform

> **Your safety. Your connection. Your peace of mind.**

SHEGUARD is a real-time women's safety and emergency response web application built with React, Vite, Tailwind CSS, Leaflet/OpenStreetMap, and Firebase (Authentication, Cloud Firestore, Cloud Functions, and Cloud Messaging).

---

## Features

- **Role-Based Accounts:** Permanent `woman` and `caretaker` roles protected by Firebase Auth and Firestore Security Rules.
- **Cryptographic 6-Digit Pairing:** One-time pairing codes generated via Cloud Functions (`crypto.randomInt`), stored only as SHA-256 hashes, valid for 10 minutes, and redeemed atomically via Firestore transactions.
- **Press-and-Hold SOS (2s):** Prevents accidental emergency activation; functions even if GPS permission is denied.
- **Real-Time GPS Tracking:** Continuous `navigator.geolocation.watchPosition()` updates throttled (~5s / meaningful movement) to Firestore and plotted live on an OpenStreetMap Leaflet map with accuracy radius and a Google Maps deep link.
- **Emergency Buzzer (Web Audio API):** Loud dual-tone alarm without external audio files, explicit user audio unlock, autoplay-block warning, and caretaker-side mute/stop control.
- **Foreground & Background Notifications:** Browser Notifications API + Firebase Cloud Messaging (FCM) via Cloud Functions and `public/firebase-messaging-sw.js`.
- **Emergency Resolution & History:** Connected caretaker resolves active emergencies with confirmation, stopping the buzzer and location tracking immediately and logging the event in Emergency History.

---

## Project Structure

```text
├── functions/
│   ├── index.js                 # Callable pairing/cancel/disconnect + FCM SOS trigger
│   └── package.json
├── public/
│   └── firebase-messaging-sw.js # FCM background service worker
├── src/
│   ├── components/
│   │   ├── Buzzer.jsx
│   │   ├── ConfirmDialog.jsx
│   │   ├── EmergencyAlert.jsx
│   │   ├── LiveMap.jsx
│   │   ├── Logo.jsx
│   │   ├── Navbar.jsx
│   │   ├── ProtectedRoute.jsx
│   │   └── SOSButton.jsx
│   ├── firebase/
│   │   ├── auth.js
│   │   ├── config.js
│   │   ├── firestore.js
│   │   └── messaging.js
│   ├── hooks/
│   │   ├── useAuth.jsx
│   │   ├── useEmergency.js
│   │   └── useLocationTracking.js
│   ├── pages/
│   │   ├── CaretakerDashboard.jsx
│   │   ├── Landing.jsx
│   │   ├── Login.jsx
│   │   ├── Pairing.jsx
│   │   ├── Register.jsx
│   │   ├── Settings.jsx
│   │   └── WomanDashboard.jsx
│   ├── utils/
│   │   ├── audio.js
│   │   ├── formatters.js
│   │   └── notifications.js
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
├── .env.example
├── firebase.json
├── firestore.indexes.json
├── firestore.rules
└── vercel.json
```

---

## Firebase Setup Instructions

### 1. Create a Firebase Project
1. Go to the [Firebase Console](https://console.firebase.google.com/).
2. Click **Add project**, enter a project name (e.g., `sheguard-prod`), and finish creating the project.

### 2. Register a Web Application
1. In **Project Overview**, click the **Web (`</>`)** icon to add a web app.
2. Register the app name (e.g., `sheguard-web`) and copy the `firebaseConfig` values (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).

### 3. Enable Email/Password Authentication
1. In the Firebase Console, open **Build → Authentication → Get started**.
2. Go to **Sign-in method**, select **Email/Password**, enable it, and click **Save**.

### 4. Create a Firestore Database
1. Open **Build → Firestore Database → Create database**.
2. Choose **Start in production mode** (we will deploy `firestore.rules` in step 9) and pick your preferred region.

### 5. Enable Firebase Cloud Functions
1. Upgrade the Firebase project to the **Blaze (pay-as-you-go)** plan, which is required for Cloud Functions v2 and outbound/FCM triggers.
2. Install the Firebase CLI globally if needed:
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
3. Associate this repository with your Firebase project:
   ```bash
   firebase use --add
   ```

### 6. Configure Firebase Cloud Messaging (FCM)
1. Open **Project Settings → Cloud Messaging** in the Firebase Console.
2. Ensure **Firebase Cloud Messaging API (V1)** is enabled.

### 7. Generate a Web Push Certificate (VAPID Key)
1. In **Project Settings → Cloud Messaging → Web configuration**, click **Generate key pair** under **Web Push certificates**.
2. Copy the generated public key into `VITE_FIREBASE_VAPID_KEY`.

### 8. Configure Environment Variables & Service Worker
1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in every `VITE_FIREBASE_*` value in `.env` (never commit `.env` or any service-account JSON keys to Git).
3. `public/firebase-messaging-sw.js` is automatically registered by `src/firebase/messaging.js` with your runtime config query parameters—no hardcoded Firebase keys are needed inside `public/`.

### 9. Deploy Firestore Security Rules & Indexes
```bash
firebase deploy --only firestore:rules,firestore:indexes
```

### 10. Deploy Cloud Functions
```bash
cd functions
npm install
cd ..
firebase deploy --only functions
```

---

## Local Development

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (e.g., `http://localhost:5173`).

> **Note:** Browser Geolocation and Web Push / Service Workers work on `http://localhost` during local development and require **HTTPS** in production.

Run unit tests and production build check:
```bash
npm test
npm run build
```

---

## Deployment Instructions

### Backend (Firebase)
Deploy Firestore rules, indexes, and Cloud Functions:
```bash
firebase deploy --only firestore,functions
```

### Frontend (Vercel)
1. Push this repository to GitHub (confirm `.env` is ignored by `.gitignore`).
2. Import the repository in [Vercel](https://vercel.com/).
3. Framework preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`.
4. Add all 7 environment variables from `.env.example` in **Vercel Project Settings → Environment Variables**.
5. Deploy. `vercel.json` handles SPA route rewrites (`/login`, `/woman/dashboard`, `/caretaker/dashboard`, etc.) and no-cache headers for `/firebase-messaging-sw.js`.
6. After deploying, add your Vercel domain (e.g., `your-app.vercel.app`) to **Firebase Console → Authentication → Settings → Authorized domains**.

---

## End-to-End Testing Checklist (Both Roles)

1. **Woman Registration:** Open `/register`, create an account with role **Woman**. Verify redirect to `/pair`.
2. **Caretaker Registration:** Open an Incognito window (or second browser/device), go to `/register`, create an account with role **Caretaker**. Verify redirect to `/pair`.
3. **Pairing:**
   - On the Woman window, click **Generate Pairing Code** and copy the 6-digit code.
   - On the Caretaker window, enter the 6-digit code and click **Connect**.
   - Verify both accounts immediately show connected status and can navigate to their dashboards.
4. **Role Isolation:** Verify Woman cannot open `/caretaker/dashboard` and Caretaker cannot open `/woman/dashboard`.
5. **Caretaker Arming:** On `/caretaker/dashboard`, click **Enable Emergency Sound** (listen for confirmation tone) and **Enable Notifications** (accept browser prompt).
6. **SOS Activation:** On `/woman/dashboard`, press and hold **SOS – EMERGENCY** for 2 seconds and allow location permission.
7. **Real-Time Alert & Tracking:**
   - Verify Caretaker immediately sees the red **EMERGENCY ALERT RECEIVED** panel, hears the repeating Web Audio buzzer, receives a browser notification, and sees the woman's GPS location centered on the OpenStreetMap Leaflet map.
   - Move the woman's device (or update location) and verify coordinates/timestamp update in real time.
8. **Background Push Verification:** Close or background the caretaker tab, trigger a new SOS, and verify the FCM background notification arrives and opens `/caretaker/dashboard` on click.
9. **Resolution:** On Caretaker dashboard, click **RESOLVE EMERGENCY** and confirm. Verify:
   - Buzzer stops immediately.
   - Woman's dashboard transitions out of the active SOS screen and displays resolution confirmation.
   - Location `watchPosition` stops.
   - The incident appears in **Emergency History** with status `RESOLVED`.
