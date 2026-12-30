import { ID_PATTERN, ISO_DATE_PATTERN, MAX_BACKUP_BYTES } from './constants';
import { isValidOptionalHttpUrl } from './curriculumUtils';
import type { ValidationResult } from './validators';
import type {
  AdminChecklistItem,
  AuditLog,
  BackupCollectionKey,
  BackupCollections,
  BackupPayload,
  BackupValidationResult,
  DocumentArchive,
  DocumentArchiveFormInput,
  LessonModule,
  LearningObjective,
  LearningPlan,
  CurriculumItem,
  TeachingSchedule,
  Assessment,
  Score,
  TahfidzRecord,
  TahfidzTarget,
  Student,
  ClassRoom,
  AdminTask,
  AcademicEvent,
} from '../types';

// Local helper type so callers can pass TeachingJournal directly
export type ReportJournalInput = {
  id: string;
  date: string;
  classId: string;
  className: string;
  grade: number;
  semester: 'ganjil' | 'genap';
  jpCount: number;
  materialTitle: string;
  method: string;
  attendanceSummary: {
    hadir: number;
    sakit: number;
    izin: number;
    alpha: number;
    total: number;
  };
};

export const BACKUP_COLLECTION_KEYS: BackupCollectionKey[] = [
  'academicYears',
  'adminTasks',
  'classes',
  'students',
  'enrollments',
  'curriculumItems',
  'learningObjectives',
  'materials',
  'learningPlans',
  'academicEvents',
  'teachingSchedules',
  'lessonModules',
  'teachingJournals',
  'attendanceSessions',
  'questionBank',
  'assessments',
  'scores',
  'tahfidzTargets',
  'tahfidzRecords',
  'documentArchives',
  'attitudeIndicators',
  'attitudeObservations',
  'attitudeAssessments',
  'attitudeDescriptions',
  'gradeImportBatches',
  'gradeImportErrors',
  'disciplineRecords',
  'habituationRecords',
];

export function validateDocumentArchiveForm(
  input: DocumentArchiveFormInput
): ValidationResult {
  const errors: Record<string, string> = {};
  const title = input.title.trim();

  if (title.length < 3) {
    errors.title = 'Judul dokumen minimal 3 karakter.';
  } else if (title.length > 160) {
    errors.title = 'Judul dokumen maksimal 160 karakter.';
  }

  if (!input.gradeScope.trim() || input.gradeScope.trim().length > 40) {
    errors.gradeScope = 'Cakupan kelas wajib diisi (maks 40 karakter).';
  }

  if (input.documentNumber.trim().length > 80) {
    errors.documentNumber = 'Nomor dokumen maksimal 80 karakter.';
  }

  if (input.documentDate.trim() && !ISO_DATE_PATTERN.test(input.documentDate.trim())) {
    errors.documentDate = 'Format tanggal harus YYYY-MM-DD.';
  }

  if (input.storageType === 'external_link') {
    const url = input.fileUrl.trim();
    if (!url) {
      errors.fileUrl = 'Masukkan tautan dokumen (Google Drive / Docs / URL HTTPS).';
    } else if (url.length > 500) {
      errors.fileUrl = 'URL maksimal 500 karakter.';
    } else if (!isValidOptionalHttpUrl(url)) {
      errors.fileUrl = 'Tautan wajib menggunakan protokol http:// atau https://.';
    }
  } else if (input.fileUrl.trim() && !isValidOptionalHttpUrl(input.fileUrl.trim())) {
    errors.fileUrl = 'Tautan wajib menggunakan protokol http:// atau https://.';
  }

  if (input.fileFormat.trim().length > 20) {
    errors.fileFormat = 'Format berkas maksimal 20 karakter.';
  }

  if (input.notes.trim().length > 500) {
    errors.notes = 'Catatan maksimal 500 karakter.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export interface AcademicChecklistSource {
  classes: ClassRoom[];
  students: Student[];
  curriculumItems: CurriculumItem[];
  learningObjectives: LearningObjective[];
  learningPlans: LearningPlan[];
  academicEvents: AcademicEvent[];
  schedules: TeachingSchedule[];
  lessonModules: LessonModule[];
  journals: ReportJournalInput[];
  assessments: Assessment[];
  scores: Score[];
  tahfidzTargets: TahfidzTarget[];
  tahfidzRecords: TahfidzRecord[];
  documents: DocumentArchive[];
  tasks: AdminTask[];
}

export function computeAdminChecklist(source: AcademicChecklistSource): AdminChecklistItem[] {
  const activeStudents = source.students.filter((s) => s.status === 'active').length;
  const activeClasses = source.classes.filter((c) => c.isActive).length;
  const protaCount = source.learningPlans.filter((p) => p.planType === 'prota').length;
  const prosemCount = source.learningPlans.filter((p) => p.planType === 'prosem').length;

  return [
    {
      id: 'classes-students',
      label: 'Data Kelas & Peserta Didik',
      description: `${activeClasses} rombel aktif, ${activeStudents} siswa aktif.`,
      count: activeStudents,
      target: 1,
      completed: activeClasses >= 1 && activeStudents >= 1,
      route: 'students',
    },
    {
      id: 'cp-tp-atp',
      label: 'CP, TP & Alur Tujuan Pembelajaran',
      description: `${source.curriculumItems.length} CP, ${source.learningObjectives.length} TP tercatat.`,
      count: source.curriculumItems.length + source.learningObjectives.length,
      target: 2,
      completed: source.curriculumItems.length >= 1 && source.learningObjectives.length >= 1,
      route: 'curriculum',
    },
    {
      id: 'prota-prosem',
      label: 'Program Tahunan & Program Semester',
      description: `${protaCount} item Prota, ${prosemCount} item Prosem.`,
      count: protaCount + prosemCount,
      target: 2,
      completed: protaCount >= 1 && prosemCount >= 1,
      route: 'curriculum',
    },
    {
      id: 'calendar',
      label: 'Kalender Akademik',
      description: `${source.academicEvents.length} agenda akademik tersimpan.`,
      count: source.academicEvents.length,
      target: 1,
      completed: source.academicEvents.length >= 1,
      route: 'planning',
    },
    {
      id: 'schedules',
      label: 'Jadwal Mengajar PAI',
      description: `${source.schedules.length} slot jadwal mingguan kelas I–VI.`,
      count: source.schedules.length,
      target: 1,
      completed: source.schedules.length >= 1,
      route: 'planning',
    },
    {
      id: 'modules',
      label: 'Modul Ajar Pembelajaran Mendalam & KBC',
      description: `${source.lessonModules.length} modul ajar tersusun.`,
      count: source.lessonModules.length,
      target: 1,
      completed: source.lessonModules.length >= 1,
      route: 'planning',
    },
    {
      id: 'journals',
      label: 'Jurnal Mengajar & Presensi',
      description: `${source.journals.length} entri jurnal tercatat.`,
      count: source.journals.length,
      target: 1,
      completed: source.journals.length >= 1,
      route: 'journals',
    },
    {
      id: 'assessments',
      label: 'Asesmen & Input Nilai',
      description: `${source.assessments.length} asesmen, ${source.scores.length} nilai tersimpan.`,
      count: source.scores.length,
      target: 1,
      completed: source.assessments.length >= 1 && source.scores.length >= 1,
      route: 'assessments',
    },
    {
      id: 'tahfidz',
      label: 'Target & Jurnal Tahfidz Digital',
      description: `${source.tahfidzTargets.length} target, ${source.tahfidzRecords.length} setoran/murajaah.`,
      count: source.tahfidzTargets.length + source.tahfidzRecords.length,
      target: 1,
      completed: source.tahfidzRecords.length >= 1,
      route: 'tahfidz',
    },
    {
      id: 'archives',
      label: 'Arsip Dokumen Pendukung',
      description: `${source.documents.filter((d) => d.status === 'aktif').length} dokumen aktif terdaftar.`,
      count: source.documents.length,
      target: 1,
      completed: source.documents.length >= 1,
      route: 'administration',
    },
  ];
}

export function computeJournalReportTotals(journals: ReportJournalInput[]) {
  let totalJp = 0;
  let hadir = 0;
  let sakit = 0;
  let izin = 0;
  let alpha = 0;
  let totalSlots = 0;

  for (const j of journals) {
    totalJp += j.jpCount || 0;
    hadir += j.attendanceSummary?.hadir || 0;
    sakit += j.attendanceSummary?.sakit || 0;
    izin += j.attendanceSummary?.izin || 0;
    alpha += j.attendanceSummary?.alpha || 0;
    totalSlots += j.attendanceSummary?.total || 0;
  }

  const attendanceRate = totalSlots > 0 ? Math.round((hadir / totalSlots) * 1000) / 10 : 0;

  return {
    sessions: journals.length,
    totalJp,
    hadir,
    sakit,
    izin,
    alpha,
    totalSlots,
    attendanceRate,
  };
}

export function filterAuditLogs(
  logs: AuditLog[],
  options: { search: string; entityType: string; role: 'all' | 'admin' | 'guru' }
): AuditLog[] {
  const q = options.search.trim().toLowerCase();
  return logs.filter((log) => {
    if (options.role !== 'all' && log.actorRole !== options.role) return false;
    if (options.entityType !== 'all' && log.entityType !== options.entityType) return false;
    if (q) {
      const hay = `${log.summary} ${log.actorName} ${log.action} ${log.entityType} ${log.entityId}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function serializeForBackup(value: unknown): unknown {
  if (value == null) return value;
  if (typeof value === 'object') {
    const maybeTs = value as { toDate?: () => Date; seconds?: number; nanoseconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      return { __type: 'timestamp', iso: maybeTs.toDate().toISOString() };
    }
    if (typeof maybeTs.seconds === 'number' && typeof maybeTs.nanoseconds === 'number') {
      return { __type: 'timestamp', iso: new Date(maybeTs.seconds * 1000).toISOString() };
    }
    if (Array.isArray(value)) {
      return value.map((item) => serializeForBackup(item));
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = serializeForBackup(v);
    }
    return out;
  }
  return value;
}

export function buildBackupPayload(params: {
  schoolId: string;
  schoolName: string;
  exportedBy: string;
  collections: Partial<Record<BackupCollectionKey, Record<string, unknown>[]>>;
}): BackupPayload {
  const normalized = {} as BackupCollections;
  const counts = {} as Record<BackupCollectionKey, number>;
  let totalRecords = 0;

  for (const key of BACKUP_COLLECTION_KEYS) {
    const rows = (params.collections[key] || []).map((row) =>
      serializeForBackup(row) as Record<string, unknown>
    );
    normalized[key] = rows;
    counts[key] = rows.length;
    totalRecords += rows.length;
  }

  return {
    schemaVersion: 1,
    app: 'pai-management-system',
    schoolId: params.schoolId,
    schoolName: params.schoolName,
    exportedAtIso: new Date().toISOString(),
    exportedBy: params.exportedBy,
    counts,
    totalRecords,
    collections: normalized,
  };
}

export function parseAndValidateBackup(
  rawJson: string,
  expectedSchoolId: string
): BackupValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (rawJson.length > MAX_BACKUP_BYTES) {
    return { valid: false, errors: ['Ukuran file backup melebihi batas 10 MB.'], warnings };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, errors: ['File bukan JSON yang valid.'], warnings };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, errors: ['Struktur root backup harus berupa objek JSON.'], warnings };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'pai-management-system') {
    errors.push('Berkas backup bukan berasal dari PAI Management System.');
  }
  if (obj.schemaVersion !== 1) {
    errors.push('Versi skema backup tidak didukung (harus versi 1).');
  }
  if (typeof obj.schoolId !== 'string' || !ID_PATTERN.test(obj.schoolId)) {
    errors.push('schoolId pada backup tidak valid.');
  } else if (obj.schoolId !== expectedSchoolId) {
    warnings.push(
      `Backup berasal dari sekolah "${obj.schoolId}", berbeda dengan sekolah aktif "${expectedSchoolId}". Data akan dipetakan ke sekolah aktif saat restore.`
    );
  }

  if (!obj.collections || typeof obj.collections !== 'object' || Array.isArray(obj.collections)) {
    errors.push('Bagian "collections" tidak ditemukan.');
    return { valid: false, errors, warnings };
  }

  const colsRaw = obj.collections as Record<string, unknown>;
  const normalized = {} as BackupCollections;
  const counts = {} as Record<BackupCollectionKey, number>;
  let totalRecords = 0;

  for (const key of BACKUP_COLLECTION_KEYS) {
    const rawList = colsRaw[key];
    if (rawList === undefined) {
      normalized[key] = [];
      counts[key] = 0;
      continue;
    }
    if (!Array.isArray(rawList)) {
      errors.push(`Koleksi "${key}" harus berupa array.`);
      normalized[key] = [];
      counts[key] = 0;
      continue;
    }

    const validRows: Record<string, unknown>[] = [];
    for (let i = 0; i < rawList.length; i += 1) {
      const item = rawList[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        errors.push(`Baris ${i + 1} pada "${key}" bukan objek valid.`);
        continue;
      }
      const id = (item as Record<string, unknown>).id;
      if (typeof id !== 'string' || !id || !ID_PATTERN.test(id) || id.length > 210) {
        errors.push(`ID dokumen pada "${key}" baris ${i + 1} tidak valid.`);
        continue;
      }
      validRows.push(item as Record<string, unknown>);
    }

    normalized[key] = validRows;
    counts[key] = validRows.length;
    totalRecords += validRows.length;
  }

  if (totalRecords === 0) {
    warnings.push('File backup tidak berisi satu pun rekaman data.');
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings };
  }

  return {
    valid: true,
    errors: [],
    warnings,
    payload: {
      schemaVersion: 1,
      app: 'pai-management-system',
      schoolId: String(obj.schoolId),
      schoolName: typeof obj.schoolName === 'string' ? obj.schoolName : expectedSchoolId,
      exportedAtIso:
        typeof obj.exportedAtIso === 'string' ? obj.exportedAtIso : new Date().toISOString(),
      exportedBy: typeof obj.exportedBy === 'string' ? obj.exportedBy : 'unknown',
      counts,
      totalRecords,
      collections: normalized,
    },
  };
}
