import { useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { usePreferences } from '../hooks/usePreferences';

const HOLD_DURATION_MS = 2000;

export default function SOSButton({ onActivate, disabled, activating }) {
  const { t } = usePreferences();
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef(null);
  const startTimeRef = useRef(null);
  const triggeredRef = useRef(false);

  function clearHold() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    startTimeRef.current = null;
    setHolding(false);
    setProgress(0);
  }

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  function startHold(event) {
    if (disabled || activating || holding) return;
    if (event.type === 'pointerdown' && event.button !== 0) return;

    triggeredRef.current = false;
    setHolding(true);
    startTimeRef.current = performance.now();

    const step = (now) => {
      if (!startTimeRef.current) return;
      const elapsed = now - startTimeRef.current;
      const ratio = Math.min(1, elapsed / HOLD_DURATION_MS);
      setProgress(ratio);

      if (ratio >= 1 && !triggeredRef.current) {
        triggeredRef.current = true;
        clearHold();
        onActivate();
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }

  function handleKeyDown(event) {
    if (event.repeat) return;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      startHold(event);
    }
  }

  function handleKeyUp(event) {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      clearHold();
    }
  }

  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - progress);

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative flex h-60 w-60 items-center justify-center sm:h-64 sm:w-64">
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
          viewBox="0 0 224 224"
          aria-hidden="true"
        >
          <circle
            cx="112"
            cy="112"
            r={radius}
            fill="none"
            stroke="#fecaca"
            strokeWidth="8"
          />
          <circle
            cx="112"
            cy="112"
            r={radius}
            fill="none"
            stroke="#b91c1c"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeOffset}
          />
        </svg>

        <button
          type="button"
          onPointerDown={startHold}
          onPointerUp={clearHold}
          onPointerLeave={clearHold}
          onPointerCancel={clearHold}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onContextMenu={(e) => e.preventDefault()}
          disabled={disabled || activating}
          aria-label={t('sosHoldPrompt')}
          className={`relative flex h-48 w-48 select-none flex-col items-center justify-center rounded-full px-3 text-white shadow-sm transition-transform focus:outline-none focus:ring-4 focus:ring-red-300 touch-none sm:h-52 sm:w-52 ${
            disabled || activating
              ? 'cursor-not-allowed bg-red-400'
              : holding
                ? 'scale-95 bg-red-700'
                : 'cursor-pointer bg-red-600 hover:bg-red-700'
          }`}
        >
          <AlertTriangle className="mb-2 h-8 w-8" strokeWidth={2.25} />
          <span className="text-base font-bold tracking-wide sm:text-lg">
            {activating ? t('sosSending') : t('sosButtonText')}
          </span>
          {holding && (
            <span className="mt-1 text-xs font-medium text-red-100">
              Keep holding...
            </span>
          )}
        </button>
      </div>

      <p className="mt-4 max-w-xs text-sm font-medium text-neutral-700 dark:text-neutral-300">
        {t('sosHoldPrompt')}
      </p>
    </div>
  );
}
