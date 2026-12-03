import {
  PayAdjustment,
  PaySettings,
  Shift,
  ShiftPeriod,
  SleepoverPayMode,
  WorkSession,
} from '../types/shift';
import {
  computeElapsedMinutes,
  formatDecimalHours,
  formatUKDate,
  getWeekStartMonday,
  isDateInRange,
  parseLocalDate,
  shiftRangesOverlap,
} from './dateUtils';

export function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function formatCurrency(amount: number, symbol = '£'): string {
  const rounded = roundMoney(amount);
  const absFormatted = Math.abs(rounded).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return rounded < 0 ? `-${symbol}${absFormatted}` : `${symbol}${absFormatted}`;
}

export function getPeriodGrossMinutes(period: ShiftPeriod): number {
  return computeElapsedMinutes(
    period.startDate,
    period.startTime,
    period.endDate,
    period.endTime
  );
}

export function getPeriodPayableMinutes(
  period: ShiftPeriod,
  autoDeductBreaks: boolean
): number {
  const gross = getPeriodGrossMinutes(period);
  const deduction = autoDeductBreaks ? Math.max(0, period.breakMinutes || 0) : 0;
  return Math.max(0, gross - deduction);
}

export function getShiftScheduledTotals(
  shift: Shift,
  globalAutoDeductBreaks: boolean
): {
  grossMinutes: number;
  breakMinutes: number;
  payableMinutes: number;
} {
  const autoDeduct = shift.appliedRates
    ? shift.appliedRates.autoDeductBreaks
    : globalAutoDeductBreaks;

  let grossMinutes = 0;
  let breakMinutes = 0;
  let payableMinutes = 0;

  for (const p of shift.periods) {
    const g = getPeriodGrossMinutes(p);
    const b = Math.max(0, p.breakMinutes || 0);
    grossMinutes += g;
    breakMinutes += b;
    payableMinutes += Math.max(0, g - (autoDeduct ? b : 0));
  }

  return { grossMinutes, breakMinutes, payableMinutes };
}

export function getSessionGrossMinutes(session: WorkSession): number {
  if (session.status !== 'completed' || !session.endDate || !session.endTime) {
    return 0;
  }
  return computeElapsedMinutes(
    session.startDate,
    session.startTime,
    session.endDate,
    session.endTime
  );
}

export function getSessionPayableMinutes(
  session: WorkSession,
  globalAutoDeductBreaks: boolean
): number {
  if (session.status !== 'completed') return 0;
  const gross = getSessionGrossMinutes(session);
  const autoDeduct =
    session.appliedAutoDeductBreaks !== undefined
      ? session.appliedAutoDeductBreaks
      : globalAutoDeductBreaks;
  const deduction = autoDeduct ? Math.max(0, session.breakMinutes || 0) : 0;
  return Math.max(0, gross - deduction);
}

/**
 * Split elapsed minutes between weekday and weekend (Saturday/Sunday) accurately,
 * even when an overnight shift crosses midnight from Friday->Saturday or Sunday->Monday.
 */
export function splitWeekdayWeekendMinutes(
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string,
  breakMinutesToDeduct: number
): { weekdayMinutes: number; weekendMinutes: number } {
  const start = parseLocalDate(startDate, startTime);
  const end = parseLocalDate(endDate, endTime);
  const totalMs = end.getTime() - start.getTime();
  if (totalMs <= 0) return { weekdayMinutes: 0, weekendMinutes: 0 };

  let weekdayMs = 0;
  let weekendMs = 0;
  let cursor = start.getTime();
  const endMs = end.getTime();

  while (cursor < endMs) {
    const d = new Date(cursor);
    const nextMidnight = new Date(
      d.getFullYear(),
      d.getMonth(),
      d.getDate() + 1,
      0,
      0,
      0,
      0
    ).getTime();
    const segmentEnd = Math.min(endMs, nextMidnight);
    const segMs = segmentEnd - cursor;
    const dayOfWeek = d.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      weekendMs += segMs;
    } else {
      weekdayMs += segMs;
    }
    cursor = segmentEnd;
  }

  const grossMins = Math.round(totalMs / 60000);
  const payableMins = Math.max(0, grossMins - Math.max(0, breakMinutesToDeduct));
  if (grossMins === 0 || payableMins === 0) {
    return { weekdayMinutes: 0, weekendMinutes: 0 };
  }

  const weekendRatio = weekendMs / totalMs;
  const weekendMinutes = Math.round(payableMins * weekendRatio);
  const weekdayMinutes = Math.max(0, payableMins - weekendMinutes);
  return { weekdayMinutes, weekendMinutes };
}

export function resolveSleepoverMode(
  explicitMode: SleepoverPayMode | undefined,
  legacyIncludesHourly: boolean | undefined,
  defaultMode: SleepoverPayMode = 'fee_replaces_hours'
): SleepoverPayMode {
  if (explicitMode === 'hourly_plus_fee' || explicitMode === 'fee_replaces_hours') {
    return explicitMode;
  }
  if (legacyIncludesHourly === true) return 'hourly_plus_fee';
  if (legacyIncludesHourly === false) return 'fee_replaces_hours';
  return defaultMode;
}

export interface SessionEarningsResult {
  totalMinutes: number;
  payableMinutes: number;
  sleepoverReplacedMinutes: number;
  weekdayMinutes: number;
  weekendMinutes: number;
  hourlyEarnings: number;
  hourlyRateUsed: number;
  weekendRateUsed: number;
}

export function calculateSessionHourlyEarnings(
  session: WorkSession,
  linkedShift: Shift | undefined,
  settings: PaySettings
): SessionEarningsResult {
  if (session.status !== 'completed' || !session.endDate || !session.endTime) {
    return {
      totalMinutes: 0,
      payableMinutes: 0,
      sleepoverReplacedMinutes: 0,
      weekdayMinutes: 0,
      weekendMinutes: 0,
      hourlyEarnings: 0,
      hourlyRateUsed: settings.baseHourlyRate,
      weekendRateUsed: settings.weekendHourlyRate,
    };
  }

  const isSleepover = linkedShift ? linkedShift.isSleepover : session.isSleepover;
  const sleepoverMode = resolveSleepoverMode(
    linkedShift ? linkedShift.sleepoverPayMode : session.sleepoverPayMode,
    linkedShift
      ? linkedShift.sleepoverIncludesWorkingHours
      : session.sleepoverIncludesWorkingHours,
    settings.sleepoverPayMode
  );
  const replacedHours = isSleepover && sleepoverMode === 'fee_replaces_hours'
    ? linkedShift?.sleepoverReplacedHours ??
      session.sleepoverReplacedHours ??
      linkedShift?.appliedRates?.sleepoverReplacedHours ??
      settings.sleepoverReplacedHours ??
      9
    : 0;

  const autoDeduct =
    session.appliedAutoDeductBreaks !== undefined
      ? session.appliedAutoDeductBreaks
      : linkedShift?.appliedRates
      ? linkedShift.appliedRates.autoDeductBreaks
      : settings.autoDeductBreaks;

  const breakDeduction = autoDeduct ? Math.max(0, session.breakMinutes || 0) : 0;
  const rawPayableMinutes = getSessionPayableMinutes(session, autoDeduct);
  const sleepoverReplacedMinutes =
    isSleepover && sleepoverMode === 'fee_replaces_hours'
      ? Math.min(rawPayableMinutes, Math.max(0, Math.round(replacedHours * 60)))
      : 0;
  const hourlyPayableMinutes = Math.max(
    0,
    rawPayableMinutes - sleepoverReplacedMinutes
  );

  if (hourlyPayableMinutes === 0) {
    return {
      totalMinutes: rawPayableMinutes,
      payableMinutes: 0,
      sleepoverReplacedMinutes,
      weekdayMinutes: 0,
      weekendMinutes: 0,
      hourlyEarnings: 0,
      hourlyRateUsed: 0,
      weekendRateUsed: 0,
    };
  }

  const baseRate =
    session.appliedHourlyRate ??
    linkedShift?.appliedRates?.baseHourlyRate ??
    settings.baseHourlyRate;

  const weekendEnabled =
    session.appliedWeekendEnabled ??
    linkedShift?.appliedRates?.weekendRateEnabled ??
    settings.weekendRateEnabled;

  const weekendRate =
    session.appliedWeekendRate ??
    linkedShift?.appliedRates?.weekendHourlyRate ??
    settings.weekendHourlyRate;

  const { weekdayMinutes, weekendMinutes } = splitWeekdayWeekendMinutes(
    session.startDate,
    session.startTime,
    session.endDate,
    session.endTime,
    breakDeduction + sleepoverReplacedMinutes
  );

  const effectiveWeekendRate = weekendEnabled ? weekendRate : baseRate;
  const weekdayPay = (weekdayMinutes / 60) * baseRate;
  const weekendPay = (weekendMinutes / 60) * effectiveWeekendRate;
  const hourlyEarnings = roundMoney(weekdayPay + weekendPay);

  return {
    totalMinutes: rawPayableMinutes,
    payableMinutes: hourlyPayableMinutes,
    sleepoverReplacedMinutes,
    weekdayMinutes,
    weekendMinutes,
    hourlyEarnings,
    hourlyRateUsed: baseRate,
    weekendRateUsed: effectiveWeekendRate,
  };
}

export function calculateShiftScheduledEstimate(
  shift: Shift,
  settings: PaySettings
): {
  totalShiftMinutes: number;
  sleepoverReplacedMinutes: number;
  payableMinutes: number;
  hourlyEarnings: number;
  sleepoverPay: number;
  adjustmentPay: number;
  totalEstimate: number;
} {
  if (shift.status === 'cancelled') {
    return {
      totalShiftMinutes: 0,
      sleepoverReplacedMinutes: 0,
      payableMinutes: 0,
      hourlyEarnings: 0,
      sleepoverPay: 0,
      adjustmentPay: 0,
      totalEstimate: 0,
    };
  }

  const rates = shift.appliedRates;
  const baseRate = rates ? rates.baseHourlyRate : settings.baseHourlyRate;
  const weekendEnabled = rates ? rates.weekendRateEnabled : settings.weekendRateEnabled;
  const weekendRate = rates ? rates.weekendHourlyRate : settings.weekendHourlyRate;
  const autoDeduct = rates ? rates.autoDeductBreaks : settings.autoDeductBreaks;

  const sleepoverMode = resolveSleepoverMode(
    shift.sleepoverPayMode,
    shift.sleepoverIncludesWorkingHours,
    rates?.sleepoverPayMode ?? settings.sleepoverPayMode
  );
  const replacedHours =
    shift.isSleepover && sleepoverMode === 'fee_replaces_hours'
      ? shift.sleepoverReplacedHours ??
        rates?.sleepoverReplacedHours ??
        settings.sleepoverReplacedHours ??
        9
      : 0;

  let remainingSleepDeductMins = Math.max(0, Math.round(replacedHours * 60));

  // Order periods so overnight periods have sleepover hours deducted first
  const periodIndices = shift.periods.map((_, idx) => idx);
  periodIndices.sort((a, b) => {
    const aOver = shift.periods[a].endDate > shift.periods[a].startDate ? 0 : 1;
    const bOver = shift.periods[b].endDate > shift.periods[b].startDate ? 0 : 1;
    return aOver - bOver;
  });

  const periodSleepDeductions = new Array<number>(shift.periods.length).fill(0);
  const periodRawPayables = shift.periods.map((p) =>
    getPeriodPayableMinutes(p, autoDeduct)
  );
  for (const idx of periodIndices) {
    if (remainingSleepDeductMins <= 0) break;
    const deductHere = Math.min(periodRawPayables[idx], remainingSleepDeductMins);
    periodSleepDeductions[idx] = deductHere;
    remainingSleepDeductMins -= deductHere;
  }

  let totalShiftMinutes = 0;
  let totalSleepReplacedMinutes = 0;
  let totalPayableMinutes = 0;
  let hourlyPay = 0;

  shift.periods.forEach((period, idx) => {
    const breakDeduct = autoDeduct ? Math.max(0, period.breakMinutes || 0) : 0;
    const rawPayable = periodRawPayables[idx];
    const sleepDeduct = periodSleepDeductions[idx];
    const hourlyMins = Math.max(0, rawPayable - sleepDeduct);

    totalShiftMinutes += rawPayable;
    totalSleepReplacedMinutes += sleepDeduct;
    totalPayableMinutes += hourlyMins;

    if (hourlyMins > 0) {
      const { weekdayMinutes, weekendMinutes } = splitWeekdayWeekendMinutes(
        period.startDate,
        period.startTime,
        period.endDate,
        period.endTime,
        breakDeduct + sleepDeduct
      );
      const effectiveWeekend = weekendEnabled ? weekendRate : baseRate;
      hourlyPay += (weekdayMinutes / 60) * baseRate + (weekendMinutes / 60) * effectiveWeekend;
    }
  });

  const sleepoverPay = shift.isSleepover
    ? roundMoney(shift.sleepoverPayAmount ?? settings.sleepoverFixedRate)
    : 0;
  const adjustmentPay = roundMoney(shift.adjustmentAmount || 0);
  const roundedHourly = roundMoney(hourlyPay);

  return {
    totalShiftMinutes,
    sleepoverReplacedMinutes: totalSleepReplacedMinutes,
    payableMinutes: totalPayableMinutes,
    hourlyEarnings: roundedHourly,
    sleepoverPay,
    adjustmentPay,
    totalEstimate: roundMoney(roundedHourly + sleepoverPay + adjustmentPay),
  };
}

export interface PeriodEarningsSummary {
  startDate: string;
  endDate: string;
  // Actual / Earned
  completedSessionsCount: number;
  incompleteSessionsCount: number;
  actualWorkedMinutes: number;
  actualStandardHours: number;
  actualOvertimeHours: number;
  actualStandardHourlyPay: number;
  actualOvertimePay: number;
  actualSleepoverCount: number;
  actualSleepoverPay: number;
  actualAdjustmentsTotal: number;
  actualGrossEarnings: number;
  taxNiRatePercent: number;
  actualEstimatedTaxNi: number;
  actualEstimatedTakeHome: number;
  // Scheduled / Projected
  scheduledShiftsCount: number;
  completedShiftsCount: number;
  upcomingShiftsCount: number;
  scheduledMinutes: number;
  scheduledProjectedOnlyPay: number; // Full scheduled baseline
  remainingScheduledMinutes: number;
  remainingForecastPay: number; // Upcoming unlogged shifts
  estimatedTotalEarnings: number; // Gross actual earned + remaining forecast
  estimatedPeriodTaxNi: number;
  estimatedPeriodTakeHome: number;
}

export function calculatePeriodEarnings(
  startDate: string,
  endDate: string,
  shifts: Shift[],
  sessions: WorkSession[],
  adjustments: PayAdjustment[],
  settings: PaySettings
): PeriodEarningsSummary {
  const shiftMap = new Map<string, Shift>();
  for (const s of shifts) shiftMap.set(s.id, s);

  const sessionsInRange = sessions.filter((sess) =>
    isDateInRange(sess.startDate, startDate, endDate)
  );
  const completedSessions = sessionsInRange.filter((s) => s.status === 'completed');
  const incompleteSessions = sessionsInRange.filter((s) => s.status !== 'completed');

  // Track weekly payable minutes for overtime calculation (only for hourly-paid sessions)
  const weeklyPaidMinutes = new Map<string, number>();
  const weeklyBasePayableDetails: { weekKey: string; minutes: number; baseRate: number; pay: number }[] = [];

  let actualWorkedMinutes = 0;
  let actualStandardHourlyPay = 0;

  // Track sleepover shift IDs already counted so we NEVER double-count
  const countedSleepoverShiftIds = new Set<string>();
  let actualSleepoverCount = 0;
  let actualSleepoverPay = 0;

  for (const sess of completedSessions) {
    const linkedShift = sess.shiftId ? shiftMap.get(sess.shiftId) : undefined;
    const res = calculateSessionHourlyEarnings(sess, linkedShift, settings);
    actualWorkedMinutes += res.payableMinutes;
    actualStandardHourlyPay = roundMoney(actualStandardHourlyPay + res.hourlyEarnings);

    if (res.payableMinutes > 0) {
      const weekKey = getWeekStartMonday(sess.startDate);
      weeklyPaidMinutes.set(weekKey, (weeklyPaidMinutes.get(weekKey) || 0) + res.payableMinutes);
      weeklyBasePayableDetails.push({
        weekKey,
        minutes: res.payableMinutes,
        baseRate: res.hourlyRateUsed,
        pay: res.hourlyEarnings,
      });
    }

    // Sleepover via linked shift (counted once per shift)
    if (linkedShift && linkedShift.isSleepover && !countedSleepoverShiftIds.has(linkedShift.id)) {
      countedSleepoverShiftIds.add(linkedShift.id);
      actualSleepoverCount += 1;
      actualSleepoverPay = roundMoney(actualSleepoverPay + linkedShift.sleepoverPayAmount);
    } else if (!linkedShift && sess.isSleepover) {
      actualSleepoverCount += 1;
      actualSleepoverPay = roundMoney(actualSleepoverPay + (sess.sleepoverPayAmount || settings.sleepoverFixedRate));
    }
  }

  // Also count completed sleepover shifts in range that were marked completed directly without a WorkSession
  const shiftsInRange = shifts.filter(
    (s) => s.status !== 'cancelled' && isDateInRange(s.date, startDate, endDate)
  );
  for (const sh of shiftsInRange) {
    if (
      sh.status === 'completed' &&
      sh.isSleepover &&
      !countedSleepoverShiftIds.has(sh.id)
    ) {
      countedSleepoverShiftIds.add(sh.id);
      actualSleepoverCount += 1;
      actualSleepoverPay = roundMoney(actualSleepoverPay + sh.sleepoverPayAmount);
    }
  }

  // Calculate overtime uplift if enabled
  let actualOvertimeMinutes = 0;
  let actualOvertimePay = 0;
  if (settings.overtimeEnabled && settings.overtimeWeeklyThresholdHours > 0) {
    const thresholdMins = Math.round(settings.overtimeWeeklyThresholdHours * 60);
    for (const [weekKey, totalMins] of weeklyPaidMinutes.entries()) {
      if (totalMins > thresholdMins) {
        const otMins = totalMins - thresholdMins;
        actualOvertimeMinutes += otMins;
        const weekSessions = weeklyBasePayableDetails.filter((w) => w.weekKey === weekKey);
        const avgBaseRate =
          weekSessions.length > 0
            ? weekSessions.reduce((acc, w) => acc + w.baseRate, 0) / weekSessions.length
            : settings.baseHourlyRate;
        const upliftPerHour = Math.max(0, settings.overtimeHourlyRate - avgBaseRate);
        actualOvertimePay = roundMoney(actualOvertimePay + (otMins / 60) * upliftPerHour);
      }
    }
  }

  // Adjustments in range (explicit PayAdjustment entries + shift-level adjustments on completed shifts)
  const rangeAdjustments = adjustments.filter((a) =>
    isDateInRange(a.date, startDate, endDate)
  );
  let actualAdjustmentsTotal = rangeAdjustments.reduce(
    (sum, a) => roundMoney(sum + a.amount),
    0
  );
  for (const sh of shiftsInRange) {
    if (sh.status === 'completed' && sh.adjustmentAmount) {
      actualAdjustmentsTotal = roundMoney(actualAdjustmentsTotal + sh.adjustmentAmount);
    }
  }

  const actualGrossEarnings = roundMoney(
    actualStandardHourlyPay +
      actualOvertimePay +
      actualSleepoverPay +
      actualAdjustmentsTotal
  );

  // Scheduled baseline & remaining forecast
  let scheduledMinutes = 0;
  let scheduledProjectedOnlyPay = 0;
  let remainingScheduledMinutes = 0;
  let remainingForecastPay = 0;
  let completedShiftsCount = 0;
  let upcomingShiftsCount = 0;

  const shiftsWithCompletedSessions = new Set(
    completedSessions.map((s) => s.shiftId).filter(Boolean) as string[]
  );

  for (const sh of shiftsInRange) {
    const est = calculateShiftScheduledEstimate(sh, settings);
    scheduledMinutes += est.payableMinutes;
    scheduledProjectedOnlyPay = roundMoney(scheduledProjectedOnlyPay + est.totalEstimate);

    const hasCompletedLog = shiftsWithCompletedSessions.has(sh.id);
    if (sh.status === 'completed' || hasCompletedLog) {
      completedShiftsCount += 1;
    } else {
      upcomingShiftsCount += 1;
      remainingScheduledMinutes += est.payableMinutes;
      remainingForecastPay = roundMoney(remainingForecastPay + est.totalEstimate);
    }
  }

  const estimatedTotalEarnings = roundMoney(actualGrossEarnings + remainingForecastPay);
  const actualStandardMinutes = Math.max(0, actualWorkedMinutes - actualOvertimeMinutes);

  const taxNiRatePercent = Math.max(
    0,
    Math.min(80, settings.estimatedTaxNiRate ?? 20)
  );
  const actualEstimatedTaxNi = roundMoney(
    actualGrossEarnings * (taxNiRatePercent / 100)
  );
  const actualEstimatedTakeHome = roundMoney(
    actualGrossEarnings - actualEstimatedTaxNi
  );
  const estimatedPeriodTaxNi = roundMoney(
    estimatedTotalEarnings * (taxNiRatePercent / 100)
  );
  const estimatedPeriodTakeHome = roundMoney(
    estimatedTotalEarnings - estimatedPeriodTaxNi
  );

  return {
    startDate,
    endDate,
    completedSessionsCount: completedSessions.length,
    incompleteSessionsCount: incompleteSessions.length,
    actualWorkedMinutes,
    actualStandardHours: Number((actualStandardMinutes / 60).toFixed(2)),
    actualOvertimeHours: Number((actualOvertimeMinutes / 60).toFixed(2)),
    actualStandardHourlyPay,
    actualOvertimePay,
    actualSleepoverCount,
    actualSleepoverPay,
    actualAdjustmentsTotal,
    actualGrossEarnings,
    taxNiRatePercent,
    actualEstimatedTaxNi,
    actualEstimatedTakeHome,
    scheduledShiftsCount: shiftsInRange.length,
    completedShiftsCount,
    upcomingShiftsCount,
    scheduledMinutes,
    scheduledProjectedOnlyPay,
    remainingScheduledMinutes,
    remainingForecastPay,
    estimatedTotalEarnings,
    estimatedPeriodTaxNi,
    estimatedPeriodTakeHome,
  };
}

export function detectShiftConflicts(
  candidatePeriods: ShiftPeriod[],
  existingShifts: Shift[],
  ignoreShiftId?: string
): Shift[] {
  const conflicts: Shift[] = [];
  for (const sh of existingShifts) {
    if (sh.id === ignoreShiftId || sh.status === 'cancelled') continue;
    const hasOverlap = candidatePeriods.some((cp) =>
      sh.periods.some((ep) =>
        shiftRangesOverlap(
          cp.startDate,
          cp.startTime,
          cp.endDate,
          cp.endTime,
          ep.startDate,
          ep.startTime,
          ep.endDate,
          ep.endTime
        )
      )
    );
    if (hasOverlap) {
      conflicts.push(sh);
    }
  }
  return conflicts;
}

export function detectSessionConflicts(
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string,
  existingSessions: WorkSession[],
  ignoreSessionId?: string
): WorkSession[] {
  return existingSessions.filter((sess) => {
    if (sess.id === ignoreSessionId || sess.status !== 'completed') return false;
    if (!sess.endDate || !sess.endTime) return false;
    return shiftRangesOverlap(
      startDate,
      startTime,
      endDate,
      endTime,
      sess.startDate,
      sess.startTime,
      sess.endDate,
      sess.endTime
    );
  });
}

export function exportTimesheetsToCSV(
  sessions: WorkSession[],
  shifts: Shift[],
  settings: PaySettings
): string {
  const shiftMap = new Map<string, Shift>();
  for (const s of shifts) shiftMap.set(s.id, s);

  const headers = [
    'Start Date (UK)',
    'Start Time',
    'End Date (UK)',
    'End Time',
    'Status',
    'Workplace',
    'Break (mins)',
    'Payable Hours',
    'Sleepover',
    'Hourly Rate',
    'Hourly Pay',
    'Sleepover Fee',
    'Total Pay',
    'Notes',
  ];

  const rows = sessions
    .slice()
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.startTime.localeCompare(b.startTime))
    .map((sess) => {
      const linked = sess.shiftId ? shiftMap.get(sess.shiftId) : undefined;
      const calc = calculateSessionHourlyEarnings(sess, linked, settings);
      const isSleepover = linked ? linked.isSleepover : sess.isSleepover;
      const sleepoverFee =
        sess.status === 'completed' && isSleepover
          ? linked
            ? linked.sleepoverPayAmount
            : sess.sleepoverPayAmount
          : 0;
      const totalPay = roundMoney(calc.hourlyEarnings + sleepoverFee);

      const escape = (v: string | number | undefined) => {
        const s = String(v ?? '');
        if (s.includes(',') || s.includes('"') || s.includes('\n')) {
          return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
      };

      return [
        formatUKDate(sess.startDate),
        sess.startTime,
        sess.endDate ? formatUKDate(sess.endDate) : '',
        sess.endTime || '',
        sess.status,
        sess.workplace || linked?.workplace || '',
        sess.breakMinutes,
        formatDecimalHours(calc.payableMinutes),
        isSleepover ? 'Yes' : 'No',
        calc.hourlyRateUsed.toFixed(2),
        calc.hourlyEarnings.toFixed(2),
        sleepoverFee.toFixed(2),
        totalPay.toFixed(2),
        sess.notes || '',
      ]
        .map(escape)
        .join(',');
    });

  return [headers.join(','), ...rows].join('\n');
}
