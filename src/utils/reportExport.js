import { jsPDF } from 'jspdf';
import { formatCoordinates, formatTimestamp } from './formatters';

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function formatNotifiedContactsSummary(incident) {
  if (Array.isArray(incident?.notifiedContacts) && incident.notifiedContacts.length > 0) {
    return incident.notifiedContacts
      .map((c) => `${c.name || c.email || c.uid}${c.relationship ? ` (${c.relationship})` : ''}`)
      .join('; ');
  }
  if (Array.isArray(incident?.notifiedContactIds) && incident.notifiedContactIds.length > 0) {
    return incident.notifiedContactIds.join('; ');
  }
  return incident?.caretakerId || '—';
}

export function formatAcknowledgementsSummary(incident) {
  const acks = incident?.acknowledgements;
  if (!acks || typeof acks !== 'object') return 'None';
  const entries = Object.values(acks);
  if (entries.length === 0) return 'None';
  return entries
    .map((entry) => `${entry.contactName || 'Contact'} (${formatTimestamp(entry.acknowledgedAt)})`)
    .join('; ');
}

export function buildIncidentsCsv(incidents) {
  const headers = [
    'Emergency ID',
    'Woman Name',
    'Status',
    'Trigger Method',
    'Activated At',
    'Coordinates',
    'Location Status',
    'Notified Contacts',
    'Acknowledgements',
    'Resolved At',
    'Resolved By',
    'Resolution Note',
  ];

  const rows = (incidents || []).map((item) => [
    item.emergencyId || item.id,
    item.womanName || '',
    item.status || '',
    item.triggerMethod || 'button',
    formatTimestamp(item.activatedAt),
    formatCoordinates(item.latitude, item.longitude),
    item.locationStatus || 'unknown',
    formatNotifiedContactsSummary(item),
    formatAcknowledgementsSummary(item),
    item.resolvedAt ? formatTimestamp(item.resolvedAt) : '—',
    item.resolvedByName || item.resolvedBy || '—',
    item.resolutionNote || '—',
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function exportIncidentsToCsv(incidents) {
  const csv = buildIncidentsCsv(incidents);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sheguard-incident-reports-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportIncidentsToPdf(incidents, exportedByName = 'SHEGUARD User') {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed = 80) => {
    if (y + needed > pageHeight - 40) {
      doc.addPage();
      y = 48;
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('SHEGUARD — Emergency Incident Reports', margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(
    `Generated: ${new Date().toLocaleString()} | Account: ${exportedByName} | Total incidents: ${incidents.length}`,
    margin,
    y
  );
  y += 18;
  doc.setDrawColor(210);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  incidents.forEach((item, index) => {
    ensureSpace(125);
    doc.setTextColor(20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(
      `#${index + 1}  ${item.womanName || 'User'} — [${item.status || 'UNKNOWN'}]`,
      margin,
      y
    );
    y += 15;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const lines = [
      `Emergency ID: ${item.emergencyId || item.id}`,
      `Activated: ${formatTimestamp(item.activatedAt)} | Trigger: ${item.triggerMethod || 'button'}`,
      `Location: ${formatCoordinates(item.latitude, item.longitude)} (${item.locationStatus || 'unavailable'})`,
      `Notified Contacts: ${formatNotifiedContactsSummary(item)}`,
      `Acknowledgements: ${formatAcknowledgementsSummary(item)}`,
      `Resolution: ${
        item.resolvedAt
          ? `${formatTimestamp(item.resolvedAt)} (${item.resolutionNote || item.resolvedByName || 'Resolved'})`
          : 'Active / Pending'
      }`,
    ];

    lines.forEach((line) => {
      const wrapped = doc.splitTextToSize(line, maxWidth);
      ensureSpace(wrapped.length * 12 + 4);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 12;
    });

    y += 8;
    doc.setDrawColor(235);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;
  });

  doc.save(`sheguard-incident-reports-${new Date().toISOString().slice(0, 10)}.pdf`);
}
