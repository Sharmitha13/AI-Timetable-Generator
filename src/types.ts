export type DayOfWeek =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday';

export type RoomType = 'Classroom' | 'Laboratory' | 'Seminar Hall';

export type DifficultyLevel = 'standard' | 'difficult';

export type SolverStatus = 'OPTIMAL' | 'FEASIBLE' | 'INFEASIBLE' | 'UNKNOWN';

export interface TimeSlot {
  id: string;
  label: string;
  startTime: string; // e.g., "09:00 AM"
  endTime: string;   // e.g., "10:00 AM"
  isBreak: boolean;
  breakName?: string; // e.g., "Morning Break" or "Lunch Break"
  order: number;
}

export interface TimeSlotConfig {
  workingDays: DayOfWeek[];
  slots: TimeSlot[];
}

export interface Teacher {
  id: string;
  name: string;
  department: string;
  email: string;
  assignedSubjects: string[];
  availableDays: DayOfWeek[];
  availableSlotIds: string[];
  preferredSlotIds: string[];
  maxWeeklyHours: number;
}

export interface Course {
  id: string;
  name: string;
  department: string;
  semester: number;
  studentGroup: string;
  assignedTeacherId: string;
  weeklyHours: number;
  sessionDuration: number; // in teaching slots (1 or 2)
  requiredRoomType: RoomType;
  numStudents: number;
  difficulty: DifficultyLevel;
}

export interface Room {
  id: string;
  name: string;
  building: string;
  type: RoomType;
  capacity: number;
  availableDays: DayOfWeek[];
  availableSlotIds: string[];
}

export interface TimetableEntry {
  id: string;
  courseId: string;
  courseName: string;
  department: string;
  semester: number;
  studentGroup: string;
  teacherId: string;
  teacherName: string;
  roomId: string;
  roomName: string;
  roomType: RoomType;
  numStudents: number;
  day: DayOfWeek;
  slotId: string;
  sessionBlockId: string; // groups contiguous slots belonging to the same multi-hour session
  sessionDuration: number;
  isFirstSlotOfBlock: boolean;
  difficulty: DifficultyLevel;
}

export interface OptimizationWeights {
  teacherPreference: number;   // 0..10
  evenDistribution: number;    // 0..10
  avoidGaps: number;           // 0..10
  avoidConsecutive: number;    // 0..10
  roomUtilization: number;     // 0..10
  difficultSpread: number;     // 0..10
}

export interface ObjectiveBreakdown {
  totalPenalty: number;
  teacherPreferenceViolations: number;
  evenDistributionPenalty: number;
  studentGroupGaps: number;
  excessiveConsecutiveCount: number;
  roomWasteSeats: number;
  difficultSameDayCount: number;
  roomUtilizationPct: number;
  preferenceSatisfactionPct: number;
}

export interface TimetableOption {
  optionId: string;
  label: string;
  status: SolverStatus;
  entries: TimetableEntry[];
  metrics: ObjectiveBreakdown;
  solveTimeMs: number;
  iterations: number;
  scheduledHours: number;
  requiredHours: number;
  unscheduledCourses: string[];
  conflictCount: number;
}

export interface SavedTimetable {
  id: string;
  name: string;
  department: string; // "All" or specific dept
  semester: string;   // "All" or numeric string
  studentGroup: string; // "All" or group name
  status: SolverStatus;
  createdAt: string;
  entries: TimetableEntry[];
  metrics: ObjectiveBreakdown;
  weights: OptimizationWeights;
  isActive: boolean;
}

export type ConflictType =
  | 'TEACHER_DOUBLE_BOOKING'
  | 'ROOM_DOUBLE_BOOKING'
  | 'GROUP_OVERLAP'
  | 'TEACHER_UNAVAILABLE'
  | 'ROOM_UNAVAILABLE'
  | 'ROOM_CAPACITY_MISMATCH'
  | 'INCORRECT_ROOM_TYPE'
  | 'MISSING_WEEKLY_HOURS'
  | 'BREAK_SLOT_VIOLATION'
  | 'TEACHER_OVERLOAD';

export interface ConflictItem {
  id: string;
  type: ConflictType;
  severity: 'critical' | 'warning';
  title: string;
  description: string;
  affectedEntries: string[];
  details: {
    day?: string;
    slotId?: string;
    teacherName?: string;
    roomName?: string;
    courseName?: string;
    studentGroup?: string;
  };
}

export interface InstitutionSettings {
  institutionName: string;
  academicYear: string;
  termName: string;
  projectTitle: string;
  taskId: string;
  companyName: string;
  studentName: string;
  studentCode: string;
}

export interface GenerationRequest {
  department: string;   // 'All' or specific
  semester: string;     // 'All' or specific
  studentGroup: string; // 'All' or specific
  numOptions: number;   // 1..4
  timeoutSeconds: number; // 2..20
  weights: OptimizationWeights;
}

export interface GenerationResponse {
  status: SolverStatus;
  message: string;
  diagnostics: string[];
  options: TimetableOption[];
  solveTimeMs: number;
  scope: {
    department: string;
    semester: string;
    studentGroup: string;
    courseCount: number;
    requiredHours: number;
  };
}

export interface AppState {
  teachers: Teacher[];
  courses: Course[];
  rooms: Room[];
  timeSlots: TimeSlotConfig;
  timetables: SavedTimetable[];
  settings: InstitutionSettings;
  conflicts: ConflictItem[];
}
