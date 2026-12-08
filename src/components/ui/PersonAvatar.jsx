import { useState } from 'react';
import { usablePortrait } from '@/lib/portrait';

export function personInitials(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  return (words.slice(0, 2).map((word) => word[0]).join('') || '?').toUpperCase();
}

/** Portrait, or initials when the address is empty, a placeholder, or the file fails to load. */
export default function PersonAvatar({ name, src, className = 'h-10 w-10 text-[13px]' }) {
  const [failed, setFailed] = useState(false);
  const showImage = usablePortrait(src) && !failed;
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-50 font-bold text-emerald-700 ${className}`}>
      {showImage ? (
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : personInitials(name)}
    </span>
  );
}
