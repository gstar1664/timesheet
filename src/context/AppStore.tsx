import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  buildBackupPayload,
  createId,
  DEFAULT_SETTINGS,
  loadPersistedState,
  parseBackupPayload,
  PersistedState,
  savePersistedState,
} from '../db/indexedDb';
import {
  PayAdjustment,
  PaySettings,
  RateChangeRule,
  Shift,
  ShiftNote,
  ShiftStatus,
  TrashRecord,
  WorkSession,
} from '../types/shift';
import {
  addDaysToDateString,
  formatUKDate,
  parseLocalDate,
  toLocalDateString,
  toLocalTimeString,
} from '../utils/dateUtils';

interface UndoToastState {
  message: string;
  trashId: string;
}

interface AppStoreContextValue {
  isHydrated: boolean;
  shifts: Shift[];
  sessions: WorkSession[];
  adjustments: PayAdjustment[];
  settings: PaySettings;
  trash: TrashRecord[];
  undoToast: UndoToastState | null;
  dismissUndoToast: () => void;
  undoLastDelete: () => void;

  // Shifts
  addShift: (shiftInput: Omit<Shift, 'id' | 'createdAt' | 'updatedAt'>) => Shift;
  updateShift: (shift: Shift) => void;
  deleteShift: (shiftId: string) => void;
  duplicateShift: (shiftId: string, targetDate: string) => Shift | null;
  setShiftStatus: (shiftId: string, status: ShiftStatus) => void;
  confirmShiftCompleted: (shiftId: string) => void;
  unconfirmShift: (shiftId: string) => void;

  // Shift notes
  addShiftNote: (shiftId: string, text: string, isReminder: boolean) => void;
  updateShiftNote: (
    shiftId: string,
    noteId: string,
    text: string,
    isReminder: boolean
  ) => void;
  toggleShiftNoteCompleted: (shiftId: string, noteId: string) => void;
  deleteShiftNote: (shiftId: string, noteId: string) => void;

  // Clock In / Worked Hours
  clockIn: (options?: {
    shiftId?: string;
    workplace?: string;
    isSleepover?: boolean;
    sleepoverPayAmount?: number;
    sleepoverIncludesWorkingHours?: boolean;
    notes?: string;
  }) => WorkSession;
  clockOut: (sessionId: string, breakMinutes?: number, notes?: string) => void;
  addManualSession: (
    input: Omit<WorkSession, 'id' | 'createdAt' | 'updatedAt'>
  ) => WorkSession;
  updateSession: (session: WorkSession) => void;
  deleteSession: (sessionId: string) => void;

  // Adjustments & Settings
  addAdjustment: (input: Omit<PayAdjustment, 'id' | 'createdAt'>) => void;
  deleteAdjustment: (adjustmentId: string) => void;
  updateSettings: (nextSettings: PaySettings, rule?: RateChangeRule) => void;

  // Trash & Backup
  restoreFromTrash: (trashId: string) => void;
  emptyTrash: () => void;
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => void;
  clearAllData: () => void;
}

const AppStoreContext = createContext<AppStoreContextValue | null>(null);

export const AppStoreProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, setState] = useState<PersistedState>({
    shifts: [],
    sessions: [],
    adjustments: [],
    settings: DEFAULT_SETTINGS,
    trash: [],
  });
  const [isHydrated, setIsHydrated] = useState(false);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    loadPersistedState().then((loaded) => {
      if (!active) return;
      const nowMs = Date.now();
      const normalizedSessions = loaded.sessions.map((sess) => {
        if (sess.status === 'active' && !sess.clockOutTimestamp) {
          const startedMs = new Date(sess.clockInTimestamp).getTime();
          if (nowMs - startedMs > 18 * 60 * 60 * 1000) {
            return { ...sess, status: 'incomplete' as const };
          }
        }
        return sess;
      });
      setState({ ...loaded, sessions: normalizedSessions });
      setIsHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    savePersistedState(state);
  }, [state, isHydrated]);

  // Apply theme, colour palette, and accessibility attributes to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-palette', state.settings.accentPalette || 'emerald');
    root.setAttribute('data-text-size', state.settings.textSize || 'normal');
    root.setAttribute(
      'data-high-contrast',
      state.settings.highContrast ? 'true' : 'false'
    );
    root.setAttribute(
      'data-reduced-motion',
      state.settings.reducedMotion ? 'true' : 'false'
    );

    const applyTheme = () => {
      const pref = state.settings.theme;
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      const isDark = pref === 'dark' || (pref === 'system' && prefersDark);
      root.classList.toggle('dark', isDark);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', isDark ? '#020617' : '#F8FAFC');
      }
    };
    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [
    state.settings.theme,
    state.settings.accentPalette,
    state.settings.textSize,
    state.settings.highContrast,
    state.settings.reducedMotion,
  ]);

  const showUndoFor = useCallback((trashId: string, message: string) => {
    setUndoToast({ trashId, message });
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
    }, 8000);
  }, []);

  const dismissUndoToast = useCallback(() => {
    setUndoToast(null);
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
  }, []);

  const snapshotRates = (s: PaySettings) => ({
    baseHourlyRate: s.baseHourlyRate,
    sleepoverFixedRate: s.sleepoverFixedRate,
    sleepoverPayMode: s.sleepoverPayMode,
    sleepoverReplacedHours: s.sleepoverReplacedHours,
    overtimeHourlyRate: s.overtimeHourlyRate,
    weekendHourlyRate: s.weekendHourlyRate,
    weekendRateEnabled: s.weekendRateEnabled,
    autoDeductBreaks: s.autoDeductBreaks,
    capturedAt: new Date().toISOString(),
  });

  const buildSessionsFromShift = (
    shift: Shift,
    s: PaySettings
  ): WorkSession[] => {
    const now = new Date().toISOString();
    const resolvedMode =
      shift.sleepoverPayMode ??
      (shift.sleepoverIncludesWorkingHours ? 'hourly_plus_fee' : s.sleepoverPayMode);
    const resolvedReplacedHours =
      shift.sleepoverReplacedHours ?? s.sleepoverReplacedHours ?? 9;
    return shift.periods.map((p) => ({
      id: createId('ws'),
      shiftId: shift.id,
      title: shift.title,
      startDate: p.startDate,
      startTime: p.startTime,
      endDate: p.endDate,
      endTime: p.endTime,
      clockInTimestamp: parseLocalDate(p.startDate, p.startTime).toISOString(),
      clockOutTimestamp: parseLocalDate(p.endDate, p.endTime).toISOString(),
      breakMinutes: p.breakMinutes || 0,
      workplace: shift.workplace,
      isSleepover: shift.isSleepover,
      sleepoverPayAmount: shift.sleepoverPayAmount,
      sleepoverIncludesWorkingHours: resolvedMode === 'hourly_plus_fee',
      sleepoverPayMode: resolvedMode,
      sleepoverReplacedHours: resolvedReplacedHours,
      appliedHourlyRate: s.baseHourlyRate,
      appliedWeekendRate: s.weekendHourlyRate,
      appliedWeekendEnabled: s.weekendRateEnabled,
      appliedAutoDeductBreaks: s.autoDeductBreaks,
      status: 'completed',
      createdAt: now,
      updatedAt: now,
    }));
  };

  const addShift = useCallback(
    (shiftInput: Omit<Shift, 'id' | 'createdAt' | 'updatedAt'>): Shift => {
      const now = new Date().toISOString();
      const newShift: Shift = {
        ...shiftInput,
        id: createId('sh'),
        appliedRates:
          shiftInput.status === 'completed'
            ? shiftInput.appliedRates || snapshotRates(state.settings)
            : shiftInput.appliedRates,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => {
        const autoSessions =
          newShift.status === 'completed'
            ? buildSessionsFromShift(newShift, prev.settings)
            : [];
        return {
          ...prev,
          shifts: [...prev.shifts, newShift],
          sessions: [...autoSessions, ...prev.sessions],
        };
      });
      return newShift;
    },
    [state.settings]
  );

  const updateShift = useCallback((updated: Shift) => {
    setState((prev) => {
      const now = new Date().toISOString();
      const prevShift = prev.shifts.find((s) => s.id === updated.id);
      const nextShift: Shift = {
        ...updated,
        appliedRates:
          updated.status === 'completed'
            ? updated.appliedRates || snapshotRates(prev.settings)
            : updated.appliedRates,
        updatedAt: now,
      };
      const linkedSessions = prev.sessions.filter(
        (sess) => sess.shiftId === updated.id
      );
      const hasLinked = linkedSessions.some((sess) => sess.status === 'completed');
      let nextSessions = prev.sessions;

      if (nextShift.status === 'scheduled' || nextShift.status === 'cancelled') {
        nextSessions = prev.sessions.filter(
          (sess) => sess.shiftId !== updated.id
        );
      } else if (nextShift.status === 'completed') {
        const periodsChanged =
          !prevShift ||
          JSON.stringify(prevShift.periods) !== JSON.stringify(nextShift.periods);
        if (!hasLinked) {
          nextSessions = [
            ...buildSessionsFromShift(nextShift, prev.settings),
            ...prev.sessions,
          ];
        } else if (periodsChanged) {
          const remaining = prev.sessions.filter(
            (sess) => sess.shiftId !== updated.id
          );
          nextSessions = [
            ...buildSessionsFromShift(nextShift, prev.settings),
            ...remaining,
          ];
        } else {
          nextSessions = prev.sessions.map((sess) =>
            sess.shiftId === updated.id
              ? {
                  ...sess,
                  title: nextShift.title,
                  workplace: nextShift.workplace,
                  isSleepover: nextShift.isSleepover,
                  sleepoverPayAmount: nextShift.sleepoverPayAmount,
                  sleepoverIncludesWorkingHours:
                    nextShift.sleepoverIncludesWorkingHours,
                  sleepoverPayMode: nextShift.sleepoverPayMode,
                  sleepoverReplacedHours: nextShift.sleepoverReplacedHours,
                  updatedAt: now,
                }
              : sess
          );
        }
      }
      return {
        ...prev,
        shifts: prev.shifts.map((s) => (s.id === updated.id ? nextShift : s)),
        sessions: nextSessions,
      };
    });
  }, []);

  const deleteShift = useCallback(
    (shiftId: string) => {
      const target = state.shifts.find((s) => s.id === shiftId);
      if (!target) return;
      const trashItem: TrashRecord = {
        id: createId('tr'),
        kind: 'shift',
        label: `${target.title} (${formatUKDate(target.date)})`,
        deletedAt: new Date().toISOString(),
        payload: target,
      };
      setState((prev) => ({
        ...prev,
        shifts: prev.shifts.filter((s) => s.id !== shiftId),
        // Remove linked worked sessions so deleted shift doesn't linger in totals
        sessions: prev.sessions.filter((sess) => sess.shiftId !== shiftId),
        trash: [trashItem, ...prev.trash].slice(0, 30),
      }));
      showUndoFor(trashItem.id, `Deleted "${target.title}"`);
    },
    [state.shifts, showUndoFor]
  );

  const duplicateShift = useCallback(
    (shiftId: string, targetDate: string): Shift | null => {
      const src = state.shifts.find((s) => s.id === shiftId);
      if (!src) return null;
      const now = new Date().toISOString();
      const dayDelta = Math.round(
        (new Date(targetDate + 'T12:00:00').getTime() -
          new Date(src.date + 'T12:00:00').getTime()) /
          86400000
      );
      const copied: Shift = {
        ...src,
        id: createId('sh'),
        date: targetDate,
        status: 'scheduled',
        appliedRates: undefined,
        periods: src.periods.map((p) => ({
          ...p,
          id: createId('per'),
          startDate: addDaysToDateString(p.startDate, dayDelta),
          endDate: addDaysToDateString(p.endDate, dayDelta),
        })),
        notes: src.notes.map((n) => ({
          ...n,
          id: createId('note'),
          completed: false,
          createdAt: now,
          updatedAt: now,
        })),
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        shifts: [...prev.shifts, copied],
      }));
      return copied;
    },
    [state.shifts]
  );

  const confirmShiftCompleted = useCallback((shiftId: string) => {
    setState((prev) => {
      const target = prev.shifts.find((s) => s.id === shiftId);
      if (!target) return prev;
      const now = new Date().toISOString();
      const hasCompletedSession = prev.sessions.some(
        (sess) => sess.shiftId === shiftId && sess.status === 'completed'
      );
      const newSessions = hasCompletedSession
        ? []
        : buildSessionsFromShift(target, prev.settings);

      return {
        ...prev,
        shifts: prev.shifts.map((s) =>
          s.id === shiftId
            ? {
                ...s,
                status: 'completed',
                appliedRates: s.appliedRates || snapshotRates(prev.settings),
                updatedAt: now,
              }
            : s
        ),
        sessions: [...newSessions, ...prev.sessions],
      };
    });
  }, []);

  const unconfirmShift = useCallback((shiftId: string) => {
    setState((prev) => ({
      ...prev,
      shifts: prev.shifts.map((s) =>
        s.id === shiftId
          ? { ...s, status: 'scheduled', updatedAt: new Date().toISOString() }
          : s
      ),
      sessions: prev.sessions.filter((sess) => sess.shiftId !== shiftId),
    }));
  }, []);

  const setShiftStatus = useCallback(
    (shiftId: string, status: ShiftStatus) => {
      if (status === 'completed') {
        confirmShiftCompleted(shiftId);
        return;
      }
      if (status === 'scheduled') {
        unconfirmShift(shiftId);
        return;
      }
      setState((prev) => ({
        ...prev,
        shifts: prev.shifts.map((s) =>
          s.id === shiftId
            ? { ...s, status, updatedAt: new Date().toISOString() }
            : s
        ),
      }));
    },
    [confirmShiftCompleted, unconfirmShift]
  );

  const addShiftNote = useCallback(
    (shiftId: string, text: string, isReminder: boolean) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const now = new Date().toISOString();
      const note: ShiftNote = {
        id: createId('note'),
        text: trimmed,
        isReminder,
        completed: false,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        shifts: prev.shifts.map((s) =>
          s.id === shiftId
            ? { ...s, notes: [...s.notes, note], updatedAt: now }
            : s
        ),
      }));
    },
    []
  );

  const updateShiftNote = useCallback(
    (shiftId: string, noteId: string, text: string, isReminder: boolean) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        shifts: prev.shifts.map((s) =>
          s.id === shiftId
            ? {
                ...s,
                notes: s.notes.map((n) =>
                  n.id === noteId
                    ? { ...n, text: trimmed, isReminder, updatedAt: now }
                    : n
                ),
                updatedAt: now,
              }
            : s
        ),
      }));
    },
    []
  );

  const toggleShiftNoteCompleted = useCallback(
    (shiftId: string, noteId: string) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        shifts: prev.shifts.map((s) =>
          s.id === shiftId
            ? {
                ...s,
                notes: s.notes.map((n) =>
                  n.id === noteId
                    ? { ...n, completed: !n.completed, updatedAt: now }
                    : n
                ),
                updatedAt: now,
              }
            : s
        ),
      }));
    },
    []
  );

  const deleteShiftNote = useCallback((shiftId: string, noteId: string) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      shifts: prev.shifts.map((s) =>
        s.id === shiftId
          ? {
              ...s,
              notes: s.notes.filter((n) => n.id !== noteId),
              updatedAt: now,
            }
          : s
      ),
    }));
  }, []);

  const clockIn = useCallback(
    (options?: {
      shiftId?: string;
      workplace?: string;
      isSleepover?: boolean;
      sleepoverPayAmount?: number;
      sleepoverIncludesWorkingHours?: boolean;
      notes?: string;
    }): WorkSession => {
      const now = new Date();
      const iso = now.toISOString();
      const linkedShift = options?.shiftId
        ? state.shifts.find((s) => s.id === options.shiftId)
        : undefined;

      const session: WorkSession = {
        id: createId('ws'),
        shiftId: options?.shiftId,
        title: linkedShift?.title,
        startDate: toLocalDateString(now),
        startTime: toLocalTimeString(now),
        clockInTimestamp: iso,
        breakMinutes: 0,
        workplace:
          options?.workplace ??
          linkedShift?.workplace ??
          state.settings.defaultWorkplace ??
          '',
        notes: options?.notes || '',
        isSleepover: options?.isSleepover ?? linkedShift?.isSleepover ?? false,
        sleepoverPayAmount:
          options?.sleepoverPayAmount ??
          linkedShift?.sleepoverPayAmount ??
          state.settings.sleepoverFixedRate,
        sleepoverIncludesWorkingHours:
          options?.sleepoverIncludesWorkingHours ??
          linkedShift?.sleepoverIncludesWorkingHours ??
          true,
        appliedHourlyRate: state.settings.baseHourlyRate,
        appliedWeekendRate: state.settings.weekendHourlyRate,
        appliedWeekendEnabled: state.settings.weekendRateEnabled,
        appliedAutoDeductBreaks: state.settings.autoDeductBreaks,
        status: 'active',
        createdAt: iso,
        updatedAt: iso,
      };

      setState((prev) => ({
        ...prev,
        sessions: [session, ...prev.sessions],
        shifts: options?.shiftId
          ? prev.shifts.map((s) =>
              s.id === options.shiftId && s.status === 'scheduled'
                ? { ...s, status: 'in_progress', updatedAt: iso }
                : s
            )
          : prev.shifts,
      }));
      return session;
    },
    [state.shifts, state.settings]
  );

  const clockOut = useCallback(
    (sessionId: string, breakMinutes = 0, notes?: string) => {
      const now = new Date();
      const iso = now.toISOString();
      setState((prev) => {
        const target = prev.sessions.find((s) => s.id === sessionId);
        if (!target) return prev;
        const nextSessions = prev.sessions.map((s) => {
          if (s.id !== sessionId) return s;
          return {
            ...s,
            endDate: toLocalDateString(now),
            endTime: toLocalTimeString(now),
            clockOutTimestamp: iso,
            breakMinutes: Math.max(0, breakMinutes),
            notes: notes !== undefined ? notes : s.notes,
            appliedHourlyRate: s.appliedHourlyRate ?? prev.settings.baseHourlyRate,
            appliedWeekendRate: s.appliedWeekendRate ?? prev.settings.weekendHourlyRate,
            appliedWeekendEnabled:
              s.appliedWeekendEnabled ?? prev.settings.weekendRateEnabled,
            appliedAutoDeductBreaks:
              s.appliedAutoDeductBreaks ?? prev.settings.autoDeductBreaks,
            status: 'completed' as const,
            updatedAt: iso,
          };
        });

        const nextShifts = target.shiftId
          ? prev.shifts.map((sh) =>
              sh.id === target.shiftId
                ? {
                    ...sh,
                    status: 'completed' as const,
                    appliedRates: sh.appliedRates || snapshotRates(prev.settings),
                    updatedAt: iso,
                  }
                : sh
            )
          : prev.shifts;

        return {
          ...prev,
          sessions: nextSessions,
          shifts: nextShifts,
        };
      });
    },
    []
  );

  const addManualSession = useCallback(
    (input: Omit<WorkSession, 'id' | 'createdAt' | 'updatedAt'>): WorkSession => {
      const now = new Date().toISOString();
      const newSess: WorkSession = {
        ...input,
        id: createId('ws'),
        appliedHourlyRate:
          input.appliedHourlyRate ?? state.settings.baseHourlyRate,
        appliedWeekendRate:
          input.appliedWeekendRate ?? state.settings.weekendHourlyRate,
        appliedWeekendEnabled:
          input.appliedWeekendEnabled ?? state.settings.weekendRateEnabled,
        appliedAutoDeductBreaks:
          input.appliedAutoDeductBreaks ?? state.settings.autoDeductBreaks,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        sessions: [newSess, ...prev.sessions],
        shifts:
          input.shiftId && input.status === 'completed'
            ? prev.shifts.map((sh) =>
                sh.id === input.shiftId
                  ? {
                      ...sh,
                      status: 'completed',
                      appliedRates: sh.appliedRates || snapshotRates(prev.settings),
                      updatedAt: now,
                    }
                  : sh
              )
            : prev.shifts,
      }));
      return newSess;
    },
    [state.settings]
  );

  const updateSession = useCallback((updated: WorkSession) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === updated.id
          ? {
              ...updated,
              appliedHourlyRate:
                updated.appliedHourlyRate ?? prev.settings.baseHourlyRate,
              appliedWeekendRate:
                updated.appliedWeekendRate ?? prev.settings.weekendHourlyRate,
              appliedWeekendEnabled:
                updated.appliedWeekendEnabled ?? prev.settings.weekendRateEnabled,
              appliedAutoDeductBreaks:
                updated.appliedAutoDeductBreaks ?? prev.settings.autoDeductBreaks,
              updatedAt: now,
            }
          : s
      ),
      shifts:
        updated.shiftId && updated.status === 'completed'
          ? prev.shifts.map((sh) =>
              sh.id === updated.shiftId && sh.status !== 'completed'
                ? {
                    ...sh,
                    status: 'completed',
                    appliedRates: sh.appliedRates || snapshotRates(prev.settings),
                    updatedAt: now,
                  }
                : sh
            )
          : prev.shifts,
    }));
  }, []);

  const deleteSession = useCallback(
    (sessionId: string) => {
      const target = state.sessions.find((s) => s.id === sessionId);
      if (!target) return;
      const trashItem: TrashRecord = {
        id: createId('tr'),
        kind: 'session',
        label: `Worked hours (${formatUKDate(target.startDate)} ${target.startTime})`,
        deletedAt: new Date().toISOString(),
        payload: target,
      };
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.filter((s) => s.id !== sessionId),
        trash: [trashItem, ...prev.trash].slice(0, 30),
      }));
      showUndoFor(
        trashItem.id,
        `Deleted hours (${formatUKDate(target.startDate)})`
      );
    },
    [state.sessions, showUndoFor]
  );

  const addAdjustment = useCallback(
    (input: Omit<PayAdjustment, 'id' | 'createdAt'>) => {
      const item: PayAdjustment = {
        ...input,
        id: createId('adj'),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        adjustments: [item, ...prev.adjustments],
      }));
    },
    []
  );

  const deleteAdjustment = useCallback(
    (adjustmentId: string) => {
      const target = state.adjustments.find((a) => a.id === adjustmentId);
      if (!target) return;
      const trashItem: TrashRecord = {
        id: createId('tr'),
        kind: 'adjustment',
        label: `${target.description} (${formatUKDate(target.date)})`,
        deletedAt: new Date().toISOString(),
        payload: target,
      };
      setState((prev) => ({
        ...prev,
        adjustments: prev.adjustments.filter((a) => a.id !== adjustmentId),
        trash: [trashItem, ...prev.trash].slice(0, 30),
      }));
      showUndoFor(trashItem.id, `Deleted "${target.description}"`);
    },
    [state.adjustments, showUndoFor]
  );

  const updateSettings = useCallback(
    (nextSettings: PaySettings, rule: RateChangeRule = 'future_only') => {
      setState((prev) => {
        const oldSnap = snapshotRates(prev.settings);
        const newSnap = snapshotRates(nextSettings);

        if (rule === 'recalculate_all') {
          return {
            ...prev,
            settings: nextSettings,
            shifts: prev.shifts.map((sh) => ({
              ...sh,
              sleepoverPayAmount: sh.isSleepover
                ? nextSettings.sleepoverFixedRate
                : sh.sleepoverPayAmount,
              sleepoverPayMode: sh.isSleepover
                ? nextSettings.sleepoverPayMode
                : sh.sleepoverPayMode,
              sleepoverIncludesWorkingHours: sh.isSleepover
                ? nextSettings.sleepoverPayMode === 'hourly_plus_fee'
                : sh.sleepoverIncludesWorkingHours,
              sleepoverReplacedHours: sh.isSleepover
                ? nextSettings.sleepoverReplacedHours
                : sh.sleepoverReplacedHours,
              appliedRates: sh.status === 'completed' ? newSnap : undefined,
            })),
            sessions: prev.sessions.map((sess) => ({
              ...sess,
              appliedHourlyRate: nextSettings.baseHourlyRate,
              appliedWeekendRate: nextSettings.weekendHourlyRate,
              appliedWeekendEnabled: nextSettings.weekendRateEnabled,
              appliedAutoDeductBreaks: nextSettings.autoDeductBreaks,
              sleepoverPayAmount: sess.isSleepover
                ? nextSettings.sleepoverFixedRate
                : sess.sleepoverPayAmount,
              sleepoverPayMode: sess.isSleepover
                ? nextSettings.sleepoverPayMode
                : sess.sleepoverPayMode,
              sleepoverIncludesWorkingHours: sess.isSleepover
                ? nextSettings.sleepoverPayMode === 'hourly_plus_fee'
                : sess.sleepoverIncludesWorkingHours,
              sleepoverReplacedHours: sess.isSleepover
                ? nextSettings.sleepoverReplacedHours
                : sess.sleepoverReplacedHours,
            })),
          };
        }

        const sleepRuleChanged =
          prev.settings.sleepoverPayMode !== nextSettings.sleepoverPayMode ||
          prev.settings.sleepoverReplacedHours !==
            nextSettings.sleepoverReplacedHours ||
          prev.settings.sleepoverFixedRate !== nextSettings.sleepoverFixedRate;

        return {
          ...prev,
          settings: nextSettings,
          shifts: prev.shifts.map((sh) => {
            if (sh.status === 'completed') {
              return !sh.appliedRates ? { ...sh, appliedRates: oldSnap } : sh;
            }
            if (sleepRuleChanged && sh.isSleepover && sh.status !== 'cancelled') {
              return {
                ...sh,
                sleepoverPayMode: nextSettings.sleepoverPayMode,
                sleepoverIncludesWorkingHours:
                  nextSettings.sleepoverPayMode === 'hourly_plus_fee',
                sleepoverReplacedHours: nextSettings.sleepoverReplacedHours,
                sleepoverPayAmount:
                  prev.settings.sleepoverFixedRate !==
                  nextSettings.sleepoverFixedRate
                    ? nextSettings.sleepoverFixedRate
                    : sh.sleepoverPayAmount,
              };
            }
            return sh;
          }),
          sessions: prev.sessions.map((sess) =>
            sess.status === 'completed' && sess.appliedHourlyRate === undefined
              ? {
                  ...sess,
                  appliedHourlyRate: prev.settings.baseHourlyRate,
                  appliedWeekendRate: prev.settings.weekendHourlyRate,
                  appliedWeekendEnabled: prev.settings.weekendRateEnabled,
                  appliedAutoDeductBreaks: prev.settings.autoDeductBreaks,
                }
              : sess
          ),
        };
      });
    },
    []
  );

  const restoreFromTrash = useCallback((trashId: string) => {
    setState((prev) => {
      const record = prev.trash.find((t) => t.id === trashId);
      if (!record) return prev;
      const nextTrash = prev.trash.filter((t) => t.id !== trashId);
      if (record.kind === 'shift') {
        return {
          ...prev,
          shifts: [...prev.shifts, record.payload as Shift],
          trash: nextTrash,
        };
      }
      if (record.kind === 'session') {
        return {
          ...prev,
          sessions: [record.payload as WorkSession, ...prev.sessions],
          trash: nextTrash,
        };
      }
      return {
        ...prev,
        adjustments: [record.payload as PayAdjustment, ...prev.adjustments],
        trash: nextTrash,
      };
    });
  }, []);

  const undoLastDelete = useCallback(() => {
    if (!undoToast) return;
    restoreFromTrash(undoToast.trashId);
    dismissUndoToast();
  }, [undoToast, restoreFromTrash, dismissUndoToast]);

  const emptyTrash = useCallback(() => {
    setState((prev) => ({ ...prev, trash: [] }));
  }, []);

  const exportBackupJson = useCallback(() => {
    const payload = buildBackupPayload(state);
    return JSON.stringify(payload, null, 2);
  }, [state]);

  const importBackupJson = useCallback((jsonText: string) => {
    const data = parseBackupPayload(jsonText);
    setState({
      shifts: data.shifts,
      sessions: data.sessions,
      adjustments: data.adjustments,
      settings: data.settings,
      trash: [],
    });
  }, []);

  const clearAllData = useCallback(() => {
    setState((prev) => ({
      shifts: [],
      sessions: [],
      adjustments: [],
      settings: { ...DEFAULT_SETTINGS, theme: prev.settings.theme },
      trash: [],
    }));
  }, []);

  return (
    <AppStoreContext.Provider
      value={{
        isHydrated,
        shifts: state.shifts,
        sessions: state.sessions,
        adjustments: state.adjustments,
        settings: state.settings,
        trash: state.trash,
        undoToast,
        dismissUndoToast,
        undoLastDelete,
        addShift,
        updateShift,
        deleteShift,
        duplicateShift,
        setShiftStatus,
        confirmShiftCompleted,
        unconfirmShift,
        addShiftNote,
        updateShiftNote,
        toggleShiftNoteCompleted,
        deleteShiftNote,
        clockIn,
        clockOut,
        addManualSession,
        updateSession,
        deleteSession,
        addAdjustment,
        deleteAdjustment,
        updateSettings,
        restoreFromTrash,
        emptyTrash,
        exportBackupJson,
        importBackupJson,
        clearAllData,
      }}
    >
      {children}
    </AppStoreContext.Provider>
  );
};

export function useAppStore(): AppStoreContextValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) {
    throw new Error('useAppStore must be used inside AppStoreProvider');
  }
  return ctx;
}
