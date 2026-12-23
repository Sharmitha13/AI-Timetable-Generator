import type {
  AppState,
  Course,
  GenerationRequest,
  GenerationResponse,
  InstitutionSettings,
  Room,
  SavedTimetable,
  Teacher,
  TimeSlotConfig,
} from '../types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getState: () => request<AppState>('/api/state'),

  createTeacher: (teacher: Teacher) =>
    request<AppState>('/api/teachers', { method: 'POST', body: JSON.stringify(teacher) }),
  updateTeacher: (id: string, teacher: Teacher) =>
    request<AppState>(`/api/teachers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(teacher),
    }),
  deleteTeacher: (id: string) =>
    request<AppState>(`/api/teachers/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  createCourse: (course: Course) =>
    request<AppState>('/api/courses', { method: 'POST', body: JSON.stringify(course) }),
  updateCourse: (id: string, course: Course) =>
    request<AppState>(`/api/courses/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(course),
    }),
  deleteCourse: (id: string) =>
    request<AppState>(`/api/courses/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  createRoom: (room: Room) =>
    request<AppState>('/api/rooms', { method: 'POST', body: JSON.stringify(room) }),
  updateRoom: (id: string, room: Room) =>
    request<AppState>(`/api/rooms/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(room),
    }),
  deleteRoom: (id: string) =>
    request<AppState>(`/api/rooms/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  updateTimeSlots: (config: TimeSlotConfig) =>
    request<AppState>('/api/timeslots', { method: 'PUT', body: JSON.stringify(config) }),

  updateSettings: (settings: Partial<InstitutionSettings>) =>
    request<AppState>('/api/settings', { method: 'PUT', body: JSON.stringify(settings) }),

  generateTimetables: (payload: GenerationRequest) =>
    request<GenerationResponse>('/api/generate', { method: 'POST', body: JSON.stringify(payload) }),

  saveTimetable: (payload: Omit<SavedTimetable, 'id' | 'createdAt' | 'isActive'>) =>
    request<AppState>('/api/timetables/save', { method: 'POST', body: JSON.stringify(payload) }),
  activateTimetable: (id: string) =>
    request<AppState>(`/api/timetables/${encodeURIComponent(id)}/activate`, { method: 'PUT' }),
  deleteTimetable: (id: string) =>
    request<AppState>(`/api/timetables/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  importCsv: (entity: 'teachers' | 'courses' | 'rooms', csvText: string) =>
    request<{ added: number; errors: string[]; state: AppState }>('/api/data/import', {
      method: 'POST',
      body: JSON.stringify({ entity, csvText }),
    }),

  resetData: () => request<AppState>('/api/data/reset', { method: 'POST' }),
};
