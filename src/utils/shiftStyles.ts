import {
  AccentPalette,
  Shift,
  ShiftStatus,
  ShiftType,
  ShiftVisualState,
} from '../types/shift';

export const SHIFT_TYPE_META: Record<
  ShiftType,
  {
    label: string;
    textAccent: string;
  }
> = {
  day: { label: 'Day Shift', textAccent: 'text-sky-700 dark:text-sky-300' },
  afternoon: {
    label: 'Afternoon',
    textAccent: 'text-sky-700 dark:text-sky-300',
  },
  night: {
    label: 'Night Shift',
    textAccent: 'text-indigo-700 dark:text-indigo-300',
  },
  split: {
    label: 'Split Shift',
    textAccent: 'text-teal-700 dark:text-teal-300',
  },
  sleepover: {
    label: 'Sleepover',
    textAccent: 'text-violet-700 dark:text-violet-300',
  },
  overtime: {
    label: 'Overtime',
    textAccent: 'text-emerald-700 dark:text-emerald-300',
  },
  custom: {
    label: 'Other Shift',
    textAccent: 'text-slate-700 dark:text-slate-300',
  },
};

export const SHIFT_STATUS_LABEL: Record<ShiftStatus, string> = {
  scheduled: 'Scheduled',
  in_progress: 'In Progress',
  completed: 'Done',
  cancelled: 'Cancelled',
};

/**
 * Determine the 3 clear user-facing shift states:
 * - 'completed' (Green): Confirmed as done
 * - 'unverified' (Amber): Shift date/time has passed, awaiting user confirmation
 * - 'scheduled' (Blue): Upcoming or active scheduled shift
 * - 'cancelled' (Grey)
 */
export function getShiftVisualState(
  shift: Shift,
  todayStr: string,
  nowTimeStr: string
): ShiftVisualState {
  if (shift.status === 'cancelled') return 'cancelled';
  if (shift.status === 'completed') return 'completed';

  // Check if the shift's final end date/time is in the past
  const lastPeriod = shift.periods[shift.periods.length - 1];
  const endD = lastPeriod?.endDate || shift.date;
  const endT = lastPeriod?.endTime || '23:59';

  if (endD < todayStr || (endD === todayStr && endT < nowTimeStr)) {
    return 'unverified';
  }
  return 'scheduled';
}

export const VISUAL_STATE_STYLES: Record<
  ShiftVisualState,
  {
    label: string;
    dot: string;
    chip: string;
    text: string;
    surface: string;
  }
> = {
  scheduled: {
    label: 'Scheduled',
    dot: 'bg-sky-500',
    chip: 'bg-sky-500/15 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200 border-sky-500/30',
    text: 'text-sky-700 dark:text-sky-300',
    surface: 'border-sky-500/30 bg-sky-500/5',
  },
  completed: {
    label: 'Done',
    dot: 'bg-emerald-500',
    chip: 'bg-emerald-500/15 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200 border-emerald-500/30',
    text: 'text-emerald-700 dark:text-emerald-400',
    surface: 'border-emerald-500/30 bg-emerald-500/5',
  },
  unverified: {
    label: 'Needs Confirming',
    dot: 'bg-amber-500',
    chip: 'bg-amber-500/15 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200 border-amber-500/40',
    text: 'text-amber-700 dark:text-amber-300',
    surface: 'border-amber-500/40 bg-amber-500/10',
  },
  cancelled: {
    label: 'Cancelled',
    dot: 'bg-slate-400',
    chip: 'bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-slate-300 dark:border-slate-700 line-through',
    text: 'text-slate-400',
    surface: 'border-slate-200 dark:border-slate-800 opacity-60',
  },
};

export const ACCENT_PALETTES: {
  id: AccentPalette;
  name: string;
  swatch: string;
}[] = [
  { id: 'emerald', name: 'Sage Green', swatch: '#059669' },
  { id: 'ocean', name: 'Sky Blue', swatch: '#0284c7' },
  { id: 'rose', name: 'Berry Rose', swatch: '#e11d48' },
  { id: 'lavender', name: 'Lavender', swatch: '#7c3aed' },
  { id: 'amber', name: 'Warm Amber', swatch: '#d97706' },
];

export function formatTrackerTitle(displayName?: string): string {
  const trimmed = (displayName || '').trim();
  if (!trimmed) return 'Shift Tracker';
  const possessive =
    trimmed.endsWith('s') || trimmed.endsWith('S')
      ? `${trimmed}'`
      : `${trimmed}'s`;
  return `${possessive} Shift Tracker`;
}
