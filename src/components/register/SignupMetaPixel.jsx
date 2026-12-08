import { useEffect } from 'react';
import { startSignupPixel } from '@/lib/metaPixel';

export { reportSignupComplete } from '@/lib/metaPixel';

/** Loads the pixel on /register and stops it when this page unmounts. */
export default function SignupMetaPixel() {
  useEffect(() => startSignupPixel(), []);
  return null;
}
