import { useState } from 'react';
import { User } from 'lucide-react';
import { personInitials, usablePortrait } from '@/lib/portrait';

export { personInitials };

/** Portrait, or initials when the address is empty, a placeholder, or the file fails to load. */
export default function PersonAvatar({ name, src, className = 'h-10 w-10 text-[13px]' }) {
  const [failed, setFailed] = useState(false);
  const showImage = usablePortrait(src) && !failed;
  const initials = personInitials(name);
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-50 font-bold text-emerald-700 ${className}`}>
      {showImage ? (
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : initials ? initials : <User className="h-1/2 w-1/2" aria-hidden="true" />}
    </span>
  );
}
