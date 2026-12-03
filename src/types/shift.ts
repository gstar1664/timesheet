export type ShiftStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

export type ShiftVisualState = 'scheduled' | 'completed' | 'unverified' | 'cancelled';

export type SleepoverPayMode = 'hourly_plus_fee' | 'fee_replaces_hours';

export type ShiftType =
  | 'day'
  | 'afternoon'
  | 'night'
  | 'split'
  | 'sleepover'
  | 'overtime'
  | 'custom';

export interface ShiftPeriod {
  id: string;
  startDate: string; // YYYY-MM-DD (local)
  startTime: string; // HH:mm (24h)
  endDate: string; // YYYY-MM-DD (local)
  endTime: string; // HH:mm (24h)
  breakMinutes: number;
}

export interface ShiftNote {
  id: string;
  text: string;
  isReminder: boolean;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AppliedShiftRates {
  baseHourlyRate: number;
  sleepoverFixedRate: number;
  sleepoverPayMode?: SleepoverPayMode;
  sleepoverReplacedHours?: number;
  overtimeHourlyRate: number;
  weekendHourlyRate: number;
  weekendRateEnabled: boolean;
  autoDeductBreaks: boolean;
  capturedAt: string;
}

export interface Shift {
  id: string;
  date: string; // Primary calendar date YYYY-MM-DD
  title: string;
  shiftType: ShiftType;
  workplace?: string;
  periods: ShiftPeriod[];
  isSleepover: boolean;
  sleepoverPayAmount: number;
  sleepoverIncludesWorkingHours: boolean;
  sleepoverPayMode?: SleepoverPayMode;
  sleepoverReplacedHours?: number;
  status: ShiftStatus;
  notes: ShiftNote[];
  appliedRates?: AppliedShiftRates;
  adjustmentAmount?: number;
  createdAt: string;
  updatedAt: string;
}

export type WorkSessionStatus = 'active' | 'completed' | 'incomplete';

export interface WorkSession {
  id: string;
  shiftId?: string;
  title?: string;
  startDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endDate?: string; // YYYY-MM-DD
  endTime?: string; // HH:mm
  clockInTimestamp: string; // ISO timestamp
  clockOutTimestamp?: string; // ISO timestamp
  breakMinutes: number;
  workplace?: string;
  notes?: string;
  isSleepover: boolean;
  sleepoverPayAmount: number;
  sleepoverIncludesWorkingHours: boolean;
  sleepoverPayMode?: SleepoverPayMode;
  sleepoverReplacedHours?: number;
  appliedHourlyRate?: number;
  appliedWeekendRate?: number;
  appliedWeekendEnabled?: boolean;
  appliedAutoDeductBreaks?: boolean;
  status: WorkSessionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PayAdjustment {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // positive or negative
  createdAt: string;
}

export type PayPeriodType = 'monthly_cutoff' | 'calendar_month' | 'weekly' | 'fortnightly' | 'custom';
export type ThemePreference = 'light' | 'dark' | 'system';
export type RateChangeRule = 'future_only' | 'recalculate_all';
export type AccentPalette = 'emerald' | 'ocean' | 'rose' | 'lavender' | 'amber';
export type TextSizeOption = 'normal' | 'large' | 'xlarge';

export interface PaySettings {
  displayName: string;
  accentPalette: AccentPalette;
  textSize: TextSizeOption;
  highContrast: boolean;
  reducedMotion: boolean;
  largeButtons: boolean;
  currencySymbol: string;
  currencyCode: string;
  baseHourlyRate: number;
  sleepoverFixedRate: number;
  sleepoverPayMode: SleepoverPayMode;
  sleepoverReplacedHours: number;
  estimatedTaxNiRate: number;
  overtimeEnabled: boolean;
  overtimeHourlyRate: number;
  overtimeWeeklyThresholdHours: number;
  weekendRateEnabled: boolean;
  weekendHourlyRate: number;
  autoDeductBreaks: boolean;
  payPeriodType: PayPeriodType;
  payPeriodCutoffDay: number; // e.g., 23 means period runs 24th prev month to 23rd current month
  christmasPayday23: boolean;
  payPeriodAnchorDate: string; // YYYY-MM-DD
  customPeriodStart: string; // YYYY-MM-DD
  customPeriodEnd: string; // YYYY-MM-DD
  theme: ThemePreference;
  defaultWorkplace: string;
}

export interface TrashRecord {
  id: string;
  kind: 'shift' | 'session' | 'adjustment';
  label: string;
  deletedAt: string;
  payload: Shift | WorkSession | PayAdjustment;
}

export interface AppBackupData {
  version: number;
  exportedAt: string;
  shifts: Shift[];
  sessions: WorkSession[];
  adjustments: PayAdjustment[];
  settings: PaySettings;
}

export type NavTab = 'home' | 'calendar' | 'timesheet' | 'earnings' | 'settings';
