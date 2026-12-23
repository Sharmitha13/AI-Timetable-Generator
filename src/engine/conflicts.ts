import type {
  ConflictItem,
  Course,
  Room,
  Teacher,
  TimeSlotConfig,
  TimetableEntry,
} from '../types';

/**
 * Independent Conflict Detection Engine.
 * Audits every scheduled timetable entry against all hard academic constraints:
 * 1. Teacher double-booking
 * 2. Room double-booking
 * 3. Student group overlapping
 * 4. Teacher unavailable during assigned slot or day
 * 5. Room unavailable during assigned slot or day
 * 6. Room capacity mismatch
 * 7. Incorrect room type (e.g. lab course outside a Laboratory)
 * 8. Break / lunch slot violation
 * 9. Missing or mismatched weekly course hours
 * 10. Teacher maximum weekly workload exceeded
 */
export function detectConflicts(
  entries: TimetableEntry[],
  teachers: Teacher[],
  courses: Course[],
  rooms: Room[],
  timeSlots: TimeSlotConfig,
  scopeCourses?: Course[]
): ConflictItem[] {
  const conflicts: ConflictItem[] = [];
  let seq = 1;
  const nextId = () => `CNF-${String(seq++).padStart(3, '0')}`;

  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const slotMap = new Map(timeSlots.slots.map((s) => [s.id, s]));

  // Buckets for double-booking detection
  const teacherSlotMap = new Map<string, TimetableEntry[]>();
  const roomSlotMap = new Map<string, TimetableEntry[]>();
  const groupSlotMap = new Map<string, TimetableEntry[]>();
  const courseHoursMap = new Map<string, number>();
  const teacherHoursMap = new Map<string, number>();

  for (const entry of entries) {
    const slotKey = `${entry.day}::${entry.slotId}`;

    // Accumulate buckets
    const tKey = `${entry.teacherId}::${slotKey}`;
    teacherSlotMap.set(tKey, [...(teacherSlotMap.get(tKey) ?? []), entry]);

    const rKey = `${entry.roomId}::${slotKey}`;
    roomSlotMap.set(rKey, [...(roomSlotMap.get(rKey) ?? []), entry]);

    const gKey = `${entry.studentGroup}::${slotKey}`;
    groupSlotMap.set(gKey, [...(groupSlotMap.get(gKey) ?? []), entry]);

    courseHoursMap.set(entry.courseId, (courseHoursMap.get(entry.courseId) ?? 0) + 1);
    teacherHoursMap.set(entry.teacherId, (teacherHoursMap.get(entry.teacherId) ?? 0) + 1);

    const slot = slotMap.get(entry.slotId);
    const teacher = teacherMap.get(entry.teacherId);
    const room = roomMap.get(entry.roomId);

    // Rule: Break / Lunch violation
    if (slot?.isBreak) {
      conflicts.push({
        id: nextId(),
        type: 'BREAK_SLOT_VIOLATION',
        severity: 'critical',
        title: 'Class scheduled during break period',
        description: `${entry.courseName} (${entry.studentGroup}) is scheduled during ${slot.breakName ?? 'Break'} (${slot.label}) on ${entry.day}.`,
        affectedEntries: [entry.id],
        details: {
          day: entry.day,
          slotId: entry.slotId,
          courseName: entry.courseName,
          studentGroup: entry.studentGroup,
        },
      });
    }

    // Rule: Teacher unavailability
    if (teacher) {
      const dayOk = teacher.availableDays.includes(entry.day);
      const slotOk = teacher.availableSlotIds.includes(entry.slotId);
      if (!dayOk || !slotOk) {
        conflicts.push({
          id: nextId(),
          type: 'TEACHER_UNAVAILABLE',
          severity: 'critical',
          title: 'Teacher unavailable for assigned slot',
          description: `${teacher.name} is marked unavailable on ${entry.day} during ${slot?.label ?? entry.slotId} (${entry.courseName}).`,
          affectedEntries: [entry.id],
          details: {
            day: entry.day,
            slotId: entry.slotId,
            teacherName: teacher.name,
            courseName: entry.courseName,
            studentGroup: entry.studentGroup,
          },
        });
      }
    }

    // Rule: Room unavailability
    if (room) {
      const dayOk = room.availableDays.includes(entry.day);
      const slotOk = room.availableSlotIds.includes(entry.slotId);
      if (!dayOk || !slotOk) {
        conflicts.push({
          id: nextId(),
          type: 'ROOM_UNAVAILABLE',
          severity: 'critical',
          title: 'Room unavailable during assigned slot',
          description: `${room.name} is marked unavailable on ${entry.day} during ${slot?.label ?? entry.slotId} (${entry.courseName}).`,
          affectedEntries: [entry.id],
          details: {
            day: entry.day,
            slotId: entry.slotId,
            roomName: room.name,
            courseName: entry.courseName,
          },
        });
      }

      // Rule: Room capacity check
      if (room.capacity < entry.numStudents) {
        conflicts.push({
          id: nextId(),
          type: 'ROOM_CAPACITY_MISMATCH',
          severity: 'critical',
          title: 'Room capacity insufficient',
          description: `${room.name} seats ${room.capacity} students, but ${entry.courseName} (${entry.studentGroup}) has ${entry.numStudents} students.`,
          affectedEntries: [entry.id],
          details: {
            day: entry.day,
            slotId: entry.slotId,
            roomName: room.name,
            courseName: entry.courseName,
            studentGroup: entry.studentGroup,
          },
        });
      }

      // Rule: Room type mismatch (strict check for Laboratory / Seminar Hall / Classroom)
      const course = courses.find((c) => c.id === entry.courseId);
      if (course && room.type !== course.requiredRoomType) {
        conflicts.push({
          id: nextId(),
          type: 'INCORRECT_ROOM_TYPE',
          severity: 'critical',
          title: 'Incorrect room type assigned',
          description: `${course.name} requires a ${course.requiredRoomType}, but is assigned to ${room.name} (${room.type}) on ${entry.day}.`,
          affectedEntries: [entry.id],
          details: {
            day: entry.day,
            slotId: entry.slotId,
            roomName: room.name,
            courseName: course.name,
            studentGroup: entry.studentGroup,
          },
        });
      }
    }
  }

  // Rule: Teacher double-booking
  for (const [, list] of teacherSlotMap.entries()) {
    if (list.length > 1) {
      const first = list[0];
      const slot = slotMap.get(first.slotId);
      const courseLabels = list.map((e) => `${e.courseName} (${e.studentGroup})`).join(' and ');
      conflicts.push({
        id: nextId(),
        type: 'TEACHER_DOUBLE_BOOKING',
        severity: 'critical',
        title: 'Teacher double-booked',
        description: `${first.teacherName} is assigned to ${list.length} simultaneous classes on ${first.day} (${slot?.label ?? first.slotId}): ${courseLabels}.`,
        affectedEntries: list.map((e) => e.id),
        details: {
          day: first.day,
          slotId: first.slotId,
          teacherName: first.teacherName,
        },
      });
    }
  }

  // Rule: Room double-booking
  for (const [, list] of roomSlotMap.entries()) {
    if (list.length > 1) {
      const first = list[0];
      const slot = slotMap.get(first.slotId);
      const courseLabels = list.map((e) => `${e.courseName} (${e.studentGroup})`).join(' and ');
      conflicts.push({
        id: nextId(),
        type: 'ROOM_DOUBLE_BOOKING',
        severity: 'critical',
        title: 'Classroom double-booked',
        description: `${first.roomName} is booked for ${list.length} classes simultaneously on ${first.day} (${slot?.label ?? first.slotId}): ${courseLabels}.`,
        affectedEntries: list.map((e) => e.id),
        details: {
          day: first.day,
          slotId: first.slotId,
          roomName: first.roomName,
        },
      });
    }
  }

  // Rule: Student group overlap
  for (const [, list] of groupSlotMap.entries()) {
    if (list.length > 1) {
      const first = list[0];
      const slot = slotMap.get(first.slotId);
      const courseLabels = list.map((e) => e.courseName).join(' and ');
      conflicts.push({
        id: nextId(),
        type: 'GROUP_OVERLAP',
        severity: 'critical',
        title: 'Student group schedule overlap',
        description: `Group ${first.studentGroup} has ${list.length} overlapping classes on ${first.day} (${slot?.label ?? first.slotId}): ${courseLabels}.`,
        affectedEntries: list.map((e) => e.id),
        details: {
          day: first.day,
          slotId: first.slotId,
          studentGroup: first.studentGroup,
        },
      });
    }
  }

  // Rule: Missing weekly hours check (for courses in scope)
  const coursesToAudit = scopeCourses ?? (entries.length > 0 ? courses : []);
  for (const course of coursesToAudit) {
    const scheduled = courseHoursMap.get(course.id) ?? 0;
    if (entries.length > 0 && scheduled < course.weeklyHours) {
      conflicts.push({
        id: nextId(),
        type: 'MISSING_WEEKLY_HOURS',
        severity: 'critical',
        title: 'Missing weekly course hours',
        description: `${course.name} (${course.studentGroup}) requires ${course.weeklyHours} hrs/week but only ${scheduled} hrs are scheduled.`,
        affectedEntries: entries.filter((e) => e.courseId === course.id).map((e) => e.id),
        details: {
          courseName: course.name,
          studentGroup: course.studentGroup,
        },
      });
    }
  }

  // Rule: Teacher max weekly hours warning
  for (const [teacherId, assignedHours] of teacherHoursMap.entries()) {
    const teacher = teacherMap.get(teacherId);
    if (teacher && assignedHours > teacher.maxWeeklyHours) {
      conflicts.push({
        id: nextId(),
        type: 'TEACHER_OVERLOAD',
        severity: 'warning',
        title: 'Teacher exceeds maximum weekly workload',
        description: `${teacher.name} is assigned ${assignedHours} hrs/week, exceeding the maximum limit of ${teacher.maxWeeklyHours} hrs/week.`,
        affectedEntries: entries.filter((e) => e.teacherId === teacherId).map((e) => e.id),
        details: {
          teacherName: teacher.name,
        },
      });
    }
  }

  return conflicts;
}
