import React, { useEffect, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  Home,
  Plus,
  PoundSterling,
  RotateCcw,
  Settings as SettingsIcon,
  WifiOff,
  X,
} from 'lucide-react';
import { PayRateModal } from './components/PayRateModal';
import { ShiftDetailSheet } from './components/ShiftDetailSheet';
import { ShiftModal } from './components/ShiftModal';
import { AppStoreProvider, useAppStore } from './context/AppStore';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { NavTab, Shift } from './types/shift';
import { formatTrackerTitle } from './utils/shiftStyles';
import { CalendarView } from './views/CalendarView';
import { EarningsView } from './views/EarningsView';
import { HomeView } from './views/HomeView';
import { SettingsView } from './views/SettingsView';
import { TimesheetView } from './views/TimesheetView';

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
  { id: 'timesheet', label: 'Worked', icon: Clock },
  { id: 'earnings', label: 'Pay', icon: PoundSterling },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

const AppShell: React.FC = () => {
  const {
    isHydrated,
    sessions,
    settings,
    undoToast,
    undoLastDelete,
    dismissUndoToast,
  } = useAppStore();
  const isOnline = useOnlineStatus();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [shiftModalDate, setShiftModalDate] = useState<string | undefined>(
    undefined
  );
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [selectedShiftId, setSelectedShiftId] = useState<string | null>(null);
  const [rateModalOpen, setRateModalOpen] = useState(false);

  const trackerTitle = formatTrackerTitle(settings.displayName);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  useEffect(() => {
    document.title = trackerTitle;
  }, [trackerTitle]);

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  };

  const openAddShift = (date?: string) => {
    setEditingShift(null);
    setShiftModalDate(date);
    setShiftModalOpen(true);
  };

  const openEditShift = (shift: Shift) => {
    setEditingShift(shift);
    setShiftModalDate(shift.date);
    setShiftModalOpen(true);
  };

  const incompleteCount = sessions.filter((s) => s.status === 'incomplete').length;
  const bigButtons = settings.largeButtons;

  if (!isHydrated) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <p className="text-sm font-semibold text-slate-500">
          Loading {trackerTitle}...
        </p>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col ${
        settings.highContrast ? 'contrast-125' : ''
      }`}
    >
      {/* Top Header */}
      <header className="sticky top-0 z-30 h-13 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 pt-safe">
        <div className="max-w-6xl mx-auto h-full px-3.5 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => handleSelectTab('home')}
            className="text-base sm:text-lg font-extrabold font-display tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            {trackerTitle}
          </button>

          <nav
            className="hidden md:flex items-center gap-6"
            aria-label="Primary navigation"
          >
            {NAV_ITEMS.map(({ id, label }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectTab(id)}
                  className={`min-h-[40px] px-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'border-accent text-slate-900 dark:text-slate-100 font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {label}
                  {id === 'timesheet' && incompleteCount > 0
                    ? ` (${incompleteCount})`
                    : ''}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => openAddShift()}
            className={`${
              bigButtons ? 'min-h-[42px] px-4' : 'min-h-[36px] px-3'
            } py-1.5 rounded-xl bg-accent text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0`}
          >
            <Plus className="w-4 h-4" />
            Add Shift
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 py-3.5 sm:py-5 pb-20 md:pb-8">
        {activeTab === 'home' && (
          <HomeView
            onNavigate={handleSelectTab}
            onAddShift={openAddShift}
            onEditShift={openEditShift}
            onSelectShift={setSelectedShiftId}
            onOpenRateModal={() => setRateModalOpen(true)}
          />
        )}
        {activeTab === 'calendar' && (
          <CalendarView
            onAddShift={openAddShift}
            onEditShift={openEditShift}
            onSelectShift={setSelectedShiftId}
          />
        )}
        {activeTab === 'timesheet' && <TimesheetView />}
        {activeTab === 'earnings' && (
          <EarningsView onOpenRateModal={() => setRateModalOpen(true)} />
        )}
        {activeTab === 'settings' && <SettingsView />}
      </main>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="fixed bottom-18 md:bottom-4 left-3 z-40 flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg">
          <WifiOff className="w-3.5 h-3.5" />
          Offline Mode
        </div>
      )}

      {/* Undo Toast */}
      {undoToast && (
        <div className="fixed bottom-18 md:bottom-5 right-3 z-50 flex items-center gap-3 rounded-xl bg-slate-900 dark:bg-slate-800 border border-slate-700 text-white px-3.5 py-2.5 text-xs shadow-xl">
          <span>{undoToast.message}</span>
          <button
            type="button"
            onClick={undoLastDelete}
            className="font-bold text-emerald-400 flex items-center gap-1 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Undo
          </button>
          <button
            type="button"
            onClick={dismissUndoToast}
            className="text-slate-400"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
        aria-label="Mobile navigation"
      >
        <div
          className={`grid grid-cols-5 ${
            bigButtons ? 'h-16' : 'h-14'
          } items-center`}
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectTab(id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 relative ${
                  active
                    ? 'text-accent font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold tracking-tight">
                  {label}
                </span>
                {id === 'timesheet' && incompleteCount > 0 && (
                  <span className="absolute top-1 right-3.5 text-[10px] font-mono font-bold text-rose-600 dark:text-rose-400">
                    {incompleteCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <ShiftModal
        isOpen={shiftModalOpen}
        onClose={() => setShiftModalOpen(false)}
        initialDate={shiftModalDate}
        editingShift={editingShift}
      />

      <ShiftDetailSheet
        shiftId={selectedShiftId}
        onClose={() => setSelectedShiftId(null)}
        onEditShift={openEditShift}
      />

      <PayRateModal
        isOpen={rateModalOpen}
        onClose={() => setRateModalOpen(false)}
      />
    </div>
  );
};

export default function App() {
  return (
    <AppStoreProvider>
      <AppShell />
    </AppStoreProvider>
  );
}
