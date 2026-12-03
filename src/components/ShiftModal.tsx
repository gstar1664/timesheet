import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Moon, Plus, Trash2, X } from 'lucide-react';
import { useAppStore } from '../context/AppStore';
import { createId } from '../db/indexedDb';
import {
  Shift,
  ShiftPeriod,
  ShiftStatus,
  ShiftType,
  SleepoverPayMode,
} from '../types/shift';
import {
  addDaysToDateString,
  formatDurationHM,
  formatUKDate,
  resolveOvernightEndDate,
  toLocalDateString,
} from '../utils/dateUtils';
import {
  calculateShiftScheduledEstimate,
  detectShiftConflicts,
  formatCurrency,
  getPeriodGrossMinutes,
  getPeriodPayableMinutes,
  resolveSleepoverMode,
} from '../utils/payCalculator';
import { SHIFT_TYPE_META } from '../utils/shiftStyles';

interface ShiftModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDate?: string;
  editingShift?: Shift | null;
  onSaved?: (shift: Shift) => void;
}

export const ShiftModal: React.FC<ShiftModalProps> = ({
  isOpen,
  onClose,
  initialDate,
  editingShift,
  onSaved,
}) => {
  const { shifts, settings, addShift, updateShift, deleteShift } =
    useAppStore();

  const defaultDate = initialDate || toLocalDateString(new Date());

  const [date, setDate] = useState(defaultDate);
  const [title, setTitle] = useState('Work Shift');
  const [shiftType, setShiftType] = useState<ShiftType>('day');
  const [workplace, setWorkplace] = useState(settings.defaultWorkplace || '');
  const [status, setStatus] = useState<ShiftStatus>('scheduled');
  const [periods, setPeriods] = useState<ShiftPeriod[]>([]);
  const [isSleepover, setIsSleepover] = useState(false);
  const [sleepoverPayAmount, setSleepoverPayAmount] = useState(
    settings.sleepoverFixedRate.toFixed(2)
  );
  const [sleepoverPayMode, setSleepoverPayMode] = useState<SleepoverPayMode>(
    settings.sleepoverPayMode
  );
  const [sleepoverReplacedHours, setSleepoverReplacedHours] = useState(
    String(settings.sleepoverReplacedHours || 9)
  );
  const [adjustmentAmount, setAdjustmentAmount] = useState('0');
  const [initialNote, setInitialNote] = useState('');
  const [initialNoteIsReminder, setInitialNoteIsReminder] = useState(false);
  const [overrideConflict, setOverrideConflict] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setOverrideConflict(false);
    if (editingShift) {
      setDate(editingShift.date);
      setTitle(editingShift.title);
      setShiftType(editingShift.shiftType);
      setWorkplace(editingShift.workplace || '');
      setStatus(editingShift.status);
      setPeriods(editingShift.periods.map((p) => ({ ...p })));
      setIsSleepover(editingShift.isSleepover);
      setSleepoverPayAmount(
        (editingShift.sleepoverPayAmount ?? settings.sleepoverFixedRate).toFixed(2)
      );
      setSleepoverPayMode(
        resolveSleepoverMode(
          editingShift.sleepoverPayMode,
          editingShift.sleepoverIncludesWorkingHours,
          settings.sleepoverPayMode
        )
      );
      setSleepoverReplacedHours(
        String(
          editingShift.sleepoverReplacedHours ??
            settings.sleepoverReplacedHours ??
            9
        )
      );
      setAdjustmentAmount((editingShift.adjustmentAmount || 0).toString());
      setInitialNote('');
      setInitialNoteIsReminder(false);
    } else {
      const d = initialDate || toLocalDateString(new Date());
      setDate(d);
      setTitle('Work Shift');
      setShiftType('day');
      setWorkplace(settings.defaultWorkplace || '');
      setStatus('scheduled');
      setPeriods([
        {
          id: createId('per'),
          startDate: d,
          startTime: '08:00',
          endDate: d,
          endTime: '16:00',
          breakMinutes: 0,
        },
      ]);
      setIsSleepover(false);
      setSleepoverPayAmount(settings.sleepoverFixedRate.toFixed(2));
      setSleepoverPayMode(settings.sleepoverPayMode);
      setSleepoverReplacedHours(String(settings.sleepoverReplacedHours || 9));
      setAdjustmentAmount('0');
      setInitialNote('');
      setInitialNoteIsReminder(false);
    }
  }, [isOpen, editingShift, initialDate, settings]);

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) return;
    const oldDate = date;
    setDate(nextDate);
    if (oldDate && periods.length > 0) {
      const diff = Math.round(
        (new Date(nextDate + 'T12:00:00').getTime() -
          new Date(oldDate + 'T12:00:00').getTime()) /
          86400000
      );
      setPeriods((prev) =>
        prev.map((p) => ({
          ...p,
          startDate: addDaysToDateString(p.startDate, diff),
          endDate: addDaysToDateString(p.endDate, diff),
        }))
      );
    }
  };

  const updatePeriodField = (
    periodId: string,
    field: keyof ShiftPeriod,
    value: string | number
  ) => {
    setPeriods((prev) =>
      prev.map((p) => {
        if (p.id !== periodId) return p;
        const next = { ...p, [field]: value };
        if (field === 'startTime' || field === 'endTime' || field === 'startDate') {
          next.endDate = resolveOvernightEndDate(
            next.startDate,
            next.startTime,
            next.endTime
          );
        }
        return next;
      })
    );
  };

  const addSplitPeriod = () => {
    const last = periods[periods.length - 1];
    const startT = last ? '16:00' : '08:00';
    const endT = last ? '20:00' : '12:00';
    setPeriods((prev) => [
      ...prev,
      {
        id: createId('per'),
        startDate: date,
        startTime: startT,
        endDate: resolveOvernightEndDate(date, startT, endT),
        endTime: endT,
        breakMinutes: 0,
      },
    ]);
    if (shiftType === 'day') {
      setShiftType('split');
    }
  };

  const removePeriod = (periodId: string) => {
    if (periods.length <= 1) return;
    setPeriods((prev) => prev.filter((p) => p.id !== periodId));
  };

  const conflictingShifts = useMemo(() => {
    if (!isOpen || status === 'cancelled') return [];
    return detectShiftConflicts(periods, shifts, editingShift?.id);
  }, [isOpen, periods, shifts, editingShift?.id, status]);

  const parsedReplacedHours = Math.max(
    0,
    parseFloat(sleepoverReplacedHours) || 0
  );

  const previewShift: Shift = {
    id: editingShift?.id || 'preview',
    date,
    title: title.trim() || 'Shift',
    shiftType,
    workplace: workplace.trim(),
    periods,
    isSleepover,
    sleepoverPayAmount: isSleepover ? parseFloat(sleepoverPayAmount) || 0 : 0,
    sleepoverIncludesWorkingHours: sleepoverPayMode === 'hourly_plus_fee',
    sleepoverPayMode,
    sleepoverReplacedHours: parsedReplacedHours,
    status,
    notes: editingShift?.notes || [],
    appliedRates: editingShift?.appliedRates,
    adjustmentAmount: parseFloat(adjustmentAmount) || 0,
    createdAt: '',
    updatedAt: '',
  };

  const estimate = calculateShiftScheduledEstimate(previewShift, settings);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (conflictingShifts.length > 0 && !overrideConflict) {
      setOverrideConflict(true);
      return;
    }

    const now = new Date().toISOString();
    const trimmedTitle = title.trim() || SHIFT_TYPE_META[shiftType].label;
    const sleepPay = isSleepover ? Math.max(0, parseFloat(sleepoverPayAmount) || 0) : 0;
    const adj = parseFloat(adjustmentAmount) || 0;

    if (editingShift) {
      const nextNotes = initialNote.trim()
        ? [
            ...editingShift.notes,
            {
              id: createId('note'),
              text: initialNote.trim(),
              isReminder: initialNoteIsReminder,
              completed: false,
              createdAt: now,
              updatedAt: now,
            },
          ]
        : editingShift.notes;

      const updated: Shift = {
        ...editingShift,
        date,
        title: trimmedTitle,
        shiftType,
        workplace: workplace.trim() || undefined,
        periods,
        isSleepover,
        sleepoverPayAmount: sleepPay,
        sleepoverIncludesWorkingHours: sleepoverPayMode === 'hourly_plus_fee',
        sleepoverPayMode,
        sleepoverReplacedHours: parsedReplacedHours,
        status,
        notes: nextNotes,
        adjustmentAmount: adj,
      };
      updateShift(updated);
      onSaved?.(updated);
      onClose();
    } else {
      const created = addShift({
        date,
        title: trimmedTitle,
        shiftType,
        workplace: workplace.trim() || undefined,
        periods,
        isSleepover,
        sleepoverPayAmount: sleepPay,
        sleepoverIncludesWorkingHours: sleepoverPayMode === 'hourly_plus_fee',
        sleepoverPayMode,
        sleepoverReplacedHours: parsedReplacedHours,
        status,
        notes: initialNote.trim()
          ? [
              {
                id: createId('note'),
                text: initialNote.trim(),
                isReminder: initialNoteIsReminder,
                completed: false,
                createdAt: now,
                updatedAt: now,
              },
            ]
          : [],
        adjustmentAmount: adj,
      });
      onSaved?.(created);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shift-modal-title"
    >
      <div className="w-full max-w-xl max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 dark:border-slate-800">
          <h2
            id="shift-modal-title"
            className="text-base font-bold text-slate-900 dark:text-slate-100"
          >
            {editingShift ? 'Edit Shift' : 'Add Shift'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Basic Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Shift Name
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g. Day Shift"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Date ({formatUKDate(date)})
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                required
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ShiftStatus)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="scheduled">Scheduled (Upcoming / Waiting)</option>
                <option value="completed">Done (Confirmed Worked)</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Place of Work (optional)
              </label>
              <input
                type="text"
                value={workplace}
                onChange={(e) => setWorkplace(e.target.value)}
                placeholder="e.g. Oakwood House"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          {/* Shift Times (Supports Split & Overnight Shifts) */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Shift Times
              </span>
              <button
                type="button"
                onClick={addSplitPeriod}
                className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-accent flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Split Time
              </button>
            </div>

            {periods.map((period, idx) => {
              const gross = getPeriodGrossMinutes(period);
              const payable = getPeriodPayableMinutes(
                period,
                settings.autoDeductBreaks
              );
              const isOvernight = period.endDate > period.startDate;
              return (
                <div
                  key={period.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {periods.length > 1 ? `Part ${idx + 1}` : 'Hours'}
                      {isOvernight ? ' · Overnight (next day)' : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono">
                        {formatDurationHM(payable)} paid (total{' '}
                        {formatDurationHM(gross)})
                      </span>
                      {periods.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removePeriod(period.id)}
                          className="p-1 text-rose-600"
                          aria-label="Remove split period"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={period.startDate}
                        onChange={(e) =>
                          updatePeriodField(period.id, 'startDate', e.target.value)
                        }
                        required
                        className="w-full min-h-[40px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">
                        Start Time
                      </label>
                      <input
                        type="time"
                        value={period.startTime}
                        onChange={(e) =>
                          updatePeriodField(period.id, 'startTime', e.target.value)
                        }
                        required
                        className="w-full min-h-[40px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">
                        End Date
                      </label>
                      <input
                        type="date"
                        value={period.endDate}
                        min={period.startDate}
                        onChange={(e) =>
                          updatePeriodField(period.id, 'endDate', e.target.value)
                        }
                        required
                        className="w-full min-h-[40px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">
                        End Time
                      </label>
                      <input
                        type="time"
                        value={period.endTime}
                        onChange={(e) =>
                          updatePeriodField(period.id, 'endTime', e.target.value)
                        }
                        required
                        className="w-full min-h-[40px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-[11px] text-slate-500 mb-0.5">
                        Break (mins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={480}
                        step={5}
                        value={period.breakMinutes}
                        onChange={(e) =>
                          updatePeriodField(
                            period.id,
                            'breakMinutes',
                            Math.max(0, parseInt(e.target.value || '0', 10))
                          )
                        }
                        className="w-full min-h-[40px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sleepover & Extra Options */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer min-h-[40px]">
              <input
                type="checkbox"
                checked={isSleepover}
                onChange={(e) => setIsSleepover(e.target.checked)}
                className="w-5 h-5 rounded"
              />
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <Moon className="w-4 h-4 text-violet-500" />
                Includes Sleepover Payment
              </span>
            </label>

            {isSleepover && (
              <div className="p-3 rounded-xl bg-violet-500/5 border border-violet-500/20 space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">
                      Sleepover Fee ({settings.currencySymbol})
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={sleepoverPayAmount}
                      onChange={(e) => setSleepoverPayAmount(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                    />
                  </div>
                  {sleepoverPayMode === 'fee_replaces_hours' && (
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">
                        Hours replaced by fee
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={sleepoverReplacedHours}
                        onChange={(e) =>
                          setSleepoverReplacedHours(e.target.value)
                        }
                        className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSleepoverPayMode('hourly_plus_fee')}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold text-left ${
                      sleepoverPayMode === 'hourly_plus_fee'
                        ? 'border-violet-600 bg-violet-500/15 text-violet-900 dark:text-violet-200'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Hourly rate + sleepover fee
                  </button>
                  <button
                    type="button"
                    onClick={() => setSleepoverPayMode('fee_replaces_hours')}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold text-left ${
                      sleepoverPayMode === 'fee_replaces_hours'
                        ? 'border-violet-600 bg-violet-500/15 text-violet-900 dark:text-violet-200'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Fee replaces {parsedReplacedHours || 9}h of shift
                  </button>
                </div>

                <p className="text-[11px] font-mono text-violet-800 dark:text-violet-300">
                  {sleepoverPayMode === 'fee_replaces_hours'
                    ? `${formatDurationHM(estimate.totalShiftMinutes)} shift → ${formatDurationHM(
                        estimate.payableMinutes
                      )} hourly + ${formatCurrency(
                        estimate.sleepoverPay,
                        settings.currencySymbol
                      )} fee`
                    : `${formatDurationHM(
                        estimate.payableMinutes
                      )} hourly + ${formatCurrency(
                        estimate.sleepoverPay,
                        settings.currencySymbol
                      )} fee`}
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                {editingShift ? 'Add Note' : 'Note / Reminder'}
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={initialNote}
                  onChange={(e) => setInitialNote(e.target.value)}
                  placeholder="Optional note..."
                  className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setInitialNoteIsReminder((v) => !v)}
                  className={`min-h-[42px] px-3 rounded-xl border text-xs font-medium ${
                    initialNoteIsReminder
                      ? 'bg-amber-500/15 border-amber-500 text-amber-800 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  Reminder
                </button>
              </div>
            </div>
          </div>

          {/* Conflict Warning */}
          {conflictingShifts.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-amber-900 dark:text-amber-200">
                  Overlaps another shift:{' '}
                  {conflictingShifts.map((c) => c.title).join(', ')}
                </p>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overrideConflict}
                    onChange={(e) => setOverrideConflict(e.target.checked)}
                    className="w-4 h-4 rounded"
                  />
                  Save overlapping shift anyway
                </label>
              </div>
            </div>
          )}

          {/* Pay Preview */}
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 flex items-center justify-between text-xs">
            <span>
              Paid Hours:{' '}
              <strong className="font-mono">
                {formatDurationHM(estimate.payableMinutes)}
              </strong>
              {estimate.sleepoverReplacedMinutes > 0 && (
                <span className="text-slate-500 ml-1">
                  (+{formatDurationHM(estimate.sleepoverReplacedMinutes)} sleep)
                </span>
              )}
            </span>
            <span>
              Pay:{' '}
              <strong className="font-mono text-accent text-sm">
                {formatCurrency(estimate.totalEstimate, settings.currencySymbol)}
              </strong>
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            {editingShift ? (
              <button
                type="button"
                onClick={() => {
                  deleteShift(editingShift.id);
                  onClose();
                }}
                className="min-h-[44px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 text-xs font-semibold flex items-center gap-1"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-accent text-white text-sm font-semibold"
              >
                Save Shift
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
