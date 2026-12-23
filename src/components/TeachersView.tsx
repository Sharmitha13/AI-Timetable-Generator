import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { ALL_DAYS } from '../data/sampleData';
import { validateTeacher } from '../engine/validators';
import type { AppState, DayOfWeek, Teacher } from '../types';
import { api } from '../utils/api';
import { Modal } from './ui/Modal';

interface TeachersViewProps {
  state: AppState;
  onStateChange: (next: AppState) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

export function TeachersView({ state, onStateChange, onNotify }: TeachersViewProps) {
  const { teachers, courses, timeSlots } = state;
  const teachingSlots = useMemo(
    () => timeSlots.slots.filter((s) => !s.isBreak).sort((a, b) => a.order - b.order),
    [timeSlots]
  );

  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<Teacher>({
    id: '',
    name: '',
    department: '',
    email: '',
    assignedSubjects: [],
    availableDays: [...timeSlots.workingDays],
    availableSlotIds: teachingSlots.map((s) => s.id),
    preferredSlotIds: [],
    maxWeeklyHours: 16,
  });
  const [subjectsText, setSubjectsText] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      (t) =>
        t.id.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q)
    );
  }, [teachers, query]);

  const openAdd = () => {
    setEditingId(null);
    setFormErrors([]);
    setForm({
      id: `T${String(teachers.length + 1).padStart(3, '0')}`,
      name: '',
      department: 'Computer Science',
      email: '',
      assignedSubjects: [],
      availableDays: [...timeSlots.workingDays],
      availableSlotIds: teachingSlots.map((s) => s.id),
      preferredSlotIds: teachingSlots.slice(0, 3).map((s) => s.id),
      maxWeeklyHours: 16,
    });
    setSubjectsText('');
    setModalOpen(true);
  };

  const openEdit = (t: Teacher) => {
    setEditingId(t.id);
    setFormErrors([]);
    setForm({
      ...t,
      availableDays: [...t.availableDays],
      availableSlotIds: [...t.availableSlotIds],
      preferredSlotIds: [...t.preferredSlotIds],
    });
    setSubjectsText(t.assignedSubjects.join(', '));
    setModalOpen(true);
  };

  const toggleDay = (day: DayOfWeek) => {
    setForm((prev) => ({
      ...prev,
      availableDays: prev.availableDays.includes(day)
        ? prev.availableDays.filter((d) => d !== day)
        : [...prev.availableDays, day],
    }));
  };

  const toggleSlot = (field: 'availableSlotIds' | 'preferredSlotIds', id: string) => {
    setForm((prev) => {
      const exists = prev[field].includes(id);
      const nextList = exists ? prev[field].filter((x) => x !== id) : [...prev[field], id];
      return { ...prev, [field]: nextList };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Teacher = {
      ...form,
      assignedSubjects: subjectsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    const errors = validateTeacher(payload, teachers, editingId ?? undefined);
    if (errors.length > 0) {
      setFormErrors(errors);
      return;
    }
    setSaving(true);
    try {
      const next = editingId
        ? await api.updateTeacher(editingId, payload)
        : await api.createTeacher(payload);
      onStateChange(next);
      setModalOpen(false);
      onNotify('success', editingId ? 'Teacher updated successfully.' : 'Teacher added successfully.');
    } catch (err) {
      setFormErrors([err instanceof Error ? err.message : 'Failed to save teacher.']);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (teacher: Teacher) => {
    try {
      const next = await api.deleteTeacher(teacher.id);
      onStateChange(next);
      onNotify('success', `Removed ${teacher.name}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Cannot delete teacher.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Teacher Management
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Manage faculty profiles, availability windows, preferred teaching slots, and maximum weekly workloads.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
        >
          <Plus className="h-4 w-4" />
          Add Teacher
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search teachers by ID, name, or department…"
          className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
        />
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[820px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Teacher</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Assigned Courses</th>
              <th className="px-4 py-3">Availability</th>
              <th className="px-4 py-3 text-right">Max Hrs</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.map((t) => {
              const assignedCourses = courses.filter((c) => c.assignedTeacherId === t.id);
              const assignedHours = assignedCourses.reduce((s, c) => s + c.weeklyHours, 0);
              return (
                <tr key={t.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{t.id}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{t.name}</div>
                    <div className="text-xs text-slate-500">{t.email}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{t.department}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>
                      {assignedCourses.length > 0
                        ? `${assignedCourses.length} course(s) · ${assignedHours} hrs/wk`
                        : t.assignedSubjects.join(', ') || 'None assigned'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {t.availableDays.length} days · {t.availableSlotIds.length} slots
                    {t.preferredSlotIds.length > 0 && ` · Pref: ${t.preferredSlotIds.join(', ')}`}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                    {t.maxWeeklyHours}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        aria-label={`Edit ${t.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(t)}
                        className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        aria-label={`Delete ${t.name}`}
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
                <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                  No teachers match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        title={editingId ? 'Edit Teacher' : 'Add New Teacher'}
        subtitle="Configure teacher profile, availability, and preferred teaching slots."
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
              <label className="mb-1 block text-xs font-medium text-slate-700">Teacher ID</label>
              <input
                type="text"
                value={form.id}
                disabled={Boolean(editingId)}
                onChange={(e) => setForm({ ...form, id: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Full Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Dr. Anitha Raman"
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
              <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="faculty@alcott.edu"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Max Weekly Hours</label>
              <input
                type="number"
                min={1}
                max={40}
                value={form.maxWeeklyHours}
                onChange={(e) => setForm({ ...form, maxWeeklyHours: Number(e.target.value) })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Subjects (comma-separated)
              </label>
              <input
                type="text"
                value={subjectsText}
                onChange={(e) => setSubjectsText(e.target.value)}
                placeholder="Machine Learning, AI Lab"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Available Days</label>
            <div className="flex flex-wrap gap-2">
              {ALL_DAYS.map((day) => {
                const active = form.availableDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {day.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Available Teaching Slots
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {teachingSlots.map((slot) => {
                const active = form.availableSlotIds.includes(slot.id);
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => toggleSlot('availableSlotIds', slot.id)}
                    className={`rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'border-blue-700 bg-blue-50 font-medium text-blue-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-mono font-semibold">{slot.id}</div>
                    <div className="text-[11px]">{slot.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Preferred Time Slots (Soft Constraint)
            </label>
            <div className="flex flex-wrap gap-2">
              {teachingSlots.map((slot) => {
                const active = form.preferredSlotIds.includes(slot.id);
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => toggleSlot('preferredSlotIds', slot.id)}
                    className={`rounded-md border px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                      active
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {slot.id} ({slot.startTime})
                  </button>
                );
              })}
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
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Teacher'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
