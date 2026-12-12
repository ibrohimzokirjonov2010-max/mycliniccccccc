import React from 'react';
import { cn } from '@/lib/utils';
import { BRAND_LOCKUP, BRAND_NAME } from '@/lib/brand';

/**
 * EvroDent mark and lockup.
 * Export names stay so existing imports keep working.
 *  - light: navy mark / navy lockup for light backgrounds
 *  - dark : white mark / white lockup for navy or dark backgrounds
 */
export { BRAND_NAME } from '@/lib/brand';
export const BRAND_TAGLINE = 'CRM';

const ALT = BRAND_LOCKUP;
const MARK = {
  light: '/brand/mark-navy.svg',
  dark: '/brand/mark-white.svg',
};
const LOCKUP = {
  light: '/brand/lockup-on-light.svg',
  dark: '/brand/lockup-on-dark.svg',
};

/** D mark only. */
export const ShifoCrmLogoEmblem = ({ className = 'w-10 h-10', size = 44, variant = 'light' }) => (
  <img
    src={variant === 'dark' ? MARK.dark : MARK.light}
    alt={BRAND_NAME}
    width={size}
    height={size}
    draggable={false}
    className={cn('select-none object-contain', className)}
  />
);

/** Full lockup: mark + EvroDent + CRM badge. */
export const MyClinicLogoImage = ({ className = 'h-10 w-auto', variant = 'light' }) => (
  <img
    src={variant === 'dark' ? LOCKUP.dark : LOCKUP.light}
    alt={ALT}
    draggable={false}
    className={cn('select-none object-contain', className)}
  />
);

/**
 * Sidebar lockup. Mobile (light surface) uses the navy lockup.
 * lg+ sidebar is dark, so the white lockup is shown there.
 */
export default function ShifoCrmLogo({
  collapsed = false,
  size = 'md',
  className = '',
}) {
  const heights = { sm: 'h-8', md: 'h-11', lg: 'h-14' };
  const h = heights[size] || heights.md;

  if (collapsed) {
    return (
      <div className={cn('flex h-11 w-11 items-center justify-center select-none', className)}>
        <ShifoCrmLogoEmblem className={cn(h, 'w-auto max-w-full lg:hidden')} size={32} variant="light" />
        <ShifoCrmLogoEmblem className={cn(h, 'w-auto max-w-full hidden lg:block')} size={32} variant="dark" />
      </div>
    );
  }

  return (
    <div className={cn('flex items-center select-none', className)} data-testid="app-brand-lockup">
      <MyClinicLogoImage variant="light" className={cn(h, 'w-auto max-w-[168px] lg:hidden')} />
      <MyClinicLogoImage variant="dark" className={cn(h, 'w-auto max-w-[168px] hidden lg:block')} />
    </div>
  );
}
