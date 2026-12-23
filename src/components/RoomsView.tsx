import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { ALL_DAYS } from '../data/sampleData';
import { validateRoom } from '../engine/validators';
import type { AppState, DayOfWeek, Room, RoomType } from '../types';
import { api } from '../utils/api';
import { Modal } from './ui/Modal';

interface RoomsViewProps {
  state: AppState;
  onStateChange: (next: AppState) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

export function RoomsView({ state, onStateChange, onNotify }: RoomsViewProps) {
  const { rooms, timeSlots } = state;
  const teachingSlots = useMemo(
    () => timeSlots.slots.filter((s) => !s.isBreak).sort((a, b) => a.order - b.order),
    [timeSlots]
  );

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | RoomType>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<Room>({
    id: '',
    name: '',
    building: 'Academic Block A',
    type: 'Classroom',
    capacity: 60,
    availableDays: [...timeSlots.workingDays],
    availableSlotIds: teachingSlots.map((s) => s.id),
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rooms.filter((r) => {
      if (typeFilter !== 'All' && r.type !== typeFilter) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.building.toLowerCase().includes(q)
      );
    });
  }, [rooms, query, typeFilter]);

  const openAdd = () => {
    setEditingId(null);
    setFormErrors([]);
    setForm({
      id: '',
      name: '',
      building: 'Academic Block A',
      type: 'Classroom',
      capacity: 60,
      availableDays: [...timeSlots.workingDays],
      availableSlotIds: teachingSlots.map((s) => s.id),
    });
    setModalOpen(true);
  };

  const openEdit = (r: Room) => {
    setEditingId(r.id);
    setFormErrors([]);
    setForm({
      ...r,
      availableDays: [...r.availableDays],
      availableSlotIds: [...r.availableSlotIds],
    });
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

  const toggleSlot = (id: string) => {
    setForm((prev) => ({
      ...prev,
      availableSlotIds: prev.availableSlotIds.includes(id)
        ? prev.availableSlotIds.filter((x) => x !== id)
        : [...prev.availableSlotIds, id],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateRoom(form, rooms, editingId ?? undefined);
    if (errors.length > 0) {
      setFormErrors(errors);
      return;
    }
    setSaving(true);
    try {
      const next = editingId ? await api.updateRoom(editingId, form) : await api.createRoom(form);
      onStateChange(next);
      setModalOpen(false);
      onNotify('success', editingId ? 'Room updated successfully.' : 'Room added successfully.');
    } catch (err) {
      setFormErrors([err instanceof Error ? err.message : 'Failed to save room.']);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (r: Room) => {
    try {
      const next = await api.deleteRoom(r.id);
      onStateChange(next);
      onNotify('success', `Removed ${r.name}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Cannot delete room.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Classroom & Laboratory Management
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Laboratory courses are strictly restricted to Laboratory rooms with adequate seating capacity.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
        >
          <Plus className="h-4 w-4" />
          Add Room
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search rooms by ID, name, or building…"
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
          {(['All', 'Classroom', 'Laboratory', 'Seminar Hall'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setTypeFilter(type)}
              className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                typeFilter === type
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="px-4 py-3">Room ID</th>
              <th className="px-4 py-3">Room Name</th>
              <th className="px-4 py-3">Building</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3 text-right">Capacity</th>
              <th className="px-4 py-3">Availability</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-mono text-xs text-slate-600">{r.id}</td>
                <td className="px-4 py-3 font-medium text-slate-900">{r.name}</td>
                <td className="px-4 py-3 text-slate-700">{r.building}</td>
                <td className="px-4 py-3 text-xs font-medium text-slate-700">{r.type}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                  {r.capacity}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {r.availableDays.length} days · {r.availableSlotIds.length} slots
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(r)}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      aria-label={`Edit ${r.name}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(r)}
                      className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                      aria-label={`Delete ${r.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                  No rooms match your filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        title={editingId ? 'Edit Room' : 'Add New Room'}
        subtitle="Specify room type, seating capacity, and available schedule windows."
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
              <label className="mb-1 block text-xs font-medium text-slate-700">Room ID</label>
              <input
                type="text"
                value={form.id}
                disabled={Boolean(editingId)}
                onChange={(e) => setForm({ ...form, id: e.target.value })}
                placeholder="R301"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Room Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="LH-301"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Building</label>
              <input
                type="text"
                value={form.building}
                onChange={(e) => setForm({ ...form, building: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Room Type</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as RoomType })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="Classroom">Classroom</option>
                <option value="Laboratory">Laboratory</option>
                <option value="Seminar Hall">Seminar Hall</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Seating Capacity
              </label>
              <input
                type="number"
                min={1}
                max={1000}
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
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
              Available Time Slots
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {teachingSlots.map((slot) => {
                const active = form.availableSlotIds.includes(slot.id);
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => toggleSlot(slot.id)}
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
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Room'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
