import { detectExistingHomeReport, countDraftMatrixCodes } from './mutabaahHomeUtils';
import { isValidCalendarDate, WEEKDAY_FULL_LABELS, WEEKDAY_SHORT_LABELS } from './mutabaahRecapUtils';
import type {
  ClassRoom,
  MutabaahAchievementCode,
  MutabaahHomeReport,
  MutabaahIndicator,
  Student,
} from '../types';

export const PRINTED_CARD_MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const PRINTED_CARD_MAX_IMPORT_ROWS = 1500;

export const PRINTED_CARD_FORBIDDEN_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

export type PrintedCardStudentImportStatus =
  | 'ready'
  | 'skip_empty'
  | 'blocked_portal'
  | 'blocked_locked'
  | 'error';

export interface PrintedCardImportRowError {
  rowNumber: number; // 1-indexed spreadsheet row (including header = row 1)
  studentLabel: string;
  indicatorLabel: string;
  column: string;
  message: string;
}

export interface PrintedCardImportStudentPlan {
  student: Student;
  classRoom: ClassRoom;
  matrixValues: Record<string, MutabaahAchievementCode | null>;
  receivedDate: string;
  cardReference: string;
  summaryNotes: string;
  recordCount: number;
  mCount: number;
  bCount: number;
  belumCount: number;
  emptyCount: number;
  rowCount: number;
  status: PrintedCardStudentImportStatus;
  reason: string;
  existingReport?: MutabaahHomeReport;
}

export interface PrintedCardImportValidationResult {
  plans: PrintedCardImportStudentPlan[];
  errors: PrintedCardImportRowError[];
  summary: {
    totalRowsRead: number;
    totalStudentsInFile: number;
    readyStudents: number;
    readyRecords: number;
    skippedEmptyStudents: number;
    blockedPortalStudents: number;
    blockedLockedStudents: number;
    errorCount: number;
  };
  detectedDayColumns: Array<{ header: string; dayIndex: number; dateIso: string }>;
  missingDayHeaders: string[];
}

function normalizeText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[()[\]{}.,:/\-_–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Selects active students strictly within a single class for generating a printed-card
 * Excel template. When selectedStudentIds is omitted/empty, includes all active students
 * in the class. Ignores IDs belonging to other classes or inactive students.
 */
export function selectStudentsForPrintedCardTemplate(
  students: Student[],
  classRoomId: string,
  selectedStudentIds?: string[]
): Student[] {
  const classStudents = students
    .filter((s) => s.status === 'active' && s.currentClassId === classRoomId)
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  if (!selectedStudentIds || selectedStudentIds.length === 0) {
    return classStudents;
  }

  const allowedSet = new Set(selectedStudentIds);
  return classStudents.filter((s) => allowedSet.has(s.id));
}

/**
 * Parses achievement codes strictly from spreadsheet cells.
 * Blank / "kosong" / "belum dipantau" ALWAYS returns null (never equated with BELUM).
 */
export function parsePrintedCardCodeCell(raw: string): {
  ok: boolean;
  code: MutabaahAchievementCode | null;
} {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (
    cleaned === '' ||
    cleaned === 'kosong' ||
    cleaned === 'belum dipantau' ||
    cleaned === 'o' ||
    cleaned === '○' ||
    cleaned === 'bd'
  ) {
    return { ok: true, code: null };
  }
  if (cleaned === 'm' || cleaned === 'mandiri') {
    return { ok: true, code: 'M' };
  }
  if (
    cleaned === 'b' ||
    cleaned === 'bimbingan' ||
    cleaned === 'diingatkan' ||
    cleaned === 'dengan bimbingan' ||
    cleaned === 'bimbingan/diingatkan'
  ) {
    return { ok: true, code: 'B' };
  }
  if (
    cleaned === '-' ||
    cleaned === '–' ||
    cleaned === '—' ||
    cleaned === '−' ||
    cleaned === 'belum' ||
    cleaned === 'belum terlaksana' ||
    cleaned === 'bt' ||
    cleaned === 'x'
  ) {
    return { ok: true, code: 'BELUM' };
  }
  return { ok: false, code: null };
}

/**
 * Parses dates from YYYY-MM-DD, DD/MM/YYYY, or DD-MM-YYYY into strict ISO YYYY-MM-DD.
 */
export function parseFlexibleIsoDate(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return isValidCalendarDate(cleaned) ? cleaned : null;
  }

  const dmy = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3];
    const candidate = `${year}-${month}-${day}`;
    return isValidCalendarDate(candidate) ? candidate : null;
  }

  return null;
}

/**
 * Detects which spreadsheet columns map to Senin..Minggu of the chosen week.
 */
export function detectPrintedCardDayColumns(
  headers: string[],
  weekDates: string[]
): {
  detected: Array<{ header: string; dayIndex: number; dateIso: string }>;
  missing: string[];
} {
  const dayAliases: Array<{ dayIndex: number; keys: string[] }> = [
    { dayIndex: 0, keys: ['senin', 'sen', 'mon', 'monday'] },
    { dayIndex: 1, keys: ['selasa', 'sel', 'tue', 'tuesday'] },
    { dayIndex: 2, keys: ['rabu', 'rab', 'wed', 'wednesday'] },
    { dayIndex: 3, keys: ['kamis', 'kam', 'thu', 'thursday'] },
    { dayIndex: 4, keys: ['jumat', 'jum', 'fri', 'friday'] },
    { dayIndex: 5, keys: ['sabtu', 'sab', 'sat', 'saturday'] },
    { dayIndex: 6, keys: ['minggu', 'ahad', 'min', 'sun', 'sunday'] },
  ];

  const foundByIndex = new Map<number, { header: string; dayIndex: number; dateIso: string }>();

  for (const header of headers) {
    const normalized = normalizeHeaderKey(header);
    const firstToken = normalized.split(' ')[0] || '';
    for (const alias of dayAliases) {
      if (foundByIndex.has(alias.dayIndex)) continue;
      if (alias.keys.includes(firstToken) || alias.keys.includes(normalized)) {
        const dateIso = weekDates[alias.dayIndex];
        if (dateIso) {
          foundByIndex.set(alias.dayIndex, {
            header,
            dayIndex: alias.dayIndex,
            dateIso,
          });
        }
        break;
      }
    }
  }

  const detected = Array.from(foundByIndex.values()).sort((a, b) => a.dayIndex - b.dayIndex);
  const missing: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    if (!foundByIndex.has(i)) {
      missing.push(WEEKDAY_FULL_LABELS[i] || WEEKDAY_SHORT_LABELS[i]);
    }
  }

  return { detected, missing };
}

function findHeaderByAliases(headers: string[], aliases: string[]): string | null {
  const normalizedAliases = new Set(aliases.map((a) => normalizeHeaderKey(a)));
  for (const h of headers) {
    if (normalizedAliases.has(normalizeHeaderKey(h))) return h;
  }
  return null;
}

/**
 * Pure validator converting parsed spreadsheet rows into strictly grouped per-student
 * printed card import plans ready for atomic Firestore writes.
 */
export function validatePrintedCardImportRows(params: {
  academicYearId: string;
  classRoom: ClassRoom;
  weekStart: string;
  weekDates: string[];
  defaultReceivedDate: string;
  students: Student[];
  indicators: MutabaahIndicator[];
  existingReports: MutabaahHomeReport[];
  headers: string[];
  rows: Record<string, string>[];
}): PrintedCardImportValidationResult {
  const {
    academicYearId,
    classRoom,
    weekStart,
    weekDates,
    defaultReceivedDate,
    students,
    indicators,
    existingReports,
    headers,
    rows,
  } = params;

  const errors: PrintedCardImportRowError[] = [];
  const { detected: detectedDayColumns, missing: missingDayHeaders } =
    detectPrintedCardDayColumns(headers, weekDates);

  const studentIdCol = findHeaderByAliases(headers, ['studentId', 'student_id', 'id siswa', 'id peserta didik']);
  const nisCol = findHeaderByAliases(headers, ['nis', 'nomor induk']);
  const studentNameCol = findHeaderByAliases(headers, ['nama peserta didik', 'nama siswa', 'nama', 'peserta didik']);
  const indicatorIdCol = findHeaderByAliases(headers, ['indicatorId', 'indicator_id', 'id indikator']);
  const indicatorLabelCol = findHeaderByAliases(headers, ['indikator pembiasaan', 'indikator', 'pembiasaan', 'nama indikator']);
  const cardRefCol = findHeaderByAliases(headers, ['no kartu', 'nomor kartu', 'kode kartu', 'no kode kartu', 'referensi kartu']);
  const receivedDateCol = findHeaderByAliases(headers, ['tanggal terima', 'tanggal penerimaan', 'tgl terima', 'tanggal terima yyyy mm dd', 'receivedDate']);
  const notesCol = findHeaderByAliases(headers, ['catatan singkat', 'catatan', 'catatan orang tua', 'keterangan', 'summaryNotes']);

  if (detectedDayColumns.length === 0) {
    errors.push({
      rowNumber: 1,
      studentLabel: '-',
      indicatorLabel: '-',
      column: 'Header Hari',
      message: 'Tidak ditemukan kolom hari (Senin s.d. Minggu). Gunakan template Excel resmi.',
    });
  }

  const classStudents = students.filter(
    (s) => s.status === 'active' && s.currentClassId === classRoom.id
  );
  const studentById = new Map(classStudents.map((s) => [s.id.trim(), s]));
  const studentByNis = new Map(
    classStudents.filter((s) => s.nis.trim()).map((s) => [s.nis.trim(), s])
  );
  const studentByName = new Map(
    classStudents.map((s) => [normalizeText(s.fullName), s])
  );

  const phaseIndicators = indicators.filter(
    (i) => i.isActive && i.phase === classRoom.phase
  );
  const indicatorById = new Map(phaseIndicators.map((i) => [i.id.trim(), i]));
  const indicatorByLabel = new Map(
    phaseIndicators.map((i) => [normalizeText(i.label), i])
  );

  const safeDefaultReceived = isValidCalendarDate(defaultReceivedDate)
    ? defaultReceivedDate
    : weekDates[6] || weekStart;

  interface Bucket {
    student: Student;
    matrixValues: Record<string, MutabaahAchievementCode | null>;
    receivedDate: string;
    cardReference: string;
    summaryNotes: string;
    rowCount: number;
    hasError: boolean;
    seenIndicators: Set<string>;
  }

  const buckets = new Map<string, Bucket>();
  let totalRowsRead = 0;

  rows.forEach((row, idx) => {
    const rowNumber = idx + 2; // Header is row 1
    const rawValues = Object.values(row).map((v) => String(v ?? '').trim());
    if (rawValues.every((v) => v === '')) return; // Ignore completely empty rows
    totalRowsRead += 1;

    const rawStudentId = studentIdCol ? (row[studentIdCol] || '').trim() : '';
    const rawNis = nisCol ? (row[nisCol] || '').trim() : '';
    const rawStudentName = studentNameCol ? (row[studentNameCol] || '').trim() : '';
    const rawIndicatorId = indicatorIdCol ? (row[indicatorIdCol] || '').trim() : '';
    const rawIndicatorLabel = indicatorLabelCol ? (row[indicatorLabelCol] || '').trim() : '';
    const studentDisplay = rawStudentName || rawNis || rawStudentId || `Baris ${rowNumber}`;
    const indicatorDisplay = rawIndicatorLabel || rawIndicatorId || `Baris ${rowNumber}`;

    let student: Student | undefined;
    if (rawStudentId) student = studentById.get(rawStudentId);
    if (!student && rawNis) student = studentByNis.get(rawNis);
    if (!student && rawStudentName) student = studentByName.get(normalizeText(rawStudentName));

    if (!student) {
      errors.push({
        rowNumber,
        studentLabel: studentDisplay,
        indicatorLabel: indicatorDisplay,
        column: 'Peserta Didik',
        message: `Peserta didik tidak ditemukan di kelas aktif ${classRoom.name}.`,
      });
      return;
    }

    let bucket = buckets.get(student.id);
    if (!bucket) {
      bucket = {
        student,
        matrixValues: {},
        receivedDate: safeDefaultReceived,
        cardReference: '',
        summaryNotes: '',
        rowCount: 0,
        hasError: false,
        seenIndicators: new Set<string>(),
      };
      buckets.set(student.id, bucket);
    }

    let indicator: MutabaahIndicator | undefined;
    if (rawIndicatorId) indicator = indicatorById.get(rawIndicatorId);
    if (!indicator && rawIndicatorLabel) {
      indicator = indicatorByLabel.get(normalizeText(rawIndicatorLabel));
    }

    if (!indicator) {
      bucket.hasError = true;
      errors.push({
        rowNumber,
        studentLabel: student.fullName,
        indicatorLabel: indicatorDisplay,
        column: 'Indikator',
        message: `Indikator aktif Fase ${classRoom.phase} tidak ditemukan.`,
      });
      return;
    }

    if (bucket.seenIndicators.has(indicator.id)) {
      bucket.hasError = true;
      errors.push({
        rowNumber,
        studentLabel: student.fullName,
        indicatorLabel: indicator.label,
        column: 'Indikator',
        message: 'Baris indikator duplikat untuk peserta didik yang sama dalam satu berkas.',
      });
      return;
    }
    bucket.seenIndicators.add(indicator.id);
    bucket.rowCount += 1;

    // Metadata (take first non-empty per student)
    const rawCardRef = cardRefCol ? (row[cardRefCol] || '').trim() : '';
    if (rawCardRef && !bucket.cardReference) {
      if (rawCardRef.length > 80) {
        bucket.hasError = true;
        errors.push({
          rowNumber,
          studentLabel: student.fullName,
          indicatorLabel: indicator.label,
          column: cardRefCol || 'No. Kartu',
          message: 'Nomor/kode kartu maksimal 80 karakter.',
        });
      } else {
        bucket.cardReference = rawCardRef;
      }
    }

    const rawReceived = receivedDateCol ? (row[receivedDateCol] || '').trim() : '';
    if (rawReceived) {
      const parsedDate = parseFlexibleIsoDate(rawReceived);
      if (!parsedDate) {
        bucket.hasError = true;
        errors.push({
          rowNumber,
          studentLabel: student.fullName,
          indicatorLabel: indicator.label,
          column: receivedDateCol || 'Tanggal Terima',
          message: `Format tanggal "${rawReceived}" tidak valid. Gunakan YYYY-MM-DD atau DD/MM/YYYY.`,
        });
      } else {
        bucket.receivedDate = parsedDate;
      }
    }

    const rawNote = notesCol ? (row[notesCol] || '').trim() : '';
    if (rawNote && !bucket.summaryNotes) {
      if (rawNote.length > 500) {
        bucket.hasError = true;
        errors.push({
          rowNumber,
          studentLabel: student.fullName,
          indicatorLabel: indicator.label,
          column: notesCol || 'Catatan Singkat',
          message: 'Catatan singkat maksimal 500 karakter.',
        });
      } else {
        bucket.summaryNotes = rawNote;
      }
    }

    // Parse daily achievement codes
    for (const dayCol of detectedDayColumns) {
      const cellRaw = String(row[dayCol.header] ?? '');
      const parsed = parsePrintedCardCodeCell(cellRaw);
      if (!parsed.ok) {
        bucket.hasError = true;
        errors.push({
          rowNumber,
          studentLabel: student.fullName,
          indicatorLabel: indicator.label,
          column: dayCol.header,
          message: `Kode "${cellRaw.trim()}" tidak dikenali. Gunakan M, B, –, atau kosong.`,
        });
        continue;
      }
      if (parsed.code) {
        bucket.matrixValues[`${indicator.id}|${dayCol.dateIso}`] = parsed.code;
      }
    }
  });

  const totalPlannedCells = phaseIndicators.length * 7;
  const plans: PrintedCardImportStudentPlan[] = Array.from(buckets.values())
    .sort((a, b) => a.student.fullName.localeCompare(b.student.fullName))
    .map((bucket) => {
      const counts = countDraftMatrixCodes(bucket.matrixValues, totalPlannedCells);
      const existingReport = detectExistingHomeReport(
        existingReports,
        academicYearId,
        bucket.student.id,
        weekStart
      );

      let status: PrintedCardStudentImportStatus = 'ready';
      let reason = 'Siap diimpor sebagai KARTU_CETAK.';

      if (bucket.hasError) {
        status = 'error';
        reason = 'Terdapat kesalahan data pada baris siswa ini. Perbaiki berkas terlebih dahulu.';
      } else if (existingReport?.isLocked) {
        status = 'blocked_locked';
        reason = 'Laporan pekan ini sudah diverifikasi dan terkunci.';
      } else if (existingReport?.channel === 'PORTAL_ORANG_TUA') {
        status = 'blocked_portal';
        reason = 'Sudah masuk lewat Portal Orang Tua (HP) — dicegah agar tidak ganda.';
      } else if (counts.recordCount === 0) {
        status = 'skip_empty';
        reason = 'Tidak ada sel terisi (M/B/–) — dilewati dan tetap dianggap belum dipantau.';
      } else if (existingReport?.channel === 'KARTU_CETAK') {
        reason = 'Memperbarui draf/rekap KARTU_CETAK pekan ini.';
      }

      return {
        student: bucket.student,
        classRoom,
        matrixValues: bucket.matrixValues,
        receivedDate: bucket.receivedDate,
        cardReference: bucket.cardReference,
        summaryNotes: bucket.summaryNotes,
        recordCount: counts.recordCount,
        mCount: counts.mCount,
        bCount: counts.bCount,
        belumCount: counts.belumCount,
        emptyCount: counts.emptyCount,
        rowCount: bucket.rowCount,
        status,
        reason,
        existingReport,
      };
    });

  const readyPlans = plans.filter((p) => p.status === 'ready');

  return {
    plans,
    errors,
    summary: {
      totalRowsRead,
      totalStudentsInFile: plans.length,
      readyStudents: readyPlans.length,
      readyRecords: readyPlans.reduce((acc, p) => acc + p.recordCount, 0),
      skippedEmptyStudents: plans.filter((p) => p.status === 'skip_empty').length,
      blockedPortalStudents: plans.filter((p) => p.status === 'blocked_portal').length,
      blockedLockedStudents: plans.filter((p) => p.status === 'blocked_locked').length,
      errorCount: errors.length,
    },
    detectedDayColumns,
    missingDayHeaders,
  };
}
