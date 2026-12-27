/** Fixed hour row for the day and week grids. Cards must not change this. */
export const HOUR_ROW_PX = 56;

/** Short visits cannot fit a stacked name + time without clipping. */
export const COMPACT_CARD_MAX_PX = 40;

export function isCompactDayCard(heightPx) {
  return Number(heightPx) < COMPACT_CARD_MAX_PX;
}

export function hourLabels(startHour, endHour) {
  const start = Math.max(0, Math.min(23, Number(startHour) || 0));
  const end = Math.max(start + 1, Math.min(24, Number(endHour) || start + 1));
  const labels = [];
  for (let hour = start; hour < end; hour += 1) {
    labels.push(`${String(hour).padStart(2, '0')}:00`);
  }
  return labels;
}

export function minutesOf(time) {
  const clean = String(time || '00:00').replace(/[^\d:]/g, '');
  const [hour, minute] = clean.split(':').map((part) => Number(part) || 0);
  return hour * 60 + minute;
}

/** Keep the now badge below the hour label when their boxes would overlap. */
export function nowBadgeTop({ now, start, rowPx, badgeHeight = 18, labelHeight = 16 } = {}) {
  const origin = minutesOf(start || '09:00');
  const nowMin = minutesOf(now);
  const line = ((nowMin - origin) / 60) * rowPx;
  const labelTop = ((Math.floor(nowMin / 60) * 60 - origin) / 60) * rowPx;
  let top = line - badgeHeight / 2;
  if (top < labelTop + labelHeight && top + badgeHeight > labelTop) {
    top = labelTop + labelHeight + 2;
  }
  return top;
}

/**
 * Place appointments in one day column.
 * Overlaps share the width. The row height stays HOUR_ROW_PX.
 */
export function layoutDayCards(appointments, { startHour = 9, endHour = 18, rowPx = HOUR_ROW_PX } = {}) {
  const origin = startHour * 60;
  const rows = [];
  (appointments || []).forEach((appointment) => {
    const start = minutesOf(appointment?.time);
    const duration = Math.max(15, Number(appointment?.duration) || 30);
    rows.push({
      appointment,
      start,
      end: start + duration,
      top: ((start - origin) / 60) * rowPx,
      height: Math.max(22, (duration / 60) * rowPx),
    });
  });
  rows.sort((a, b) => a.start - b.start || a.end - b.end);
  const laneEnds = [];
  rows.forEach((row) => {
    let lane = laneEnds.findIndex((end) => end <= row.start);
    if (lane < 0) {
      lane = laneEnds.length;
      laneEnds.push(row.end);
    } else {
      laneEnds[lane] = row.end;
    }
    row.lane = lane;
  });
  rows.forEach((row) => {
    const overlapping = rows.filter((other) => other.start < row.end && other.end > row.start);
    row.laneCount = Math.max(1, ...overlapping.map((other) => other.lane + 1));
  });
  return rows;
}
