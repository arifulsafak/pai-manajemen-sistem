import {
  deduplicateActiveMutabaahRecords,
  isValidCalendarDate,
} from './mutabaahRecapUtils';
import type {
  ClassRoom,
  CurriculumPhase,
  MutabaahAchievementCode,
  MutabaahHomeChannel,
  MutabaahHomePriorityStats,
  MutabaahHomeReport,
  MutabaahHomeReportStatus,
  MutabaahObservationSource,
  MutabaahRecord,
  Student,
} from '../types';

export const HOME_CHANNEL_LABELS: Record<MutabaahHomeChannel, string> = {
  PORTAL_ORANG_TUA: 'Portal Orang Tua (HP)',
  KARTU_CETAK: 'Kartu Mutaba’ah Cetak',
};

export const HOME_REPORT_STATUS_META: Record<
  MutabaahHomeReportStatus | 'belum_mengirim',
  { label: string; shortLabel: string; className: string }
> = {
  draft: {
    label: 'Draf (Belum Dikirim)',
    shortLabel: 'Draf',
    className: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  masuk: {
    label: 'Masuk · Belum Diperiksa',
    shortLabel: 'Belum Diperiksa',
    className: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  perlu_klarifikasi: {
    label: 'Perlu Klarifikasi',
    shortLabel: 'Klarifikasi',
    className: 'bg-amber-50 text-amber-800 border-amber-300',
  },
  terverifikasi: {
    label: 'Terverifikasi & Terkunci',
    shortLabel: 'Terverifikasi',
    className: 'bg-toska-50 text-toska-800 border-toska-200',
  },
  belum_mengirim: {
    label: 'Belum Mengirim Laporan',
    shortLabel: 'Belum Mengirim',
    className: 'bg-slate-50 text-slate-600 border-slate-200',
  },
};

export function isHomeObservationSource(source: MutabaahObservationSource): boolean {
  return (
    source === 'PORTAL_ORANG_TUA' ||
    source === 'KARTU_CETAK' ||
    source === 'wali_murid'
  );
}

export function isSchoolObservationSource(source: MutabaahObservationSource): boolean {
  return source === 'guru_pai' || source === 'wali_kelas';
}

function fnv1aHex32(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Deterministic ID strictly unique per (academicYearId, studentId, weekStart) so a student
 * cannot have both a PORTAL_ORANG_TUA report and a duplicate KARTU_CETAK report counted twice.
 */
export function makeMutabaahHomeReportId(
  academicYearId: string,
  studentId: string,
  weekStart: string
): string {
  const key = `${academicYearId.trim()}|${studentId.trim()}|${weekStart.trim()}`;
  const h1 = fnv1aHex32(key, 0x811c9dc5);
  const h2 = fnv1aHex32(key, 0x050c5d1f);
  const compactDate = weekStart.replace(/[^0-9]/g, '').slice(0, 8) || '00000000';
  return `hrep-${compactDate}-${h1}${h2}`;
}

export function detectExistingHomeReport(
  reports: MutabaahHomeReport[],
  academicYearId: string,
  studentId: string,
  weekStart: string,
  editingId?: string
): MutabaahHomeReport | undefined {
  return reports.find((rep) => {
    if (editingId && rep.id === editingId) return false;
    return (
      rep.academicYearId === academicYearId &&
      rep.studentId === studentId &&
      rep.weekStart === weekStart
    );
  });
}

/**
 * Computes the EXACT 6 dashboard priority metrics in policy order:
 * 1. Laporan rumah yang masuk
 * 2. Laporan rumah yang belum diperiksa
 * 3. Laporan rumah yang telah diverifikasi
 * 4. Keluarga yang belum mengirim laporan (NOT assumed unpracticed!)
 * 5. Laporan yang memerlukan klarifikasi
 * 6. Monitoring sekolah sebagai data pendukung
 */
export function computeHomeDashboardPriorities(params: {
  students: Student[];
  classes: ClassRoom[];
  homeReports: MutabaahHomeReport[];
  records: MutabaahRecord[];
  weekStart: string;
  weekEnd: string;
  phaseFilter?: 'all' | CurriculumPhase;
  classFilter?: string;
}): MutabaahHomePriorityStats {
  const {
    students,
    classes,
    homeReports,
    records,
    weekStart,
    weekEnd,
    phaseFilter = 'all',
    classFilter = 'all',
  } = params;

  const activeClassIds = new Set(classes.filter((c) => c.isActive).map((c) => c.id));
  const phaseByClassId = new Map(classes.map((c) => [c.id, c.phase]));

  const scopedStudents = students.filter((s) => {
    if (s.status !== 'active') return false;
    if (activeClassIds.size > 0 && !activeClassIds.has(s.currentClassId)) return false;
    if (classFilter !== 'all' && s.currentClassId !== classFilter) return false;
    if (phaseFilter !== 'all' && phaseByClassId.get(s.currentClassId) !== phaseFilter) {
      return false;
    }
    return true;
  });

  const scopedStudentIds = new Set(scopedStudents.map((s) => s.id));
  const scopedReports = homeReports.filter((r) => {
    if (r.weekStart !== weekStart) return false;
    if (!scopedStudentIds.has(r.studentId)) return false;
    return true;
  });

  // Deduplicate by studentId just in case legacy data exists
  const reportByStudent = new Map<string, MutabaahHomeReport>();
  for (const rep of scopedReports) {
    reportByStudent.set(rep.studentId, rep);
  }

  let incomingCount = 0;
  let unreviewedCount = 0;
  let verifiedCount = 0;
  let needsClarificationCount = 0;
  let draftCount = 0;
  let portalCount = 0;
  let printedCardCount = 0;
  const submittedStudentIds = new Set<string>();

  for (const rep of reportByStudent.values()) {
    if (rep.status === 'draft') {
      draftCount += 1;
      continue;
    }
    submittedStudentIds.add(rep.studentId);
    incomingCount += 1;
    if (rep.channel === 'PORTAL_ORANG_TUA') portalCount += 1;
    else printedCardCount += 1;

    if (rep.status === 'masuk') unreviewedCount += 1;
    else if (rep.status === 'perlu_klarifikasi') needsClarificationCount += 1;
    else if (rep.status === 'terverifikasi') verifiedCount += 1;
  }

  const activeRecords = deduplicateActiveMutabaahRecords(records).filter((r) => {
    if (r.date < weekStart || r.date > weekEnd) return false;
    if (classFilter !== 'all' && r.classId !== classFilter) return false;
    if (phaseFilter !== 'all' && r.phase !== phaseFilter) return false;
    return true;
  });

  const schoolSupportCount = activeRecords.filter((r) =>
    isSchoolObservationSource(r.observationSource)
  ).length;

  return {
    weekStart,
    weekEnd,
    registeredFamilies: scopedStudents.length,
    incomingCount,
    unreviewedCount,
    verifiedCount,
    notSubmittedCount: Math.max(0, scopedStudents.length - submittedStudentIds.size),
    needsClarificationCount,
    draftCount,
    portalCount,
    printedCardCount,
    schoolSupportCount,
  };
}

export interface ChannelCodeCount {
  mandiri: number;
  bimbingan: number;
  belum: number;
  total: number;
  uniqueSlots: number;
  completenessPercent: number;
}

export interface Mutabaah3ChannelSplit {
  portal: ChannelCodeCount;
  printedCard: ChannelCodeCount;
  legacyWaliMurid: number;
  school: ChannelCodeCount;
  combined: ChannelCodeCount;
}

function countChannel(recs: MutabaahRecord[], plannedSlots: number): ChannelCodeCount {
  let mandiri = 0;
  let bimbingan = 0;
  let belum = 0;
  const slots = new Set<string>();
  for (const r of recs) {
    if (r.isDeleted) continue;
    slots.add(`${r.studentId}|${r.indicatorId}|${r.date}`);
    if (r.achievementCode === 'M') mandiri += 1;
    else if (r.achievementCode === 'B') bimbingan += 1;
    else if (r.achievementCode === 'BELUM') belum += 1;
  }
  const safePlanned = Math.max(0, plannedSlots);
  const uniqueSlots = slots.size;
  return {
    mandiri,
    bimbingan,
    belum,
    total: mandiri + bimbingan + belum,
    uniqueSlots,
    completenessPercent:
      safePlanned > 0 ? Math.min(100, Math.round((uniqueSlots / safePlanned) * 100)) : 0,
  };
}

/**
 * Separates monitoring channels explicitly while preventing double counting in combined stats.
 * Home monitoring takes priority over school monitoring when resolving a shared slot.
 */
export function computeMutabaah3ChannelSplit(
  records: MutabaahRecord[],
  plannedSlots: number
): Mutabaah3ChannelSplit {
  const uniqueActive = deduplicateActiveMutabaahRecords(records);
  const portalRecs = uniqueActive.filter((r) => r.observationSource === 'PORTAL_ORANG_TUA');
  const printedRecs = uniqueActive.filter(
    (r) => r.observationSource === 'KARTU_CETAK' || r.observationSource === 'wali_murid'
  );
  const legacyWaliMurid = uniqueActive.filter(
    (r) => r.observationSource === 'wali_murid'
  ).length;
  const schoolRecs = uniqueActive.filter((r) => isSchoolObservationSource(r.observationSource));

  // Combined deduplicates strictly by (studentId, indicatorId, date) with home-first priority
  const priority: Record<MutabaahObservationSource, number> = {
    PORTAL_ORANG_TUA: 0,
    KARTU_CETAK: 1,
    wali_murid: 2,
    guru_pai: 3,
    wali_kelas: 4,
  };
  const slotWinner = new Map<string, MutabaahRecord>();
  for (const r of uniqueActive) {
    const slotKey = `${r.studentId}|${r.indicatorId}|${r.date}`;
    const existing = slotWinner.get(slotKey);
    if (!existing || priority[r.observationSource] < priority[existing.observationSource]) {
      slotWinner.set(slotKey, r);
    }
  }

  return {
    portal: countChannel(portalRecs, plannedSlots),
    printedCard: countChannel(printedRecs, plannedSlots),
    legacyWaliMurid,
    school: countChannel(schoolRecs, plannedSlots),
    combined: countChannel(Array.from(slotWinner.values()), plannedSlots),
  };
}

export function countDraftMatrixCodes(
  draftMap: Record<string, MutabaahAchievementCode | null>,
  totalPlannedCells: number
): {
  recordCount: number;
  mCount: number;
  bCount: number;
  belumCount: number;
  emptyCount: number;
} {
  let mCount = 0;
  let bCount = 0;
  let belumCount = 0;
  for (const code of Object.values(draftMap)) {
    if (code === 'M') mCount += 1;
    else if (code === 'B') bCount += 1;
    else if (code === 'BELUM') belumCount += 1;
  }
  const recordCount = mCount + bCount + belumCount;
  return {
    recordCount,
    mCount,
    bCount,
    belumCount,
    emptyCount: Math.max(0, totalPlannedCells - recordCount),
  };
}

export function validatePrintedCardInput(params: {
  academicYearId: string;
  student: Student | null;
  classRoom: ClassRoom | null;
  weekStart: string;
  receivedDate: string;
  cardReference: string;
  summaryNotes: string;
  filledCount: number;
  existingReports: MutabaahHomeReport[];
  editingReportId?: string;
}): {
  valid: boolean;
  errors: Record<string, string>;
  conflictingReport?: MutabaahHomeReport;
} {
  const {
    academicYearId,
    student,
    classRoom,
    weekStart,
    receivedDate,
    cardReference,
    summaryNotes,
    filledCount,
    existingReports,
    editingReportId,
  } = params;
  const errors: Record<string, string> = {};

  if (!student || student.status !== 'active') {
    errors.studentId = 'Pilih peserta didik aktif.';
  }
  if (!classRoom || !classRoom.isActive) {
    errors.classId = 'Pilih kelas aktif.';
  } else if (student && student.currentClassId !== classRoom.id) {
    errors.classId = `Peserta didik bukan anggota ${classRoom.name}.`;
  }
  if (!isValidCalendarDate(weekStart)) {
    errors.weekStart = 'Tanggal awal pekan tidak valid.';
  }
  if (!isValidCalendarDate(receivedDate)) {
    errors.receivedDate = 'Tanggal penerimaan kartu wajib diisi dengan format valid.';
  }
  if (cardReference.trim().length > 80) {
    errors.cardReference = 'Nomor/kode kartu maksimal 80 karakter.';
  }
  if (summaryNotes.trim().length > 500) {
    errors.summaryNotes = 'Catatan singkat maksimal 500 karakter.';
  }
  if (filledCount === 0) {
    errors.matrix = 'Isi minimal satu indikator (M, B, atau –) sebelum menyimpan kartu cetak.';
  }

  let conflictingReport: MutabaahHomeReport | undefined;
  if (student && isValidCalendarDate(weekStart)) {
    const existing = detectExistingHomeReport(
      existingReports,
      academicYearId,
      student.id,
      weekStart,
      editingReportId
    );
    if (existing) {
      conflictingReport = existing;
      if (existing.isLocked) {
        errors.duplicate =
          'Laporan rumah siswa untuk pekan ini sudah terverifikasi dan terkunci. Admin harus membukanya kembali jika perlu koreksi.';
      } else if (existing.channel === 'PORTAL_ORANG_TUA') {
        errors.duplicate =
          'Laporan minggu ini sudah masuk melalui Portal Orang Tua (HP). Tidak boleh mencatat ganda sebagai Kartu Cetak.';
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    conflictingReport,
  };
}
