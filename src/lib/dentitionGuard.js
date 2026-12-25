import { fdiKind } from './toothServiceMatch.js';
import { translate } from './appTranslate.js';

/** Adult chart is permanent 11–48. Child chart is primary 51–85. */
export function toothFitsDentition(fdi, dentition) {
  const kind = fdiKind(fdi);
  if (!kind) return false;
  if (dentition === 'child') return kind === 'primary';
  return kind === 'permanent';
}

export function dentitionToothWarning(fdi, dentition) {
  if (fdi == null || fdi === '' || toothFitsDentition(fdi, dentition)) return '';
  const label = String(fdi);
  if (dentition === 'child') return translate('remaining.lib.permanentTooth', { tooth: label });
  return translate('remaining.lib.primaryTooth', { tooth: label });
}

/** Drop teeth that do not exist on the chart the user just switched to. */
export function dentitionSwitchSelection(selected, active, dentition) {
  const keep = (fdi) => toothFitsDentition(fdi, dentition);
  const nextSelected = (selected || []).filter(keep);
  const nextActive = active != null && active !== '' && keep(active) ? active : null;
  const dropped = (active != null && active !== '' && !nextActive) || (selected || []).some((fdi) => !keep(fdi));
  return { selected: nextSelected, active: nextActive, dropped };
}
