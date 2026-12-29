import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  KeyRound,
  Mail,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import ConfirmDialog from '../components/ConfirmDialog';
import { useAuth } from '../hooks/useAuth';
import { usePreferences } from '../hooks/usePreferences';
import {
  addEmergencyContactByEmail,
  mapFunctionError,
  removeEmergencyContact,
  updateEmergencyContact,
} from '../firebase/firestore';
import {
  addDemoContact,
  removeDemoContact,
  updateDemoContact,
} from '../demo/demoStore';

const RELATIONSHIPS = [
  'Mother',
  'Father',
  'Sister',
  'Brother',
  'Partner',
  'Friend',
  'Guardian',
  'Other',
];

export default function EmergencyContacts() {
  const { emergencyContacts, isDemoMode } = useAuth();
  const { t } = usePreferences();

  const [email, setEmail] = useState('');
  const [contactName, setContactName] = useState('');
  const [relationship, setRelationship] = useState('Mother');
  const [notifyOnSos, setNotifyOnSos] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editRelationship, setEditRelationship] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function handleAddContact(e) {
    e.preventDefault();
    setError('');
    setSuccess('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      setError('Please enter a valid registered email address.');
      return;
    }

    setSubmitting(true);
    try {
      if (isDemoMode) {
        const added = addDemoContact({
          email: cleanEmail,
          contactName,
          relationship,
          notifyOnSos,
        });
        setSuccess(`Added ${added.contactName} in Demo Mode.`);
      } else {
        const res = await addEmergencyContactByEmail({
          email: cleanEmail,
          contactName,
          relationship,
          notifyOnSos,
        });
        setSuccess(`Invitation sent to ${res.contactName}. Waiting for them to accept.`);
      }
      setEmail('');
      setContactName('');
    } catch (err) {
      setError(mapFunctionError(err));
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(contact) {
    setEditingId(contact.linkId || contact.id);
    setEditName(contact.contactName || '');
    setEditRelationship(contact.relationship || 'Trusted Contact');
  }

  async function handleSaveEdit(linkId) {
    setError('');
    setSavingEdit(true);
    try {
      if (isDemoMode) {
        updateDemoContact(linkId, {
          contactName: editName.trim(),
          relationship: editRelationship.trim(),
        });
      } else {
        await updateEmergencyContact(linkId, {
          contactName: editName,
          relationship: editRelationship,
        });
      }
      setEditingId(null);
    } catch (err) {
      setError(err?.message || 'Failed to update contact.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleNotify(contact) {
    const linkId = contact.linkId || contact.id;
    const nextVal = contact.notifyOnSos === false;
    setError('');
    try {
      if (isDemoMode) {
        updateDemoContact(linkId, { notifyOnSos: nextVal });
      } else {
        await updateEmergencyContact(linkId, { notifyOnSos: nextVal });
      }
    } catch (err) {
      setError(err?.message || 'Failed to update notification preference.');
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    const linkId = pendingDelete.linkId || pendingDelete.id;
    setError('');
    setDeleting(true);
    try {
      if (isDemoMode) {
        removeDemoContact(linkId);
      } else {
        await removeEmergencyContact(linkId);
      }
      setPendingDelete(null);
    } catch (err) {
      setError(mapFunctionError(err));
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <Navbar />

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-neutral-900 dark:text-neutral-100">
              <Users className="h-6 w-6 text-red-600" />
              <span>{t('contactsPageTitle')}</span>
            </h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {t('contactsPageSubtitle')}
            </p>
          </div>

          <Link
            to="/pair"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <KeyRound className="h-4 w-4" />
            <span>Use 6-Digit Pairing Code</span>
          </Link>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-start gap-2 rounded-md border border-green-200 bg-green-50 p-3.5 text-sm text-green-800 dark:border-green-800 dark:bg-green-950/60 dark:text-green-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* Add Contact Form */}
        <section className="rounded-lg border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="flex items-center gap-2 text-base font-semibold text-neutral-900 dark:text-neutral-100">
            <UserPlus className="h-4 w-4 text-red-600" />
            <span>{t('addContactByEmail')}</span>
          </h2>

          <form onSubmit={handleAddContact} className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="contact-email"
                className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
              >
                {t('emailLabel')}
              </label>
              <div className="relative mt-1">
                <Mail className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-neutral-400" />
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="caretaker@example.com"
                  className="block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white py-2 pr-3 pl-9 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="contact-relationship"
                className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
              >
                {t('relationshipLabel')}
              </label>
              <select
                id="contact-relationship"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
              >
                {RELATIONSHIPS.map((rel) => (
                  <option key={rel} value={rel}>
                    {rel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="contact-name"
                className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
              >
                {t('contactDisplayLabel')}
              </label>
              <input
                id="contact-name"
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="e.g. Mom"
                className="mt-1 block min-h-[44px] w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
              />
            </div>

            <div className="flex items-end">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-neutral-800 dark:text-neutral-200">
                <input
                  type="checkbox"
                  checked={notifyOnSos}
                  onChange={(e) => setNotifyOnSos(e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-300 text-red-600 focus:ring-red-500"
                />
                <span>{t('notifyOnSosLabel')}</span>
              </label>
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                <span>{submitting ? t('sendingInvite') : t('sendInvitation')}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Contact List */}
        <section className="rounded-lg border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            {t('yourContactsList')}
          </h2>

          {emergencyContacts.length === 0 ? (
            <p className="mt-4 text-sm text-neutral-600 dark:text-neutral-400">
              {t('noContactsAdded')}
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {emergencyContacts.map((contact) => {
                const linkId = contact.linkId || contact.id;
                const isEditing = editingId === linkId;
                const isConnected = contact.status === 'CONNECTED';

                return (
                  <div
                    key={linkId}
                    className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-700 dark:bg-neutral-800/60"
                  >
                    {isEditing ? (
                      <div className="grid gap-3 sm:grid-cols-3">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          aria-label="Edit contact name"
                          className="min-h-[40px] rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-100"
                        />
                        <input
                          type="text"
                          value={editRelationship}
                          onChange={(e) => setEditRelationship(e.target.value)}
                          aria-label="Edit relationship"
                          className="min-h-[40px] rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-100"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => handleSaveEdit(linkId)}
                            className="min-h-[40px] rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900"
                          >
                            {t('saveContact')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[40px] rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-200"
                          >
                            {t('close')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                              {contact.contactName}
                            </p>
                            <span className="rounded border border-neutral-200 bg-white px-2 py-0.5 text-xs text-neutral-700 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-300">
                              {contact.relationship}
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 text-xs font-semibold ${
                                isConnected
                                  ? 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                              }`}
                            >
                              {isConnected ? t('statusConnected') : t('statusPending')}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                            {contact.contactEmail}
                            {contact.contactPhone ? ` • ${contact.contactPhone}` : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <label className="flex min-h-[38px] cursor-pointer items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                            <input
                              type="checkbox"
                              checked={contact.notifyOnSos !== false}
                              onChange={() => handleToggleNotify(contact)}
                              className="h-4 w-4 rounded border-neutral-300 text-red-600"
                            />
                            <span>{t('notifyOnSosLabel')}</span>
                          </label>

                          <button
                            type="button"
                            onClick={() => startEdit(contact)}
                            aria-label={`Edit ${contact.contactName}`}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-200"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>{t('editContact')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setPendingDelete(contact)}
                            aria-label={`Remove ${contact.contactName}`}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-neutral-900 dark:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{t('removeContact')}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Remove emergency contact?"
        message={`Remove ${pendingDelete?.contactName || 'this contact'} from your emergency contacts? They will no longer receive SOS or Safe Journey alerts.`}
        confirmLabel={t('removeContact')}
        confirmVariant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
