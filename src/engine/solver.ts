import { detectConflicts } from './conflicts';
import type {
  Course,
  DayOfWeek,
  GenerationRequest,
  GenerationResponse,
  ObjectiveBreakdown,
  OptimizationWeights,
  Room,
  SolverStatus,
  Teacher,
  TimeSlot,
  TimeSlotConfig,
  TimetableEntry,
  TimetableOption,
} from '../types';

/**
 * Deterministic seeded PRNG (Mulberry32) so multiple timetable options
 * explore diverse feasible search regions reproducibly.
 */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface SessionVar {
  index: number;
  blockId: string;
  course: Course;
  teacher: Teacher;
  duration: number;
  candidateRooms: Room[];
  candidateSlotBlocks: string[][]; // contiguous teaching slot IDs (never crossing breaks)
}

interface Placement {
  day: DayOfWeek;
  slotIds: string[];
  roomId: string;
}

/**
 * Returns all contiguous sequences of teaching slots of exact length `duration`
 * that do not cross any break or lunch period.
 */
export function getContiguousTeachingBlocks(
  slots: TimeSlot[],
  duration: number
): string[][] {
  const ordered = [...slots].sort((a, b) => a.order - b.order);
  const segments: TimeSlot[][] = [];
  let current: TimeSlot[] = [];

  for (const s of ordered) {
    if (s.isBreak) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
    } else {
      current.push(s);
    }
  }
  if (current.length > 0) segments.push(current);

  const blocks: string[][] = [];
  for (const seg of segments) {
    for (let i = 0; i <= seg.length - duration; i++) {
      blocks.push(seg.slice(i, i + duration).map((s) => s.id));
    }
  }
  return blocks;
}

/**
 * Pre-flight feasibility diagnostics before running the backtracking solver.
 * Catches mathematical impossibilities cleanly and reports exact reasons.
 */
function runFeasibilityDiagnostics(
  targetCourses: Course[],
  teachers: Teacher[],
  rooms: Room[],
  timeSlots: TimeSlotConfig
): string[] {
  const diagnostics: string[] = [];
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const workingDays = timeSlots.workingDays;
  const teachingSlots = timeSlots.slots.filter((s) => !s.isBreak);

  if (workingDays.length === 0) {
    diagnostics.push('No working days are configured.');
    return diagnostics;
  }
  if (teachingSlots.length === 0) {
    diagnostics.push('No non-break teaching time slots are configured.');
    return diagnostics;
  }
  if (targetCourses.length === 0) {
    diagnostics.push('No courses match the selected department, semester, and student group filters.');
    return diagnostics;
  }

  const groupHours = new Map<string, number>();
  const teacherHours = new Map<string, number>();
  const weeklySlotsPerGroup = workingDays.length * teachingSlots.length;

  for (const course of targetCourses) {
    const teacher = teacherMap.get(course.assignedTeacherId);
    if (!teacher) {
      diagnostics.push(
        `Course "${course.name}" (${course.id}) does not have a valid assigned teacher.`
      );
      continue;
    }

    if (course.weeklyHours % course.sessionDuration !== 0) {
      diagnostics.push(
        `Course "${course.name}" (${course.id}) has weekly hours (${course.weeklyHours}) not evenly divisible by session duration (${course.sessionDuration}).`
      );
    }

    const blocks = getContiguousTeachingBlocks(timeSlots.slots, course.sessionDuration);
    if (blocks.length === 0) {
      diagnostics.push(
        `No contiguous teaching block of ${course.sessionDuration} hour(s) fits between break/lunch periods for "${course.name}" (${course.id}).`
      );
      continue;
    }

    const compatibleRooms = rooms.filter(
      (r) => r.type === course.requiredRoomType && r.capacity >= course.numStudents
    );
    if (compatibleRooms.length === 0) {
      const ofType = rooms.filter((r) => r.type === course.requiredRoomType);
      if (ofType.length === 0) {
        diagnostics.push(
          `Course "${course.name}" (${course.id}) requires a ${course.requiredRoomType}, but none exist.`
        );
      } else {
        const maxCap = Math.max(...ofType.map((r) => r.capacity));
        diagnostics.push(
          `Course "${course.name}" (${course.id}) needs a ${course.requiredRoomType} for ${course.numStudents} students, but the largest available ${course.requiredRoomType} holds only ${maxCap}.`
        );
      }
      continue;
    }

    // Check teacher & room intersection feasibility
    let validDayBlockPairs = 0;
    for (const day of workingDays) {
      if (!teacher.availableDays.includes(day)) continue;
      for (const block of blocks) {
        const teacherOk = block.every((sid) => teacher.availableSlotIds.includes(sid));
        if (!teacherOk) continue;
        const anyRoomOk = compatibleRooms.some(
          (r) =>
            r.availableDays.includes(day) &&
            block.every((sid) => r.availableSlotIds.includes(sid))
        );
        if (anyRoomOk) validDayBlockPairs++;
      }
    }

    const numSessions = course.weeklyHours / course.sessionDuration;
    if (validDayBlockPairs < numSessions) {
      diagnostics.push(
        `Course "${course.name}" (${course.id}) requires ${numSessions} session(s) of ${course.sessionDuration} hr, but only ${validDayBlockPairs} compatible day/slot block(s) exist for ${teacher.name} and matching rooms.`
      );
    }

    groupHours.set(course.studentGroup, (groupHours.get(course.studentGroup) ?? 0) + course.weeklyHours);
    teacherHours.set(teacher.id, (teacherHours.get(teacher.id) ?? 0) + course.weeklyHours);
  }

  // Group capacity check
  for (const [group, hours] of groupHours.entries()) {
    if (hours > weeklySlotsPerGroup) {
      diagnostics.push(
        `Student group "${group}" requires ${hours} hrs/week, exceeding the maximum ${weeklySlotsPerGroup} available teaching slots per week.`
      );
    }
  }

  // Teacher max workload check
  for (const [teacherId, hours] of teacherHours.entries()) {
    const teacher = teacherMap.get(teacherId);
    if (!teacher) continue;
    if (hours > teacher.maxWeeklyHours) {
      diagnostics.push(
        `${teacher.name} is assigned ${hours} hrs/week, exceeding their maximum weekly workload limit of ${teacher.maxWeeklyHours} hrs/week.`
      );
    }
    const availableCount =
      teacher.availableDays.filter((d) => workingDays.includes(d)).length *
      teacher.availableSlotIds.filter((sid) => teachingSlots.some((s) => s.id === sid)).length;
    if (hours > availableCount) {
      diagnostics.push(
        `${teacher.name} is assigned ${hours} hrs/week, but is only available for ${availableCount} teaching slot(s)/week.`
      );
    }
  }

  // Room-type aggregate capacity check
  const roomTypes = Array.from(new Set(targetCourses.map((c) => c.requiredRoomType)));
  for (const rType of roomTypes) {
    const needed = targetCourses
      .filter((c) => c.requiredRoomType === rType)
      .reduce((sum, c) => sum + c.weeklyHours, 0);
    const available = rooms
      .filter((r) => r.type === rType)
      .reduce((sum, r) => {
        const dCount = r.availableDays.filter((d) => workingDays.includes(d)).length;
        const sCount = r.availableSlotIds.filter((sid) => teachingSlots.some((s) => s.id === sid)).length;
        return sum + dCount * sCount;
      }, 0);
    if (needed > available) {
      diagnostics.push(
        `All ${rType} courses require ${needed} total room-hours/week, exceeding the ${available} available ${rType} slot-hours/week.`
      );
    }
  }

  return diagnostics;
}

/**
 * Evaluates all soft constraints using the user-configured objective weights.
 * Lower totalPenalty = better academic timetable.
 */
export function evaluateObjective(
  vars: SessionVar[],
  assignments: Placement[],
  weights: OptimizationWeights,
  rooms: Room[],
  timeSlots: TimeSlotConfig
): ObjectiveBreakdown {
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const teachingSlots = [...timeSlots.slots]
    .filter((s) => !s.isBreak)
    .sort((a, b) => a.order - b.order);
  const slotPos = new Map(teachingSlots.map((s, idx) => [s.id, idx]));

  let prefViolations = 0;
  let totalScheduledSlotUnits = 0;
  let roomWasteSeats = 0;
  let totalCapacitySeats = 0;
  let totalStudentSeats = 0;

  // Tracking maps
  const groupDaySlots = new Map<string, number[]>();
  const groupCourseDayCount = new Map<string, number>();
  const groupDayDifficult = new Map<string, number>();
  const groupDayTotal = new Map<string, number>();
  const teacherDaySlots = new Map<string, number[]>();

  for (let i = 0; i < vars.length; i++) {
    const v = vars[i];
    const p = assignments[i];
    const room = roomMap.get(p.roomId);

    for (const sid of p.slotIds) {
      totalScheduledSlotUnits++;
      if (v.teacher.preferredSlotIds.length > 0 && !v.teacher.preferredSlotIds.includes(sid)) {
        prefViolations++;
      }
      if (room) {
        roomWasteSeats += Math.max(0, room.capacity - v.course.numStudents);
        totalCapacitySeats += room.capacity;
        totalStudentSeats += v.course.numStudents;
      }

      const pos = slotPos.get(sid);
      if (pos !== undefined) {
        const gKey = `${v.course.studentGroup}::${p.day}`;
        const tKey = `${v.teacher.id}::${p.day}`;
        if (!groupDaySlots.has(gKey)) groupDaySlots.set(gKey, []);
        groupDaySlots.get(gKey)!.push(pos);

        if (!teacherDaySlots.has(tKey)) teacherDaySlots.set(tKey, []);
        teacherDaySlots.get(tKey)!.push(pos);
      }

      const gdKey = `${v.course.studentGroup}::${p.day}`;
      groupDayTotal.set(gdKey, (groupDayTotal.get(gdKey) ?? 0) + 1);
    }

    const gcKey = `${v.course.studentGroup}::${v.course.id}::${p.day}`;
    groupCourseDayCount.set(gcKey, (groupCourseDayCount.get(gcKey) ?? 0) + 1);

    if (v.course.difficulty === 'difficult') {
      const gdKey = `${v.course.studentGroup}::${p.day}`;
      groupDayDifficult.set(gdKey, (groupDayDifficult.get(gdKey) ?? 0) + 1);
    }
  }

  // 1. Student group idle gaps between first and last class of the day
  let studentGroupGaps = 0;
  for (const positions of groupDaySlots.values()) {
    if (positions.length <= 1) continue;
    positions.sort((a, b) => a - b);
    const span = positions[positions.length - 1] - positions[0] + 1;
    studentGroupGaps += Math.max(0, span - positions.length);
  }

  // 2. Teacher consecutive teaching sessions (> 2 in a row penalized)
  let excessiveConsecutiveCount = 0;
  for (const positions of teacherDaySlots.values()) {
    if (positions.length <= 2) continue;
    positions.sort((a, b) => a - b);
    let run = 1;
    for (let k = 1; k < positions.length; k++) {
      if (positions[k] === positions[k - 1] + 1) {
        run++;
        if (run >= 3) excessiveConsecutiveCount++;
      } else {
        run = 1;
      }
    }
  }

  // 3. Even distribution penalty (same course twice on same day + daily variance across working days)
  let evenDistributionPenalty = 0;
  for (const count of groupCourseDayCount.values()) {
    if (count > 1) {
      evenDistributionPenalty += (count - 1) * 3;
    }
  }
  const groups = new Set(vars.map((v) => v.course.studentGroup));
  for (const g of groups) {
    const dailyLoads = timeSlots.workingDays.map((d) => groupDayTotal.get(`${g}::${d}`) ?? 0);
    const avg = dailyLoads.reduce((a, b) => a + b, 0) / Math.max(1, dailyLoads.length);
    for (const load of dailyLoads) {
      evenDistributionPenalty += Math.abs(load - avg) > 1.25 ? Math.round(Math.abs(load - avg)) : 0;
    }
  }

  // 4. Difficult subject clustering (> 1 difficult subject per group per day)
  let difficultSameDayCount = 0;
  for (const count of groupDayDifficult.values()) {
    if (count > 1) {
      difficultSameDayCount += count - 1;
    }
  }

  // Weighted total penalty
  const roomWasteNorm = totalScheduledSlotUnits > 0 ? roomWasteSeats / totalScheduledSlotUnits : 0;
  const totalPenalty = Math.round(
    prefViolations * weights.teacherPreference * 2 +
      evenDistributionPenalty * weights.evenDistribution * 2.5 +
      studentGroupGaps * weights.avoidGaps * 4 +
      excessiveConsecutiveCount * weights.avoidConsecutive * 3.5 +
      roomWasteNorm * weights.roomUtilization * 0.6 +
      difficultSameDayCount * weights.difficultSpread * 3
  );

  // Percentage utilization metrics
  const seatFillPct =
    totalCapacitySeats > 0 ? Math.min(100, Math.round((totalStudentSeats / totalCapacitySeats) * 100)) : 0;
  const prefSatisfactionPct =
    totalScheduledSlotUnits > 0
      ? Math.round(((totalScheduledSlotUnits - prefViolations) / totalScheduledSlotUnits) * 100)
      : 100;

  return {
    totalPenalty,
    teacherPreferenceViolations: prefViolations,
    evenDistributionPenalty,
    studentGroupGaps,
    excessiveConsecutiveCount,
    roomWasteSeats,
    difficultSameDayCount,
    roomUtilizationPct: seatFillPct,
    preferenceSatisfactionPct: prefSatisfactionPct,
  };
}

function buildEntries(vars: SessionVar[], assignments: Placement[], rooms: Room[]): TimetableEntry[] {
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const entries: TimetableEntry[] = [];

  for (let i = 0; i < vars.length; i++) {
    const v = vars[i];
    const p = assignments[i];
    const room = roomMap.get(p.roomId)!;

    p.slotIds.forEach((slotId, idx) => {
      entries.push({
        id: `${v.blockId}-${slotId}`,
        courseId: v.course.id,
        courseName: v.course.name,
        department: v.course.department,
        semester: v.course.semester,
        studentGroup: v.course.studentGroup,
        teacherId: v.teacher.id,
        teacherName: v.teacher.name,
        roomId: room.id,
        roomName: room.name,
        roomType: room.type,
        numStudents: v.course.numStudents,
        day: p.day,
        slotId,
        sessionBlockId: v.blockId,
        sessionDuration: v.duration,
        isFirstSlotOfBlock: idx === 0,
        difficulty: v.course.difficulty,
      });
    });
  }

  return entries;
}

/**
 * Generates multiple conflict-free, soft-constraint-optimized academic timetable options.
 * Uses MRV-ordered backtracking constraint satisfaction followed by hard-constraint-preserving
 * local search optimization.
 */
export function generateTimetables(
  request: GenerationRequest,
  teachers: Teacher[],
  courses: Course[],
  rooms: Room[],
  timeSlots: TimeSlotConfig
): GenerationResponse {
  const startAll = Date.now();
  const timeoutMs = Math.max(2000, Math.min(20000, (request.timeoutSeconds || 8) * 1000));
  const numOptions = Math.max(1, Math.min(4, request.numOptions || 3));

  // Filter courses matching generation scope
  const targetCourses = courses.filter((c) => {
    const deptOk = request.department === 'All' || c.department === request.department;
    const semOk = request.semester === 'All' || String(c.semester) === String(request.semester);
    const grpOk = request.studentGroup === 'All' || c.studentGroup === request.studentGroup;
    return deptOk && semOk && grpOk;
  });

  const requiredHours = targetCourses.reduce((sum, c) => sum + c.weeklyHours, 0);
  const scope = {
    department: request.department,
    semester: request.semester,
    studentGroup: request.studentGroup,
    courseCount: targetCourses.length,
    requiredHours,
  };

  // Pre-flight feasibility check
  const diagnostics = runFeasibilityDiagnostics(targetCourses, teachers, rooms, timeSlots);
  if (diagnostics.length > 0) {
    return {
      status: 'INFEASIBLE',
      message:
        'Cannot generate a valid conflict-free timetable because one or more hard constraints cannot be satisfied.',
      diagnostics,
      options: [],
      solveTimeMs: Date.now() - startAll,
      scope,
    };
  }

  const teacherMap = new Map(teachers.map((t) => [t.id, t]));

  // Build session variables
  const vars: SessionVar[] = [];
  let varIndex = 0;
  for (const course of targetCourses) {
    const teacher = teacherMap.get(course.assignedTeacherId)!;
    const candidateRooms = rooms.filter(
      (r) => r.type === course.requiredRoomType && r.capacity >= course.numStudents
    );
    const candidateSlotBlocks = getContiguousTeachingBlocks(timeSlots.slots, course.sessionDuration);
    const numSessions = course.weeklyHours / course.sessionDuration;

    for (let s = 0; s < numSessions; s++) {
      vars.push({
        index: varIndex++,
        blockId: `${course.id}-S${s + 1}`,
        course,
        teacher,
        duration: course.sessionDuration,
        candidateRooms,
        candidateSlotBlocks,
      });
    }
  }

  const getPlacementsForVar = (v: SessionVar): Placement[] => {
    const placements: Placement[] = [];
    for (const day of timeSlots.workingDays) {
      if (!v.teacher.availableDays.includes(day)) continue;
      for (const block of v.candidateSlotBlocks) {
        if (!block.every((sid) => v.teacher.availableSlotIds.includes(sid))) continue;
        for (const room of v.candidateRooms) {
          if (!room.availableDays.includes(day)) continue;
          if (!block.every((sid) => room.availableSlotIds.includes(sid))) continue;
          placements.push({ day, slotIds: block, roomId: room.id });
        }
      }
    }
    return placements;
  };

  const precomputedDomains = vars.map((v) => getPlacementsForVar(v));

  const options: TimetableOption[] = [];
  const seenSignatures = new Set<string>();
  let timedOut = false;

  const perOptionBudgetMs = Math.max(1500, Math.floor(timeoutMs / numOptions));

  const optionLabels = [
    'Balanced Optimal',
    'Teacher Preference Focus',
    'Compact Student Day',
    'Maximum Room Efficiency',
  ];

  // Slightly vary soft-constraint focus across options so comparison is meaningful
  const buildOptionWeights = (idx: number): OptimizationWeights => {
    const base = request.weights;
    if (idx === 0) return { ...base };
    if (idx === 1) return { ...base, teacherPreference: Math.min(10, base.teacherPreference + 4) };
    if (idx === 2) return { ...base, avoidGaps: Math.min(10, base.avoidGaps + 4), evenDistribution: Math.min(10, base.evenDistribution + 2) };
    return { ...base, roomUtilization: Math.min(10, base.roomUtilization + 4), avoidConsecutive: Math.min(10, base.avoidConsecutive + 2) };
  };

  for (let optIdx = 0; optIdx < numOptions; optIdx++) {
    const optStart = Date.now();
    const optDeadline = Math.min(startAll + timeoutMs, optStart + perOptionBudgetMs);
    const rng = createRng(1337 + optIdx * 7919 + targetCourses.length * 31 + Date.now() % 1000);
    const optWeights = buildOptionWeights(optIdx);

    // Order variables: multi-hour sessions first, then tightest domain (MRV), with random tie-break
    const varOrder = vars
      .map((v, i) => ({ i, size: precomputedDomains[i].length, dur: v.duration, tie: rng() }))
      .sort((a, b) => {
        if (b.dur !== a.dur) return b.dur - a.dur;
        if (a.size !== b.size) return a.size - b.size;
        return a.tie - b.tie;
      })
      .map((x) => x.i);

    const assigned: (Placement | null)[] = new Array(vars.length).fill(null);
    const teacherBusy = new Set<string>();
    const roomBusy = new Set<string>();
    const groupBusy = new Set<string>();

    const isFree = (v: SessionVar, p: Placement): boolean => {
      for (const sid of p.slotIds) {
        if (teacherBusy.has(`${v.teacher.id}::${p.day}::${sid}`)) return false;
        if (roomBusy.has(`${p.roomId}::${p.day}::${sid}`)) return false;
        if (groupBusy.has(`${v.course.studentGroup}::${p.day}::${sid}`)) return false;
      }
      return true;
    };

    const place = (v: SessionVar, p: Placement) => {
      for (const sid of p.slotIds) {
        teacherBusy.add(`${v.teacher.id}::${p.day}::${sid}`);
        roomBusy.add(`${p.roomId}::${p.day}::${sid}`);
        groupBusy.add(`${v.course.studentGroup}::${p.day}::${sid}`);
      }
    };

    const unplace = (v: SessionVar, p: Placement) => {
      for (const sid of p.slotIds) {
        teacherBusy.delete(`${v.teacher.id}::${p.day}::${sid}`);
        roomBusy.delete(`${p.roomId}::${p.day}::${sid}`);
        groupBusy.delete(`${v.course.studentGroup}::${p.day}::${sid}`);
      }
    };

    let nodesVisited = 0;

    // Heuristic value scoring during constructive backtracking so initial solution is already strong
    const scoreCandidatePlacement = (v: SessionVar, p: Placement): number => {
      let score = rng() * 3.5;
      // Prefer teacher preferred slots
      const nonPref = p.slotIds.filter(
        (sid) => v.teacher.preferredSlotIds.length > 0 && !v.teacher.preferredSlotIds.includes(sid)
      ).length;
      score += nonPref * (optWeights.teacherPreference * 0.6);

      // Avoid placing same course twice on same day for same group
      for (let j = 0; j < vars.length; j++) {
        const other = assigned[j];
        if (!other) continue;
        if (other.day === p.day && vars[j].course.id === v.course.id) {
          score += optWeights.evenDistribution * 1.4;
        }
        if (
          other.day === p.day &&
          vars[j].course.studentGroup === v.course.studentGroup &&
          v.course.difficulty === 'difficult' &&
          vars[j].course.difficulty === 'difficult'
        ) {
          score += optWeights.difficultSpread * 1.0;
        }
      }

      // Prefer well-sized rooms
      const room = rooms.find((r) => r.id === p.roomId);
      if (room) {
        score += (room.capacity - v.course.numStudents) * 0.05 * optWeights.roomUtilization;
      }
      return score;
    };

    const backtrack = (depth: number): boolean => {
      if (depth === varOrder.length) return true;
      if (++nodesVisited % 50 === 0 && Date.now() > optDeadline) {
        timedOut = true;
        return false;
      }

      const vIdx = varOrder[depth];
      const v = vars[vIdx];
      const domain = precomputedDomains[vIdx].filter((p) => isFree(v, p));
      if (domain.length === 0) return false;

      // Sort by heuristic score (randomize slightly for diverse options)
      shuffleInPlace(domain, rng);
      const scored = domain
        .slice(0, Math.min(domain.length, 48))
        .map((p) => ({ p, s: scoreCandidatePlacement(v, p) }))
        .sort((a, b) => a.s - b.s);

      // Append remaining candidates if any
      const orderedCandidates =
        domain.length > 48 ? [...scored.map((x) => x.p), ...domain.slice(48)] : scored.map((x) => x.p);

      for (const candidate of orderedCandidates) {
        place(v, candidate);
        assigned[vIdx] = candidate;
        if (backtrack(depth + 1)) return true;
        unplace(v, candidate);
        assigned[vIdx] = null;
        if (timedOut) return false;
      }
      return false;
    };

    const found = backtrack(0);
    if (!found) {
      if (options.length > 0) break;
      if (timedOut) {
        return {
          status: 'UNKNOWN',
          message:
            'Solver timed out before finding a complete conflict-free solution. Try increasing the timeout or relaxing availability restrictions.',
          diagnostics: [
            `Search explored ${nodesVisited} nodes within ${(timeoutMs / 1000).toFixed(0)}s without completing all constraints.`,
          ],
          options: [],
          solveTimeMs: Date.now() - startAll,
          scope,
        };
      }
      return {
        status: 'INFEASIBLE',
        message:
          'No conflict-free timetable exists that satisfies all hard constraints simultaneously.',
        diagnostics: [
          'Backtracking exhausted valid placements due to conflicting teacher, room, or student group time slot restrictions.',
          'Consider widening teacher/room availability, adding rooms, or reducing weekly hours.',
        ],
        options: [],
        solveTimeMs: Date.now() - startAll,
        scope,
      };
    }

    // Local search optimization pass (hard constraints remain 100% intact)
    const solution = assigned as Placement[];
    let currentObj = evaluateObjective(vars, solution, request.weights, rooms, timeSlots);
    const localIters = 320;
    let acceptedMoves = 0;

    for (let iter = 0; iter < localIters; iter++) {
      if (Date.now() > optDeadline) break;
      const vIdx = Math.floor(rng() * vars.length);
      const v = vars[vIdx];
      const oldP = solution[vIdx];
      const dom = precomputedDomains[vIdx];
      if (dom.length <= 1) continue;

      const candidate = dom[Math.floor(rng() * dom.length)];
      if (
        candidate.day === oldP.day &&
        candidate.roomId === oldP.roomId &&
        candidate.slotIds[0] === oldP.slotIds[0]
      ) {
        continue;
      }

      unplace(v, oldP);
      if (!isFree(v, candidate)) {
        place(v, oldP);
        continue;
      }

      place(v, candidate);
      solution[vIdx] = candidate;
      const nextObj = evaluateObjective(vars, solution, request.weights, rooms, timeSlots);

      if (nextObj.totalPenalty <= currentObj.totalPenalty) {
        currentObj = nextObj;
        acceptedMoves++;
      } else {
        unplace(v, candidate);
        place(v, oldP);
        solution[vIdx] = oldP;
      }
    }

    // Deduplicate identical options
    const signature = solution
      .map((p) => `${p.day}:${p.slotIds[0]}:${p.roomId}`)
      .join('|');
    if (seenSignatures.has(signature) && options.length > 0) {
      continue;
    }
    seenSignatures.add(signature);

    const entries = buildEntries(vars, solution, rooms);
    const conflicts = detectConflicts(entries, teachers, courses, rooms, timeSlots, targetCourses);
    const criticalConflicts = conflicts.filter((c) => c.severity === 'critical').length;
    const finalMetrics = evaluateObjective(vars, solution, request.weights, rooms, timeSlots);

    const status: SolverStatus =
      criticalConflicts === 0 && finalMetrics.totalPenalty <= 45 ? 'OPTIMAL' : 'FEASIBLE';

    options.push({
      optionId: `OPT-${optIdx + 1}`,
      label: optionLabels[optIdx] ?? `Option ${optIdx + 1}`,
      status,
      entries,
      metrics: finalMetrics,
      solveTimeMs: Date.now() - optStart,
      iterations: nodesVisited + acceptedMoves,
      scheduledHours: entries.length,
      requiredHours,
      unscheduledCourses: [],
      conflictCount: criticalConflicts,
    });
  }

  // Sort options best objective penalty first
  options.sort((a, b) => a.metrics.totalPenalty - b.metrics.totalPenalty);

  const bestStatus: SolverStatus = options.some((o) => o.status === 'OPTIMAL')
    ? 'OPTIMAL'
    : 'FEASIBLE';

  return {
    status: bestStatus,
    message:
      bestStatus === 'OPTIMAL'
        ? `Generated ${options.length} conflict-free optimal timetable option(s) in ${Date.now() - startAll} ms.`
        : `Generated ${options.length} conflict-free feasible timetable option(s) in ${Date.now() - startAll} ms.`,
    diagnostics: [],
    options,
    solveTimeMs: Date.now() - startAll,
    scope,
  };
}
