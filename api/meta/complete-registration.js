import { handleCompleteRegistration } from '../_lib/metaCapi.js';

/** POST /api/meta/complete-registration — server-side CompleteRegistration. No database writes. */
export default function handler(req, res) {
  return handleCompleteRegistration(req, res);
}
