import { AlertOctagon, Check, Clock, MapPin } from 'lucide-react';
import { formatTimestamp } from '../utils/formatters';
import { usePreferences } from '../hooks/usePreferences';

export default function EmergencyAlert({
  emergency,
  currentUid,
  onAcknowledge,
  acknowledging = false,
}) {
  const { t } = usePreferences();
  if (!emergency) return null;

  const hasLocation =
    typeof emergency.latitude === 'number' && typeof emergency.longitude === 'number';
  const acknowledgements = emergency.acknowledgements || {};
  const isAcknowledgedByMe = Boolean(currentUid && acknowledgements[currentUid]);
  const ackEntries = Object.values(acknowledgements);

  return (
    <div
      role="alert"
      className="rounded-lg border-2 border-red-600 bg-red-50 p-5 text-red-950 dark:bg-red-950/40 dark:text-red-100"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-md bg-red-600 p-2 text-white">
            <AlertOctagon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-red-700 dark:text-red-300">
              {t('emergencyAlertReceived')}
            </p>
            <h2 className="mt-0.5 text-xl font-bold text-neutral-900 dark:text-white">
              {t('needsAssistance', { name: emergency.womanName || 'User' })}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onAcknowledge && (
            <button
              type="button"
              onClick={onAcknowledge}
              disabled={isAcknowledgedByMe || acknowledging}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                isAcknowledgedByMe
                  ? 'border border-green-300 bg-green-100 text-green-900 dark:border-green-700 dark:bg-green-900/50 dark:text-green-200'
                  : 'border border-red-300 bg-white text-red-900 hover:bg-red-100 dark:border-red-700 dark:bg-neutral-900 dark:text-red-100'
              }`}
            >
              <Check className="h-4 w-4" />
              <span>{isAcknowledgedByMe ? t('alertAcknowledged') : t('acknowledgeAlert')}</span>
            </button>
          )}

          <span className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-white">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
            {emergency.status}
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-3 border-t border-red-200 pt-4 text-sm sm:grid-cols-2 dark:border-red-800">
        <div className="flex items-center gap-2 text-neutral-800 dark:text-neutral-200">
          <Clock className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <span className="text-neutral-600 dark:text-neutral-400">{t('activationTime')}: </span>
            <strong className="font-medium text-neutral-900 dark:text-white">
              {formatTimestamp(emergency.activatedAt)}
            </strong>
          </div>
        </div>

        <div className="flex items-center gap-2 text-neutral-800 dark:text-neutral-200">
          <MapPin className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <span className="text-neutral-600 dark:text-neutral-400">
              {t('lastLocationUpdate')}:{' '}
            </span>
            <strong className="font-medium text-neutral-900 dark:text-white">
              {emergency.isDemoFallbackLocation
                ? 'Demonstration location (Mangaluru — GPS unavailable)'
                : hasLocation
                  ? formatTimestamp(emergency.locationUpdatedAt)
                  : emergency.locationError || 'Location unavailable'}
            </strong>
          </div>
        </div>
      </div>

      {ackEntries.length > 0 && (
        <div className="mt-3 border-t border-red-200 pt-3 text-xs text-neutral-800 dark:border-red-800 dark:text-neutral-200">
          <span className="font-semibold">{t('acknowledgementsLabel')}: </span>
          {ackEntries
            .map((a) => `${a.contactName} (${formatTimestamp(a.acknowledgedAt)})`)
            .join(', ')}
        </div>
      )}
    </div>
  );
}
