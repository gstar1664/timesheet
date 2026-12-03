import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  Monitor,
  Moon,
  RotateCcw,
  Smartphone,
  Sun,
  Upload,
} from 'lucide-react';
import { useAppStore } from '../context/AppStore';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  AccentPalette,
  PayPeriodType,
  RateChangeRule,
  SleepoverPayMode,
  TextSizeOption,
  ThemePreference,
} from '../types/shift';
import { formatUKDate, getPayPeriodRange, toLocalDateString } from '../utils/dateUtils';
import { ACCENT_PALETTES, formatTrackerTitle } from '../utils/shiftStyles';

export const SettingsView: React.FC = () => {
  const {
    settings,
    trash,
    updateSettings,
    restoreFromTrash,
    emptyTrash,
    exportBackupJson,
    importBackupJson,
    clearAllData,
  } = useAppStore();

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const [hourlyText, setHourlyText] = useState(
    settings.baseHourlyRate.toFixed(2)
  );
  const [sleepoverText, setSleepoverText] = useState(
    settings.sleepoverFixedRate.toFixed(2)
  );
  const [overtimeRateText, setOvertimeRateText] = useState(
    settings.overtimeHourlyRate.toFixed(2)
  );
  const [overtimeThresholdText, setOvertimeThresholdText] = useState(
    String(settings.overtimeWeeklyThresholdHours)
  );
  const [weekendRateText, setWeekendRateText] = useState(
    settings.weekendHourlyRate.toFixed(2)
  );
  const [sleepHoursText, setSleepHoursText] = useState(
    String(settings.sleepoverReplacedHours || 9)
  );
  const [taxNiText, setTaxNiText] = useState(
    String(settings.estimatedTaxNiRate ?? 20)
  );
  const focusedFieldRef = useRef<string | null>(null);
  const [rateRule, setRateRule] = useState<RateChangeRule>('future_only');
  const [rateSavedToast, setRateSavedToast] = useState(false);

  const [openSection, setOpenSection] = useState<
    'none' | 'accessibility' | 'overtime' | 'backup'
  >('none');

  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (focusedFieldRef.current !== 'hourly') {
      setHourlyText(settings.baseHourlyRate.toFixed(2));
    }
    if (focusedFieldRef.current !== 'sleepover') {
      setSleepoverText(settings.sleepoverFixedRate.toFixed(2));
    }
    if (focusedFieldRef.current !== 'sleepHours') {
      setSleepHoursText(String(settings.sleepoverReplacedHours || 9));
    }
    if (focusedFieldRef.current !== 'taxNi') {
      setTaxNiText(String(settings.estimatedTaxNiRate ?? 20));
    }
    if (focusedFieldRef.current !== 'overtimeRate') {
      setOvertimeRateText(settings.overtimeHourlyRate.toFixed(2));
    }
    if (focusedFieldRef.current !== 'overtimeThreshold') {
      setOvertimeThresholdText(String(settings.overtimeWeeklyThresholdHours));
    }
    if (focusedFieldRef.current !== 'weekendRate') {
      setWeekendRateText(settings.weekendHourlyRate.toFixed(2));
    }
  }, [
    settings.baseHourlyRate,
    settings.sleepoverFixedRate,
    settings.sleepoverReplacedHours,
    settings.estimatedTaxNiRate,
    settings.overtimeHourlyRate,
    settings.overtimeWeeklyThresholdHours,
    settings.weekendHourlyRate,
  ]);

  const previewPeriod = getPayPeriodRange(
    settings.payPeriodType,
    toLocalDateString(new Date()),
    settings.payPeriodAnchorDate,
    settings.customPeriodStart,
    settings.customPeriodEnd,
    settings.payPeriodCutoffDay,
    settings.christmasPayday23
  );

  const applyPayRates = (
    nextHourlyStr: string,
    nextSleepStr: string,
    rule: RateChangeRule
  ) => {
    const h = parseFloat(nextHourlyStr);
    const s = parseFloat(nextSleepStr);
    if (Number.isNaN(h) || h < 0 || Number.isNaN(s) || s < 0) return;
    setHourlyText(h.toFixed(2));
    setSleepoverText(s.toFixed(2));
    updateSettings(
      {
        ...settings,
        baseHourlyRate: h,
        sleepoverFixedRate: s,
      },
      rule
    );
    setRateSavedToast(true);
    window.setTimeout(() => setRateSavedToast(false), 1800);
  };

  const handleHourlyChange = (val: string) => {
    setHourlyText(val);
    const parsed = parseFloat(val);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      updateSettings({ ...settings, baseHourlyRate: parsed }, rateRule);
      setRateSavedToast(true);
    }
  };

  const handleSleepoverChange = (val: string) => {
    setSleepoverText(val);
    const parsed = parseFloat(val);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      updateSettings({ ...settings, sleepoverFixedRate: parsed }, rateRule);
      setRateSavedToast(true);
    }
  };

  const handleExportBackup = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cara-shifts-backup-${toLocalDateString(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMessage('Backup file downloaded.');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importBackupJson(text);
      setBackupMessage('Backup restored.');
    } catch (err) {
      setBackupMessage(
        err instanceof Error ? err.message : 'Invalid backup file.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const toggleSection = (sec: 'accessibility' | 'overtime' | 'backup') => {
    setOpenSection((prev) => (prev === sec ? 'none' : sec));
  };

  return (
    <div className="space-y-3.5">
      {/* 1. Pay Rates (Top & Instant Auto-Save) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-base font-bold">My Pay Rates</h1>
          {rateSavedToast && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
              <Check className="w-3.5 h-3.5" />
              Saved
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="hourly-rate-input"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              Hourly Rate ({settings.currencySymbol}/hr)
            </label>
            <input
              id="hourly-rate-input"
              type="text"
              inputMode="decimal"
              value={hourlyText}
              onFocus={() => {
                focusedFieldRef.current = 'hourly';
              }}
              onChange={(e) => handleHourlyChange(e.target.value)}
              onBlur={() => {
                focusedFieldRef.current = null;
                applyPayRates(hourlyText, sleepoverText, rateRule);
              }}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-base font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[var(--accent-border)]"
            />
          </div>

          <div>
            <label
              htmlFor="sleepover-rate-input"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              Sleepover Fee ({settings.currencySymbol})
            </label>
            <input
              id="sleepover-rate-input"
              type="text"
              inputMode="decimal"
              value={sleepoverText}
              onFocus={() => {
                focusedFieldRef.current = 'sleepover';
              }}
              onChange={(e) => handleSleepoverChange(e.target.value)}
              onBlur={() => {
                focusedFieldRef.current = null;
                applyPayRates(hourlyText, sleepoverText, rateRule);
              }}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-base font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[var(--accent-border)]"
            />
          </div>
        </div>

        {/* Sleepover Pay Rule */}
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-2">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            How Sleepover Shifts Are Paid
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                updateSettings(
                  {
                    ...settings,
                    sleepoverPayMode: 'hourly_plus_fee' as SleepoverPayMode,
                  },
                  rateRule
                );
                setRateSavedToast(true);
              }}
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold text-left ${
                settings.sleepoverPayMode === 'hourly_plus_fee'
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              Hourly rate + sleepover fee
            </button>
            <button
              type="button"
              onClick={() => {
                updateSettings(
                  {
                    ...settings,
                    sleepoverPayMode: 'fee_replaces_hours' as SleepoverPayMode,
                  },
                  rateRule
                );
                setRateSavedToast(true);
              }}
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold text-left ${
                settings.sleepoverPayMode === 'fee_replaces_hours'
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              Sleepover fee only (replaces {settings.sleepoverReplacedHours}h)
            </button>
          </div>
          {settings.sleepoverPayMode === 'fee_replaces_hours' && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span>Sleepover fee replaces</span>
              <input
                type="text"
                inputMode="decimal"
                value={sleepHoursText}
                onFocus={() => {
                  focusedFieldRef.current = 'sleepHours';
                }}
                onChange={(e) => {
                  setSleepHoursText(e.target.value);
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v) && v >= 0) {
                    updateSettings(
                      { ...settings, sleepoverReplacedHours: v },
                      rateRule
                    );
                    setRateSavedToast(true);
                  }
                }}
                onBlur={() => {
                  focusedFieldRef.current = null;
                  const v = parseFloat(sleepHoursText);
                  if (!Number.isNaN(v) && v >= 0) {
                    setSleepHoursText(String(v));
                  } else {
                    setSleepHoursText(String(settings.sleepoverReplacedHours));
                  }
                }}
                className="w-16 min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono font-bold text-center"
              />
              <span>hrs (e.g. 19h shift = 10h hourly + fee)</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
          <div>
            <p className="font-semibold text-slate-700 dark:text-slate-200">
              Est. PAYE Tax &amp; NI (%)
            </p>
            <p className="text-[11px] text-slate-500">
              Deducted from gross pay for estimated take-home (~20% baseline)
            </p>
          </div>
          <input
            type="text"
            inputMode="decimal"
            value={taxNiText}
            onFocus={() => {
              focusedFieldRef.current = 'taxNi';
            }}
            onChange={(e) => {
              setTaxNiText(e.target.value);
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v) && v >= 0 && v <= 80) {
                updateSettings({ ...settings, estimatedTaxNiRate: v });
                setRateSavedToast(true);
              }
            }}
            onBlur={() => {
              focusedFieldRef.current = null;
              const v = parseFloat(taxNiText);
              if (!Number.isNaN(v) && v >= 0 && v <= 80) {
                setTaxNiText(String(v));
              } else {
                setTaxNiText(String(settings.estimatedTaxNiRate ?? 20));
              }
            }}
            aria-label="Estimated PAYE Tax and National Insurance percentage"
            className="w-18 min-h-[38px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono font-bold text-center shrink-0"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setRateRule('future_only');
              applyPayRates(hourlyText, sleepoverText, 'future_only');
            }}
            className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold ${
              rateRule === 'future_only'
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
            }`}
          >
            Future shifts only
          </button>
          <button
            type="button"
            onClick={() => {
              setRateRule('recalculate_all');
              applyPayRates(hourlyText, sleepoverText, 'recalculate_all');
            }}
            className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold ${
              rateRule === 'recalculate_all'
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
            }`}
          >
            Update past shifts too
          </button>
        </div>
      </section>

      {/* 2. Pay Period & Payday Settings */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
        <h2 className="text-sm font-bold">Pay Period &amp; Payday</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              How are your pay dates calculated?
            </label>
            <select
              value={settings.payPeriodType}
              onChange={(e) =>
                updateSettings({
                  ...settings,
                  payPeriodType: e.target.value as PayPeriodType,
                })
              }
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
            >
              <option value="monthly_cutoff">
                Monthly Cutoff (e.g. 24th – 23rd)
              </option>
              <option value="calendar_month">Full Calendar Month (1st – End)</option>
              <option value="weekly">Weekly (Mon – Sun)</option>
              <option value="fortnightly">Every 2 Weeks</option>
              <option value="custom">Custom Dates</option>
            </select>
          </div>

          {settings.payPeriodType === 'monthly_cutoff' && (
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Cutoff Day of Month (e.g. 23 = 24th to 23rd)
              </label>
              <input
                type="number"
                min={1}
                max={28}
                value={settings.payPeriodCutoffDay}
                onChange={(e) =>
                  updateSettings({
                    ...settings,
                    payPeriodCutoffDay: Math.max(
                      1,
                      Math.min(28, parseInt(e.target.value || '23', 10))
                    ),
                  })
                }
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono font-bold"
              />
            </div>
          )}
        </div>

        {settings.payPeriodType === 'custom' && (
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="date"
              value={settings.customPeriodStart}
              onChange={(e) =>
                updateSettings({
                  ...settings,
                  customPeriodStart: e.target.value,
                })
              }
              className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
            />
            <input
              type="date"
              value={settings.customPeriodEnd}
              onChange={(e) =>
                updateSettings({
                  ...settings,
                  customPeriodEnd: e.target.value,
                })
              }
              className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
            />
          </div>
        )}

        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-0.5">
          <p className="font-medium text-slate-700 dark:text-slate-200">
            Current cycle: <span className="font-mono">{formatUKDate(previewPeriod.start)} – {formatUKDate(previewPeriod.end)}</span>
          </p>
          <p className="text-accent font-semibold">
            Next payday: <span className="font-mono">{formatUKDate(previewPeriod.payday)}</span> (last working day, 23rd in Dec)
          </p>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={settings.christmasPayday23}
              onChange={(e) =>
                updateSettings({
                  ...settings,
                  christmasPayday23: e.target.checked,
                })
              }
              className="w-4 h-4 rounded"
            />
            Payday is 23rd in December (last working day other months)
          </label>

          <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoDeductBreaks}
              onChange={(e) =>
                updateSettings({
                  ...settings,
                  autoDeductBreaks: e.target.checked,
                })
              }
              className="w-4 h-4 rounded"
            />
            Take unpaid break time off my paid hours
          </label>
        </div>
      </section>

      {/* 3. Personalisation: Name, Colour Palette & Theme */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3.5">
        <h2 className="text-sm font-bold">Personalisation</h2>

        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">
            Your Name
          </label>
          <input
            type="text"
            value={settings.displayName}
            onChange={(e) =>
              updateSettings({ ...settings, displayName: e.target.value })
            }
            placeholder="Cara"
            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            App title: <strong>{formatTrackerTitle(settings.displayName)}</strong>
          </p>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-500 mb-2">
            App Colour Palette
          </p>
          <div className="grid grid-cols-5 gap-2">
            {ACCENT_PALETTES.map((p) => {
              const selected = settings.accentPalette === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    updateSettings({
                      ...settings,
                      accentPalette: p.id as AccentPalette,
                    })
                  }
                  className={`min-h-[46px] rounded-xl border flex flex-col items-center justify-center gap-1 p-1.5 ${
                    selected
                      ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full"
                    style={{ backgroundColor: p.swatch }}
                  />
                  <span className="text-[10px] font-medium truncate w-full text-center">
                    {p.name.split(' ')[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'system', label: 'Auto', icon: Monitor },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() =>
                updateSettings({
                  ...settings,
                  theme: id as ThemePreference,
                })
              }
              className={`min-h-[42px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                settings.theme === id
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {!isInstalled && (isInstallable || isIOS) && (
          <button
            type="button"
            onClick={() => (isInstallable ? install() : setShowIOSGuide(true))}
            className="w-full min-h-[42px] rounded-xl bg-accent text-white text-xs font-semibold flex items-center justify-center gap-2"
          >
            <Smartphone className="w-4 h-4" />
            {isIOS ? 'Add to iPhone Home Screen' : 'Install App on Phone'}
          </button>
        )}
      </section>

      {/* 4. Accordions: Accessibility, Overtime/Weekend, Backup */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {/* Accessibility */}
        <div>
          <button
            type="button"
            onClick={() => toggleSection('accessibility')}
            className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-semibold"
          >
            <span>Accessibility Options</span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform ${
                openSection === 'accessibility' ? 'rotate-180' : ''
              }`}
            />
          </button>
          {openSection === 'accessibility' && (
            <div className="px-4 pb-4 space-y-3 text-xs">
              <div>
                <p className="font-medium text-slate-500 mb-1.5">Text Size</p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'normal', label: 'Normal' },
                      { id: 'large', label: 'Large' },
                      { id: 'xlarge', label: 'Extra Large' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateSettings({
                          ...settings,
                          textSize: opt.id as TextSizeOption,
                        })
                      }
                      className={`min-h-[38px] rounded-xl border font-semibold ${
                        settings.textSize === opt.id
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.highContrast}
                  onChange={(e) =>
                    updateSettings({
                      ...settings,
                      highContrast: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded"
                />
                High Contrast Mode (sharper colours &amp; text)
              </label>

              <label className="flex items-center gap-2.5 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.largeButtons}
                  onChange={(e) =>
                    updateSettings({
                      ...settings,
                      largeButtons: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded"
                />
                Larger Navigation Buttons
              </label>

              <label className="flex items-center gap-2.5 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.reducedMotion}
                  onChange={(e) =>
                    updateSettings({
                      ...settings,
                      reducedMotion: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded"
                />
                Reduce Motion / Animations
              </label>
            </div>
          )}
        </div>

        {/* Overtime & Weekend Rates */}
        <div>
          <button
            type="button"
            onClick={() => toggleSection('overtime')}
            className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-semibold"
          >
            <span>Overtime &amp; Weekend Pay</span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform ${
                openSection === 'overtime' ? 'rotate-180' : ''
              }`}
            />
          </button>
          {openSection === 'overtime' && (
            <div className="px-4 pb-4 space-y-3 text-xs">
              <label className="flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.overtimeEnabled}
                  onChange={(e) =>
                    updateSettings({
                      ...settings,
                      overtimeEnabled: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded"
                />
                Extra pay rate for weekly overtime
              </label>
              {settings.overtimeEnabled && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={overtimeRateText}
                    onFocus={() => {
                      focusedFieldRef.current = 'overtimeRate';
                    }}
                    onChange={(e) => {
                      setOvertimeRateText(e.target.value);
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v) && v >= 0) {
                        updateSettings({ ...settings, overtimeHourlyRate: v });
                      }
                    }}
                    onBlur={() => {
                      focusedFieldRef.current = null;
                      const v = parseFloat(overtimeRateText);
                      if (!Number.isNaN(v) && v >= 0) {
                        setOvertimeRateText(v.toFixed(2));
                      } else {
                        setOvertimeRateText(
                          settings.overtimeHourlyRate.toFixed(2)
                        );
                      }
                    }}
                    placeholder="Overtime £/hr"
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={overtimeThresholdText}
                    onFocus={() => {
                      focusedFieldRef.current = 'overtimeThreshold';
                    }}
                    onChange={(e) => {
                      setOvertimeThresholdText(e.target.value);
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v) && v >= 0) {
                        updateSettings({
                          ...settings,
                          overtimeWeeklyThresholdHours: v,
                        });
                      }
                    }}
                    onBlur={() => {
                      focusedFieldRef.current = null;
                      const v = parseFloat(overtimeThresholdText);
                      if (!Number.isNaN(v) && v >= 0) {
                        setOvertimeThresholdText(String(v));
                      } else {
                        setOvertimeThresholdText(
                          String(settings.overtimeWeeklyThresholdHours)
                        );
                      }
                    }}
                    placeholder="After X hrs/wk"
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 font-medium cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={settings.weekendRateEnabled}
                  onChange={(e) =>
                    updateSettings({
                      ...settings,
                      weekendRateEnabled: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded"
                />
                Different pay rate on Saturdays &amp; Sundays
              </label>
              {settings.weekendRateEnabled && (
                <input
                  type="text"
                  inputMode="decimal"
                  value={weekendRateText}
                  onFocus={() => {
                    focusedFieldRef.current = 'weekendRate';
                  }}
                  onChange={(e) => {
                    setWeekendRateText(e.target.value);
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v) && v >= 0) {
                      updateSettings({ ...settings, weekendHourlyRate: v });
                    }
                  }}
                  onBlur={() => {
                    focusedFieldRef.current = null;
                    const v = parseFloat(weekendRateText);
                    if (!Number.isNaN(v) && v >= 0) {
                      setWeekendRateText(v.toFixed(2));
                    } else {
                      setWeekendRateText(settings.weekendHourlyRate.toFixed(2));
                    }
                  }}
                  placeholder="Weekend £/hr"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              )}
            </div>
          )}
        </div>

        {/* Backup, Restore & Recently Deleted */}
        <div>
          <button
            type="button"
            onClick={() => toggleSection('backup')}
            className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-semibold"
          >
            <span>Backups &amp; Deleted Shifts</span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform ${
                openSection === 'backup' ? 'rotate-180' : ''
              }`}
            />
          </button>
          {openSection === 'backup' && (
            <div className="px-4 pb-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save Backup File
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Restore Backup
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportBackup}
                  className="hidden"
                />
              </div>
              {backupMessage && (
                <p className="text-xs font-medium text-accent">
                  {backupMessage}
                </p>
              )}

              {trash.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-500">
                      Recently Deleted ({trash.length})
                    </span>
                    <button
                      type="button"
                      onClick={emptyTrash}
                      className="text-rose-600"
                    >
                      Empty
                    </button>
                  </div>
                  {trash.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between text-xs py-1"
                    >
                      <span className="truncate">
                        {item.label} ({formatUKDate(item.deletedAt.slice(0, 10))})
                      </span>
                      <button
                        type="button"
                        onClick={() => restoreFromTrash(item.id)}
                        className="text-accent font-semibold flex items-center gap-1 shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="text-xs font-semibold text-rose-600"
                  >
                    Clear all data
                  </button>
                ) : (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        clearAllData();
                        setConfirmReset(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold"
                    >
                      Confirm Erase
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* iOS Guide Modal */}
      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-xl">
            <h3 className="text-base font-bold">Add to iPhone</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              1. Tap Safari&apos;s <strong>Share</strong> button.
              <br />
              2. Tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-accent text-white text-sm font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
