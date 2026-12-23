import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeRoomUtilizationPct } from '../engine/helpers';
import type { AppState } from '../types';

interface DashboardViewProps {
  state: AppState;
  onNavigate: (tab: string) => void;
}

const CHART_COLORS = ['#1D4ED8', '#0284C7', '#0D9488', '#4F46E5', '#64748B'];

export function DashboardView({ state, onNavigate }: DashboardViewProps) {
  const { teachers, courses, rooms, timeSlots, timetables, conflicts } = state;
  const active = timetables.find((t) => t.isActive) ?? timetables[0] ?? null;
  const entries = active?.entries ?? [];

  const studentGroups = Array.from(new Set(courses.map((c) => c.studentGroup)));
  const totalWeeklyRequired = courses.reduce((sum, c) => sum + c.weeklyHours, 0);
  const scheduledHours = entries.length;
  const unscheduledHours = Math.max(0, totalWeeklyRequired - scheduledHours);
  const criticalConflicts = conflicts.filter((c) => c.severity === 'critical').length;
  const roomUtilPct = computeRoomUtilizationPct(entries, rooms, timeSlots);
  const teachingSlotsCount = timeSlots.slots.filter((s) => !s.isBreak).length;
  const slotsPerRoomPerWeek = timeSlots.workingDays.length * teachingSlotsCount;

  // Weekly overview chart data
  const weeklyData = timeSlots.workingDays.map((day) => {
    const dayEntries = entries.filter((e) => e.day === day);
    return {
      day: day.slice(0, 3),
      Lectures: dayEntries.filter((e) => e.roomType === 'Classroom').length,
      Labs: dayEntries.filter((e) => e.roomType === 'Laboratory').length,
      Seminars: dayEntries.filter((e) => e.roomType === 'Seminar Hall').length,
    };
  });

  // Room utilization chart data
  const roomUtilData = rooms.map((r) => {
    const used = entries.filter((e) => e.roomId === r.id).length;
    const pct = slotsPerRoomPerWeek > 0 ? Math.round((used / slotsPerRoomPerWeek) * 100) : 0;
    return {
      name: r.name,
      utilization: pct,
      hours: used,
      type: r.type,
    };
  });

  // Teacher workload chart data
  const teacherData = teachers.map((t) => {
    const assigned = entries.filter((e) => e.teacherId === t.id).length;
    return {
      name: t.name.replace(/^(Dr\.|Prof\.)\s+/, ''),
      Scheduled: assigned,
      MaxLimit: t.maxWeeklyHours,
    };
  });

  // Course distribution by department
  const deptCounts = new Map<string, number>();
  for (const c of courses) {
    deptCounts.set(c.department, (deptCounts.get(c.department) ?? 0) + 1);
  }
  const deptData = Array.from(deptCounts.entries()).map(([name, value]) => ({ name, value }));

  // Key stats organized into clean, scannable strips
  const primaryStats = [
    { label: 'Teachers', value: teachers.length, detail: `${teachers.reduce((s, t) => s + t.maxWeeklyHours, 0)} max hrs/wk` },
    { label: 'Courses', value: courses.length, detail: `${courses.filter((c) => c.requiredRoomType === 'Laboratory').length} lab courses` },
    { label: 'Classrooms & Labs', value: rooms.length, detail: `${rooms.filter((r) => r.type === 'Laboratory').length} labs · ${rooms.filter((r) => r.type === 'Seminar Hall').length} seminar` },
    { label: 'Student Groups', value: studentGroups.length, detail: studentGroups.join(', ') || 'None' },
  ];

  const scheduleStats = [
    { label: 'Weekly Required', value: `${totalWeeklyRequired} hrs`, tone: 'neutral' },
    { label: 'Scheduled Sessions', value: `${scheduledHours} hrs`, tone: 'ok' },
    { label: 'Unscheduled', value: `${unscheduledHours} hrs`, tone: unscheduledHours > 0 ? 'warn' : 'neutral' },
    { label: 'Conflicts', value: String(criticalConflicts), tone: criticalConflicts > 0 ? 'err' : 'ok' },
    { label: 'Room Utilization', value: `${roomUtilPct.toFixed(1)}%`, tone: 'brand' },
  ];

  return (
    <div className="space-y-6">
      {/* Header banner */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Academic Scheduling Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {active
              ? `Active schedule: ${active.name} · Solver status: ${active.status} · Generated ${new Date(active.createdAt).toLocaleDateString()}`
              : 'No active timetable saved yet. Configure data and run the generator to create a conflict-free schedule.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('grid')}
            className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            View Weekly Grid
          </button>
          <button
            type="button"
            onClick={() => onNavigate('conflicts')}
            className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Audit Conflicts
          </button>
        </div>
      </div>

      {/* Resource KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {primaryStats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-lg border border-slate-200 bg-white px-5 py-4"
          >
            <p className="text-xs font-medium text-slate-500">{stat.label}</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {stat.value}
            </p>
            <p className="mt-1 truncate text-xs text-slate-500">{stat.detail}</p>
          </div>
        ))}
      </div>

      {/* Scheduling Performance Strip */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="grid grid-cols-2 divide-y divide-slate-200 sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
          {scheduleStats.map((s) => {
            const valClass =
              s.tone === 'ok'
                ? 'text-emerald-700'
                : s.tone === 'err'
                ? 'text-red-700'
                : s.tone === 'warn'
                ? 'text-amber-700'
                : s.tone === 'brand'
                ? 'text-blue-700'
                : 'text-slate-900';
            return (
              <div key={s.label} className="px-5 py-4">
                <p className="text-xs font-medium text-slate-500">{s.label}</p>
                <p className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${valClass}`}>
                  {s.value}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Weekly Timetable Distribution</h2>
              <p className="text-xs text-slate-500">Scheduled class hours by day and room type</p>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {scheduledHours} hrs total
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 6, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Lectures" stackId="a" fill="#1D4ED8" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Labs" stackId="a" fill="#0D9488" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Seminars" stackId="a" fill="#6366F1" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Room Utilization Percentage</h2>
              <p className="text-xs text-slate-500">Booked hours vs weekly capacity per room ({slotsPerRoomPerWeek} slots/wk)</p>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              Avg {roomUtilPct.toFixed(1)}%
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={roomUtilData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={48}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                  domain={[0, 100]}
                />
                <Tooltip
                  formatter={(value: unknown) => [`${String(value)}%`, 'Utilization']}
                  contentStyle={{ borderRadius: 6, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Bar dataKey="utilization" fill="#0284C7" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Teacher Weekly Workload</h2>
              <p className="text-xs text-slate-500">Scheduled teaching hours compared against maximum weekly limit</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={teacherData} layout="vertical" margin={{ top: 4, right: 20, left: 24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#334155' }}
                  width={120}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={{ borderRadius: 6, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Scheduled" fill="#1D4ED8" radius={[0, 3, 3, 0]} barSize={10} />
                <Bar dataKey="MaxLimit" fill="#CBD5E1" radius={[0, 3, 3, 0]} barSize={10} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Course Distribution</h2>
            <p className="text-xs text-slate-500">Active courses by academic department</p>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={deptData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={76}
                  paddingAngle={2}
                >
                  {deptData.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 6, border: '1px solid #E2E8F0', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-3">
            {deptData.map((d, idx) => (
              <div key={d.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-700">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  {d.name}
                </span>
                <span className="font-mono tabular-nums text-slate-600">{d.value} courses</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Optimization Metrics Table for Active Schedule */}
      {active && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Active Schedule Optimization Summary</h2>
          </div>
          <div className="grid grid-cols-2 divide-y divide-slate-200 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
            <div className="px-5 py-3.5">
              <p className="text-xs text-slate-500">Objective Penalty</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
                {active.metrics.totalPenalty}
              </p>
            </div>
            <div className="px-5 py-3.5">
              <p className="text-xs text-slate-500">Preference Match</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
                {active.metrics.preferenceSatisfactionPct}%
              </p>
            </div>
            <div className="px-5 py-3.5">
              <p className="text-xs text-slate-500">Student Gaps</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
                {active.metrics.studentGroupGaps}
              </p>
            </div>
            <div className="px-5 py-3.5">
              <p className="text-xs text-slate-500">Consecutive Violations</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
                {active.metrics.excessiveConsecutiveCount}
              </p>
            </div>
            <div className="px-5 py-3.5">
              <p className="text-xs text-slate-500">Difficult Overlap</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
                {active.metrics.difficultSameDayCount}
              </p>
            </div>
            <div className="px-5 py-3.5">
              <p className="text-xs text-slate-500">Seat Fill Efficiency</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
                {active.metrics.roomUtilizationPct}%
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
