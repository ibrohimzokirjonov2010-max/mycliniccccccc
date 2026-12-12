/** Fixed switch geometry. Inline styles use these so a 44px mobile button rule cannot stretch the track. */
export const SWITCH_TRACK = { width: 40, height: 22 };
export const SWITCH_KNOB = { width: 18, height: 18 };
export const SWITCH_ON = '#059669';
export const SWITCH_OFF = '#cbd5e1';
const INSET = 2;

export function switchTrackStyle(checked, disabled) {
  const { width, height } = SWITCH_TRACK;
  return {
    width,
    height,
    minWidth: width,
    maxWidth: width,
    minHeight: height,
    maxHeight: height,
    flexShrink: 0,
    flexGrow: 0,
    boxSizing: 'border-box',
    padding: 0,
    border: 0,
    borderRadius: 999,
    background: checked ? SWITCH_ON : SWITCH_OFF,
    opacity: disabled ? 0.45 : 1,
    cursor: disabled ? 'not-allowed' : 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'flex-start',
    position: 'relative',
    verticalAlign: 'middle',
  };
}

export function switchKnobStyle(checked) {
  const { width, height } = SWITCH_KNOB;
  const travel = SWITCH_TRACK.width - width - INSET;
  return {
    width,
    height,
    minWidth: width,
    maxWidth: width,
    minHeight: height,
    maxHeight: height,
    flexShrink: 0,
    display: 'block',
    boxSizing: 'border-box',
    borderRadius: 999,
    background: '#fff',
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.28)',
    pointerEvents: 'none',
    transform: `translateX(${checked ? travel : INSET}px)`,
  };
}

export function switchKnobFits(checked) {
  const track = switchTrackStyle(checked, false);
  const knob = switchKnobStyle(checked);
  const x = checked ? SWITCH_TRACK.width - SWITCH_KNOB.width - INSET : INSET;
  return knob.width < track.width
    && knob.height < track.height
    && knob.minHeight === knob.height
    && track.minHeight === track.height
    && track.maxHeight === track.height
    && track.flexShrink === 0
    && x >= 0
    && x + knob.width <= track.width;
}
