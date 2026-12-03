import {
  AppBackupData,
  PayAdjustment,
  PaySettings,
  Shift,
  TrashRecord,
  WorkSession,
} from '../types/shift';
import { toLocalDateString } from '../utils/dateUtils';

const DB_NAME = 'cara_shift_tracker_db';
const DB_VERSION = 1;
const STORE_KEY = 'app_state_v2';
const FALLBACK_LS_KEY = 'cara_shift_tracker_state_v2';

export interface PersistedState {
  shifts: Shift[];
  sessions: WorkSession[];
  adjustments: PayAdjustment[];
  settings: PaySettings;
  trash: TrashRecord[];
}

export const DEFAULT_SETTINGS: PaySettings = {
  displayName: 'Cara',
  accentPalette: 'emerald',
  textSize: 'normal',
  highContrast: false,
  reducedMotion: false,
  largeButtons: false,
  currencySymbol: '£',
  currencyCode: 'GBP',
  baseHourlyRate: 13.5,
  sleepoverFixedRate: 45.0,
  sleepoverPayMode: 'fee_replaces_hours',
  sleepoverReplacedHours: 9,
  estimatedTaxNiRate: 20,
  overtimeEnabled: false,
  overtimeHourlyRate: 18.0,
  overtimeWeeklyThresholdHours: 40,
  weekendRateEnabled: false,
  weekendHourlyRate: 16.0,
  autoDeductBreaks: true,
  payPeriodType: 'monthly_cutoff',
  payPeriodCutoffDay: 23,
  christmasPayday23: true,
  payPeriodAnchorDate: toLocalDateString(new Date()),
  customPeriodStart: '',
  customPeriodEnd: '',
  theme: 'light',
  defaultWorkplace: '',
};

function getInitialState(): PersistedState {
  return {
    shifts: [],
    sessions: [],
    adjustments: [],
    settings: DEFAULT_SETTINGS,
    trash: [],
  };
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('kv')) {
        db.createObjectStore('kv');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

export async function loadPersistedState(): Promise<PersistedState> {
  try {
    const db = await openDB();
    const result = await new Promise<PersistedState | undefined>(
      (resolve, reject) => {
        const tx = db.transaction('kv', 'readonly');
        const store = tx.objectStore('kv');
        const req = store.get(STORE_KEY);
        req.onsuccess = () => resolve(req.result as PersistedState | undefined);
        req.onerror = () => reject(req.error);
      }
    );
    db.close();
    if (result) {
      return {
        shifts: result.shifts || [],
        sessions: result.sessions || [],
        adjustments: result.adjustments || [],
        settings: { ...DEFAULT_SETTINGS, ...(result.settings || {}) },
        trash: result.trash || [],
      };
    }
  } catch {
    // Fall back to localStorage
  }

  try {
    const raw = window.localStorage.getItem(FALLBACK_LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        shifts: parsed.shifts || [],
        sessions: parsed.sessions || [],
        adjustments: parsed.adjustments || [],
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
        trash: parsed.trash || [],
      };
    }
  } catch {
    // Ignore read error
  }

  return getInitialState();
}

export async function savePersistedState(state: PersistedState): Promise<void> {
  try {
    window.localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota failure
  }

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      const store = tx.objectStore('kv');
      const req = store.put(state, STORE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // Already persisted in localStorage
  }
}

export function buildBackupPayload(state: PersistedState): AppBackupData {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    shifts: state.shifts,
    sessions: state.sessions,
    adjustments: state.adjustments,
    settings: state.settings,
  };
}

export function parseBackupPayload(jsonText: string): AppBackupData {
  const parsed = JSON.parse(jsonText) as Partial<AppBackupData>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup file format.');
  }
  if (!Array.isArray(parsed.shifts) || !Array.isArray(parsed.sessions)) {
    throw new Error('Backup file is missing shifts or hours records.');
  }
  return {
    version: parsed.version || 2,
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    shifts: parsed.shifts,
    sessions: parsed.sessions,
    adjustments: Array.isArray(parsed.adjustments) ? parsed.adjustments : [],
    settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
  };
}

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
