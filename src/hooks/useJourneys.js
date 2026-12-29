import { useEffect, useState } from 'react';
import {
  subscribeToActiveJourneys,
  subscribeToJourneyHistory,
} from '../firebase/firestore';
import {
  checkDemoOverdueJourneys,
  isDemoSessionActive,
  subscribeDemoJourneys,
} from '../demo/demoStore';

export function useJourneys(uid, role) {
  const [activeJourneys, setActiveJourneys] = useState([]);
  const [journeyHistory, setJourneyHistory] = useState([]);
  const [loading, setLoading] = useState(Boolean(uid && role));
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!uid || !role) {
      setActiveJourneys([]);
      setJourneyHistory([]);
      setLoading(false);
      return undefined;
    }

    if (isDemoSessionActive()) {
      setError(null);
      const unsubDemo = subscribeDemoJourneys((all) => {
        setActiveJourneys(
          all.filter((j) => j.status === 'ACTIVE' || j.status === 'OVERDUE')
        );
        setJourneyHistory(all);
        setLoading(false);
      });

      const timer = window.setInterval(() => {
        checkDemoOverdueJourneys();
      }, 5000);

      return () => {
        unsubDemo();
        window.clearInterval(timer);
      };
    }

    setLoading(true);
    setError(null);

    const unsubActive = subscribeToActiveJourneys(
      uid,
      role,
      (items) => {
        setActiveJourneys(items);
        setLoading(false);
      },
      (err) => {
        setError(err?.message || 'Unable to load active journeys.');
        setLoading(false);
      }
    );

    const unsubHistory = subscribeToJourneyHistory(
      uid,
      role,
      (items) => {
        setJourneyHistory(items);
      },
      (err) => {
        setError((prev) => prev || err?.message || 'Unable to load journey history.');
      }
    );

    return () => {
      unsubActive();
      unsubHistory();
    };
  }, [uid, role]);

  return { activeJourneys, journeyHistory, loading, error };
}
