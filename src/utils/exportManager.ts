import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type {
  InstitutionSettings,
  TimeSlotConfig,
  TimetableEntry,
} from '../types';

export interface ExportOptions {
  title: string;
  subtitle?: string;
  filename: string;
  entries: TimetableEntry[];
  timeSlots: TimeSlotConfig;
  settings: InstitutionSettings;
}

/**
 * Generates and downloads a formatted Excel (.xlsx) workbook with:
 * - Sheet 1: Weekly Timetable Grid (rows = time slots, columns = working days)
 * - Sheet 2: Detailed Session Records (structured data table)
 */
export function exportTimetableToExcel(opts: ExportOptions): void {
  const { title, subtitle, filename, entries, timeSlots, settings } = opts;
  const days = timeSlots.workingDays;
  const orderedSlots = [...timeSlots.slots].sort((a, b) => a.order - b.order);

  // Sheet 1: Weekly Grid
  const gridRows: (string | number)[][] = [
    [settings.institutionName],
    [title + (subtitle ? ` — ${subtitle}` : '')],
    [`Academic Year: ${settings.academicYear} | Term: ${settings.termName} | Generated: ${new Date().toLocaleDateString()}`],
    [],
    ['Time Slot', ...days],
  ];

  for (const slot of orderedSlots) {
    if (slot.isBreak) {
      gridRows.push([
        `${slot.label} (${slot.breakName ?? 'Break'})`,
        ...days.map(() => slot.breakName ?? 'BREAK'),
      ]);
      continue;
    }

    const row: string[] = [slot.label];
    for (const day of days) {
      const cellEntries = entries.filter((e) => e.day === day && e.slotId === slot.id);
      if (cellEntries.length === 0) {
        row.push('—');
      } else {
        row.push(
          cellEntries
            .map(
              (e) =>
                `${e.courseName} [${e.courseId}]\n${e.teacherName}\n${e.roomName} · ${e.studentGroup}`
            )
            .join('\n---\n')
        );
      }
    }
    gridRows.push(row);
  }

  const wsGrid = XLSX.utils.aoa_to_sheet(gridRows);
  wsGrid['!cols'] = [{ wch: 24 }, ...days.map(() => ({ wch: 28 }))];

  // Sheet 2: Detailed Session List
  const detailRows = entries
    .slice()
    .sort((a, b) => {
      const dDiff = days.indexOf(a.day) - days.indexOf(b.day);
      if (dDiff !== 0) return dDiff;
      const sa = orderedSlots.find((s) => s.id === a.slotId)?.order ?? 0;
      const sb = orderedSlots.find((s) => s.id === b.slotId)?.order ?? 0;
      return sa - sb;
    })
    .map((e) => ({
      Day: e.day,
      'Time Slot': orderedSlots.find((s) => s.id === e.slotId)?.label ?? e.slotId,
      'Course ID': e.courseId,
      'Course Name': e.courseName,
      Department: e.department,
      Semester: e.semester,
      'Student Group': e.studentGroup,
      Teacher: e.teacherName,
      Room: e.roomName,
      'Room Type': e.roomType,
      Students: e.numStudents,
      Duration: `${e.sessionDuration} hr`,
    }));

  const wsDetails = XLSX.utils.json_to_sheet(detailRows);
  wsDetails['!cols'] = [
    { wch: 12 },
    { wch: 22 },
    { wch: 10 },
    { wch: 28 },
    { wch: 18 },
    { wch: 9 },
    { wch: 13 },
    { wch: 24 },
    { wch: 16 },
    { wch: 14 },
    { wch: 9 },
    { wch: 9 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsGrid, 'Weekly Grid');
  XLSX.utils.book_append_sheet(wb, wsDetails, 'Session List');

  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

/**
 * Generates and downloads a publication-ready landscape PDF timetable with:
 * - Professional institutional heading
 * - Academic year, filter subtitle, and generation timestamp
 * - Cleanly formatted Monday–Saturday weekly timetable matrix
 */
export function exportTimetableToPdf(opts: ExportOptions): void {
  const { title, subtitle, filename, entries, timeSlots, settings } = opts;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const days = timeSlots.workingDays;
  const orderedSlots = [...timeSlots.slots].sort((a, b) => a.order - b.order);

  // Header band
  doc.setFillColor(29, 78, 216); // #1D4ED8
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 6, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(settings.institutionName, 36, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(51, 65, 85);
  doc.text(title + (subtitle ? `  —  ${subtitle}` : ''), 36, 54);

  const metaLine = `Academic Year: ${settings.academicYear}  ·  ${settings.termName}  ·  Generated: ${new Date().toLocaleString()}`;
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(metaLine, 36, 69);

  // Table rows
  const body: string[][] = [];
  for (const slot of orderedSlots) {
    if (slot.isBreak) {
      body.push([
        `${slot.label}\n${slot.breakName ?? 'Break'}`,
        ...days.map(() => slot.breakName ?? 'BREAK'),
      ]);
      continue;
    }

    const row: string[] = [slot.label];
    for (const day of days) {
      const cellEntries = entries.filter((e) => e.day === day && e.slotId === slot.id);
      if (cellEntries.length === 0) {
        row.push('—');
      } else {
        row.push(
          cellEntries
            .map((e) => `${e.courseName}\n${e.teacherName}\n${e.roomName} · ${e.studentGroup}`)
            .join('\n\n')
        );
      }
    }
    body.push(row);
  }

  autoTable(doc, {
    startY: 82,
    head: [['Time Slot', ...days]],
    body,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 5,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.5,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center',
    },
    columnStyles: {
      0: {
        cellWidth: 92,
        fontStyle: 'bold',
        fillColor: [241, 245, 249],
        halign: 'center',
      },
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const slot = orderedSlots[data.row.index];
        if (slot?.isBreak) {
          data.cell.styles.fillColor = [241, 245, 249];
          data.cell.styles.textColor = [100, 116, 139];
          data.cell.styles.fontStyle = 'italic';
          data.cell.styles.halign = 'center';
        }
      }
    },
    margin: { left: 36, right: 36, bottom: 36 },
  });

  // Footer
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${settings.projectTitle} · ${settings.companyName} · Task ${settings.taskId}`,
    36,
    pageHeight - 16
  );

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
