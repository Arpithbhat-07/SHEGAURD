import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase/config';
import { translate } from '../i18n/translations';

const PREFS_STORAGE_KEY = 'sheguard_preferences_v1';

const DEFAULT_PREFERENCES = {
  theme: 'light',
  language: 'en',
  voiceSosEnabled: false,
  voiceTriggerPhrase: 'help me sheguard',
};

function readStoredPreferences() {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw);
    return {
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      language: parsed.language === 'kn' ? 'kn' : 'en',
      voiceSosEnabled: Boolean(parsed.voiceSosEnabled),
      voiceTriggerPhrase:
        typeof parsed.voiceTriggerPhrase === 'string' && parsed.voiceTriggerPhrase.trim()
          ? parsed.voiceTriggerPhrase.trim()
          : DEFAULT_PREFERENCES.voiceTriggerPhrase,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

const PreferencesContext = createContext(null);

export function PreferencesProvider({ children }) {
  const [preferences, setPreferences] = useState(readStoredPreferences);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', preferences.theme === 'dark');
      document.documentElement.lang = preferences.language === 'kn' ? 'kn' : 'en';
    }
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage quota issues
    }
  }, [preferences]);

  const updatePreferences = useCallback(async (patch, uid = null, isDemo = false) => {
    let nextPrefs;
    setPreferences((prev) => {
      nextPrefs = { ...prev, ...patch };
      return nextPrefs;
    });

    if (uid && !isDemo && isFirebaseConfigured && db) {
      try {
        await updateDoc(doc(db, 'users', uid), {
          preferences: nextPrefs,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Local persistence still applies if offline
      }
    }
  }, []);

  const syncFromProfile = useCallback((profilePrefs) => {
    if (!profilePrefs || typeof profilePrefs !== 'object') return;
    setPreferences((prev) => ({
      theme: profilePrefs.theme === 'dark' || profilePrefs.theme === 'light'
        ? profilePrefs.theme
        : prev.theme,
      language: profilePrefs.language === 'kn' || profilePrefs.language === 'en'
        ? profilePrefs.language
        : prev.language,
      voiceSosEnabled:
        typeof profilePrefs.voiceSosEnabled === 'boolean'
          ? profilePrefs.voiceSosEnabled
          : prev.voiceSosEnabled,
      voiceTriggerPhrase:
        typeof profilePrefs.voiceTriggerPhrase === 'string' &&
        profilePrefs.voiceTriggerPhrase.trim()
          ? profilePrefs.voiceTriggerPhrase.trim()
          : prev.voiceTriggerPhrase,
    }));
  }, []);

  const t = useCallback(
    (key, vars) => translate(preferences.language, key, vars),
    [preferences.language]
  );

  return (
    <PreferencesContext.Provider
      value={{
        ...preferences,
        t,
        updatePreferences,
        syncFromProfile,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used within PreferencesProvider');
  }
  return ctx;
}
