import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../firebase/config';
import { subscribeToUserProfile, updateUserPresence } from '../firebase/firestore';
import {
  DEMO_USERS,
  getDemoSessionRole,
  loginDemoUser,
  logoutDemoUser,
  subscribeDemoAuth,
} from '../demo/demoStore';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [demoRole, setDemoRole] = useState(() => getDemoSessionRole());
  const [authUser, setAuthUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [partnerProfile, setPartnerProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const isDemoMode = !isFirebaseConfigured || Boolean(demoRole);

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
      return undefined;
    }

    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return undefined;
    }

    let unsubProfile = null;

    const unsubAuth = onAuthStateChanged(
      auth,
      (user) => {
        if (unsubProfile) {
          unsubProfile();
          unsubProfile = null;
        }

        setAuthUser(user);
        setError(null);

        if (!user) {
          setProfile(null);
          setPartnerProfile(null);
          setLoading(false);
          return;
        }

        setLoading(true);
        unsubProfile = subscribeToUserProfile(
          user.uid,
          (userProfile) => {
            setProfile(userProfile);
            setLoading(false);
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
    };
  }, [isDemoMode, demoRole]);

  // Subscribe to connected partner profile whenever paired (Firebase mode)
  const partnerId =
    !isDemoMode && profile?.role === 'woman'
      ? profile.caretakerId
      : !isDemoMode && profile?.role === 'caretaker'
        ? profile.womanId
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

  const value = {
    authUser,
    profile,
    partnerProfile,
    loading,
    error,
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
