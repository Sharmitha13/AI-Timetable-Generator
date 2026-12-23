import assert from 'assert';
import {
  DEFAULT_WEIGHTS,
  SAMPLE_COURSES,
  SAMPLE_ROOMS,
  SAMPLE_TEACHERS,
  SAMPLE_TIME_SLOTS,
} from '../src/data/sampleData';
import { detectConflicts } from '../src/engine/conflicts';
import { generateTimetables } from '../src/engine/solver';
import type { Course, TimetableEntry } from '../src/types';

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS  ${name}`);
  } catch (err) {
    console.error(`FAIL  ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// 1. Real timetable generation produces conflict-free schedule for full sample dataset
const genResult = generateTimetables(
  {
    department: 'All',
    semester: 'All',
    studentGroup: 'All',
    numOptions: 2,
    timeoutSeconds: 10,
    weights: DEFAULT_WEIGHTS,
  },
  SAMPLE_TEACHERS,
  SAMPLE_COURSES,
  SAMPLE_ROOMS,
  SAMPLE_TIME_SLOTS
);

runTest('Generates OPTIMAL or FEASIBLE conflict-free options', () => {
  assert.ok(genResult.status === 'OPTIMAL' || genResult.status === 'FEASIBLE');
  assert.ok(genResult.options.length >= 1);
  assert.strictEqual(genResult.options[0].conflictCount, 0);
});

const bestEntries = genResult.options[0]?.entries ?? [];

runTest('Completes exact weekly hours for every course', () => {
  for (const c of SAMPLE_COURSES) {
    const scheduled = bestEntries.filter((e) => e.courseId === c.id).length;
    assert.strictEqual(scheduled, c.weeklyHours, `${c.id} expected ${c.weeklyHours}, got ${scheduled}`);
  }
});

runTest('No teacher, room, or student group double-booking', () => {
  const conflicts = detectConflicts(
    bestEntries,
    SAMPLE_TEACHERS,
    SAMPLE_COURSES,
    SAMPLE_ROOMS,
    SAMPLE_TIME_SLOTS,
    SAMPLE_COURSES
  );
  const critical = conflicts.filter((c) => c.severity === 'critical');
  assert.strictEqual(critical.length, 0, JSON.stringify(critical));
});

runTest('Laboratory courses strictly assigned to Laboratory rooms with sufficient capacity', () => {
  for (const e of bestEntries) {
    const c = SAMPLE_COURSES.find((x) => x.id === e.courseId)!;
    const r = SAMPLE_ROOMS.find((x) => x.id === e.roomId)!;
    assert.strictEqual(r.type, c.requiredRoomType);
    assert.ok(r.capacity >= c.numStudents);
  }
});

runTest('No classes scheduled during break or lunch slots', () => {
  const breakIds = new Set(SAMPLE_TIME_SLOTS.slots.filter((s) => s.isBreak).map((s) => s.id));
  for (const e of bestEntries) {
    assert.ok(!breakIds.has(e.slotId), `Entry ${e.id} placed in break slot ${e.slotId}`);
  }
});

runTest('Teacher availability strictly respected', () => {
  for (const e of bestEntries) {
    const t = SAMPLE_TEACHERS.find((x) => x.id === e.teacherId)!;
    assert.ok(t.availableDays.includes(e.day));
    assert.ok(t.availableSlotIds.includes(e.slotId));
  }
});

runTest('Returns INFEASIBLE (no fake schedule) when room capacity is impossible', () => {
  const impossibleCourses: Course[] = [
    {
      ...SAMPLE_COURSES[0],
      id: 'LAB-HUGE',
      requiredRoomType: 'Laboratory',
      numStudents: 250,
    },
  ];
  const res = generateTimetables(
    {
      department: 'All',
      semester: 'All',
      studentGroup: 'All',
      numOptions: 1,
      timeoutSeconds: 4,
      weights: DEFAULT_WEIGHTS,
    },
    SAMPLE_TEACHERS,
    impossibleCourses,
    SAMPLE_ROOMS,
    SAMPLE_TIME_SLOTS
  );
  assert.strictEqual(res.status, 'INFEASIBLE');
  assert.strictEqual(res.options.length, 0);
  assert.ok(res.diagnostics.length > 0);
});

runTest('Conflict detector catches injected teacher double-booking and room type mismatch', () => {
  const first = bestEntries[0];
  const labCourse = SAMPLE_COURSES.find((c) => c.requiredRoomType === 'Laboratory')!;
  const classroom = SAMPLE_ROOMS.find((r) => r.type === 'Classroom')!;
  const badEntries: TimetableEntry[] = [
    first,
    { ...first, id: 'BAD-1', courseId: 'X1', studentGroup: 'GRP-Z' }, // teacher + room double booking
    {
      ...first,
      id: 'BAD-2',
      courseId: labCourse.id,
      courseName: labCourse.name,
      roomId: classroom.id,
      roomName: classroom.name,
      roomType: 'Classroom',
      day: 'Saturday',
      slotId: 'S6',
    },
  ];
  const detected = detectConflicts(
    badEntries,
    SAMPLE_TEACHERS,
    SAMPLE_COURSES,
    SAMPLE_ROOMS,
    SAMPLE_TIME_SLOTS
  );
  assert.ok(detected.some((c) => c.type === 'TEACHER_DOUBLE_BOOKING'));
  assert.ok(detected.some((c) => c.type === 'ROOM_DOUBLE_BOOKING'));
  assert.ok(detected.some((c) => c.type === 'INCORRECT_ROOM_TYPE'));
});

if (!process.exitCode) {
  console.log('\nAll automated constraint, solver, infeasible, and conflict tests passed.');
}
