import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Globe,
  Mic,
  Moon,
  Sun,
  Unlink,
  Users,
  Volume2,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../hooks/useAuth';
import { usePreferences } from '../hooks/usePreferences';
import { isSpeechRecognitionSupported } from '../hooks/useVoiceSOS';
import {
  disconnectPairingCallable,
  mapFunctionError,
  updateUserProfileFields,
} from '../firebase/firestore';
import { registerCaretakerPushNotifications } from '../firebase/messaging';
import { emergencyBuzzer } from '../utils/audio';

export default function Settings() {
  const { authUser, profile, partnerProfile, connectedContacts, isDemoMode } = useAuth();
  const {
    theme,
    language,
    voiceSosEnabled,
    voiceTriggerPhrase,
    t,
    updatePreferences,
  } = usePreferences();

  const isWoman = profile?.role === 'woman';
  const isPaired =
    connectedContacts.length > 0 ||
    (isWoman ? Boolean(profile?.caretakerId) : Boolean(profile?.womanId));
  const dashboardPath = isWoman ? '/woman/dashboard' : '/caretaker/dashboard';

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [phraseDraft, setPhraseDraft] = useState(voiceTriggerPhrase);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [error, setError] = useState('');

  const [showDisconnectDialog, setShowDisconnectDialog] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const [pushStatus, setPushStatus] = useState('');
  const [soundStatus, setSoundStatus] = useState('');
  const [voiceFeedback, setVoiceFeedback] = useState('');

  useEffect(() => {
    if (profile?.fullName) setFullName(profile.fullName);
    if (profile?.phone) setPhone(profile.phone);
  }, [profile?.fullName, profile?.phone]);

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

  async function handleToggleVoiceSos(nextEnabled) {
    setVoiceFeedback('');
    if (nextEnabled) {
      if (!isSpeechRecognitionSupported()) {
        setVoiceFeedback(t('voiceSosUnsupported'));
        return;
      }
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream.getTracks().forEach((track) => track.stop());
        } catch {
          setVoiceFeedback(t('voiceSosDenied'));
          return;
        }
      }
    }

    await updatePreferences(
      {
        voiceSosEnabled: nextEnabled,
        voiceTriggerPhrase: phraseDraft.trim() || 'help me sheguard',
      },
      authUser?.uid,
      isDemoMode
    );
    setVoiceFeedback(
      nextEnabled
        ? 'Voice-Activated SOS enabled on the Woman Dashboard.'
        : 'Voice-Activated SOS disabled.'
    );
  }

  async function handleSaveVoicePhrase(e) {
    e.preventDefault();
    const cleaned = phraseDraft.trim();
    if (!cleaned) return;
    await updatePreferences(
      { voiceTriggerPhrase: cleaned },
      authUser?.uid,
      isDemoMode
    );
    setVoiceFeedback(`Trigger phrase updated to "${cleaned}".`);
  }

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <Navbar />

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
            {t('settingsTitle')}
          </h1>
          <Link
            to={dashboardPath}
            className="text-sm font-medium text-neutral-700 hover:text-neutral-900 hover:underline dark:text-neutral-300"
          >
            {t('backToDashboard')}
          </Link>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {saveMessage && (
          <div className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800 dark:border-green-800 dark:bg-green-950/50 dark:text-green-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{saveMessage}</span>
          </div>
        )}

        {/* Appearance & Language */}
        <section className="rounded-lg border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            {t('appearanceAndLanguage')}
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                {t('themeLabel')}
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => updatePreferences({ theme: 'light' }, authUser?.uid, isDemoMode)}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border px-3 text-xs font-semibold ${
                    theme === 'light'
                      ? 'border-neutral-900 bg-neutral-900 text-white'
                      : 'border-neutral-300 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
                  }`}
                >
                  <Sun className="h-4 w-4" />
                  <span>{t('lightMode')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => updatePreferences({ theme: 'dark' }, authUser?.uid, isDemoMode)}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border px-3 text-xs font-semibold ${
                    theme === 'dark'
                      ? 'border-neutral-100 bg-neutral-100 text-neutral-900'
                      : 'border-neutral-300 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
                  }`}
                >
                  <Moon className="h-4 w-4" />
                  <span>{t('darkMode')}</span>
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-language"
                className="flex items-center gap-1 text-xs font-medium text-neutral-600 dark:text-neutral-400"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>{t('languageLabel')}</span>
              </label>
              <select
                id="settings-language"
                value={language}
                onChange={(e) =>
                  updatePreferences({ language: e.target.value }, authUser?.uid, isDemoMode)
                }
                className="mt-1.5 block min-h-[42px] w-full rounded-md border border-neutral-300 bg-white px-3 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
              >
                <option value="en">{t('englishLang')}</option>
                <option value="kn">{t('kannadaLang')}</option>
              </select>
            </div>
          </div>
        </section>

        {/* Profile Details */}
        <section className="rounded-lg border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            {t('profileDetails')}
          </h2>

          <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  {t('emailLabel')}
                </label>
                <input
                  type="text"
                  disabled
                  value={profile?.email || ''}
                  className="mt-1 block min-h-[42px] w-full rounded-md border border-neutral-200 bg-neutral-100 px-3 py-2 text-sm text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Account Role (Locked)
                </label>
                <input
                  type="text"
                  disabled
                  value={profile?.role || ''}
                  className="mt-1 block min-h-[42px] w-full rounded-md border border-neutral-200 bg-neutral-100 px-3 py-2 text-sm capitalize text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-name"
                className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
              >
                {t('fullNameLabel')}
              </label>
              <input
                id="settings-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
              />
            </div>

            <div>
              <label
                htmlFor="settings-phone"
                className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
              >
                {t('phoneLabel')}
              </label>
              <input
                id="settings-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900"
            >
              {saving ? t('saving') : t('saveChanges')}
            </button>
          </form>
        </section>

        {/* Emergency Contacts Management */}
        <section className="rounded-lg border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            Safety Connections
          </h2>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm text-neutral-700 dark:text-neutral-300">
              {isPaired ? (
                <p>
                  Connected {isWoman ? 'contacts' : 'accounts'}:{' '}
                  <strong className="text-neutral-900 dark:text-neutral-100">
                    {connectedContacts.length > 0
                      ? connectedContacts
                          .map((c) => (isWoman ? c.contactName : c.womanName))
                          .join(', ')
                      : partnerProfile?.fullName || 'Connected user'}
                  </strong>
                </p>
              ) : (
                <p>No active emergency contact connection.</p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {isWoman && (
                <Link
                  to="/contacts"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>{t('manageContacts')}</span>
                </Link>
              )}

              {!isDemoMode && profile?.caretakerId && (
                <button
                  type="button"
                  onClick={() => setShowDisconnectDialog(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-neutral-800 dark:text-red-400"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  <span>Disconnect Primary</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Woman Voice-Activated SOS Settings */}
        {isWoman && (
          <section className="rounded-lg border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
            <h2 className="flex items-center gap-2 text-base font-semibold text-neutral-900 dark:text-neutral-100">
              <Mic className="h-4 w-4 text-red-600" />
              <span>{t('voiceSettingsTitle')}</span>
            </h2>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
              {t('voiceSosBgDisclosure')}
            </p>

            <div className="mt-4 space-y-4">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm font-medium text-neutral-900 dark:text-neutral-100">
                <input
                  type="checkbox"
                  checked={voiceSosEnabled}
                  onChange={(e) => handleToggleVoiceSos(e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-300 text-red-600"
                />
                <span>{t('enableVoiceSos')}</span>
              </label>

              <form onSubmit={handleSaveVoicePhrase} className="flex flex-wrap items-end gap-2.5">
                <div className="min-w-[220px] flex-1">
                  <label
                    htmlFor="voice-phrase"
                    className="block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                  >
                    {t('voicePhraseLabel')}
                  </label>
                  <input
                    id="voice-phrase"
                    type="text"
                    value={phraseDraft}
                    onChange={(e) => setPhraseDraft(e.target.value)}
                    className="mt-1 block min-h-[42px] w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-md border border-neutral-300 bg-white px-4 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                >
                  {t('saveContact')}
                </button>
              </form>

              {voiceFeedback && (
                <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  {voiceFeedback}
                </p>
              )}
            </div>
          </section>
        )}

        {/* Caretaker Notifications & Sound */}
        {!isWoman && (
          <section className="rounded-lg border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Alerts, Push Notifications &amp; Sound
            </h2>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
              FCM token status: {profile?.fcmToken ? 'Registered' : 'Not registered'}
            </p>

            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>{t('enableNotifications')}</span>
              </button>

              <button
                type="button"
                onClick={handleEnableSound}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>{t('enableSound')}</span>
              </button>
            </div>

            {pushStatus && (
              <p className="mt-3 text-xs text-neutral-700 dark:text-neutral-300">{pushStatus}</p>
            )}
            {soundStatus && (
              <p className="mt-1 text-xs text-neutral-700 dark:text-neutral-300">{soundStatus}</p>
            )}
          </section>
        )}
      </main>

      <ConfirmDialog
        open={showDisconnectDialog}
        title="Disconnect pairing?"
        message="You will no longer be connected for SOS alerts until you pair again. Disconnecting is blocked during an active emergency."
        confirmLabel="Disconnect"
        confirmVariant="danger"
        loading={disconnecting}
        onConfirm={handleDisconnect}
        onCancel={() => setShowDisconnectDialog(false)}
      />
    </div>
  );
}
