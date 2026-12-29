# SHEGUARD — Cross-Device Women's Safety & Emergency Response Platform

> **Your safety. Your connection. Your peace of mind.**

SHEGUARD is a cross-device women's safety platform built with React, Vite, Tailwind CSS, Leaflet/OpenStreetMap, Web Audio API, Web Speech API, jsPDF, and Firebase (Authentication, Cloud Firestore, Cloud Functions v2, and Cloud Messaging).

---

## Features Implemented

1. **Cross-Device Firebase Live Mode (Default when configured) & Demo Mode Fallback**
   - Firebase Authentication, Firestore real-time `onSnapshot` listeners, Cloud Functions v2, and multi-device FCM push notifications (`fcmTokens` array + invalid-token cleanup).
   - Clear **Live Mode** / **Demo Mode** status badge in the header and login views, plus offline detection banner.
   - Automatic Demo Mode fallback when Firebase environment variables are missing (for local single-browser testing only).
2. **Multiple Emergency Contacts (`/contacts` & `/pair`)**
   - Add trusted caretakers by **registered email address** (`addEmergencyContactByEmail` Cloud Function) or **6-digit pairing code** (`generatePairingCode` / `redeemPairingCode`).
   - Accept/decline pending invitations on the Caretaker Dashboard, edit contact name/relationship, select which contacts receive SOS alerts (`notifyOnSos`), and remove contacts.
   - Authorised contacts can **Acknowledge** an active SOS (`acknowledgements`) and **Resolve** the emergency.
3. **Safe Journey Mode (`/journey`)**
   - Woman starts a journey with destination, expected arrival time, configurable grace period (`5–30 min`), and selected emergency contacts.
   - Live countdown, progress bar, **I Have Arrived Safely**, **Extend Arrival Time**, and **Cancel Journey**.
   - Scheduled Cloud Function (`checkOverdueJourneys`, every 1 minute) atomically marks overdue journeys and sends FCM push notifications without duplicate alerts.
4. **Nearby Emergency Services (`/nearby`)**
   - Uses actual GPS coordinates and OpenStreetMap Overpass API to list nearby **Police Stations**, **Hospitals**, and **Emergency Medical Facilities** on an interactive Leaflet map with Google Maps directions and real `tel:` call links when listed in OSM.
5. **Voice-Activated SOS (Optional in `/settings`)**
   - Disabled by default; requests microphone permission only when explicitly enabled.
   - Configurable trigger phrase with a 5-second confirmation countdown (and Cancel button) to reduce false triggers, plus clear disclosure of foreground browser speech limitations.
6. **Emergency Incident Reports (`/reports`)**
   - Chronological incident history with date and status filters, detailed incident modal (location, notified contacts, acknowledgements, resolution details), and **CSV** / **PDF** export.
7. **Accessibility, Dark Mode & Bilingual UI (English / ಕನ್ನಡ)**
   - Persistent Light/Dark theme and English/Kannada language switcher in Navbar and Settings, mobile-first drawer navigation, and `>= 40–44px` accessible touch targets.

---

## Project Structure

```text
├── functions/
│   ├── index.js                 # Pairing, contacts, SOS push, overdue Safe Journey scheduler
│   └── package.json
├── public/
│   └── firebase-messaging-sw.js # FCM background service worker
├── src/
│   ├── components/              # Buzzer, ConfirmDialog, EmergencyAlert, LiveMap, Logo, Navbar, ProtectedRoute, SOSButton
│   ├── demo/                    # demoStore.js (local fallback when Firebase env is absent)
│   ├── firebase/                # config.js, auth.js, firestore.js, messaging.js
│   ├── hooks/                   # useAuth.jsx, useEmergency.js, useJourneys.js, useLocationTracking.js, usePreferences.jsx, useVoiceSOS.js
│   ├── i18n/                    # translations.js (English & Kannada)
│   ├── pages/                   # Landing, Login, Register, Pairing, WomanDashboard, CaretakerDashboard, EmergencyContacts, SafeJourney, NearbyServices, IncidentReports, Settings
│   ├── utils/                   # audio.js, formatters.js, nearbyServices.js, notifications.js, reportExport.js
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
├── tests/sheguard.test.js
├── firestore.rules
├── firestore.indexes.json
├── firebase.json
├── vercel.json
└── .env.example
```

---

## Firebase & Deployment Steps

1. **Environment Variables (`.env` / Vercel):**
   Set all 7 keys from `.env.example`:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_FIREBASE_VAPID_KEY` (required for Web Push / FCM notifications)
2. **Firebase Authentication:** Enable **Email/Password** and add your Vercel domain under **Authentication → Settings → Authorized domains**.
3. **Firebase Blaze Plan:** Required for Cloud Functions v2 (`onCall`, `onDocumentCreated`, `onSchedule` `checkOverdueJourneys`).
4. **Deploy Firestore Rules, Indexes & Cloud Functions:**
   ```bash
   cd functions && npm install && cd ..
   firebase deploy --only firestore:rules,firestore:indexes,functions
   ```
5. **Deploy Frontend to Vercel:**
   ```bash
   npm run build
   vercel --prod
   ```

---

## Two-Phone Cross-Device Testing Guide

1. **Phone 1 (Woman):** Open the deployed HTTPS site, ensure the **Live Mode** badge is shown, register a **Woman** account (`/register`), and verify redirect to `/contacts`.
2. **Phone 2 (Caretaker):** Register a **Caretaker** account (`/register`), then open `/caretaker/dashboard`, click **Enable Sound** and **Enable Notifications**.
3. **Connect Accounts:**
   - Either on Phone 1 (`/contacts`), enter Phone 2's registered email and send invitation → on Phone 2 (`/caretaker/dashboard`), click **Accept** under Pending Invitations.
   - Or on Phone 1 (`/pair`), generate a 6-digit pairing code → on Phone 2 (`/pair`), enter the 6-digit code.
4. **Cross-Device SOS & Acknowledgement:**
   - On Phone 1 (`/woman/dashboard`), press and hold **SOS – EMERGENCY** for 2 seconds.
   - Verify Phone 2 immediately displays **EMERGENCY ALERT RECEIVED**, plays the Web Audio buzzer, receives a browser/FCM notification, and plots Phone 1's GPS location on the Leaflet map.
   - Tap **Acknowledge Alert** on Phone 2 and verify Phone 1 displays the acknowledgement in real time.
5. **Resolution & Incident Reports:**
   - On Phone 2, tap **RESOLVE EMERGENCY** and confirm. Verify the buzzer stops and Phone 1 returns to the normal dashboard with a resolved confirmation banner.
   - Open `/reports` on either phone to inspect the incident details and export CSV / PDF.
6. **Safe Journey Mode:**
   - On Phone 1 (`/journey`), start a journey with a short expected arrival time and grace period; verify Phone 2 sees the active journey and receives an overdue alert if unconfirmed past the grace period.
7. **Location Denial, Voice SOS, Kannada & Dark Mode:**
   - Deny location permission and verify SOS still sends cleanly while `/nearby` displays the location-denied prompt.
   - In `/settings`, switch to **Dark Mode**, **ಕನ್ನಡ (Kannada)**, and optionally enable **Voice-Activated SOS**.
