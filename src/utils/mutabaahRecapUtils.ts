import { ISO_DATE_PATTERN } from './constants';
import {
  MUTABAAH_CODE_META,
  MUTABAAH_LOCATION_LABELS,
  MUTABAAH_SOURCE_LABELS,
  buildMutabaahDuplicateKey,
  findDuplicateMutabaahRecord,
} from './mutabaahUtils';
import { toMillis } from './syncLogic';
import type {
  ClassRoom,
  CurriculumPhase,
  MutabaahAchievementCode,
  MutabaahChangeAction,
  MutabaahHistoryPeriod,
  MutabaahIndicator,
  MutabaahLocation,
  MutabaahObservationSource,
  MutabaahRecord,
  MutabaahRecordFormInput,
  MutabaahRecordStatusLabel,
  OfflineQueueItem,
  SemesterType,
  Student,
} from '../types';

export const WEEKDAY_SHORT_LABELS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;
export const WEEKDAY_FULL_LABELS = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
] as const;

export const MUTABAAH_CHANGE_ACTION_LABELS: Record<MutabaahChangeAction, string> = {
  create: 'Pencatatan Awal',
  edit: 'Koreksi Catatan',
  move_correct: 'Pindah / Koreksi Kunci',
  soft_delete: 'Dibatalkan (Soft Delete)',
  restore: 'Dipulihkan',
};

export const MUTABAAH_STATUS_META: Record<
  MutabaahRecordStatusLabel,
  { label: string; className: string }
> = {
  tersimpan: {
    label: 'Tersimpan',
    className: 'bg-toska-50 text-toska-800 border-toska-200',
  },
  menunggu_sinkron: {
    label: 'Menunggu sinkronisasi',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  tersinkron: {
    label: 'Tersinkronisasi',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  gagal_sinkron: {
    label: 'Gagal disinkronkan',
    className: 'bg-red-50 text-[#c44536] border-red-200',
  },
  dikoreksi: {
    label: 'Dikoreksi',
    className: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  dibatalkan: {
    label: 'Dibatalkan',
    className: 'bg-slate-100 text-slate-600 border-slate-300',
  },
};

export function isValidCalendarDate(isoDate: string): boolean {
  const trimmed = isoDate.trim();
  if (!ISO_DATE_PATTERN.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function formatUtcDate(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDateUtc(isoDate: string): Date {
  const [y, m, d] = isoDate.trim().split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const dt = parseIsoDateUtc(isoDate);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatUtcDate(dt);
}

/**
 * Returns the 7 ISO dates (Monday..Sunday) for the week containing anchorIso.
 */
export function getWeekDatesFromAnchor(anchorIso: string): string[] {
  const dt = isValidCalendarDate(anchorIso)
    ? parseIsoDateUtc(anchorIso)
    : parseIsoDateUtc(getTodayLocalIso());
  // getUTCDay(): 0=Sun, 1=Mon, ..., 6=Sat -> convert to Mon=0..Sun=6
  const mondayOffset = (dt.getUTCDay() + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - mondayOffset);
  const days: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const cur = new Date(dt.getTime());
    cur.setUTCDate(dt.getUTCDate() + i);
    days.push(formatUtcDate(cur));
  }
  return days;
}

export function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthRange(monthKey: string): { startDate: string; endDate: string } | null {
  if (!/^[0-9]{4}-[0-9]{2}$/.test(monthKey)) return null;
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return null;
  const start = new Date(Date.UTC(y, m - 1, 1, 12, 0, 0));
  const end = new Date(Date.UTC(y, m, 0, 12, 0, 0));
  return { startDate: formatUtcDate(start), endDate: formatUtcDate(end) };
}

export function formatShortDayMonth(isoDate: string): string {
  if (!isValidCalendarDate(isoDate)) return isoDate;
  const [, m, d] = isoDate.split('-');
  return `${Number(d)}/${Number(m)}`;
}

export function formatMutabaahRecordSnapshot(
  rec: Pick<
    MutabaahRecord,
    | 'date'
    | 'studentName'
    | 'indicatorLabel'
    | 'achievementCode'
    | 'location'
    | 'observationSource'
    | 'notes'
    | 'isDeleted'
  >
): string {
  const codeSym = MUTABAAH_CODE_META[rec.achievementCode].symbol;
  const loc = MUTABAAH_LOCATION_LABELS[rec.location];
  const src = MUTABAAH_SOURCE_LABELS[rec.observationSource];
  const statusTag = rec.isDeleted ? ' [DIBATALKAN]' : '';
  const notePart = rec.notes.trim() ? ` | Catatan: ${rec.notes.trim()}` : '';
  return `${rec.date} · ${rec.studentName} · ${rec.indicatorLabel} = ${codeSym} (${loc}, ${src})${statusTag}${notePart}`.slice(
    0,
    500
  );
}

/**
 * Keeps only active (non-soft-deleted) records and deduplicates by the canonical
 * uniqueness key (academicYearId, studentId, indicatorId, date, observationSource),
 * keeping the highest revision / newest updatedAt entry so recaps never double-count.
 */
export function deduplicateActiveMutabaahRecords(
  records: MutabaahRecord[]
): MutabaahRecord[] {
  const byKey = new Map<string, MutabaahRecord>();
  for (const rec of records) {
    if (rec.isDeleted) continue;
    const key = buildMutabaahDuplicateKey(
      rec.academicYearId,
      rec.studentId,
      rec.indicatorId,
      rec.date,
      rec.observationSource
    );
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, rec);
      continue;
    }
    const curRev = rec.revisionCount || 1;
    const extRev = existing.revisionCount || 1;
    if (
      curRev > extRev ||
      (curRev === extRev && (toMillis(rec.updatedAt) || 0) > (toMillis(existing.updatedAt) || 0))
    ) {
      byKey.set(key, rec);
    }
  }
  return Array.from(byKey.values());
}

export function resolveMutabaahRecordStatus(
  rec: MutabaahRecord,
  queuedItem?: OfflineQueueItem
): MutabaahRecordStatusLabel {
  if (queuedItem?.status === 'failed' || queuedItem?.status === 'conflict') {
    return 'gagal_sinkron';
  }
  if (queuedItem?.status === 'pending') {
    return 'menunggu_sinkron';
  }
  if (rec.isDeleted) {
    return 'dibatalkan';
  }
  if ((rec.revisionCount || 1) > 1) {
    return 'dikoreksi';
  }
  if (queuedItem?.status === 'synced') {
    return 'tersinkron';
  }
  return 'tersimpan';
}

export interface MutabaahIntegrityCheckResult {
  valid: boolean;
  errors: Record<string, string>;
  duplicateRecord?: MutabaahRecord;
}

/**
 * Full Stage 2 integrity check before saving or correcting a Mutaba'ah record.
 */
export function validateMutabaahRecordIntegrity(params: {
  academicYearId: string;
  input: MutabaahRecordFormInput;
  student: Student | null;
  classRoom: ClassRoom | null;
  indicator: MutabaahIndicator | null;
  existingRecords: MutabaahRecord[];
  editingRecordId?: string;
}): MutabaahIntegrityCheckResult {
  const { academicYearId, input, student, classRoom, indicator, existingRecords, editingRecordId } =
    params;
  const errors: Record<string, string> = {};

  if (!student) {
    errors.studentId = 'Peserta didik tidak ditemukan atau belum dipilih.';
  } else if (student.status !== 'active') {
    errors.studentId = 'Peserta didik berstatus tidak aktif.';
  }

  if (!classRoom || !classRoom.isActive) {
    errors.classId = 'Kelas aktif tidak ditemukan.';
  } else if (student && student.currentClassId !== classRoom.id) {
    errors.classId = `Peserta didik terdaftar di kelas lain, bukan ${classRoom.name}.`;
  }

  if (!indicator) {
    errors.indicatorId = 'Indikator pembiasaan tidak ditemukan.';
  } else {
    if (!indicator.isActive) {
      errors.indicatorId = 'Indikator yang dipilih sudah nonaktif.';
    }
    if (classRoom && indicator.phase !== classRoom.phase) {
      errors.indicatorId = `Indikator Fase ${indicator.phase} tidak sesuai dengan kelas Fase ${classRoom.phase}.`;
    }
  }

  if (!isValidCalendarDate(input.date)) {
    errors.date = 'Tanggal tidak valid (gunakan format YYYY-MM-DD yang benar).';
  }

  if (
    input.achievementCode !== 'M' &&
    input.achievementCode !== 'B' &&
    input.achievementCode !== 'BELUM'
  ) {
    errors.achievementCode = 'Kode capaian hanya boleh M, B, atau – (Belum Terlaksana).';
  }

  if (
    input.observationSource !== 'guru_pai' &&
    input.observationSource !== 'wali_kelas' &&
    input.observationSource !== 'wali_murid' &&
    input.observationSource !== 'KARTU_CETAK' &&
    input.observationSource !== 'PORTAL_ORANG_TUA'
  ) {
    errors.observationSource = 'Sumber pengamatan tidak valid.';
  }

  if (input.location !== 'sekolah' && input.location !== 'rumah') {
    errors.location = 'Lokasi pemantauan harus Sekolah atau Rumah.';
  }

  if (input.notes.trim().length > 400) {
    errors.notes = 'Catatan maksimal 400 karakter.';
  }

  if ((input.changeReason || '').trim().length > 250) {
    errors.changeReason = 'Alasan perubahan maksimal 250 karakter.';
  }

  let duplicateRecord: MutabaahRecord | undefined;
  if (student && indicator && isValidCalendarDate(input.date)) {
    const dup = findDuplicateMutabaahRecord(
      existingRecords,
      {
        academicYearId,
        studentId: student.id,
        indicatorId: indicator.id,
        date: input.date.trim(),
        observationSource: input.observationSource,
      },
      editingRecordId
    );
    if (dup) {
      duplicateRecord = dup;
      errors.duplicate =
        'Catatan serupa untuk peserta didik, indikator, tanggal, dan sumber pengamatan ini sudah ada.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    duplicateRecord,
  };
}

export interface MutabaahCountBlock {
  mandiri: number;
  bimbingan: number;
  belum: number;
  filled: number;
  plannedSlots: number;
  unmonitored: number;
  completenessPercent: number;
}

function makeCountBlock(records: MutabaahRecord[], plannedSlots: number): MutabaahCountBlock {
  let mandiri = 0;
  let bimbingan = 0;
  let belum = 0;
  for (const r of records) {
    if (r.isDeleted) continue;
    if (r.achievementCode === 'M') mandiri += 1;
    else if (r.achievementCode === 'B') bimbingan += 1;
    else if (r.achievementCode === 'BELUM') belum += 1;
  }
  const filled = mandiri + bimbingan + belum;
  const safePlanned = Math.max(plannedSlots, 0);
  const unmonitored = Math.max(0, safePlanned - filled);
  const completenessPercent =
    safePlanned > 0 ? Math.min(100, Math.round((filled / safePlanned) * 100)) : 0;

  return {
    mandiri,
    bimbingan,
    belum,
    filled,
    plannedSlots: safePlanned,
    unmonitored,
    completenessPercent,
  };
}

export interface MutabaahSourceSplit {
  all: MutabaahCountBlock;
  sekolah: MutabaahCountBlock;
  rumah: MutabaahCountBlock;
}

/**
 * Splits statistics strictly by Sekolah, Rumah, and deduplicated combined All.
 * Never converts M, B, – to numeric scores (4/3/1).
 */
export function computeMutabaahSourceSplit(
  records: MutabaahRecord[],
  plannedSlots: number
): MutabaahSourceSplit {
  const uniqueActive = deduplicateActiveMutabaahRecords(records);
  const sekolahRecs = uniqueActive.filter((r) => r.location === 'sekolah');
  const rumahRecs = uniqueActive.filter((r) => r.location === 'rumah');

  // For combined planned slots, count unique (student, indicator, date) slots filled so
  // multi-source observations on the same day never push completeness above 100% unfairly.
  const uniqueSlotCount = new Set(
    uniqueActive.map((r) => `${r.studentId}|${r.indicatorId}|${r.date}`)
  ).size;

  const allBlock = makeCountBlock(uniqueActive, plannedSlots);
  const adjustedAllUnmonitored = Math.max(0, plannedSlots - uniqueSlotCount);
  const adjustedAllPct =
    plannedSlots > 0 ? Math.min(100, Math.round((uniqueSlotCount / plannedSlots) * 100)) : 0;

  return {
    all: {
      ...allBlock,
      unmonitored: adjustedAllUnmonitored,
      completenessPercent: adjustedAllPct,
    },
    sekolah: makeCountBlock(sekolahRecs, plannedSlots),
    rumah: makeCountBlock(rumahRecs, plannedSlots),
  };
}

export interface MutabaahMatrixCell {
  date: string;
  records: MutabaahRecord[];
  primaryRecord: MutabaahRecord | null;
  achievementCode: MutabaahAchievementCode | null;
  hasConflict: boolean;
}

export interface MutabaahStudentMatrixRow {
  indicator: MutabaahIndicator;
  cells: MutabaahMatrixCell[];
  mandiri: number;
  bimbingan: number;
  belum: number;
  unmonitored: number;
}

export function buildStudentWeeklyMatrix(params: {
  studentId: string;
  weekDates: string[];
  indicators: MutabaahIndicator[];
  records: MutabaahRecord[];
  plannedDaysCount?: number;
  sourceFilter?: 'all' | MutabaahObservationSource;
}): MutabaahStudentMatrixRow[] {
  const {
    studentId,
    weekDates,
    indicators,
    records,
    plannedDaysCount = 6,
    sourceFilter = 'all',
  } = params;

  const weekSet = new Set(weekDates);
  const deduped = deduplicateActiveMutabaahRecords(records).filter(
    (r) =>
      r.studentId === studentId &&
      weekSet.has(r.date) &&
      (sourceFilter === 'all' || r.observationSource === sourceFilter)
  );

  const byIndDate = new Map<string, MutabaahRecord[]>();
  for (const r of deduped) {
    const key = `${r.indicatorId}|${r.date}`;
    const list = byIndDate.get(key) || [];
    list.push(r);
    byIndDate.set(key, list);
  }

  return indicators.map((indicator) => {
    let mandiri = 0;
    let bimbingan = 0;
    let belum = 0;
    let filledDays = 0;

    const cells: MutabaahMatrixCell[] = weekDates.map((date) => {
      const list = (byIndDate.get(`${indicator.id}|${date}`) || []).sort((a, b) => {
        // Home monitoring is the primary source; school monitoring is supporting evidence.
        const order: Record<MutabaahObservationSource, number> = {
          PORTAL_ORANG_TUA: 0,
          KARTU_CETAK: 1,
          wali_murid: 2,
          guru_pai: 3,
          wali_kelas: 4,
        };
        return order[a.observationSource] - order[b.observationSource];
      });
      const primaryRecord = list[0] || null;
      if (primaryRecord) {
        filledDays += 1;
        if (primaryRecord.achievementCode === 'M') mandiri += 1;
        else if (primaryRecord.achievementCode === 'B') bimbingan += 1;
        else if (primaryRecord.achievementCode === 'BELUM') belum += 1;
      }
      const distinctCodes = new Set(list.map((r) => r.achievementCode));
      return {
        date,
        records: list,
        primaryRecord,
        achievementCode: primaryRecord ? primaryRecord.achievementCode : null,
        hasConflict: distinctCodes.size > 1,
      };
    });

    const effectivePlanned = Math.max(plannedDaysCount, filledDays);
    return {
      indicator,
      cells,
      mandiri,
      bimbingan,
      belum,
      unmonitored: Math.max(0, effectivePlanned - filledDays),
    };
  });
}

export interface MutabaahClassStudentRow {
  student: Student;
  mandiri: number;
  bimbingan: number;
  belum: number;
  filledSlots: number;
  plannedSlots: number;
  unmonitored: number;
  completenessPercent: number;
  schoolCount: number;
  homeCount: number;
  correctedCount: number;
  hasAnyRecord: boolean;
}

export interface MutabaahClassCompleteness {
  registeredStudents: number;
  monitoredStudents: number;
  unmonitoredStudents: number;
  overallCompletenessPercent: number;
  rows: MutabaahClassStudentRow[];
}

export function buildClassRecapSummary(params: {
  students: Student[];
  indicatorsCount: number;
  daysCount: number;
  records: MutabaahRecord[];
  startDate: string;
  endDate: string;
  sourceFilter?: 'all' | MutabaahObservationSource;
}): MutabaahClassCompleteness {
  const {
    students,
    indicatorsCount,
    daysCount,
    records,
    startDate,
    endDate,
    sourceFilter = 'all',
  } = params;

  const deduped = deduplicateActiveMutabaahRecords(records).filter(
    (r) =>
      r.date >= startDate &&
      r.date <= endDate &&
      (sourceFilter === 'all' || r.observationSource === sourceFilter)
  );

  const byStudent = new Map<string, MutabaahRecord[]>();
  for (const r of deduped) {
    const arr = byStudent.get(r.studentId) || [];
    arr.push(r);
    byStudent.set(r.studentId, arr);
  }

  const plannedPerStudent = Math.max(0, indicatorsCount * daysCount);
  let monitoredStudents = 0;
  let totalFilled = 0;
  let totalPlanned = 0;

  const rows: MutabaahClassStudentRow[] = students.map((student) => {
    const recs = byStudent.get(student.id) || [];
    let mandiri = 0;
    let bimbingan = 0;
    let belum = 0;
    let schoolCount = 0;
    let homeCount = 0;
    let correctedCount = 0;
    const filledSlotSet = new Set<string>();

    for (const r of recs) {
      filledSlotSet.add(`${r.indicatorId}|${r.date}`);
      if (r.achievementCode === 'M') mandiri += 1;
      else if (r.achievementCode === 'B') bimbingan += 1;
      else if (r.achievementCode === 'BELUM') belum += 1;
      if (r.location === 'sekolah') schoolCount += 1;
      else homeCount += 1;
      if ((r.revisionCount || 1) > 1) correctedCount += 1;
    }

    const filledSlots = filledSlotSet.size;
    const hasAnyRecord = recs.length > 0;
    if (hasAnyRecord) monitoredStudents += 1;
    const effectivePlanned = Math.max(plannedPerStudent, filledSlots);
    const completenessPercent =
      effectivePlanned > 0
        ? Math.min(100, Math.round((filledSlots / effectivePlanned) * 100))
        : 0;

    totalFilled += filledSlots;
    totalPlanned += effectivePlanned;

    return {
      student,
      mandiri,
      bimbingan,
      belum,
      filledSlots,
      plannedSlots: effectivePlanned,
      unmonitored: Math.max(0, effectivePlanned - filledSlots),
      completenessPercent,
      schoolCount,
      homeCount,
      correctedCount,
      hasAnyRecord,
    };
  });

  const registeredStudents = students.length;
  const unmonitoredStudents = Math.max(0, registeredStudents - monitoredStudents);
  const overallCompletenessPercent =
    totalPlanned > 0 ? Math.min(100, Math.round((totalFilled / totalPlanned) * 100)) : 0;

  return {
    registeredStudents,
    monitoredStudents,
    unmonitoredStudents,
    overallCompletenessPercent,
    rows,
  };
}

export interface MutabaahIndicatorRecapRow {
  indicator: MutabaahIndicator;
  mandiri: number;
  bimbingan: number;
  belum: number;
  filled: number;
  unmonitored: number;
  studentCount: number;
  needsSupport: boolean;
}

export function buildIndicatorRecapSummary(params: {
  indicators: MutabaahIndicator[];
  records: MutabaahRecord[];
  plannedStudentsCount: number;
  daysCount: number;
  startDate: string;
  endDate: string;
  sourceFilter?: 'all' | MutabaahObservationSource;
}): MutabaahIndicatorRecapRow[] {
  const {
    indicators,
    records,
    plannedStudentsCount,
    daysCount,
    startDate,
    endDate,
    sourceFilter = 'all',
  } = params;

  const deduped = deduplicateActiveMutabaahRecords(records).filter(
    (r) =>
      r.date >= startDate &&
      r.date <= endDate &&
      (sourceFilter === 'all' || r.observationSource === sourceFilter)
  );

  const byInd = new Map<string, MutabaahRecord[]>();
  for (const r of deduped) {
    const arr = byInd.get(r.indicatorId) || [];
    arr.push(r);
    byInd.set(r.indicatorId, arr);
  }

  return indicators.map((indicator) => {
    const recs = byInd.get(indicator.id) || [];
    let mandiri = 0;
    let bimbingan = 0;
    let belum = 0;
    const stuSet = new Set<string>();
    const slotSet = new Set<string>();

    for (const r of recs) {
      stuSet.add(r.studentId);
      slotSet.add(`${r.studentId}|${r.date}`);
      if (r.achievementCode === 'M') mandiri += 1;
      else if (r.achievementCode === 'B') bimbingan += 1;
      else if (r.achievementCode === 'BELUM') belum += 1;
    }

    const planned = Math.max(0, plannedStudentsCount * daysCount);
    const filled = slotSet.size;
    return {
      indicator,
      mandiri,
      bimbingan,
      belum,
      filled,
      unmonitored: Math.max(0, planned - filled),
      studentCount: stuSet.size,
      needsSupport: bimbingan + belum > mandiri && bimbingan + belum >= 2,
    };
  });
}

export interface MutabaahPeriodRow {
  periodKey: string;
  label: string;
  startDate: string;
  endDate: string;
  mandiri: number;
  bimbingan: number;
  belum: number;
  total: number;
  studentCount: number;
  schoolCount: number;
  homeCount: number;
}

export function buildPeriodRecapSummary(params: {
  records: MutabaahRecord[];
  startDate: string;
  endDate: string;
  groupBy: 'day' | 'week';
  sourceFilter?: 'all' | MutabaahObservationSource;
}): MutabaahPeriodRow[] {
  const { records, startDate, endDate, groupBy, sourceFilter = 'all' } = params;
  const deduped = deduplicateActiveMutabaahRecords(records).filter(
    (r) =>
      r.date >= startDate &&
      r.date <= endDate &&
      (sourceFilter === 'all' || r.observationSource === sourceFilter)
  );

  const map = new Map<string, MutabaahRecord[]>();
  for (const r of deduped) {
    const key = groupBy === 'day' ? r.date : getWeekDatesFromAnchor(r.date)[0];
    const list = map.get(key) || [];
    list.push(r);
    map.set(key, list);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, recs]) => {
      let mandiri = 0;
      let bimbingan = 0;
      let belum = 0;
      let schoolCount = 0;
      let homeCount = 0;
      const stuSet = new Set<string>();
      for (const r of recs) {
        stuSet.add(r.studentId);
        if (r.achievementCode === 'M') mandiri += 1;
        else if (r.achievementCode === 'B') bimbingan += 1;
        else if (r.achievementCode === 'BELUM') belum += 1;
        if (r.location === 'sekolah') schoolCount += 1;
        else homeCount += 1;
      }
      const weekDates = groupBy === 'week' ? getWeekDatesFromAnchor(key) : [key];
      return {
        periodKey: key,
        label:
          groupBy === 'day'
            ? key
            : `${formatShortDayMonth(weekDates[0])} – ${formatShortDayMonth(weekDates[6])}`,
        startDate: weekDates[0],
        endDate: weekDates[weekDates.length - 1],
        mandiri,
        bimbingan,
        belum,
        total: recs.length,
        studentCount: stuSet.size,
        schoolCount,
        homeCount,
      };
    });
}

export interface MutabaahHistoryEntry {
  record: MutabaahRecord;
  queuedItem?: OfflineQueueItem;
  status: MutabaahRecordStatusLabel;
  isLocalOnly: boolean;
}

export function buildMutabaahHistoryList(params: {
  records: MutabaahRecord[];
  syncItems: OfflineQueueItem[];
  academicYearId: string;
  semesterFilter: 'all' | SemesterType;
  phaseFilter: 'all' | CurriculumPhase;
  classFilter: string;
  studentFilter: string;
  sourceFilter: 'all' | MutabaahObservationSource;
  locationFilter: 'all' | MutabaahLocation;
  statusFilter: 'all' | MutabaahRecordStatusLabel;
  period: MutabaahHistoryPeriod;
  anchorDate: string;
  search: string;
  sortOrder: 'newest' | 'oldest';
  includeDeleted: boolean;
}): MutabaahHistoryEntry[] {
  const {
    records,
    syncItems,
    academicYearId,
    semesterFilter,
    phaseFilter,
    classFilter,
    studentFilter,
    sourceFilter,
    locationFilter,
    statusFilter,
    period,
    anchorDate,
    search,
    sortOrder,
    includeDeleted,
  } = params;

  const queuedByDocId = new Map<string, OfflineQueueItem>();
  for (const item of syncItems) {
    if (item.entityType === 'mutabaahRecord') {
      queuedByDocId.set(item.documentId, item);
    }
  }

  // Determine date bounds for history period
  let rangeStart = '';
  let rangeEnd = '';
  if (period === 'daily') {
    rangeStart = anchorDate;
    rangeEnd = anchorDate;
  } else if (period === 'weekly') {
    const week = getWeekDatesFromAnchor(anchorDate);
    rangeStart = week[0];
    rangeEnd = week[6];
  } else if (period === 'monthly') {
    const month = getMonthRange(anchorDate.slice(0, 7));
    if (month) {
      rangeStart = month.startDate;
      rangeEnd = month.endDate;
    }
  }

  const q = search.trim().toLowerCase();
  const seenIds = new Set<string>();
  const combined: MutabaahHistoryEntry[] = [];

  for (const rec of records) {
    seenIds.add(rec.id);
    if (rec.isDeleted && !includeDeleted) continue;
    const queuedItem = queuedByDocId.get(rec.id);
    combined.push({
      record: rec,
      queuedItem,
      status: resolveMutabaahRecordStatus(rec, queuedItem),
      isLocalOnly: false,
    });
  }

  // Surface unsynced offline-only creations honestly without mixing them into server recaps
  for (const item of syncItems) {
    if (item.entityType !== 'mutabaahRecord') continue;
    if (item.status === 'synced') continue;
    if (seenIds.has(item.documentId)) continue;
    const p = item.payload as {
      academicYearId?: string;
      input?: MutabaahRecordFormInput;
      studentName?: string;
      className?: string;
      grade?: number;
      phase?: CurriculumPhase;
      indicatorLabel?: string;
      indicatorCategory?: MutabaahRecord['indicatorCategory'];
      recordedByName?: string;
    };
    if (!p?.input || p.academicYearId !== academicYearId) continue;

    const synthetic: MutabaahRecord = {
      id: item.documentId,
      schoolId: item.schoolId,
      academicYearId: p.academicYearId,
      semester: p.input.semester,
      classId: p.input.classId,
      className: p.className || 'Kelas',
      grade: p.grade || 1,
      phase: p.phase || 'A',
      studentId: p.input.studentId,
      studentName: p.studentName || 'Peserta Didik',
      date: p.input.date,
      indicatorId: p.input.indicatorId,
      indicatorLabel: p.indicatorLabel || 'Indikator',
      indicatorCategory: p.indicatorCategory || 'ibadah',
      location: p.input.location,
      achievementCode: p.input.achievementCode,
      observationSource: p.input.observationSource,
      notes: p.input.notes || '',
      recordedByName: p.recordedByName || 'Guru PAI',
      revisionCount: 1,
      lastChangeReason: p.input.changeReason || '',
      createdAt: item.createdAtIso,
      updatedAt: item.createdAtIso,
      createdBy: 'local',
      updatedBy: 'local',
    };
    combined.push({
      record: synthetic,
      queuedItem: item,
      status: item.status === 'pending' ? 'menunggu_sinkron' : 'gagal_sinkron',
      isLocalOnly: true,
    });
  }

  return combined
    .filter((entry) => {
      const r = entry.record;
      if (semesterFilter !== 'all' && r.semester !== semesterFilter) return false;
      if (phaseFilter !== 'all' && r.phase !== phaseFilter) return false;
      if (classFilter !== 'all' && r.classId !== classFilter) return false;
      if (studentFilter !== 'all' && r.studentId !== studentFilter) return false;
      if (sourceFilter !== 'all' && r.observationSource !== sourceFilter) return false;
      if (locationFilter !== 'all' && r.location !== locationFilter) return false;
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (rangeStart && r.date < rangeStart) return false;
      if (rangeEnd && r.date > rangeEnd) return false;
      if (
        q &&
        !`${r.studentName} ${r.studentId} ${r.className} ${r.indicatorLabel} ${r.date} ${r.notes} ${r.recordedByName}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dateCmp = a.record.date.localeCompare(b.record.date);
      if (dateCmp !== 0) return sortOrder === 'newest' ? -dateCmp : dateCmp;
      const tA = toMillis(a.record.updatedAt) || 0;
      const tB = toMillis(b.record.updatedAt) || 0;
      return sortOrder === 'newest' ? tB - tA : tA - tB;
    });
}
