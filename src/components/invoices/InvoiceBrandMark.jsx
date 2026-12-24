import { EVRODENT_MARK_PATH, usableClinicLogo } from '@/lib/invoiceBrand';

/**
 * Invoice header mark. Custom clinic logo when present; otherwise the
 * official EvroDent D as inline SVG so canvas/PDF export never blanks it.
 */
export default function InvoiceBrandMark({
  logo,
  className = 'w-11 h-8',
  title = 'EvroDent',
}) {
  const custom = usableClinicLogo(logo);
  if (custom) {
    return (
      <img
        src={custom}
        alt={title}
        data-invoice-logo="clinic"
        className={`object-contain shrink-0 ${className}`}
        draggable={false}
      />
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 751 549"
      className={`shrink-0 ${className}`}
      role="img"
      aria-label={title}
      data-invoice-logo="evrodent"
    >
      <title>{title}</title>
      <g transform="translate(-227,-342)">
        <path fill="#002B68" fillRule="evenodd" d={EVRODENT_MARK_PATH} />
      </g>
    </svg>
  );
}
