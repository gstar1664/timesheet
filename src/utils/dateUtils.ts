import { PayPeriodType } from '../types/shift';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalDateString(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function toLocalTimeString(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/**
 * Parse YYYY-MM-DD and optional HH:mm safely in local timezone (DST-aware).
 */
export function parseLocalDate(dateStr: string, timeStr = '00:00'): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr, '12:00');
  d.setDate(d.getDate() + days);
  return toLocalDateString(d);
}

export function diffCalendarDays(startDate: string, endDate: string): number {
  const a = parseLocalDate(startDate, '12:00');
  const b = parseLocalDate(endDate, '12:00');
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatUKDate(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function formatUKShortDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = parseLocalDate(dateStr, '12:00');
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

export function formatUKFullDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = parseLocalDate(dateStr, '12:00');
  return d.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function formatMonthYear(year: number, monthIndex: number): string {
  const d = new Date(year, monthIndex, 1, 12, 0, 0);
  return d.toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });
}

export function getMonthBounds(year: number, monthIndex: number): { start: string; end: string } {
  const first = new Date(year, monthIndex, 1, 12, 0, 0);
  const last = new Date(year, monthIndex + 1, 0, 12, 0, 0);
  return {
    start: toLocalDateString(first),
    end: toLocalDateString(last),
  };
}

/**
 * Last working day (Mon–Fri) of a month, or 23rd Dec (or last working day on/before 23rd) for Christmas.
 */
export function getPaydayForMonth(
  year: number,
  monthIndex: number,
  christmasRule23 = true
): string {
  if (monthIndex === 11 && christmasRule23) {
    const dec23 = new Date(year, 11, 23, 12, 0, 0);
    const dow = dec23.getDay();
    if (dow === 6) dec23.setDate(22);
    if (dow === 0) dec23.setDate(21);
    return toLocalDateString(dec23);
  }
  const lastDay = new Date(year, monthIndex + 1, 0, 12, 0, 0);
  const dow = lastDay.getDay();
  if (dow === 6) lastDay.setDate(lastDay.getDate() - 1);
  if (dow === 0) lastDay.setDate(lastDay.getDate() - 2);
  return toLocalDateString(lastDay);
}

/**
 * Monday-start week boundaries for UK calendars and weekly totals.
 */
export function getWeekStartMonday(dateStr: string): string {
  const d = parseLocalDate(dateStr, '12:00');
  const day = d.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return toLocalDateString(d);
}

export function getWeekBounds(dateStr: string): { start: string; end: string } {
  const start = getWeekStartMonday(dateStr);
  const end = addDaysToDateString(start, 6);
  return { start, end };
}

export function getMonthCalendarGrid(year: number, monthIndex: number): string[] {
  const firstOfMonth = new Date(year, monthIndex, 1, 12, 0, 0);
  const firstStr = toLocalDateString(firstOfMonth);
  const startGrid = getWeekStartMonday(firstStr);
  const days: string[] = [];
  for (let i = 0; i < 42; i++) {
    days.push(addDaysToDateString(startGrid, i));
  }
  return days;
}

export function resolveOvernightEndDate(
  startDate: string,
  startTime: string,
  endTime: string
): string {
  if (!startTime || !endTime) return startDate;
  if (endTime <= startTime) {
    return addDaysToDateString(startDate, 1);
  }
  return startDate;
}

export function computeElapsedMinutes(
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string
): number {
  const start = parseLocalDate(startDate, startTime);
  const end = parseLocalDate(endDate, endTime);
  const diffMs = end.getTime() - start.getTime();
  return Math.max(0, Math.round(diffMs / 60000));
}

export function formatDurationHM(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${pad2(m)}m`;
}

export function formatDecimalHours(totalMinutes: number): string {
  return (Math.max(0, totalMinutes) / 60).toFixed(2);
}

export function formatTimerHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

function clampDayInMonth(year: number, monthIndex: number, day: number): Date {
  const lastDay = new Date(year, monthIndex + 1, 0, 12, 0, 0).getDate();
  return new Date(year, monthIndex, Math.min(day, lastDay), 12, 0, 0);
}

export function getPayPeriodRange(
  type: PayPeriodType,
  referenceDate: string,
  anchorDate: string,
  customStart: string,
  customEnd: string,
  cutoffDay = 23,
  christmasPayday23 = true
): { start: string; end: string; label: string; payday: string } {
  const ref = parseLocalDate(referenceDate, '12:00');

  if (type === 'monthly_cutoff') {
    const safeCutoff = Math.max(1, Math.min(28, cutoffDay || 23));
    // If today's day > cutoffDay, this shift belongs to NEXT month's payday cycle
    let endMonthYear = ref.getFullYear();
    let endMonthIdx = ref.getMonth();
    if (ref.getDate() > safeCutoff) {
      const next = new Date(endMonthYear, endMonthIdx + 1, 1, 12);
      endMonthYear = next.getFullYear();
      endMonthIdx = next.getMonth();
    }
    const endD = clampDayInMonth(endMonthYear, endMonthIdx, safeCutoff);
    const prevMonth = new Date(endMonthYear, endMonthIdx - 1, 1, 12);
    const prevCutoffD = clampDayInMonth(
      prevMonth.getFullYear(),
      prevMonth.getMonth(),
      safeCutoff
    );
    const startD = new Date(prevCutoffD);
    startD.setDate(startD.getDate() + 1);

    const start = toLocalDateString(startD);
    const end = toLocalDateString(endD);
    const payday = getPaydayForMonth(endMonthYear, endMonthIdx, christmasPayday23);
    return {
      start,
      end,
      label: formatMonthYear(endMonthYear, endMonthIdx),
      payday,
    };
  }

  if (type === 'calendar_month') {
    const { start, end } = getMonthBounds(ref.getFullYear(), ref.getMonth());
    const payday = getPaydayForMonth(
      ref.getFullYear(),
      ref.getMonth(),
      christmasPayday23
    );
    return {
      start,
      end,
      label: formatMonthYear(ref.getFullYear(), ref.getMonth()),
      payday,
    };
  }

  if (type === 'weekly') {
    const start = getWeekStartMonday(referenceDate);
    const end = addDaysToDateString(start, 6);
    return {
      start,
      end,
      label: `${formatUKDate(start)} – ${formatUKDate(end)}`,
      payday: end,
    };
  }

  if (type === 'fortnightly') {
    const anchorMonday = getWeekStartMonday(anchorDate || referenceDate);
    const diffDays = diffCalendarDays(anchorMonday, referenceDate);
    const cycleIndex = Math.floor(diffDays / 14);
    const start = addDaysToDateString(anchorMonday, cycleIndex * 14);
    const end = addDaysToDateString(start, 13);
    return {
      start,
      end,
      label: `${formatUKDate(start)} – ${formatUKDate(end)}`,
      payday: end,
    };
  }

  const start =
    customStart || getMonthBounds(ref.getFullYear(), ref.getMonth()).start;
  const end =
    customEnd && customEnd >= start ? customEnd : addDaysToDateString(start, 29);
  return {
    start,
    end,
    label: `${formatUKDate(start)} – ${formatUKDate(end)}`,
    payday: end,
  };
}

export function isDateInRange(dateStr: string, start: string, end: string): boolean {
  return dateStr >= start && dateStr <= end;
}

export function shiftRangesOverlap(
  aStartDate: string,
  aStartTime: string,
  aEndDate: string,
  aEndTime: string,
  bStartDate: string,
  bStartTime: string,
  bEndDate: string,
  bEndTime: string
): boolean {
  const a1 = parseLocalDate(aStartDate, aStartTime).getTime();
  const a2 = parseLocalDate(aEndDate, aEndTime).getTime();
  const b1 = parseLocalDate(bStartDate, bStartTime).getTime();
  const b2 = parseLocalDate(bEndDate, bEndTime).getTime();
  if (a2 <= a1 || b2 <= b1) return false;
  return a1 < b2 && b1 < a2;
}
