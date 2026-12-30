import { ISO_DATE_PATTERN } from './constants';
import { computeAttendanceSummary } from './assessmentUtils';
import type {
  AttendanceCode,
  AttendanceSession,
  AttendanceSessionFormInput,
  AttendanceSummary,
  Student,
} from '../types';

export interface AttendanceValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

function sanitizeIdPart(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Deterministic ID per academic year, class, and date to prevent duplicate
 * attendance sessions for the same class on the same day.
 * Guaranteed to match ^[a-zA-Z0-9_-]+$ and <= 128 characters.
 */
export function makeAttendanceSessionId(
  academicYearId: string,
  classId: string,
  date: string
): string {
  const safeYear = sanitizeIdPart(academicYearId).slice(0, 36) || 'ta';
  const safeClass = sanitizeIdPart(classId).slice(0, 36) || 'kls';
  const safeDate = sanitizeIdPart(date).slice(0, 10) || 'date';
  return `att-${safeYear}-${safeClass}-${safeDate}`.slice(0, 128);
}

export function getLocalTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sanitizeAttendanceRecords(
  records: Record<string, AttendanceCode>
): Record<string, AttendanceCode> {
  const clean: Record<string, AttendanceCode> = {};
  for (const [stuId, code] of Object.entries(records)) {
    if (stuId && (code === 'H' || code === 'S' || code === 'I' || code === 'A')) {
      clean[stuId] = code;
    }
  }
  return clean;
}

export function sanitizeStudentNotes(
  notes: Record<string, string>,
  validRecords: Record<string, AttendanceCode>
): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [stuId, text] of Object.entries(notes)) {
    const trimmed = (text || '').trim().slice(0, 120);
    if (trimmed && validRecords[stuId] && validRecords[stuId] !== 'H') {
      clean[stuId] = trimmed;
    }
  }
  return clean;
}

export function validateAttendanceSessionForm(
  input: AttendanceSessionFormInput,
  expectedStudentCount?: number
): AttendanceValidationResult {
  const errors: Record<string, string> = {};

  if (!ISO_DATE_PATTERN.test(input.date.trim())) {
    errors.date = 'Tanggal wajib diisi dengan format YYYY-MM-DD.';
  }
  if (!input.classId.trim()) {
    errors.classId = 'Pilih kelas terlebih dahulu.';
  }
  if (input.sessionLabel.trim().length > 80) {
    errors.sessionLabel = 'Label sesi maksimal 80 karakter.';
  }
  if (input.notes.trim().length > 400) {
    errors.notes = 'Catatan sesi maksimal 400 karakter.';
  }

  const cleanRecords = sanitizeAttendanceRecords(input.records);
  const count = Object.keys(cleanRecords).length;
  if (count === 0) {
    errors.records = 'Isi status kehadiran minimal 1 peserta didik sebelum menyimpan.';
  } else if (count > 100) {
    errors.records = 'Jumlah catatan kehadiran maksimal 100 peserta didik per sesi.';
  } else if (typeof expectedStudentCount === 'number' && expectedStudentCount > 0 && count < expectedStudentCount) {
    // Soft warning is handled in UI; still allow partial saves if desired.
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function computeAttendanceRate(summary: AttendanceSummary): number {
  if (!summary.total || summary.total <= 0) return 0;
  return Math.round((summary.hadir / summary.total) * 1000) / 10;
}

export interface AttendanceOverviewStats {
  totalSessions: number;
  totalHadir: number;
  totalSakit: number;
  totalIzin: number;
  totalAlpha: number;
  totalEntries: number;
  averageAttendancePct: number;
  classCount: number;
}

export function computeAttendanceOverviewStats(
  sessions: AttendanceSession[]
): AttendanceOverviewStats {
  let totalHadir = 0;
  let totalSakit = 0;
  let totalIzin = 0;
  let totalAlpha = 0;
  const classIds = new Set<string>();

  for (const s of sessions) {
    classIds.add(s.classId);
    const sum = s.summary || computeAttendanceSummary(s.records || {});
    totalHadir += sum.hadir || 0;
    totalSakit += sum.sakit || 0;
    totalIzin += sum.izin || 0;
    totalAlpha += sum.alpha || 0;
  }

  const totalEntries = totalHadir + totalSakit + totalIzin + totalAlpha;
  return {
    totalSessions: sessions.length,
    totalHadir,
    totalSakit,
    totalIzin,
    totalAlpha,
    totalEntries,
    averageAttendancePct:
      totalEntries > 0 ? Math.round((totalHadir / totalEntries) * 1000) / 10 : 0,
    classCount: classIds.size,
  };
}

export type AttendanceAttentionLevel = 'baik' | 'pantau' | 'perhatian' | 'belum_ada';

export function getAttendanceAttentionLevel(
  pct: number,
  totalRecorded: number
): AttendanceAttentionLevel {
  if (totalRecorded === 0) return 'belum_ada';
  if (pct >= 90) return 'baik';
  if (pct >= 80) return 'pantau';
  return 'perhatian';
}

export const ATTENDANCE_ATTENTION_LABELS: Record<AttendanceAttentionLevel, string> = {
  baik: 'Baik',
  pantau: 'Perlu Pantau',
  perhatian: 'Perhatian',
  belum_ada: 'Belum Tercatat',
};

export interface StudentAttendanceRecapRow {
  studentId: string;
  studentName: string;
  nis: string;
  hadir: number;
  sakit: number;
  izin: number;
  alpha: number;
  total: number;
  percentage: number;
  level: AttendanceAttentionLevel;
}

export function buildStudentAttendanceRecap(
  students: Student[],
  sessions: AttendanceSession[],
  options?: { month?: string }
): StudentAttendanceRecapRow[] {
  const filtered = options?.month
    ? sessions.filter((s) => s.date.startsWith(options.month!))
    : sessions;

  const sortedStudents = [...students].sort((a, b) =>
    a.fullName.localeCompare(b.fullName)
  );

  return sortedStudents.map((stu) => {
    let hadir = 0;
    let sakit = 0;
    let izin = 0;
    let alpha = 0;

    for (const session of filtered) {
      const code = session.records?.[stu.id];
      if (code === 'H') hadir += 1;
      else if (code === 'S') sakit += 1;
      else if (code === 'I') izin += 1;
      else if (code === 'A') alpha += 1;
    }

    const total = hadir + sakit + izin + alpha;
    const percentage = total > 0 ? Math.round((hadir / total) * 1000) / 10 : 0;

    return {
      studentId: stu.id,
      studentName: stu.fullName,
      nis: stu.nis || '',
      hadir,
      sakit,
      izin,
      alpha,
      total,
      percentage,
      level: getAttendanceAttentionLevel(percentage, total),
    };
  });
}

export function extractMonthOptions(sessions: AttendanceSession[]): string[] {
  const set = new Set<string>();
  for (const s of sessions) {
    if (s.date && s.date.length >= 7) {
      set.add(s.date.slice(0, 7));
    }
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatYearMonthId(ym: string): string {
  const parts = ym.split('-');
  if (parts.length !== 2) return ym;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  if (!Number.isInteger(monthIdx) || monthIdx < 0 || monthIdx > 11) return ym;
  return `${MONTH_NAMES_ID[monthIdx]} ${year}`;
}

export function computeSummaryFromInput(
  records: Record<string, AttendanceCode>
): AttendanceSummary {
  return computeAttendanceSummary(sanitizeAttendanceRecords(records));
}
