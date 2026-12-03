import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
} from 'lucide-react';
import { useAppStore } from '../context/AppStore';
import {
  addDaysToDateString,
  formatDurationHM,
  formatUKDate,
  getMonthBounds,
  getPayPeriodRange,
  getWeekStartMonday,
  parseLocalDate,
  toLocalDateString,
} from '../utils/dateUtils';
import {
  calculatePeriodEarnings,
  exportTimesheetsToCSV,
  formatCurrency,
  roundMoney,
} from '../utils/payCalculator';

interface EarningsViewProps {
  onOpenRateModal: () => void;
}

export const EarningsView: React.FC<EarningsViewProps> = ({
  onOpenRateModal,
}) => {
  const { shifts, sessions, adjustments, settings } = useAppStore();

  const todayStr = toLocalDateString(new Date());
  const [subTab, setSubTab] = useState<'summary' | 'reports'>('summary');
  const [referenceDate, setReferenceDate] = useState(todayStr);

  const [reportStart, setReportStart] = useState(
    addDaysToDateString(todayStr, -27)
  );
  const [reportEnd, setReportEnd] = useState(todayStr);

  const activePeriod = useMemo(
    () =>
      getPayPeriodRange(
        settings.payPeriodType,
        referenceDate,
        settings.payPeriodAnchorDate,
        settings.customPeriodStart,
        settings.customPeriodEnd,
        settings.payPeriodCutoffDay,
        settings.christmasPayday23
      ),
    [settings, referenceDate]
  );

  const periodSummary = useMemo(
    () =>
      calculatePeriodEarnings(
        activePeriod.start,
        activePeriod.end,
        shifts,
        sessions,
        adjustments,
        settings
      ),
    [activePeriod, shifts, sessions, adjustments, settings]
  );

  const navigatePeriod = (dir: -1 | 1) => {
    const ref = parseLocalDate(referenceDate, '12:00');
    if (
      settings.payPeriodType === 'monthly_cutoff' ||
      settings.payPeriodType === 'calendar_month'
    ) {
      setReferenceDate(
        toLocalDateString(new Date(ref.getFullYear(), ref.getMonth() + dir, 15, 12))
      );
    } else if (settings.payPeriodType === 'weekly') {
      setReferenceDate(addDaysToDateString(referenceDate, dir * 7));
    } else if (settings.payPeriodType === 'fortnightly') {
      setReferenceDate(addDaysToDateString(referenceDate, dir * 14));
    } else {
      setReferenceDate(addDaysToDateString(referenceDate, dir * 30));
    }
  };

  const reportSummary = useMemo(
    () =>
      calculatePeriodEarnings(
        reportStart,
        reportEnd,
        shifts,
        sessions,
        adjustments,
        settings
      ),
    [reportStart, reportEnd, shifts, sessions, adjustments, settings]
  );

  const weeklyStats = useMemo(() => {
    const weeks: {
      weekStart: string;
      label: string;
      actualHours: number;
      actualPay: number;
    }[] = [];

    let cursor = getWeekStartMonday(reportStart);
    let guard = 0;
    while (cursor <= reportEnd && guard < 16) {
      const wEnd = addDaysToDateString(cursor, 6);
      const res = calculatePeriodEarnings(
        cursor,
        wEnd,
        shifts,
        sessions,
        adjustments,
        settings
      );
      weeks.push({
        weekStart: cursor,
        label: formatUKDate(cursor).slice(0, 5),
        actualHours: Number((res.actualWorkedMinutes / 60).toFixed(1)),
        actualPay: res.actualGrossEarnings,
      });
      cursor = addDaysToDateString(cursor, 7);
      guard++;
    }
    return weeks;
  }, [reportStart, reportEnd, shifts, sessions, adjustments, settings]);

  const sixMonthComparison = useMemo(() => {
    const base = parseLocalDate(referenceDate, '12:00');
    return Array.from({ length: 6 }, (_, idx) => {
      const i = 5 - idx;
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1, 12);
      const bounds = getMonthBounds(d.getFullYear(), d.getMonth());
      const res = calculatePeriodEarnings(
        bounds.start,
        bounds.end,
        shifts,
        sessions,
        adjustments,
        settings
      );
      return {
        label: d.toLocaleDateString('en-GB', { month: 'short' }),
        actualPay: res.actualGrossEarnings,
      };
    });
  }, [referenceDate, shifts, sessions, adjustments, settings]);

  const maxWeeklyPay = Math.max(1, ...weeklyStats.map((w) => w.actualPay));
  const maxMonthlyPay = Math.max(
    1,
    ...sixMonthComparison.map((m) => m.actualPay)
  );

  const avgHoursPerWeek =
    weeklyStats.length > 0
      ? (
          weeklyStats.reduce((s, w) => s + w.actualHours, 0) / weeklyStats.length
        ).toFixed(1)
      : '0.0';

  const avgEarningsPerSession =
    reportSummary.completedSessionsCount > 0
      ? roundMoney(
          reportSummary.actualGrossEarnings / reportSummary.completedSessionsCount
        )
      : 0;

  const hoursVarianceMins =
    reportSummary.actualWorkedMinutes - reportSummary.scheduledMinutes;

  const handleExportCSV = () => {
    const csv = exportTimesheetsToCSV(sessions, shifts, settings);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shifts-${activePeriod.start}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => setSubTab('summary')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold ${
              subTab === 'summary'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Pay Summary
          </button>
          <button
            type="button"
            onClick={() => setSubTab('reports')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold ${
              subTab === 'reports'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Reports
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenRateModal}
            className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono font-semibold text-accent flex items-center gap-1"
          >
            {settings.currencySymbol}
            {settings.baseHourlyRate.toFixed(2)}/hr
            <Edit3 className="w-3 h-3 text-slate-400" />
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {subTab === 'summary' && (
        <div className="space-y-3.5">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => navigatePeriod(-1)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700"
                aria-label="Previous pay period"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="text-center">
                <p className="text-xs font-bold">{activePeriod.label} Pay</p>
                <p className="text-[11px] font-mono text-slate-500">
                  Hours: {formatUKDate(activePeriod.start)} –{' '}
                  {formatUKDate(activePeriod.end)}
                </p>
                <p className="text-[11px] font-mono text-accent font-semibold">
                  Payday: {formatUKDate(activePeriod.payday)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigatePeriod(1)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700"
                aria-label="Next pay period"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 py-2.5 border-y border-slate-100 dark:border-slate-800 divide-x divide-slate-100 dark:divide-slate-800">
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
                <p className="text-[11px] font-mono text-slate-400">
                  Gross{' '}
                  {formatCurrency(
                    periodSummary.actualGrossEarnings,
                    settings.currencySymbol
                  )}
                </p>
              </div>
              <div className="pl-3">
                <p className="text-[11px] text-slate-500">
                  Est. Period Total (after ~{periodSummary.taxNiRatePercent}%)
                </p>
                <p className="text-2xl font-mono font-bold">
                  {formatCurrency(
                    periodSummary.estimatedPeriodTakeHome,
                    settings.currencySymbol
                  )}
                </p>
                <p className="text-[11px] font-mono text-slate-400">
                  Gross{' '}
                  {formatCurrency(
                    periodSummary.estimatedTotalEarnings,
                    settings.currencySymbol
                  )}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="py-2 flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Hours worked ({periodSummary.actualStandardHours.toFixed(2)}h
                  completed)
                </span>
                <span className="font-mono font-semibold">
                  {formatCurrency(
                    periodSummary.actualStandardHourlyPay,
                    settings.currencySymbol
                  )}
                </span>
              </div>
              {settings.overtimeEnabled && (
                <div className="py-2 flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">
                    Overtime ({periodSummary.actualOvertimeHours.toFixed(2)}h)
                  </span>
                  <span className="font-mono font-semibold">
                    {formatCurrency(
                      periodSummary.actualOvertimePay,
                      settings.currencySymbol
                    )}
                  </span>
                </div>
              )}
              <div className="py-2 flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Sleepover fees ({periodSummary.actualSleepoverCount} completed)
                </span>
                <span className="font-mono font-semibold">
                  {formatCurrency(
                    periodSummary.actualSleepoverPay,
                    settings.currencySymbol
                  )}
                </span>
              </div>
              <div className="py-2 flex justify-between font-medium">
                <span className="text-slate-700 dark:text-slate-300">
                  Gross Pay (before deductions)
                </span>
                <span className="font-mono font-semibold">
                  {formatCurrency(
                    periodSummary.actualGrossEarnings,
                    settings.currencySymbol
                  )}
                </span>
              </div>
              <div className="py-2 flex justify-between text-rose-600 dark:text-rose-400">
                <span>
                  Est. PAYE Tax &amp; NI (~{periodSummary.taxNiRatePercent}%)
                </span>
                <span className="font-mono font-semibold">
                  −
                  {formatCurrency(
                    periodSummary.actualEstimatedTaxNi,
                    settings.currencySymbol
                  )}
                </span>
              </div>
              <div className="pt-2.5 flex justify-between text-sm font-bold text-emerald-700 dark:text-emerald-400">
                <span>Estimated Take-Home Pay</span>
                <span className="font-mono">
                  {formatCurrency(
                    periodSummary.actualEstimatedTakeHome,
                    settings.currencySymbol
                  )}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      {subTab === 'reports' && (
        <div className="space-y-3.5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold">Date Range</span>
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={reportStart}
                onChange={(e) => setReportStart(e.target.value)}
                className="min-h-[36px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
              <span>–</span>
              <input
                type="date"
                value={reportEnd}
                min={reportStart}
                onChange={(e) => setReportEnd(e.target.value)}
                className="min-h-[36px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
              <p className="text-[11px] text-slate-500">Avg Hrs / Wk</p>
              <p className="text-lg font-mono font-bold">{avgHoursPerWeek}h</p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
              <p className="text-[11px] text-slate-500">Avg / Shift</p>
              <p className="text-lg font-mono font-bold">
                {formatCurrency(avgEarningsPerSession, settings.currencySymbol)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
              <p className="text-[11px] text-slate-500">Sleepovers</p>
              <p className="text-lg font-mono font-bold">
                {reportSummary.actualSleepoverCount}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
              <p className="text-[11px] text-slate-500">Worked vs Sched.</p>
              <p className="text-lg font-mono font-bold">
                {hoursVarianceMins >= 0 ? '+' : '-'}
                {formatDurationHM(Math.abs(hoursVarianceMins))}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5">
              <h3 className="text-xs font-bold">Weekly Pay</h3>
              <div className="space-y-2">
                {weeklyStats.map((w) => (
                  <div key={w.weekStart} className="space-y-1 text-xs">
                    <div className="flex justify-between font-mono text-slate-600 dark:text-slate-300">
                      <span>w/c {w.label}</span>
                      <span>
                        {w.actualHours}h ·{' '}
                        {formatCurrency(w.actualPay, settings.currencySymbol)}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-accent rounded-full"
                        style={{
                          width: `${Math.min(
                            100,
                            (w.actualPay / maxWeeklyPay) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5">
              <h3 className="text-xs font-bold">6-Month Comparison</h3>
              <div className="grid grid-cols-6 gap-2 items-end h-28 pt-2">
                {sixMonthComparison.map((m) => (
                  <div
                    key={m.label}
                    className="flex flex-col items-center gap-1 h-full justify-end"
                  >
                    <div className="w-full flex-1 bg-slate-100 dark:bg-slate-800 rounded-md flex items-end overflow-hidden">
                      <div
                        className="w-full bg-accent rounded-t-md"
                        style={{
                          height: `${Math.max(
                            6,
                            (m.actualPay / maxMonthlyPay) * 100
                          )}%`,
                        }}
                      />
                    </div>
                    <span className="text-[10px] font-medium text-slate-500">
                      {m.label}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
