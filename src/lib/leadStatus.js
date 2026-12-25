/** Lead status chips. Every stored status has a chip, and the chips sum to the total. */

export const LEAD_STATUS_ORDER = ['new', 'contacted', 'qualified', 'converted', 'lost'];

const ALIASES = {
  new: ['new', 'yangi'],
  contacted: ['contacted', "bog'lanildi", 'boglanildi', "bog'langan"], // i18n-allow: stored status alias
  qualified: ['qualified', 'interested', 'qiziqqan'],
  converted: ['converted', 'bemor', 'bemorga aylandi', 'patient'], // i18n-allow: stored status alias
  lost: ['lost', 'rad etildi', 'rad etilgan', "yo'qotildi", 'yoqotildi', 'rejected', 'declined'], // i18n-allow: stored status alias
};

export function canonicalLeadStatus(status) {
  const raw = String(status || 'new').trim().toLowerCase();
  for (const id of LEAD_STATUS_ORDER) {
    if (ALIASES[id].includes(raw)) return id;
  }
  return raw || 'new';
}

export function leadStatusChips(leads) {
  const counts = Object.fromEntries(LEAD_STATUS_ORDER.map((id) => [id, 0]));
  const extra = {};
  for (const lead of leads || []) {
    const key = canonicalLeadStatus(lead?.status);
    if (Object.prototype.hasOwnProperty.call(counts, key)) counts[key] += 1;
    else extra[key] = (extra[key] || 0) + 1;
  }
  const chips = [
    { id: 'all', count: (leads || []).length },
    ...LEAD_STATUS_ORDER.map((id) => ({ id, count: counts[id] })),
    ...Object.entries(extra).map(([id, count]) => ({ id, count })),
  ];
  const covered = chips.filter((chip) => chip.id !== 'all').reduce((sum, chip) => sum + chip.count, 0);
  return { chips, covered, total: (leads || []).length };
}

export function leadMatchesStatus(lead, filter) {
  if (!filter || filter === 'all') return true;
  return canonicalLeadStatus(lead?.status) === filter;
}
