import { useState } from 'react';
import { Download, RotateCcw, Save, Upload } from 'lucide-react';
import type { AppState, InstitutionSettings } from '../types';
import { api } from '../utils/api';

interface DataManagementViewProps {
  state: AppState;
  onStateChange: (next: AppState) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

export function DataManagementView({
  state,
  onStateChange,
  onNotify,
}: DataManagementViewProps) {
  const [settings, setSettings] = useState<InstitutionSettings>({ ...state.settings });
  const [savingSettings, setSavingSettings] = useState(false);

  const [importEntity, setImportEntity] = useState<'teachers' | 'courses' | 'rooms'>('teachers');
  const [importReport, setImportReport] = useState<{ added: number; errors: string[] } | null>(null);
  const [importing, setImporting] = useState(false);
  const [resetting, setResetting] = useState(false);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const next = await api.updateSettings(settings);
      onStateChange(next);
      onNotify('success', 'Institution settings updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportReport(null);
    try {
      const text = await file.text();
      const result = await api.importCsv(importEntity, text);
      onStateChange(result.state);
      setImportReport({ added: result.added, errors: result.errors });
      if (result.added > 0) {
        onNotify('success', `Imported ${result.added} ${importEntity} record(s).`);
      } else {
        onNotify('error', 'No records were imported. Review validation messages.');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'CSV import failed.');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const next = await api.resetData();
      onStateChange(next);
      setSettings({ ...next.settings });
      onNotify('success', 'Sample dataset restored and initial optimal schedule regenerated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setResetting(false);
    }
  };

  const datasets = [
    { key: 'teachers', label: 'Teachers', file: 'data/teachers.json', count: state.teachers.length },
    { key: 'courses', label: 'Courses', file: 'data/courses.json', count: state.courses.length },
    { key: 'rooms', label: 'Classrooms & Labs', file: 'data/rooms.json', count: state.rooms.length },
    { key: 'timeslots', label: 'Time Slots', file: 'data/time_slots.json', count: state.timeSlots.slots.length },
    { key: 'timetables', label: 'Saved Timetables', file: 'data/timetables.json', count: state.timetables.length },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Data Management & Settings
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          All institutional data persists automatically as JSON files on disk. Import CSV datasets or export backups anytime.
        </p>
      </div>

      {/* Stored JSON Datasets */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Persisted Data Files</h2>
        </div>
        <table className="w-full min-w-[600px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="px-5 py-2.5">Dataset</th>
              <th className="px-5 py-2.5">Storage File</th>
              <th className="px-5 py-2.5 text-right">Records</th>
              <th className="px-5 py-2.5 text-right">Export</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {datasets.map((d) => (
              <tr key={d.key} className="hover:bg-slate-50/70">
                <td className="px-5 py-3 font-medium text-slate-900">{d.label}</td>
                <td className="px-5 py-3 font-mono text-xs text-slate-500">{d.file}</td>
                <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900">
                  {d.count}
                </td>
                <td className="px-5 py-3 text-right">
                  <div className="inline-flex items-center gap-3 text-xs font-medium">
                    <a
                      href={`/api/data/export/${d.key}?format=csv`}
                      className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" />
                      CSV
                    </a>
                    <a
                      href={`/api/data/export/${d.key}?format=json`}
                      className="inline-flex items-center gap-1 text-slate-700 hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" />
                      JSON
                    </a>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* CSV Import + Reset */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Import Data from CSV</h2>
          <p className="mt-1 text-xs text-slate-500">
            Select a dataset type and upload a UTF-8 CSV file. Use semicolons (`;`) for list columns such as `availableDays`.
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <select
              value={importEntity}
              onChange={(e) => setImportEntity(e.target.value as 'teachers' | 'courses' | 'rooms')}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="teachers">Teachers CSV</option>
              <option value="courses">Courses CSV</option>
              <option value="rooms">Rooms CSV</option>
            </select>
            <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50">
              <Upload className="h-4 w-4" />
              {importing ? 'Importing…' : 'Choose CSV File'}
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={handleCsvFile}
                disabled={importing}
              />
            </label>
          </div>
          {importReport && (
            <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="font-semibold text-slate-800">
                Imported {importReport.added} record(s).
                {importReport.errors.length > 0 && ` ${importReport.errors.length} row(s) skipped:`}
              </div>
              {importReport.errors.length > 0 && (
                <ul className="mt-1.5 max-h-32 list-disc space-y-1 overflow-y-auto pl-4 text-red-700">
                  {importReport.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Restore Sample Dataset</h2>
          <p className="mt-1 text-xs text-slate-500">
            Resets all teachers, courses, rooms, time slots, and regenerates the initial conflict-free schedule with 8 faculty, 18 courses, 10 rooms, and 4 student groups.
          </p>
          <button
            type="button"
            disabled={resetting}
            onClick={handleReset}
            className="mt-4 inline-flex items-center gap-2 rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-60"
          >
            <RotateCcw className="h-4 w-4" />
            {resetting ? 'Restoring…' : 'Reset to Sample Data'}
          </button>
        </div>
      </div>

      {/* Institution Settings */}
      <form onSubmit={handleSaveSettings} className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Institution Export Branding</h2>
            <p className="text-xs text-slate-500">
              Used in PDF and Excel timetable report headers.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {savingSettings ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Institution Name
            </label>
            <input
              type="text"
              value={settings.institutionName}
              onChange={(e) => setSettings({ ...settings, institutionName: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Academic Year</label>
            <input
              type="text"
              value={settings.academicYear}
              onChange={(e) => setSettings({ ...settings, academicYear: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Term / Semester</label>
            <input
              type="text"
              value={settings.termName}
              onChange={(e) => setSettings({ ...settings, termName: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Project Task ID</label>
            <input
              type="text"
              value={settings.taskId}
              onChange={(e) => setSettings({ ...settings, taskId: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Student Name / Code</label>
            <input
              type="text"
              value={`${settings.studentName} (${settings.studentCode})`}
              readOnly
              className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600"
            />
          </div>
        </div>
      </form>
    </div>
  );
}
