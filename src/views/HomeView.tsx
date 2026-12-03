import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Moon,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../context/AppStore';
import { NavTab, Shift } from '../types/shift';
import {
  addDaysToDateString,
  formatDurationHM,
  formatUKDate,
  formatUKShortDate,
  getMonthBounds,
  getPayPeriodRange,
  getWeekBounds,
  parseLocalDate,
  toLocalDateString,
  toLocalTimeString,
} from '../utils/dateUtils';
import {
  calculatePeriodEarnings,
  calculateShiftScheduledEstimate,
  formatCurrency,
  getShiftScheduledTotals,
} from '../utils/payCalculator';
import { getShiftVisualState, VISUAL_STATE_STYLES } from '../utils/shiftStyles';

interface HomeViewProps {
  onNavigate: (tab: NavTab) => void;
  onAddShift: (date?: string) => void;
  onEditShift: (shift: Shift) => void;
  onSelectShift: (shiftId: string) => void;
  onOpenRateModal: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  onNavigate,
  onAddShift,
  onEditShift,
  onSelectShift,
  onOpenRateModal,
}) => {
  const {
    shifts,
    sessions,
    adjustments,
    settings,
    confirmShiftCompleted,
    deleteShift,
  } = useAppStore();

  const now = new Date();
  const todayStr = toLocalDateString(now);
  const nowTimeStr = toLocalTimeString(now);

  const [refDate, setRefDate] = useState(todayStr);

  const incompleteSessions = sessions.filter((s) => s.status === 'incomplete');

  // Pay period (e.g. 24/11/26 - 23/12/26 with Payday 23/12/26)
  const payPeriod = useMemo(
    () =>
      getPayPeriodRange(
        settings.payPeriodType,
        refDate,
        settings.payPeriodAnchorDate,
        settings.customPeriodStart,
        settings.customPeriodEnd,
        settings.payPeriodCutoffDay,
        settings.christmasPayday23
      ),
    [settings, refDate]
  );

  const periodSummary = useMemo(
    () =>
      calculatePeriodEarnings(
        payPeriod.start,
        payPeriod.end,
        shifts,
        sessions,
        adjustments,
        settings
      ),
    [payPeriod, shifts, sessions, adjustments, settings]
  );

  // This week's & this calendar month's scheduled totals
  const thisWeek = useMemo(() => getWeekBounds(todayStr), [todayStr]);
  const thisMonth = useMemo(() => {
    const d = parseLocalDate(todayStr, '12:00');
    return getMonthBounds(d.getFullYear(), d.getMonth());
  }, [todayStr]);

  const weeklySummary = useMemo(
    () =>
      calculatePeriodEarnings(
        thisWeek.start,
        thisWeek.end,
        shifts,
        sessions,
        adjustments,
        settings
      ),
    [thisWeek, shifts, sessions, adjustments, settings]
  );

  const calendarMonthSummary = useMemo(
    () =>
      calculatePeriodEarnings(
        thisMonth.start,
        thisMonth.end,
        shifts,
        sessions,
        adjustments,
        settings
      ),
    [thisMonth, shifts, sessions, adjustments, settings]
  );

  // Shifts needing confirmation (past shifts still not marked done)
  const unverifiedShifts = useMemo(
    () =>
      shifts
        .filter((s) => getShiftVisualState(s, todayStr, nowTimeStr) === 'unverified')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [shifts, todayStr, nowTimeStr]
  );

  // Today's shifts or next upcoming shift
  const todaysShifts = useMemo(
    () =>
      shifts
        .filter(
          (s) =>
            s.status !== 'cancelled' &&
            (s.date === todayStr ||
              s.periods.some(
                (p) => p.startDate === todayStr || p.endDate === todayStr
              ))
        )
        .sort((a, b) =>
          (a.periods[0]?.startTime || '').localeCompare(
            b.periods[0]?.startTime || ''
          )
        ),
    [shifts, todayStr]
  );

  const nextUpcomingShift = useMemo(
    () =>
      shifts
        .filter(
          (s) =>
            s.status === 'scheduled' &&
            (s.date > todayStr ||
              (s.date === todayStr &&
                (s.periods[0]?.startTime || '00:00') >= nowTimeStr))
        )
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            (a.periods[0]?.startTime || '').localeCompare(
              b.periods[0]?.startTime || ''
            )
        )[0],
    [shifts, todayStr, nowTimeStr]
  );

  const shiftPeriod = (dir: -1 | 1) => {
    const d = parseLocalDate(refDate, '12:00');
    if (
      settings.payPeriodType === 'monthly_cutoff' ||
      settings.payPeriodType === 'calendar_month'
    ) {
      setRefDate(
        toLocalDateString(new Date(d.getFullYear(), d.getMonth() + dir, 15, 12))
      );
    } else if (settings.payPeriodType === 'weekly') {
      setRefDate(addDaysToDateString(refDate, dir * 7));
    } else {
      setRefDate(addDaysToDateString(refDate, dir * 14));
    }
  };

  const renderShiftRow = (sh: Shift) => {
    const vState = getShiftVisualState(sh, todayStr, nowTimeStr);
    const st = VISUAL_STATE_STYLES[vState];
    const totals = getShiftScheduledTotals(sh, settings.autoDeductBreaks);
    const est = calculateShiftScheduledEstimate(sh, settings);

    return (
      <div
        key={sh.id}
        className={`p-3 rounded-xl border ${st.surface} flex flex-col gap-2`}
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectShift(sh.id)}
            className="min-w-0 flex-1 text-left"
          >
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className={`w-2 h-2 rounded-full ${st.dot}`} />
              <span className={`font-bold ${st.text}`}>{st.label}</span>
              {sh.isSleepover && (
                <span
                  className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-300"
                  title="Sleepover shift"
                >
                  · <Moon className="w-3.5 h-3.5" aria-label="Sleepover shift" /> Sleepover
                </span>
              )}
              <span className="text-slate-400 font-mono">
                · {formatUKShortDate(sh.date)} ({formatUKDate(sh.date)})
              </span>
            </div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate mt-0.5">
              {sh.title}
            </p>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {sh.periods.map((p) => `${p.startTime}–${p.endTime}`).join(' & ')} ·{' '}
              {est.sleepoverReplacedMinutes > 0
                ? `${formatDurationHM(est.payableMinutes)} paid (+${formatDurationHM(
                    est.sleepoverReplacedMinutes
                  )} sleep)`
                : formatDurationHM(totals.payableMinutes)}
            </p>
          </button>

          <span className="text-sm font-mono font-bold text-slate-900 dark:text-slate-100 shrink-0">
            {formatCurrency(est.totalEstimate, settings.currencySymbol)}
          </span>
        </div>

        {/* Immediate 1-tap Done / Edit / Delete */}
        <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
          {sh.status !== 'completed' && sh.status !== 'cancelled' && (
            <button
              type="button"
              onClick={() => confirmShiftCompleted(sh.id)}
              className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Confirm Done
            </button>
          )}
          <button
            type="button"
            onClick={() => onEditShift(sh)}
            className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => deleteShift(sh.id)}
            className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 text-rose-600 text-xs font-semibold flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Greeting + Pay Rate Button */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
            Hi, {settings.displayName || 'Cara'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Payday: <span className="font-mono font-semibold">{formatUKDate(payPeriod.payday)}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenRateModal}
          className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-accent text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
        >
          <span className="font-mono text-accent font-bold">
            {settings.currencySymbol}
            {settings.baseHourlyRate.toFixed(2)}/hr
          </span>
          <Edit3 className="w-3.5 h-3.5 text-slate-400" />
        </button>
      </div>

      {/* Pay Period Selector & Payday Info */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700"
            aria-label="Previous pay period"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="text-center">
            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
              {payPeriod.label} Pay Period
            </p>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {formatUKDate(payPeriod.start)} – {formatUKDate(payPeriod.end)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700"
            aria-label="Next pay period"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 divide-x divide-slate-100 dark:divide-slate-800">
          <div>
            <p className="text-[11px] text-slate-500">
              Est. Pay So Far (after ~{periodSummary.taxNiRatePercent}% Tax/NI)
            </p>
            <p className="text-2xl font-mono font-bold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(
                periodSummary.actualEstimatedTakeHome,
                settings.currencySymbol
              )}
            </p>
            <p className="text-[11px] font-mono text-slate-500 leading-tight mt-0.5">
              {formatDurationHM(periodSummary.actualWorkedMinutes)} (
              {formatCurrency(
                periodSummary.actualStandardHourlyPay +
                  periodSummary.actualOvertimePay,
                settings.currencySymbol
              )}
              )
              {periodSummary.actualSleepoverCount > 0
                ? ` + ${periodSummary.actualSleepoverCount} sleep (${formatCurrency(
                    periodSummary.actualSleepoverPay,
                    settings.currencySymbol
                  )})`
                : ''}
            </p>
            <p className="text-[10px] font-mono text-slate-400 mt-0.5">
              Gross{' '}
              {formatCurrency(
                periodSummary.actualGrossEarnings,
                settings.currencySymbol
              )}{' '}
              − Tax/NI{' '}
              {formatCurrency(
                periodSummary.actualEstimatedTaxNi,
                settings.currencySymbol
              )}
            </p>
          </div>
          <div className="pl-3">
            <p className="text-[11px] text-slate-500">
              Est. Total Pay (Period)
            </p>
            <p className="text-2xl font-mono font-bold text-slate-900 dark:text-slate-100">
              {formatCurrency(
                periodSummary.estimatedPeriodTakeHome,
                settings.currencySymbol
              )}
            </p>
            <p className="text-[11px] font-mono text-slate-500 leading-tight mt-0.5">
              {formatDurationHM(periodSummary.scheduledMinutes)} scheduled
            </p>
            <p className="text-[10px] font-mono text-slate-400 mt-0.5">
              Gross{' '}
              {formatCurrency(
                periodSummary.estimatedTotalEarnings,
                settings.currencySymbol
              )}{' '}
              − ~{periodSummary.taxNiRatePercent}%
            </p>
          </div>
        </div>
      </section>

      {/* Hours Summary Strip: Cumulative Worked, Weekly Scheduled, Monthly Scheduled */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5">
          <p className="text-[11px] text-slate-500 truncate">Worked So Far</p>
          <p className="text-sm sm:text-base font-mono font-bold text-emerald-700 dark:text-emerald-400">
            {formatDurationHM(calendarMonthSummary.actualWorkedMinutes)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5">
          <p className="text-[11px] text-slate-500 truncate">This Week Sched.</p>
          <p className="text-sm sm:text-base font-mono font-bold text-slate-900 dark:text-slate-100">
            {formatDurationHM(weeklySummary.scheduledMinutes)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5">
          <p className="text-[11px] text-slate-500 truncate">This Month Sched.</p>
          <p className="text-sm sm:text-base font-mono font-bold text-slate-900 dark:text-slate-100">
            {formatDurationHM(calendarMonthSummary.scheduledMinutes)}
          </p>
        </div>
      </div>

      {/* Legacy Missing End Times */}
      {incompleteSessions.length > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('timesheet')}
          className="w-full p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between text-xs font-semibold text-rose-800 dark:text-rose-200"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            {incompleteSessions.length} worked record missing an end time
          </span>
          <span>Fix now</span>
        </button>
      )}

      {/* Shifts Awaiting Confirmation (Unverified Amber Shifts) */}
      {unverifiedShifts.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-bold text-amber-800 dark:text-amber-300">
            Shifts to Confirm ({unverifiedShifts.length})
          </h2>
          <div className="space-y-2">
            {unverifiedShifts.slice(0, 3).map(renderShiftRow)}
          </div>
        </section>
      )}

      {/* Next Shift */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Next Shift
          </h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onAddShift(todayStr)}
              className="text-xs font-semibold text-accent inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Shift
            </button>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              See Calendar
            </button>
          </div>
        </div>

        {todaysShifts.length > 0 ? (
          <div className="space-y-2">{todaysShifts.map(renderShiftRow)}</div>
        ) : nextUpcomingShift ? (
          renderShiftRow(nextUpcomingShift)
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">No upcoming shifts added yet.</p>
            <button
              type="button"
              onClick={() => onAddShift(todayStr)}
              className="min-h-[38px] px-3 rounded-xl bg-accent text-white text-xs font-semibold"
            >
              + Add Shift
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
