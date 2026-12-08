/** Fixed hour row for the day and week grids. Cards must not change this. */
export const HOUR_ROW_PX = 56;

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
  const [hour, minute] = String(time || '00:00').split(':').map((part) => Number(part) || 0);
  return hour * 60 + minute;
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
