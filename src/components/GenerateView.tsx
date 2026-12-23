import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Play, Save } from 'lucide-react';
import { DEFAULT_WEIGHTS } from '../data/sampleData';
import { getCourseColor } from '../engine/helpers';
import type {
  AppState,
  GenerationResponse,
  OptimizationWeights,
  TimetableOption,
} from '../types';
import { api } from '../utils/api';

interface GenerateViewProps {
  state: AppState;
  onStateChange: (next: AppState) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onViewGrid: () => void;
}

const WEIGHT_LABELS: {
  key: keyof OptimizationWeights;
  label: string;
  desc: string;
}[] = [
  {
    key: 'teacherPreference',
    label: 'Teacher Preferred Slots',
    desc: 'Prioritize each faculty member’s preferred teaching hours',
  },
  {
    key: 'evenDistribution',
    label: 'Even Weekly Distribution',
    desc: 'Spread sessions uniformly across Monday–Saturday',
  },
  {
    key: 'avoidGaps',
    label: 'Minimize Student Gaps',
    desc: 'Avoid idle gaps between first and last class of the day',
  },
  {
    key: 'avoidConsecutive',
    label: 'Limit Consecutive Classes',
    desc: 'Prevent more than 2 back-to-back hours for teachers',
  },
  {
    key: 'roomUtilization',
    label: 'Room Capacity Fit',
    desc: 'Match class sizes closely to room seating capacities',
  },
  {
    key: 'difficultSpread',
    label: 'Balance Difficult Subjects',
    desc: 'Avoid clustering multiple hard subjects on one day',
  },
];

export function GenerateView({
  state,
  onStateChange,
  onNotify,
  onViewGrid,
}: GenerateViewProps) {
  const { courses, timeSlots } = state;

  const departments = useMemo(
    () => Array.from(new Set(courses.map((c) => c.department))).sort(),
    [courses]
  );
  const semesters = useMemo(
    () => Array.from(new Set(courses.map((c) => String(c.semester)))).sort(),
    [courses]
  );
  const groups = useMemo(
    () => Array.from(new Set(courses.map((c) => c.studentGroup))).sort(),
    [courses]
  );

  const [department, setDepartment] = useState('All');
  const [semester, setSemester] = useState('All');
  const [studentGroup, setStudentGroup] = useState('All');
  const [numOptions, setNumOptions] = useState(3);
  const [timeoutSeconds, setTimeoutSeconds] = useState(8);
  const [weights, setWeights] = useState<OptimizationWeights>(DEFAULT_WEIGHTS);

  const [running, setRunning] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [result, setResult] = useState<GenerationResponse | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [scheduleName, setScheduleName] = useState('');
  const [previewGroup, setPreviewGroup] = useState('All');

  const scopeCourses = useMemo(
    () =>
      courses.filter((c) => {
        if (department !== 'All' && c.department !== department) return false;
        if (semester !== 'All' && String(c.semester) !== semester) return false;
        if (studentGroup !== 'All' && c.studentGroup !== studentGroup) return false;
        return true;
      }),
    [courses, department, semester, studentGroup]
  );

  const scopeHours = scopeCourses.reduce((sum, c) => sum + c.weeklyHours, 0);

  const selectedOption: TimetableOption | null = useMemo(() => {
    if (!result || result.options.length === 0) return null;
    return result.options.find((o) => o.optionId === selectedOptionId) ?? result.options[0];
  }, [result, selectedOptionId]);

  const handleGenerate = async () => {
    setRunning(true);
    setResult(null);
    setSelectedOptionId(null);
    try {
      const response = await api.generateTimetables({
        department,
        semester,
        studentGroup,
        numOptions,
        timeoutSeconds,
        weights,
      });
      setResult(response);
      if (response.options.length > 0) {
        setSelectedOptionId(response.options[0].optionId);
        const scopeLabel =
          studentGroup !== 'All'
            ? studentGroup
            : department !== 'All'
            ? department
            : 'All Departments';
        setScheduleName(`${scopeLabel} — ${response.options[0].label}`);
        const firstGroup = Array.from(new Set(response.options[0].entries.map((e) => e.studentGroup))).sort()[0];
        setPreviewGroup(firstGroup ?? 'All');
        onNotify('success', response.message);
      } else {
        onNotify('error', response.message);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleSave = async (option: TimetableOption) => {
    setSavingId(option.optionId);
    try {
      const name =
        scheduleName.trim() ||
        `Schedule (${department === 'All' ? 'All Depts' : department}) — ${option.label}`;
      const nextState = await api.saveTimetable({
        name,
        department,
        semester,
        studentGroup,
        status: option.status,
        entries: option.entries,
        metrics: option.metrics,
        weights,
      });
      onStateChange(nextState);
      onNotify('success', `"${name}" validated and saved as the active timetable.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not save timetable.');
    } finally {
      setSavingId(null);
    }
  };

  const orderedSlots = useMemo(
    () => [...timeSlots.slots].sort((a, b) => a.order - b.order),
    [timeSlots]
  );

  const previewGroups = useMemo(() => {
    if (!selectedOption) return [];
    return Array.from(new Set(selectedOption.entries.map((e) => e.studentGroup))).sort();
  }, [selectedOption]);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Generate Timetable
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure scope and weighted soft-constraint priorities. All 10 hard academic constraints are enforced before optimization.
        </p>
      </div>

      {/* Configuration panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <h2 className="text-sm font-semibold text-slate-900">Scheduling Scope & Solver Settings</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Department</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="All">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Semester</label>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="All">All Semesters</option>
                {semesters.map((s) => (
                  <option key={s} value={s}>
                    Semester {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Student Group</label>
              <select
                value={studentGroup}
                onChange={(e) => setStudentGroup(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="All">All Groups</option>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Options to Generate</label>
              <select
                value={numOptions}
                onChange={(e) => setNumOptions(Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value={1}>1 option</option>
                <option value={2}>2 options</option>
                <option value={3}>3 options</option>
                <option value={4}>4 options</option>
              </select>
            </div>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between text-xs">
              <label className="font-medium text-slate-600">Solver Timeout Limit</label>
              <span className="font-mono tabular-nums text-slate-800">{timeoutSeconds} seconds</span>
            </div>
            <input
              type="range"
              min={3}
              max={20}
              value={timeoutSeconds}
              onChange={(e) => setTimeoutSeconds(Number(e.target.value))}
              className="mt-2 w-full accent-blue-700"
            />
          </div>

          <div className="mt-5 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            <span className="font-semibold text-slate-800 tabular-nums">{scopeCourses.length}</span> courses selected ·{' '}
            <span className="font-semibold text-slate-800 tabular-nums">{scopeHours}</span> weekly teaching hours to assign ·{' '}
            <span className="font-semibold text-slate-800 tabular-nums">
              {timeSlots.workingDays.length}
            </span>{' '}
            working days
          </div>

          <button
            type="button"
            disabled={running}
            onClick={handleGenerate}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
          >
            {running ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Solving Constraints & Optimizing…
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Generate Optimized Timetables
              </>
            )}
          </button>
        </div>

        {/* Soft Constraint Weights */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Soft Constraint Weights</h2>
              <p className="text-xs text-slate-500">
                Adjust objective penalties (0 = ignore, 10 = highest priority)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setWeights(DEFAULT_WEIGHTS)}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Reset Defaults
            </button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
            {WEIGHT_LABELS.map((w) => (
              <div key={w.key}>
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-slate-800">{w.label}</label>
                  <span className="font-mono font-semibold tabular-nums text-blue-700">
                    {weights[w.key]} / 10
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">{w.desc}</p>
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={weights[w.key]}
                  onChange={(e) =>
                    setWeights((prev) => ({ ...prev, [w.key]: Number(e.target.value) }))
                  }
                  className="mt-1.5 w-full accent-blue-700"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Solver Result Status Banner */}
      {result && (
        <div
          className={`rounded-lg border px-5 py-4 ${
            result.status === 'OPTIMAL' || result.status === 'FEASIBLE'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : result.status === 'UNKNOWN'
              ? 'border-amber-200 bg-amber-50 text-amber-950'
              : 'border-red-200 bg-red-50 text-red-950'
          }`}
        >
          <div className="flex items-start gap-3">
            {result.status === 'OPTIMAL' || result.status === 'FEASIBLE' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            ) : (
              <AlertTriangle
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  result.status === 'UNKNOWN' ? 'text-amber-700' : 'text-red-700'
                }`}
              />
            )}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                <span>Solver Status: {result.status}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-xs font-medium tabular-nums">
                  {result.solveTimeMs} ms
                </span>
              </div>
              <p className="text-sm">{result.message}</p>
              {result.diagnostics.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                  {result.diagnostics.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Option Comparison Cards */}
      {result && result.options.length > 0 && (
        <div className="space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Compare Generated Options ({result.options.length})
            </h2>
            <p className="text-xs text-slate-500">
              Select an option to preview its weekly timetable and save it as the active schedule.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {result.options.map((opt) => {
              const isSelected = selectedOption?.optionId === opt.optionId;
              return (
                <button
                  key={opt.optionId}
                  type="button"
                  onClick={() => {
                    setSelectedOptionId(opt.optionId);
                    const scopeLabel =
                      studentGroup !== 'All'
                        ? studentGroup
                        : department !== 'All'
                        ? department
                        : 'All Departments';
                    setScheduleName(`${scopeLabel} — ${opt.label}`);
                  }}
                  className={`rounded-lg border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-blue-700 bg-blue-50/40 ring-1 ring-blue-700'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{opt.label}</span>
                    <span className="font-mono text-xs font-semibold text-emerald-700">
                      {opt.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {opt.scheduledHours}/{opt.requiredHours} hrs · {opt.conflictCount} conflicts ·{' '}
                    {opt.solveTimeMs} ms
                  </p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
                    <div>
                      <dt className="text-slate-500">Penalty</dt>
                      <dd className="font-mono font-semibold tabular-nums text-slate-900">
                        {opt.metrics.totalPenalty}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Pref Match</dt>
                      <dd className="font-mono font-semibold tabular-nums text-slate-900">
                        {opt.metrics.preferenceSatisfactionPct}%
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Student Gaps</dt>
                      <dd className="font-mono font-semibold tabular-nums text-slate-900">
                        {opt.metrics.studentGroupGaps}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Seat Fill</dt>
                      <dd className="font-mono font-semibold tabular-nums text-slate-900">
                        {opt.metrics.roomUtilizationPct}%
                      </dd>
                    </div>
                  </dl>
                </button>
              );
            })}
          </div>

          {/* Save & Preview Selected Option */}
          {selectedOption && (
            <div className="rounded-lg border border-slate-200 bg-white">
              <div className="flex flex-col justify-between gap-4 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center">
                <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                  <label className="whitespace-nowrap text-xs font-medium text-slate-600">
                    Save Name:
                  </label>
                  <input
                    type="text"
                    value={scheduleName}
                    onChange={(e) => setScheduleName(e.target.value)}
                    placeholder="Enter timetable name"
                    className="w-full max-w-sm rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={previewGroup}
                    onChange={(e) => setPreviewGroup(e.target.value)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                  >
                    <option value="All">All Groups</option>
                    {previewGroups.map((g) => (
                      <option key={g} value={g}>
                        Preview {g}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={savingId === selectedOption.optionId}
                    onClick={() => handleSave(selectedOption)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    {savingId === selectedOption.optionId ? 'Saving…' : 'Save as Active Timetable'}
                  </button>
                  <button
                    type="button"
                    onClick={onViewGrid}
                    className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Open Full Grid
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                      <th className="w-36 border-r border-slate-200 px-2 py-2.5 text-center">
                        Time
                      </th>
                      {timeSlots.workingDays.map((day) => (
                        <th key={day} className="border-r border-slate-200 px-2 py-2.5 text-center last:border-r-0">
                          {day.slice(0, 3)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {orderedSlots.map((slot) =>
                      slot.isBreak ? (
                        <tr key={slot.id} className="border-b border-slate-200 bg-slate-100">
                          <td className="border-r border-slate-200 px-2 py-1.5 text-center font-mono text-[10px] text-slate-500">
                            {slot.startTime}–{slot.endTime}
                          </td>
                          <td
                            colSpan={timeSlots.workingDays.length}
                            className="py-1.5 text-center text-[11px] font-medium text-slate-500"
                          >
                            {slot.breakName ?? 'Break'}
                          </td>
                        </tr>
                      ) : (
                        <tr key={slot.id} className="border-b border-slate-200 last:border-b-0">
                          <td className="border-r border-slate-200 bg-slate-50 px-2 py-2 text-center font-mono text-[10px] text-slate-600">
                            {slot.startTime}
                          </td>
                          {timeSlots.workingDays.map((day) => {
                            const items = selectedOption.entries.filter(
                              (e) =>
                                e.day === day &&
                                e.slotId === slot.id &&
                                (previewGroup === 'All' || e.studentGroup === previewGroup)
                            );
                            return (
                              <td
                                key={`${day}-${slot.id}`}
                                className="border-r border-slate-200 p-1 align-top last:border-r-0"
                              >
                                {items.length === 0 ? (
                                  <div className="py-3 text-center text-[11px] text-slate-300">—</div>
                                ) : (
                                  <div className="space-y-1">
                                    {items.map((e) => {
                                      const c = getCourseColor(e.courseId);
                                      return (
                                        <div
                                          key={e.id}
                                          className="rounded border px-2 py-1.5"
                                          style={{ backgroundColor: c.bg, borderColor: c.border }}
                                        >
                                          <div
                                            className="truncate text-[11px] font-semibold"
                                            style={{ color: c.text }}
                                          >
                                            {e.courseName}
                                          </div>
                                          <div className="truncate text-[10px] text-slate-600">
                                            {e.roomName} · {e.teacherName.replace(/^(Dr\.|Prof\.)\s+/, '')}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
