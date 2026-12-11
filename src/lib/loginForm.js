/**
 * Login fields are controlled. The browser can put a clinic id into the input
 * without React state (autofill). The next render then writes value="" and the
 * field looks cleared. Merge keeps a value already in state, and otherwise
 * takes the DOM value. An empty DOM never wipes a stored value.
 */
export function mergeLoginFields(form, dom) {
  const prev = form || {};
  const pick = (key) => {
    const current = String(prev[key] ?? '');
    if (current) return current;
    return String(dom?.[key] ?? '');
  };
  return {
    ...prev,
    clinicId: pick('clinicId'),
    username: pick('username'),
    password: pick('password'),
  };
}
