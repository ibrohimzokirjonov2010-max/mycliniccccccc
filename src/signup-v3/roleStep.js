/** What the role step shows after a local role choice. No network. */
export function signupRoleControls(role, loginBusy = false) {
  const ownerSelected = role === 'owner';
  const staffSelected = role === 'staff';
  const selected = ownerSelected || staffSelected;
  return {
    ownerSelected,
    staffSelected,
    continueDisabled: !selected,
    googleDisabled: !!loginBusy,
    googleNeedsRole: !selected,
  };
}
