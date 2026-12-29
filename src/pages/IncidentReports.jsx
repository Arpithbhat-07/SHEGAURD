import { useMemo, useState } from 'react';
import { Download, Eye, FileText, X } from 'lucide-react';
import Navbar from '../components/Navbar';
import { useAuth } from '../hooks/useAuth';
import { useEmergency } from '../hooks/useEmergency';
import { usePreferences } from '../hooks/usePreferences';
import {
  formatCoordinates,
  formatTimestamp,
  toDateObject,
} from '../utils/formatters';
import {
  exportIncidentsToCsv,
  exportIncidentsToPdf,
  formatAcknowledgementsSummary,
  formatNotifiedContactsSummary,
} from '../utils/reportExport';

export default function IncidentReports() {
  const { authUser, profile } = useAuth();
  const { history, loading } = useEmergency(authUser?.uid, profile?.role);
  const { t } = usePreferences();

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedIncident, setSelectedIncident] = useState(null);

  const filteredIncidents = useMemo(() => {
    const fromMs = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    const toMs = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;

    return history.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) {
        return false;
      }
      const activated = toDateObject(item.activatedAt);
      const actMs = activated ? activated.getTime() : 0;
      if (fromMs !== null && actMs < fromMs) return false;
      if (toMs !== null && actMs > toMs) return false;
      return true;
    });
  }, [history, statusFilter, fromDate, toDate]);

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <Navbar />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-neutral-900 dark:text-neutral-100">
              <FileText className="h-6 w-6 text-red-600" />
              <span>{t('reportsTitle')}</span>
            </h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {t('reportsSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={filteredIncidents.length === 0}
              onClick={() => exportIncidentsToCsv(filteredIncidents)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
            >
              <Download className="h-4 w-4" />
              <span>{t('exportCsv')}</span>
            </button>

            <button
              type="button"
              disabled={filteredIncidents.length === 0}
              onClick={() => exportIncidentsToPdf(filteredIncidents, profile?.fullName)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900"
            >
              <Download className="h-4 w-4" />
              <span>{t('exportPdf')}</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <section className="grid gap-4 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-3 dark:border-neutral-800 dark:bg-neutral-900">
          <div>
            <label
              htmlFor="filter-status"
              className="block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              {t('filterStatus')}
            </label>
            <select
              id="filter-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="mt-1 block min-h-[42px] w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
            >
              <option value="ALL">{t('filterAllStatuses')}</option>
              <option value="ACTIVE">{t('filterActive')}</option>
              <option value="RESOLVED">{t('filterResolved')}</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-from"
              className="block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              {t('filterFromDate')}
            </label>
            <input
              id="filter-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="mt-1 block min-h-[42px] w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
            />
          </div>

          <div>
            <label
              htmlFor="filter-to"
              className="block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              {t('filterToDate')}
            </label>
            <input
              id="filter-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="mt-1 block min-h-[42px] w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
            />
          </div>
        </section>

        {/* Table */}
        <section className="rounded-lg border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
          {loading ? (
            <div className="flex justify-center py-12">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-neutral-300 border-t-red-600" />
            </div>
          ) : filteredIncidents.length === 0 ? (
            <p className="py-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
              {t('noIncidentsFound')}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                    <th className="py-2.5 pr-4">Date &amp; Time</th>
                    <th className="py-2.5 pr-4">Woman</th>
                    <th className="py-2.5 pr-4">Location</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Resolved</th>
                    <th className="py-2.5">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {filteredIncidents.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4 text-neutral-800 dark:text-neutral-200">
                        {formatTimestamp(item.activatedAt)}
                      </td>
                      <td className="py-3 pr-4 font-medium text-neutral-900 dark:text-neutral-100">
                        {item.womanName || 'User'}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-neutral-700 dark:text-neutral-300">
                        {formatCoordinates(item.latitude, item.longitude)}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ${
                            item.status === 'ACTIVE'
                              ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
                              : 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-neutral-700 dark:text-neutral-300">
                        {item.resolvedAt ? formatTimestamp(item.resolvedAt) : '—'}
                      </td>
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedIncident(item)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{t('viewDetails')}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Detail Modal */}
      {selectedIncident && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="incident-detail-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-neutral-200 bg-white p-6 shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
            <div className="flex items-start justify-between gap-4 border-b border-neutral-200 pb-4 dark:border-neutral-800">
              <div>
                <h2
                  id="incident-detail-title"
                  className="text-lg font-bold text-neutral-900 dark:text-neutral-100"
                >
                  {t('incidentDetailsTitle')}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-neutral-500">
                  ID: {selectedIncident.emergencyId || selectedIncident.id}
                </p>
              </div>
              <button
                type="button"
                aria-label={t('close')}
                onClick={() => setSelectedIncident(null)}
                className="rounded-md p-1.5 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-neutral-500 dark:text-neutral-400">Woman</dt>
                <dd className="font-semibold text-neutral-900 dark:text-neutral-100">
                  {selectedIncident.womanName || 'User'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-neutral-500 dark:text-neutral-400">Status</dt>
                <dd className="font-semibold text-neutral-900 dark:text-neutral-100">
                  {selectedIncident.status}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-neutral-500 dark:text-neutral-400">
                  {t('triggerMethodLabel')}
                </dt>
                <dd className="capitalize text-neutral-900 dark:text-neutral-100">
                  {selectedIncident.triggerMethod || 'button'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-neutral-500 dark:text-neutral-400">
                  {t('activationTime')}
                </dt>
                <dd className="text-neutral-900 dark:text-neutral-100">
                  {formatTimestamp(selectedIncident.activatedAt)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-neutral-500 dark:text-neutral-400">Location</dt>
                <dd className="text-right font-mono text-xs text-neutral-900 dark:text-neutral-100">
                  {formatCoordinates(selectedIncident.latitude, selectedIncident.longitude)}{' '}
                  ({selectedIncident.locationStatus || 'unavailable'})
                </dd>
              </div>
              <div>
                <dt className="text-neutral-500 dark:text-neutral-400">
                  {t('notifiedContactsLabel')}
                </dt>
                <dd className="mt-1 text-neutral-900 dark:text-neutral-100">
                  {formatNotifiedContactsSummary(selectedIncident)}
                </dd>
              </div>
              <div>
                <dt className="text-neutral-500 dark:text-neutral-400">
                  {t('acknowledgementsLabel')}
                </dt>
                <dd className="mt-1 text-neutral-900 dark:text-neutral-100">
                  {formatAcknowledgementsSummary(selectedIncident)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-neutral-500 dark:text-neutral-400">Resolution Time</dt>
                <dd className="text-neutral-900 dark:text-neutral-100">
                  {selectedIncident.resolvedAt
                    ? formatTimestamp(selectedIncident.resolvedAt)
                    : 'Not resolved yet'}
                </dd>
              </div>
              {selectedIncident.resolutionNote && (
                <div className="flex justify-between gap-4">
                  <dt className="text-neutral-500 dark:text-neutral-400">Resolution Note</dt>
                  <dd className="text-neutral-900 dark:text-neutral-100">
                    {selectedIncident.resolutionNote}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedIncident(null)}
                className="min-h-[42px] rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white dark:bg-neutral-100 dark:text-neutral-900"
              >
                {t('close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
