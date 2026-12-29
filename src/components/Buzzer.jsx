import { Volume2, VolumeX, AlertCircle } from 'lucide-react';
import { usePreferences } from '../hooks/usePreferences';

export default function Buzzer({
  audioReady,
  isPlaying,
  autoplayBlocked,
  audioError,
  onEnableSound,
  onStopBuzzer,
  hasActiveEmergency,
}) {
  const { t } = usePreferences();

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {isPlaying ? (
            <Volume2 className="h-5 w-5 text-red-600" />
          ) : audioReady ? (
            <Volume2 className="h-5 w-5 text-green-600" />
          ) : (
            <VolumeX className="h-5 w-5 text-amber-600" />
          )}

          <div>
            <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {t('emergencyBuzzer')}
            </p>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              {isPlaying
                ? t('soundPlaying')
                : audioReady
                  ? t('soundArmed')
                  : t('soundBlockedHint')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPlaying && (
            <button
              type="button"
              onClick={onStopBuzzer}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
            >
              <VolumeX className="h-4 w-4" />
              {t('stopSound')}
            </button>
          )}

          {(!audioReady || (hasActiveEmergency && !isPlaying && autoplayBlocked)) && (
            <button
              type="button"
              onClick={onEnableSound}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
            >
              <Volume2 className="h-4 w-4" />
              {hasActiveEmergency ? t('startAlarmSound') : t('enableSound')}
            </button>
          )}
        </div>
      </div>

      {(autoplayBlocked || audioError) && (
        <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
          <span>
            {audioError ||
              'Browser blocked automatic alarm playback. Click "Start Alarm Sound" immediately to hear the emergency buzzer.'}
          </span>
        </div>
      )}
    </div>
  );
}
