import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CalendarClock,
  CalendarDays,
  Database,
  LayoutDashboard,
  Menu,
  Play,
  Users,
  X,
} from 'lucide-react';
import { ConflictsView } from './components/ConflictsView';
import { CoursesView } from './components/CoursesView';
import { DashboardView } from './components/DashboardView';
import { DataManagementView } from './components/DataManagementView';
import { GenerateView } from './components/GenerateView';
import { RoomsView } from './components/RoomsView';
import { TeachersView } from './components/TeachersView';
import { TimeSlotsView } from './components/TimeSlotsView';
import { TimetableGridView } from './components/TimetableGridView';
import { Toast, type ToastMessage } from './components/ui/Toast';
import type { AppState } from './types';
import { api } from './utils/api';

type TabId =
  | 'dashboard'
  | 'generate'
  | 'grid'
  | 'conflicts'
  | 'teachers'
  | 'courses'
  | 'rooms'
  | 'timeslots'
  | 'data';

const NAV_GROUPS: {
  heading: string;
  items: { id: TabId; label: string; icon: typeof LayoutDashboard }[];
}[] = [
  {
    heading: 'Scheduling',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'generate', label: 'Generate Timetable', icon: Play },
      { id: 'grid', label: 'Timetable Grid', icon: CalendarDays },
      { id: 'conflicts', label: 'Conflict Detection', icon: AlertTriangle },
    ],
  },
  {
    heading: 'Resources',
    items: [
      { id: 'teachers', label: 'Teachers', icon: Users },
      { id: 'courses', label: 'Courses', icon: BookOpen },
      { id: 'rooms', label: 'Classrooms & Labs', icon: Building2 },
      { id: 'timeslots', label: 'Time Slots', icon: CalendarClock },
    ],
  },
  {
    heading: 'System',
    items: [{ id: 'data', label: 'Data Management', icon: Database }],
  },
];

const TAB_TITLES: Record<TabId, string> = {
  dashboard: 'Dashboard',
  generate: 'Generate Timetable',
  grid: 'Timetable Grid',
  conflicts: 'Conflict Detection',
  teachers: 'Teachers',
  courses: 'Courses',
  rooms: 'Classrooms & Labs',
  timeslots: 'Time Slots',
  data: 'Data Management',
};

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [logoError, setLogoError] = useState(false);

  const notify = useCallback((kind: 'success' | 'error', text: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToast({ id, kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  }, []);

  const loadState = useCallback(async () => {
    try {
      setLoadError(null);
      const data = await api.getState();
      setState(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to scheduling server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleNavigate = (tab: string) => {
    setActiveTab(tab as TabId);
    setMobileMenuOpen(false);
  };

  const handleActivateTimetable = async (id: string) => {
    try {
      const next = await api.activateTimetable(id);
      setState(next);
      notify('success', 'Active timetable switched.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to switch timetable.');
    }
  };

  const handleDeleteTimetable = async (id: string) => {
    try {
      const next = await api.deleteTimetable(id);
      setState(next);
      notify('success', 'Saved timetable deleted.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete timetable.');
    }
  };

  const criticalConflicts = state?.conflicts.filter((c) => c.severity === 'critical').length ?? 0;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <div className="flex items-center gap-3 overflow-hidden">
            {!logoError ? (
              <img
                src="/src/assets/images/institution_logo_1798044311878.jpg"
                alt="AI Timetable Generator emblem"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="h-9 w-9 shrink-0 rounded-md border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue-700 font-display text-sm font-bold text-white">
                AT
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold tracking-tight text-slate-900">
                AI Timetable Generator
              </div>
              <div className="truncate text-[11px] text-slate-500">
                Academic Scheduling
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading} className="mb-5 last:mb-0">
              <div className="mb-1.5 px-3 text-[11px] font-medium text-slate-400">
                {group.heading}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${
                        active
                          ? 'bg-blue-50 text-blue-800'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.id === 'conflicts' && criticalConflicts > 0 && (
                        <span className="font-mono text-xs font-semibold tabular-nums text-red-700">
                          {criticalConflicts}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-200 px-5 py-3.5 text-[11px] leading-relaxed text-slate-500">
          <div className="font-semibold text-slate-700">Data Alcott Systems</div>
          <div>Task AI-EI-005 · Sharmitha S</div>
          <div className="font-mono text-[10px] text-slate-400">DAS017657</div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 overflow-hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 truncate text-sm">
              <span className="hidden text-slate-500 sm:inline">AI Timetable Generator</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="truncate font-semibold text-slate-900">
                {TAB_TITLES[activeTab]}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleNavigate('generate')}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
          >
            <Play className="h-3.5 w-3.5" />
            Generate Timetable
          </button>
        </header>

        {/* Viewport Body */}
        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {loading ? (
            <div className="space-y-4">
              <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-24 animate-pulse rounded-lg border border-slate-200 bg-white" />
                ))}
              </div>
              <div className="h-64 animate-pulse rounded-lg border border-slate-200 bg-white" />
            </div>
          ) : loadError || !state ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-red-900">
              <h2 className="text-base font-semibold">Failed to load academic data</h2>
              <p className="mt-1 text-sm">{loadError ?? 'Unknown error.'}</p>
              <button
                type="button"
                onClick={loadState}
                className="mt-4 rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
              >
                Retry Connection
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView state={state} onNavigate={handleNavigate} />
              )}
              {activeTab === 'generate' && (
                <GenerateView
                  state={state}
                  onStateChange={setState}
                  onNotify={notify}
                  onViewGrid={() => handleNavigate('grid')}
                />
              )}
              {activeTab === 'grid' && (
                <TimetableGridView
                  state={state}
                  onActivate={handleActivateTimetable}
                  onDelete={handleDeleteTimetable}
                  onNotify={notify}
                />
              )}
              {activeTab === 'conflicts' && (
                <ConflictsView state={state} onRefresh={loadState} />
              )}
              {activeTab === 'teachers' && (
                <TeachersView state={state} onStateChange={setState} onNotify={notify} />
              )}
              {activeTab === 'courses' && (
                <CoursesView state={state} onStateChange={setState} onNotify={notify} />
              )}
              {activeTab === 'rooms' && (
                <RoomsView state={state} onStateChange={setState} onNotify={notify} />
              )}
              {activeTab === 'timeslots' && (
                <TimeSlotsView state={state} onStateChange={setState} onNotify={notify} />
              )}
              {activeTab === 'data' && (
                <DataManagementView state={state} onStateChange={setState} onNotify={notify} />
              )}
            </>
          )}
        </main>
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
