/** Website bookings and leads share one source match. A bare appointment id is not a website booking. */
import { translate } from '../i18n/translate.js';

export function isWebsiteSource(value) {
  const text = String(value || '').toLowerCase();
  return /veb[-\s]?sayt|vebsayt|website|web-site|\bweb\b|онлайн|online/.test(text);
}

function stamp(row) {
  return String(row?.created_at || row?.created_date || row?.date || '');
}

export function websiteActivity({ leads = [], appointments = [] } = {}) {
  const webLeads = (leads || []).filter((lead) => isWebsiteSource(lead?.source) || isWebsiteSource(lead?.channel));
  const webAppointments = (appointments || []).filter((row) => isWebsiteSource(row?.source) || isWebsiteSource(row?.notes));
  const logs = [
    ...webLeads.map((lead) => ({
      id: lead.id,
      patient_name: lead.name || lead.full_name || 'Lid',
      patient_phone: lead.phone || '',
      date: lead.created_date || lead.created_at || lead.visit_date || '',
      time: '',
      kind: 'lead',
      source: lead.source || '',
    })),
    ...webAppointments.map((row) => ({
      id: row.id,
      patient_name: row.patient_name || row.name || translate('common.patient'),
      patient_phone: row.patient_phone || row.phone || '',
      date: row.date || row.appointment_date || '',
      time: row.time || row.appointment_time || '',
      kind: 'appointment',
      source: row.source || '',
    })),
  ].sort((a, b) => stamp(b).localeCompare(stamp(a)));
  const lastLead = [...webLeads].sort((a, b) => stamp(b).localeCompare(stamp(a)))[0] || null;
  return {
    bookings: webAppointments.length,
    leadCount: webLeads.length,
    logs,
    lastLead,
  };
}
