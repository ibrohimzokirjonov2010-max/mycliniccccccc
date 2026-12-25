/** True when a staff password reveal was rejected because the owner step-up expired. */
export function isStepUpRequired(result) {
  return result?.status === 401 && result?.data?.error === 'step_up_required';
}
