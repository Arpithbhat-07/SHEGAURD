import { useEffect, useState } from 'react';
import { isDemoMode } from '../firebase/config';
import {
  subscribeToActiveEmergency,
  subscribeToEmergencyHistory,
} from '../firebase/firestore';
import { subscribeDemoEmergency } from '../demo/demoStore';

export function useEmergency(uid, role) {
  const [activeEmergency, setActiveEmergency] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(Boolean(uid && role));
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!uid || !role) {
      setActiveEmergency(null);
      setHistory([]);
      setLoading(false);
      return undefined;
    }

    if (isDemoMode) {
      setError(null);
      const unsubDemo = subscribeDemoEmergency((state) => {
        setActiveEmergency(state.activeEmergency);
        setHistory(state.history);
        setLoading(false);
      });
      return () => unsubDemo();
    }

    setLoading(true);
    setError(null);

    const unsubActive = subscribeToActiveEmergency(
      uid,
      role,
      (emergency) => {
        setActiveEmergency(emergency);
        setLoading(false);
      },
      (err) => {
        setError(err?.message || 'Unable to listen for active emergencies.');
        setLoading(false);
      }
    );

    const unsubHistory = subscribeToEmergencyHistory(
      uid,
      role,
      (items) => {
        setHistory(items);
      },
      (err) => {
        setError((prev) => prev || err?.message || 'Unable to load emergency history.');
      }
    );

    return () => {
      unsubActive();
      unsubHistory();
    };
  }, [uid, role]);

  return { activeEmergency, history, loading, error };
}
