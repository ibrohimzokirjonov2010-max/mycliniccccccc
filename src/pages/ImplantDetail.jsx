import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { profileState } from '@/hooks/useBack';
import BackButton from '@/components/ui/BackButton';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft, Edit2, Trash2, Printer, Plus, AlertTriangle,
  Clock, FileText, Camera, Activity, Phone,
  Building2, Layers, Settings2, Hash, UserRound, CalendarDays,
  BellRing, Receipt, Table as TableIcon,
  FileSpreadsheet, Sparkles, Check, ExternalLink, Calendar, PlusCircle, Send, ChevronRight as ChevronRightIcon
} from 'lucide-react';
import { 
  Tooth, ImplantIcon, CrownIcon, FormerIcon, AbutmentIcon, 
  BoneGraftIcon, SinusLiftIcon, DentalSurgicalIcon, BrandStockIcon,
  ClinicalRevenueIcon 
} from '@/components/ui/Icons';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toImplantFdi, uniqueImplantToothKeys } from '@/lib/fdiNotation';
import { useTranslation } from '@/i18n/LanguageContext';
import { useClinic } from '@/lib/ClinicContext';
import { toast } from 'sonner';
import { syncImplantPlan, removeImplantPlan, backfillImplantPlans, autoSyncImplantPlan } from '@/lib/implantPlan';
import { uploadImage } from '@/utils/imageUpload';
import { cn, formatCurrency } from '@/lib/utils';
import { ClinicDateField } from '@/components/ui/ClinicDateField';
import ImplantForm from '../components/implants/ImplantForm';
import ImplantWizardFactura from '../components/implants/ImplantWizardFactura';
import { facturaFromImplantRecord, printImplantFactura } from '../components/implants/implantFactura';
import { DEFAULT_IMPLANT_BRANDS, listImplantBrandsReadOnly } from '../components/implants/ImplantBrandsModal';
import {
  buildLinkedServiceModel,
  caseServicesGrandTotal,
  linkedServicesForTooth,
  toothServicesTotal,
} from '../components/implants/linkedImplantServices';
import ClinicalStepper, {
  CLINICAL_STEPS,
  getStatusRank,
  LIFECYCLE_COLORS,
  normalizeLifecycleStatus,
  SHORT_STATUS_LABEL,
} from '../components/implants/ClinicalStepper';
import {
  PassportSpecsCard,
  formatImplantSize,
  MiniFdiChart,
  StageMediaRail,
  ClinicalTimeline,
  LinkedServicesCard,
} from '../components/implants/ClinicalPassportCards';
import ImplantToothChart from '../components/implants/ImplantToothChart';
import jsPDF from 'jspdf';
import { useIsMobile } from '@/hooks/useIsMobile';
import { formatClinicDate } from '@/lib/clinicTime';

// Defensive rendering helper
const safeRender = (val, fallback = '—') => {
  if (val == null || val === '') return fallback;
  if (typeof val === 'string' || typeof val === 'number') return val;
  if (typeof val === 'object') return val.label || val.name || val.title || JSON.stringify(val).substring(0, 20);
  return String(val);
};

// Convert internal tooth ID (ul2, ur8, ll1, lr5) → FDI number (22, 18, 31, 45)
const toothIdToFdi = (id) => {
  if (!id) return id;
  const s = String(id);
  const match = s.match(/^(ur|ul|lr|ll)(\d+)$/);
  if (!match) return s;
  const [, quad, num] = match;
  const quadMap = { ur: '1', ul: '2', ll: '3', lr: '4' };
  return quadMap[quad] + num;
};

// Preset Quick Services for Dental/Implant procedures
const PRESET_SERVICES = [
  { label: 'Metallokeramika Karonka', name: 'Metallokeramika Karonka', icon: CrownIcon, iconColor: 'text-indigo-600', defaultPrice: 800000, category: 'Ortopediya' },
  { label: 'Zirkon Karonka', name: 'Zirkon Karonka', icon: CrownIcon, iconColor: 'text-indigo-600', defaultPrice: 1500000, category: 'Ortopediya' },
  { label: 'E-Max Press Karonka', name: 'E-Max Karonka', icon: CrownIcon, iconColor: 'text-indigo-600', defaultPrice: 1800000, category: 'Ortopediya' },
  { label: 'Yopiq Sinus-lifting', name: 'Yopiq Sinus-lifting', icon: SinusLiftIcon, iconColor: 'text-sky-600', defaultPrice: 1500000, category: 'Sinus' },
  { label: 'Ochiq Sinus-lifting', name: 'Ochiq Sinus-lifting', icon: SinusLiftIcon, iconColor: 'text-sky-600', defaultPrice: 2500000, category: 'Sinus' },
  { label: 'Suyak ekish (Bone graft)', name: 'Suyak ekish (Bone graft)', icon: BoneGraftIcon, iconColor: 'text-emerald-600', defaultPrice: 1200000, category: 'Graft' },
  { label: 'Membrana qo\'yish', name: 'Membrana qo\'yish', icon: BoneGraftIcon, iconColor: 'text-emerald-600', defaultPrice: 800000, category: 'Graft' },
  { label: 'Standart Abutment', name: 'Standart Abutment', icon: AbutmentIcon, iconColor: 'text-purple-600', defaultPrice: 300000, category: 'Komponent' },
  { label: 'Individual Zirkon Abutment', name: 'Individual Zirkon Abutment', icon: AbutmentIcon, iconColor: 'text-purple-600', defaultPrice: 600000, category: 'Komponent' },
  { label: 'Formik (Healing Abutment)', name: 'Formik qo\'yish', icon: FormerIcon, iconColor: 'text-amber-600', defaultPrice: 100000, category: 'Komponent' },
  { label: 'Boshqa amaliyot', name: 'Boshqa xizmat', icon: DentalSurgicalIcon, iconColor: 'text-slate-600', defaultPrice: 500000, category: 'Boshqa' }
];

export default function ImplantDetail() {
  const { t, language } = useTranslation();
  const { clinicName } = useClinic();
  const { id } = useParams();
  const navigate = useNavigate();

  const [implant, setImplant] = useState(null);
  const isPhone = useIsMobile(769);
  const [phoneJaw, setPhoneJaw] = useState('upper');
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('excel'); // 'excel' | 'clinical' | 'docs' | 'timeline'
  const [editOpen, setEditOpen] = useState(false);
  const [facturaOpen, setFacturaOpen] = useState(false);
  const [catalogBrands, setCatalogBrands] = useState(null);
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [zoomImg, setZoomImg] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [relatedTeeth, setRelatedTeeth] = useState([]);
  const [selectedRelatedTooth, setSelectedRelatedTooth] = useState(null);
  // implant-case-isolation-v1: tooth picked on another case's page; applied after that case loads.
  const pendingToothRef = useRef(null);

  // New Service Form State
  const [serviceForm, setServiceForm] = useState({
    service_name: 'Metallokeramika Karonka',
    date: new Date().toISOString().split('T')[0],
    tooth_number: '',
    firma: '',
    price: 800000,
    notes: ''
  });

  // Milestone Dialog State
  const [uploadingSlot, setUploadingSlot] = useState(null);
  const [addMilestoneOpen, setAddMilestoneOpen] = useState(false);
  const [milestoneForm, setMilestoneForm] = useState({
    status: 'Integratsiya bosqichi',
    date: new Date().toISOString().split('T')[0],
    note: '',
    doctor: ''
  });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [items, pats] = await Promise.all([
        base44.entities.Implant.filter({ id }),
        base44.entities.Patient.list('full_name', 200),
      ]);
      let currentImplant = items[0] || null;
      
      if (currentImplant && !currentImplant.lifecycle_status) {
        currentImplant.lifecycle_status = "O'rnatildi";
      }
      
      setImplant(currentImplant);
      setPatients(pats || []);
      
      if (currentImplant?.patient_id) {
        try {
          const related = await base44.entities.Implant.filter({
            patient_id: currentImplant.patient_id
          });
          const uniqueRelated = Array.from(new Map((related || []).map(item => [item.id, item])).values())
            .sort((a, b) => String(a.placement_date || '').localeCompare(String(b.placement_date || '')));
          setRelatedTeeth(uniqueRelated);
          // Keep selection on current route implant (or the tooth picked on another case)
          setSelectedRelatedTooth(pendingToothRef.current || currentImplant.id);
          pendingToothRef.current = null;
          // Shu bemorning reja/qarzi hali bog'lanmagan implantlari uchun "Implantlar" rejasi (bir marta, takrorlamasdan).
          backfillImplantPlans(uniqueRelated, { patients: pats || [] })
            .then((res) => {
              if (res?.created > 0) {
                toast.success(`«Implantlar» rejasi va qarz yaratildi: ${formatCurrency(Number(res.total))}`);
              }
            })
            .catch((planErr) => console.error('Implant plan backfill failed:', planErr));
        } catch {
          setRelatedTeeth([]);
        }
      }
    } catch (err) {
      console.error(err);
      toast.error("Ma'lumotlarni yuklashda xatolik");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => { setSelectedRelatedTooth(pendingToothRef.current || id || null); }, [id]);

  // Build case teeth items for left rail switcher (placed before early returns for React Rules of Hooks)
  // Prefer expanding the CURRENT multi-tooth case over dumping all patient-related implants
  // (relatedTeeth > 1 previously hid per-tooth FDI labels and made both chips show #11).
  const switcherItems = useMemo(() => {
    const cur = implant;
    if (!cur) return [];

    const expandMultiTooth = (rec) => {
      const teeth = rec.tooth_numbers || (rec.tooth_number ? [rec.tooth_number] : (rec.tooth_id ? [rec.tooth_id] : []));
      const uniqueTeeth = uniqueImplantToothKeys(Array.isArray(teeth) ? teeth : String(teeth || '').split(/[,·]/));
      if (uniqueTeeth.length <= 1) return null;
      return uniqueTeeth.map((tId) => {
        const fdi = toImplantFdi(tId);
        const tData = rec.tooth_data_map?.[tId] || rec.tooth_data_map?.[fdi] || {};
        const toothTimeline = Array.isArray(tData.timeline) ? tData.timeline : null;
        const caseTimeline = Array.isArray(rec.timeline) ? rec.timeline : [];
        const fdiStr = String(fdi || '');
        const inheritedTimeline = caseTimeline.filter((event) => {
          const tag = event?.tooth_fdi || event?.tooth_number || event?.tooth_key;
          if (!tag) return true;
          return String(toImplantFdi(tag) || tag) === fdiStr;
        });
        return {
          ...rec,
          id: `${rec.id}__${tId}`,
          syntheticToothKey: tId,
          tooth_id: tId,
          tooth_number: fdi,
          tooth_numbers: [tId],
          firma: tData.firma || rec.firma,
          firma_custom: tData.firma_custom || rec.firma_custom,
          brend: tData.brend || rec.brend,
          diameter: tData.diameter != null && tData.diameter !== '' ? tData.diameter : rec.diameter,
          length: tData.length != null && tData.length !== '' ? tData.length : rec.length,
          lot_number: tData.lot_number != null && tData.lot_number !== '' ? tData.lot_number : rec.lot_number,
          torque: tData.torque != null && tData.torque !== '' ? tData.torque : rec.torque,
          isq: tData.isq != null && tData.isq !== '' ? tData.isq : rec.isq,
          bone_type: tData.bone_type || rec.bone_type,
          price: (tData.price != null && tData.price !== '') ? tData.price : rec.price,
          narxi: (tData.price != null && tData.price !== '') ? tData.price : (rec.narxi || rec.price),
          service_name: tData.service_name || rec.service_name,
          lifecycle_status: tData.lifecycle_status || rec.lifecycle_status,
          status: tData.lifecycle_status || rec.status || rec.lifecycle_status,
          timeline: toothTimeline && toothTimeline.length > 0 ? toothTimeline : inheritedTimeline,
        };
      });
    };

    const currentExpanded = expandMultiTooth(cur);
    if (currentExpanded && relatedTeeth.length <= 1) return currentExpanded;

    if (relatedTeeth.length > 1) {
      return relatedTeeth.flatMap((rec) => {
        const expanded = expandMultiTooth(rec);
        if (expanded) return expanded;
        const key = rec.tooth_id || (Array.isArray(rec.tooth_numbers) && rec.tooth_numbers[0]) || rec.tooth_number;
        const match = key ? String(key).match(/^(ur|ul|lr|ll)(\d+)$/) : null;
        const fdi = match ? ({ ur: '1', ul: '2', ll: '3', lr: '4' }[match[1]] + match[2]) : (key ? String(key) : null);
        return [{
          ...rec,
          tooth_id: key || rec.tooth_id,
          tooth_number: fdi || rec.tooth_number,
          tooth_numbers: key ? [key] : (rec.tooth_numbers || (rec.tooth_number ? [rec.tooth_number] : [])),
        }];
      });
    }

    return [cur];
  }, [relatedTeeth, implant]);

  const linkedModel = useMemo(
    () => (implant ? buildLinkedServiceModel(implant) : { teeth: [], rows: [], date: '' }),
    [implant],
  );

  const linkedCase = useMemo(() => {
    if (!implant) return { rows: [], total: 0 };
    // Jami = this case's services only (another case's services are never mixed in).
    return { rows: linkedModel.rows, total: caseServicesGrandTotal(linkedModel) };
  }, [implant, linkedModel]);

  // Active tooth selection with resolution of tooth_data_map properties
  const activeTooth = useMemo(() => {
    let raw = null;
    const ownItems = switcherItems.filter((r) => String(r.id).split('__')[0] === String(implant?.id));
    if (selectedRelatedTooth) {
      raw = ownItems.find(r => r.id === selectedRelatedTooth) || null;
    }
    if (!raw) raw = ownItems[0] || implant;
    if (!raw) return null;

    // Check if raw has tooth_data_map for its active tooth
    const rawTeeth = raw.tooth_numbers || (raw.tooth_number ? [raw.tooth_number] : []);
    const toothKey = raw.syntheticToothKey || rawTeeth[0];
    const match = toothKey ? String(toothKey).match(/^(ur|ul|lr|ll)(\d+)$/) : null;
    const toothFdi = match ? ({ ur: '1', ul: '2', ll: '3', lr: '4' }[match[1]] + match[2]) : toothKey;
    const toothData = (raw.tooth_data_map?.[toothKey] || raw.tooth_data_map?.[toothFdi]) || {};

    const pick = (mapVal, rawVal) => {
      if (mapVal != null && String(mapVal).trim() !== '') return String(mapVal).trim();
      if (rawVal != null && String(rawVal).trim() !== '') return String(rawVal).trim();
      return '';
    };

    return {
      ...raw,
      // ALWAYS prefer selected tooth's tooth_data_map entry over shared top-level fields
      diameter: pick(toothData.diameter, raw.diameter),
      length: pick(toothData.length, raw.length),
      lot_number: pick(toothData.lot_number, raw.lot_number),
      torque: pick(toothData.torque, raw.torque),
      isq: pick(toothData.isq, raw.isq),
      bone_type: pick(toothData.bone_type, raw.bone_type) || '',
      firma: pick(toothData.firma, raw.firma) || '',
      firma_custom: pick(toothData.firma_custom, raw.firma_custom) || '',
      brend: pick(toothData.brend, raw.brend) || '',
      price: (toothData.price != null && toothData.price !== '')
        ? toothData.price
        : (raw.price || raw.narxi || ''),
      service_name: pick(toothData.service_name, raw.service_name) || raw.hizmat_turi || '',
      lifecycle_status: pick(toothData.lifecycle_status, raw.lifecycle_status || raw.status) || raw.lifecycle_status,
      status: pick(toothData.lifecycle_status, raw.status || raw.lifecycle_status) || raw.status,
      timeline: (Array.isArray(toothData.timeline) && toothData.timeline.length > 0)
        ? toothData.timeline
        : (raw.timeline || []),
      xray_urls: (Array.isArray(toothData.xray_urls) && toothData.xray_urls.length > 0)
        ? toothData.xray_urls
        : (raw.xray_urls || implant?.xray_urls || []),
      stage_media: (toothData.stage_media && typeof toothData.stage_media === 'object')
        ? toothData.stage_media
        : (raw.stage_media || implant?.stage_media || null),
      passport_url: toothData.passport_url || raw.passport_url || implant?.passport_url || null,
      tooth_number: toothFdi || raw.tooth_number,
      tooth_numbers: toothKey ? [toothKey] : rawTeeth,
      syntheticToothKey: raw.syntheticToothKey || toothKey || null,
    };
  }, [selectedRelatedTooth, switcherItems, relatedTeeth, implant]);

  // Always use the real DB ID for Supabase updates.
  // Synthetic teeth have id="realDbId__toothKey" — never use these as update targets.
  const realImplantId = useMemo(() => {
    if (!activeTooth) return implant?.id || null;
    if (activeTooth.syntheticToothKey) return implant?.id || String(activeTooth.id).split('__')[0];
    return implant?.id || activeTooth.id;
  }, [activeTooth, implant]);

  // FDI shown on a tab chip (one tooth per switcher item).
  const switcherItemFdi = (imp) => {
    const key = imp?.syntheticToothKey || imp?.tooth_id || (Array.isArray(imp?.tooth_numbers) && imp.tooth_numbers[0]) || imp?.tooth_number;
    return String(toothIdToFdi(key) || toothIdToFdi(imp?.tooth_number) || '');
  };

  // A tooth of another case opens that case's own page (its data, services, Jami).
  const selectCaseTooth = (item) => {
    if (!item?.id) return;
    const recordId = String(item.id).split('__')[0];
    if (implant && recordId !== String(implant.id)) {
      pendingToothRef.current = item.id;
      navigate(`/implants/${recordId}`, { replace: true });
      return;
    }
    setSelectedRelatedTooth(item.id);
  };

  useEffect(() => {
    if (!facturaOpen) return undefined;
    let cancelled = false;
    listImplantBrandsReadOnly().then((rows) => {
      if (!cancelled) setCatalogBrands(Array.isArray(rows) ? rows : []);
    });
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setFacturaOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [facturaOpen]);

  const facturaSnapshot = useMemo(
    () => (implant ? facturaFromImplantRecord(implant, { clinicName }) : null),
    [implant, clinicName],
  );

  if (loading) return (
    <div className="space-y-4 max-w-6xl mx-auto pb-10">
      <div className="h-14 bg-slate-100 rounded-2xl animate-pulse" />
      <div className="h-44 bg-slate-100 rounded-2xl animate-pulse" />
      <div className="h-64 bg-slate-100 rounded-2xl animate-pulse" />
      <div className="h-96 bg-slate-100 rounded-2xl animate-pulse" />
    </div>
  );

  if (!implant || !activeTooth) return (
    <div className="flex flex-col items-center justify-center py-24 bg-white rounded-3xl border border-slate-200 max-w-2xl mx-auto my-12 text-center p-8">
      <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mb-4">
        <AlertTriangle className="w-8 h-8" />
      </div>
      <h2 className="text-xl font-black text-slate-900 mb-2">{t('implants.notFound') || "Implant ma'lumoti topilmadi"}</h2>
      <p className="text-sm text-slate-500 mb-6">Ushbu yozuv o'chirilgan yoki mavjud emas bo'lishi mumkin.</p>
      <Link to="/implants">
        <Button className="rounded-xl font-black gap-2 bg-[#14b8a6] hover:bg-[#0d9488] text-white">
          <ArrowLeft className="w-4 h-4" /> Implantlar ro'yxatiga qaytish
        </Button>
      </Link>
    </div>
  );

  const rawTeeth = (activeTooth?.tooth_numbers || (activeTooth?.tooth_number ? [activeTooth.tooth_number] : []));
  const teethList = [...new Set(rawTeeth.map(String))];
  const activeToothNumberFdi = teethList.length > 0 ? toothIdToFdi(teethList[0]) : '21';

  const firmaNom = (activeTooth?.firma === 'Boshqa' ? (activeTooth?.firma_custom || 'Boshqa') : activeTooth?.firma) || 'Dentium';

  // Normalize current status for UI
  const getCurrentStatus = () => {
    const s = activeTooth?.lifecycle_status || activeTooth?.status;
    return normalizeLifecycleStatus(s);
  };

  const displayStatus = getCurrentStatus();

  const toothServices = linkedServicesForTooth(linkedModel, activeToothNumberFdi);
  const toothServicesSum = toothServicesTotal(toothServices);
  const caseServicesSum = linkedCase.total;

  const counts = (() => {
    const list = switcherItems.length > 0 ? switcherItems : (implant ? [implant] : []);
    const c = { total: list.length, healing: 0, crown: 0 };
    list.forEach((imp) => {
      const s = normalizeLifecycleStatus(imp.lifecycle_status || imp.status);
      if (s === 'Healing jarayoni' || s === 'Integratsiya') c.healing += 1;
      if (s === 'Crown tayyor' || s === 'Tugallangan' || s === 'Protez') c.crown += 1;
    });
    return c;
  })();

  const caseFdis = (() => {
    const own = switcherItems.filter((it) => String(it.id).split('__')[0] === String(implant?.id));
    const list = own.length > 0 ? own : (activeTooth ? [activeTooth] : []);
    const all = list.flatMap((it) => {
      const raw = it.tooth_numbers || (it.tooth_number ? [it.tooth_number] : []);
      return raw.map(toothIdToFdi);
    });
    return [...new Set(all.filter(Boolean))];
  })();

  const handleStagePhotoUpload = async ({ slotKey, slotIndex, file }) => {
    if (!realImplantId || !file) return;
    setUploadingSlot(slotKey);
    try {
      const result = await uploadImage(file, {
        maxSizeMB: 8,
        maxWidth: 1600,
        maxHeight: 1600,
        quality: 0.75,
      });
      if (!result.success || !result.data) {
        throw new Error(result.error || 'Upload failed');
      }

      const existing = Array.isArray(implant?.xray_urls) ? [...implant.xray_urls] : [];
      // Normalize to fixed 4-slot string array aligned with MEDIA_LABELS indices
      const nextUrls = [0, 1, 2, 3].map((i) => {
        const cur = existing[i];
        if (i === slotIndex) return result.data;
        if (typeof cur === 'string') return cur || null;
        if (cur && typeof cur === 'object' && cur.url) return cur.url;
        return null;
      });
      // Preserve any extra legacy xray entries beyond the 4 stage slots
      for (let i = 4; i < existing.length; i++) nextUrls.push(existing[i]);

      const nextStageMedia = {
        ...(implant?.stage_media && typeof implant.stage_media === 'object' ? implant.stage_media : {}),
        [slotKey]: result.data,
      };

      // Optimistic UI
      setImplant((prev) => prev && String(prev.id) === String(realImplantId)
        ? { ...prev, xray_urls: nextUrls, stage_media: nextStageMedia }
        : prev);
      setRelatedTeeth((prev) => prev.map((t) => String(t.id) === String(realImplantId)
        ? { ...t, xray_urls: nextUrls, stage_media: nextStageMedia }
        : t));

      await base44.entities.Implant.update(realImplantId, {
        xray_urls: nextUrls,
        stage_media: nextStageMedia,
      });

      toast.success(language === 'ru'
        ? ('Фото ' + slotKey + ' сохранено')
        : (slotKey + ' rasmi saqlandi'));
      load();
    } catch (err) {
      console.error(err);
      toast.error(language === 'ru' ? 'Ошибка загрузки фото' : 'Rasm yuklashda xatolik');
      throw err;
    } finally {
      setUploadingSlot(null);
    }
  };
  const handleSaveMilestone = async () => {
    if (!milestoneForm.status.trim()) {
      toast.warning(language === 'ru' ? 'Введите название этапа' : 'Bosqich nomini kiriting');
      return;
    }
    const newEntry = {
      date: milestoneForm.date,
      status: milestoneForm.status.trim(),
      note: milestoneForm.note.trim() || '',
      user: milestoneForm.doctor.trim() || activeTooth.doctor || 'Dr.'
    };
    const updatedTimeline = [...(activeTooth.timeline || []), newEntry];
    try {
      await base44.entities.Implant.update(realImplantId, {
        timeline: updatedTimeline
      });
      setAddMilestoneOpen(false);
      toast.success(language === 'ru' ? 'Клинический этап добавлен!' : "Klinik bosqich qo'shildi!");
      load();
    } catch (err) {
      console.error(err);
      toast.error(language === 'ru' ? 'Ошибка сохранения' : 'Saqlashda xatolik');
    }
  };

  // Handle 1-click stage advancement from the top horizontal stepper
  const handleStepChange = async (step) => {
    if (!step || !activeTooth?.id) return;
    const newStatus = step.lifecycleValue;
    if (!newStatus) return;

    const toothKey = activeTooth.syntheticToothKey
      || (Array.isArray(activeTooth.tooth_numbers) && activeTooth.tooth_numbers.length === 1 ? activeTooth.tooth_numbers[0] : null)
      || activeTooth.tooth_id
      || null;
    const toothFdi = toothIdToFdi(toothKey || activeTooth.tooth_number) || null;

    const newEntry = {
      id: 'stage-' + Date.now(),
      date: new Date().toISOString(),
      status: step.label,
      note: language === 'ru'
        ? `Этап переведён в "${step.labelRu || step.label}"`
        : `Bosqich "${step.label}" holatiga o'tkazildi`,
      user: activeTooth.doctor || 'Shifokor',
      tooth_fdi: toothFdi || undefined,
      tooth_key: toothKey || undefined,
      lifecycle_value: newStatus,
    };

    const baseTimeline = Array.isArray(activeTooth.timeline) ? [...activeTooth.timeline] : [];
    const last = baseTimeline[baseTimeline.length - 1];
    const updatedTimeline = (last && (last.status === step.label || last.lifecycle_value === newStatus))
      ? [...baseTimeline.slice(0, -1), { ...last, ...newEntry, id: last.id || newEntry.id }]
      : [...baseTimeline, newEntry];

    let nextToothDataMap = implant?.tooth_data_map ? { ...implant.tooth_data_map } : {};
    if (toothKey) {
      const fdiKey = toothFdi || toothIdToFdi(toothKey);
      const prevEntry = { ...(nextToothDataMap[toothKey] || nextToothDataMap[fdiKey] || {}) };
      prevEntry.lifecycle_status = newStatus;
      prevEntry.timeline = updatedTimeline;
      nextToothDataMap[toothKey] = prevEntry;
      if (fdiKey && fdiKey !== toothKey) nextToothDataMap[fdiKey] = prevEntry;
    }

    // Optimistic local state so bottom history updates immediately
    setImplant((prev) => {
      if (!prev || String(prev.id) !== String(realImplantId)) return prev;
      const caseTimeline = toothKey
        ? [...(Array.isArray(prev.timeline) ? prev.timeline : []), newEntry]
        : updatedTimeline;
      return {
        ...prev,
        lifecycle_status: newStatus,
        status: newStatus,
        timeline: caseTimeline,
        tooth_data_map: toothKey ? nextToothDataMap : prev.tooth_data_map,
      };
    });
    setRelatedTeeth((prev) =>
      prev.map((t) => (String(t.id) === String(realImplantId)
        ? {
            ...t,
            lifecycle_status: newStatus,
            status: newStatus,
            timeline: toothKey
              ? [...(Array.isArray(t.timeline) ? t.timeline : []), newEntry]
              : updatedTimeline,
            tooth_data_map: toothKey ? nextToothDataMap : t.tooth_data_map,
          }
        : t))
    );

    try {
      const payload = {
        lifecycle_status: newStatus,
        status: newStatus,
        timeline: toothKey
          ? [...(Array.isArray(implant?.timeline) ? implant.timeline : []), newEntry]
          : updatedTimeline,
      };
      if (toothKey) {
        payload.tooth_data_map = nextToothDataMap;
      }

      await base44.entities.Implant.update(realImplantId, payload);

      toast.success(`Implant #${toothFdi || activeTooth.id}: "${step.label}" bosqichiga o'tkazildi!`, {
        icon: '🦷',
      });
      // Reja qatorlari holati implant bosqichiga mos yangilanadi (qarz summasi o'zgarmaydi).
      await autoSyncImplantPlan({ ...implant, ...payload, id: realImplantId })
        .catch((planErr) => console.error('Implant plan status sync failed:', planErr));
      load();
    } catch (err) {
      console.error(err);
      toast.error(language === 'ru' ? 'Ошибка обновления статуса' : "Bosqichni yangilashda xatolik");
      load();
    }
  };

  // Handle Adding a New Service
  const handleOpenAddService = () => {
    setServiceForm({
      service_name: 'Metallokeramika Karonka',
      date: activeTooth.placement_date || new Date().toISOString().split('T')[0],
      tooth_number: activeToothNumberFdi,
      firma: firmaNom,
      price: 800000,
      notes: ''
    });
    setServiceModalOpen(true);
  };

  const handleSelectPreset = (preset) => {
    setServiceForm(prev => ({
      ...prev,
      service_name: preset.name,
      price: preset.defaultPrice
    }));
  };

  const handleSaveNewService = async () => {
    if (!serviceForm.service_name.trim()) {
      toast.warning("Xizmat nomini kiriting");
      return;
    }

    const newSvc = {
      id: 'svc-' + Date.now(),
      service_name: serviceForm.service_name.trim(),
      date: serviceForm.date || new Date().toISOString().split('T')[0],
      tooth_number: serviceForm.tooth_number || activeToothNumberFdi,
      firma: serviceForm.firma || firmaNom,
      price: Number(serviceForm.price) || 0,
      notes: serviceForm.notes || ''
    };

    const updatedServices = [...(Array.isArray(implant?.services_list) ? implant.services_list : []), newSvc];
    const now = new Date().toISOString();
    const timeline = [...(activeTooth.timeline || []), {
      date: now,
      status: "Xizmat qo'shildi",
      note: `${newSvc.service_name} (${newSvc.price.toLocaleString()} so'm) ro'yxatga kiritildi`,
      user: 'Dr.'
    }];

    try {
      await base44.entities.Implant.update(realImplantId, {
        services_list: updatedServices,
        timeline
      });
      syncImplantPlan({ ...implant, id: realImplantId, services_list: updatedServices }, { createPlan: false })
        .catch((planErr) => console.error('Implant plan sync failed:', planErr));
      setServiceModalOpen(false);
      toast.success(language === 'ru' ? "Услуга успешно добавлена!" : "Xizmat muvaffaqiyatli qo'shildi!", {
        duration: 2500,
      });
      load();
    } catch (err) {
      console.error(err);
      toast.error(language === 'ru' ? "Ошибка сохранения услуги" : "Xizmatni saqlashda xatolik");
    }
  };

  const handleDeleteService = async (serviceId) => {
    const stored = Array.isArray(implant?.services_list) ? implant.services_list : [];
    const target = stored.find((s) => s.id === serviceId);
    if (!target || target.deletable === false || target.is_primary || String(serviceId).startsWith('primary-')) {
      toast.warning(language === 'ru' ? "Основную операцию импланта нельзя удалить. Используйте 'Редактировать'." : "Asosiy implant xizmatini o'chirib bo'lmaydi. Uni 'Tahrirlash' tugmasi orqali o'zgartirishingiz mumkin.");
      return;
    }
    if (!window.confirm(language === 'ru' ? "Вы уверены, что хотите удалить эту услугу?" : "Ushbu xizmatni o'chirishni tasdiqlaysizmi?")) return;

    const updatedServices = stored.filter(s => s.id !== serviceId);
    try {
      await base44.entities.Implant.update(realImplantId, {
        services_list: updatedServices
      });
      syncImplantPlan({ ...implant, id: realImplantId, services_list: updatedServices }, { createPlan: false })
        .catch((planErr) => console.error('Implant plan sync failed:', planErr));
      toast.success(language === 'ru' ? "Услуга удалена!" : "Xizmat o'chirildi!", {
        duration: 2500,
      });
      load();
    } catch (err) {
      console.error(err);
      toast.error(language === 'ru' ? "Ошибка при удалении" : "O'chirishda xatolik");
    }
  };

  const saveClinicalField = async (field, value) => {
    if (!realImplantId) return;
    const toothKey = activeTooth?.syntheticToothKey
      || (Array.isArray(activeTooth?.tooth_numbers) && activeTooth.tooth_numbers.length === 1 ? activeTooth.tooth_numbers[0] : null)
      || activeTooth?.tooth_id
      || null;
    const nextMap = implant?.tooth_data_map ? { ...implant.tooth_data_map } : {};
    if (toothKey) {
      const prevEntry = { ...(nextMap[toothKey] || {}) };
      prevEntry[field] = value;
      nextMap[toothKey] = prevEntry;
    }
    const payload = { [field]: value };
    if (toothKey) payload.tooth_data_map = nextMap;
    setImplant((prev) => (prev ? { ...prev, ...payload } : prev));
    try {
      await base44.entities.Implant.update(realImplantId, payload);
      toast.success('Pasport saqlandi');
    } catch (err) {
      console.error(err);
      toast.error('Pasport saqlanmadi');
      load();
    }
  };

  // Services card PDF (separate from the clinical passport)
  const exportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(20);
    doc.setTextColor(20, 153, 173);
    doc.text(`${clinicName} — Implant & Jarrohlik Xizmatlari Kartasi`, 20, 20);
    doc.setTextColor(31, 41, 55);
    doc.setFontSize(11);
    doc.line(20, 24, 190, 24);

    const rows = [
      ['Bemor (F.I.Sh)', activeTooth.patient_name || '—'],
      ['Telefon', activeTooth.patient_phone || '—'],
      ['Mas\'ul shifokor', activeTooth.doctor || '—'],
      ['Tish raqami (FDI)', teethList.map(n => `#${toothIdToFdi(n)}`).join(', ') || '—'],
      ['Firma / Brend', firmaNom],
      ['Jami Xizmatlar Qiymati', `${caseServicesSum.toLocaleString()} so'm`],
      ['O\'rnatilgan sana', activeTooth.placement_date || '—'],
      ['Holati', activeTooth.lifecycle_status || 'O\'rnatildi'],
    ];

    let y = 32;
    rows.forEach(([k, v]) => {
      doc.setFont(undefined, 'bold');
      doc.text(`${k}:`, 20, y);
      doc.setFont(undefined, 'normal');
      doc.text(`${v}`, 80, y);
      y += 7;
    });

    // Services Breakdown table
    y += 5;
    doc.setFont(undefined, 'bold');
    doc.text('Xizmatlar & Amaliyotlar Ro\'yxati:', 20, y);
    y += 7;

    linkedCase.rows.forEach((s, idx) => {
      doc.setFont(undefined, 'normal');
      const toothBit = s.tooth_number ? `#${s.tooth_number}` : 'Umumiy';
      doc.text(`${idx + 1}. ${s.service_name} (${toothBit}) — ${s.firma || firmaNom} — ${Number(s.price).toLocaleString()} so'm [${s.date}]`, 25, y);
      y += 6;
    });

    const tishStr = teethList.map(n => toothIdToFdi(n)).join('-');
    doc.save(`Implant_Xizmatlar_${(activeTooth.patient_name || 'Bemor').replace(/\s+/g, '_')}_#${tishStr}.pdf`);
    toast.success("Implant kartasi PDF formatida yuklab olindi!");
  };

  // Export Single Implant to CSV (Excel)
  const exportExcelCSV = () => {
    try {
      const headers = ["№", "Xizmatlar", "Sana", "Tish raqami", "Firma nomi", "Narxi (so'm)", "Izoh"];
      const dataRows = linkedCase.rows.map((s, idx) => [
        idx + 1,
        `"${(s.service_name || '').replace(/"/g, '""')}"`,
        `"${s.date || ''}"`,
        `"${s.tooth_number ? `#${s.tooth_number}` : 'Umumiy'}"`,
        `"${(s.firma || '').replace(/"/g, '""')}"`,
        Number(s.price) || 0,
        `"${(s.notes || '').replace(/"/g, '""')}"`
      ]);

      const totalRow = ["", "JAMI QIYMAT:", "", "", "", caseServicesSum, ""];
      const allCsvRows = [headers, ...dataRows, totalRow];

      const csvContent = "\uFEFF" + allCsvRows.map(r => r.join(",")).join("\r\n");
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Implant_Xizmatlar_${(activeTooth.patient_name || 'Bemor').replace(/\s+/g, '_')}_#${teethList.join('-')}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success("Excel (.csv) xizmatlar jadvali yuklab olindi!");
    } catch (e) {
      console.error(e);
      toast.error("Eksportda xatolik");
    }
  };

  // Reminder status calculation
  const reminderInfo = (() => {
    if (!activeTooth.reminder_date) return { text: 'Belgilanmagan', badge: 'bg-slate-100 text-slate-600' };
    const today = new Date();
    const rd = new Date(activeTooth.reminder_date);
    const daysLeft = Math.ceil((rd - today) / 86400000);
    if (daysLeft < 0) return { text: `${Math.abs(daysLeft)} kun o'tdi`, badge: 'bg-rose-50 text-rose-700 border-rose-200' };
    if (daysLeft === 0) return { text: "Bugun!", badge: 'bg-amber-50 text-amber-800 border-amber-300 animate-pulse' };
    if (daysLeft <= 7) return { text: `${daysLeft} kun qoldi`, badge: 'bg-amber-50 text-amber-700 border-amber-200' };
    return { text: `${daysLeft} kun qoldi`, badge: 'bg-blue-50 text-blue-700 border-blue-200' };
  })();

  // Excel Parameters Table Rows Specification
  const excelSpecRows = [
    {
      num: 1,
      key: language === 'ru' ? "Пациент (Ф.И.О)" : "Bemor (F.I.Sh)",
      val: safeRender(activeTooth.patient_name),
      sub: activeTooth.patient_phone || (language === 'ru' ? "Телефон не указан" : "Telefon kiritilmagan"),
      badge: "bg-teal-50 text-teal-700 border-teal-200",
      icon: UserRound
    },
    {
      num: 2,
      key: language === 'ru' ? "Номера зубов (FDI)" : "Tish Raqamlari (FDI)",
      val: teethList.length > 0 ? teethList.map(n => `#${toothIdToFdi(n)}`).join(', ') : '—',
      sub: language === 'ru' ? "Международная формула FDI" : "Xalqaro FDI tish formulasi",
      badge: "bg-slate-900 text-white font-mono",
      icon: ImplantIcon
    },
    {
      num: 3,
      key: language === 'ru' ? "Фирма / Бренд" : "Firma / Brend Nomi",
      val: firmaNom,
      sub: activeTooth.brend ? `${activeTooth.brend} ${activeTooth.diameter && activeTooth.length ? `(Ø${activeTooth.diameter}×${activeTooth.length}mm)` : ''}` : (language === 'ru' ? 'Стандартная модель' : 'Standart model'),
      badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
      icon: Building2
    },
    {
      num: 4,
      key: language === 'ru' ? "Общая стоимость операций" : "Jami Amaliyotlar Narxi",
      val: `${caseServicesSum.toLocaleString()} ${language === 'ru' ? 'UZS' : "so'm"}`,
      sub: language === 'ru' ? "Общая сумма всех услуг" : "Barcha xizmatlar umumiy yig'indisi",
      badge: "bg-emerald-50 text-emerald-700 border-emerald-200 font-mono",
      icon: ClinicalRevenueIcon,
      highlight: true
    },
    {
      num: 5,
      key: language === 'ru' ? "Дата установки" : "O'rnatilgan Sana",
      val: safeRender(activeTooth.placement_date),
      sub: language === 'ru' ? "Дата проведения операции" : "Jarrohlik o'tkazilgan sana",
      badge: "bg-slate-100 text-slate-800 font-mono",
      icon: CalendarDays
    },
    {
      num: 6,
      key: language === 'ru' ? "Размеры (Диаметр × Длина)" : "O'lchamlari (Diametr × Uzunlik)",
      val: (activeTooth.diameter || activeTooth.length) 
        ? `${activeTooth.diameter || '—'} mm × ${activeTooth.length || '—'} mm` 
        : (language === 'ru' ? "Не указано" : "Kiritilmagan"),
      sub: (activeTooth.diameter || activeTooth.length) 
        ? (language === 'ru' ? "Параметры тела импланта" : "Implant tanasi parametrlari") 
        : (language === 'ru' ? "Диаметр и длина не внесены (Опционально)" : "Diametr va uzunlik kiritilmagan (Ixtiyoriy)"),
      badge: (activeTooth.diameter || activeTooth.length) 
        ? "bg-sky-50 text-sky-700 border-sky-200 font-mono" 
        : "bg-slate-100 text-slate-500 font-semibold",
      icon: Settings2
    },
    {
      num: 7,
      key: language === 'ru' ? "Торк (Первичная стабильность)" : "Torque (Birlamchi Barqarorlik)",
      val: activeTooth.torque ? `${activeTooth.torque} Ncm` : (language === 'ru' ? "Не измерено" : "O'lchanmagan"),
      sub: activeTooth.torque 
        ? (Number(activeTooth.torque) >= 35 
            ? (language === 'ru' ? "Оптимально (≥35 Ncm)" : "Optimal (≥35 Ncm)") 
            : (language === 'ru' ? "Низкая стабильность" : "Past barqarorlik")) 
        : (language === 'ru' ? "Динамометрический ключ (Опционально)" : "Dinamometrik kalit o'lchovi (Ixtiyoriy)"),
      badge: activeTooth.torque 
        ? (Number(activeTooth.torque) >= 35 
            ? "bg-emerald-50 text-emerald-700 border-emerald-200 font-mono" 
            : "bg-amber-50 text-amber-700 border-amber-200 font-mono") 
        : "bg-slate-100 text-slate-500 font-semibold",
      icon: Activity
    },
    {
      num: 8,
      key: language === 'ru' ? "ISQ (Индекс остеоинтеграции)" : "ISQ (Osseointegratsiya Ko'rsatkichi)",
      val: activeTooth.isq ? `${activeTooth.isq} ISQ` : (language === 'ru' ? "Не измерено" : "O'lchanmagan"),
      sub: activeTooth.isq 
        ? (Number(activeTooth.isq) >= 65 
            ? (language === 'ru' ? "Высокая стабильность (Возможна нагрузка)" : "Yuqori barqarorlik (Aktiv yuklash)") 
            : (language === 'ru' ? "Требует наблюдения" : "Kuzatuv talab")) 
        : (language === 'ru' ? "RFA Osstell o'lchovi (Опционально)" : "RFA Osstell o'lchovi (Ixtiyoriy)"),
      badge: activeTooth.isq 
        ? "bg-indigo-50 text-indigo-700 border-indigo-200 font-mono" 
        : "bg-slate-100 text-slate-500 font-semibold",
      icon: Sparkles
    },
    {
      num: 9,
      key: language === 'ru' ? "Тип кости (Плотность кости)" : "Suyak Turi (Bone Density)",
      val: safeRender(activeTooth.bone_type),
      sub: activeTooth.bone_type ? (language === 'ru' ? `Классификация по Мишу: ${activeTooth.bone_type}` : `Misch klassifikatsiyasi: ${activeTooth.bone_type}`) : (language === 'ru' ? 'Не указано' : 'Kiritilmagan'),
      badge: "bg-amber-50 text-amber-800 border-amber-200",
      icon: Layers
    },
    {
      num: 10,
      key: language === 'ru' ? "Номер партии / Серия" : "Lot / Seriya Raqami",
      val: activeTooth.lot_number || (language === 'ru' ? "Не указан" : "Kiritilmagan"),
      sub: activeTooth.lot_number 
        ? (language === 'ru' ? "Заводской номер партии паспорта" : "Zavod pasport partiya raqami") 
        : (language === 'ru' ? "Заводской стикер партии не прикреплен" : "Zavod stikeri / lot raqami kiritilmagan"),
      badge: activeTooth.lot_number ? "bg-slate-900 text-white font-mono" : "bg-slate-100 text-slate-500 font-semibold",
      icon: Hash
    },
    {
      num: 11,
      key: language === 'ru' ? "Ответственный врач" : "Mas'ul Shifokor",
      val: safeRender(activeTooth.doctor),
      sub: language === 'ru' ? "Имплантолог, проводивший операцию" : "Operatsiyani bajargan implantolog",
      badge: "bg-teal-50 text-teal-700 border-teal-200",
      icon: UserRound
    },
    {
      num: 12,
      key: language === 'ru' ? "Контрольное напоминание (Recall)" : "Nazorat Eslatmasi (Recall)",
      val: activeTooth.reminder_date ? `${activeTooth.reminder_date} (${reminderInfo.text})` : (language === 'ru' ? 'Не назначено' : 'Belgilanmagan'),
      sub: activeTooth.reminder_months && activeTooth.reminder_months !== 'custom' ? (language === 'ru' ? `План на ${activeTooth.reminder_months} мес.` : `${activeTooth.reminder_months} oylik reja`) : (language === 'ru' ? 'Срок' : 'Muddati'),
      badge: reminderInfo.badge,
      icon: BellRing
    }
  ];

  const brandLine = firmaNom + (activeTooth?.brend && String(activeTooth.brend).trim() && String(activeTooth.brend).trim() !== String(firmaNom).trim() ? ` · ${activeTooth.brend}` : '');

  const patientName = safeRender(activeTooth.patient_name, 'Bemor');
  const patientInitials = String(patientName)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'B';
  const brandDisplay = (() => {
    const brand = (activeTooth?.firma === 'Boshqa'
      ? (activeTooth?.firma_custom || 'Boshqa')
      : activeTooth?.firma) || '';
    const model = (activeTooth?.brend && String(activeTooth.brend).trim() && String(activeTooth.brend).trim() !== String(brand).trim())
      ? String(activeTooth.brend).trim()
      : '';
    if (brand && model) return `${brand} ${model}`;
    return brand || model || brandLine || '—';
  })();

  return (
    <div className="implant-profile space-y-4 pb-24 sm:pb-12 max-w-7xl mx-auto w-full min-w-0 max-w-full overflow-x-clip">

      {isPhone ? (() => {
        const formatTimelineDate = (v) => formatClinicDate(v);
        const patientRow = (patients || []).find((p) => String(p.id) === String(activeTooth?.patient_id));
        const phoneDigits = String(activeTooth.patient_phone || patientRow?.phone || '').replace(/\D/g, '');
        const phoneIntl = phoneDigits ? (phoneDigits.startsWith('998') ? phoneDigits : '998' + phoneDigits) : '';
        const rank = getStatusRank(activeTooth?.lifecycle_status || activeTooth?.status || 'Rejalashtirilgan');
        const tl = Array.isArray(activeTooth?.timeline) ? activeTooth.timeline : [];
        const stepDate = (step) => {
          const ev = [...tl].reverse().find((e) => e && (e.status === step.label || e.status === step.lifecycleValue || (step.enumKeys || []).includes(e.status)));
          if (ev?.date) return formatTimelineDate(ev.date);
          if (step.id === 'joylandi' && activeTooth?.placement_date) return formatTimelineDate(activeTooth.placement_date);
          if (step.id === 'reja' && (implant?.created_date || implant?.created_at)) return formatTimelineDate(implant.created_date || implant.created_at);
          return '';
        };
        const brand = (activeTooth?.firma === 'Boshqa' ? activeTooth?.firma_custom : activeTooth?.firma) || activeTooth?.brend || '';
        const model = activeTooth?.model || activeTooth?.implant_model || '';
        const size = formatImplantSize(activeTooth?.diameter, activeTooth?.length, { withUnits: false });
        const debt = Number(patientRow?.total_debt || 0);
        const card = 'bg-white rounded-[20px] border border-slate-200 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-3.5';
        const field = 'w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-[15px] font-semibold text-slate-900';
        const label = 'block text-[13px] text-slate-500 mb-1';
        return (
          <div className="space-y-3 -mx-1">
            {/* Patient */}
            <div className="rounded-[20px] border border-slate-200 bg-[#F3F7FC] p-3.5">
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-full bg-teal-50 border border-teal-100 text-[#0f766e] flex items-center justify-center text-[17px] font-bold shrink-0">{patientInitials}</div>
                <div className="flex-1 min-w-0">
                  <h1 className="text-[18px] font-extrabold text-slate-900 truncate">{patientName}</h1>
                  <p className="text-[13px] text-slate-500 truncate">BEMOR{phoneDigits ? ` · +${phoneIntl.replace(/^(\d{3})(\d{2})(\d{3})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5')}` : ''}</p>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-emerald-50 text-emerald-700 text-[13px] font-bold"><span className="w-2 h-2 rounded-full bg-emerald-500" />{SHORT_STATUS_LABEL[normalizeLifecycleStatus(activeTooth?.lifecycle_status || activeTooth?.status)] || 'Faol'}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3">
                <a href={phoneIntl ? `tel:+${phoneIntl}` : undefined} onClick={(e) => { if (!phoneIntl) { e.preventDefault(); toast.error("Raqam yo'q"); } }} className="h-11 rounded-xl bg-white border border-blue-200 text-blue-700 text-[14px] font-bold flex items-center justify-center gap-1.5"><Phone className="w-4 h-4" />Qo'ng'iroq</a>
                <a href={phoneIntl ? `https://t.me/+${phoneIntl}` : undefined} target="_blank" rel="noreferrer" onClick={(e) => { if (!phoneIntl) { e.preventDefault(); toast.error("Raqam yo'q"); } }} className="h-11 rounded-xl bg-white border border-blue-200 text-blue-700 text-[14px] font-bold flex items-center justify-center gap-1.5"><Send className="w-4 h-4" />Telegram</a>
                {activeTooth.patient_id ? (
                  <Link to={`/patients/${activeTooth.patient_id}`} state={profileState()} className="h-11 rounded-xl bg-white border border-slate-200 text-slate-700 text-[14px] font-bold flex items-center justify-center gap-1.5"><UserRound className="w-4 h-4" />Bemor profili</Link>
                ) : <span />}
              </div>
            </div>

            {/* Tooth chart */}
            <div className={card}>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-[16px] font-extrabold text-slate-900">Tish joyi (FDI)</h3>
                <div className="flex bg-slate-100 rounded-xl p-1">
                  {[['upper', "Yuqori jag'"], ['lower', "Pastki jag'"]].map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setPhoneJaw(k)} className={cn('h-9 px-3 rounded-lg text-[13px] font-bold', phoneJaw === k ? 'bg-[#14b8a6] text-white' : 'text-slate-500')}>{l}</button>
                  ))}
                </div>
              </div>
              <ImplantToothChart
                patientId={implant?.patient_id}
                implants={relatedTeeth.length > 0 ? relatedTeeth : [implant]}
                caseFdis={caseFdis}
                selectableFdis={switcherItems.length > 1 ? switcherItems.map(switcherItemFdi).filter(Boolean) : []}
                activeFdi={activeToothNumberFdi}
                language={language}
                jaw={phoneJaw}
                hideLegend
                onSelectTooth={(fdi) => {
                  const found = switcherItems.find((it) => switcherItemFdi(it) === String(fdi))
                    || switcherItems.find((it) => {
                      const raw = it.tooth_numbers || (it.tooth_number ? [it.tooth_number] : []);
                      return raw.map(toothIdToFdi).includes(String(fdi));
                    });
                  if (found) selectCaseTooth(found);
                }}
              />
              {switcherItems.length > 1 && (
                <div className="flex gap-2 overflow-x-auto no-scrollbar mt-2">
                  {switcherItems.map((imp) => {
                    const fdi = switcherItemFdi(imp) || '—';
                    const sel = imp.id === activeTooth?.id;
                    return (
                      <button key={imp.id} type="button" onClick={() => selectCaseTooth(imp)} className={cn('shrink-0 h-10 px-3 rounded-xl border text-[14px] font-bold', sel ? 'bg-[#14b8a6] border-[#14b8a6] text-white' : 'bg-white border-slate-200 text-slate-800')}>#{fdi}</button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Implant data */}
            <div className={card}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="flex items-center gap-2 text-[16px] font-extrabold text-slate-900"><span className="w-9 h-9 rounded-xl bg-teal-50 text-[#14b8a6] flex items-center justify-center"><ImplantIcon className="w-5 h-5" /></span>Implant ma'lumotlari</h3>
                <button type="button" onClick={() => setEditOpen(true)} className="h-10 px-3 rounded-xl border border-blue-200 text-blue-700 text-[13px] font-bold flex items-center gap-1.5"><Edit2 className="w-4 h-4" />O'zgartirish</button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div><span className={label}>Brend <span className="text-rose-500">*</span></span><div className={cn(field, 'flex items-center truncate')}>{brand || '—'}</div></div>
                <div><span className={label}>Model</span><div className={cn(field, 'flex items-center truncate')}>{model || '—'}</div></div>
                <div><span className={label}>O'lcham (mm)</span><div className={cn(field, 'flex items-center truncate')}>{size || '—'}</div></div>
                {[['lot_number', 'Lot / Seriya', 'L24091'], ['torque', 'Torque (Ncm)', '35'], ['isq', 'ISQ', '70']].map(([k, l, ph]) => (
                  <label key={`${activeTooth?.id}-${k}`} className="block">
                    <span className={label}>{l}</span>
                    <input defaultValue={activeTooth?.[k] || ''} placeholder={ph} onBlur={(e) => { const v = e.target.value.trim(); if (v !== String(activeTooth?.[k] || '')) saveClinicalField(k, v); }} className={cn(field, 'bg-slate-50 placeholder:text-slate-300 placeholder:font-normal')} />
                  </label>
                ))}
              </div>
            </div>

            {/* Stages */}
            <div className={card}>
              <div className="flex items-center justify-between mb-2">
                <h3 className="flex items-center gap-2 text-[16px] font-extrabold text-slate-900"><span className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center"><UserRound className="w-5 h-5" /></span>Davolash bosqichlari</h3>
                <button type="button" onClick={() => setAddMilestoneOpen(true)} className="h-10 px-3 rounded-xl bg-emerald-50 text-emerald-700 text-[13px] font-bold flex items-center gap-1"><Plus className="w-4 h-4" />Bosqich qo'shish</button>
              </div>
              <div className="relative">
                {CLINICAL_STEPS.filter((s) => s.id !== 'protez' || rank >= 5).map((step, i, arr) => {
                  const reached = rank >= step.rank;
                  const current = rank + 1 === step.rank;
                  const d = stepDate(step);
                  return (
                    <div key={step.id} className="flex items-center gap-2.5 relative">
                      {i < arr.length - 1 && <span className={cn('absolute left-[13px] top-[34px] w-0.5 h-[22px]', reached ? 'bg-emerald-400' : 'bg-slate-200')} />}
                      <span className={cn('w-7 h-7 rounded-full shrink-0 flex items-center justify-center', reached ? 'bg-emerald-500 text-white' : 'border-2 border-slate-300 bg-white')}>{reached && <Check className="w-4 h-4" />}</span>
                      <button type="button" onClick={() => handleStepChange(step)} className="flex-1 min-w-0 my-1 h-11 rounded-xl border border-slate-200 bg-white px-3 flex items-center gap-2 text-left active:bg-slate-50">
                        <span className="w-[124px] shrink-0 text-[14px] font-bold text-slate-900 truncate">{step.label}</span>
                        <span className="flex-1 min-w-0 flex items-center gap-1.5 text-[13px] text-slate-500 truncate"><CalendarDays className="w-4 h-4 shrink-0" />{d || '—'}</span>
                        <span className={cn('shrink-0 h-7 px-2 rounded-full text-[12px] font-bold flex items-center', reached ? 'bg-emerald-50 text-emerald-700' : current ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500')}>{reached ? 'Bajarilgan' : current ? 'Joriy' : 'Kutilmoqda'}</span>
                        <ChevronRightIcon className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Stage media (existing upload logic) */}
            <StageMediaRail
              implant={activeTooth}
              language={language}
              onZoom={setZoomImg}
              onOpenPassport={() => setFacturaOpen(true)}
              onUpload={handleStagePhotoUpload}
              uploadingSlot={uploadingSlot}
            />

            {/* Payment info */}
            <div className={card}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="flex items-center gap-2 text-[16px] font-extrabold text-slate-900"><span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><Receipt className="w-5 h-5" /></span>To'lov ma'lumotlari</h3>
                <button type="button" onClick={() => navigate('/payments', { state: { openAddModal: true, prefillPatient: activeTooth.patient_id, prefillPatientName: patientName } })} className="h-10 px-3 rounded-xl border border-blue-200 text-blue-700 text-[13px] font-bold flex items-center gap-1"><Plus className="w-4 h-4" />To'lov qo'shish</button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-slate-200 p-3"><p className="text-[13px] text-slate-500">Jami narxi</p><p className="text-[17px] font-extrabold text-slate-900">{Number(caseServicesSum || 0).toLocaleString('ru-RU').replace(/,/g, ' ')} so'm</p></div>
                <div className="rounded-xl border border-rose-100 bg-rose-50/40 p-3"><p className="text-[13px] text-rose-500">Bemor qarzi</p><p className="text-[17px] font-extrabold text-rose-600">{debt.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm</p></div>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button type="button" onClick={() => setFacturaOpen(true)} className="h-11 rounded-xl border border-slate-200 text-[14px] font-bold text-slate-700 flex items-center justify-center gap-1.5"><Printer className="w-4 h-4 text-[#14b8a6]" />Chop etish</button>
                <button type="button" onClick={exportPDF} className="h-11 rounded-xl border border-slate-200 text-[14px] font-bold text-slate-700 flex items-center justify-center gap-1.5"><FileText className="w-4 h-4" />Xizmatlar kartasi</button>
              </div>
            </div>

            <LinkedServicesCard
              services={toothServices}
              total={toothServicesSum}
              caseTotal={caseServicesSum}
              language={language}
              onAdd={handleOpenAddService}
              onDelete={handleDeleteService}
              onEdit={() => setEditOpen(true)}
              onEditPrimary={() => setEditOpen(true)}
            />
          </div>
        );
      })() : (<>
      {/* 1) Header row — mockup exact */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <BackButton fallback="/implants" />

        {/* Phone: 2+1 large taps; sm+: inline row (desktop unchanged feel) */}
        <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:items-center sm:flex-wrap shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setFacturaOpen(true)}
            data-testid="implant-detail-chop-etish"
            className="min-h-[44px] h-11 sm:h-9 px-3.5 rounded-xl border-slate-200 text-xs font-bold text-slate-700 gap-1.5 bg-white hover:bg-slate-50"
          >
            <Printer className="w-4 h-4 text-[#14b8a6] shrink-0" />
            <span>{language === 'ru' ? 'Печать' : 'Chop etish'}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={exportPDF}
            className="min-h-[44px] h-11 sm:h-9 px-3.5 rounded-xl border-slate-200 text-xs font-bold text-slate-700 gap-1.5 bg-white hover:bg-slate-50 col-span-2 sm:col-span-1"
          >
            <span>Xizmatlar kartasi</span>
          </Button>
          <Button
            size="sm"
            onClick={() => setEditOpen(true)}
            className="min-h-[44px] h-11 sm:h-9 px-3.5 rounded-xl text-xs font-black text-white gap-1.5 bg-[#14b8a6] hover:bg-teal-600 shadow-sm"
          >
            <Edit2 className="w-3.5 h-3.5 shrink-0" />
            <span>{language === 'ru' ? 'Редактировать' : 'Tahrirlash'}</span>
          </Button>
          {activeTooth.patient_id && (
            <Link to={`/patients/${activeTooth.patient_id}`} state={profileState()} className="col-span-2 sm:col-span-1">
              <Button
                variant="outline"
                size="sm"
                className="w-full min-h-[44px] h-11 sm:h-9 px-3.5 rounded-xl border-slate-200 text-xs font-bold text-slate-700 gap-1.5 bg-white hover:bg-slate-50"
              >
                <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>{language === 'ru' ? 'Профиль пациента' : 'Bemor profili'}</span>
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* 2) Patient strip */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-3.5 sm:px-5 min-w-0 overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-6 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-teal-100 to-teal-50 text-[#0f766e] border border-teal-200 flex items-center justify-center text-sm font-black shrink-0">
              {patientInitials}
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate leading-tight">
                {patientName}
              </h1>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {language === 'ru' ? 'Пациент' : 'Bemor'}
              </div>
            </div>
          </div>

          <div className="hidden lg:block w-px h-10 bg-slate-200 shrink-0" />

          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 shrink-0">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">FDI</span>
            <span className="font-mono text-base font-black text-slate-900">#{activeToothNumberFdi}</span>
          </div>

          <div className="hidden lg:block w-px h-10 bg-slate-200 shrink-0" />

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#14b8a6] flex items-center justify-center shrink-0 border border-teal-100">
              <ImplantIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                {language === 'ru' ? 'Бренд' : 'Implant'}
              </div>
              <div className="text-sm font-black text-slate-900 truncate">{brandDisplay}</div>
            </div>
          </div>

          {/* Multi-tooth chips — keep previous FDI fix */}
          {switcherItems.length > 1 && (
            <>
              <div className="hidden lg:block w-px h-10 bg-slate-200 shrink-0" />
              <div className="flex items-center gap-2 overflow-x-auto scrollbar-none min-w-0 flex-1 pb-0.5">
                {switcherItems.map((imp) => {
                  const fdi = switcherItemFdi(imp) || '—';
                  const selected = imp.id === activeTooth?.id;
                  const short = SHORT_STATUS_LABEL[normalizeLifecycleStatus(imp.lifecycle_status || imp.status)] || '—';
                  return (
                    <button
                      key={imp.id}
                      type="button"
                      onClick={() => selectCaseTooth(imp)}
                      className={cn(
                        'shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-left transition-all',
                        selected
                          ? 'bg-[#14b8a6] border-[#14b8a6] text-white shadow-sm'
                          : 'bg-white border-slate-200 text-slate-800 hover:border-slate-300'
                      )}
                    >
                      <span className={cn('font-mono font-black text-sm', selected ? 'text-white' : 'text-slate-900')}>#{fdi}</span>
                      <span className={cn('text-[10px] font-bold', selected ? 'text-teal-50' : 'text-slate-500')}>{short}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 3) Full-width ClinicalStepper */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-4 sm:px-6 min-w-0 max-w-full overflow-hidden">
        <ClinicalStepper
          status={activeTooth?.lifecycle_status || activeTooth?.status || 'Rejalashtirilgan'}
          language={language}
          onSelectStep={handleStepChange}
        />
      </div>

      {/* 4a) TISH JOYI (FDI) — full width professional read-only chart */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-6 min-w-0 overflow-hidden">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-8 h-8 rounded-xl bg-teal-50 text-[#14b8a6] flex items-center justify-center">
            <Tooth className="w-4 h-4" />
          </div>
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
            {language === 'ru' ? 'Место зуба (FDI)' : 'Tish Joyi (FDI)'}
          </h3>
        </div>
        <ImplantToothChart
          patientId={implant?.patient_id}
          implants={relatedTeeth.length > 0 ? relatedTeeth : [implant]}
          caseFdis={caseFdis}
          selectableFdis={switcherItems.length > 1 ? switcherItems.map(switcherItemFdi).filter(Boolean) : []}
          activeFdi={activeToothNumberFdi}
          language={language}
          onSelectTooth={(fdi) => {
            // Same as clicking the tooth's tab at the top (own case or another case).
            const found = switcherItems.find((it) => switcherItemFdi(it) === String(fdi))
              || switcherItems.find((it) => {
                const raw = it.tooth_numbers || (it.tooth_number ? [it.tooth_number] : []);
                return raw.map(toothIdToFdi).includes(String(fdi));
              });
            if (found) selectCaseTooth(found);
          }}
        />
      </div>

      {/* 4b) TOP ROW — passport + stage media */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch min-w-0">
        <PassportSpecsCard implant={activeTooth} language={language} onSaveField={saveClinicalField} />

        <StageMediaRail
          implant={activeTooth}
          language={language}
          onZoom={setZoomImg}
          onOpenPassport={() => setFacturaOpen(true)}
          onUpload={handleStagePhotoUpload}
          uploadingSlot={uploadingSlot}
        />
      </div>

      {/* 5) BOTTOM ROW — 2 cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch min-w-0">
        <ClinicalTimeline
          implant={activeTooth}
          language={language}
          onAddMilestone={() => setAddMilestoneOpen(true)}
        />
        <LinkedServicesCard
          services={toothServices}
          total={toothServicesSum}
          caseTotal={caseServicesSum}
          language={language}
          onAdd={handleOpenAddService}
          onDelete={handleDeleteService}
          onEdit={() => setEditOpen(true)}
          onEditPrimary={() => setEditOpen(true)}
        />
      </div>

      </>)}

      {/* ─── Xray Zoom Lightbox Dialog ──────────────────────────────── */}
      <Dialog open={!!zoomImg} onOpenChange={() => setZoomImg(null)}>
        <DialogContent className="max-w-3xl p-2 rounded-2xl overflow-hidden bg-black/90 border-0">
          <DialogTitle className="sr-only">Rentgen surati</DialogTitle>
          <DialogDescription className="sr-only">Kattalashtirilgan diagnostik rasm</DialogDescription>
          <img src={zoomImg} alt="Zoom" className="w-full h-auto max-h-[85vh] object-contain rounded-xl" />
        </DialogContent>
      </Dialog>

      {/* ─── NEW: XIZMAT QO'SHISH PROFESSIONAL MODAL ────────────────── */}
      <Dialog open={serviceModalOpen} onOpenChange={setServiceModalOpen}>
        <DialogContent className="sm:max-w-lg rounded-3xl p-6 border-slate-200 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-slate-900">
              {language === 'ru' ? 'Добавить услугу и операцию' : 'Yangi Xizmat & Amaliyot Qo\'shish'}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {language === 'ru' ? 'Дополнительная услуга для этого импланта' : "Ushbu implant uchun qo'shimcha xizmat"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            
            {/* Quick Presets Grid */}
            <div>
              <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 block">
                {language === 'ru' ? 'БЫСТРЫЙ ВЫБОР УСЛУГИ:' : 'Tezkor Xizmat Tanlash:'}
              </Label>
              <div className="grid grid-cols-2 gap-2">
                {PRESET_SERVICES.map(p => {
                  const isSelected = serviceForm.service_name === p.name;
                  return (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => handleSelectPreset(p)}
                      className={cn(
                        "p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between select-none",
                        isSelected 
                          ? "border-teal-500 bg-teal-50/70 ring-1 ring-teal-400 shadow-2xs" 
                          : "border-slate-200 bg-slate-50 hover:bg-slate-100/80"
                      )}
                    >
                      <span className="font-bold text-xs text-slate-900 truncate">
                        {language === 'ru' ? (p.label || '')
                          .replace(/Metallokeramika Karonka/gi, 'Металлокерамика')
                          .replace(/Zirkon Karonka/gi, 'Циркон коронка')
                          .replace(/E-Max Press Karonka/gi, 'E-Max коронка')
                          .replace(/Yopiq Sinus-lifting/gi, 'Закрытый синус-лифтинг')
                          .replace(/Ochiq Sinus-lifting/gi, 'Открытый синус-лифтинг')
                          .replace(/Suyak ekish \(Bone graft\)/gi, 'Костная пластика')
                          .replace(/Membrana qo'yish/gi, 'Мембрана')
                          .replace(/Standart Abutment/gi, 'Стандартный абатмент')
                          .replace(/Individual Zirkon Abutment/gi, 'Индивидуальный циркон')
                          .replace(/Formik \(Healing Abutment\)/gi, 'Формирователь десны')
                          .replace(/Boshqa amaliyot/gi, 'Другая услуга')
                          : p.label}
                      </span>
                      <span className="text-[10px] font-mono font-black text-emerald-700 mt-1">
                        {p.defaultPrice.toLocaleString()} {language === 'ru' ? 'UZS' : "so'm"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Inputs */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              
              {/* Xizmat nomi */}
              <div>
                <Label className="text-xs font-bold text-slate-700 mb-1 block">{language === 'ru' ? 'Название услуги' : 'Xizmat Nomi'}</Label>
                <Input
                  value={serviceForm.service_name}
                  onChange={e => setServiceForm(prev => ({ ...prev, service_name: e.target.value }))}
                  placeholder="Masalan: Metallokeramika Karonka yoki Sinus-lifting"
                  className="h-10 rounded-xl border-slate-200 font-bold text-xs"
                />
              </div>

              {/* Sana & Tish raqami */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-bold text-slate-700 mb-1 block">{language === 'ru' ? 'Дата операции' : 'Amaliyot Sanasi'}</Label>
                  <ClinicDateField
                    value={serviceForm.date}
                    onChange={e => setServiceForm(prev => ({ ...prev, date: e.target.value }))}
                    className="h-10 rounded-xl border-slate-200 font-bold text-xs"
                  />
                </div>

                <div>
                  <Label className="text-xs font-bold text-slate-700 mb-1 block">{language === 'ru' ? 'Номер зуба (FDI)' : 'Tish Raqami (FDI)'}</Label>
                  <Input
                    value={serviceForm.tooth_number}
                    onChange={e => setServiceForm(prev => ({ ...prev, tooth_number: e.target.value }))}
                    placeholder="21"
                    className="h-10 rounded-xl border-slate-200 font-mono font-bold text-xs"
                  />
                </div>
              </div>

              {/* Firma & Narxi */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-bold text-slate-700 mb-1 block">{language === 'ru' ? 'Фирма / Бренд / Лаборатория' : 'Firma / Brend / Lab'}</Label>
                  <Input
                    value={serviceForm.firma}
                    onChange={e => setServiceForm(prev => ({ ...prev, firma: e.target.value }))}
                    placeholder="Masalan: Dentium, Osstem yoki Zirkon Lab"
                    className="h-10 rounded-xl border-slate-200 font-bold text-xs"
                  />
                </div>

                <div>
                  <Label className="text-xs font-bold text-slate-700 mb-1 block">{language === 'ru' ? 'Цена (UZS)' : 'Narxi (so\'m)'}</Label>
                  <Input
                    type="number"
                    value={serviceForm.price}
                    onChange={e => setServiceForm(prev => ({ ...prev, price: e.target.value }))}
                    className="h-10 rounded-xl border-slate-200 font-mono font-black text-emerald-700 text-xs"
                  />
                </div>
              </div>

              {/* Izoh */}
              <div>
                <Label className="text-xs font-bold text-slate-700 mb-1 block">{language === 'ru' ? 'Заметки врача / Комментарий' : 'Izoh / Shifokor Qaydlari'}</Label>
                <Textarea
                  value={serviceForm.notes}
                  onChange={e => setServiceForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Material, laboratoriya topshirilgan sana yoki qo'shimcha tafsilotlar..."
                  rows={2}
                  className="rounded-xl border-slate-200 text-xs font-semibold"
                />
              </div>

            </div>

            {/* Total Highlight */}
            <div className="bg-emerald-50/80 p-3 rounded-2xl border border-emerald-200 flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-900">{language === 'ru' ? 'УСТАНОВЛЕННАЯ ЦЕНА:' : 'Belgilangan Narx:'}</span>
              <span className="text-base font-black font-mono text-emerald-700">
                {(Number(serviceForm.price) || 0).toLocaleString()} {language === 'ru' ? 'UZS' : "so'm"}
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button 
                variant="outline" 
                onClick={() => setServiceModalOpen(false)}
                className="rounded-xl text-xs font-bold h-9.5 px-4"
              >
                {language === 'ru' ? 'Отмена' : 'Bekor qilish'}
              </Button>
              <Button 
                onClick={handleSaveNewService}
                className="bg-[#00D084] hover:bg-[#00B875] text-white font-black text-xs rounded-xl h-9.5 px-5 cursor-pointer shadow-md shadow-[#00D084]/20"
              >
                {language === 'ru' ? '+ Сохранить услугу' : '+ Xizmatni Saqlash'}
              </Button>
            </div>

          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Delete Confirmation Dialog ─────────────────────────────── */}
      <Dialog open={deleteConfirm} onOpenChange={setDeleteConfirm}>
        <DialogContent className="sm:max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black text-slate-900">O'chirishni tasdiqlaysizmi?</DialogTitle>
            <DialogDescription className="text-xs text-slate-500 leading-relaxed">
              Ushbu implant va unga tegishli barcha jarrohlik ma'lumotlari o'chiriladi. Ushbu amalni ortga qaytarib bo'lmaydi.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDeleteConfirm(false)} className="rounded-xl text-xs font-bold">
              Bekor qilish
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                try {
                  await base44.entities.Implant.delete(id);
                  await removeImplantPlan(implant).catch((planErr) => console.error('Implant plan cleanup failed:', planErr));
                  toast.success("Implant o'chirildi!");
                  navigate('/implants');
                } catch (e) {
                  console.error(e);
                  toast.error("O'chirishda xatolik");
                }
              }}
              className="rounded-xl text-xs font-black"
            >
              Ha, o'chirilsin
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Full Edit Form Modal ────────────────────────────────────── */}
      <ImplantForm
        open={editOpen}
        onClose={() => setEditOpen(false)}
        patients={patients}
        services={[]}
        implant={implant}
        relatedImplants={switcherItems.length > 0 ? switcherItems : [implant]}
        onSaved={() => load()}
      />

      {/* ─── Add Clinical Milestone Dialog ─────────────────────────── */}
      <Dialog open={addMilestoneOpen} onOpenChange={setAddMilestoneOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#14b8a6]" />
              {language === 'ru' ? 'Добавить клинический этап' : "Yangi klinik bosqichni qayd etish"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {language === 'ru' ? 'Клинический этап импланта' : 'Implant klinik bosqichi'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div>
              <Label className="text-xs font-bold text-slate-700 mb-1 block">
                {language === 'ru' ? 'Название этапа' : 'Bosqich nomi'}
              </Label>
              <Input
                value={milestoneForm.status}
                onChange={(e) => setMilestoneForm(prev => ({ ...prev, status: e.target.value }))}
                placeholder="Masalan: Integratsiya bosqichi, Abutment o'rnatildi, Protez yakunlandi"
                className="h-10 rounded-xl border-slate-200 text-xs font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold text-slate-700 mb-1 block">
                  {language === 'ru' ? 'Дата' : 'Sana'}
                </Label>
                <ClinicDateField
                  value={milestoneForm.date}
                  onChange={(e) => setMilestoneForm(prev => ({ ...prev, date: e.target.value }))}
                  className="h-10 rounded-xl border-slate-200 font-mono text-xs"
                />
              </div>
              <div>
                <Label className="text-xs font-bold text-slate-700 mb-1 block">
                  {language === 'ru' ? 'Врач' : 'Shifokor'}
                </Label>
                <Input
                  value={milestoneForm.doctor}
                  onChange={(e) => setMilestoneForm(prev => ({ ...prev, doctor: e.target.value }))}
                  placeholder={activeTooth.doctor || 'Dr. Saidov'}
                  className="h-10 rounded-xl border-slate-200 text-xs"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs font-bold text-slate-700 mb-1 block">
                {language === 'ru' ? 'Параметры и примечания' : 'Klinik parametrlar va izoh'}
              </Label>
              <Textarea
                value={milestoneForm.note}
                onChange={(e) => setMilestoneForm(prev => ({ ...prev, note: e.target.value }))}
                placeholder="Masalan: ISQ: 72 | Suyak turi: D2 | Protokol: Delayed"
                rows={2}
                className="rounded-xl border-slate-200 text-xs font-medium"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAddMilestoneOpen(false)}
                className="rounded-xl text-xs font-bold"
              >
                {language === 'ru' ? 'Отмена' : 'Bekor qilish'}
              </Button>
              <Button
                size="sm"
                onClick={handleSaveMilestone}
                className="bg-[#14b8a6] hover:bg-[#0d9488] text-white rounded-xl text-xs font-black px-4 cursor-pointer"
              >
                {language === 'ru' ? 'Сохранить этап' : "Bosqichni saqlash"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {facturaOpen && facturaSnapshot && createPortal(
        <div
          className="implant-wizard-factura-overlay"
          data-implant-factura-overlay
          role="dialog"
          aria-modal="true"
          aria-label="Hisob-faktura"
          style={{ pointerEvents: 'auto', zIndex: 400 }}
          onClick={() => setFacturaOpen(false)}
        >
          <div
            className="implant-wizard-factura-sheet implant-wizard-factura-print-root"
            style={{ pointerEvents: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="implant-wizard-factura-toolbar" style={{ pointerEvents: 'auto', zIndex: 30 }}>
              <button
                type="button"
                className="implant-wizard-ghost"
                data-testid="implant-wizard-factura-close"
                style={{ pointerEvents: 'auto' }}
                onClick={() => setFacturaOpen(false)}
              >
                {language === 'ru' ? 'Закрыть' : 'Yopish'}
              </button>
              <button
                type="button"
                className="implant-wizard-cta"
                data-testid="implant-wizard-factura-print"
                style={{ backgroundColor: '#0d9488', color: '#fff', pointerEvents: 'auto' }}
                onClick={() => printImplantFactura()}
              >
                <Printer className="w-4 h-4" />
                {language === 'ru' ? 'Печать' : 'Chop etish'}
              </button>
            </div>
            <ImplantWizardFactura
              snapshot={facturaSnapshot}
              clinicName={clinicName}
              catalogBrands={catalogBrands?.length ? catalogBrands : DEFAULT_IMPLANT_BRANDS}
              showPrintButton={false}
              onPrint={printImplantFactura}
            />
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
