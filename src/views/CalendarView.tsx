import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Moon,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useAppStore } from '../context/AppStore';
import { Shift, ShiftVisualState } from '../types/shift';
import {
  addDaysToDateString,
  formatDurationHM,
  formatMonthYear,
  formatUKDate,
  formatUKShortDate,
  getMonthBounds,
  getMonthCalendarGrid,
  getWeekBounds,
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

interface CalendarViewProps {
  onAddShift: (date?: string) => void;
  onEditShift: (shift: Shift) => void;
  onSelectShift: (shiftId: string) => void;
}

type CalendarMode = 'month' | 'week' | 'list';

interface CalendarOccurrence {
  shift: Shift;
  visualState: ShiftVisualState;
  isOvernightContinuation: boolean;
  displayLabel: string;
  timeText: string;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  onAddShift,
  onEditShift,
  onSelectShift,
}) => {
  const {
    shifts,
    sessions,
    adjustments,
    settings,
    confirmShiftCompleted,
    unconfirmShift,
    deleteShift,
  } = useAppStore();

  const now = new Date();
  const todayStr = toLocalDateString(now);
  const nowTimeStr = toLocalTimeString(now);

  const [mode, setMode] = useState<CalendarMode>('month');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [popupDate, setPopupDate] = useState<string | null>(null);

  const [showFilters, setShowFilters] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [stateFilter, setStateFilter] = useState<'all' | ShiftVisualState>('all');

  const filteredShifts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shifts.filter((sh) => {
      const vState = getShiftVisualState(sh, todayStr, nowTimeStr);
      if (stateFilter !== 'all' && vState !== stateFilter) return false;
      if (q) {
        const hay = `${sh.title} ${sh.workplace || ''} ${sh.notes
          .map((n) => n.text)
          .join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [shifts, searchQuery, stateFilter, todayStr, nowTimeStr]);

  const occurrencesByDate = useMemo(() => {
    const map = new Map<string, CalendarOccurrence[]>();
    const addOcc = (dateKey: string, occ: CalendarOccurrence) => {
      const list = map.get(dateKey) || [];
      if (!list.some((item) => item.shift.id === occ.shift.id)) {
        list.push(occ);
        map.set(dateKey, list);
      }
    };

    for (const sh of filteredShifts) {
      const visualState = getShiftVisualState(sh, todayStr, nowTimeStr);
      const primaryTime = sh.periods
        .map((p) => `${p.startTime}–${p.endTime}`)
        .join(' & ');

      addOcc(sh.date, {
        shift: sh,
        visualState,
        isOvernightContinuation: false,
        displayLabel: sh.title,
        timeText: primaryTime,
      });

      for (const p of sh.periods) {
        if (p.endDate > p.startDate) {
          let cursor = addDaysToDateString(p.startDate, 1);
          let guard = 0;
          while (cursor <= p.endDate && guard < 14) {
            if (cursor !== sh.date) {
              addOcc(cursor, {
                shift: sh,
                visualState,
                isOvernightContinuation: true,
                displayLabel: `${sh.title} (cont.)`,
                timeText: `Ends ${p.endTime}`,
              });
            }
            cursor = addDaysToDateString(cursor, 1);
            guard++;
          }
        }
        if (p.startDate !== sh.date) {
          addOcc(p.startDate, {
            shift: sh,
            visualState,
            isOvernightContinuation: false,
            displayLabel: sh.title,
            timeText: `${p.startTime}–${p.endTime}`,
          });
        }
      }
    }
    return map;
  }, [filteredShifts, todayStr, nowTimeStr]);

  const monthGrid = useMemo(() => getMonthCalendarGrid(year, month), [year, month]);
  const monthBounds = useMemo(() => getMonthBounds(year, month), [year, month]);
  const weekBounds = useMemo(() => getWeekBounds(selectedDate), [selectedDate]);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToDateString(weekBounds.start, i)),
    [weekBounds.start]
  );

  const monthTotals = useMemo(
    () =>
      calculatePeriodEarnings(
        monthBounds.start,
        monthBounds.end,
        shifts,
        sessions,
        adjustments,
        settings
      ),
    [monthBounds, shifts, sessions, adjustments, settings]
  );

  const weekTotals = useMemo(
    () =>
      calculatePeriodEarnings(
        weekBounds.start,
        weekBounds.end,
        shifts,
        sessions,
        adjustments,
        settings
      ),
    [weekBounds, shifts, sessions, adjustments, settings]
  );

  const listShifts = useMemo(() => {
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
    return filteredShifts
      .filter((s) => s.date.startsWith(prefix))
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          (a.periods[0]?.startTime || '').localeCompare(
            b.periods[0]?.startTime || ''
          )
      );
  }, [filteredShifts, year, month]);

  const popupOccurrences = popupDate ? occurrencesByDate.get(popupDate) || [] : [];

  const navigatePrev = () => {
    if (mode === 'week') {
      const next = addDaysToDateString(selectedDate, -7);
      setSelectedDate(next);
      const d = new Date(next + 'T12:00:00');
      setYear(d.getFullYear());
      setMonth(d.getMonth());
    } else {
      const d = new Date(year, month - 1, 1);
      setYear(d.getFullYear());
      setMonth(d.getMonth());
    }
  };

  const navigateNext = () => {
    if (mode === 'week') {
      const next = addDaysToDateString(selectedDate, 7);
      setSelectedDate(next);
      const d = new Date(next + 'T12:00:00');
      setYear(d.getFullYear());
      setMonth(d.getMonth());
    } else {
      const d = new Date(year, month + 1, 1);
      setYear(d.getFullYear());
      setMonth(d.getMonth());
    }
  };

  const jumpToToday = () => {
    const d = new Date();
    setYear(d.getFullYear());
    setMonth(d.getMonth());
    setSelectedDate(todayStr);
  };

  const weekHeaders = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  return (
    <div className="space-y-3">
      {/* Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={navigatePrev}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            aria-label="Previous"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2 text-xs sm:text-sm font-bold whitespace-nowrap">
            {mode === 'week'
              ? `${formatUKDate(weekDays[0]).slice(0, 5)}–${formatUKDate(
                  weekDays[6]
                ).slice(0, 5)}`
              : formatMonthYear(year, month)}
          </span>
          <button
            type="button"
            onClick={navigateNext}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            aria-label="Next"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={jumpToToday}
            className="min-h-[38px] px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold"
          >
            Today
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex items-center p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-xl">
            {(['month', 'week', 'list'] as CalendarMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold capitalize ${
                  mode === m
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-label="Filter shifts"
            className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border ${
              showFilters || searchQuery || stateFilter !== 'all'
                ? 'border-accent bg-accent-soft text-accent'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Weekly / Monthly Totals + Colour Legend */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 font-mono">
          <span>
            {mode === 'week' ? 'Week' : 'Month'} Scheduled:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {formatDurationHM(
                mode === 'week'
                  ? weekTotals.scheduledMinutes
                  : monthTotals.scheduledMinutes
              )}
            </strong>
          </span>
          <span>
            Done:{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {formatDurationHM(
                mode === 'week'
                  ? weekTotals.actualWorkedMinutes
                  : monthTotals.actualWorkedMinutes
              )}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-sky-500" />
            Scheduled
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Done
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            Confirm?
          </span>
          <span className="inline-flex items-center gap-1">
            <Moon className="w-3 h-3 text-violet-600 dark:text-violet-400" />
            Sleep
          </span>
        </div>
      </div>

      {/* Collapsible Filter */}
      {showFilters && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search shifts..."
              className="w-full min-h-[38px] pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            />
          </div>
          <select
            value={stateFilter}
            onChange={(e) =>
              setStateFilter(e.target.value as 'all' | ShiftVisualState)
            }
            className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="scheduled">Scheduled (Blue)</option>
            <option value="completed">Done (Green)</option>
            <option value="unverified">Needs Confirming (Amber)</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      )}

      {/* MONTH VIEW (Clean grid — clicking any date opens the Shift Popup) */}
      {mode === 'month' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            {weekHeaders.map((day, idx) => (
              <div
                key={idx}
                className="py-2 text-center text-[11px] font-semibold text-slate-500"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
            {monthGrid.map((dateStr) => {
              const dObj = new Date(dateStr + 'T12:00:00');
              const inCurrentMonth = dObj.getMonth() === month;
              const isToday = dateStr === todayStr;
              const isSelected = dateStr === selectedDate;
              const occs = occurrencesByDate.get(dateStr) || [];

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => {
                    setSelectedDate(dateStr);
                    setPopupDate(dateStr);
                  }}
                  className={`min-h-[52px] sm:min-h-[82px] p-1 sm:p-1.5 text-left flex flex-col justify-between transition-colors ${
                    isSelected
                      ? 'bg-accent-soft ring-2 ring-inset ring-[var(--accent-border)]'
                      : inCurrentMonth
                      ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      : 'bg-slate-50/60 dark:bg-slate-950/50 text-slate-400 dark:text-slate-600'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-semibold mx-auto sm:mx-0 ${
                      isToday
                        ? 'bg-accent text-white'
                        : inCurrentMonth
                        ? 'text-slate-800 dark:text-slate-200'
                        : 'text-slate-400 dark:text-slate-600'
                    }`}
                  >
                    {dObj.getDate()}
                  </span>

                  {occs.length > 0 && (
                    <div className="flex items-center justify-center gap-1 sm:hidden pb-0.5">
                      {occs.slice(0, 3).map((occ) =>
                        occ.shift.isSleepover ? (
                          <span
                            key={occ.shift.id}
                            className="inline-flex items-center gap-0.5"
                            title="Sleepover shift"
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                VISUAL_STATE_STYLES[occ.visualState].dot
                              }`}
                            />
                            <Moon className="w-2.5 h-2.5 text-violet-600 dark:text-violet-400" />
                          </span>
                        ) : (
                          <span
                            key={occ.shift.id}
                            className={`w-2 h-2 rounded-full ${
                              VISUAL_STATE_STYLES[occ.visualState].dot
                            }`}
                          />
                        )
                      )}
                    </div>
                  )}

                  <div className="hidden sm:block space-y-0.5 w-full overflow-hidden">
                    {occs.slice(0, 2).map((occ) => (
                      <div
                        key={occ.shift.id}
                        className={`px-1.5 py-0.5 rounded text-[10px] truncate border flex items-center gap-1 ${
                          VISUAL_STATE_STYLES[occ.visualState].chip
                        }`}
                      >
                        {occ.shift.isSleepover && (
                          <Moon className="w-2.5 h-2.5 text-violet-600 dark:text-violet-300 shrink-0" />
                        )}
                        <span className="truncate">
                          {occ.isOvernightContinuation ? '↳ ' : ''}
                          {occ.displayLabel}
                        </span>
                      </div>
                    ))}
                    {occs.length > 2 && (
                      <p className="text-[10px] text-slate-400 pl-0.5">
                        +{occs.length - 2}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* WEEK VIEW */}
      {mode === 'week' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
          {weekDays.map((dayStr) => {
            const occs = occurrencesByDate.get(dayStr) || [];
            const isToday = dayStr === todayStr;
            return (
              <div key={dayStr} className="p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <span
                      className={`text-xs font-bold ${
                        isToday ? 'text-accent' : ''
                      }`}
                    >
                      {formatUKShortDate(dayStr)}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 ml-2">
                      {formatUKDate(dayStr)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddShift(dayStr)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  >
                    + Add
                  </button>
                </div>

                {occs.length > 0 && (
                  <div className="space-y-1.5">
                    {occs.map((occ) => {
                      const st = VISUAL_STATE_STYLES[occ.visualState];
                      return (
                        <div
                          key={occ.shift.id}
                          className={`px-3 py-2 rounded-xl border ${st.chip} flex items-center justify-between gap-2`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectShift(occ.shift.id)}
                            className="min-w-0 flex-1 text-left text-xs flex items-center flex-wrap gap-1.5"
                          >
                            {occ.shift.isSleepover && (
                              <Moon
                                className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300 shrink-0"
                                aria-label="Sleepover shift"
                              />
                            )}
                            <span className="font-bold">{occ.displayLabel}</span>
                            <span className="font-mono">{occ.timeText}</span>
                            <span className="opacity-80">· {st.label}</span>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            {occ.shift.status !== 'completed' && (
                              <button
                                type="button"
                                onClick={() => confirmShiftCompleted(occ.shift.id)}
                                className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
                              >
                                Done
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onEditShift(occ.shift)}
                              className="p-1.5 rounded bg-white/80 dark:bg-slate-900/80"
                              aria-label="Edit shift"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteShift(occ.shift.id)}
                              className="p-1.5 rounded bg-white/80 dark:bg-slate-900/80 text-rose-600"
                              aria-label="Delete shift"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* LIST VIEW */}
      {mode === 'list' && (
        <div className="space-y-2">
          {listShifts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-2">
              <p className="text-xs text-slate-500">
                No shifts in {formatMonthYear(year, month)}.
              </p>
              <button
                type="button"
                onClick={() => onAddShift(selectedDate)}
                className="min-h-[40px] px-4 rounded-xl bg-accent text-white text-xs font-semibold"
              >
                + Add Shift
              </button>
            </div>
          ) : (
            listShifts.map((sh) => {
              const vState = getShiftVisualState(sh, todayStr, nowTimeStr);
              const st = VISUAL_STATE_STYLES[vState];
              const totals = getShiftScheduledTotals(
                sh,
                settings.autoDeductBreaks
              );
              const est = calculateShiftScheduledEstimate(sh, settings);
              return (
                <div
                  key={sh.id}
                  className={`bg-white dark:bg-slate-900 border rounded-2xl p-3.5 space-y-2 ${st.surface}`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectShift(sh.id)}
                    className="w-full flex items-start justify-between gap-2 text-left"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px]">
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
                        <span className="font-mono text-slate-500">
                          · {formatUKShortDate(sh.date)} ({formatUKDate(sh.date)})
                        </span>
                      </div>
                      <p className="text-sm font-bold mt-0.5">{sh.title}</p>
                      <p className="text-xs font-mono text-slate-500">
                        {sh.periods
                          .map((p) => `${p.startTime}–${p.endTime}`)
                          .join(' & ')}{' '}
                        ·{' '}
                        {est.sleepoverReplacedMinutes > 0
                          ? `${formatDurationHM(
                              est.payableMinutes
                            )} paid (+${formatDurationHM(
                              est.sleepoverReplacedMinutes
                            )} sleep)`
                          : formatDurationHM(totals.payableMinutes)}
                      </p>
                    </div>
                    <span className="text-sm font-mono font-bold">
                      {formatCurrency(est.totalEstimate, settings.currencySymbol)}
                    </span>
                  </button>

                  <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                    {sh.status !== 'completed' && sh.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => confirmShiftCompleted(sh.id)}
                        className="flex-1 min-h-[36px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1"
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
            })
          )}
        </div>
      )}
      {/* Day Shift Popup Modal when clicking a calendar date */}
      {popupDate && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPopupDate(null)}
        >
          <div
            className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden pt-3 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-[11px] font-semibold text-accent">
                  {popupDate === todayStr
                    ? 'Today'
                    : formatUKShortDate(popupDate)}
                </p>
                <h2 className="text-base font-bold font-mono">
                  {formatUKDate(popupDate)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPopupDate(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {popupOccurrences.length === 0 ? (
                <div className="py-4 text-center space-y-3">
                  <p className="text-sm text-slate-500">
                    No shift scheduled or worked on {formatUKDate(popupDate)}.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const d = popupDate;
                      setPopupDate(null);
                      onAddShift(d);
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-accent text-white text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    Add Shift
                  </button>
                </div>
              ) : (
                popupOccurrences.map((occ) => {
                  const st = VISUAL_STATE_STYLES[occ.visualState];
                  const totals = getShiftScheduledTotals(
                    occ.shift,
                    settings.autoDeductBreaks
                  );
                  const est = calculateShiftScheduledEstimate(
                    occ.shift,
                    settings
                  );
                  return (
                    <div
                      key={occ.shift.id}
                      className={`p-3.5 rounded-xl border ${st.surface} space-y-2.5`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPopupDate(null);
                          onSelectShift(occ.shift.id);
                        }}
                        className="w-full flex items-start justify-between gap-2 text-left"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                            <span className={`font-bold ${st.text}`}>
                              {st.label}
                            </span>
                            {occ.shift.isSleepover && (
                              <span
                                className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-300"
                                title="Sleepover shift"
                              >
                                · <Moon className="w-3.5 h-3.5" aria-label="Sleepover shift" /> Sleepover
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                            {occ.displayLabel}
                          </p>
                          <p className="text-xs font-mono text-slate-500">
                            {occ.timeText} ·{' '}
                            {est.sleepoverReplacedMinutes > 0
                              ? `${formatDurationHM(
                                  est.payableMinutes
                                )} paid (+${formatDurationHM(
                                  est.sleepoverReplacedMinutes
                                )} sleep)`
                              : formatDurationHM(totals.payableMinutes)}
                          </p>
                          {occ.shift.workplace && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {occ.shift.workplace}
                            </p>
                          )}
                        </div>
                        <span className="text-sm font-mono font-bold shrink-0">
                          {formatCurrency(
                            est.totalEstimate,
                            settings.currencySymbol
                          )}
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                        {occ.shift.status !== 'completed' &&
                        occ.shift.status !== 'cancelled' ? (
                          <button
                            type="button"
                            onClick={() => confirmShiftCompleted(occ.shift.id)}
                            className="flex-1 min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Confirm Done
                          </button>
                        ) : occ.shift.status === 'completed' ? (
                          <button
                            type="button"
                            onClick={() => unconfirmShift(occ.shift.id)}
                            className="min-h-[38px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Not Done
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => {
                            setPopupDate(null);
                            onEditShift(occ.shift);
                          }}
                          className="min-h-[38px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => deleteShift(occ.shift.id)}
                          className="min-h-[38px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 text-rose-600 text-xs font-semibold flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {popupOccurrences.length > 0 && (
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const d = popupDate;
                    setPopupDate(null);
                    onAddShift(d);
                  }}
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-accent text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Add Another Shift
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
