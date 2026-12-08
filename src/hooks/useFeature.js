import { useEffect, useState } from 'react';
import { planAllows, readClinicPlan, subscribeClinicPlan } from '@/lib/clinicPlan';
import { storedPlanState, tariffDecision } from '@/lib/planAccess';

export function useClinicPlan() {
  const [plan, setPlan] = useState(readClinicPlan);
  useEffect(() => subscribeClinicPlan(setPlan), []);
  return plan;
}

export const useFeature = (feature) => {
  const plan = useClinicPlan();
  return planAllows(plan, feature);
};

export function useTariffGate(feature) {
  const read = () => tariffDecision(storedPlanState((key) => localStorage.getItem(key)), feature);
  const [gate, setGate] = useState(read);
  useEffect(() => subscribeClinicPlan(() => setGate(read())), [feature]);
  return gate;
}
