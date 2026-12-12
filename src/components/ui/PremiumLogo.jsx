import React from 'react';

/** EvroDent mark. Kept as a named export for older imports. */
export const PremiumLogo = ({ className = 'w-12 h-12', ...props }) => (
  <img
    src="/brand/mark-navy.svg"
    alt="EvroDent"
    draggable={false}
    className={`object-contain select-none ${className}`}
    {...props}
  />
);
