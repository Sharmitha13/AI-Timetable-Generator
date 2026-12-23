import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Trash2 } from 'lucide-react';
import { getCourseColor } from '../engine/helpers';
import type { AppState } from '../types';
import { exportTimetableToExcel, exportTimetableToPdf } from '../utils/exportManager';

interface TimetableGridViewProps {
  state: AppState;
  onActivate: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

type ViewMode = 'all' | 'group' | 'teacher' | 'room';

export function TimetableGridView({
  state,
  onActivate,
  onDelete,
  onNotify,
}: TimetableGridViewProps) {
  const { timetables, teachers, rooms, courses, timeSlots, settings } = state;
  const active = timetables.find((t) => t.isActive) ?? timetables[0] ?? null;

  const [viewMode, setViewMode] = useState<ViewMode>('group');
  const [filterDept, setFilterDept] = useState('All');
  const [filterSem, setFilterSem] = useState('All');
  const [filterGroup, setFilterGroup] = useState('All');
  const [filterTeacher, setFilterTeacher] = useState('All');
  const [filterRoom, setFilterRoom] = useState('All');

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

  // When switching view modes, smartly pick the first entity if "All" is selected
  const handleViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    setFilterDept('All');
    setFilterSem('All');
    if (mode === 'all') {
      setFilterGroup('All');
      setFilterTeacher('All');
      setFilterRoom('All');
    } else if (mode === 'group') {
      setFilterGroup(groups[0] ?? 'All');
      setFilterTeacher('All');
      setFilterRoom('All');
    } else if (mode === 'teacher') {
      setFilterTeacher(teachers[0]?.id ?? 'All');
      setFilterGroup('All');
      setFilterRoom('All');
    } else {
      setFilterRoom(rooms[0]?.id ?? 'All');
      setFilterGroup('All');
      setFilterTeacher('All');
    }
  };

  const filteredEntries = useMemo(() => {
    const entries = active?.entries ?? [];
    return entries.filter((e) => {
      if (filterDept !== 'All' && e.department !== filterDept) return false;
      if (filterSem !== 'All' && String(e.semester) !== filterSem) return false;
      if (filterGroup !== 'All' && e.studentGroup !== filterGroup) return false;
      if (filterTeacher !== 'All' && e.teacherId !== filterTeacher) return false;
      if (filterRoom !== 'All' && e.roomId !== filterRoom) return false;
      return true;
    });
  }, [active, filterDept, filterSem, filterGroup, filterTeacher, filterRoom]);

  const orderedSlots = useMemo(
    () => [...timeSlots.slots].sort((a, b) => a.order - b.order),
    [timeSlots]
  );

  const buildSubtitle = () => {
    const parts: string[] = [];
    if (filterDept !== 'All') parts.push(`Dept: ${filterDept}`);
    if (filterSem !== 'All') parts.push(`Sem ${filterSem}`);
    if (filterGroup !== 'All') parts.push(`Group: ${filterGroup}`);
    if (filterTeacher !== 'All') {
      const t = teachers.find((x) => x.id === filterTeacher);
      parts.push(`Teacher: ${t?.name ?? filterTeacher}`);
    }
    if (filterRoom !== 'All') {
      const r = rooms.find((x) => x.id === filterRoom);
      parts.push(`Room: ${r?.name ?? filterRoom}`);
    }
    return parts.length > 0 ? parts.join(' · ') : 'All Classes';
  };

  const handleExportExcel = () => {
    if (!active) return;
    const sub = buildSubtitle();
    exportTimetableToExcel({
      title: active.name,
      subtitle: sub,
      filename: `timetable_${sub.replace(/[^a-zA-Z0-9]+/g, '_').toLowerCase()}.xlsx`,
      entries: filteredEntries,
      timeSlots,
      settings,
    });
    onNotify('success', 'Excel workbook (.xlsx) exported successfully.');
  };

  const handleExportPdf = () => {
    if (!active) return;
    const sub = buildSubtitle();
    exportTimetableToPdf({
      title: active.name,
      subtitle: sub,
      filename: `timetable_${sub.replace(/[^a-zA-Z0-9]+/g, '_').toLowerCase()}.pdf`,
      entries: filteredEntries,
      timeSlots,
      settings,
    });
    onNotify('success', 'PDF timetable exported successfully.');
  };

  if (!active) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white px-6 py-16 text-center">
        <h2 className="text-lg font-semibold text-slate-900">No saved timetable yet</h2>
        <p className="mt-1 text-sm text-slate-500">
          Open Generate Timetable to run the constraint solver and save an optimized schedule.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Exports */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Weekly Timetable Grid
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            {active.name} · {buildSubtitle()} · {filteredEntries.length} class hour(s) displayed
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
          >
            <FileText className="h-4 w-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* View mode tabs + Saved Timetable selector */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 xl:flex-row xl:items-center">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
          {(
            [
              { id: 'group', label: 'Student Group' },
              { id: 'teacher', label: 'Individual Teacher' },
              { id: 'room', label: 'Classroom / Lab' },
              { id: 'all', label: 'All Classes' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleViewMode(m.id)}
              className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                viewMode === m.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-medium text-slate-500">Saved Schedule:</label>
          <select
            value={active.id}
            onChange={(e) => onActivate(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            {timetables.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.status}) — {new Date(t.createdAt).toLocaleDateString()}
              </option>
            ))}
          </select>
          {timetables.length > 1 && (
            <button
              type="button"
              onClick={() => onDelete(active.id)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
              title="Delete active saved timetable"
              aria-label="Delete saved timetable"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Filters Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Department</label>
          <select
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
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
            value={filterSem}
            onChange={(e) => setFilterSem(e.target.value)}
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
            value={filterGroup}
            onChange={(e) => setFilterGroup(e.target.value)}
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
          <label className="mb-1 block text-xs font-medium text-slate-600">Teacher</label>
          <select
            value={filterTeacher}
            onChange={(e) => setFilterTeacher(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">All Teachers</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Classroom / Lab</label>
          <select
            value={filterRoom}
            onChange={(e) => setFilterRoom(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">All Rooms</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.type})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Weekly Matrix Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[960px] border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-900 text-left text-xs font-semibold text-white">
              <th className="w-40 border-r border-slate-700 px-3 py-3 text-center">Time Slot</th>
              {timeSlots.workingDays.map((day) => (
                <th
                  key={day}
                  className="border-r border-slate-700 px-3 py-3 text-center last:border-r-0"
                >
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {orderedSlots.map((slot) => {
              if (slot.isBreak) {
                return (
                  <tr key={slot.id} className="border-b border-slate-200 bg-slate-100/90">
                    <td className="border-r border-slate-200 px-3 py-2 text-center font-mono text-[11px] text-slate-500">
                      {slot.label}
                    </td>
                    <td
                      colSpan={timeSlots.workingDays.length}
                      className="px-4 py-2 text-center text-xs font-medium tracking-wide text-slate-500"
                    >
                      {slot.breakName ?? 'Break Period'} — No classes scheduled
                    </td>
                  </tr>
                );
              }

              return (
                <tr key={slot.id} className="border-b border-slate-200 last:border-b-0">
                  <td className="border-r border-slate-200 bg-slate-50 px-2.5 py-3 text-center align-middle">
                    <div className="font-mono text-xs font-semibold text-slate-800">{slot.id}</div>
                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                      {slot.startTime}
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-slate-400">
                      {slot.endTime}
                    </div>
                  </td>
                  {timeSlots.workingDays.map((day) => {
                    const cellEntries = filteredEntries.filter(
                      (e) => e.day === day && e.slotId === slot.id
                    );
                    return (
                      <td
                        key={`${day}-${slot.id}`}
                        className="w-[15%] border-r border-slate-200 p-1.5 align-top last:border-r-0"
                      >
                        {cellEntries.length === 0 ? (
                          <div className="flex h-20 items-center justify-center text-xs text-slate-300">
                            —
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {cellEntries.map((entry) => {
                              const color = getCourseColor(entry.courseId);
                              return (
                                <div
                                  key={entry.id}
                                  className="rounded border p-2 text-left"
                                  style={{
                                    backgroundColor: color.bg,
                                    borderColor: color.border,
                                  }}
                                >
                                  <div
                                    className="text-xs font-semibold leading-tight"
                                    style={{ color: color.text }}
                                  >
                                    {entry.courseName}
                                  </div>
                                  <div className="mt-1 text-[11px] leading-snug text-slate-700">
                                    {entry.teacherName}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] font-medium text-slate-600">
                                    <span>{entry.roomName}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{entry.studentGroup}</span>
                                    {entry.roomType === 'Laboratory' && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span style={{ color: color.muted }}>Lab</span>
                                      </>
                                    )}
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
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Quick Download Shortcuts */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-5 py-3.5 text-xs text-slate-600">
        <span>
          Exports reflect the active filters above. Switch tabs to download individual teacher, classroom, or student group timetables.
        </span>
        <a
          href="/api/data/export/timetables?format=csv"
          className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
        >
          <Download className="h-3.5 w-3.5" />
          Download Full Schedule CSV
        </a>
      </div>
    </div>
  );
}
