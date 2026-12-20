import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Bell, CheckCircle2, Unlink, Volume2 } from 'lucide-react';
import Navbar from '../components/Navbar';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../hooks/useAuth';
import {
  disconnectPairingCallable,
  mapFunctionError,
  updateUserProfileFields,
} from '../firebase/firestore';
import { registerCaretakerPushNotifications } from '../firebase/messaging';
import { emergencyBuzzer } from '../utils/audio';

export default function Settings() {
  const { authUser, profile, partnerProfile, isDemoMode } = useAuth();
  const isWoman = profile?.role === 'woman';
  const isPaired = isWoman ? Boolean(profile?.caretakerId) : Boolean(profile?.womanId);
  const dashboardPath = isWoman ? '/woman/dashboard' : '/caretaker/dashboard';

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [error, setError] = useState('');

  const [showDisconnectDialog, setShowDisconnectDialog] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const [pushStatus, setPushStatus] = useState('');
  const [soundStatus, setSoundStatus] = useState('');

  async function handleSaveProfile(e) {
    e.preventDefault();
    setError('');
    setSaveMessage('');

    if (isDemoMode) {
      setSaveMessage('Demo profiles are read-only during demonstration mode.');
      return;
    }

    if (!fullName.trim()) {
      setError('Full name cannot be empty.');
      return;
    }
    if (!phone.trim() || phone.trim().length < 7) {
      setError('Please enter a valid phone number.');
      return;
    }

    setSaving(true);
    try {
      await updateUserProfileFields(authUser.uid, { fullName, phone });
      setSaveMessage('Profile updated.');
    } catch (err) {
      setError(err?.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDisconnect() {
    setError('');
    setDisconnecting(true);
    try {
      await disconnectPairingCallable();
      setShowDisconnectDialog(false);
      setSaveMessage('Connection removed.');
    } catch (err) {
      setError(mapFunctionError(err));
      setShowDisconnectDialog(false);
    } finally {
      setDisconnecting(false);
    }
  }

  async function handleEnableNotifications() {
    if (isDemoMode) {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        const perm = await Notification.requestPermission();
        setPushStatus(
          perm === 'granted'
            ? 'Browser notifications enabled for Demo Mode.'
            : 'Browser notification permission was not granted.'
        );
      } else {
        setPushStatus('Browser notifications are not supported here.');
      }
      return;
    }
    setPushStatus('Enabling notifications...');
    const res = await registerCaretakerPushNotifications(authUser.uid);
    if (res.token) {
      setPushStatus('Push notifications enabled and token saved.');
    } else {
      setPushStatus(res.reason || 'Push notifications could not be enabled.');
    }
  }

  async function handleEnableSound() {
    const res = await emergencyBuzzer.initAudio({ playConfirmationTone: true });
    if (res.ready) {
      setSoundStatus('Emergency sound is enabled and ready.');
    } else {
      setSoundStatus(res.error || 'Browser blocked audio.');
    }
  }

  return (
    <div className="min-h-screen bg-neutral-50">
      <Navbar />

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-neutral-900">Account Settings</h1>
          <Link
            to={dashboardPath}
            className="text-sm font-medium text-neutral-700 hover:text-neutral-900 hover:underline"
          >
            Back to Dashboard
          </Link>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {saveMessage && (
          <div className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{saveMessage}</span>
          </div>
        )}

        <section className="rounded-lg border border-neutral-200 bg-white p-6">
          <h2 className="text-base font-semibold text-neutral-900">Profile Details</h2>

          <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-neutral-600">Email</label>
                <input
                  type="text"
                  disabled
                  value={profile?.email || ''}
                  className="mt-1 block w-full rounded-md border border-neutral-200 bg-neutral-100 px-3 py-2 text-sm text-neutral-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600">
                  Account Role (Locked)
                </label>
                <input
                  type="text"
                  disabled
                  value={profile?.role || ''}
                  className="mt-1 block w-full rounded-md border border-neutral-200 bg-neutral-100 px-3 py-2 text-sm capitalize text-neutral-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="settings-name" className="block text-sm font-medium text-neutral-800">
                Full name
              </label>
              <input
                id="settings-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="settings-phone" className="block text-sm font-medium text-neutral-800">
                Phone number
              </label>
              <input
                id="settings-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </section>

        <section className="rounded-lg border border-neutral-200 bg-white p-6">
          <h2 className="text-base font-semibold text-neutral-900">Safety Connection</h2>
          {isPaired ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
              <div className="text-sm text-neutral-700">
                <p>
                  Connected {isWoman ? 'Caretaker' : 'Woman'}:{' '}
                  <strong className="text-neutral-900">
                    {partnerProfile?.fullName || 'Connected user'}
                  </strong>
                </p>
                {partnerProfile?.phone && (
                  <p className="text-xs text-neutral-600">Phone: {partnerProfile.phone}</p>
                )}
              </div>

              {!isDemoMode && (
                <button
                  type="button"
                  onClick={() => setShowDisconnectDialog(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  <span>Disconnect Pairing</span>
                </button>
              )}
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-neutral-600">No active pairing connection.</p>
              <Link
                to="/pair"
                className="rounded-md bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Pair Account
              </Link>
            </div>
          )}
        </section>

        {!isWoman && (
          <section className="rounded-lg border border-neutral-200 bg-white p-6">
            <h2 className="text-base font-semibold text-neutral-900">
              Alerts, Push Notifications &amp; Sound
            </h2>
            <p className="mt-1 text-xs text-neutral-600">
              FCM token status: {profile?.fcmToken ? 'Registered' : 'Not registered'}
            </p>

            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>Enable Push Notifications</span>
              </button>

              <button
                type="button"
                onClick={handleEnableSound}
                className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Enable Emergency Sound</span>
              </button>
            </div>

            {pushStatus && <p className="mt-3 text-xs text-neutral-700">{pushStatus}</p>}
            {soundStatus && <p className="mt-1 text-xs text-neutral-700">{soundStatus}</p>}
          </section>
        )}
      </main>

      <ConfirmDialog
        open={showDisconnectDialog}
        title="Disconnect pairing?"
        message="You will no longer be connected for SOS alerts until you pair again with a new 6-digit code. Disconnecting is blocked during an active emergency."
        confirmLabel="Disconnect"
        confirmVariant="danger"
        loading={disconnecting}
        onConfirm={handleDisconnect}
        onCancel={() => setShowDisconnectDialog(false)}
      />
    </div>
  );
}
