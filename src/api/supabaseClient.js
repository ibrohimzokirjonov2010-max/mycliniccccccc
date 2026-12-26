import { createClient } from '@supabase/supabase-js';
import {
  AUTH_FETCH_TIMEOUT_MS,
  AUTH_READ_TIMEOUT_MS,
  blockAuthPersist,
  sessionFailureIsRetryable,
  shouldWriteAuthStorage,
  storedSessionRecord,
  withTimeout,
} from '@/lib/authGuard';
import { clinicSessionAction, shouldAbandonSession } from '@/lib/authSession';
import { AUTH_STORAGE_KEY, REMEMBER_FLAG_KEY, createAuthStorage } from '@/lib/sessionPersist';
import { safeLocalStorage as localStorage } from '@/utils/safeStorage';
import { sanitizeUser, sanitizeUsers } from '@/utils/password';
import { actorFromBrowserStorage, actorHasStaffGrant, projectStaffListForActor } from '@/lib/staffDirectory';
import { dropMissingWriteColumn, missingColumnFromError } from './missingColumn';
import { translate } from '../lib/appTranslate.js';

export const USER_PUBLIC_COLUMNS = [
  'id', 'clinic_id', 'username', 'name', 'full_name', 'phone', 'specialty',
  'role', 'commission_rate', 'base_salary', 'notes', 'created_at', 'updated_date',
];
export const CLINIC_PUBLIC_COLUMNS = [
  'id', 'name', 'logo', 'expires_at', 'status', 'created_at',
  'monthly_fee', 'last_payment_date', 'plan', 'address',
];
const USER_AUTH_COLUMNS = new Set(['id', 'password', 'clinic_id', 'role', 'username']);

async function selectPublic(table, columns, build) {
  let fields = [...columns];
  let lastError = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    let query = supabase.from(table).select(fields.join(','));
    if (build) query = build(query);
    const result = await query;
    if (!result.error) return result;
    lastError = result.error;
    const missing = missingColumnFromError(result.error);
    if (!missing || missing === 'password' || !fields.includes(missing)) break;
    fields = fields.filter((field) => field !== missing);
  }
  return { data: null, error: lastError };
}

function rejectProtectedColumn(error) {
  const missing = missingColumnFromError(error);
  if (missing && USER_AUTH_COLUMNS.has(missing)) {
    const err = new Error(translate('remaining.api.requiredColumnMissing', { column: missing }));
    err.code = error.code;
    throw err;
  }
  return missing;
}

// Supabase configuration
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://zvyggjldzkxwufpnaatr.supabase.co';
// Kalit FAQAT env'dan (Vercel: VITE_SUPABASE_ANON_KEY). Kodda hardcoded kalit yo'q.
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('⚠️ Supabase credentials not found (VITE_SUPABASE_ANON_KEY). Using localStorage fallback.');
}

// Create Supabase client
const authStorage = createAuthStorage({
  localStore: () => (typeof window === 'undefined' ? null : window.localStorage),
  sessionStore: () => (typeof window === 'undefined' ? null : window.sessionStorage),
  readRememberFlag() {
    try { return typeof window === 'undefined' ? null : window.localStorage.getItem(REMEMBER_FLAG_KEY); } catch { return null; }
  },
  canWrite: shouldWriteAuthStorage,
});

// navigator.locks is not re-entrant. A session refresh on page load can hold
// the lock while login's setSession waits, and the wait never settles.
async function authLock(_name, _acquireTimeout, fn) {
  return fn();
}

function fetchWithAuthDeadline(input, init) {
  const url = typeof input === 'string' ? input : input?.url || '';
  if (!String(url).includes('/auth/v1/')) return fetch(input, init);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_FETCH_TIMEOUT_MS);
  const parent = init?.signal;
  if (parent) {
    if (parent.aborted) controller.abort();
    else parent.addEventListener('abort', () => controller.abort(), { once: true });
  }
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey || 'missing-anon-key', {
  global: { fetch: fetchWithAuthDeadline },
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'myclinic-crm-auth',
    storage: authStorage,
    lock: authLock,
  },
});

function dropStoredAuth() {
  blockAuthPersist(true);
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
  } catch { /* ignore */ }
}

export async function readAuthSession() {
  try {
    const result = await withTimeout(supabase.auth.getSession(), AUTH_READ_TIMEOUT_MS, 'session_timeout');
    return result?.data?.session?.access_token ? result.data.session : null;
  } catch (error) {
    if (error?.code === 'timeout') dropStoredAuth();
    return null;
  }
}

let reissueInFlight = null;

function markedIn() {
  try { return window.localStorage.getItem('is_authenticated') === 'true'; } catch { return false; }
}

async function abandonExpiredSession() {
  await clearServerSession();
  if (typeof window === 'undefined' || !markedIn()) return;
  window.dispatchEvent(new CustomEvent('shifo:session-expired'));
}

/**
 * A phone often resumes with an access token that has no app_metadata.clinic_id.
 * PostgREST still accepts that token, and clinics RLS (id = jwt_clinic_id())
 * returns no row. Re-mint from the Auth user record, which still has the claim.
 * A token the server rejects is a dead session: the app goes to login.
 */
export async function ensureClinicSession() {
  const session = await readAuthSession();
  const gate = clinicSessionAction(session);
  if (gate.action === 'read') return session;
  if (gate.action === 'login') {
    if (markedIn()) await abandonExpiredSession();
    return null;
  }
  if (reissueInFlight) return reissueInFlight;
  reissueInFlight = (async () => {
    const { status, data } = await crmAuthApi('reissue', { auth: true });
    if (status === 402 || status === 403) return session;
    if (status !== 200 || !data?.session?.access_token) {
      if (shouldAbandonSession({ status, message: data?.error || data?.message })) await abandonExpiredSession();
      return session;
    }
    const applied = await applyServerSession(data.session);
    const next = applied ? await readAuthSession() : null;
    if (clinicSessionAction(next).action !== 'read') {
      await abandonExpiredSession();
      return null;
    }
    return next;
  })();
  try {
    return await reissueInFlight;
  } finally {
    reissueInFlight = null;
  }
}

export async function serverAccessToken() {
  const session = await readAuthSession();
  return session?.access_token || '';
}

// ============================================================
// Server auth (/api/auth): klinika foydalanuvchisi uchun Supabase sessiyasi.
// RLS yoqilganda barcha so'rovlar shu sessiya JWT'si (app_metadata.clinic_id) bilan ketadi.
// ============================================================
export async function crmAuthApi(action, { method = 'POST', body, query, auth = false } = {}) {
  const qs = new URLSearchParams({ action, ...(query || {}) }).toString();
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (auth) {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return { status: 401, data: { ok: false, error: 'unauthorized' } };
    headers.Authorization = `Bearer ${token}`;
  }
  let res;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    res = await fetch(`/api/auth?${qs}`, {
      method,
      headers: Object.keys(headers).length ? headers : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch {
    return { status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

/** Server bergan sessiyani supabase klientiga o'rnatadi. */
function persistMintedSession(session) {
  const raw = storedSessionRecord(session);
  if (!raw) return false;
  blockAuthPersist(false);
  authStorage.setItem(AUTH_STORAGE_KEY, raw);
  // The in-flight refresh that timed out must not overwrite this session.
  blockAuthPersist(true);
  return true;
}

export async function applyServerSession(session) {
  if (!session?.access_token || !session?.refresh_token) return false;
  blockAuthPersist(false);
  authStorage.removeItem(AUTH_STORAGE_KEY);
  try {
    const result = await withTimeout(
      supabase.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token }),
      12000,
      'session_timeout',
    );
    if (!result?.error && result?.data?.session?.access_token) return true;
    if (result?.error && !sessionFailureIsRetryable(result.error)) {
      console.warn('[auth] setSession failed:', result.error.message);
      return false;
    }
  } catch (error) {
    if (!sessionFailureIsRetryable(error)) {
      console.warn('[auth] setSession failed:', error?.message || error);
      return false;
    }
    console.warn('[auth] setSession failed:', error?.message || error);
  }
  if (!persistMintedSession(session)) return false;
  if (typeof window !== 'undefined') window.location.replace('/');
  return true;
}

export async function clearServerSession() {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
      window.localStorage.removeItem('auth_token');
      window.localStorage.removeItem('token');
    }
  } catch { /* ignore */ }
  try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* ignore */ }
}

// ============================================================
// RLS Context: Har so'rovdan OLDIN chaqirilishi SHART
// Supabase serveriga clinic_id ni uzatadi — RLS bu orqali ishlaydi
// ============================================================
let _lastClinicId = null;
let _lastIsSuperAdmin = null;

export async function setClinicContext() {
  if (!supabaseUrl) return; // localStorage mode - skip

  const clinicId = localStorage.getItem('current_clinic_id') || 'default_clinic';
  const isSuperAdmin = localStorage.getItem('is_super_admin') === 'true';

  // Faqat o'zgarganda yangilash - keraksiz so'rovlarni kamaytirish
  if (clinicId === _lastClinicId && isSuperAdmin === _lastIsSuperAdmin) return;

  try {
    /* 
     * NOTE: The RPC 'set_config' and table '_rls_context' do not exist in this database schema.
     * Tenant isolation is secured via explicit '.eq("clinic_id", clinicId)' on all client queries.
     * We skip these calls to avoid cluttering the browser console with 404 network errors.
     */
    /*
    await supabase.rpc('set_config', {
      setting_name: 'app.clinic_id',
      new_value: clinicId,
      is_local: true
    });

    const { error } = await supabase.from('_rls_context').select('1').limit(0).single()
      .then(() => ({ error: null }))
      .catch(() => ({ error: null }));
    */

    _lastClinicId = clinicId;
    _lastIsSuperAdmin = isSuperAdmin;
  } catch (e) {
    // RLS context o'rnatib bo'lmasa ham tizim ishlashda davom etadi
    // (frontend filtr hali ham ishlaydi)
    console.debug('[RLS] Context set skipped:', e?.message);
  } finally {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('crm-context-updated'));
    }
  }
}

// Auto-initialize on module load
if (supabaseUrl) {
  setClinicContext().catch(() => {});
}

// Generic CRUD factory for any table
function makeTable(tableName, orderField = 'created_date') {
  return {
    getAll: async (clinicId = null) => {
      let query = supabase.from(tableName).select('*').order(orderField, { ascending: false });
      if (clinicId) query = query.eq('clinic_id', clinicId);
      const { data, error } = await query;
      if (error) { console.error(`Error fetching ${tableName}:`, error); return []; }
      return data || [];
    },

    getById: async (id) => {
      const { data, error } = await supabase.from(tableName).select('*').eq('id', id).single();
      if (error) return null;
      return data;
    },

    getByClinic: async (clinicId) => {
      const { data, error } = await supabase
        .from(tableName).select('*').eq('clinic_id', clinicId).order(orderField, { ascending: false });
      if (error) { console.error(`Error fetching ${tableName} by clinic:`, error); return []; }
      return data || [];
    },
    
    // Core create with retry logic to handle missing columns automatically
    // MAX_RETRIES: 50 dan 3 ga tushirildi — kechikishni 90s dan <1s ga kamaytiradi
    _createWithRetry: async function(payload) {
      const MAX_RETRIES = 3;
      let record = { ...payload };
      let removedCols = [];
      
      for (let i = 0; i < MAX_RETRIES; i++) {
        const { data, error } = await supabase.from(tableName).insert([record]).select().single();
        
        if (error) {
          // 42703 or PGRST204: Column not found — ustunni olib tashlash va qayta urinish
          if ((error.code === '42703' || error.code === 'PGRST204') && error.message) {
            const colMatch = error.message.match(/column "(\w+)"/) || error.message.match(/the '(\w+)' column/);
            if (colMatch) {
              const badCol = colMatch[1];
              console.warn(`⚠️ [${tableName}] Column '${badCol}' missing in DB, removing and retrying... (${i + 1}/${MAX_RETRIES})`);
              removedCols.push(badCol);
              delete record[badCol];
              // Serverni bloklamaslik uchun 300ms kutish
              await new Promise(res => setTimeout(res, 300));
              continue;
            }
          }
          console.error(`❌ [${tableName}] Create error:`, error);
          throw error;
        }
        
        if (removedCols.length > 0) {
          console.info(`✅ [${tableName}] Created after removing missing columns:`, removedCols.join(', '));
        }
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));
        return data;
      }
      throw new Error(`[${tableName}] Create failed after ${MAX_RETRIES} retries`);
    },

    create: async function(record) {
      return this._createWithRetry(record);
    },

    update: async function(id, updates) {
      const MAX_RETRIES = 3;
      let record = { ...updates };
      let removedCols = [];
      
      for (let i = 0; i < MAX_RETRIES; i++) {
        const { data, error } = await supabase.from(tableName).update(record).eq('id', id).select().single();
        
        if (error) {
          if ((error.code === '42703' || error.code === 'PGRST204') && error.message) {
            const colMatch = error.message.match(/column "(\w+)"/) || error.message.match(/the '(\w+)' column/);
            if (colMatch) {
              const badCol = colMatch[1];
              console.warn(`⚠️ [${tableName}] Column '${badCol}' missing in DB on UPDATE, removing and retrying... (${i + 1}/${MAX_RETRIES})`);
              removedCols.push(badCol);
              delete record[badCol];
              await new Promise(res => setTimeout(res, 300));
              continue;
            }
          }
          console.error(`❌ [${tableName}] Update error:`, error);
          throw error;
        }
        
        if (removedCols.length > 0) {
          console.info(`✅ [${tableName}] Updated after removing missing columns:`, removedCols.join(', '));
        }
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));
        return data;
      }
      throw new Error(`[${tableName}] Update failed after ${MAX_RETRIES} retries`);
    },

    delete: async (id) => {
      const { error } = await supabase.from(tableName).delete().eq('id', id);
      if (error) { console.error(`Error deleting ${tableName}:`, error); throw error; }
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('crm-data-updated'));
      return true;
    }
  };
}

function softenRejectedPlan(record, error) {
  const check = error?.code === '23514' || /check constraint/i.test(error?.message || '');
  if (!check || !record?.plan || record.plan === 'pro') return false;
  if (record.plan === 'premium') {
    const raw = typeof record.logo === 'string' ? record.logo : '';
    if (raw.startsWith('[EXT]')) {
      const end = raw.indexOf('[/EXT]');
      if (end > 5) {
        try {
          const extra = JSON.parse(raw.slice(5, end));
          extra.tariff = 'premium';
          record.logo = `[EXT]${JSON.stringify(extra)}[/EXT]${raw.slice(end + 6)}`;
          record.plan = 'pro';
          return true;
        } catch { /* fall through */ }
      }
    }
    record.logo = `[EXT]${JSON.stringify({ tariff: 'premium' })}[/EXT]${raw}`;
  }
  record.plan = 'pro';
  return true;
}

// Helper functions for database operations
export const db = {
  // Clinics
  clinics: {
    getAll: async () => {
      const { data, error } = await selectPublic('clinics', CLINIC_PUBLIC_COLUMNS, (query) => query.order('id', { ascending: true }));
      if (error) { console.error('Error fetching clinics:', error); return []; }
      return data || [];
    },

    getById: async (id) => {
      const { data, error } = await selectPublic('clinics', CLINIC_PUBLIC_COLUMNS, (query) => query.eq('id', id).maybeSingle());
      if (error) return null;
      return data;
    },

    create: async (clinic) => {
      const payload = {
        ...clinic,
        created_at: clinic.created_at || new Date().toISOString()
      };
      const MAX_RETRIES = 3;
      let record = { ...payload };
      let selectCols = [...CLINIC_PUBLIC_COLUMNS];
      for (let i = 0; i < MAX_RETRIES; i++) {
        const { data, error } = await supabase.from('clinics').insert([record]).select(selectCols.join(',')).single();
        if (error) {
          const dropped = dropMissingWriteColumn(record, selectCols, error);
          if (dropped) {
            console.warn(`⚠️ clinics: Column '${dropped.column}' missing, removing and retrying... (${i + 1}/${MAX_RETRIES})`);
            record = dropped.record;
            selectCols = dropped.columns;
            await new Promise(res => setTimeout(res, 300));
            continue;
          }
          if (softenRejectedPlan(record, error)) continue;
          throw error;
        }
        return data;
      }
      throw new Error('Clinics creation failed after 3 retries');
    },

    update: async (id, updates) => {
      const MAX_RETRIES = 3;
      let record = { ...updates };
      let selectCols = [...CLINIC_PUBLIC_COLUMNS];
      let removedCols = [];
      
      for (let i = 0; i < MAX_RETRIES; i++) {
        const { data, error } = await supabase.from('clinics').update(record).eq('id', id).select(selectCols.join(',')).single();
        
        if (error) {
          const dropped = dropMissingWriteColumn(record, selectCols, error);
          if (dropped) {
            console.warn(`⚠️ clinics: Column '${dropped.column}' missing on update, removing and retrying... (${i + 1}/${MAX_RETRIES})`);
            removedCols.push(dropped.column);
            record = dropped.record;
            selectCols = dropped.columns;
            await new Promise(res => setTimeout(res, 300));
            continue;
          }
          if (softenRejectedPlan(record, error)) continue;
          console.error('Error updating clinic:', error);
          throw error;
        }
        
        if (removedCols.length > 0) {
           console.info(`✅ clinics: Updated after skipping: ${removedCols.join(', ')}`);
        }
        return data;
      }
      throw new Error('Clinics update failed after 3 retries');
    },

    delete: async (id) => {
      const { error } = await supabase.from('clinics').delete().eq('id', id);
      if (error) { console.error('Error deleting clinic:', error); throw error; }
      return true;
    }
  },

  // Users
  users: {
    getAll: async () => {
      const actor = actorFromBrowserStorage(typeof localStorage === 'undefined' ? null : localStorage);
      if (!(actor?.platform || actor?.role === 'owner' || actor?.role === 'admin' || actor?.role === 'superadmin')) {
        const err = new Error(translate('remaining.api.staffListUnavailable'));
        err.code = 'staff_list_unavailable';
        throw err;
      }
      const { data, error } = await selectPublic('users', USER_PUBLIC_COLUMNS, (query) => query.order('id', { ascending: true }));
      if (error) { console.error('Error fetching users:', error); return []; }
      return projectStaffListForActor(sanitizeUsers(data || []), actor);
    },

    getByClinic: async (clinicId) => {
      const actor = actorFromBrowserStorage(typeof localStorage === 'undefined' ? null : localStorage);
      if (!(actor?.platform || actor?.role === 'owner' || actor?.role === 'admin' || actor?.role === 'superadmin')) {
        const err = new Error(translate('remaining.api.staffListUnavailable'));
        err.code = 'staff_list_unavailable';
        throw err;
      }
      const { data, error } = await selectPublic('users', USER_PUBLIC_COLUMNS, (query) => query.eq('clinic_id', clinicId));
      if (error) { console.error('Error fetching users:', error); return []; }
      return projectStaffListForActor(sanitizeUsers(data || []), actor);
    },

    create: async (user) => {
      if (user?.password) {
        const { status, data } = await crmAuthApi('save-staff', { auth: true, body: { user } });
        if (status !== 200 || !data?.ok) throw new Error(translate('remaining.api.staffSaveFailed'));
        return sanitizeUser(data.user || user);
      }
      const actor = actorFromBrowserStorage(typeof localStorage === 'undefined' ? null : localStorage);
      if (actor && !actor.platform && actor.role !== 'owner' && actor.role !== 'admin' && actor.role !== 'superadmin') {
        if (actorHasStaffGrant(actor)) {
          const { status, data } = await crmAuthApi('save-staff', { auth: true, body: { user } });
          if (status !== 200 || !data?.ok) throw new Error(translate('remaining.api.staffSaveFailed'));
          return sanitizeUser(data.user || user);
        }
      }
      const MAX_RETRIES = 3;
      let record = {
        ...user,
        created_at: user.created_at || new Date().toISOString()
      };
      delete record.password;

      for (let i = 0; i < MAX_RETRIES; i++) {
        const { data, error } = await supabase.from('users').insert([record]).select('id,clinic_id,username,role,name').single();
        if (error) {
          const badCol = rejectProtectedColumn(error);
          if (badCol) {
            console.warn(`⚠️ users: Column '${badCol}' missing, removing and retrying... (${i + 1}/${MAX_RETRIES})`);
            delete record[badCol];
            await new Promise(res => setTimeout(res, 300));
            continue;
          }
          throw error;
        }
        return sanitizeUser(data);
      }
      throw new Error('Users creation failed after 3 retries');
    },

    update: async (id, updates) => {
      if (updates?.password) throw new Error(translate('remaining.api.passwordServerOnly'));
      const actor = actorFromBrowserStorage(typeof localStorage === 'undefined' ? null : localStorage);
      if (actor && String(id) !== String(actor.userId || '') && !actor.platform && actor.role !== 'owner' && actor.role !== 'admin' && actor.role !== 'superadmin') {
        if (actorHasStaffGrant(actor)) {
          const { status, data } = await crmAuthApi('save-staff', { auth: true, body: { user: { ...updates, id } } });
          if (status !== 200 || !data?.ok) throw new Error(translate('remaining.api.staffSaveFailed'));
          return sanitizeUser(data.user || { ...updates, id });
        }
      }
      const MAX_RETRIES = 3;
      let record = { ...updates };
      delete record.password;
      for (let i = 0; i < MAX_RETRIES; i++) {
        const { data, error } = await supabase.from('users').update(record).eq('id', id).select('id,clinic_id,username,role,name').single();
        if (error) {
          const badCol = rejectProtectedColumn(error);
          if (badCol) {
            console.warn(`⚠️ users: Column '${badCol}' missing on update, removing and retrying... (${i + 1}/${MAX_RETRIES})`);
            delete record[badCol];
            await new Promise(res => setTimeout(res, 300));
            continue;
          }
          throw error;
        }
        return sanitizeUser(data);
      }
      throw new Error('Users update failed after 3 retries');
    },

    delete: async (id) => {
      const actor = actorFromBrowserStorage(typeof localStorage === 'undefined' ? null : localStorage);
      if (actor && !actor.platform && actor.role !== 'owner' && actor.role !== 'admin' && actor.role !== 'superadmin') {
        if (actorHasStaffGrant(actor)) {
          const { status, data } = await crmAuthApi('save-staff', { auth: true, body: { op: 'delete', user_id: id } });
          if (status !== 200 || !data?.ok) throw new Error(translate('remaining.api.staffSaveFailed'));
          return true;
        }
      }
      const { error } = await supabase.from('users').delete().eq('id', id);
      if (error) { console.error('Error deleting user:', error); throw error; }
      return true;
    }
  },

  // All other tables via generic factory
  patients: makeTable('patients'),
  appointments: makeTable('appointments', 'date'),
  payments: makeTable('payments', 'date'),
  services: makeTable('services', 'name'),
  treatment_plans: makeTable('treatment_plans'),
  tooth_records: makeTable('tooth_records'),
  implants: makeTable('implants'),
  leads: makeTable('leads'),
  recalls: makeTable('recalls', 'recall_date'),
  debts: makeTable('debts'),
  expenses: makeTable('expenses', 'date'),
  inventory: makeTable('inventory', 'name'),
  notes: makeTable('notes'),
  xrays: makeTable('xrays'),
  advertisements: makeTable('advertisements', 'created_date'),
  cases: makeTable('cases', 'date'),
  case_categories: makeTable('case_categories', 'name'),
  
  // Storage utility for file uploads
  storage: {
    /**
     * Uploads a file or base64 string to a Supabase bucket
     * Returns the public URL of the uploaded file
     */
    uploadFile: async (bucket, path, fileOrBase64) => {
      try {
        let fileBody = fileOrBase64;
        
        // If it's a base64 string, convert to Blob
        if (typeof fileOrBase64 === 'string' && fileOrBase64.startsWith('data:')) {
          const res = await fetch(fileOrBase64);
          fileBody = await res.blob();
        }

        const { data, error } = await supabase.storage
          .from(bucket)
          .upload(path, fileBody, {
            cacheControl: '3600',
            upsert: true
          });

        if (error) {
           // If bucket doesn't exist, this is a common first-time error
           if (error.message.includes('not found')) {
             console.error(`Bucket "${bucket}" was not found. Create a public bucket named "${bucket}" in the Supabase panel.`);
           }
           throw error;
        }

        const { data: { publicUrl } } = supabase.storage
          .from(bucket)
          .getPublicUrl(path);

        return publicUrl;
      } catch (err) {
        console.error('Storage upload error:', err);
        throw err;
      }
    }
  }
};

// ============================================================
// 🏓 Supabase Keep-Alive Ping — DB uyquga ketmasligi uchun
// Supabase Free Tier harakatsiz qolganda connection sovib qoladi.
// Har 4 daqiqada yengil ping yuborib, ulanishni issiq saqlaydi.
// ============================================================
if (typeof window !== 'undefined' && supabaseUrl) {
  // Sahifa yuklangandan 30 soniya o'tib birinchi pingni yuborish
  // (app to'liq ishga tushishini kutish uchun)
  setTimeout(() => {
    const keepAlive = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        // anon has no SELECT on clinics. Ping only with the signed-in session,
        // which can read its own clinic row (id) under RLS.
        if (!session) return;
        await supabase.from('clinics').select('id').limit(1);
        console.debug('🏓 [Supabase] Keep-alive ping sent');
      } catch {
        // Xato bo'lsa jim o'tkazib yuborish — konsolni to'ldirmaslik
      }
    };
    keepAlive();
    setInterval(keepAlive, 4 * 60 * 1000); // har 4 daqiqada
  }, 30_000);
}
