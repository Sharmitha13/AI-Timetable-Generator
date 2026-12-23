import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  ALL_DAYS,
  DEFAULT_WEIGHTS,
  SAMPLE_COURSES,
  SAMPLE_ROOMS,
  SAMPLE_SETTINGS,
  SAMPLE_TEACHERS,
  SAMPLE_TIME_SLOTS,
} from './src/data/sampleData';
import { detectConflicts } from './src/engine/conflicts';
import { formatCsvCell, parseCsvText } from './src/engine/helpers';
import { generateTimetables } from './src/engine/solver';
import {
  validateCourse,
  validateRoom,
  validateTeacher,
} from './src/engine/validators';
import type {
  Course,
  DayOfWeek,
  GenerationRequest,
  InstitutionSettings,
  Room,
  RoomType,
  SavedTimetable,
  Teacher,
  TimeSlotConfig,
} from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');

const FILES = {
  teachers: path.join(DATA_DIR, 'teachers.json'),
  courses: path.join(DATA_DIR, 'courses.json'),
  rooms: path.join(DATA_DIR, 'rooms.json'),
  timeSlots: path.join(DATA_DIR, 'time_slots.json'),
  timetables: path.join(DATA_DIR, 'timetables.json'),
  settings: path.join(DATA_DIR, 'settings.json'),
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`Failed reading ${filePath}:`, err);
    return fallback;
  }
}

function writeJson<T>(filePath: string, data: T): void {
  ensureDataDir();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

function seedIfNeeded(): void {
  ensureDataDir();
  if (!fs.existsSync(FILES.teachers)) writeJson(FILES.teachers, SAMPLE_TEACHERS);
  if (!fs.existsSync(FILES.courses)) writeJson(FILES.courses, SAMPLE_COURSES);
  if (!fs.existsSync(FILES.rooms)) writeJson(FILES.rooms, SAMPLE_ROOMS);
  if (!fs.existsSync(FILES.timeSlots)) writeJson(FILES.timeSlots, SAMPLE_TIME_SLOTS);
  if (!fs.existsSync(FILES.settings)) writeJson(FILES.settings, SAMPLE_SETTINGS);

  if (!fs.existsSync(FILES.timetables)) {
    const teachers = readJson<Teacher[]>(FILES.teachers, SAMPLE_TEACHERS);
    const courses = readJson<Course[]>(FILES.courses, SAMPLE_COURSES);
    const rooms = readJson<Room[]>(FILES.rooms, SAMPLE_ROOMS);
    const timeSlots = readJson<TimeSlotConfig>(FILES.timeSlots, SAMPLE_TIME_SLOTS);

    // Run the real constraint solver on boot so the initial schedule is genuinely solved
    const result = generateTimetables(
      {
        department: 'All',
        semester: 'All',
        studentGroup: 'All',
        numOptions: 2,
        timeoutSeconds: 6,
        weights: DEFAULT_WEIGHTS,
      },
      teachers,
      courses,
      rooms,
      timeSlots
    );

    const saved: SavedTimetable[] =
      result.options.length > 0
        ? [
            {
              id: 'TT-INITIAL-001',
              name: 'Default Institutional Schedule',
              department: 'All',
              semester: 'All',
              studentGroup: 'All',
              status: result.options[0].status,
              createdAt: new Date().toISOString(),
              entries: result.options[0].entries,
              metrics: result.options[0].metrics,
              weights: DEFAULT_WEIGHTS,
              isActive: true,
            },
          ]
        : [];
    writeJson(FILES.timetables, saved);
  }
}

function buildStateResponse() {
  const teachers = readJson<Teacher[]>(FILES.teachers, SAMPLE_TEACHERS);
  const courses = readJson<Course[]>(FILES.courses, SAMPLE_COURSES);
  const rooms = readJson<Room[]>(FILES.rooms, SAMPLE_ROOMS);
  const timeSlots = readJson<TimeSlotConfig>(FILES.timeSlots, SAMPLE_TIME_SLOTS);
  const timetables = readJson<SavedTimetable[]>(FILES.timetables, []);
  const settings = readJson<InstitutionSettings>(FILES.settings, SAMPLE_SETTINGS);

  const active = timetables.find((t) => t.isActive) ?? timetables[0] ?? null;
  const scopeCourses = active
    ? courses.filter((c) => {
        const deptOk = active.department === 'All' || c.department === active.department;
        const semOk = active.semester === 'All' || String(c.semester) === String(active.semester);
        const grpOk = active.studentGroup === 'All' || c.studentGroup === active.studentGroup;
        return deptOk && semOk && grpOk;
      })
    : [];

  const conflicts = active
    ? detectConflicts(active.entries, teachers, courses, rooms, timeSlots, scopeCourses)
    : [];

  return {
    teachers,
    courses,
    rooms,
    timeSlots,
    timetables,
    settings,
    conflicts,
  };
}

async function startServer() {
  seedIfNeeded();

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Full application state
  app.get('/api/state', (_req, res) => {
    res.json(buildStateResponse());
  });

  // Teachers CRUD
  app.post('/api/teachers', (req, res) => {
    const teachers = readJson<Teacher[]>(FILES.teachers, []);
    const incoming = req.body as Teacher;
    const errors = validateTeacher(incoming, teachers);
    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), errors });
    }
    teachers.push({
      ...incoming,
      id: incoming.id.trim(),
      name: incoming.name.trim(),
      department: incoming.department.trim(),
      email: incoming.email.trim(),
    });
    writeJson(FILES.teachers, teachers);
    res.status(201).json(buildStateResponse());
  });

  app.put('/api/teachers/:id', (req, res) => {
    const teachers = readJson<Teacher[]>(FILES.teachers, []);
    const id = req.params.id;
    const idx = teachers.findIndex((t) => t.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Teacher not found.' });
    const incoming = req.body as Teacher;
    const errors = validateTeacher(incoming, teachers, id);
    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), errors });
    }
    teachers[idx] = {
      ...incoming,
      id: incoming.id.trim(),
      name: incoming.name.trim(),
      department: incoming.department.trim(),
      email: incoming.email.trim(),
    };
    writeJson(FILES.teachers, teachers);
    res.json(buildStateResponse());
  });

  app.delete('/api/teachers/:id', (req, res) => {
    const teachers = readJson<Teacher[]>(FILES.teachers, []);
    const courses = readJson<Course[]>(FILES.courses, []);
    const id = req.params.id;
    const usedBy = courses.filter((c) => c.assignedTeacherId === id);
    if (usedBy.length > 0) {
      return res.status(400).json({
        error: `Cannot delete teacher because they are assigned to ${usedBy.length} course(s): ${usedBy.map((c) => c.id).join(', ')}. Reassign those courses first.`,
      });
    }
    const next = teachers.filter((t) => t.id !== id);
    if (next.length === teachers.length) {
      return res.status(404).json({ error: 'Teacher not found.' });
    }
    writeJson(FILES.teachers, next);
    res.json(buildStateResponse());
  });

  // Courses CRUD
  app.post('/api/courses', (req, res) => {
    const courses = readJson<Course[]>(FILES.courses, []);
    const teachers = readJson<Teacher[]>(FILES.teachers, []);
    const incoming = req.body as Course;
    const errors = validateCourse(incoming, courses, teachers);
    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), errors });
    }
    courses.push({
      ...incoming,
      id: incoming.id.trim(),
      name: incoming.name.trim(),
      department: incoming.department.trim(),
      studentGroup: incoming.studentGroup.trim(),
    });
    writeJson(FILES.courses, courses);
    res.status(201).json(buildStateResponse());
  });

  app.put('/api/courses/:id', (req, res) => {
    const courses = readJson<Course[]>(FILES.courses, []);
    const teachers = readJson<Teacher[]>(FILES.teachers, []);
    const id = req.params.id;
    const idx = courses.findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Course not found.' });
    const incoming = req.body as Course;
    const errors = validateCourse(incoming, courses, teachers, id);
    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), errors });
    }
    courses[idx] = {
      ...incoming,
      id: incoming.id.trim(),
      name: incoming.name.trim(),
      department: incoming.department.trim(),
      studentGroup: incoming.studentGroup.trim(),
    };
    writeJson(FILES.courses, courses);
    res.json(buildStateResponse());
  });

  app.delete('/api/courses/:id', (req, res) => {
    const courses = readJson<Course[]>(FILES.courses, []);
    const id = req.params.id;
    const next = courses.filter((c) => c.id !== id);
    if (next.length === courses.length) {
      return res.status(404).json({ error: 'Course not found.' });
    }
    writeJson(FILES.courses, next);
    res.json(buildStateResponse());
  });

  // Rooms CRUD
  app.post('/api/rooms', (req, res) => {
    const rooms = readJson<Room[]>(FILES.rooms, []);
    const incoming = req.body as Room;
    const errors = validateRoom(incoming, rooms);
    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), errors });
    }
    rooms.push({
      ...incoming,
      id: incoming.id.trim(),
      name: incoming.name.trim(),
      building: incoming.building.trim(),
    });
    writeJson(FILES.rooms, rooms);
    res.status(201).json(buildStateResponse());
  });

  app.put('/api/rooms/:id', (req, res) => {
    const rooms = readJson<Room[]>(FILES.rooms, []);
    const id = req.params.id;
    const idx = rooms.findIndex((r) => r.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Room not found.' });
    const incoming = req.body as Room;
    const errors = validateRoom(incoming, rooms, id);
    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), errors });
    }
    rooms[idx] = {
      ...incoming,
      id: incoming.id.trim(),
      name: incoming.name.trim(),
      building: incoming.building.trim(),
    };
    writeJson(FILES.rooms, rooms);
    res.json(buildStateResponse());
  });

  app.delete('/api/rooms/:id', (req, res) => {
    const rooms = readJson<Room[]>(FILES.rooms, []);
    const id = req.params.id;
    const next = rooms.filter((r) => r.id !== id);
    if (next.length === rooms.length) {
      return res.status(404).json({ error: 'Room not found.' });
    }
    writeJson(FILES.rooms, next);
    res.json(buildStateResponse());
  });

  // Time slots update
  app.put('/api/timeslots', (req, res) => {
    const incoming = req.body as TimeSlotConfig;
    if (!incoming.workingDays || incoming.workingDays.length === 0) {
      return res.status(400).json({ error: 'At least one working day is required.' });
    }
    if (!incoming.slots || incoming.slots.filter((s) => !s.isBreak).length === 0) {
      return res.status(400).json({ error: 'At least one non-break teaching slot is required.' });
    }
    const normalized: TimeSlotConfig = {
      workingDays: incoming.workingDays,
      slots: incoming.slots.map((s, idx) => ({
        ...s,
        order: idx + 1,
        label: `${s.startTime} – ${s.endTime}`,
      })),
    };
    writeJson(FILES.timeSlots, normalized);
    res.json(buildStateResponse());
  });

  // Institution settings update
  app.put('/api/settings', (req, res) => {
    const current = readJson<InstitutionSettings>(FILES.settings, SAMPLE_SETTINGS);
    const updated: InstitutionSettings = {
      ...current,
      ...req.body,
    };
    writeJson(FILES.settings, updated);
    res.json(buildStateResponse());
  });

  // AI Timetable Generation Engine endpoint
  app.post('/api/generate', (req, res) => {
    try {
      const request = req.body as GenerationRequest;
      const teachers = readJson<Teacher[]>(FILES.teachers, []);
      const courses = readJson<Course[]>(FILES.courses, []);
      const rooms = readJson<Room[]>(FILES.rooms, []);
      const timeSlots = readJson<TimeSlotConfig>(FILES.timeSlots, SAMPLE_TIME_SLOTS);

      const result = generateTimetables(request, teachers, courses, rooms, timeSlots);
      res.json(result);
    } catch (err) {
      console.error('Generation error:', err);
      res.status(500).json({
        status: 'UNKNOWN',
        message: 'Unexpected solver error while generating timetable.',
        diagnostics: [err instanceof Error ? err.message : String(err)],
        options: [],
        solveTimeMs: 0,
        scope: { department: 'All', semester: 'All', studentGroup: 'All', courseCount: 0, requiredHours: 0 },
      });
    }
  });

  // Save a generated timetable option (validates conflicts first!)
  app.post('/api/timetables/save', (req, res) => {
    const teachers = readJson<Teacher[]>(FILES.teachers, []);
    const courses = readJson<Course[]>(FILES.courses, []);
    const rooms = readJson<Room[]>(FILES.rooms, []);
    const timeSlots = readJson<TimeSlotConfig>(FILES.timeSlots, SAMPLE_TIME_SLOTS);
    const timetables = readJson<SavedTimetable[]>(FILES.timetables, []);

    const payload = req.body as Omit<SavedTimetable, 'id' | 'createdAt' | 'isActive'>;
    const scopeCourses = courses.filter((c) => {
      const deptOk = payload.department === 'All' || c.department === payload.department;
      const semOk = payload.semester === 'All' || String(c.semester) === String(payload.semester);
      const grpOk = payload.studentGroup === 'All' || c.studentGroup === payload.studentGroup;
      return deptOk && semOk && grpOk;
    });

    const conflicts = detectConflicts(
      payload.entries,
      teachers,
      courses,
      rooms,
      timeSlots,
      scopeCourses
    );
    const critical = conflicts.filter((c) => c.severity === 'critical');
    if (critical.length > 0) {
      return res.status(400).json({
        error: `Validation failed with ${critical.length} critical conflict(s). Resolve conflicts before saving.`,
        conflicts,
      });
    }

    const updated = timetables.map((t) => ({ ...t, isActive: false }));
    const saved: SavedTimetable = {
      ...payload,
      id: `TT-${Date.now()}`,
      createdAt: new Date().toISOString(),
      isActive: true,
    };
    updated.unshift(saved);
    writeJson(FILES.timetables, updated);
    res.status(201).json(buildStateResponse());
  });

  app.put('/api/timetables/:id/activate', (req, res) => {
    const timetables = readJson<SavedTimetable[]>(FILES.timetables, []);
    const exists = timetables.some((t) => t.id === req.params.id);
    if (!exists) return res.status(404).json({ error: 'Saved timetable not found.' });
    const updated = timetables.map((t) => ({ ...t, isActive: t.id === req.params.id }));
    writeJson(FILES.timetables, updated);
    res.json(buildStateResponse());
  });

  app.delete('/api/timetables/:id', (req, res) => {
    const timetables = readJson<SavedTimetable[]>(FILES.timetables, []);
    const filtered = timetables.filter((t) => t.id !== req.params.id);
    if (filtered.length > 0 && !filtered.some((t) => t.isActive)) {
      filtered[0].isActive = true;
    }
    writeJson(FILES.timetables, filtered);
    res.json(buildStateResponse());
  });

  // Independent conflict check on arbitrary timetable entries
  app.post('/api/conflicts/check', (req, res) => {
    const teachers = readJson<Teacher[]>(FILES.teachers, []);
    const courses = readJson<Course[]>(FILES.courses, []);
    const rooms = readJson<Room[]>(FILES.rooms, []);
    const timeSlots = readJson<TimeSlotConfig>(FILES.timeSlots, SAMPLE_TIME_SLOTS);
    const entries = req.body.entries ?? [];
    const conflicts = detectConflicts(entries, teachers, courses, rooms, timeSlots);
    res.json({ conflicts });
  });

  // CSV Import
  app.post('/api/data/import', (req, res) => {
    const { entity, csvText } = req.body as { entity: 'teachers' | 'courses' | 'rooms'; csvText: string };
    if (!csvText || !csvText.trim()) {
      return res.status(400).json({ error: 'CSV content is empty.' });
    }
    const rows = parseCsvText(csvText);
    if (rows.length === 0) {
      return res.status(400).json({ error: 'No valid data rows found in CSV.' });
    }

    const timeSlots = readJson<TimeSlotConfig>(FILES.timeSlots, SAMPLE_TIME_SLOTS);
    const allTeaching = timeSlots.slots.filter((s) => !s.isBreak).map((s) => s.id);
    const errors: string[] = [];
    let added = 0;

    if (entity === 'teachers') {
      const teachers = readJson<Teacher[]>(FILES.teachers, []);
      rows.forEach((row, idx) => {
        const candidate: Teacher = {
          id: row.id || row.teacherId || '',
          name: row.name || row.teacherName || '',
          department: row.department || '',
          email: row.email || '',
          assignedSubjects: row.assignedSubjects ? row.assignedSubjects.split(';').map((s) => s.trim()).filter(Boolean) : [],
          availableDays: row.availableDays
            ? (row.availableDays.split(';').map((s) => s.trim()) as DayOfWeek[])
            : [...ALL_DAYS],
          availableSlotIds: row.availableSlotIds
            ? row.availableSlotIds.split(';').map((s) => s.trim()).filter(Boolean)
            : [...allTeaching],
          preferredSlotIds: row.preferredSlotIds
            ? row.preferredSlotIds.split(';').map((s) => s.trim()).filter(Boolean)
            : [],
          maxWeeklyHours: Number(row.maxWeeklyHours || 18),
        };
        const rowErrors = validateTeacher(candidate, teachers);
        if (rowErrors.length > 0) {
          errors.push(`Row ${idx + 2}: ${rowErrors.join(' ')}`);
        } else {
          teachers.push(candidate);
          added++;
        }
      });
      writeJson(FILES.teachers, teachers);
    } else if (entity === 'courses') {
      const courses = readJson<Course[]>(FILES.courses, []);
      const teachers = readJson<Teacher[]>(FILES.teachers, []);
      rows.forEach((row, idx) => {
        const candidate: Course = {
          id: row.id || row.courseId || '',
          name: row.name || row.courseName || '',
          department: row.department || '',
          semester: Number(row.semester || 1),
          studentGroup: row.studentGroup || '',
          assignedTeacherId: row.assignedTeacherId || '',
          weeklyHours: Number(row.weeklyHours || 3),
          sessionDuration: Number(row.sessionDuration || 1),
          requiredRoomType: (row.requiredRoomType as RoomType) || 'Classroom',
          numStudents: Number(row.numStudents || 40),
          difficulty: row.difficulty === 'difficult' ? 'difficult' : 'standard',
        };
        const rowErrors = validateCourse(candidate, courses, teachers);
        if (rowErrors.length > 0) {
          errors.push(`Row ${idx + 2}: ${rowErrors.join(' ')}`);
        } else {
          courses.push(candidate);
          added++;
        }
      });
      writeJson(FILES.courses, courses);
    } else if (entity === 'rooms') {
      const rooms = readJson<Room[]>(FILES.rooms, []);
      rows.forEach((row, idx) => {
        const candidate: Room = {
          id: row.id || row.roomId || '',
          name: row.name || row.roomName || '',
          building: row.building || '',
          type: (row.type as RoomType) || 'Classroom',
          capacity: Number(row.capacity || 40),
          availableDays: row.availableDays
            ? (row.availableDays.split(';').map((s) => s.trim()) as DayOfWeek[])
            : [...ALL_DAYS],
          availableSlotIds: row.availableSlotIds
            ? row.availableSlotIds.split(';').map((s) => s.trim()).filter(Boolean)
            : [...allTeaching],
        };
        const rowErrors = validateRoom(candidate, rooms);
        if (rowErrors.length > 0) {
          errors.push(`Row ${idx + 2}: ${rowErrors.join(' ')}`);
        } else {
          rooms.push(candidate);
          added++;
        }
      });
      writeJson(FILES.rooms, rooms);
    } else {
      return res.status(400).json({ error: 'Unsupported import entity.' });
    }

    res.json({
      added,
      errors,
      state: buildStateResponse(),
    });
  });

  // CSV / JSON Export
  app.get('/api/data/export/:entity', (req, res) => {
    const entity = req.params.entity;
    const format = req.query.format === 'json' ? 'json' : 'csv';

    let payload: unknown;
    let csvRows: string[] = [];

    if (entity === 'teachers') {
      const rows = readJson<Teacher[]>(FILES.teachers, []);
      payload = rows;
      csvRows = [
        'id,name,department,email,assignedSubjects,availableDays,availableSlotIds,preferredSlotIds,maxWeeklyHours',
        ...rows.map((r) =>
          [
            r.id,
            r.name,
            r.department,
            r.email,
            r.assignedSubjects,
            r.availableDays,
            r.availableSlotIds,
            r.preferredSlotIds,
            r.maxWeeklyHours,
          ]
            .map(formatCsvCell)
            .join(',')
        ),
      ];
    } else if (entity === 'courses') {
      const rows = readJson<Course[]>(FILES.courses, []);
      payload = rows;
      csvRows = [
        'id,name,department,semester,studentGroup,assignedTeacherId,weeklyHours,sessionDuration,requiredRoomType,numStudents,difficulty',
        ...rows.map((r) =>
          [
            r.id,
            r.name,
            r.department,
            r.semester,
            r.studentGroup,
            r.assignedTeacherId,
            r.weeklyHours,
            r.sessionDuration,
            r.requiredRoomType,
            r.numStudents,
            r.difficulty,
          ]
            .map(formatCsvCell)
            .join(',')
        ),
      ];
    } else if (entity === 'rooms') {
      const rows = readJson<Room[]>(FILES.rooms, []);
      payload = rows;
      csvRows = [
        'id,name,building,type,capacity,availableDays,availableSlotIds',
        ...rows.map((r) =>
          [r.id, r.name, r.building, r.type, r.capacity, r.availableDays, r.availableSlotIds]
            .map(formatCsvCell)
            .join(',')
        ),
      ];
    } else if (entity === 'timeslots') {
      const rows = readJson<TimeSlotConfig>(FILES.timeSlots, SAMPLE_TIME_SLOTS);
      payload = rows;
      csvRows = [
        'id,startTime,endTime,label,isBreak,breakName,order',
        ...rows.slots.map((s) =>
          [s.id, s.startTime, s.endTime, s.label, s.isBreak, s.breakName ?? '', s.order]
            .map(formatCsvCell)
            .join(',')
        ),
      ];
    } else if (entity === 'timetables') {
      const timetables = readJson<SavedTimetable[]>(FILES.timetables, []);
      const active = timetables.find((t) => t.isActive) ?? timetables[0];
      payload = timetables;
      const entries = active?.entries ?? [];
      csvRows = [
        'day,slotId,courseId,courseName,department,semester,studentGroup,teacherName,roomName,roomType',
        ...entries.map((e) =>
          [
            e.day,
            e.slotId,
            e.courseId,
            e.courseName,
            e.department,
            e.semester,
            e.studentGroup,
            e.teacherName,
            e.roomName,
            e.roomType,
          ]
            .map(formatCsvCell)
            .join(',')
        ),
      ];
    } else {
      return res.status(400).json({ error: 'Invalid export entity.' });
    }

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="${entity}.json"`);
      return res.send(JSON.stringify(payload, null, 2));
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${entity}.csv"`);
    res.send(csvRows.join('\n'));
  });

  // Reset to sample data (and re-run the real solver!)
  app.post('/api/data/reset', (_req, res) => {
    writeJson(FILES.teachers, SAMPLE_TEACHERS);
    writeJson(FILES.courses, SAMPLE_COURSES);
    writeJson(FILES.rooms, SAMPLE_ROOMS);
    writeJson(FILES.timeSlots, SAMPLE_TIME_SLOTS);
    writeJson(FILES.settings, SAMPLE_SETTINGS);
    if (fs.existsSync(FILES.timetables)) fs.unlinkSync(FILES.timetables);
    seedIfNeeded();
    res.json(buildStateResponse());
  });

  // Mount Vite in dev or static dist in prod
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`AI Timetable Generator running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
