import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2 } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { useClinicPlan } from '@/hooks/useFeature';
import { useClinicBranches } from '@/hooks/useClinicBranches';
import { branchComparisonRows } from '@/lib/branchComparison';
import { isGhostBranch } from '@/lib/clinicBranches';
import { tashkentToday } from '@/lib/clinicTime';
import { formatCurrency } from '@/lib/utils';
import { PageHeader, PageSkeleton } from '@/components/layout/PageHeader';

export default function BranchComparisonCard() {
  const plan = useClinicPlan();
  const { isDoctor } = useAuth();
  const { branches, loading: branchesLoading } = useClinicBranches();
  const real = (branches || []).filter((branch) => branch && !branch.is_all && !isGhostBranch(branch));
  const enabled = plan === 'premium' && !isDoctor && real.length > 1;
  const monthKey = tashkentToday().slice(0, 7);
  const { data, isLoading, isError } = useQuery({
    queryKey: ['branch-comparison', monthKey, real.map((branch) => branch.id).join(',')],
    enabled,
    queryFn: async () => {
      const [payments, patients, appointments] = await Promise.all([
        base44.entities.Payment.list('-date', 1000),
        base44.entities.Patient.list('-created_date', 2000),
        base44.entities.Appointment.list('-date', 1000),
      ]);
      return branchComparisonRows({
        branches: real,
        payments: payments || [],
        patients: patients || [],
        appointments: appointments || [],
        monthKey,
      });
    },
  });

  const [toasted, setToasted] = useState(false);
  useEffect(() => {
    if (isError && !toasted) {
      setToasted(true);
      toast.error("Filial taqqoslash yuklanmadi");
    }
  }, [isError, toasted]);

  if (!enabled) return null;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <PageHeader
        title="Filiallar taqqoslash"
        subtitle={`Shu oy · ${monthKey.split('-').reverse().join('.')}`}
        icon={Building2}
      />
      {branchesLoading || isLoading ? <PageSkeleton rows={real.length || 2} /> : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-bold text-slate-500">
                <th className="py-2 pr-3">Filial</th>
                <th className="py-2 pr-3">Tushum</th>
                <th className="py-2 pr-3">Bemorlar</th>
                <th className="py-2">Qabullar</th>
              </tr>
            </thead>
            <tbody>
              {(data || []).map((row) => (
                <tr key={row.id} className="border-b border-slate-50">
                  <td className="py-3 pr-3 text-sm font-bold text-slate-900">{row.name}</td>
                  <td className="py-3 pr-3 font-semibold text-slate-800">{formatCurrency(row.revenue)}</td>
                  <td className="py-3 pr-3 font-semibold text-slate-800">{row.patients}</td>
                  <td className="py-3 font-semibold text-slate-800">{row.appointments}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
