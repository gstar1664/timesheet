import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  Moon,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useAppStore } from '../context/AppStore';
import { SleepoverPayMode, WorkSession } from '../types/shift';
import {
  formatDurationHM,
  formatUKDate,
  parseLocalDate,
  resolveOvernightEndDate,
  toLocalDateString,
} from '../utils/dateUtils';
import {
  calculateSessionHourlyEarnings,
  detectSessionConflicts,
  formatCurrency,
  resolveSleepoverMode,
} from '../utils/payCalculator';

export const TimesheetView: React.FC = () => {
  const {
    shifts,
    sessions,
    settings,
    addManualSession,
    updateSession,
    deleteSession,
  } = useAppStore();

  const todayStr = toLocalDateString(new Date());
  const [filterMonth, setFilterMonth] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<WorkSession | null>(null);
  const [formShiftId, setFormShiftId] = useState('');
  const [formStartDate, setFormStartDate] = useState(todayStr);
  const [formStartTime, setFormStartTime] = useState('08:00');
  const [formEndDate, setFormEndDate] = useState(todayStr);
  const [formEndTime, setFormEndTime] = useState('16:00');
  const [formBreakMins, setFormBreakMins] = useState('0');
  const [formWorkplace, setFormWorkplace] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formSleepover, setFormSleepover] = useState(false);
  const [formSleepoverPay, setFormSleepoverPay] = useState(
    settings.sleepoverFixedRate.toFixed(2)
  );
  const [formSleepMode, setFormSleepMode] = useState<SleepoverPayMode>(
    settings.sleepoverPayMode
  );
  const [formSleepReplacedHours, setFormSleepReplacedHours] = useState(
    String(settings.sleepoverReplacedHours || 9)
  );
  const [overrideConflict, setOverrideConflict] = useState(false);

  const incompleteSessions = sessions.filter((s) => s.status === 'incomplete');

  const shiftMap = useMemo(
    () => new Map(shifts.map((s) => [s.id, s])),
    [shifts]
  );

  const recentSchedulableShifts = useMemo(
    () =>
      shifts
        .filter((s) => s.status !== 'cancelled')
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 25),
    [shifts]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const s of sessions) set.add(s.startDate.slice(0, 7));
    return Array.from(set).sort().reverse();
  }, [sessions]);

  const sortedHistory = useMemo(
    () =>
      sessions
        .filter((s) =>
          filterMonth === 'all' ? true : s.startDate.startsWith(filterMonth)
        )
        .slice()
        .sort(
          (a, b) =>
            b.startDate.localeCompare(a.startDate) ||
            b.startTime.localeCompare(a.startTime)
        ),
    [sessions, filterMonth]
  );

  const openNewManualModal = () => {
    setEditingSession(null);
    setFormShiftId('');
    setFormStartDate(todayStr);
    setFormStartTime('08:00');
    setFormEndDate(todayStr);
    setFormEndTime('16:00');
    setFormBreakMins('0');
    setFormWorkplace(settings.defaultWorkplace || '');
    setFormNotes('');
    setFormSleepover(false);
    setFormSleepoverPay(settings.sleepoverFixedRate.toFixed(2));
    setFormSleepMode(settings.sleepoverPayMode);
    setFormSleepReplacedHours(String(settings.sleepoverReplacedHours || 9));
    setOverrideConflict(false);
    setModalOpen(true);
  };

  const openEditModal = (sess: WorkSession) => {
    setEditingSession(sess);
    setFormShiftId(sess.shiftId || '');
    setFormStartDate(sess.startDate);
    setFormStartTime(sess.startTime);
    setFormEndDate(
      sess.endDate ||
        resolveOvernightEndDate(
          sess.startDate,
          sess.startTime,
          sess.endTime || '16:00'
        )
    );
    setFormEndTime(sess.endTime || '16:00');
    setFormBreakMins(String(sess.breakMinutes || 0));
    setFormWorkplace(sess.workplace || '');
    setFormNotes(sess.notes || '');
    setFormSleepover(sess.isSleepover);
    setFormSleepoverPay(
      (sess.sleepoverPayAmount ?? settings.sleepoverFixedRate).toFixed(2)
    );
    setFormSleepMode(
      resolveSleepoverMode(
        sess.sleepoverPayMode,
        sess.sleepoverIncludesWorkingHours,
        settings.sleepoverPayMode
      )
    );
    setFormSleepReplacedHours(
      String(sess.sleepoverReplacedHours ?? settings.sleepoverReplacedHours ?? 9)
    );
    setOverrideConflict(false);
    setModalOpen(true);
  };

  const conflictingSessions = useMemo(() => {
    if (!modalOpen) return [];
    return detectSessionConflicts(
      formStartDate,
      formStartTime,
      formEndDate,
      formEndTime,
      sessions,
      editingSession?.id
    );
  }, [
    modalOpen,
    formStartDate,
    formStartTime,
    formEndDate,
    formEndTime,
    sessions,
    editingSession?.id,
  ]);

  const handleSaveManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (conflictingSessions.length > 0 && !overrideConflict) {
      setOverrideConflict(true);
      return;
    }

    const inIso = parseLocalDate(formStartDate, formStartTime).toISOString();
    const outIso = parseLocalDate(formEndDate, formEndTime).toISOString();
    const linked = formShiftId ? shiftMap.get(formShiftId) : undefined;
    const resolvedLinkedMode = linked
      ? resolveSleepoverMode(
          linked.sleepoverPayMode,
          linked.sleepoverIncludesWorkingHours,
          settings.sleepoverPayMode
        )
      : formSleepMode;
    const resolvedHours = linked
      ? linked.sleepoverReplacedHours ?? settings.sleepoverReplacedHours ?? 9
      : Math.max(0, parseFloat(formSleepReplacedHours) || 0);

    const payload = {
      shiftId: formShiftId || undefined,
      title: linked?.title || editingSession?.title,
      startDate: formStartDate,
      startTime: formStartTime,
      endDate: formEndDate,
      endTime: formEndTime,
      clockInTimestamp: inIso,
      clockOutTimestamp: outIso,
      breakMinutes: Math.max(0, parseInt(formBreakMins || '0', 10)),
      workplace: formWorkplace.trim() || undefined,
      notes: formNotes.trim() || undefined,
      isSleepover: linked ? linked.isSleepover : formSleepover,
      sleepoverPayAmount: linked
        ? linked.sleepoverPayAmount
        : formSleepover
        ? parseFloat(formSleepoverPay) || 0
        : 0,
      sleepoverIncludesWorkingHours: resolvedLinkedMode === 'hourly_plus_fee',
      sleepoverPayMode: resolvedLinkedMode,
      sleepoverReplacedHours: resolvedHours,
      status: 'completed' as const,
    };

    if (editingSession) {
      updateSession({ ...editingSession, ...payload });
    } else {
      addManualSession(payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-3.5">
      {/* Worked Hours Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
            Worked Hours
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Confirmed shifts &amp; manual hours worked
          </p>
        </div>
        <button
          type="button"
          onClick={openNewManualModal}
          className="min-h-[42px] px-3.5 rounded-xl bg-accent text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Worked Hours
        </button>
      </div>

      {/* Legacy Missing End Times */}
      {incompleteSessions.length > 0 && (
        <section className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-rose-900 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            Missing End Time ({incompleteSessions.length})
          </div>
          {incompleteSessions.map((sess) => (
            <div
              key={sess.id}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span className="font-mono">
                {formatUKDate(sess.startDate)} {sess.startTime}
              </span>
              <button
                type="button"
                onClick={() => openEditModal(sess)}
                className="min-h-[34px] px-3 rounded-lg bg-rose-600 text-white font-semibold"
              >
                Enter End Time
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Worked Hours History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-bold">
            Hours Worked ({sortedHistory.length})
          </h2>
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
          >
            <option value="all">All</option>
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {ym}
              </option>
            ))}
          </select>
        </div>

        {sortedHistory.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-xs text-slate-500">
              No hours recorded yet. Tap Confirm Done on any shift or add worked
              hours above.
            </p>
            <button
              type="button"
              onClick={openNewManualModal}
              className="min-h-[40px] px-4 rounded-xl bg-accent text-white text-xs font-semibold"
            >
              + Add Worked Hours
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sortedHistory.map((sess) => {
              const linked = sess.shiftId
                ? shiftMap.get(sess.shiftId)
                : undefined;
              const calc = calculateSessionHourlyEarnings(sess, linked, settings);
              const isSleepover = linked ? linked.isSleepover : sess.isSleepover;
              const sleepFee =
                sess.status === 'completed' && isSleepover
                  ? linked
                    ? linked.sleepoverPayAmount
                    : sess.sleepoverPayAmount
                  : 0;

              return (
                <div
                  key={sess.id}
                  className="px-4 py-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isSleepover && (
                        <Moon
                          className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0"
                          aria-label="Sleepover shift"
                        />
                      )}
                      <p className="text-sm font-semibold truncate">
                        {linked?.title || sess.title || 'Worked Shift'}
                      </p>
                    </div>
                    <p className="text-xs font-mono text-slate-500">
                      {formatUKDate(sess.startDate)} · {sess.startTime}–
                      {sess.endTime || 'Open'} · {sess.breakMinutes}m break
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {sess.status === 'completed' ? (
                      <div className="text-right mr-1">
                        <p className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(
                            calc.hourlyEarnings + sleepFee,
                            settings.currencySymbol
                          )}
                        </p>
                        <p className="text-[11px] font-mono text-slate-400">
                          {formatDurationHM(calc.payableMinutes)}
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs font-semibold text-rose-600 mr-1">
                        Open
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(sess)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSession(sess.id)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900/50 text-rose-600"
                      aria-label="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Manual / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold">
                {editingSession ? 'Edit Worked Hours' : 'Add Worked Hours'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveManual}
              className="flex-1 overflow-y-auto p-5 space-y-3.5"
            >
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Link to a Scheduled Shift (optional)
                </label>
                <select
                  value={formShiftId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setFormShiftId(id);
                    const sh = shiftMap.get(id);
                    if (sh) {
                      if (sh.workplace) setFormWorkplace(sh.workplace);
                      setFormSleepover(sh.isSleepover);
                      setFormSleepoverPay(sh.sleepoverPayAmount.toFixed(2));
                      setFormSleepMode(
                        resolveSleepoverMode(
                          sh.sleepoverPayMode,
                          sh.sleepoverIncludesWorkingHours,
                          settings.sleepoverPayMode
                        )
                      );
                      setFormSleepReplacedHours(
                        String(
                          sh.sleepoverReplacedHours ??
                            settings.sleepoverReplacedHours ??
                            9
                        )
                      );
                    }
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="">Not linked</option>
                  {recentSchedulableShifts.map((sh) => (
                    <option key={sh.id} value={sh.id}>
                      {formatUKDate(sh.date)} · {sh.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={formStartDate}
                    onChange={(e) => {
                      setFormStartDate(e.target.value);
                      setFormEndDate(
                        resolveOvernightEndDate(
                          e.target.value,
                          formStartTime,
                          formEndTime
                        )
                      );
                    }}
                    required
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={formStartTime}
                    onChange={(e) => {
                      setFormStartTime(e.target.value);
                      setFormEndDate(
                        resolveOvernightEndDate(
                          formStartDate,
                          e.target.value,
                          formEndTime
                        )
                      );
                    }}
                    required
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={formEndDate}
                    min={formStartDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    required
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={formEndTime}
                    onChange={(e) => {
                      setFormEndTime(e.target.value);
                      setFormEndDate(
                        resolveOvernightEndDate(
                          formStartDate,
                          formStartTime,
                          e.target.value
                        )
                      );
                    }}
                    required
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Break (mins)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={formBreakMins}
                    onChange={(e) => setFormBreakMins(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Workplace
                  </label>
                  <input
                    type="text"
                    value={formWorkplace}
                    onChange={(e) => setFormWorkplace(e.target.value)}
                    placeholder="Optional"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
              </div>

              {!formShiftId && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formSleepover}
                      onChange={(e) => setFormSleepover(e.target.checked)}
                    />
                    Includes Sleepover Fee
                  </label>
                  {formSleepover && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={formSleepoverPay}
                          onChange={(e) => setFormSleepoverPay(e.target.value)}
                          placeholder={`Fee (${settings.currencySymbol})`}
                          className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                        />
                        {formSleepMode === 'fee_replaces_hours' && (
                          <input
                            type="text"
                            inputMode="decimal"
                            value={formSleepReplacedHours}
                            onChange={(e) =>
                              setFormSleepReplacedHours(e.target.value)
                            }
                            placeholder="Hours replaced (9)"
                            className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                          />
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFormSleepMode('hourly_plus_fee')}
                          className={`min-h-[36px] px-2 rounded-lg border text-[11px] font-semibold ${
                            formSleepMode === 'hourly_plus_fee'
                              ? 'border-accent bg-accent-soft text-accent'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600'
                          }`}
                        >
                          Hourly + fee
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormSleepMode('fee_replaces_hours')}
                          className={`min-h-[36px] px-2 rounded-lg border text-[11px] font-semibold ${
                            formSleepMode === 'fee_replaces_hours'
                              ? 'border-accent bg-accent-soft text-accent'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600'
                          }`}
                        >
                          Fee replaces {formSleepReplacedHours || '9'}h
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Optional note..."
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>

              {conflictingSessions.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-1">
                  <p className="font-semibold text-amber-800 dark:text-amber-300">
                    Overlaps another worked record.
                  </p>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overrideConflict}
                      onChange={(e) => setOverrideConflict(e.target.checked)}
                    />
                    Save anyway
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-xl bg-accent text-white text-xs font-semibold"
                >
                  Save Hours
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
