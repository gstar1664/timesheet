import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useAppStore } from '../context/AppStore';
import { RateChangeRule, SleepoverPayMode } from '../types/shift';

interface PayRateModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PayRateModal: React.FC<PayRateModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { settings, updateSettings } = useAppStore();
  const [hourlyText, setHourlyText] = useState(
    settings.baseHourlyRate.toFixed(2)
  );
  const [sleepoverText, setSleepoverText] = useState(
    settings.sleepoverFixedRate.toFixed(2)
  );
  const [sleepMode, setSleepMode] = useState<SleepoverPayMode>(
    settings.sleepoverPayMode
  );
  const [sleepHoursText, setSleepHoursText] = useState(
    String(settings.sleepoverReplacedHours || 9)
  );
  const [rule, setRule] = useState<RateChangeRule>('future_only');

  useEffect(() => {
    if (!isOpen) return;
    setHourlyText(settings.baseHourlyRate.toFixed(2));
    setSleepoverText(settings.sleepoverFixedRate.toFixed(2));
    setSleepMode(settings.sleepoverPayMode);
    setSleepHoursText(String(settings.sleepoverReplacedHours || 9));
    setRule('future_only');
  }, [
    isOpen,
    settings.baseHourlyRate,
    settings.sleepoverFixedRate,
    settings.sleepoverPayMode,
    settings.sleepoverReplacedHours,
  ]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const hourly = Math.max(0, parseFloat(hourlyText) || 0);
    const sleepover = Math.max(0, parseFloat(sleepoverText) || 0);
    const sleepHrs = Math.max(0, parseFloat(sleepHoursText) || 9);
    updateSettings(
      {
        ...settings,
        baseHourlyRate: hourly,
        sleepoverFixedRate: sleepover,
        sleepoverPayMode: sleepMode,
        sleepoverReplacedHours: sleepHrs,
      },
      rule
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-rate-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2
            id="quick-rate-title"
            className="text-base font-bold text-slate-900 dark:text-slate-100"
          >
            Set Pay Rates
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Hourly Rate ({settings.currencySymbol}/hr)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={hourlyText}
                onChange={(e) => setHourlyText(e.target.value)}
                autoFocus
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-lg font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Sleepover Fee ({settings.currencySymbol})
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={sleepoverText}
                onChange={(e) => setSleepoverText(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-lg font-mono font-bold"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Sleepover Shift Pay Rule
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSleepMode('hourly_plus_fee')}
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold text-left ${
                  sleepMode === 'hourly_plus_fee'
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                Hourly rate + sleepover fee
              </button>
              <button
                type="button"
                onClick={() => setSleepMode('fee_replaces_hours')}
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold text-left ${
                  sleepMode === 'fee_replaces_hours'
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                Fee replaces {sleepHoursText || '9'}h of shift
              </button>
            </div>
            {sleepMode === 'fee_replaces_hours' && (
              <div className="flex items-center gap-2 pt-1 text-xs">
                <span className="text-slate-500">Sleepover hours covered:</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={sleepHoursText}
                  onChange={(e) => setSleepHoursText(e.target.value)}
                  className="w-16 min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono font-bold text-center"
                />
                <span className="text-slate-400">(19h shift → 10h + fee)</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setRule('future_only')}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold ${
                rule === 'future_only'
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              Future shifts only
            </button>
            <button
              type="button"
              onClick={() => setRule('recalculate_all')}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold ${
                rule === 'recalculate_all'
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              Recalculate all
            </button>
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-accent text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            <Check className="w-4 h-4" />
            Save Pay Rates
          </button>
        </form>
      </div>
    </div>
  );
};
