import { useEffect, useRef, useState } from 'react';

export function isSpeechRecognitionSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

/**
 * Optional foreground browser SpeechRecognition listener for Voice-Activated SOS.
 * Only activates when `enabled` is true (user explicitly enabled in Settings).
 * Browser speech recognition pauses automatically if the tab is backgrounded or screen locks.
 */
export function useVoiceSOS({ enabled, triggerPhrase, paused, onPhraseDetected }) {
  const [status, setStatus] = useState(() => {
    if (!isSpeechRecognitionSupported()) return 'unsupported';
    return enabled ? 'starting' : 'disabled';
  });
  const [lastTranscript, setLastTranscript] = useState('');
  const [error, setError] = useState('');

  const onDetectedRef = useRef(onPhraseDetected);
  onDetectedRef.current = onPhraseDetected;

  useEffect(() => {
    if (!isSpeechRecognitionSupported()) {
      setStatus('unsupported');
      return undefined;
    }

    if (!enabled || paused) {
      setStatus('disabled');
      setError('');
      return undefined;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const normalizedTarget = (triggerPhrase || 'help me sheguard').trim().toLowerCase();
    let stopped = false;
    let recognition = null;
    let restartTimer = null;

    function startListening() {
      if (stopped || !SpeechRecognition) return;
      try {
        recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-IN';

        recognition.onstart = () => {
          if (!stopped) {
            setStatus('listening');
            setError('');
          }
        };

        recognition.onresult = (event) => {
          if (stopped) return;
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const transcript = event.results[i][0]?.transcript?.trim().toLowerCase() || '';
            if (!transcript) continue;
            setLastTranscript(transcript);
            if (normalizedTarget && transcript.includes(normalizedTarget)) {
              onDetectedRef.current?.(transcript);
              break;
            }
          }
        };

        recognition.onerror = (event) => {
          if (stopped) return;
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setStatus('denied');
            setError('Microphone permission denied.');
            stopped = true;
          } else if (event.error === 'no-speech' || event.error === 'aborted') {
            // Normal idle timeout; onend will restart
          } else {
            setError(`Voice recognition issue: ${event.error}`);
          }
        };

        recognition.onend = () => {
          if (stopped) return;
          setStatus('paused');
          restartTimer = window.setTimeout(() => {
            if (!stopped && document.visibilityState === 'visible') {
              startListening();
            }
          }, 800);
        };

        recognition.start();
      } catch (err) {
        setStatus('error');
        setError(err?.message || 'Unable to start speech recognition.');
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !stopped) {
        startListening();
      } else if (recognition) {
        try {
          recognition.stop();
        } catch {
          // Ignore stop errors
        }
      }
    };

    startListening();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopped = true;
      if (restartTimer) window.clearTimeout(restartTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (recognition) {
        try {
          recognition.stop();
        } catch {
          // Ignore stop errors
        }
      }
    };
  }, [enabled, triggerPhrase, paused]);

  return {
    supported: isSpeechRecognitionSupported(),
    status,
    lastTranscript,
    error,
  };
}
