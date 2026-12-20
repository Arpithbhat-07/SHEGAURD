import { Volume2, VolumeX, AlertCircle } from 'lucide-react';

export default function Buzzer({
  audioReady,
  isPlaying,
  autoplayBlocked,
  audioError,
  onEnableSound,
  onStopBuzzer,
  hasActiveEmergency,
}) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4">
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
            <p className="text-sm font-semibold text-neutral-900">
              Emergency Buzzer
            </p>
            <p className="text-xs text-neutral-600">
              {isPlaying
                ? 'Alarm sounding. Stop buzzer or resolve the emergency below.'
                : audioReady
                  ? 'Sound enabled and armed for incoming SOS alerts.'
                  : 'Browsers block automatic sound until enabled by user interaction.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPlaying && (
            <button
              type="button"
              onClick={onStopBuzzer}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
            >
              <VolumeX className="h-4 w-4" />
              Stop Sound
            </button>
          )}

          {(!audioReady || (hasActiveEmergency && !isPlaying && autoplayBlocked)) && (
            <button
              type="button"
              onClick={onEnableSound}
              className="inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800"
            >
              <Volume2 className="h-4 w-4" />
              {hasActiveEmergency ? 'Start Alarm Sound' : 'Enable Sound'}
            </button>
          )}
        </div>
      </div>

      {(autoplayBlocked || audioError) && (
        <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>
            {audioError ||
              'Browser blocked automatic alarm playback. Click "Start Alarm Sound" immediately to hear the emergency buzzer.'}
          </span>
        </div>
      )}
    </div>
  );
}
