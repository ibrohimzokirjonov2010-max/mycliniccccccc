import { supabase, db, crmAuthApi, applyServerSession, clearServerSession, USER_PUBLIC_COLUMNS, readAuthSession } from './supabaseClient';
import { CLINIC_SECRET_KEYS, stripClinicSecrets } from '@/lib/mobileAudit';
import { applyStaffOverride } from '@/lib/staffOverrides';
import { createCaseOnServer, deleteCaseOnServer, isClinicCaseRow, listServerCases } from './caseServerStore';
import { missingColumnFromError } from './missingColumn';
import { notifyEntityWrite, rejectPostgrestError } from './entityWrite';
import { isNetworkFailure, networkFailureError, patientCreatePlan } from '@/lib/patientSave';
import { pickWritableColumns } from './entityWriteColumns';
import { preserveUnknownTechKeys, techPreReadOk } from './techNotes';
import { sanitizePaymentWrite } from '@/lib/paymentWrite';
import { normalizeImplantRead, prepareImplantWrite, stripImplantGhostColumns } from '@/lib/implantRecord';
import { prepareToothRecordWrite } from '@/lib/toothRecord';
import { normalizeInventoryRead, prepareInventoryWrite } from '@/lib/inventoryPrice';
import { sendTelegramMessage, formatLeadMessage } from './telegramBot';
import { sanitizeUser, sanitizeUsers, scrubTechNotes } from '@/utils/password';
import { actorFromBrowserStorage, actorHasStaffGrant, isClinicManagerRole, projectStaffForActor, projectStaffListForActor } from '@/lib/staffDirectory';
import { patientGenderForDb } from '@/lib/patientGender';
import { markOncePricingDirty, normalizeOncePricedPlan, oncePricingChanged, staleEncodedOnceTotal } from '@/lib/toothPlanCharge';
import {
  PLAN_FEATURES,
  applyClinicSession,
  assertServerFeature,
  planAllows,
  readClinicPlan,
  resolveClinicPlan,
} from '@/lib/clinicPlan';
import { assertClinicNotExpired, isClinicExpired } from '@/lib/clinicExpiry';
import { BRANCH_EVENT } from '@/lib/clinicBranches';
import { BRANCH_SCOPED_ENTITIES, PATIENT_BRANCH_ENTITIES, branchIdForWrite, branchQueryOr, branchScopeFromStorage, inheritedBranchId, scopeRowsToBranch } from '@/lib/branchScope';
import { sqlOrderColumn } from '@/lib/listOrder';
import { preferClinicAddress } from '@/lib/clinicAddress';
import { stripPackedPhoto } from '@/lib/techNotesPhoto';
import { translate } from '@/lib/appTranslate.js';
import { prepareEntityDateWrites } from '@/lib/clinicDate';
import { seedableServices } from '@/lib/serviceSeed';
import { normalizeAppointmentStatus } from '@/lib/appointmentStatus';

export { PLAN_FEATURES };

const absentColumns = new Map();
const TABLES_WITHOUT_CREATED_AT = new Set([
  'patients', 'treatment_plans', 'payments', 'appointments', 'services',
  'inventory', 'expenses', 'recalls', 'implants', 'leads',
]);

function absentColumnSet(tableName) {
  if (!absentColumns.has(tableName)) {
    const seed = new Set();
    if (TABLES_WITHOUT_CREATED_AT.has(tableName)) seed.add('created_at');
    if (tableName === 'treatment_plans') {
      seed.add('doctor_id');
      seed.add('doctor_name');
    }
    absentColumns.set(tableName, seed);
  }
  return absentColumns.get(tableName);
}

function rememberAbsentColumn(tableName, error) {
  const column = missingColumnFromError(error);
  if (column) absentColumnSet(tableName).add(column);
  return column;
}

function currentStaffActor() {
  return actorFromBrowserStorage(typeof localStorage === 'undefined' ? null : localStorage);
}

function visibleStaffList(rows) {
  return projectStaffListForActor(sanitizeUsers(rows || []), currentStaffActor());
}

function visibleStaffRow(row) {
  if (!row) return row;
  return projectStaffForActor(sanitizeUser(row), currentStaffActor());
}

function staffActorIsManager() {
  const actor = currentStaffActor();
  return !!(actor?.platform || isClinicManagerRole(actor?.role));
}

function staffGrantedWritesViaServer(targetId) {
  const actor = currentStaffActor();
  if (!actor || actor.platform || isClinicManagerRole(actor.role) || !actorHasStaffGrant(actor)) return false;
  if (targetId && String(targetId) === String(actor.userId || '')) return false;
  return true;
}

async function saveStaffOnServer(user, op) {
  const { status, data } = await crmAuthApi('save-staff', {
    auth: true,
    body: op === 'delete' ? { op: 'delete', user_id: user } : { user },
  });
  if (status !== 200 || !data?.ok) {
    const known = {
      weak_password: translate('remaining.api.passwordMin'),
      username_taken: translate('staff.usernameTaken'),
      forbidden: translate('remaining.api.staffAddForbidden'),
      staff_field_forbidden: translate('remaining.api.staffFieldForbidden'),
      staff_delete_manager_forbidden: translate('remaining.api.staffDeleteManagerForbidden'),
      staff_delete_self_forbidden: translate('remaining.api.staffDeleteSelfForbidden'),
      schedule_owner_set: translate('remaining.api.scheduleOwnerSet'),
      unauthorized: translate('remaining.api.sessionExpired'),
      plan_required: translate('remaining.api.doctorPlanRequired'),
    };
    throw new Error(known[data?.error] || translate('remaining.api.staffSaveFailed'));
  }
  return data.user || null;
}

function staffListUnavailableError() {
  const err = new Error(translate('remaining.api.staffListUnavailable'));
  err.code = 'staff_list_unavailable';
  return err;
}

async function fetchServerClinicStaff() {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { status, data } = await crmAuthApi('clinic-staff', { method: 'GET', auth: true });
      if (status === 200 && data?.ok && Array.isArray(data.users)) return data.users;
      if (status === 401 || status === 403) break;
    } catch { /* retry once, then the caller decides fallback vs error */ }
  }
  return null;
}

let staffListUnavailable = false;

export function isStaffListUnavailable() {
  return staffListUnavailable;
}

function notifyStaffListUnavailable() {
  staffListUnavailable = true;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('crm-staff-list-unavailable'));
  }
}

async function loadOwnStaffRow() {
  const userId = currentStaffActor()?.userId;
  if (!userId) return null;
  let row = null;
  if (import.meta.env?.VITE_SUPABASE_URL) {
    try {
      const { data, error } = await supabase
        .from('users')
        .select(USER_PUBLIC_COLUMNS.join(','))
        .eq('id', userId)
        .maybeSingle();
      if (!error && data && String(data.id) === String(userId)) row = data;
    } catch { /* own-row read is the RLS-safe fallback */ }
  }
  if (!row) {
    try {
      const cached = JSON.parse(localStorage.getItem('user_data') || 'null');
      if (cached && String(cached.id) === String(userId)) row = cached;
    } catch { /* session cache unavailable */ }
  }
  return row ? visibleStaffRow(row) : null;
}

async function clinicStaffRowsOrSelf() {
  const serverRows = await fetchServerClinicStaff();
  if (serverRows) {
    staffListUnavailable = false;
    return { rows: serverRows, selfOnly: false };
  }
  if (staffActorIsManager()) return { rows: null, selfOnly: false };
  notifyStaffListUnavailable();
  const self = await loadOwnStaffRow();
  if (self) return { rows: [self], selfOnly: true };
  throw staffListUnavailableError();
}

function sortStaffRows(rows, orderBy = 'name') {
  const field = String(orderBy || 'name').replace(/^-/, '') || 'name';
  const desc = String(orderBy || '').startsWith('-');
  return [...rows].sort((a, b) => {
    const left = a?.[field] || '';
    const right = b?.[field] || '';
    if (left === right) return 0;
    return (left > right ? 1 : -1) * (desc ? -1 : 1);
  });
}

// Plan configurations
const SERVER_GATED_FEATURES = new Set([
  'implants', 'marketing', 'cases', 'leads', 'inventory', 'expenses', 'payroll', 'technicians',
]);

const enforceFeature = (feature) => {
  const clinicPlan = readClinicPlan();
  if (!planAllows(clinicPlan, feature)) {
    throw { code: 403, message: translate('remaining.api.planUpgradeRequired') };
  }
};

/**
 * Static Store - Performance Optimization Layer
 * Eliminates synchronous localStorage blocking by caching reads in memory.
 */
class StaticStore {
  static _cache = new Map();
  static _dirty = new Set();

  static get(key) {
    if (this._cache.has(key)) return this._cache.get(key);
    try {
      const data = localStorage.getItem(key);
      const parsed = data ? JSON.parse(data) : null;
      this._cache.set(key, parsed);
      return parsed;
    } catch { return null; }
  }

  static set(key, value) {
    this._cache.set(key, value);
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { console.warn('Storage error:', e.message); }
  }

  static clear(key) {
    this._cache.delete(key);
    localStorage.removeItem(key);
  }

  static flush() {
    this._cache.clear();
  }
}

/**
 * Request Cache - API so'rovlarni deduplicate qiladi
 * Bir xil so'rov 5 sekund ichida qayta qilinsa, Supabase ga bormaydi
 * Bu "qotib qolish" va ortiqcha loading ni kamaytiradi
 */
class RequestCache {
  static _cache = new Map();

  static getTTL(entity) {
    // Reference tables that change very rarely
    if (['User', 'Service', 'BotConfig'].includes(entity)) {
      return 300000; // 5 minutes
    }
    // Transactional tables that need relatively fresh updates
    // Oshirildi: 15 soniyadan 3 daqiqaga (180000ms). Sahifalararo tezkor o'tishni ta'minlaydi.
    // Har qanday o'zgartirish (create/update/delete) keshni avtomatik tozalaydi.
    return 180000; // 3 minutes
  }

  static flush() {
    this._cache.clear();
  }

  static getKey(entity, method, args) {
    try { return `${entity}:${method}:${JSON.stringify(args)}`; }
    catch { return `${entity}:${method}`; }
  }

  static get(key) {
    const entry = this._cache.get(key);
    if (!entry) return null;
    const entity = key.split(':')[0];
    const ttl = this.getTTL(entity);
    if (Date.now() - entry.time > ttl) {
      this._cache.delete(key);
      return null;
    }
    return entry.promise;
  }

  static set(key, promise) {
    const entity = key.split(':')[0];
    const ttl = this.getTTL(entity);
    this._cache.set(key, { promise, time: Date.now() });
    setTimeout(() => this._cache.delete(key), ttl + 100);
    return promise;
  }

  static invalidate(entity) {
    for (const key of this._cache.keys()) {
      if (key.startsWith(`${entity}:`)) this._cache.delete(key);
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('crm-context-updated', () => {
    RequestCache.flush();
    console.log('🔄 RLS Context updated, flushed API request cache.');
  });
}

async function readPatientById(id, projection) {
  let result;
  try {
    result = await supabase.from('patients').select(projection).eq('id', id).maybeSingle();
  } catch (error) {
    if (isNetworkFailure(error)) throw networkFailureError(error);
    throw error;
  }
  if (result?.error) {
    if (isNetworkFailure(result.error)) throw networkFailureError(result.error);
    throw result.error;
  }
  return result?.data || null;
}

/**
 * Hybrid Entity Loader - Supabase with localStorage fallback
 * Uses Supabase when available, falls back to localStorage for offline mode
 */
class HybridEntityLoader {
  constructor(entityName) {
    this.entityName = entityName;
    this.useSupabase = !!import.meta.env.VITE_SUPABASE_URL;
    // Memory cache for record enrichment results to avoid repeated JSON.parse/merge in same render cycle
    this._enrichmentCache = new Map();
  }

  _projection() {
    if (this.entityName !== 'User') return '*';
    return USER_PUBLIC_COLUMNS.join(',');
  }

  /**
   * List rows skip the portrait. Payments skip only receipt_url.
   * patients has doctor_id, not doctor_name. payments has no plan_id;
   * the plan link is in notes and form_data.
   */
  _listProjection() {
    if (this.entityName === 'Patient') {
      return [
        'id', 'clinic_id', 'branch_id', 'full_name', 'first_name', 'last_name', 'phone',
        'phone_secondary', 'email', 'birth_date', 'gender', 'address', 'city', 'region',
        'status', 'source', 'notes', 'last_visit', 'total_paid', 'total_debt',
        'created_date', 'updated_date', 'card_number', 'comment', 'contact',
        'discount_percent', 'important_info', 'main_treatment_provider', 'payer',
        'registration_date', 'doctor_id',
      ].join(',');
    }
    if (this.entityName === 'Payment') {
      return [
        'id', 'clinic_id', 'branch_id', 'patient_id', 'patient_name', 'doctor_id',
        'doctor_name', 'commission_rate', 'doctor_commission', 'amount', 'date',
        'payment_method', 'method', 'type', 'category', 'description', 'notes',
        'form_data', 'paid_services', 'total_price', 'paid_amount', 'debt_amount',
        'discount', 'service_name', 'created_date', 'created_at', 'updated_date',
      ].join(',');
    }
    return this._projection();
  }

  _userProtectedColumn(column) {
    return this.entityName === 'User' && ['password', 'role', 'username', 'clinic_id', 'id'].includes(column);
  }

  _getClinicId() {
    return (
      localStorage.getItem('current_clinic_id') ||
      localStorage.getItem('clinic_id') ||
      'default_clinic'
    );
  }

  async _checkAccess() {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('crm_billing_only') === '1') {
      const denied = new Error("Tarif muddati tugagan");
      denied.code = 402;
      throw denied;
    }
    await assertClinicNotExpired();
    const featureMap = {
      'Patient': 'patients',
      'Appointment': 'appointments',
      'Payment': 'payments',
      'Recall': 'recalls',
      'Lead': 'leads',
      'Implant': 'implants',
      'ImplantBrand': 'implants',
      'Case': 'cases',
      'CaseCategory': 'cases',
      'Technician': 'technicians',
      'TechnicianJob': 'technicians',
      'Inventory': 'inventory',
      'Expense': 'expenses',
      'Payroll': 'payroll'
    };

    const feature = featureMap[this.entityName];
    if (!feature) return;
    if (SERVER_GATED_FEATURES.has(feature)) {
      await assertServerFeature(feature);
      return;
    }
    enforceFeature(feature);
  }

  _techFields() {
    if (this.entityName === 'ImplantBrand') {
      return ['name', 'code', 'initial_stock', 'added_stock', 'country', 'model', 'notes', 'price', 'is_active', 'created_date', 'clinic_id'];
    }
    if (this.entityName === 'TreatmentPlan') {
      return ['name', 'patient_name', 'status', 'priority', 'tooth_number', 'services', 'total_price', 'start_date', 'notes', 'installment_plan', 'paid_amount', 'doctor_id', 'doctor_name'];
    }
    if (this.entityName === 'Implant') {
      return ['firma', 'firma_custom', 'brend', 'diameter', 'length', 'lot_number',
              'torque', 'isq', 'bone_type', 'implant_type', 'doctor',
              'extra_services', 'tooth_numbers', 'timeline', 'audit_log',
              'complications', 'xray_urls', 'passport_url', 'reminder_months', 'reminder_date',
              'tooth_data', 'tooth_data_map', 'placement_date', 'lifecycle_status', 'tooth_id',
              'service_name', 'hizmat_turi', 'price', 'narxi', 'factura', 'extra_service_prices',
              'stage_items', 'services_list', 'stage_media'];
    }
    if (this.entityName === 'Payment') {
      // paid_services: which plan services a payment was made for (hidden in notes, decoded on read)
      return ['doctor_id', 'commission_rate', 'patient_name', 'category', 'debt_amount', 'method', 'paid_services'];
    }
    if (this.entityName === 'User') {
      // MUHIM: username va password notes'ga ENCODE QILINMASIN!
      // Ular doim to'g'ridan-to'g'ri DB ustunlarida saqlanishi kerak
      // Aks holda login ishlamaydi
      return [
        'phone',
        'specialty',
        'commission_rate',
        'base_salary',
        'full_name',
        'name',
        'role',
        'workingHours',
        'page_access',
        'show_on_schedule',
        'avatar_url',
        'photo_url',
        'photo',
        'avatar',
        'image',
        'salary_type',
        'is_active',
        'color',
        'telegram_chat_id'
      ];
    }
    if (this.entityName === 'Recall') {
      return ['patient_name', 'patient_phone', 'type', 'type_label', 'status', 'recall_date', 'notes'];
    }
    if (this.entityName === 'TechnicianJob') {
      return ['patient_name', 'patient_id', 'doctor_name', 'doctor_id', 'technician_name', 'technician_id', 'tooth_number', 'work_type', 'construction_type', 'shade', 'status', 'deadline', 'impression_date', 'cost', 'notes', 'photo_urls'];
    }
    if (this.entityName === 'Technician') {
      return ['name', 'phone', 'specialization', 'is_active', 'created_date'];
    }
    if (this.entityName === 'Appointment') {
      return [
        'patient_name',
        'patient_phone',
        'doctor_name',
        'service_name',
        'price',
        'duration',
        'status',
        'notes',
        'date',
        'time',
        'confirmation_status',
        'confirmation_sent_at',
        'confirmation_requested_at',
        'confirmation_response_at',
        'confirmation_response_channel',
        'confirmation_follow_up_choice',
        'confirmation_message_id',
        'tooth_number',
      ];
    }
    if (this.entityName === 'Lead') {
      return ['name', 'phone', 'email', 'source', 'status', 'notes', 'assigned_to'];
    }
    if (this.entityName === 'ScheduledNotification') {
      return ['patient_id', 'patient_name', 'message', 'scheduled_at', 'channel', 'status', 'type', 'appointment_id', 'chat_id'];
    }
    if (this.entityName === 'BotConfig') {
      return ['botToken', 'botUsername', 'isActive', 'welcomeMessage', 'availableServices', 'workingHours', 'bookingAdvanceDays', 'slotDuration', 'requirePhone', 'allowSameDay', 'leadChatId', 'lead_chat_id'];
    }
    if (this.entityName === 'Patient') {
      // photo_url is a real TEXT column. Packing it into notes duplicated a
      // multi-megabyte data URL onto every later patient write.
      return ['full_name', 'phone', 'email', 'birth_date', 'gender', 'address', 'city', 'status', 'notes', 'source', 'first_name', 'last_name', 'total_paid', 'total_debt', 'telegram_chat_id', 'telegram_username', 'phone_secondary', 'important_info', 'comment', 'payer', 'discount_percent', 'contact', 'main_treatment_provider', 'card_number', 'registration_date'];
    }
    if (this.entityName === 'Case') {
      // Live cases table has these columns directly and has no notes column.
      // Packing them into notes made the insert fail, then the row was stored only in the browser.
      return [];
    }
    if (this.entityName === 'CaseCategory') {
      return ['name', 'notes'];
    }
    return [];
  }

  // Encode all tech data into the notes string for guaranteed Supabase persistence  
  _encodeNotes(payload) {
    if (this.entityName === 'Patient' && payload && typeof payload.notes === 'string') {
      const notes = stripPackedPhoto(payload.notes);
      if (notes !== payload.notes) payload = { ...payload, notes };
    }
    const fields = this._techFields();
    if (fields.length === 0) return payload;
    
    const techData = {};
    fields.forEach(f => {
      if (payload[f] !== undefined && payload[f] !== null && payload[f] !== '') {
        techData[f] = payload[f];
      }
    });
    
    if (Object.keys(techData).length === 0) return this._finishUserNotes(payload);
    const userNotes = payload.notes || '';
    
    // Don't double-encode. Merge the new tech fields into the block already in notes
    // instead of dropping them (a stale appointment status in notes used to survive the save).
    if (typeof userNotes === 'string' && userNotes.startsWith('[TECH_DATA]')) {
      const endIdx = userNotes.indexOf('[END_TECH]');
      if (endIdx === -1) return this._finishUserNotes(payload);
      try {
        const existing = JSON.parse(userNotes.substring(11, endIdx));
        const rest = userNotes.substring(endIdx + 10).replace(/^\n/, '');
        const mergedTech = '[TECH_DATA]' + JSON.stringify({ ...existing, ...techData }) + '[END_TECH]' + (rest ? '\n' + rest : '');
        return this._finishUserNotes({ ...payload, notes: mergedTech });
      } catch {
        return this._finishUserNotes(payload);
      }
    }
    
    const encoded = '[TECH_DATA]' + JSON.stringify(techData) + '[END_TECH]' + (userNotes ? '\n' + userNotes : '');
    return this._finishUserNotes({ ...payload, notes: encoded });
  }

  _finishUserNotes(payload) {
    if (this.entityName !== 'User' || !payload || typeof payload.notes !== 'string') return payload;
    return { ...payload, notes: scrubTechNotes(payload.notes) };
  }

  // Decode tech fields from notes when reading from Supabase
  _decodeNotes(record) {
    if (!record) return record;
    const fields = this._techFields();
    if (fields.length === 0) return record;
    
    const notes = record.notes || '';
    if (!notes.startsWith('[TECH_DATA]')) return record;
    
    try {
      const endIdx = notes.indexOf('[END_TECH]');
      if (endIdx === -1) return record;
      const jsonStr = notes.substring(11, endIdx); // 11 = '[TECH_DATA]'.length
      const techData = JSON.parse(jsonStr);
      const userNotes = notes.substring(endIdx + 10).replace(/^\n/, ''); // 10 = '[END_TECH]'.length
      const merged = { ...record, notes: this.entityName === 'User' ? scrubTechNotes(userNotes) : userNotes };
      
      // Fill in missing fields from the encoded tech data. Never copy a password.
      Object.entries(techData).forEach(([k, v]) => {
        if (k === 'password' || k === 'password_hash' || k === 'parol' || k === 'pwd') return;
        if (merged[k] == null || merged[k] === '') {
          if (k === 'images' && typeof v === 'string' && v.startsWith('{')) {
            try { merged[k] = JSON.parse(v); } catch { merged[k] = v; }
          } else if (k === 'tags' && typeof v === 'string' && v.startsWith('[')) {
            try { merged[k] = JSON.parse(v); } catch { merged[k] = v; }
          } else {
            merged[k] = v;
          }
        }
      });
      return merged;
    } catch (e) {
      return record;
    }
  }

  _enrich(records) {
    if (!Array.isArray(records) || records.length === 0) return records;
    
    // Performance: Clear transient enrichment cache only if records change significantly (e.g. new list)
    // For now we use it as a per-list-call cache
    const cache = new Map();
    const result = [];
    const seen = new Set();

    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      if (!r.id || seen.has(r.id)) continue;
      if (this.entityName === 'Xray' && isClinicCaseRow(r)) continue;
      seen.add(r.id);

      // 1. Decode notes (Tech fields)
      let enriched = this._decodeNotes(r);

      // 2. Merge with deep local data if exists
      const local = this._getDeepLocal(enriched.id);
      if (local) {
        enriched = { ...local, ...enriched };
      }

      // Braces/bridge stored as catalog price × tooth count bill once.
      // Server columns win over a stale local copy, then this collapses the lines.
      if (this.entityName === 'TreatmentPlan') {
        const oncePriced = normalizeOncePricedPlan(enriched);
        if (oncePricingChanged(enriched, oncePriced) || staleEncodedOnceTotal(r.notes, oncePriced)) {
          enriched = markOncePricingDirty(oncePriced);
        }
      }

      if (this.entityName === 'Implant') enriched = normalizeImplantRead(enriched);
      if (this.entityName === 'Inventory') enriched = normalizeInventoryRead(enriched);
      // The appointments.status column is the saved value. Notes must not hide a PATCH.
      if (this.entityName === 'Appointment' && r && Object.prototype.hasOwnProperty.call(r, 'status') && r.status) {
        enriched = { ...enriched, status: r.status };
      }

      // 3. Entity-specific field normalization
      if (this.entityName === 'Case') {
        if (typeof enriched.tags === 'string') {
          try { enriched.tags = JSON.parse(enriched.tags); }
          catch { enriched.tags = enriched.tags ? [enriched.tags] : []; }
        }
        if (!Array.isArray(enriched.tags)) {
          enriched.tags = enriched.tags ? [enriched.tags] : [];
        }
        if (typeof enriched.images === 'string') {
          try { enriched.images = JSON.parse(enriched.images); }
          catch { enriched.images = { after: enriched.images }; }
        }
        if (!enriched.images || typeof enriched.images !== 'object') {
          enriched.images = {
            before: enriched.image_before || '',
            after: enriched.image_after || ''
          };
        }
      }
      
      result.push(enriched);
    }

    return this.entityName === 'User' ? visibleStaffList(result.map(applyStaffOverride)) : result;
  }

  _getDeepLocal(id) {
    if (this.entityName === 'Service' || this.entityName === 'Note') return null;
    const cacheKey = `${this.entityName.toLowerCase()}_full_data_${id}`;
    return StaticStore.get(cacheKey);
  }

  _saveDeepLocal(record) {
    if (this.entityName === 'Service' || this.entityName === 'Note') return;
    const cacheKey = `${this.entityName.toLowerCase()}_full_data_${record.id}`;
    StaticStore.set(cacheKey, this.entityName === 'User' ? visibleStaffRow(record) : record);
  }

  _getDeepLocalRecords(specificClinicId = null) {
    if (this.entityName === 'Service' || this.entityName === 'Note') return [];

    const clinicId = specificClinicId || this._getClinicId();
    const prefix = `${this.entityName.toLowerCase()}_full_data_`;

    try {
      const records = [];
      const keys = Object.keys(localStorage).filter(key => key.startsWith(prefix));

      keys.forEach((key) => {
        const record = StaticStore.get(key);
        if (!record || !record.id) return;

        const recordClinicId = record.clinic_id || clinicId;
        if (specificClinicId && String(recordClinicId) !== String(clinicId)) return;
        if (!specificClinicId && String(recordClinicId) !== String(clinicId)) return;

        records.push(record);
      });

      const uniqueMap = new Map();
      records.forEach((record) => {
        if (!uniqueMap.has(record.id)) {
          uniqueMap.set(record.id, record);
        }
      });

      return Array.from(uniqueMap.values());
    } catch (error) {
      console.warn(`Failed to recover deep local ${this.entityName} records:`, error?.message || error);
      return [];
    }
  }

  // Supabase methods
  async count(conditions = {}) {
    await this._checkAccess();
    if (!this.useSupabase) return (await this.list()).length;
    if (this.entityName === 'User') {
      const rows = await this.filter(conditions, null, 5000);
      return rows.length;
    }
    try {
      const clinicId = this._getClinicId();
      const buildCount = () => {
        let query = supabase.from(this._getTableName()).select('id', { count: 'exact', head: true }).eq('clinic_id', clinicId);
        Object.entries(conditions).forEach(([k, v]) => {
          if (v != null) query = query.eq(k, v);
        });
        return this._scopeQuery(query);
      };
      let { count, error } = await buildCount();
      if (error && /branch_id/i.test(String(error.message || ''))) {
        rememberAbsentColumn(this._getTableName(), error);
        let retry = supabase.from(this._getTableName()).select('id', { count: 'exact', head: true }).eq('clinic_id', clinicId);
        Object.entries(conditions).forEach(([k, v]) => {
          if (v != null) retry = retry.eq(k, v);
        });
        ({ count, error } = await retry);
      }
      if (error) throw error;
      return count || 0;
    } catch (error) {
      if (error?.code === 402) throw error;
      console.error(`Error counting ${this.entityName}:`, error);
      return this._scoped(await this._localStorageFilter(conditions)).length;
    }
  }

  _scoped(rows) {
    if (!BRANCH_SCOPED_ENTITIES.has(this.entityName)) return rows;
    const storage = typeof localStorage === 'undefined' ? null : localStorage;
    return scopeRowsToBranch(rows, branchScopeFromStorage(storage));
  }

  _scopeQuery(query) {
    if (!query || !BRANCH_SCOPED_ENTITIES.has(this.entityName)) return query;
    if (absentColumnSet(this._getTableName()).has('branch_id')) return query;
    const storage = typeof localStorage === 'undefined' ? null : localStorage;
    const clause = branchQueryOr(branchScopeFromStorage(storage));
    return clause ? query.or(clause) : query;
  }

  async list(orderBy = '-created_date', limit = 100, offset = 0) {
    await this._checkAccess();
    const storage = typeof localStorage === 'undefined' ? null : localStorage;
    const branchKey = BRANCH_SCOPED_ENTITIES.has(this.entityName) ? JSON.stringify(branchScopeFromStorage(storage)) : '';
    if (!this.useSupabase) return this._scoped(this._localStorageList(orderBy, limit));

    // Request deduplication cache - bir xil so'rov 5 sek ichida qayta Supabase ga bormaydi
    const cacheKey = RequestCache.getKey(this.entityName, 'list', [orderBy, limit, offset, branchKey]);
    const cached = RequestCache.get(cacheKey);
    if (cached) return cached;

    const promise = this._doList(orderBy, limit, offset).then((rows) => this._scoped(rows));
    return RequestCache.set(cacheKey, promise);
  }

  async _doList(orderBy = '-created_date', limit = 100, offset = 0) {
    if (this.entityName !== 'BotConfig' && this.entityName !== 'ImplantBrand') {
      const session = await readAuthSession();
      if (!session) return [];
    }
    if (this.entityName === 'Case') {
      return listServerCases(this._getClinicId());
    }
    if (this.entityName === 'ImplantBrand') {
      return this._localStorageList(orderBy, limit);
    }
    if (this.entityName === 'User') {
      const staff = await clinicStaffRowsOrSelf();
      const serverRows = staff.rows;
      if (serverRows) {
        const clinicId = this._getClinicId();
        const merged = [...serverRows];
        if (staff.selfOnly) {
          return visibleStaffList(sortStaffRows(merged, orderBy).slice(offset, offset + limit).map(applyStaffOverride));
        }
        try {
          const sysUsers = JSON.parse(localStorage.getItem('system_users') || '[]');
          const mockUsers = JSON.parse(localStorage.getItem(`mock_db_${clinicId}_User`) || '[]');
          [...sysUsers, ...mockUsers].forEach((lu) => {
            if (String(lu.clinic_id) !== String(clinicId)) return;
            if (!merged.find((mu) => String(mu.id) === String(lu.id))) merged.push(lu);
          });
        } catch { /* local staff cache unavailable */ }
        return visibleStaffList(sortStaffRows(merged, orderBy).slice(offset, offset + limit).map(applyStaffOverride));
      }
    }
    try {
      const clinicId = this._getClinicId();
      
      // TECH_DATA ichida saqlanadigan ustunlar - DB da ORDER BY ishlamaydi
      // Bu ustunlar bilan order qilishga urinilsa, created_date ga fallback qilinadi
      const TECH_DATA_FIELDS = new Set([
        'full_name', 'name', 'phone', 'email', 'date', 'patient_name',
        'doctor_name', 'service_name', 'category', 'source', 'status',
        'assigned_to', 'type', 'total_paid', 'total_debt', 'specialty',
        'title', 'description', 'address', 'city', 'gender'
      ]);

      const rawOrder = orderBy.startsWith('-') ? orderBy.substring(1) : orderBy;
      const preferCreatedAt = this.entityName === 'User' || this.entityName === 'Clinic';
      const tableForOrder = this._getTableName();
      const indexedDate = sqlOrderColumn(this.entityName, rawOrder);
      let actualOrder = indexedDate || (preferCreatedAt
        ? 'created_at'
        : (TECH_DATA_FIELDS.has(rawOrder) || absentColumnSet(tableForOrder).has(rawOrder) ? 'created_date' : rawOrder));
      if (absentColumnSet(tableForOrder).has(actualOrder)) {
        actualOrder = preferCreatedAt ? 'created_at' : 'created_date';
      }
      const ascending = preferCreatedAt ? false : !orderBy.startsWith('-');
      const tableName = this._getTableName();
      const isMultiplexed = this.entityName === 'Note';

      const buildBaseQuery = () => {
        if (isMultiplexed) {
          return supabase.from('notes').select('*').eq('clinic_id', clinicId);
        }
        let q = supabase.from(tableName).select(this._listProjection());
        // BotConfig: ko‘p klinika uchun bitta bot ishlatilishi mumkin.
        if (this.entityName !== 'BotConfig') {
          q = q.eq('clinic_id', clinicId);
        }
        return q;
      };

      const isMissingColumnError = (err) =>
        !!(err && (
          err.code === '42703' ||
          err.code === 'PGRST204' ||
          err.message?.includes('column') ||
          err.message?.includes('does not exist')
        ));

      let { data, error } = await this._scopeQuery(buildBaseQuery())
        .order(actualOrder, { ascending })
        .range(offset, offset + limit - 1);

      if (error && (error.code === '42703' || String(error.message || '').includes('42703'))) {
        console.warn(`[${this.entityName}] list select returned 42703 (${error.message}). Retrying once with select *.`);
        let star = supabase.from(tableName).select('*');
        if (this.entityName !== 'BotConfig') star = star.eq('clinic_id', clinicId);
        const wide = await this._scopeQuery(star).order(actualOrder, { ascending }).range(offset, offset + limit - 1);
        data = wide.data;
        error = wide.error;
      }

      if (isMissingColumnError(error) && /branch_id/i.test(String(error?.message || ''))) {
        rememberAbsentColumn(tableName, error);
        const droppedBranch = await buildBaseQuery()
          .order(actualOrder, { ascending })
          .range(offset, offset + limit - 1);
        data = droppedBranch.data;
        error = droppedBranch.error;
      }

      // Align to the real schema: implants (and similar tables) use created_date, not created_at.
      if (isMissingColumnError(error)) {
        rememberAbsentColumn(tableName, error);
        const altOrder = actualOrder === 'created_at' ? 'created_date' : (absentColumnSet(tableName).has('created_at') ? null : 'created_date');
        console.warn(`[${this.entityName}] Column '${actualOrder}' not found, retrying with ${altOrder || 'no order'}`);
        if (!altOrder) {
          const fallbackRes2 = await this._scopeQuery(buildBaseQuery()).range(offset, offset + limit - 1);
          data = fallbackRes2.data;
          error = fallbackRes2.error;
        } else {
        const fallbackRes = await this._scopeQuery(buildBaseQuery())
          .order(altOrder, { ascending: false })
          .range(offset, offset + limit - 1);

        if (fallbackRes.error) {
          console.warn(`[${this.entityName}] Timestamp columns missing, retrying without ordering`);
          const fallbackRes2 = await this._scopeQuery(buildBaseQuery()).range(offset, offset + limit - 1);
          data = fallbackRes2.data;
          error = fallbackRes2.error;
        } else {
          data = fallbackRes.data;
          error = fallbackRes.error;
        }
        }
      }
      
      if (error) throw error;

      // Auto-seed Services if completely empty
      if (this.entityName === 'Service' && (!data || data.length === 0)) {
        await this._seedDefaultServices(clinicId);
        const seeded = await this._scopeQuery(buildBaseQuery())
          .order(actualOrder, { ascending })
          .range(offset, offset + limit - 1);
        if (!seeded.error) data = seeded.data || [];
        else return await this._localStorageList(orderBy, limit);
      }

      // Enrich with decoding and local cache
      const enriched = this._enrich(data || []);
      
      // Local filtering for multiplexed tables (derived from [TECH_DATA] payload)
      if (isMultiplexed) {
        let filtered = [];
        if (this.entityName === 'TechnicianJob') filtered = enriched.filter(e => e.entity_type === 'technician_job');
        if (this.entityName === 'Technician') filtered = enriched.filter(e => e.entity_type === 'technician');
        if (this.entityName === 'Note') filtered = enriched.filter(e => !e.entity_type);
        
        // Apply manual descending sort to compensate for dropped .order()
        return filtered.sort((a, b) => {
          const dA = a.created_date || a.created_at || '';
          const dB = b.created_date || b.created_at || '';
          return dB.localeCompare(dA);
        });
      }
      
      // For Recall: merge with any recent local creations that might not be in DB yet
      if (this.entityName === 'Recall') {
        const localData = this._localStorageList(orderBy, limit);
        const merged = [...enriched];
        localData.forEach(lr => {
          if (!merged.find(mr => mr.id === lr.id)) {
            merged.push(lr);
          }
        });
        return merged;
      }

      // For BotConfig: Supabase’da yo‘q bo‘lsa ham localStorage’dagi configni ko‘rsatish
      // (Telegram bot havolasi topilmay qolmasligi uchun)
      if (this.entityName === 'BotConfig') {
        const localData = this._localStorageList(orderBy, limit);
        const merged = [...enriched];
        localData.forEach(lr => {
          if (!merged.find(mr => mr.id === lr.id)) {
            merged.push(lr);
          }
        });
        return merged;
      }

      if (this.entityName === 'CaseCategory') {
        const localData = this._localStorageList(orderBy, limit);
        const merged = [...enriched];
        localData.forEach(lr => {
          if (!merged.find(mr => mr.id === lr.id)) {
            merged.push(lr);
          }
        });
        return merged;
      }

      // For User: merge with auth system users and mock DB users
      // This prevents doctors from disappearing in Appointments/Payments tabs when Supabase hasn't synced
      if (this.entityName === 'User') {
        const merged = [...enriched];
        try {
          const sysUsersRaw = localStorage.getItem('system_users');
          const mockUsersRaw = localStorage.getItem(`mock_db_${clinicId}_User`);
          const sysUsers = sysUsersRaw ? JSON.parse(sysUsersRaw) : [];
          const mockUsers = mockUsersRaw ? JSON.parse(mockUsersRaw) : [];
          
          [...sysUsers, ...mockUsers].forEach(lu => {
            const username = String(lu.username || '').trim().toLowerCase();
            const label = String(lu.name || lu.full_name || '').trim().toLowerCase();
            const exists = merged.some((mu) => (
              String(mu.id) === String(lu.id)
              || (username && String(mu.username || '').trim().toLowerCase() === username)
              || (label && String(mu.name || mu.full_name || '').trim().toLowerCase() === label)
            ));
            if (String(lu.clinic_id) === String(clinicId) && !exists) {
              merged.push(lu);
            }
          });
        } catch (e) { /* ignore */ }
        return visibleStaffList(merged);
      }

      return enriched;
    } catch (error) {
      if (error?.code === 402 || error?.code === 'staff_list_unavailable') throw error;
      // implant_brands may be absent on older Supabase schemas — local fallback is expected
      if (this.entityName === 'ImplantBrand') {
        console.warn(`[ImplantBrand] using local store (${error?.message || error})`);
      } else if (error?.name === 'AbortError' || /Failed to fetch|aborted/i.test(String(error?.message || error))) {
        // Sahifa almashganda bekor qilingan so'rov — xato emas
        console.warn(`[${this.entityName}] request cancelled`);
      } else {
        console.error(`Error fetching ${this.entityName}:`, error);
      }
      return this._localStorageList(orderBy, limit);
    }
  }

  _getSearchFields() {
    switch(this.entityName) {
      case 'Patient': return ['full_name', 'notes', 'phone', 'id'];
      case 'Lead': return ['name', 'notes', 'phone'];
      case 'Appointment': return ['patient_name', 'doctor_name', 'service_name', 'notes'];
      case 'Payment': return ['patient_name', 'category', 'notes'];
      case 'Inventory': return ['name', 'category', 'notes'];
      case 'Case': return ['patientname', 'doctor', 'description', 'notes'];
      default: return ['notes', 'name', 'title'];
    }
  }

  async search(queryStr, limit = 50, offset = 0) {
    await this._checkAccess();
    if (!this.useSupabase || !queryStr) return this.list('-created_date', limit, offset);
    try {
      const clinicId = this._getClinicId();
      const tableName = this._getTableName();
      
      const searchFields = this._getSearchFields();
      
      // Filter out fields that might not exist in the basic table schema if necessary, 
      // but notes almost always exists as the bucket for everything else
      const orFilter = searchFields.map(f => `${f}.ilike.%${queryStr}%`).join(',');

      let query = this._scopeQuery(supabase
        .from(tableName)
        .select(this._projection())
        .eq('clinic_id', clinicId)
        .or(orFilter))
        .order('id', { ascending: false })
        .range(offset, offset + limit - 1);

      const { data, error } = await query;
      if (error) {
        console.warn('Search query failed, falling back to basic list:', error);
        return this.list('-created_date', limit, offset);
      }
      return this._scoped(this._enrich(data || []));
    } catch (e) {
      if (e?.code === 402) throw e;
      console.error('Search error:', e);
      return [];
    }
  }

  async filter(conditions, orderBy = null, limit = 100, offset = 0) {
    await this._checkAccess();
    if (!this.useSupabase) return this._scoped(this._localStorageFilter(conditions, orderBy, limit));
    
    // Request deduplication cache - bir xil filter 5 sek ichida qayta Supabase ga bormaydi
    const storage = typeof localStorage === 'undefined' ? null : localStorage;
    const branchKey = BRANCH_SCOPED_ENTITIES.has(this.entityName) ? JSON.stringify(branchScopeFromStorage(storage)) : '';
    const cacheKey = RequestCache.getKey(this.entityName, 'filter', [conditions, orderBy, limit, offset, branchKey]);
    const cached = RequestCache.get(cacheKey);
    if (cached) return cached;

    const promise = this._doFilter(conditions, orderBy, limit, offset).then((rows) => this._scoped(rows));
    return RequestCache.set(cacheKey, promise);
  }

  async _doFilter(conditions, orderBy = null, limit = 100, offset = 0) {
    if (this.entityName !== 'BotConfig' && this.entityName !== 'Case') {
      const session = await readAuthSession();
      if (!session) return [];
    }
    if (this.entityName === 'Case') {
      const rows = await listServerCases(conditions.clinic_id || this._getClinicId());
      return rows.filter((row) => Object.entries(conditions).every(([key, value]) => {
        if (key === 'clinic_id' || value == null) return true;
        return String(row?.[key] ?? '') === String(value);
      })).slice(offset, offset + limit);
    }
    if (this.entityName === 'User') {
      const staff = await clinicStaffRowsOrSelf();
      const serverRows = staff.rows;
      if (serverRows) {
        const filtered = serverRows.filter((row) => Object.entries(conditions || {}).every(([key, value]) => {
          if (value == null) return true;
          return String(row?.[key] ?? '') === String(value);
        }));
        return visibleStaffList(sortStaffRows(filtered, orderBy || 'name').slice(offset, offset + limit).map(applyStaffOverride));
      }
    }
    try {
      const clinicId = conditions.clinic_id || this._getClinicId();
      
      let query = supabase
        .from(this._getTableName())
        .select(this._projection());
      
      // BotConfig: default holatda klinika bo‘yicha filter qilmaymiz (global bot support)
      // Agar caller aniq clinic_id bersa, shu holatda filter qiladi.
      if (this.entityName !== 'BotConfig' || conditions.clinic_id) {
        query = query.eq('clinic_id', clinicId);
      }
      
      const tableName = this._getTableName();
      const absent = absentColumnSet(tableName);
      const localConditions = {};
      Object.entries(conditions).forEach(([key, value]) => {
        if (key === 'clinic_id') return;
        if (absent.has(key)) localConditions[key] = value;
        else query = query.eq(key, value);
      });
      
      const rawOrder = orderBy ? (orderBy.startsWith('-') ? orderBy.substring(1) : orderBy) : '';
      const safeOrder = !rawOrder || absent.has(rawOrder) ? 'created_date' : rawOrder;
      if (orderBy && !absent.has(safeOrder)) {
        query = query.order(safeOrder, { ascending: !String(orderBy).startsWith('-') });
      } else if (orderBy) {
        query = query.order('created_date', { ascending: false });
      }

      query = this._scopeQuery(query);
      let { data, error } = await query.range(offset, offset + limit - 1);
      if (error && /branch_id/i.test(String(error?.message || '')) && (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('column') || error.message?.includes('does not exist'))) {
        rememberAbsentColumn(tableName, error);
        let retry = supabase.from(tableName).select(this._projection());
        if (this.entityName !== 'BotConfig' || conditions.clinic_id) retry = retry.eq('clinic_id', clinicId);
        Object.entries(conditions).forEach(([key, value]) => {
          if (key !== 'clinic_id' && !absent.has(key)) retry = retry.eq(key, value);
        });
        if (orderBy) retry = retry.order(absent.has(safeOrder) ? 'created_date' : safeOrder, { ascending: !String(orderBy).startsWith('-') });
        const dropped = await retry.range(offset, offset + limit - 1);
        data = dropped.data;
        error = dropped.error;
      }
      if (error && (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('column') || error.message?.includes('does not exist'))) {
        const missing = rememberAbsentColumn(tableName, error);
        if (missing) localConditions[missing] = conditions[missing];
        let retry = supabase.from(tableName).select(this._projection());
        if (this.entityName !== 'BotConfig' || conditions.clinic_id) {
          retry = retry.eq('clinic_id', clinicId);
        }
        Object.entries(conditions).forEach(([key, value]) => {
          if (key !== 'clinic_id' && !absent.has(key)) retry = retry.eq(key, value);
        });
        const fallback = await retry.order('created_date', { ascending: false }).range(offset, offset + limit - 1);
        if (fallback.error) {
          const unordered = await retry.range(offset, offset + limit - 1);
          data = unordered.data;
          error = unordered.error;
        } else {
          data = fallback.data;
          error = fallback.error;
        }
      }
      if (error) throw error;
      
      // Enrich with decoding and local cache
      let enriched = this._enrich(data || []);
      const localKeys = Object.keys(localConditions);
      if (localKeys.length) {
        enriched = enriched.filter((row) => localKeys.every((key) => String(row?.[key] ?? '') === String(localConditions[key] ?? '')));
      }

      // BotConfig: Supabase’dan bo‘sh kelsa ham localStorage bilan merge qilish
      if (this.entityName === 'BotConfig') {
        const localData = this._localStorageFilter(conditions, orderBy, limit);
        const merged = [...enriched];
        localData.forEach(lr => {
          if (!merged.find(mr => mr.id === lr.id)) merged.push(lr);
        });
        return merged;
      }

      // For User: merge with auth system users and mock DB users
      // Consistent with .list method logic
      if (this.entityName === 'User') {
        const merged = [...enriched];
        try {
          const clinicId = conditions.clinic_id || this._getClinicId();
          const sysUsersRaw = localStorage.getItem('system_users');
          const mockUsersRaw = localStorage.getItem(`mock_db_${clinicId}_User`);
          const sysUsers = sysUsersRaw ? JSON.parse(sysUsersRaw) : [];
          const mockUsers = mockUsersRaw ? JSON.parse(mockUsersRaw) : [];
          
          [...sysUsers, ...mockUsers].forEach(lu => {
            if (String(lu.clinic_id) === String(clinicId) && !merged.find(mu => mu.id === lu.id)) {
              // Apply local filtering for role if present in conditions
              if (conditions.role && lu.role !== conditions.role) return;
              merged.push(lu);
            }
          });
        } catch (e) { /* ignore */ }
        return visibleStaffList(merged);
      }

      return enriched;
    } catch (error) {
      if (error?.code === 402 || error?.code === 'staff_list_unavailable') throw error;
      console.error(`Error filtering ${this.entityName}:`, error);
      return this._localStorageFilter(conditions, orderBy, limit);
    }
  }

  async get(id) {
    if (!id) return null;
    try {
      const records = await this.filter({ id }, null, 1);
      return records && records.length > 0 ? records[0] : null;
    } catch (e) {
      console.warn(`Error in ${this.entityName}.get(${id}):`, e);
      return null;
    }
  }

  async getById(id) {
    return this.get(id);
  }

  async findById(id) {
    return this.get(id);
  }

  _failCreate(error, options) {
    const wrapped = isNetworkFailure(error)
      ? (error?.code === 'network' ? error : networkFailureError(error))
      : error;
    if (!wrapped?.notified) notifyEntityWrite('create', wrapped, options);
    throw wrapped;
  }

  _acceptExistingPatient(existing, options) {
    const enriched = this._enrich([existing])[0] || existing;
    this._saveDeepLocal(enriched);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));
    notifyEntityWrite('create', null, options);
    return enriched;
  }

  async create(payload, options) {
    await this._checkAccess();
    if (this.entityName === 'User' && (payload?.password || staffGrantedWritesViaServer())) {
      const encoded = this._encodeNotes({ ...payload, clinic_id: payload.clinic_id || this._getClinicId() });
      const saved = await saveStaffOnServer(encoded);
      return sanitizeUser(this._decodeNotes(saved || encoded));
    }
    if (this.entityName === 'ImplantBrand') {
      const row = { id: payload?.id || `brand_${Date.now()}`, ...payload, clinic_id: this._getClinicId(), is_active: true };
      const data = this._getData();
      data.push(row);
      this._setData(data);
      return row;
    }
    RequestCache.invalidate(this.entityName);
    let incoming;
    try {
      incoming = prepareEntityDateWrites(this.entityName, { ...payload });
    } catch (error) {
      this._failCreate(error, options);
    }
    if (this.entityName === 'User') delete incoming.password;
    if (this.entityName === 'Payment') incoming = sanitizePaymentWrite(incoming);
    if (this.entityName === 'Case') {
      if (!this.useSupabase) {
        throw new Error(translate('remaining.api.caseSaveNoServer'));
      }
      const clinicId = incoming.clinic_id || this._getClinicId();
      const saved = await createCaseOnServer({ ...incoming, clinic_id: clinicId }, clinicId);
      RequestCache.invalidate('Xray');
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));
      return saved;
    }
    if (!this.useSupabase) {
      if (
        this.entityName === 'ScheduledNotification'
        && typeof localStorage !== 'undefined'
        && localStorage.getItem('__qa_fail_scheduled_notification') === '1'
      ) {
        throw new Error('mock reminder failure');
      }
      const created = this._localStorageCreate(incoming);
      RequestCache.invalidate(this.entityName);
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));
      return this.entityName === 'User' ? sanitizeUser(created) : created;
    }

    if (BRANCH_SCOPED_ENTITIES.has(this.entityName) && (incoming.branch_id == null || incoming.branch_id === '')) {
      const branchId = branchIdForWrite(typeof localStorage === 'undefined' ? null : localStorage);
      if (branchId) incoming.branch_id = branchId;
    }
    if (PATIENT_BRANCH_ENTITIES.has(this.entityName) && incoming.patient_id) {
      try {
        const { data: patientRow, error: patientError } = await supabase
          .from('patients')
          .select('branch_id')
          .eq('id', incoming.patient_id)
          .maybeSingle();
        if (!patientError) {
          const inherited = inheritedBranchId(patientRow?.branch_id, incoming.branch_id);
          if (inherited) incoming.branch_id = inherited;
        }
      } catch (err) {
        console.warn('Failed to inherit patient branch:', err);
      }
    }
    
    // Use clinic_id from payload if provided (Super Admin mode), otherwise fallback to session clinic
    const clinicId = incoming.clinic_id || this._getClinicId();
    const tableName = this._getTableName();
    
    // Clean payload: empty strings to null to avoid Postgres type errors
    let cleanPayload = Object.fromEntries(
      Object.entries(incoming).map(([k, v]) => [k, v === '' ? null : v])
    );

    // Auto-calculate debt_amount for Payment
    if (this.entityName === 'Payment' && cleanPayload.patient_id) {
      try {
        const { data: patientData } = await supabase
          .from('patients')
          .select('total_debt')
          .eq('id', cleanPayload.patient_id)
          .single();
        
        const currentDebt = Number(patientData?.total_debt) || 0;
        const type = String(cleanPayload.type || 'Income').toLowerCase();
        const amount = Math.abs(Number(cleanPayload.amount) || 0);
        
        let newDebt = currentDebt;
        if (type === 'income' || type === 'discount') {
          newDebt = Math.max(0, currentDebt - amount);
        } else if (type === 'debt' || type === 'refund') {
          newDebt = currentDebt + amount;
        }
        cleanPayload.debt_amount = newDebt;
      } catch (err) {
        console.warn('Failed to pre-calculate payment debt_amount:', err);
      }
    }

    // Normalize status/gender fields to match DB CHECK constraints
    if (tableName === 'appointments' && Object.prototype.hasOwnProperty.call(cleanPayload, 'status')) {
      cleanPayload.status = normalizeAppointmentStatus(cleanPayload.status);
    }
    if (cleanPayload.status && (tableName === 'patients' || tableName === 'treatment_plans')) {
      const statusMap = { 
        'new': 'New', 
        'active': 'Active', 
        'completed': 'Completed',
        'planned': 'Planned',
        'in_progress': 'In Progress',
        'in_treatment': 'In Treatment',
        'Rejalashtirilgan': 'Planned', // i18n-allow: stored clinical status alias
        'Jarayonda': 'In Progress', // i18n-allow: stored clinical status alias
        'Yakunlangan': 'Completed' // i18n-allow: stored clinical status alias
      };
      cleanPayload.status = statusMap[cleanPayload.status] || (typeof cleanPayload.status === 'string' ? cleanPayload.status.charAt(0).toUpperCase() + cleanPayload.status.slice(1) : cleanPayload.status);
    }
    if (Object.prototype.hasOwnProperty.call(cleanPayload, 'gender') && tableName === 'patients') {
      const gender = patientGenderForDb(cleanPayload.gender);
      if (gender) cleanPayload.gender = gender;
      else delete cleanPayload.gender;
    }

    // Determine timestamp column (User and Clinic tables typically use created_at)
    const timestampCol = (this.entityName === 'User' || this.entityName === 'Clinic') ? 'created_at' : 'created_date';

    // Sanitize numeric fields for implants to avoid 22P02 Postgres errors
    if (tableName === 'implants') {
      if (cleanPayload.reminder_months === 'custom' || (typeof cleanPayload.reminder_months === 'string' && isNaN(Number(cleanPayload.reminder_months)))) {
        cleanPayload.reminder_months = null;
      } else if (cleanPayload.reminder_months != null) {
        const parsed = parseInt(cleanPayload.reminder_months, 10);
        cleanPayload.reminder_months = isNaN(parsed) ? null : parsed;
      }
    }

    if (tableName === 'implants') cleanPayload = prepareImplantWrite(cleanPayload);
    if (this.entityName === 'ToothRecord') cleanPayload = prepareToothRecordWrite(cleanPayload);
    if (tableName === 'inventory') cleanPayload = prepareInventoryWrite(cleanPayload);

    // NOTES-ENCODING: pack ALL tech fields into notes for guaranteed Supabase persistence
    // This solves the issue when columns are not yet in Supabase schema
    cleanPayload = this._encodeNotes(cleanPayload);
    
    // For implants: pack into tooth_data too if it's an implant
    if (tableName === 'implants') {
      const implantTechFields = ['firma', 'firma_custom', 'brend', 'diameter', 'length', 
                                  'lot_number', 'torque', 'isq', 'bone_type', 'implant_type'];
      const backupData = {};
      implantTechFields.forEach(f => {
        if (cleanPayload[f] != null && cleanPayload[f] !== '') {
          backupData[f] = cleanPayload[f];
        }
      });
      if (Object.keys(backupData).length > 0) {
        cleanPayload.tooth_data = { ...(cleanPayload.tooth_data || {}), ...backupData };
      }
    }

    if (tableName === 'implants') cleanPayload = stripImplantGhostColumns(cleanPayload);

    const callerPatientId = this.entityName === 'Patient' ? String(cleanPayload.id || '').trim() : '';
    let record = pickWritableColumns(this.entityName, {
      id: cleanPayload.id || this.entityName.toLowerCase() + '-' + Math.random().toString(36).substring(2, 11),
      ...cleanPayload,
      clinic_id: clinicId,
      [timestampCol]: new Date().toISOString()
    });
    if (this.entityName === 'Payment') record = sanitizePaymentWrite(record);
    if (callerPatientId) record.id = callerPatientId;

    if (callerPatientId) {
      let existing = null;
      try {
        existing = await readPatientById(callerPatientId, this._projection());
      } catch (error) {
        this._failCreate(error, options);
      }
      if (patientCreatePlan({ id: callerPatientId, existing, error: null }).action === 'reuse') {
        return this._acceptExistingPatient(existing, options);
      }
    }

    let insertResult;
    try {
      insertResult = await supabase
        .from(this._getTableName())
        .insert([record])
        .select(this._projection())
        .single();
    } catch (error) {
      this._failCreate(error, options);
    }
    if (!insertResult) throw new Error('Saqlanmadi');
    const { data, error } = insertResult;

    if (error && callerPatientId && patientCreatePlan({ id: callerPatientId, existing: null, error }).action === 'reuse') {
      try {
        const existing = await readPatientById(callerPatientId, this._projection());
        if (existing) return this._acceptExistingPatient(existing, options);
      } catch (readError) {
        if (isNetworkFailure(readError)) this._failCreate(readError, options);
      }
    }

    if (error) {
      if (isNetworkFailure(error)) this._failCreate(error, options);
      let wrapped;
      if (error.code === '23505') {
        const detail = error.detail || error.message;
        wrapped = new Error(`23505 Ushbu ${this.entityName === 'User' ? 'login' : 'ma\'lumot'} allaqachon mavjud! (${detail})`);
        wrapped.code = '23505';
      } else if (error.code === '23514') {
        wrapped = new Error(`23514 Check constraint failed: ${error.message}`);
        wrapped.code = '23514';
      } else {
        wrapped = rejectPostgrestError(error);
      }
      console.error(`Error creating ${this.entityName}:`, wrapped);
      notifyEntityWrite('create', wrapped, options);
      throw wrapped;
    }

    console.log(`✅ Created ${this.entityName}:`, data.id);
    const enrichedRecord = { ...cleanPayload, ...record, ...data };
    this._saveDeepLocal(enrichedRecord);
    // Invalidate again after the insert. A list started during the write can
    // otherwise refill the 3-minute cache with the pre-insert rows.
    RequestCache.invalidate(this.entityName);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));

    if (this.entityName === 'Lead') {
      this._notifyTelegram(enrichedRecord);
    }

    notifyEntityWrite('create', null, options);
    return this._enrich([enrichedRecord])[0] || enrichedRecord;
  }

  async update(id, payload, options) {
    await this._checkAccess();
    if (this.entityName === 'User' && payload?.password) {
      const { status, data } = await crmAuthApi('change-password', {
        auth: true,
        body: { user_id: id, password: payload.password, current_password: payload.current_password || payload.currentPassword || '' },
      });
      if (status !== 200 || !data?.ok) {
        const known = {
          weak_password: translate('remaining.api.passwordMin'),
          forbidden: translate('remaining.api.passwordChangeForbidden'),
          unauthorized: translate('remaining.api.sessionExpired'),
          current_password_required: translate('remaining.api.currentPasswordRequired'),
          bad_password: translate('remaining.api.badCurrentPassword'),
        };
        throw new Error(known[data?.error] || translate('remaining.api.passwordSaveFailed'));
      }
    }
    RequestCache.invalidate(this.entityName);
    let incoming;
    try {
      incoming = prepareEntityDateWrites(this.entityName, { ...payload });
    } catch (error) {
      if (!error?.notified) notifyEntityWrite('update', error, options);
      throw error;
    }
    if (this.entityName === 'User') delete incoming.password;
    if (this.entityName === 'Payment') incoming = sanitizePaymentWrite(incoming);
    if (!this.useSupabase) {
      const updated = this._localStorageUpdate(id, incoming);
      RequestCache.invalidate(this.entityName);
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));
      return this.entityName === 'User' ? sanitizeUser(updated) : updated;
    }
    
    try {
      const tableName = this._getTableName();
      // Clean payload: empty strings to null to avoid Postgres type errors
      let cleanPayload = Object.fromEntries(
        Object.entries(incoming).map(([k, v]) => [k, v === '' ? null : v])
      );
      if (this.entityName === 'User' && !cleanPayload.password) {
        delete cleanPayload.password;
      }

      // Normalize status/gender fields to match DB CHECK constraints
      if (tableName === 'appointments' && Object.prototype.hasOwnProperty.call(cleanPayload, 'status')) {
        cleanPayload.status = normalizeAppointmentStatus(cleanPayload.status);
      }
      if (cleanPayload.status && (tableName === 'patients' || tableName === 'treatment_plans' || tableName === 'leads')) {
        if (tableName === 'leads') {
          cleanPayload.status = cleanPayload.status.toLowerCase();
        } else {
          const statusMap = { 
            'new': 'New', 
            'active': 'Active', 
            'completed': 'Completed',
            'planned': 'Planned',
            'in_progress': 'In Progress',
            'in_treatment': 'In Treatment'
          };
          cleanPayload.status = statusMap[cleanPayload.status] || (typeof cleanPayload.status === 'string' ? cleanPayload.status.charAt(0).toUpperCase() + cleanPayload.status.slice(1) : cleanPayload.status);
        }
      }
      if (Object.prototype.hasOwnProperty.call(cleanPayload, 'gender') && tableName === 'patients') {
        const gender = patientGenderForDb(cleanPayload.gender);
        if (gender) cleanPayload.gender = gender;
        else delete cleanPayload.gender;
      }

      // Balance bookkeeping must not re-read or rewrite the patient portrait.
      const payloadKeys = Object.keys(cleanPayload);
      const balanceOnly = this.entityName === 'Patient'
        && payloadKeys.length > 0
        && payloadKeys.every((key) => key === 'total_paid' || key === 'total_debt');

      // Preserve previously encoded tech fields on partial updates.
      // Without this, updates like { paid_amount } can overwrite notes-encoded
      // fields such as installment_plan and make muddatli data disappear.
      const techFields = balanceOnly ? [] : this._techFields();
      if (techFields.length > 0) {
        try {
          // Patient photos live on photo_url. Selecting "*" downloaded that
          // data URL on every name or balance edit.
          const preserveSelect = this.entityName === 'Patient' ? 'id,notes' : this._projection();
          let existingRecord = null;
          let preReadError = null;
          if (this.entityName === 'User') {
            const ownRow = String(id) === String(currentStaffActor()?.userId || '');
            if (staffActorIsManager() || ownRow) {
              // Own-row SELECT still passes the self-or-admin policy and keeps notes
              // so a doctor profile save does not wipe workingHours.
              const ownRead = await supabase.from(tableName).select(preserveSelect).eq('id', id).single();
              existingRecord = ownRead.data;
              preReadError = ownRead.error;
            } else {
              const serverRows = await fetchServerClinicStaff();
              existingRecord = (serverRows || []).find((row) => String(row.id) === String(id)) || null;
              if (!existingRecord) preReadError = staffListUnavailableError();
            }
          } else {
            const preRead = await supabase
              .from(tableName)
              .select(preserveSelect)
              .eq('id', id)
              .single();
            existingRecord = preRead.data;
            preReadError = preRead.error;
          }

          if (!techPreReadOk(existingRecord, preReadError)) {
            const err = new Error("mavjud yozuv o'qilmadi"); // i18n-allow: raw schedule read error token
            err.code = preReadError?.code || 'preread_failed';
            throw err;
          }

          const existingEnriched = this._enrich([existingRecord])[0] || existingRecord;

          if (existingEnriched) {
            techFields.forEach((field) => {
              const hasIncomingValue = Object.prototype.hasOwnProperty.call(cleanPayload, field);
              if (!hasIncomingValue && existingEnriched[field] !== undefined && existingEnriched[field] !== null && existingEnriched[field] !== '') {
                cleanPayload[field] = existingEnriched[field];
              }
            });

            if (!Object.prototype.hasOwnProperty.call(cleanPayload, 'notes')) {
              cleanPayload.notes = existingEnriched.notes || '';
            }
            cleanPayload.notes = preserveUnknownTechKeys(existingRecord?.notes || existingEnriched.notes, cleanPayload.notes);
            const packedPhoto = String(existingEnriched.photo_url || '');
            if (
              this.entityName === 'Patient'
              && packedPhoto.startsWith('data:')
              && packedPhoto.length <= 120000
              && !cleanPayload.photo_url
            ) {
              cleanPayload.photo_url = packedPhoto;
            }
          }
        } catch (preserveError) {
          if (preserveError?.code === 'preread_failed' || /mavjud yozuv/.test(String(preserveError?.message || ''))) {
            throw preserveError;
          }
          const err = new Error("mavjud yozuv o'qilmadi"); // i18n-allow: raw schedule read error token
          err.code = 'preread_failed';
          throw err;
        }
      }

      // Sanitize numeric fields for implants to avoid 22P02 Postgres errors
      if (tableName === 'implants') {
        if (cleanPayload.reminder_months === 'custom' || (typeof cleanPayload.reminder_months === 'string' && isNaN(Number(cleanPayload.reminder_months)))) {
          cleanPayload.reminder_months = null;
        } else if (cleanPayload.reminder_months != null) {
          const parsed = parseInt(cleanPayload.reminder_months, 10);
          cleanPayload.reminder_months = isNaN(parsed) ? null : parsed;
        }
      }

      if (tableName === 'implants') cleanPayload = prepareImplantWrite(cleanPayload);
      if (this.entityName === 'ToothRecord') cleanPayload = prepareToothRecordWrite(cleanPayload);
      if (tableName === 'inventory') cleanPayload = prepareInventoryWrite(cleanPayload);

      // NOTES-ENCODING: pack ALL tech fields into notes for guaranteed Supabase persistence
      // This is CRITICAL for fields like doctor_id and commission_rate.
      // A balance-only patient write leaves notes (and the portrait) untouched.
      if (!balanceOnly) cleanPayload = this._encodeNotes(cleanPayload);

      // For implants: pack into tooth_data too if it's an implant
      if (tableName === 'implants') {
        const implantTechFields = ['firma', 'firma_custom', 'brend', 'diameter', 'length', 
                                    'lot_number', 'torque', 'isq', 'bone_type', 'implant_type'];
        const backupData = {};
        implantTechFields.forEach(f => {
          if (cleanPayload[f] != null && cleanPayload[f] !== '') {
            backupData[f] = cleanPayload[f];
          }
        });
        if (Object.keys(backupData).length > 0) {
          cleanPayload.tooth_data = { ...(cleanPayload.tooth_data || {}), ...backupData };
        }
      }

      if (tableName === 'implants') cleanPayload = stripImplantGhostColumns(cleanPayload);

      let recordToUpdate = pickWritableColumns(this.entityName, {
        ...cleanPayload,
        updated_date: new Date().toISOString()
      });
      if (this.entityName === 'Payment') recordToUpdate = sanitizePaymentWrite(recordToUpdate);

      if (this.entityName === 'User' && staffGrantedWritesViaServer(id)) {
        const saved = await saveStaffOnServer({ ...cleanPayload, id });
        const row = saved || { ...cleanPayload, id };
        this._saveDeepLocal({ ...cleanPayload, id, ...row });
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));
        notifyEntityWrite('update', null, options);
        return visibleStaffRow(this._decodeNotes(row));
      }

      const { data, error } = await supabase
        .from(tableName)
        .update(recordToUpdate)
        .eq('id', id)
        .select(this._projection())
        .single();

      if (error) throw rejectPostgrestError(error);

      console.log(`✅ Updated ${this.entityName}:`, id);
      this._saveDeepLocal({ ...cleanPayload, id, ...data });
      RequestCache.invalidate(this.entityName);
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));
      notifyEntityWrite('update', null, options);
      return this._enrich([{ ...data, id }])[0] || data;
    } catch (error) {
      if (error?.code === 402) throw error;
      console.error(`Error updating ${this.entityName}:`, error);
      if (!error?.notified) notifyEntityWrite('update', error, options);
      throw error;
    }
  }

  async delete(id) {
    await this._checkAccess();
    RequestCache.invalidate(this.entityName);
    if (this.entityName === 'Case') {
      if (!this.useSupabase) {
        throw new Error(translate('remaining.api.caseDeleteNoServer'));
      }
      await deleteCaseOnServer(id);
      RequestCache.invalidate('Xray');
      this._localStorageDelete(id);
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));
      return { id };
    }
    if (!this.useSupabase) return this._localStorageDelete(id);
    
    try {
      if (this.entityName === 'User' && staffGrantedWritesViaServer(id)) {
        await saveStaffOnServer(id, 'delete');
        const result = this._localStorageDelete(id);
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));
        return result;
      }
      if (this.useSupabase) {
        const { error } = await supabase
          .from(this._getTableName())
          .delete()
          .eq('id', id);
        
        if (error) {
          console.error(`Supabase delete failed for ${this.entityName}:`, error);
          if (error.code === '23503') {
             throw new Error(translate('remaining.api.deleteLinkedBlocked'));
          }
          // If table does not exist, just delete locally
          if (error.code === '42P01' || error.code === 'PGRST205' || error.code === '404') {
             console.warn(`Table for ${this.entityName} not in DB, cleaning local.`);
          } else {
             throw error;
          }
        }
      }
      
      // Cleanup local storage
      const result = this._localStorageDelete(id);
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));
      return result;
    } catch (error) {
      if (error?.code === 402) throw error;
      console.error(`Error deleting ${this.entityName}:`, error);
      if (error.code === '23503' || (error.message && (
        error.message.includes('Bog\'langan') // i18n-allow: raw database error token
        || error.message.includes('Bog‘langan') // i18n-allow: raw database error token
        || error.message === translate('remaining.api.deleteLinkedBlocked')
        || error.message.includes(translate('remaining.api.deleteLinkedBlocked'))
      ))) {
        throw error;
      }
      const result = this._localStorageDelete(id);
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));
      return result;
    }
  }

  // Helper to map entity names to table names
  _getTableName() {
    const mapping = {
      'Patient': 'patients',
      'Appointment': 'appointments',
      'Payment': 'payments',
      'Service': 'services',
      'Inventory': 'inventory',
      'Lead': 'leads',
      'TreatmentPlan': 'treatment_plans',
      'Recall': 'recalls',
      'Debt': 'debts',
      'User': 'users',
      'Expense': 'expenses',
      'ToothRecord': 'tooth_records',
      'Implant': 'implants',
      'ImplantBrand': 'implant_brands',
      'Note': 'notes',
      'Xray': 'xrays',
      'TechnicianJob': 'technician_jobs',
      'Technician': 'technicians',
      'ServiceCategory': 'service_categories',
      'Case': 'cases',
      'CaseCategory': 'case_categories'
    };
    return mapping[this.entityName] || this.entityName.toLowerCase() + 's';
  }

  async _seedDefaultServices(clinicId) {
    if (!this.useSupabase) return;
    try {
      for (const svc of seedableServices(DEFAULT_SERVICES_DATA)) {
        const { error } = await supabase.from('services').insert([{
           ...svc,
           clinic_id: clinicId,
           created_date: new Date().toISOString()
        }]);
        if (error) console.error('Failed to seed default service', svc?.name, error);
      }
      console.log('✅ Seeded Supabase with default services');
    } catch (e) {
      console.error('Failed to seed default services', e);
    }
  }

  // localStorage fallback methods
  _getData(specificClinicId = null) {
    const clinicId = specificClinicId || this._getClinicId();
    const key = `mock_db_${clinicId}_${this.entityName}`;
    const indexedData = StaticStore.get(key) || [];
    const recoveredData = this._getDeepLocalRecords(clinicId);

    if (recoveredData.length === 0) {
      return indexedData;
    }

    const merged = [...indexedData];
    recoveredData.forEach((record) => {
      if (!merged.find(item => item.id === record.id)) {
        merged.push(record);
      }
    });

    if (merged.length !== indexedData.length) {
      StaticStore.set(key, merged);
    }

    return merged;
  }

  _setData(data, specificClinicId = null) {
    const clinicId = specificClinicId || this._getClinicId();
    const key = `mock_db_${clinicId}_${this.entityName}`;
    StaticStore.set(key, data);
  }

  _localStorageList(orderBy = '-created_date', limit = 100) {
    let data = this._getData();
    
    // Auto-seed Services if completely empty
    if (this.entityName === 'Service' && data.length === 0) {
      const clinicId = this._getClinicId();
      seedableServices(DEFAULT_SERVICES_DATA).forEach(svc => {
        data.push({
          ...svc,
          id: Math.random().toString(36).substring(2, 9),
          created_date: new Date().toISOString(),
          clinic_id: clinicId
        });
      });
      this._setData(data);
    }

    if (this.entityName === 'User') {
      try {
        const clinicId = this._getClinicId();
        const sysUsers = JSON.parse(localStorage.getItem('system_users') || '[]');
        sysUsers.forEach((user) => {
          if (String(user.clinic_id) !== String(clinicId)) return;
          if (!data.find((row) => String(row.id) === String(user.id))) data.push(user);
        });
      } catch { /* local user cache unavailable */ }
    }

    if (orderBy.startsWith('-')) {
      const field = orderBy.substring(1);
      data.sort((a, b) => (b[field] || '') > (a[field] || '') ? 1 : -1);
    } else {
      data.sort((a, b) => (a[orderBy] || '') > (b[orderBy] || '') ? 1 : -1);
    }
    return this.entityName === 'User' ? visibleStaffList(data.slice(0, limit)) : data.slice(0, limit);
  }

  _localStorageFilter(conditions, orderBy = null, limit = 100) {
    const specificClinicId = conditions.clinic_id || null;
    let data = this._getData(specificClinicId);
    data = data.filter(item => {
      let matches = true;
      for (const [key, val] of Object.entries(conditions)) {
        if (key === 'type' || key === 'status') {
           if (String(item[key]).toLowerCase() !== String(val).toLowerCase()) matches = false;
        } else if (item[key] !== val) {
           matches = false;
        }
      }
      return matches;
    });
    
    if (orderBy) {
      if (orderBy.startsWith('-')) {
        const field = orderBy.substring(1);
        data.sort((a, b) => (b[field] || '') > (a[field] || '') ? 1 : -1);
      } else {
        data.sort((a, b) => (a[orderBy] || '') > (b[orderBy] || '') ? 1 : -1);
      }
    }
    
    return this.entityName === 'User' ? visibleStaffList(data.slice(0, limit)) : data.slice(0, limit);
  }

  _localStorageCreate(payload) {
    const specificClinicId = payload.clinic_id || null;
    const data = this._getData(specificClinicId);

    // Auto-calculate debt_amount for local storage Payment
    if (this.entityName === 'Payment' && payload.patient_id) {
      try {
        const patientsData = StaticStore.get(`mock_db_${payload.clinic_id || this._getClinicId()}_Patient`) || [];
        const patientObj = patientsData.find(p => p.id === payload.patient_id);
        const currentDebt = Number(patientObj?.total_debt) || 0;
        const type = String(payload.type || 'Income').toLowerCase();
        const amount = Math.abs(Number(payload.amount) || 0);
        
        let newDebt = currentDebt;
        if (type === 'income' || type === 'discount') {
          newDebt = Math.max(0, currentDebt - amount);
        } else if (type === 'debt' || type === 'refund') {
          newDebt = currentDebt + amount;
        }
        payload.debt_amount = newDebt;
      } catch (err) {
        console.warn('Failed to pre-calculate payment debt_amount locally:', err);
      }
    }

    const newRecord = {
      ...payload,
      id: Math.random().toString(36).substring(2, 9),
      created_date: new Date().toISOString(),
      clinic_id: payload.clinic_id || this._getClinicId()
    };
    data.push(newRecord);
    this._setData(data, specificClinicId);
    return newRecord;
  }

  _localStorageUpdate(id, payload) {
    const data = this._getData();
    const index = data.findIndex(i => i.id === id);
    let next = null;
    if (index >= 0) {
      data[index] = { ...data[index], ...payload };
      this._setData(data);
      next = data[index];
    } else if (this.entityName === 'User') {
      next = { ...payload, id };
      data.push(next);
      this._setData(data);
    }
    if (this.entityName === 'User' && next) {
      try {
        const sysUsers = JSON.parse(localStorage.getItem('system_users') || '[]');
        const sysIndex = sysUsers.findIndex((user) => String(user.id) === String(id));
        if (sysIndex >= 0) sysUsers[sysIndex] = { ...sysUsers[sysIndex], ...payload, id };
        else sysUsers.push(next);
        localStorage.setItem('system_users', JSON.stringify(sysUsers));
      } catch { /* local user cache unavailable */ }
    }
    return next;
  }

  _localStorageDelete(id) {
    let data = this._getData();
    data = data.filter(i => i.id !== id);
    this._setData(data);
    
    // Additional cleanup for Users (removes from system_users/auth list)
    if (this.entityName === 'User') {
      try {
        const sysUsersRaw = localStorage.getItem('system_users');
        if (sysUsersRaw) {
          const sysUsers = JSON.parse(sysUsersRaw);
          const filtered = sysUsers.filter(u => u.id !== id);
          if (filtered.length !== sysUsers.length) {
            localStorage.setItem('system_users', JSON.stringify(filtered));
          }
        }
      } catch (e) { /* ignore */ }
    }
    
    try {
      localStorage.removeItem(`${this.entityName.toLowerCase()}_full_data_${id}`);
    } catch(e) { /* ignore */ }
    
    console.log(`🗑️ Local cleanup for ${this.entityName}:`, id);
    return true;
  }

  // Telegram Notification Logic
  async _notifyTelegram(lead) {
    try {
      // 1. Get Clinic Info
      const clinics = await base44.clinic.getAll();
      const clinic = clinics.find(c => c.id === lead.clinic_id);
      if (!clinic) return;

      const botConfigs = await base44.entities.BotConfig.list();
      const config = botConfigs.find(bc => bc.clinic_id === lead.clinic_id && bc.isActive);
      
      if (config && config.botToken) {
        const targetChatId = config.leadChatId || config.lead_chat_id;
        if (targetChatId) {
          console.log('📤 Sending Telegram notification for lead:', lead.id);
          const message = formatLeadMessage(clinic.name, lead);
          await sendTelegramMessage(config.botToken, targetChatId, message);
        }
      }
    } catch (err) {
      console.warn('Telegram notification failed:', err);
    }
  }
}

// Default users for each clinic (initial demo users only)
const DEFAULT_USERS = [];

export const DEFAULT_SERVICES_DATA = [
  // TERAPIYA (ENDO + PLOMBA)
  { name: 'Kanal davolash (1 kanal)', category: 'TERAPIYA (ENDO + PLOMBA)', price: 150000, duration: 45, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Kanal davolash (3 kanal)', category: 'TERAPIYA (ENDO + PLOMBA)', price: 400000, duration: 60, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Fotopolimer plomba (estetik)', category: 'TERAPIYA (ENDO + PLOMBA)', price: 250000, duration: 40, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Karies davolash (oddiy)', category: 'TERAPIYA (ENDO + PLOMBA)', price: 200000, duration: 30, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Pulpotomiya', category: 'TERAPIYA (ENDO + PLOMBA)', price: 450000, duration: 60, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Shtif qo’yish', category: 'TERAPIYA (ENDO + PLOMBA)', price: 200000, duration: 30, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Rentgen (RVG)', category: 'TERAPIYA (ENDO + PLOMBA)', price: 30000, duration: 10, is_active: true }, // i18n-allow: seed catalog value
  
  // RESTAVRATSIYA
  { name: 'Badiiy restavratsiya (1 ta tish)', category: 'RESTAVRATSIYA', price: 450000, duration: 60, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Tish anatomiyasini tiklash', category: 'RESTAVRATSIYA', price: 500000, duration: 60, is_active: true }, // i18n-allow: seed catalog value

  // ORTOPEDIYA
  { name: 'Metallokeramika koronka', category: 'ORTOPEDIYA', price: 800000, duration: 60, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Sirkoniy koronka', category: 'ORTOPEDIYA', price: 1800000, duration: 60, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Vinir (keramika)', category: 'ORTOPEDIYA', price: 2500000, duration: 90, is_active: true }, // i18n-allow: seed catalog value
  { name: 'olinadigan protez', category: 'ORTOPEDIYA', price: 1200000, duration: 45, is_active: true }, // i18n-allow: seed catalog value
  { name: "Protez — tepa jag'", category: 'ORTOPEDIYA', price: 1200000, duration: 60, is_active: true, requires_tooth: false }, // i18n-allow: seed catalog value
  { name: "Protez — pastki jag'", category: 'ORTOPEDIYA', price: 1200000, duration: 60, is_active: true, requires_tooth: false }, // i18n-allow: seed catalog value
  { name: "Babochka protez — tepa jag'", category: 'ORTOPEDIYA', price: 0, duration: 60, is_active: true, requires_tooth: false }, // i18n-allow: seed catalog value
  { name: "Babochka protez — pastki jag'", category: 'ORTOPEDIYA', price: 0, duration: 60, is_active: true, requires_tooth: false }, // i18n-allow: seed catalog value

  // XIRURGIYA
  { name: 'Tish olish (oddiy)', category: 'XIRURGIYA', price: 150000, duration: 20, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Donolik tishini olish', category: 'XIRURGIYA', price: 600000, duration: 45, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Implantat o\'rnatish', category: 'XIRURGIYA', price: 4000000, duration: 60, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Anesteziya', category: 'XIRURGIYA', price: 30000, duration: 10, is_active: true }, // i18n-allow: seed catalog value

  // ORTODONTIYA
  { name: 'Metall breket tizimi', category: 'ORTODONTIYA', price: 5000000, duration: 60, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Keramik breket tizimi', category: 'ORTODONTIYA', price: 7000000, duration: 60, is_active: true }, // i18n-allow: seed catalog value
  { name: "Breket — tepa jag'", category: 'ORTODONTIYA', price: 7000000, duration: 60, is_active: true, requires_tooth: false }, // i18n-allow: seed catalog value
  { name: "Breket — pastki jag'", category: 'ORTODONTIYA', price: 7000000, duration: 60, is_active: true, requires_tooth: false }, // i18n-allow: seed catalog value
  { name: 'Reteyner o\'rnatish', category: 'ORTODONTIYA', price: 400000, duration: 30, is_active: true }, // i18n-allow: seed catalog value

  // GIGIENA VA PROFILAKTIKA
  { name: 'Tish tozalash (Air Flow)', category: 'GIGIENA VA PROFILAKTIKA', price: 200000, duration: 30, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Ultratovushli tozalash (Skaler)', category: 'GIGIENA VA PROFILAKTIKA', price: 180000, duration: 30, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Ftorlash va profilaktika', category: 'GIGIENA VA PROFILAKTIKA', price: 100000, duration: 20, is_active: true }, // i18n-allow: seed catalog value

  // ESTETIK STOMATOLOGIYA
  { name: 'Tishlarni oqartirish (Bleaching)', category: 'ESTETIK STOMATOLOGIYA', price: 1200000, duration: 60, is_active: true }, // i18n-allow: seed catalog value
  { name: 'E-Max Vinir', category: 'ESTETIK STOMATOLOGIYA', price: 2200000, duration: 60, is_active: true }, // i18n-allow: seed catalog value

  // BOLALAR STOMATOLOGIYASI
  { name: 'Bolalar tishini davolash', category: 'BOLALAR STOMATOLOGIYASI', price: 150000, duration: 30, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Sut tishini olish', category: 'BOLALAR STOMATOLOGIYASI', price: 80000, duration: 15, is_active: true }, // i18n-allow: seed catalog value

  // IMPLANTATSIYA
  { name: 'Implantat (Janubiy Koreya)', category: 'IMPLANTATSIYA', price: 3500000, duration: 60, is_active: true }, // i18n-allow: seed catalog value
  { name: 'Sinus lifting', category: 'IMPLANTATSIYA', price: 2000000, duration: 60, is_active: true } // i18n-allow: seed catalog value
];

// Initialize system if empty
function scrubStoredSecrets() {
  for (const key of ['system_users', 'system_clinics']) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const rows = JSON.parse(raw);
      if (!Array.isArray(rows)) continue;
      let changed = false;
      const next = rows.map((row) => {
        if (!row || typeof row !== 'object') return row;
        const clean = sanitizeUser(row);
        if (clean !== row && JSON.stringify(clean) !== JSON.stringify(row)) changed = true;
        else if (row.password || (typeof row.notes === 'string' && row.notes.includes('"password"'))) changed = true;
        return clean;
      });
      if (changed) localStorage.setItem(key, JSON.stringify(next));
    } catch { /* ignore */ }
  }
}

const initializeSystem = () => {
  scrubStoredSecrets();

  // Spelling Correction & Data Integrity Migration (UZ/RU/EN typos cleanup in local databases)
  try {
    StaticStore.flush(); // Flush memory cache before executing migration
    const capitalizeName = (name) => {
      const trimmed = String(name || '').replace(/[ \t]+/g, ' ').trim();
      if (!trimmed) return '';
      const first = trimmed.charAt(0);
      const lower = first.toLocaleLowerCase('uz-UZ');
      if (first === lower && first !== first.toLocaleUpperCase('uz-UZ')) {
        return first.toLocaleUpperCase('uz-UZ') + trimmed.slice(1);
      }
      return trimmed;
    };

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('mock_db_') || key.startsWith('base44_'))) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          
          let data = JSON.parse(raw);
          if (!Array.isArray(data)) continue;
          
          let changed = false;

          // A. If the key is for Patients, fix name and address capitalization
          if (key.includes('_Patient')) {
            data = data.map(p => {
              if (!p) return p;
              let pChanged = false;
              
              if (p.full_name) {
                const newFull = capitalizeName(p.full_name);
                if (newFull !== p.full_name) {
                  p.full_name = newFull;
                  pChanged = true;
                }
              }
              if (p.first_name) {
                const newFirst = capitalizeName(p.first_name);
                if (newFirst !== p.first_name) {
                  p.first_name = newFirst;
                  pChanged = true;
                }
              }
              if (p.last_name) {
                const newLast = capitalizeName(p.last_name);
                if (newLast !== p.last_name) {
                  p.last_name = newLast;
                  pChanged = true;
                }
              }
              if (p.address) {
                const newAddr = capitalizeName(p.address);
                if (newAddr !== p.address) {
                  p.address = newAddr;
                  pChanged = true;
                }
              }
              if (p.notes) {
                const oldN = p.notes;
                const newN = oldN
                  .replace(/⚠️ MUHIM OGOHLANTIRISH:\s*ikkiqat\s*\n?\s*Izoh:\s*ikkiqat/gi, '')
                  .replace(/⚠️ MUHIM OGOHLANTIRISH:\s*ikkiqat\s*Izoh:\s*ikkiqat/gi, '')
                  .trim();
                if (newN !== oldN) {
                  p.notes = newN;
                  pChanged = true;
                }
              }
              if (pChanged) changed = true;
              return p;
            });
          }

          // B. If the key is for Appointments, fix name capitalization and service name typos
          if (key.includes('_Appointment')) {
            data = data.map(appt => {
              if (!appt) return appt;
              let apptChanged = false;
              if (appt.patient_name) {
                const newName = capitalizeName(appt.patient_name);
                if (newName !== appt.patient_name) {
                  appt.patient_name = newName;
                  apptChanged = true;
                }
              }
              if (appt.service_name) {
                const oldSName = appt.service_name;
                let newSName = oldSName
                  .replace(/1 ildizli tihsalr/gi, "1 ildizli tishni davolash") // i18n-allow: seed catalog value
                  .replace(/Aqil Tish olish3/gi, "Aql tishini olish") // i18n-allow: seed catalog value
                  .replace(/Siyomniy protez/gi, "olinadigan protez") // i18n-allow: seed catalog value
                  .replace(/Otdelka \(otbelivanie\)/gi, "Tishlarni oqartirish") // i18n-allow: seed catalog value
                  .replace(/Otdelka/gi, "Tishlarni oqartirish") // i18n-allow: seed catalog value
                  .replace(/Briketlar/g, "Breketlar")
                  .replace(/briketlar/g, "breketlar")
                  .replace(/Kostny blok/gi, "Suyak bloki") // i18n-allow: seed catalog value
                  .replace(/Yatratildi/gi, "Yaratildi");
                if (newSName !== oldSName) {
                  appt.service_name = newSName;
                  apptChanged = true;
                }
              }
              if (apptChanged) changed = true;
              return appt;
            });
          }

          // C. If the key is for TreatmentPlans, fix patient name, plan name, and service typos
          if (key.includes('_TreatmentPlan')) {
            data = data.map(tp => {
              if (!tp) return tp;
              let tpChanged = false;
              if (tp.patient_name) {
                const newName = capitalizeName(tp.patient_name);
                if (newName !== tp.patient_name) {
                  tp.patient_name = newName;
                  tpChanged = true;
                }
              }
              if (tp.name) {
                const newName = capitalizeName(tp.name);
                if (newName !== tp.name) {
                  tp.name = newName;
                  tpChanged = true;
                }
              }
              if (Array.isArray(tp.services)) {
                tp.services = tp.services.map(subSvc => {
                  if (subSvc && subSvc.name) {
                    const oldSubName = subSvc.name;
                    let newSubName = oldSubName
                      .replace(/1 ildizli tihsalr/gi, "1 ildizli tishni davolash") // i18n-allow: seed catalog value
                      .replace(/Aqil Tish olish3/gi, "Aql tishini olish") // i18n-allow: seed catalog value
                      .replace(/Siyomniy protez/gi, "olinadigan protez") // i18n-allow: seed catalog value
                      .replace(/Otdelka \(otbelivanie\)/gi, "Tishlarni oqartirish") // i18n-allow: seed catalog value
                      .replace(/Otdelka/gi, "Tishlarni oqartirish") // i18n-allow: seed catalog value
                      .replace(/Briketlar/g, "Breketlar")
                      .replace(/briketlar/g, "breketlar")
                      .replace(/Kostny blok/gi, "Suyak bloki") // i18n-allow: seed catalog value
                      .replace(/Yatratildi/gi, "Yaratildi");
                    if (newSubName !== oldSubName) {
                      subSvc.name = newSubName;
                      tpChanged = true;
                    }
                  }
                  return subSvc;
                });
              }
              if (tpChanged) changed = true;
              return tp;
            });
          }

          // CD. If the key is for Services, normalize English category names to Uzbek uppercase
          if (key.includes('_Service')) {
            data = data.map(s => {
              if (!s || !s.category) return s;
              let sChanged = false;
              const catUpper = s.category.toUpperCase().trim();
              let newCat = s.category;

              if (catUpper === 'THERAPY' || catUpper === 'TERAPIYA( ENDO +PLOMBA)') newCat = 'TERAPIYA (ENDO + PLOMBA)'; // i18n-allow: seed catalog value
              else if (catUpper === 'SURGERY') newCat = 'XIRURGIYA';
              else if (catUpper === 'HYGIENE') newCat = 'GIGIENA VA PROFILAKTIKA'; // i18n-allow: seed catalog value
              else if (catUpper === 'IMPLANTOLOGY') newCat = 'IMPLANTATSIYA';
              else if (catUpper === 'ORTHOPEDICS') newCat = 'ORTOPEDIYA';
              else if (catUpper === 'ESTHETICS') newCat = 'ESTETIK STOMATOLOGIYA'; // i18n-allow: seed catalog value
              else if (catUpper === 'PEDIATRICS') newCat = 'BOLALAR STOMATOLOGIYASI'; // i18n-allow: seed catalog value

              if (newCat !== s.category) {
                s.category = newCat;
                sChanged = true;
              }
              if (sChanged) changed = true;
              return s;
            });
          }

          // D. If the key is for Recalls, fix patient name capitalization
          if (key.includes('_Recall')) {
            data = data.map(rc => {
              if (!rc) return rc;
              let rcChanged = false;
              if (rc.patient_name) {
                const newName = capitalizeName(rc.patient_name);
                if (newName !== rc.patient_name) {
                  rc.patient_name = newName;
                  rcChanged = true;
                }
              }
              if (rcChanged) changed = true;
              return rc;
            });
          }

          // E. General corrections for Services, Leads, and general fields
          data = data.map(item => {
            if (!item) return item;
            let itemChanged = false;
            
            if (item.name && !key.includes('_Patient') && !key.includes('_TreatmentPlan')) {
              const oldName = item.name;
              let newName = oldName
                .replace(/1 ildizli tihsalr/gi, "1 ildizli tishni davolash") // i18n-allow: seed catalog value
                .replace(/Aqil Tish olish3/gi, "Aql tishini olish") // i18n-allow: seed catalog value
                .replace(/Siyomniy protez/gi, "olinadigan protez") // i18n-allow: seed catalog value
                .replace(/Otdelka \(otbelivanie\)/gi, "Tishlarni oqartirish") // i18n-allow: seed catalog value
                .replace(/Otdelka/gi, "Tishlarni oqartirish") // i18n-allow: seed catalog value
                .replace(/Briketlar/g, "Breketlar")
                .replace(/briketlar/g, "breketlar")
                .replace(/Kostny blok/gi, "Suyak bloki") // i18n-allow: seed catalog value
                .replace(/Yatratildi/gi, "Yaratildi");
              if (newName !== oldName) {
                item.name = newName;
                itemChanged = true;
              }
            }

            if (item.notes) {
              const oldNotes = item.notes;
              let newNotes = oldNotes
                .replace(/1 ildizli tihsalr/gi, "1 ildizli tishni davolash") // i18n-allow: seed catalog value
                .replace(/Aqil Tish olish3/gi, "Aql tishini olish") // i18n-allow: seed catalog value
                .replace(/Siyomniy protez/gi, "olinadigan protez") // i18n-allow: seed catalog value
                .replace(/Otdelka \(otbelivanie\)/gi, "Tishlarni oqartirish") // i18n-allow: seed catalog value
                .replace(/Otdelka/gi, "Tishlarni oqartirish") // i18n-allow: seed catalog value
                .replace(/Briketlar/g, "Breketlar")
                .replace(/briketlar/g, "breketlar")
                .replace(/Kostny blok/gi, "Suyak bloki") // i18n-allow: seed catalog value
                .replace(/Yatratildi/gi, "Yaratildi");
              if (newNotes !== oldNotes) {
                item.notes = newNotes;
                itemChanged = true;
              }
            }

            if (item.interest) {
              const oldInterest = item.interest;
              let newInterest = oldInterest
                .replace(/Briketlar/g, "Breketlar")
                .replace(/briketlar/g, "breketlar")
                .replace(/Yatratildi/gi, "Yaratildi");
              if (newInterest !== oldInterest) {
                item.interest = newInterest;
                itemChanged = true;
              }
            }

            if (itemChanged) changed = true;
            return item;
          });

          if (changed) {
            localStorage.setItem(key, JSON.stringify(data));
            StaticStore.set(key, data); // Keep memory cache in sync
            console.log(`✨ Database correction applied: ${key}`);
          }
        } catch (e) {
          // ignore
        }
      }
    }
  } catch (e) {
    console.error('Migration failed:', e);
  }
};

// Auto-initialize on import
initializeSystem();

// System Admin (Owner) Storage
const DEFAULT_CLINICS = [];

export function invalidateEntityRequestCache(entityName) {
  if (entityName) RequestCache.invalidate(entityName);
  else RequestCache.flush();
}

export const base44 = {
  entities: {
    Patient: new HybridEntityLoader('Patient'),
    Appointment: new HybridEntityLoader('Appointment'),
    Payment: new HybridEntityLoader('Payment'),
    Service: new HybridEntityLoader('Service'),
    Inventory: new HybridEntityLoader('Inventory'),
    Lead: new HybridEntityLoader('Lead'),
    TreatmentPlan: new HybridEntityLoader('TreatmentPlan'),
    Recall: new HybridEntityLoader('Recall'),
    Debt: new HybridEntityLoader('Debt'),
    User: new HybridEntityLoader('User'),
    Expense: new HybridEntityLoader('Expense'),
    ToothRecord: new HybridEntityLoader('ToothRecord'),
    Implant: new HybridEntityLoader('Implant'),
    ImplantBrand: new HybridEntityLoader('ImplantBrand'),
    Note: new HybridEntityLoader('Note'),
    Xray: new HybridEntityLoader('Xray'),
    TechnicianJob: new HybridEntityLoader('TechnicianJob'),
    Technician: new HybridEntityLoader('Technician'),
    ServiceCategory: new HybridEntityLoader('ServiceCategory'),
    BotConfig: new HybridEntityLoader('BotConfig'),
    TelegramBooking: new HybridEntityLoader('TelegramBooking'),
    Case: new HybridEntityLoader('Case'),
    CaseCategory: new HybridEntityLoader('CaseCategory'),
    ScheduledNotification: new HybridEntityLoader('ScheduledNotification')
  },
  
  get: async (path, options = {}) => {
    const entityName = path.replace(/^\//, '').split('/')[0];
    const id = path.split('/')[2];
    
    if (base44.entities[entityName]) {
      if (id) {
         // This is a get-by-id, but we'll just filter for now
         const data = await base44.entities[entityName].filter({ id });
         return { data: data[0] || null };
      }
      const data = await base44.entities[entityName].list();
      return { data };
    }
    return { data: [] };
  },

  post: async (path, data) => {
    const entityName = path.replace(/^\//, '').split('/')[0];
    if (base44.entities[entityName]) {
      const res = await base44.entities[entityName].create(data);
      return { data: res };
    }
    return { data: null };
  },

  patch: async (path, data) => {
    const parts = path.replace(/^\//, '').split('/');
    const entityName = parts[0];
    const id = parts[1];
    if (base44.entities[entityName] && id) {
      const res = await base44.entities[entityName].update(id, data);
      return { data: res };
    }
    return { data: null };
  },
  
  clinic: {
    // ── Klinika qo'shimcha maydonlarini 'logo' ustuniga prefix sifatida encode ──
    // Supabase clinics jadvalida FAQAT bular bor:
    //   id, name, password, logo, expires_at, status,
    //   created_at, monthly_fee, last_payment_date, plan
    // Qolgan maydonlarni logo ustuniga '[EXT_DATA]{...}[/EXT_DATA]' prefix
    // sifatida encode qilamiz. Logo base64 shu prefixdan keyin davom etadi.
    _EXTRA_FIELDS: [
      'slug', 'is_public', 'description', 'address', 'working_hours',
      'telegram_link', 'instagram_link', 'whatsapp_link', 'yandex_map_link',
      'phone', 'subtitle', 'api_key',
      'email', 'doctor_name', 'payment_method', 'tariff', 'billing_status',
      'subscription_status', 'trial_ends_at', 'period_ends_at', 'access_unlocked',
      'canceled_at', 'cancelled_at', 'cancel_at_period_end', 'canceled_by', 'canceled_by_role', 'canceled_from_status',
      'license_key',
      'owner_email', 'owner_phone', 'signup_source',
      'payme_merchant_id', 'click_service_id', 'click_merchant_id',
      'webhook_status', 'last_webhook_at', 'payment_provider',
      'payment_ledger', 'billing_cycle', 'billing_period', 'pending_order',
      'sales_status', 'sales_note',
      'calendar_start_hour', 'calendar_end_hour', 'chairs_count',
      'is_internal', 'is_test', 'is_demo'
    ],

    _encodeClinicNotes(clinic, previousLogo = '') {
      const extra = {};
      const secret = new Set(CLINIC_SECRET_KEYS);
      this._EXTRA_FIELDS.forEach(f => {
        if (secret.has(f)) return;
        const value = clinic[f];
        if (value === undefined || value === null || value === '') return;
        if (Array.isArray(value) && value.length === 0) return;
        extra[f] = value;
      });
      const prevRaw = String(previousLogo || '');
      if (prevRaw.startsWith('[EXT]')) {
        const end = prevRaw.indexOf('[/EXT]');
        if (end > 5) {
          try {
            const prev = JSON.parse(prevRaw.slice(5, end)) || {};
            CLINIC_SECRET_KEYS.forEach((key) => {
              if (prev[key]) extra[key] = prev[key];
            });
          } catch { /* keep the public fields */ }
        }
      }
      // Faqat DB ustunlari payloadda bo'ladi.
      // expires_at shart: obuna uzaytirish keyingi yuklashda yo'qolmasin.
      const payload = {};
      ['id','name','status','created_at','expires_at','monthly_fee','last_payment_date','plan'].forEach(f => {
        if (clinic[f] === undefined || clinic[f] === null || clinic[f] === '') return;
        payload[f] = clinic[f];
      });
      // logo = '[EXT]{...}[/EXT]base64...' yoki oddiy base64
      const rawLogo = typeof clinic.logo === 'string' && clinic.logo.startsWith('[EXT]')
        ? clinic.logo.replace(/^\[EXT\].*?\[\/EXT\]/, '') // eski encodeni tozalash
        : (clinic.logo || '');
      payload.logo = Object.keys(extra).length > 0
        ? '[EXT]' + JSON.stringify(extra) + '[/EXT]' + rawLogo
        : rawLogo;
      return payload;
    },

    _decodeClinicNotes(clinic) {
      if (!clinic) return clinic;
      const logo = clinic.logo || '';
      if (!logo.startsWith('[EXT]')) return clinic;
      try {
        const end = logo.indexOf('[/EXT]');
        if (end === -1) return clinic;
        const extra = stripClinicSecrets(JSON.parse(logo.substring(5, end)));
        const realLogo = logo.substring(end + 6); // 6 = '[/EXT]'.length
        const merged = { ...clinic, ...extra, logo: realLogo };
        merged.address = preferClinicAddress(clinic.address, extra.address, merged.name || clinic.name);
        return merged;
      } catch { return clinic; }
    },
    // ──────────────────────────────────────────────────────────────────────

    getAll: async function() {
      if (!import.meta.env.VITE_SUPABASE_URL) {
        const stored = localStorage.getItem('system_clinics');
        if (!stored) {
          localStorage.setItem('system_clinics', JSON.stringify(DEFAULT_CLINICS));
          return DEFAULT_CLINICS;
        }
        return JSON.parse(stored);
      }
      
      try {
        const clinics = await db.clinics.getAll();
        if (clinics.length === 0) return [];
        // Decode notes to restore extra fields
        const decoded = clinics.map(c => this._decodeClinicNotes(c));
        // Also keep localStorage in sync
        try { localStorage.setItem('system_clinics', JSON.stringify(decoded)); } catch {}
        return decoded;
      } catch (error) {
        console.error('Error fetching clinics from Supabase:', error);
        // Fallback to localStorage
        const stored = localStorage.getItem('system_clinics');
        return stored ? JSON.parse(stored) : DEFAULT_CLINICS;
      }
    },

    saveAll: async function(clinics) {
      // Always keep localStorage in sync immediately
      try { localStorage.setItem('system_clinics', JSON.stringify(clinics)); } catch {}

      if (!import.meta.env.VITE_SUPABASE_URL) return;
      
      try {
        // Update or insert each clinic — encode extra fields into notes
        for (const clinic of clinics) {
          let previousLogo = '';
          try {
            const existingLogo = await supabase.from('clinics').select('logo').eq('id', clinic.id).maybeSingle();
            previousLogo = existingLogo.data?.logo || '';
          } catch { /* a new clinic has no packed logo yet */ }
          const payload = this._encodeClinicNotes(clinic, previousLogo);
          const { data: existing } = await supabase.from('clinics').select('id').eq('id', clinic.id).single();
          if (existing) {
            await db.clinics.update(clinic.id, payload);
          } else {
            await db.clinics.create(payload);
          }
        }
        console.log('✅ Clinics saved to Supabase');
      } catch (error) {
        console.error('Error saving clinics to Supabase:', error);
        localStorage.setItem('system_clinics', JSON.stringify(clinics));
      }
    },

    saveOne: async function(clinic) {
      if (!clinic?.id) return clinic;
      const current = await this.getAll();
      const list = Array.isArray(current) ? current : [];
      const next = list.some((row) => row.id === clinic.id)
        ? list.map((row) => (row.id === clinic.id ? { ...row, ...clinic } : row))
        : [...list, clinic];
      try { localStorage.setItem('system_clinics', JSON.stringify(next)); } catch { /* ignore */ }
      if (!import.meta.env.VITE_SUPABASE_URL) return clinic;
      let previousLogo = '';
      try {
        const existingLogo = await supabase.from('clinics').select('logo').eq('id', clinic.id).maybeSingle();
        previousLogo = existingLogo.data?.logo || '';
      } catch { /* a new clinic has no packed logo yet */ }
      const payload = this._encodeClinicNotes(clinic, previousLogo);
      const { data: existing } = await supabase.from('clinics').select('id').eq('id', clinic.id).maybeSingle();
      if (existing) await db.clinics.update(clinic.id, payload);
      else await db.clinics.create(payload);
      return clinic;
    },

    createClinic: async (clinicData, adminData) => {
      // 0. Server orqali (RLS yoqilganda anon yozolmaydi): klinika + admin, parol bcrypt bilan.
      if (import.meta.env.VITE_SUPABASE_URL) {
        const draft = {
          ...clinicData,
          status: clinicData.status || 'Active',
          created_at: new Date().toISOString(),
          plan: clinicData.plan || 'basic',
        };
        const srv = await crmAuthApi('register', {
          body: {
            clinic: base44.clinic._encodeClinicNotes(draft),
            admin: { id: adminData.id, username: adminData.username, password: adminData.password, name: adminData.name, full_name: adminData.full_name },
          },
        });
        if (srv.status === 409) throw new Error(translate('remaining.api.clinicIdTaken'));
        if (srv.status === 200 && srv.data?.ok) {
          const { password: _pw, ...safeDraft } = draft;
          try {
            const localClinics = JSON.parse(localStorage.getItem('system_clinics') || '[]');
            localClinics.push(safeDraft);
            localStorage.setItem('system_clinics', JSON.stringify(localClinics));
          } catch { /* ignore */ }
          return safeDraft;
        }
        const known = {
          weak_password: translate('remaining.api.passwordMin'),
          invalid_payload: translate('remaining.api.clinicIncomplete'),
        };
        throw new Error(known[srv.data?.error] || translate('remaining.api.clinicCreateFailed'));
      }

      throw new Error(translate('remaining.api.clinicCreateNoServer'));
    },


    getById: async (id) => {
      if (!id) return null;
      try {
        const row = await db.clinics.getById(id);
        return base44.clinic._decodeClinicNotes(row);
      } catch (error) {
        console.warn('Clinic getById failed:', error?.message || error);
        return null;
      }
    },

    deleteClinic: async (id) => {
      const clinicId = String(id || '').trim();
      const key = clinicId.toLowerCase();
      if (!clinicId || key === 'default_clinic' || key === 'ava-dent') {
        throw new Error(translate('remaining.api.clinicDeleteForbidden'));
      }

      const tables = [
        'payments', 'appointments', 'leads', 'treatment_plans', 'recalls',
        'expenses', 'implants', 'implant_brands', 'xrays', 'cases',
        'services', 'inventory', 'technicians', 'technician_jobs', 'notes',
        'tooth_records', 'service_categories', 'case_categories', 'patients',
      ];

      for (const table of tables) {
        let query = supabase.from(table).delete().eq('clinic_id', clinicId);
        if (table === 'patients') query = query.neq('id', 'patient-y2ii8ynf2');
        const { error } = await query;
        if (error && error.code !== '42P01' && error.code !== 'PGRST205') {
          console.warn(`Clinic data delete ${table}:`, error.message);
        }
      }

      const removedClinic = await supabase.from('clinics').delete().eq('id', clinicId).select('id');
      if (removedClinic.error || !removedClinic.data?.length) {
        throw new Error(removedClinic.error?.message || translate('remaining.api.clinicDeleteFailed'));
      }

      const { data: staff } = await supabase.from('users').select('id').eq('clinic_id', clinicId);
      for (const user of staff || []) {
        if (!user?.id) continue;
        const removed = await supabase.from('users').delete().eq('id', user.id).select('id');
        if (removed.error || !removed.data?.length) {
          console.warn('User delete failed:', removed.error?.message || user.id);
        }
      }

      try {
        const clinics = JSON.parse(localStorage.getItem('system_clinics') || '[]')
          .filter((clinic) => String(clinic?.id || '').toLowerCase() !== key);
        localStorage.setItem('system_clinics', JSON.stringify(clinics));
        const users = JSON.parse(localStorage.getItem('system_users') || '[]')
          .filter((user) => String(user?.clinic_id || '').toLowerCase() !== key);
        localStorage.setItem('system_users', JSON.stringify(users));
      } catch { /* ignore */ }

      return { id: clinicId };
    },

    getCurrentClinic: async () => {
      const id = localStorage.getItem('current_clinic_id') || localStorage.getItem('clinic_id') || 'default_clinic';
      const clinics = await base44.clinic.getAll();
      let current = clinics.find(c => c.id === id) || clinics.find(c => c.id === 'default_clinic');
      if (!current) {
        current = { id, name: 'Dental Clinic', status: 'Active' };
      }
      if (current.api_key) delete current.api_key;
      return current;
    },

    updateClinic: async function(id, dataToUpdate) {
      try {
        const clinics = await base44.clinic.getAll();
        const index = clinics.findIndex(c => c.id === id);
        if (index !== -1) {
          clinics[index] = { ...clinics[index], ...dataToUpdate };
        } else if (clinics.length > 0) {
          clinics[0] = { ...clinics[0], ...dataToUpdate, id: id || clinics[0].id };
        } else {
          clinics.push({ id: id || 'default_clinic', name: 'Dental Clinic', ...dataToUpdate });
        }
        
        // Save merged clinics to localStorage IMMEDIATELY for instant persistence
        try {
          localStorage.setItem('system_clinics', JSON.stringify(clinics));
          const currentUpdated = clinics.find(c => c.id === id) || clinics[0];
          if (currentUpdated) {
            localStorage.setItem('clinic_settings', JSON.stringify(currentUpdated));
          }
        } catch(e) {}

        const merged = clinics.find((row) => row.id === id) || clinics[0];
        if (merged) await base44.clinic.saveOne(merged);
      } catch (error) {
        console.error('Error updating clinic:', error);
      }
    },

    
    setCurrent: (id) => {
      localStorage.setItem('current_clinic_id', id);
      window.location.reload();
    },

    isValid: async (id) => {
      if (!import.meta.env.VITE_SUPABASE_URL) {
        const clinics = base44.clinic.getAll();
        return Array.isArray(clinics) ? clinics.find(c => c.id === id) : null;
      }
      
      try {
        const clinic = await db.clinics.getById(id);
        return clinic;
      } catch (error) {
        console.error('Error validating clinic:', error);
        return null;
      }
    },

    logout: () => {
      clearServerSession();
      localStorage.removeItem('current_clinic_id');
      localStorage.removeItem('is_authenticated');
      localStorage.removeItem('user_id');
      localStorage.removeItem('user_name');
      localStorage.removeItem('user_role');
      window.location.reload();
    }
  },

  // User authentication and management
  auth: {
    // Get all users for a clinic
    getUsers: async (clinicId) => {
      try {
        const normId = clinicId?.toLowerCase().replace(/-/g, '');
        const serverRows = (await clinicStaffRowsOrSelf()).rows;
        if (serverRows) {
          const scoped = serverRows.filter((u) => u.clinic_id?.toLowerCase().replace(/-/g, '') === normId);
          return visibleStaffList(scoped.map(applyStaffOverride));
        }
        
        // 1. Fetch from all sources
        let supabaseUsers = [];
        if (import.meta.env.VITE_SUPABASE_URL) {
          const { data, error } = await supabase.from('users').select(USER_PUBLIC_COLUMNS.join(','));
          if (!error && data) {
             supabaseUsers = data.filter(u => u.clinic_id?.toLowerCase().replace(/-/g, '') === normId);
          }
        }

        const sysUsers = JSON.parse(localStorage.getItem('system_users') || '[]');
        const mockUsers = JSON.parse(localStorage.getItem(`mock_db_${clinicId}_User`) || '[]');
        const mockUsersAlt = JSON.parse(localStorage.getItem(`mock_db_${clinicId?.replace(/-/g, '')}_User`) || '[]');

        const realUsers = [...supabaseUsers, ...mockUsers, ...mockUsersAlt];
        const uniqueMap = new Map();
        
        // 2. If we have REAL users, we ignore the DEFAULT demo users
        const sources = realUsers.length > 0 ? realUsers : [...realUsers, ...sysUsers];

        sources.forEach(u => {
          const uClinicNorm = u.clinic_id?.toLowerCase().replace(/-/g, '');
          if (uClinicNorm === normId) {
            uniqueMap.set(u.id || u.username, u);
          }
        });

        const merged = Array.from(uniqueMap.values());
        const userLoader = new HybridEntityLoader('User');
        const enriched = userLoader._enrich(merged);
        
        // If still empty, return filtered DEFAULT_USERS
        if (enriched.length === 0) {
          return visibleStaffList(userLoader._enrich(DEFAULT_USERS.filter(u => u.clinic_id?.toLowerCase().replace(/-/g, '') === normId)));
        }

        return visibleStaffList(enriched);
      } catch (error) {
        if (error?.code === 'staff_list_unavailable') throw error;
        console.error('Error in getUsers prioritization:', error);
        const userLoader = new HybridEntityLoader('User');
        return visibleStaffList(userLoader._enrich(DEFAULT_USERS.filter(u => u.clinic_id?.toLowerCase().replace(/-/g, '') === clinicId?.toLowerCase().replace(/-/g, ''))));
      }
    },

    // Get all users (for super admin)
    getAllUsers: async () => {
      if (!import.meta.env.VITE_SUPABASE_URL) {
        const stored = localStorage.getItem('system_users');
        if (!stored) {
          localStorage.setItem('system_users', JSON.stringify(DEFAULT_USERS));
          return visibleStaffList(DEFAULT_USERS);
        }
        return visibleStaffList(JSON.parse(stored));
      }

      const serverRows = (await clinicStaffRowsOrSelf()).rows;
      if (serverRows) return visibleStaffList(serverRows);
      
      try {
        const users = await db.users.getAll();
        return visibleStaffList(users);
      } catch (error) {
        console.error('Error fetching users from Supabase:', error);
        const stored = localStorage.getItem('system_users');
        return visibleStaffList(stored ? JSON.parse(stored) : DEFAULT_USERS);
      }
    },

    // Fresh DB read (no cache, no local overrides) — used to confirm a staff write really persisted
    readUserFresh: async (userId) => {
      if (!userId || !import.meta.env.VITE_SUPABASE_URL) return null;
      RequestCache.invalidate('User');
      try {
        const serverRows = await fetchServerClinicStaff();
        if (serverRows) {
          const hit = serverRows.find((row) => String(row.id) === String(userId));
          return hit ? visibleStaffRow(hit) : null;
        }
        if (!staffActorIsManager() && String(userId) !== String(currentStaffActor()?.userId || '')) {
          throw staffListUnavailableError();
        }
        const { data, error } = await supabase.from('users').select(USER_PUBLIC_COLUMNS.join(',')).eq('id', userId).maybeSingle();
        if (error || !data) return null;
        return visibleStaffRow(new HybridEntityLoader('User')._decodeNotes(data));
      } catch {
        return null;
      }
    },

    // Get single user by ID — tez va samarali (faqat 1 qator DB so'rov)
    getUserById: async (userId) => {
      if (!userId) return null;

      // 1. Avval cache'dan tekshir (5 daqiqa davomida qayta so'rov ketmaydi)
      const cacheKey = `User:byId:${userId}`;
      const cached = RequestCache.get(cacheKey);
      if (cached) return cached;

      const userLoader = new HybridEntityLoader('User');

      if (!import.meta.env.VITE_SUPABASE_URL) {
        // localStorage fallback
        const stored = localStorage.getItem('system_users');
        const users = stored ? JSON.parse(stored) : DEFAULT_USERS;
        return visibleStaffRow(users.find(u => u.id === userId) || null);
      }

      const promise = (async () => {
        try {
          const serverRows = await fetchServerClinicStaff();
          if (serverRows) {
            const hit = serverRows.find((row) => String(row.id) === String(userId));
            return hit ? visibleStaffRow(applyStaffOverride(hit)) : null;
          }
          if (!staffActorIsManager() && String(userId) !== String(currentStaffActor()?.userId || '')) {
            throw staffListUnavailableError();
          }
          const { data, error } = await supabase
            .from('users')
            .select(USER_PUBLIC_COLUMNS.join(','))
            .eq('id', userId)
            .maybeSingle();

          if (error || !data) {
            // Fallback: localStorage'dan qidirish
            const stored = localStorage.getItem('system_users');
            const users = stored ? JSON.parse(stored) : DEFAULT_USERS;
            return visibleStaffRow(users.find(u => u.id === userId) || null);
          }

          // Tech fields ni decode qilib qaytarish — parolni UI/cache ga chiqarmaymiz
          return visibleStaffRow(applyStaffOverride(userLoader._decodeNotes(data)));
        } catch (err) {
          if (err?.code === 'staff_list_unavailable') throw err;
          console.error('[getUserById] Error:', err);
          const stored = localStorage.getItem('system_users');
          const users = stored ? JSON.parse(stored) : DEFAULT_USERS;
          return visibleStaffRow(users.find(u => u.id === userId) || null);
        }
      })();

      return RequestCache.set(cacheKey, promise);
    },

    // Add new user - saves to BOTH Supabase AND localStorage for reliable login
    addUser: async (userData) => {
      const newUser = {
        ...userData,
        id: userData.id || 'user-' + Math.random().toString(36).substring(2, 11),
        name: userData.name || userData.full_name || userData.username,
        full_name: userData.full_name || userData.name || userData.username,
        created_at: new Date().toISOString()
      };
      const plainPassword = newUser.password;
      delete newUser.password;

      const rememberLocal = (row) => {
        try {
          const existing = JSON.parse(localStorage.getItem('system_users') || '[]');
          const alreadyExists = existing.find(u => u.id === row.id || (u.username === row.username && u.clinic_id === row.clinic_id));
          if (!alreadyExists) {
            existing.push(row);
            localStorage.setItem('system_users', JSON.stringify(existing));
          }
        } catch (e) {
          console.error('localStorage save failed:', e);
        }
      };

      if (import.meta.env.VITE_SUPABASE_URL) {
        const saved = await base44.entities.User.create({ ...newUser, password: plainPassword });
        rememberLocal(sanitizeUser(saved || newUser));
        return sanitizeUser(saved || newUser);
      }

      rememberLocal(newUser);
      return sanitizeUser(newUser);
    },

    // Update user
    updateUser: async (id, data, options) => {
      const writeData = { ...data };
      const plainPassword = writeData.password;
      delete writeData.password;

      // 1. Update in localStorage system_users
      try {
        const stored = localStorage.getItem('system_users');
        if (stored) {
          const users = JSON.parse(stored);
          const index = users.findIndex(u => u.id === id);
          if (index >= 0) {
            users[index] = { ...users[index], ...writeData };
            delete users[index].password;
            localStorage.setItem('system_users', JSON.stringify(users));
          }
        }
      } catch (e) {
        console.error('Update system_users in localStorage failed:', e);
      }

      // 2. Update via User entity loader (Supabase + local cache)
      try {
        const updatedUser = await base44.entities.User.update(id, plainPassword ? { ...writeData, password: plainPassword } : writeData, options);
        console.log('✅ User updated:', id);
        return sanitizeUser(updatedUser || writeData);
      } catch (error) {
        console.error('Error updating user in entity loader:', error);
        throw error;
      }
    },

    // Delete user
    deleteUser: async (id) => {
      // 1. Delete from localStorage system_users
      try {
        const stored = localStorage.getItem('system_users');
        if (stored) {
          let users = JSON.parse(stored).filter(u => u.id !== id);
          localStorage.setItem('system_users', JSON.stringify(users));
        }
      } catch (e) {
        console.error('Delete from system_users in localStorage failed:', e);
      }

      // 2. Delete via User entity loader
      try {
        await base44.entities.User.delete(id);
        console.log('✅ User deleted:', id);
        return true;
      } catch (error) {
        console.error('Error deleting user in entity loader:', error);
        return true;
      }
    },

    // Login validation (Clinic ID + Username + Password)
    login: async (clinicId, username, password) => {
      let user = null;
      let clinic = null;

      const srv = await crmAuthApi('login', { body: { clinic_id: clinicId, username, password } });
      if (srv.status === 200 && srv.data?.ok && srv.data.user) {
        if (srv.data.billing_only && srv.data.billing_token) {
          const { acceptServerLogin } = await import('@/lib/acceptServerLogin');
          const accepted = await acceptServerLogin(srv.data);
          if (!accepted.success) return { success: false, error: translate('remaining.api.sessionFailed') };
          return { success: true, user: accepted.user, billing_only: true };
        }
        const sessionOk = await applyServerSession(srv.data.session);
        if (!sessionOk) {
          await clearServerSession();
          return { success: false, error: translate('remaining.api.sessionFailed') };
        }
        localStorage.setItem('crm_auth_mode', 'server');
        user = srv.data.user;
        if (typeof user.notes === 'string' && user.notes.startsWith('[TECH_DATA]')) {
          user = new HybridEntityLoader('User')._decodeNotes(user);
        }
        clinic = base44.clinic._decodeClinicNotes(srv.data.clinic);
        if (srv.data.billing_only) localStorage.setItem('crm_billing_only', '1');
        else localStorage.removeItem('crm_billing_only');
      } else if (srv.status === 401 || srv.status === 400) {
        return { success: false, error: translate('remaining.api.loginInvalid') };
      } else if (srv.status === 404 && srv.data?.error === 'clinic_not_found') {
        if (['1', 'true', 'yes'].includes(String(import.meta.env.VITE_SIGNUP_V3 || '').toLowerCase())) {
          return { success: false, error: translate('remaining.api.loginInvalid') };
        }
        return { success: false, error: translate('login.clinicNotFound') };
      } else if (srv.status === 403 && srv.data?.error === 'clinic_inactive') {
        return { success: false, error: translate('remaining.api.clinicInactive') };
      } else if (srv.status === 402) {
        return { success: false, error: translate('remaining.api.clinicPaymentExpired') };
      } else {
        return { success: false, error: translate('remaining.api.serverUnreachable') };
      }
      
      if (!clinic) {
        return { success: false, error: translate('login.clinicNotFound') };
      }
      
      if (clinic.status !== 'Active') {
        return { success: false, error: translate('remaining.api.clinicInactive') };
      }

      if (isClinicExpired(clinic.expires_at) && String(clinic.subscription_status || '') !== 'trialing') {
        return { success: false, error: translate('remaining.api.clinicPaymentExpired') };
      }
      
      localStorage.removeItem('auth_token');
      localStorage.removeItem('token');
      localStorage.removeItem('clinic_settings');
      const clinicPlan = applyClinicSession(clinic);

      const safeUser = sanitizeUser(user);

      localStorage.setItem('is_authenticated', 'true');
      localStorage.setItem('user_id', user.id);
      localStorage.setItem('user_name', user.name);
      localStorage.setItem('user_role', user.role);
      localStorage.setItem('clinic_id', user.clinic_id);
      localStorage.setItem('current_clinic_id', user.clinic_id);
      localStorage.setItem('clinic_plan', clinicPlan);
      localStorage.setItem('user_data', JSON.stringify(safeUser));
      
      return { 
        success: true, 
        user: { 
          id: user.id, 
          username: user.username,
          name: user.name, 
          role: user.role, 
          clinic_id: user.clinic_id 
        } 
      };
    },

    // Get current user
    getCurrentUser: () => {
      const userId = localStorage.getItem('user_id');
      if (!userId) return null;
      
      const users = base44.auth.getAllUsers();
      return users.find(u => u.id === userId) || null;
    },

    // Check if authenticated
    isAuthenticated: () => {
      return localStorage.getItem('is_authenticated') === 'true';
    }
  }
};

export const handleApiError = (error) => {
  console.error('API Error:', error);
  return { success: false, error: error.message };
};

export const authenticatedCall = async (apiCall) => {
  try {
    const res = await apiCall();
    return res;
  } catch (error) {
    return handleApiError(error);
  }
};

if (typeof window !== 'undefined') {
  window.addEventListener(BRANCH_EVENT, () => RequestCache.flush());
}
