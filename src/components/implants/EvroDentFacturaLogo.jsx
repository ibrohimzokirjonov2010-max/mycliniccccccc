import lockupRaw from '../../../public/brand/lockup-on-light.svg?raw';

/** Official EvroDent lockup used on login and the app header. Inlined so print/PDF never waits on a network image. */
export const EVRODENT_FACTURA_LOCKUP_SRC = '/brand/lockup-on-light.svg';
export const EVRODENT_FACTURA_LOCKUP_DATA_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(lockupRaw)}`;

export default function EvroDentFacturaLogo() {
  return (
    <img
      className="ifc-logo"
      src={EVRODENT_FACTURA_LOCKUP_DATA_URI}
      alt="EvroDent"
      data-factura-logo="evrodent"
      data-factura-logo-src={EVRODENT_FACTURA_LOCKUP_SRC}
      draggable={false}
    />
  );
}
