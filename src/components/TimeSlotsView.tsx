import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import { ALL_DAYS } from '../data/sampleData';
import type { AppState, DayOfWeek, TimeSlot } from '../types';
import { api } from '../utils/api';

interface TimeSlotsViewProps {
  state: AppState;
  onStateChange: (next: AppState) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

export function TimeSlotsView({ state, onStateChange, onNotify }: TimeSlotsViewProps) {
  const [workingDays, setWorkingDays] = useState<DayOfWeek[]>([...state.timeSlots.workingDays]);
  const [slots, setSlots] = useState<TimeSlot[]>(
    [...state.timeSlots.slots].sort((a, b) => a.order - b.order)
  );
  const [saving, setSaving] = useState(false);

  const toggleDay = (day: DayOfWeek) => {
    setWorkingDays((prev) => {
      const exists = prev.includes(day);
      const next = exists ? prev.filter((d) => d !== day) : [...prev, day];
      return ALL_DAYS.filter((d) => next.includes(d));
    });
  };

  const updateSlot = (idx: number, patch: Partial<TimeSlot>) => {
    setSlots((prev) =>
      prev.map((s, i) => {
        if (i !== idx) return s;
        const merged = { ...s, ...patch };
        merged.label = `${merged.startTime} – ${merged.endTime}`;
        return merged;
      })
    );
  };

  const moveSlot = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= slots.length) return;
    const copy = [...slots];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setSlots(copy.map((s, i) => ({ ...s, order: i + 1 })));
  };

  const addSlot = (isBreak: boolean) => {
    const count = slots.filter((s) => s.isBreak === isBreak).length + 1;
    const newSlot: TimeSlot = {
      id: isBreak ? `B${count}` : `S${count}`,
      startTime: isBreak ? '04:00 PM' : '04:00 PM',
      endTime: isBreak ? '04:15 PM' : '05:00 PM',
      label: isBreak ? '04:00 PM – 04:15 PM' : '04:00 PM – 05:00 PM',
      isBreak,
      breakName: isBreak ? 'Short Break' : undefined,
      order: slots.length + 1,
    };
    setSlots((prev) => [...prev, newSlot]);
  };

  const removeSlot = (idx: number) => {
    setSlots((prev) => prev.filter((_, i) => i !== idx).map((s, i) => ({ ...s, order: i + 1 })));
  };

  const handleSave = async () => {
    if (workingDays.length === 0) {
      onNotify('error', 'Select at least one working day.');
      return;
    }
    const teaching = slots.filter((s) => !s.isBreak);
    if (teaching.length === 0) {
      onNotify('error', 'Add at least one non-break teaching slot.');
      return;
    }
    const ids = new Set<string>();
    for (const s of slots) {
      const trimmed = s.id.trim();
      if (!trimmed) {
        onNotify('error', 'Every time slot must have a valid ID.');
        return;
      }
      if (ids.has(trimmed.toLowerCase())) {
        onNotify('error', `Duplicate slot ID "${trimmed}". Make all IDs unique.`);
        return;
      }
      ids.add(trimmed.toLowerCase());
    }

    setSaving(true);
    try {
      const next = await api.updateTimeSlots({ workingDays, slots });
      onStateChange(next);
      onNotify('success', 'Weekly schedule and time slots saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save time slots.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Time Slot Configuration
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Define working days, teaching periods, and protected break or lunch intervals.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving…' : 'Save Schedule Config'}
        </button>
      </div>

      {/* Working Days */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Working Days</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Select the active academic days included in weekly timetable generation.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {ALL_DAYS.map((day) => {
            const active = workingDays.includes(day);
            return (
              <button
                key={day}
                type="button"
                onClick={() => toggleDay(day)}
                className={`rounded-md border px-4 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {day}
              </button>
            );
          })}
        </div>
      </div>

      {/* Time Slots Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Daily Time Slots & Breaks</h2>
            <p className="text-xs text-slate-500">
              Multi-hour labs will never span across break or lunch periods.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => addSlot(false)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Teaching Slot
            </button>
            <button
              type="button"
              onClick={() => addSlot(true)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Break / Lunch
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-4 py-2.5">Order</th>
                <th className="px-4 py-2.5">Slot ID</th>
                <th className="px-4 py-2.5">Start Time</th>
                <th className="px-4 py-2.5">End Time</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Break Label</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {slots.map((slot, idx) => (
                <tr key={`${slot.id}-${idx}`} className={slot.isBreak ? 'bg-slate-50' : ''}>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{idx + 1}</td>
                  <td className="px-4 py-2.5">
                    <input
                      type="text"
                      value={slot.id}
                      onChange={(e) => updateSlot(idx, { id: e.target.value })}
                      className="w-20 rounded border border-slate-300 px-2 py-1 font-mono text-xs"
                    />
                  </td>
                  <td className="px-4 py-2.5">
                    <input
                      type="text"
                      value={slot.startTime}
                      onChange={(e) => updateSlot(idx, { startTime: e.target.value })}
                      className="w-28 rounded border border-slate-300 px-2 py-1 font-mono text-xs"
                    />
                  </td>
                  <td className="px-4 py-2.5">
                    <input
                      type="text"
                      value={slot.endTime}
                      onChange={(e) => updateSlot(idx, { endTime: e.target.value })}
                      className="w-28 rounded border border-slate-300 px-2 py-1 font-mono text-xs"
                    />
                  </td>
                  <td className="px-4 py-2.5">
                    <select
                      value={slot.isBreak ? 'break' : 'teaching'}
                      onChange={(e) =>
                        updateSlot(idx, {
                          isBreak: e.target.value === 'break',
                          breakName: e.target.value === 'break' ? slot.breakName || 'Break' : undefined,
                        })
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="teaching">Teaching</option>
                      <option value="break">Break / Lunch</option>
                    </select>
                  </td>
                  <td className="px-4 py-2.5">
                    {slot.isBreak ? (
                      <input
                        type="text"
                        value={slot.breakName ?? ''}
                        onChange={(e) => updateSlot(idx, { breakName: e.target.value })}
                        placeholder="Lunch Break"
                        className="w-36 rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveSlot(idx, -1)}
                        disabled={idx === 0}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"
                        aria-label="Move slot up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSlot(idx, 1)}
                        disabled={idx === slots.length - 1}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"
                        aria-label="Move slot down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSlot(idx)}
                        className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        aria-label="Delete slot"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
