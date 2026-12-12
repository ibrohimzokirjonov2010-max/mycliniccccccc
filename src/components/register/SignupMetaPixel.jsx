import { useEffect } from 'react';
import { startSignupPixel } from '@/lib/metaPixel';

export { reportSignupComplete } from '@/lib/metaPixel';

/** Loads the pixel on a sign-up surface and stops it when this page unmounts. */
export default function SignupMetaPixel({ v3 = false }) {
  useEffect(() => startSignupPixel({ v3 }), [v3]);
  return null;
}
