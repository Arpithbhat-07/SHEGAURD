import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../firebase/config';
import {
  subscribeToEmergencyContacts,
  subscribeToUserProfile,
  updateUserPresence,
} from '../firebase/firestore';
import {
  DEMO_USERS,
  getDemoSessionRole,
  loginDemoUser,
  logoutDemoUser,
  subscribeDemoAuth,
  subscribeDemoContacts,
} from '../demo/demoStore';
import { usePreferences } from './usePreferences';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { syncFromProfile } = usePreferences();

  const [demoRole, setDemoRole] = useState(() => getDemoSessionRole());
  const [authUser, setAuthUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [partnerProfile, setPartnerProfile] = useState(null);
  const [emergencyContacts, setEmergencyContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const isDemoMode = !isFirebaseConfigured || Boolean(demoRole);

  // Browser online/offline status listener
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const unsubDemo = subscribeDemoAuth((role) => {
      setDemoRole(role);
    });
    return () => unsubDemo();
  }, []);

  useEffect(() => {
    if (isDemoMode) {
      if (!demoRole) {
        setAuthUser(null);
        setProfile(null);
        setPartnerProfile(null);
        setEmergencyContacts([]);
        setLoading(false);
        return undefined;
      }
      const demoUser = DEMO_USERS[demoRole];
      const demoPartner = demoRole === 'woman' ? DEMO_USERS.caretaker : DEMO_USERS.woman;
      setAuthUser({ uid: demoUser.uid, email: demoUser.email, displayName: demoUser.fullName });
      setProfile(demoUser);
      setPartnerProfile(demoPartner);
      setError(null);
      setLoading(false);

      const unsubDemoContacts = subscribeDemoContacts((contacts) => {
        setEmergencyContacts(contacts);
      });
      return () => unsubDemoContacts();
    }

    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return undefined;
    }

    let unsubProfile = null;
    let unsubContacts = null;

    const unsubAuth = onAuthStateChanged(
      auth,
      (user) => {
        if (unsubProfile) {
          unsubProfile();
          unsubProfile = null;
        }
        if (unsubContacts) {
          unsubContacts();
          unsubContacts = null;
        }

        setAuthUser(user);
        setError(null);

        if (!user) {
          setProfile(null);
          setPartnerProfile(null);
          setEmergencyContacts([]);
          setLoading(false);
          return;
        }

        setLoading(true);
        unsubProfile = subscribeToUserProfile(
          user.uid,
          (userProfile) => {
            setProfile(userProfile);
            if (userProfile?.preferences) {
              syncFromProfile(userProfile.preferences);
            }
            setLoading(false);

            if (userProfile?.role && !unsubContacts) {
              unsubContacts = subscribeToEmergencyContacts(
                user.uid,
                userProfile.role,
                (contacts) => setEmergencyContacts(contacts),
                () => setEmergencyContacts([])
              );
            }
          },
          (err) => {
            setError(err?.message || 'Unable to load user profile.');
            setLoading(false);
          }
        );
      },
      (err) => {
        setError(err?.message || 'Authentication listener error.');
        setLoading(false);
      }
    );

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
      if (unsubContacts) unsubContacts();
    };
  }, [isDemoMode, demoRole, syncFromProfile]);

  // Subscribe to primary connected partner profile (backward-compatible + first connected contact)
  const firstConnectedContact = emergencyContacts.find((c) => c.status === 'CONNECTED');
  const partnerId =
    !isDemoMode && profile?.role === 'woman'
      ? profile.caretakerId || firstConnectedContact?.contactUid || null
      : !isDemoMode && profile?.role === 'caretaker'
        ? profile.womanId || firstConnectedContact?.womanId || null
        : null;

  useEffect(() => {
    if (isDemoMode) return undefined;
    if (!partnerId) {
      setPartnerProfile(null);
      return undefined;
    }

    const unsubPartner = subscribeToUserProfile(
      partnerId,
      (data) => setPartnerProfile(data),
      () => setPartnerProfile(null)
    );

    return () => unsubPartner();
  }, [isDemoMode, partnerId]);

  // Best-effort online/last-seen presence tracking (Firebase mode)
  useEffect(() => {
    if (isDemoMode || !authUser?.uid || !profile) return undefined;

    const uid = authUser.uid;
    updateUserPresence(uid, true);

    const handleVisibility = () => {
      updateUserPresence(uid, document.visibilityState === 'visible');
    };

    const handlePageHide = () => {
      updateUserPresence(uid, false);
    };

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        updateUserPresence(uid, true);
      }
    }, 60000);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [isDemoMode, authUser?.uid, Boolean(profile)]);

  const connectedContacts = emergencyContacts.filter((c) => c.status === 'CONNECTED');
  const pendingInvitations = emergencyContacts.filter((c) => c.status === 'PENDING');

  const value = {
    authUser,
    profile,
    partnerProfile,
    emergencyContacts,
    connectedContacts,
    pendingInvitations,
    loading,
    error,
    isOnline,
    isAuthenticated: Boolean(authUser && profile),
    isConfigured: isFirebaseConfigured,
    isDemoMode,
    demoLogin: loginDemoUser,
    demoLogout: logoutDemoUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
