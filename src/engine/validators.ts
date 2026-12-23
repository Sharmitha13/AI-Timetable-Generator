import type { Course, Room, Teacher, TimeSlot } from '../types';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateTeacher(
  input: Partial<Teacher>,
  existingTeachers: Teacher[],
  editingId?: string
): string[] {
  const errors: string[] = [];
  const id = (input.id ?? '').trim();
  const name = (input.name ?? '').trim();
  const dept = (input.department ?? '').trim();
  const email = (input.email ?? '').trim();

  if (!id) errors.push('Teacher ID is required.');
  if (!name) errors.push('Teacher name is required.');
  if (!dept) errors.push('Department is required.');
  if (!email) {
    errors.push('Email address is required.');
  } else if (!EMAIL_REGEX.test(email)) {
    errors.push('Please enter a valid email address.');
  }

  const duplicate = existingTeachers.find(
    (t) => t.id.toLowerCase() === id.toLowerCase() && t.id !== editingId
  );
  if (duplicate) errors.push(`Teacher ID "${id}" already exists.`);

  if (!input.availableDays || input.availableDays.length === 0) {
    errors.push('Select at least one available working day.');
  }
  if (!input.availableSlotIds || input.availableSlotIds.length === 0) {
    errors.push('Select at least one available teaching time slot.');
  }
  if (
    typeof input.maxWeeklyHours !== 'number' ||
    Number.isNaN(input.maxWeeklyHours) ||
    input.maxWeeklyHours < 1 ||
    input.maxWeeklyHours > 40
  ) {
    errors.push('Maximum weekly hours must be between 1 and 40.');
  }

  return errors;
}

export function validateCourse(
  input: Partial<Course>,
  existingCourses: Course[],
  teachers: Teacher[],
  editingId?: string
): string[] {
  const errors: string[] = [];
  const id = (input.id ?? '').trim();
  const name = (input.name ?? '').trim();
  const dept = (input.department ?? '').trim();
  const group = (input.studentGroup ?? '').trim();

  if (!id) errors.push('Course ID is required.');
  if (!name) errors.push('Course name is required.');
  if (!dept) errors.push('Department is required.');
  if (!group) errors.push('Student group is required.');

  const duplicate = existingCourses.find(
    (c) => c.id.toLowerCase() === id.toLowerCase() && c.id !== editingId
  );
  if (duplicate) errors.push(`Course ID "${id}" already exists.`);

  if (!input.assignedTeacherId || !teachers.some((t) => t.id === input.assignedTeacherId)) {
    errors.push('Assign a valid teacher to this course.');
  }
  if (
    typeof input.semester !== 'number' ||
    input.semester < 1 ||
    input.semester > 12
  ) {
    errors.push('Semester must be between 1 and 12.');
  }
  if (
    typeof input.weeklyHours !== 'number' ||
    input.weeklyHours < 1 ||
    input.weeklyHours > 16
  ) {
    errors.push('Weekly hours must be between 1 and 16.');
  }
  if (
    typeof input.sessionDuration !== 'number' ||
    input.sessionDuration < 1 ||
    input.sessionDuration > 4
  ) {
    errors.push('Session duration must be between 1 and 4 hours.');
  }
  if (
    typeof input.weeklyHours === 'number' &&
    typeof input.sessionDuration === 'number' &&
    input.sessionDuration > input.weeklyHours
  ) {
    errors.push('Session duration cannot exceed total weekly hours.');
  }
  if (
    typeof input.weeklyHours === 'number' &&
    typeof input.sessionDuration === 'number' &&
    input.sessionDuration > 0 &&
    input.weeklyHours % input.sessionDuration !== 0
  ) {
    errors.push('Weekly hours must be evenly divisible by session duration.');
  }
  if (
    typeof input.numStudents !== 'number' ||
    input.numStudents < 1 ||
    input.numStudents > 500
  ) {
    errors.push('Number of students must be between 1 and 500.');
  }
  if (!input.requiredRoomType) {
    errors.push('Required room type is required.');
  }

  return errors;
}

export function validateRoom(
  input: Partial<Room>,
  existingRooms: Room[],
  editingId?: string
): string[] {
  const errors: string[] = [];
  const id = (input.id ?? '').trim();
  const name = (input.name ?? '').trim();
  const building = (input.building ?? '').trim();

  if (!id) errors.push('Room ID is required.');
  if (!name) errors.push('Room name is required.');
  if (!building) errors.push('Building name is required.');

  const duplicate = existingRooms.find(
    (r) => r.id.toLowerCase() === id.toLowerCase() && r.id !== editingId
  );
  if (duplicate) errors.push(`Room ID "${id}" already exists.`);

  if (!input.type) errors.push('Room type is required.');
  if (
    typeof input.capacity !== 'number' ||
    Number.isNaN(input.capacity) ||
    input.capacity < 1 ||
    input.capacity > 1000
  ) {
    errors.push('Room capacity must be between 1 and 1000.');
  }
  if (!input.availableDays || input.availableDays.length === 0) {
    errors.push('Select at least one available day for the room.');
  }
  if (!input.availableSlotIds || input.availableSlotIds.length === 0) {
    errors.push('Select at least one available teaching slot for the room.');
  }

  return errors;
}

export function validateTimeSlot(
  input: Partial<TimeSlot>,
  existingSlots: TimeSlot[],
  editingId?: string
): string[] {
  const errors: string[] = [];
  const id = (input.id ?? '').trim();
  const startTime = (input.startTime ?? '').trim();
  const endTime = (input.endTime ?? '').trim();

  if (!id) errors.push('Slot ID is required.');
  if (!startTime || !endTime) errors.push('Start time and end time are required.');

  const duplicate = existingSlots.find(
    (s) => s.id.toLowerCase() === id.toLowerCase() && s.id !== editingId
  );
  if (duplicate) errors.push(`Time slot ID "${id}" already exists.`);

  if (input.isBreak && !(input.breakName ?? '').trim()) {
    errors.push('Provide a label for the break/lunch period.');
  }

  return errors;
}
