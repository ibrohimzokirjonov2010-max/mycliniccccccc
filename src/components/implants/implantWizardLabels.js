/** Human labels for implant extra services — never render raw i18n keys. */

import { translate } from '../../i18n/translate.js';

export const IMPLANT_WIZARD_STEP2_MARKER = 'implant-step2-services-scroll-pad-v3';

export const SERVICE_FALLBACK_KEYS = {
  surgical_guide: 'implants.services.surgical_guide',
  zirkon_crown: 'implants.services.zirkon_crown',
  zircon_crown: 'implants.services.zirkon_crown',
  metal_crown: 'implants.services.metal_crown',
  emax_crown: 'implants.services.emax_crown',
  temp_crown: 'implants.services.temp_crown',
  veneer: 'implants.services.veneer',
  abutment: 'implants.services.abutment',
  standard_abutment: 'implants.services.standard_abutment',
  zirkon_abutment: 'implants.services.zirkon_abutment',
  healing_abutment: 'implants.services.healing_abutment',
  formik: 'implants.services.formik',
  cover_screw: 'implants.services.cover_screw',
  multi_unit: 'implants.services.multi_unit',
  sinus_open: 'implants.services.sinus_open',
  sinus_closed: 'implants.services.sinus_closed',
  open_sinus: 'implants.services.open_sinus',
  closed_sinus: 'implants.services.closed_sinus',
  sst_transplant: 'implants.services.sst_transplant',
  sst: 'implants.services.sst',
  piezosurgery: 'implants.services.piezosurgery',
  piezo: 'implants.services.piezo',
  bone_graft: 'implants.services.bone_graft',
  membrane: 'implants.services.membrane',
  prf: 'implants.services.prf',
  nkr: 'implants.services.nkr',
  extraction: 'implants.services.extraction',
  gingivoplasty: 'implants.services.gingivoplasty',
  explantation: 'implants.services.explantation',
};

export function serviceFallbackLabel(id) {
  const key = SERVICE_FALLBACK_KEYS[id];
  return key ? translate(key) : '';
}

export const SERVICE_ALIASES = {
  abutment: 'standard_abutment',
  sinus_open: 'open_sinus',
  sinus_closed: 'closed_sinus',
  sst_transplant: 'sst',
  piezosurgery: 'piezo',
  formik: 'healing_abutment',
};

export function normalizeServiceId(raw) {
  const id = String(raw || '')
    .replace(/^implants\.services\./i, '')
    .trim();
  return SERVICE_ALIASES[id] || id;
}

export function looksLikeI18nKey(value) {
  const s = String(value || '').trim();
  if (!s) return true;
  if (s.startsWith('implants.')) return true;
  if (/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/i.test(s)) return true;
  return false;
}

export function getServiceLabel(service, t) {
  const id = normalizeServiceId(service?.id || service?.service_id);
  const fromI18n = id && typeof t === 'function' ? t(`implants.services.${id}`, '') : '';
  const candidates = [fromI18n, serviceFallbackLabel(id), service?.label, service?.name];
  for (const c of candidates) {
    if (c && !looksLikeI18nKey(c)) return String(c);
  }
  if (id) {
    const human = id.replace(/_/g, ' ').trim();
    if (human && !looksLikeI18nKey(human)) {
      return human.charAt(0).toUpperCase() + human.slice(1);
    }
  }
  return translate('remaining.implants.serviceFallback');
}

export function mergeExtraServicesCatalog(clinicList, defaults) {
  const byId = new Map();
  (defaults || []).forEach((s) => {
    const id = normalizeServiceId(s.id);
    if (!id) return;
    byId.set(id, {
      id,
      label: s.label || s.name || serviceFallbackLabel(id) || id,
      defaultPrice: Number(s.defaultPrice ?? s.price) || 0,
      category: s.category || 'Boshqa',
    });
  });
  (clinicList || []).forEach((s) => {
    const id = normalizeServiceId(s.id || s.service_id);
    if (!id) return;
    const prev = byId.get(id) || {};
    const rawName = s.name || s.label;
    byId.set(id, {
      id,
      label: looksLikeI18nKey(rawName) ? (prev.label || serviceFallbackLabel(id) || rawName) : rawName,
      defaultPrice: Number(s.price ?? s.defaultPrice ?? prev.defaultPrice) || 0,
      category: s.category || prev.category || 'Boshqa',
    });
  });
  return [...byId.values()];
}
