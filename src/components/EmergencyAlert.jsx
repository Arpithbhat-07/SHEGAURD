import { AlertOctagon, Clock, MapPin } from 'lucide-react';
import { formatTimestamp } from '../utils/formatters';

export default function EmergencyAlert({ emergency }) {
  if (!emergency) return null;

  const hasLocation =
    typeof emergency.latitude === 'number' && typeof emergency.longitude === 'number';

  return (
    <div
      role="alert"
      className="rounded-lg border-2 border-red-600 bg-red-50 p-5 text-red-950"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-md bg-red-600 p-2 text-white">
            <AlertOctagon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-red-700">
              EMERGENCY ALERT RECEIVED
            </p>
            <h2 className="mt-0.5 text-xl font-bold text-neutral-900">
              {emergency.womanName} needs immediate assistance
            </h2>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
          <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
          Status: {emergency.status}
        </span>
      </div>

      <div className="mt-4 grid gap-3 border-t border-red-200 pt-4 text-sm sm:grid-cols-2">
        <div className="flex items-center gap-2 text-neutral-800">
          <Clock className="h-4 w-4 shrink-0 text-red-600" />
          <div>
            <span className="text-neutral-600">Activated at: </span>
            <strong className="font-medium text-neutral-900">
              {formatTimestamp(emergency.activatedAt)}
            </strong>
          </div>
        </div>

        <div className="flex items-center gap-2 text-neutral-800">
          <MapPin className="h-4 w-4 shrink-0 text-red-600" />
          <div>
            <span className="text-neutral-600">Latest location update: </span>
            <strong className="font-medium text-neutral-900">
              {emergency.isDemoFallbackLocation
                ? 'Demonstration location (Mangaluru — GPS unavailable)'
                : hasLocation
                  ? formatTimestamp(emergency.locationUpdatedAt)
                  : emergency.locationError || 'Location unavailable'}
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
}
