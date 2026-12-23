import { AlertCircle, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type { AppState, ConflictType } from '../types';

interface ConflictsViewProps {
  state: AppState;
  onRefresh: () => Promise<void>;
}

const RULE_CHECKS: { type: ConflictType; label: string; description: string }[] = [
  {
    type: 'TEACHER_DOUBLE_BOOKING',
    label: 'Teacher Double-Booking',
    description: 'No teacher is assigned to two classes simultaneously.',
  },
  {
    type: 'ROOM_DOUBLE_BOOKING',
    label: 'Classroom Double-Booking',
    description: 'No classroom or laboratory hosts two classes at the same time.',
  },
  {
    type: 'GROUP_OVERLAP',
    label: 'Student Group Overlap',
    description: 'No student group has overlapping classes in the same time slot.',
  },
  {
    type: 'TEACHER_UNAVAILABLE',
    label: 'Teacher Availability',
    description: 'Every class falls within the assigned teacher’s available days and slots.',
  },
  {
    type: 'ROOM_CAPACITY_MISMATCH',
    label: 'Room Capacity',
    description: 'Every assigned room accommodates the full student group count.',
  },
  {
    type: 'INCORRECT_ROOM_TYPE',
    label: 'Room Type Compliance',
    description: 'Laboratory and Seminar courses strictly use matching room types.',
  },
  {
    type: 'MISSING_WEEKLY_HOURS',
    label: 'Weekly Hours Completion',
    description: 'Every course receives all required weekly teaching hours.',
  },
  {
    type: 'BREAK_SLOT_VIOLATION',
    label: 'Break & Lunch Protection',
    description: 'No academic session overlaps configured break or lunch periods.',
  },
  {
    type: 'TEACHER_OVERLOAD',
    label: 'Maximum Workload Limit',
    description: 'Faculty weekly teaching hours stay within configured maximums.',
  },
];

export function ConflictsView({ state, onRefresh }: ConflictsViewProps) {
  const { conflicts, timetables } = state;
  const [checking, setChecking] = useState(false);

  const active = timetables.find((t) => t.isActive) ?? timetables[0] ?? null;
  const criticalCount = conflicts.filter((c) => c.severity === 'critical').length;
  const warningCount = conflicts.filter((c) => c.severity === 'warning').length;

  const handleRecheck = async () => {
    setChecking(true);
    try {
      await onRefresh();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Conflict Detection
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            {active
              ? `Independent constraint audit for "${active.name}" (${active.entries.length} scheduled hour entries).`
              : 'No active timetable available to audit.'}
          </p>
        </div>
        <button
          type="button"
          disabled={checking}
          onClick={handleRecheck}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
          Re-run Audit
        </button>
      </div>

      {/* Audit Summary Banner */}
      <div
        className={`flex items-start gap-3 rounded-lg border px-5 py-4 ${
          criticalCount === 0 && warningCount === 0
            ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
            : criticalCount > 0
            ? 'border-red-200 bg-red-50 text-red-950'
            : 'border-amber-200 bg-amber-50 text-amber-950'
        }`}
      >
        {criticalCount === 0 && warningCount === 0 ? (
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
        ) : (
          <AlertCircle
            className={`mt-0.5 h-5 w-5 shrink-0 ${criticalCount > 0 ? 'text-red-700' : 'text-amber-700'}`}
          />
        )}
        <div>
          <h2 className="text-sm font-semibold">
            {criticalCount === 0 && warningCount === 0
              ? 'All hard constraints verified — 0 conflicts detected'
              : `${criticalCount} critical conflict(s) and ${warningCount} warning(s) detected`}
          </h2>
          <p className="mt-0.5 text-sm opacity-90">
            {criticalCount === 0 && warningCount === 0
              ? 'The active timetable passes every teacher, room, capacity, availability, room-type, break, and weekly hours rule.'
              : 'Review the affected schedule details below and regenerate or adjust resources before publishing.'}
          </p>
        </div>
      </div>

      {/* Rule Checklist Grid */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Constraint Rule Audit Matrix</h2>
        </div>
        <div className="divide-y divide-slate-200">
          {RULE_CHECKS.map((rule) => {
            const matches = conflicts.filter((c) => c.type === rule.type);
            const passed = matches.length === 0;
            return (
              <div
                key={rule.type}
                className="flex flex-col justify-between gap-2 px-5 py-3.5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900">{rule.label}</div>
                  <div className="text-xs text-slate-500">{rule.description}</div>
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {passed ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      Passed
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-red-700">
                      <AlertCircle className="h-4 w-4" />
                      {matches.length} issue{matches.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Detailed Conflict Table */}
      {conflicts.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Detected Conflict Details</h2>
          </div>
          <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Issue</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Day / Slot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {conflicts.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{c.id}</td>
                  <td
                    className={`px-4 py-3 text-xs font-semibold capitalize ${
                      c.severity === 'critical' ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {c.severity}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{c.title}</td>
                  <td className="px-4 py-3 text-slate-600">{c.description}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    {c.details.day ? `${c.details.day} ${c.details.slotId ?? ''}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
