import type { Room, TimeSlotConfig, TimetableEntry } from '../types';

/**
 * Deterministic academic course color palette — muted professional hues
 * tuned for crisp legibility on crisp white timetable grids.
 */
const COURSE_PALETTE = [
  { bg: '#EFF6FF', border: '#BFDBFE', text: '#1E3A8A', muted: '#3B82F6' },
  { bg: '#F0FDF4', border: '#BBF7D0', text: '#14532D', muted: '#16A34A' },
  { bg: '#F5F3FF', border: '#DDD6FE', text: '#4C1D95', muted: '#7C3AED' },
  { bg: '#FFF7ED', border: '#FED7AA', text: '#7C2D12', muted: '#EA580C' },
  { bg: '#ECFEFF', border: '#A5F3FC', text: '#164E63', muted: '#0891B2' },
  { bg: '#FDF2F8', border: '#FBCFE8', text: '#831843', muted: '#DB2777' },
  { bg: '#F0FDFA', border: '#99F6E4', text: '#134E4A', muted: '#0D9488' },
  { bg: '#FEFCE8', border: '#FEF08A', text: '#713F12', muted: '#CA8A04' },
  { bg: '#EEF2FF', border: '#C7D2FE', text: '#312E81', muted: '#4F46E5' },
  { bg: '#F8FAFC', border: '#CBD5E1', text: '#0F172A', muted: '#475569' },
];

export function getCourseColor(courseId: string) {
  let hash = 0;
  for (let i = 0; i < courseId.length; i++) {
    hash = (hash * 31 + courseId.charCodeAt(i)) >>> 0;
  }
  return COURSE_PALETTE[hash % COURSE_PALETTE.length];
}

export function computeRoomUtilizationPct(
  entries: TimetableEntry[],
  rooms: Room[],
  timeSlots: TimeSlotConfig
): number {
  const teachingCount = timeSlots.slots.filter((s) => !s.isBreak).length;
  const totalRoomSlots = rooms.length * timeSlots.workingDays.length * teachingCount;
  if (totalRoomSlots === 0) return 0;
  return Math.round((entries.length / totalRoomSlots) * 1000) / 10;
}

export function formatCsvCell(value: unknown): string {
  const str = Array.isArray(value) ? value.join(';') : String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function parseCsvText(csv: string): Record<string, string>[] {
  const lines: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (ch === '"') {
      if (inQuotes && csv[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && csv[i + 1] === '\n') i++;
      if (current.trim().length > 0) lines.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) lines.push(current);
  if (lines.length < 2) return [];

  const splitRow = (line: string): string[] => {
    const cols: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (ch === ',' && !quoted) {
        cols.push(cell.trim());
        cell = '';
      } else {
        cell += ch;
      }
    }
    cols.push(cell.trim());
    return cols;
  };

  const headers = splitRow(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = splitRow(line);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = vals[idx] ?? '';
    });
    return row;
  });
}
