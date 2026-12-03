import React, { useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  MapPin,
  Moon,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useAppStore } from '../context/AppStore';
import { Shift } from '../types/shift';
import {
  addDaysToDateString,
  formatDurationHM,
  formatUKDate,
  formatUKFullDate,
  toLocalDateString,
  toLocalTimeString,
} from '../utils/dateUtils';
import {
  calculateShiftScheduledEstimate,
  formatCurrency,
  getShiftScheduledTotals,
} from '../utils/payCalculator';
import { getShiftVisualState, VISUAL_STATE_STYLES } from '../utils/shiftStyles';

interface ShiftDetailSheetProps {
  shiftId: string | null;
  onClose: () => void;
  onEditShift: (shift: Shift) => void;
}

export const ShiftDetailSheet: React.FC<ShiftDetailSheetProps> = ({
  shiftId,
  onClose,
  onEditShift,
}) => {
  const {
    shifts,
    settings,
    confirmShiftCompleted,
    unconfirmShift,
    deleteShift,
    duplicateShift,
    addShiftNote,
    updateShiftNote,
    toggleShiftNoteCompleted,
    deleteShiftNote,
  } = useAppStore();

  const shift = shifts.find((s) => s.id === shiftId);
  const [newNoteText, setNewNoteText] = useState('');
  const [newNoteReminder, setNewNoteReminder] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const [editingNoteReminder, setEditingNoteReminder] = useState(false);

  const [copyDate, setCopyDate] = useState(() =>
    shift ? addDaysToDateString(shift.date, 1) : ''
  );
  const [showCopyPicker, setShowCopyPicker] = useState(false);
  const [copySuccess, setCopySuccess] = useState<string | null>(null);

  if (!shift) return null;

  const now = new Date();
  const visualState = getShiftVisualState(
    shift,
    toLocalDateString(now),
    toLocalTimeString(now)
  );
  const stateStyle = VISUAL_STATE_STYLES[visualState];

  const totals = getShiftScheduledTotals(shift, settings.autoDeductBreaks);
  const estimate = calculateShiftScheduledEstimate(shift, settings);

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    addShiftNote(shift.id, newNoteText, newNoteReminder);
    setNewNoteText('');
    setNewNoteReminder(false);
  };

  const handleCopyShift = () => {
    const target = copyDate || addDaysToDateString(shift.date, 1);
    const created = duplicateShift(shift.id, target);
    if (created) {
      setCopySuccess(`Copied to ${formatUKDate(target)}`);
      setShowCopyPicker(false);
      setTimeout(() => setCopySuccess(null), 3000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs">
              <span className={`w-2 h-2 rounded-full ${stateStyle.dot}`} />
              <span className={`font-bold ${stateStyle.text}`}>
                {stateStyle.label}
              </span>
              {shift.isSleepover && (
                <span className="inline-flex items-center gap-1 text-violet-600 dark:text-violet-400 font-medium">
                  · <Moon className="w-3 h-3" /> Sleepover
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
              {shift.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {formatUKFullDate(shift.date)}
              {shift.workplace ? (
                <span className="inline-flex items-center gap-1 ml-2">
                  <MapPin className="w-3 h-3" />
                  {shift.workplace}
                </span>
              ) : null}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Primary One-Tap Actions: Confirm Done / Edit / Copy / Delete */}
          <div className="grid grid-cols-2 gap-2">
            {shift.status !== 'completed' ? (
              <button
                type="button"
                onClick={() => confirmShiftCompleted(shift.id)}
                className="col-span-2 min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Confirm Shift Done
              </button>
            ) : (
              <button
                type="button"
                onClick={() => unconfirmShift(shift.id)}
                className="col-span-2 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Mark as Not Done Yet
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                onEditShift(shift);
              }}
              className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Edit3 className="w-4 h-4" />
              Edit Hours / Details
            </button>

            <button
              type="button"
              onClick={() => {
                deleteShift(shift.id);
                onClose();
              }}
              className="min-h-[44px] px-3 rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              Delete Shift
            </button>
          </div>

          {/* Copy to another date */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setCopyDate(addDaysToDateString(shift.date, 1));
                setShowCopyPicker((v) => !v);
              }}
              className="text-xs font-semibold text-accent flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy shift to another day
            </button>
            {copySuccess && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {copySuccess}
              </span>
            )}
          </div>

          {showCopyPicker && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2">
              <input
                type="date"
                value={copyDate}
                onChange={(e) => setCopyDate(e.target.value)}
                className="flex-1 min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
              />
              <button
                type="button"
                onClick={handleCopyShift}
                className="min-h-[40px] px-4 rounded-lg bg-accent text-white text-xs font-semibold"
              >
                Copy
              </button>
            </div>
          )}

          {/* Hours & Pay Summary */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            {shift.periods.map((p, idx) => (
              <div key={p.id} className="flex justify-between font-mono">
                <span>
                  {shift.periods.length > 1 ? `Part ${idx + 1}: ` : ''}
                  {p.startTime} – {p.endTime}
                  {p.endDate > p.startDate ? ' (+1d)' : ''}
                </span>
                <span className="text-slate-500">{p.breakMinutes}m break</span>
              </div>
            ))}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
              <div className="flex justify-between font-semibold">
                <span>
                  Paid Hourly: {formatDurationHM(estimate.payableMinutes)}
                  {estimate.sleepoverReplacedMinutes > 0
                    ? ` (of ${formatDurationHM(estimate.totalShiftMinutes)})`
                    : ''}
                </span>
                <span className="font-mono text-accent">
                  {formatCurrency(estimate.totalEstimate, settings.currencySymbol)}
                </span>
              </div>
              {shift.isSleepover && (
                <p className="text-[11px] font-mono text-violet-700 dark:text-violet-300">
                  {estimate.sleepoverReplacedMinutes > 0
                    ? `Hourly ${formatCurrency(
                        estimate.hourlyEarnings,
                        settings.currencySymbol
                      )} + Sleepover ${formatCurrency(
                        estimate.sleepoverPay,
                        settings.currencySymbol
                      )} (covers ${formatDurationHM(
                        estimate.sleepoverReplacedMinutes
                      )})`
                    : `Hourly ${formatCurrency(
                        estimate.hourlyEarnings,
                        settings.currencySymbol
                      )} + Sleepover ${formatCurrency(
                        estimate.sleepoverPay,
                        settings.currencySymbol
                      )}`}
                </p>
              )}
            </div>
          </div>

          {/* Shift Notes */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Notes &amp; Reminders ({shift.notes.length})
            </h3>
            <form onSubmit={handleAddNote} className="flex gap-2">
              <input
                type="text"
                value={newNoteText}
                onChange={(e) => setNewNoteText(e.target.value)}
                placeholder="Add a note..."
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
              <button
                type="button"
                onClick={() => setNewNoteReminder((v) => !v)}
                className={`min-h-[40px] px-2.5 rounded-xl border text-xs ${
                  newNoteReminder
                    ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
                aria-label="Toggle reminder"
              >
                <Bell className="w-3.5 h-3.5" />
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-3.5 rounded-xl bg-accent text-white text-xs font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </form>

            {shift.notes.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {shift.notes.map((note) => (
                  <div key={note.id} className="py-2 flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleShiftNoteCompleted(shift.id, note.id)}
                      className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                        note.completed
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-300 dark:border-slate-600 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <div className="flex-1 min-w-0 text-xs">
                      {editingNoteId === note.id ? (
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={editingNoteText}
                            onChange={(e) => setEditingNoteText(e.target.value)}
                            className="flex-1 min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              updateShiftNote(
                                shift.id,
                                note.id,
                                editingNoteText,
                                editingNoteReminder
                              );
                              setEditingNoteId(null);
                            }}
                            className="px-2.5 rounded-lg bg-accent text-white font-semibold"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <p
                          className={
                            note.completed
                              ? 'line-through text-slate-400'
                              : 'text-slate-800 dark:text-slate-200'
                          }
                        >
                          {note.isReminder ? '🔔 ' : ''}
                          {note.text}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(note.id);
                        setEditingNoteText(note.text);
                        setEditingNoteReminder(note.isReminder);
                      }}
                      className="p-1 text-slate-400"
                      aria-label="Edit note"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteShiftNote(shift.id, note.id)}
                      className="p-1 text-slate-400 hover:text-rose-600"
                      aria-label="Delete note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
