import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { validateCourse } from '../engine/validators';
import type { AppState, Course, DifficultyLevel, RoomType } from '../types';
import { api } from '../utils/api';
import { Modal } from './ui/Modal';

interface CoursesViewProps {
  state: AppState;
  onStateChange: (next: AppState) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

export function CoursesView({ state, onStateChange, onNotify }: CoursesViewProps) {
  const { courses, teachers } = state;
  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);

  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<Course>({
    id: '',
    name: '',
    department: 'Computer Science',
    semester: 3,
    studentGroup: 'CS-3A',
    assignedTeacherId: teachers[0]?.id ?? '',
    weeklyHours: 3,
    sessionDuration: 1,
    requiredRoomType: 'Classroom',
    numStudents: 45,
    difficulty: 'standard',
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return courses;
    return courses.filter(
      (c) =>
        c.id.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.studentGroup.toLowerCase().includes(q)
    );
  }, [courses, query]);

  const openAdd = () => {
    setEditingId(null);
    setFormErrors([]);
    setForm({
      id: '',
      name: '',
      department: 'Computer Science',
      semester: 3,
      studentGroup: 'CS-3A',
      assignedTeacherId: teachers[0]?.id ?? '',
      weeklyHours: 3,
      sessionDuration: 1,
      requiredRoomType: 'Classroom',
      numStudents: 45,
      difficulty: 'standard',
    });
    setModalOpen(true);
  };

  const openEdit = (c: Course) => {
    setEditingId(c.id);
    setFormErrors([]);
    setForm({ ...c });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateCourse(form, courses, teachers, editingId ?? undefined);
    if (errors.length > 0) {
      setFormErrors(errors);
      return;
    }
    setSaving(true);
    try {
      const next = editingId
        ? await api.updateCourse(editingId, form)
        : await api.createCourse(form);
      onStateChange(next);
      setModalOpen(false);
      onNotify('success', editingId ? 'Course updated successfully.' : 'Course added successfully.');
    } catch (err) {
      setFormErrors([err instanceof Error ? err.message : 'Failed to save course.']);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (course: Course) => {
    try {
      const next = await api.deleteCourse(course.id);
      onStateChange(next);
      onNotify('success', `Removed ${course.name}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Cannot delete course.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Course Management
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Configure subjects, assigned teachers, weekly teaching hours, session durations, and room type requirements.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
        >
          <Plus className="h-4 w-4" />
          Add Course
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search courses by ID, name, department, or group…"
          className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
        />
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[880px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="px-4 py-3">Course ID</th>
              <th className="px-4 py-3">Course Name</th>
              <th className="px-4 py-3">Group / Sem</th>
              <th className="px-4 py-3">Assigned Teacher</th>
              <th className="px-4 py-3">Room Type</th>
              <th className="px-4 py-3 text-right">Hrs / Dur</th>
              <th className="px-4 py-3 text-right">Students</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.map((c) => {
              const teacher = teacherMap.get(c.assignedTeacherId);
              return (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{c.id}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500">
                      {c.department}
                      {c.difficulty === 'difficult' && ' · High-intensity'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {c.studentGroup} · Sem {c.semester}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{teacher?.name ?? c.assignedTeacherId}</td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-700">
                    {c.requiredRoomType}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-900">
                    {c.weeklyHours}h / {c.sessionDuration}h
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-900">
                    {c.numStudents}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        aria-label={`Edit ${c.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        aria-label={`Delete ${c.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                  No courses match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        title={editingId ? 'Edit Course' : 'Add New Course'}
        subtitle="Weekly hours must be evenly divisible by session duration."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formErrors.length > 0 && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {formErrors.map((err, i) => (
                <div key={i}>{err}</div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Course ID</label>
              <input
                type="text"
                value={form.id}
                disabled={Boolean(editingId)}
                onChange={(e) => setForm({ ...form, id: e.target.value })}
                placeholder="CS401"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Course Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Artificial Intelligence"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Department</label>
              <input
                type="text"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Semester</label>
              <input
                type="number"
                min={1}
                max={12}
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Student Group</label>
              <input
                type="text"
                value={form.studentGroup}
                onChange={(e) => setForm({ ...form, studentGroup: e.target.value })}
                placeholder="CS-3A"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Assigned Teacher</label>
              <select
                value={form.assignedTeacherId}
                onChange={(e) => setForm({ ...form, assignedTeacherId: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.department})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Weekly Hours</label>
              <input
                type="number"
                min={1}
                max={16}
                value={form.weeklyHours}
                onChange={(e) => setForm({ ...form, weeklyHours: Number(e.target.value) })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Session Duration (hrs)
              </label>
              <select
                value={form.sessionDuration}
                onChange={(e) => setForm({ ...form, sessionDuration: Number(e.target.value) })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value={1}>1 hour</option>
                <option value={2}>2 contiguous hours</option>
                <option value={3}>3 contiguous hours</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Required Room Type
              </label>
              <select
                value={form.requiredRoomType}
                onChange={(e) => setForm({ ...form, requiredRoomType: e.target.value as RoomType })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="Classroom">Classroom</option>
                <option value="Laboratory">Laboratory</option>
                <option value="Seminar Hall">Seminar Hall</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Number of Students
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={form.numStudents}
                onChange={(e) => setForm({ ...form, numStudents: Number(e.target.value) })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Academic Difficulty (for balanced daily scheduling)
              </label>
              <select
                value={form.difficulty}
                onChange={(e) => setForm({ ...form, difficulty: e.target.value as DifficultyLevel })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="standard">Standard</option>
                <option value="difficult">Difficult / High-Intensity</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Course'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
