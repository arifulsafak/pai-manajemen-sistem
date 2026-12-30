import {
  isHomeObservationSource,
  isSchoolObservationSource,
} from './mutabaahHomeUtils';
import {
  deduplicateActiveMutabaahRecords,
  isValidCalendarDate,
} from './mutabaahRecapUtils';
import {
  MUTABAAH_CATEGORY_LABELS,
} from './mutabaahUtils';
import type {
  AcademicYear,
  ClassRoom,
  CurriculumPhase,
  Enrollment,
  MutabaahDataAvailabilityState,
  MutabaahFollowUp,
  MutabaahFollowUpNeedType,
  MutabaahFollowUpStatus,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahIndicatorCategory,
  MutabaahPortfolioEvidenceType,
  MutabaahPortfolioItem,
  MutabaahPortfolioVerificationStatus,
  MutabaahRecord,
  MutabaahReflection,
  MutabaahReflectionSource,
  MutabaahReflectionStatus,
  MutabaahSklAssessment,
  MutabaahSklCategory,
  MutabaahSklRecommendation,
  MutabaahSklStatus,
  SemesterType,
  Student,
} from '../types';

// ------------------------------------------------------------------
// Labels & Metadata (Bahasa Indonesia ramah guru SD, suportif & non-peringkat)
// ------------------------------------------------------------------
export const SKL_CATEGORY_META: Record<
  MutabaahSklCategory,
  { code: MutabaahSklCategory; label: string; description: string; className: string }
> = {
  SB: {
    code: 'SB',
    label: 'Sangat Berkembang',
    description: 'Pembiasaan tampak konsisten dan mandiri pada sebagian besar konteks pengamatan rumah dan sekolah.',
    className: 'bg-toska-50 text-toska-800 border-toska-200',
  },
  C: {
    code: 'C',
    label: 'Cakap',
    description: 'Pembiasaan terlaksana dengan baik dan mulai mandiri; sesekali masih membutuhkan pengingat ringan.',
    className: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  B: {
    code: 'B',
    label: 'Berkembang',
    description: 'Pembiasaan mulai terbentuk dengan dukungan bimbingan rutin dari orang tua dan guru.',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  BM: {
    code: 'BM',
    label: 'Baru Memulai',
    description: 'Peserta didik berada pada tahap awal pengenalan pembiasaan dan memerlukan pendampingan bertahap.',
    className: 'bg-slate-100 text-slate-700 border-slate-300',
  },
};

export const SKL_STATUS_META: Record<
  MutabaahSklStatus,
  { label: string; className: string }
> = {
  draft: { label: 'Draf', className: 'bg-slate-100 text-slate-700 border-slate-300' },
  ditetapkan: { label: 'Ditetapkan Guru', className: 'bg-blue-50 text-blue-800 border-blue-200' },
  dikunci: { label: 'Dikunci', className: 'bg-toska-50 text-toska-800 border-toska-200' },
};

export const DATA_STATE_META: Record<
  MutabaahDataAvailabilityState,
  { label: string; shortLabel: string; className: string }
> = {
  belum_tersedia: {
    label: 'Data belum tersedia',
    shortLabel: 'Belum tersedia',
    className: 'bg-slate-50 text-slate-600 border-slate-200',
  },
  belum_dipantau: {
    label: 'Belum dipantau',
    shortLabel: 'Belum dipantau',
    className: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  telah_dipantau: {
    label: 'Telah dipantau',
    shortLabel: 'Telah dipantau',
    className: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  sudah_diverifikasi: {
    label: 'Sudah diverifikasi',
    shortLabel: 'Terverifikasi',
    className: 'bg-toska-50 text-toska-800 border-toska-200',
  },
};

export const REFLECTION_STATUS_META: Record<
  MutabaahReflectionStatus,
  { label: string; className: string }
> = {
  draft: { label: 'Draf', className: 'bg-slate-100 text-slate-700 border-slate-300' },
  terkirim: { label: 'Menunggu Diperiksa', className: 'bg-blue-50 text-blue-800 border-blue-200' },
  diperiksa: { label: 'Sudah Diperiksa', className: 'bg-toska-50 text-toska-800 border-toska-200' },
};

export const REFLECTION_SOURCE_LABELS: Record<MutabaahReflectionSource, string> = {
  siswa_pendampingan: 'Peserta Didik (Pendampingan)',
  KARTU_CETAK: 'Kartu Mutaba’ah Cetak',
  guru_pai: 'Dicatat Guru PAI',
  wali_kelas: 'Dicatat Wali Kelas',
};

export const REFLECTION_PROMPTS_BY_PHASE: Record<
  CurriculumPhase,
  { goodHabit: string; needsImprovement: string; nextWeekStep: string }
> = {
  A: {
    goodHabit: 'Kebaikan apa yang sudah aku lakukan dengan senang minggu ini?',
    needsImprovement: 'Kebiasaan baik apa yang masih perlu aku ingat lagi?',
    nextWeekStep: 'Satu kebaikan yang ingin aku coba minggu depan adalah...',
  },
  B: {
    goodHabit: 'Pembiasaan ibadah atau akhlak apa yang berjalan baik minggu ini?',
    needsImprovement: 'Hal apa yang masih memerlukan bimbingan atau perbaikan?',
    nextWeekStep: 'Langkah nyata apa yang akan aku lakukan minggu depan?',
  },
  C: {
    goodHabit: 'Pembiasaan baik atau sikap amanah apa yang paling konsisten minggu ini?',
    needsImprovement: 'Tantangan atau kebiasaan apa yang perlu aku perbaiki ke depan?',
    nextWeekStep: 'Komitmen konkret apa yang ingin aku jaga minggu depan?',
  },
};

export const FOLLOW_UP_NEED_META: Record<
  MutabaahFollowUpNeedType,
  { label: string; guidance: string; className: string }
> = {
  pertahankan: {
    label: 'Perlu dipertahankan',
    guidance: 'Berikan apresiasi hangat dan jaga konsistensi pembiasaan positif bersama orang tua.',
    className: 'bg-toska-50 text-toska-800 border-toska-200',
  },
  penguatan: {
    label: 'Membutuhkan penguatan',
    guidance: 'Berikan pengingat ringan dan contoh nyata pada kegiatan rutin kelas/rumah.',
    className: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  pendampingan_intensif: {
    label: 'Perlu pendampingan lebih intensif',
    guidance: 'Rancang pendampingan bertahap, sabar, dan terarah tanpa memberi label negatif.',
    className: 'bg-amber-50 text-amber-800 border-amber-300',
  },
  komunikasi_orang_tua: {
    label: 'Komunikasi dengan orang tua perlu ditingkatkan',
    guidance: 'Jalin dialog kolaboratif untuk menyelaraskan dukungan pembiasaan antara sekolah dan rumah.',
    className: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  pengamatan_tambahan: {
    label: 'Perlu pengamatan tambahan',
    guidance: 'Data pemantauan belum memadai untuk menyimpulkan perkembangan; lanjutkan observasi terlebih dahulu.',
    className: 'bg-slate-100 text-slate-700 border-slate-300',
  },
};

export const FOLLOW_UP_STATUS_META: Record<
  MutabaahFollowUpStatus,
  { label: string; className: string }
> = {
  direncanakan: { label: 'Direncanakan', className: 'bg-slate-100 text-slate-700 border-slate-300' },
  berjalan: { label: 'Sedang Berjalan', className: 'bg-blue-50 text-blue-800 border-blue-200' },
  dievaluasi: { label: 'Sedang Dievaluasi', className: 'bg-amber-50 text-amber-800 border-amber-300' },
  selesai: { label: 'Selesai', className: 'bg-toska-50 text-toska-800 border-toska-200' },
};

export const PORTFOLIO_EVIDENCE_LABELS: Record<MutabaahPortfolioEvidenceType, string> = {
  rekap_mingguan: 'Rekap Mingguan',
  rekap_bulanan: 'Rekap Bulanan',
  rekap_semester: 'Rekap Semester',
  rekap_tahunan: 'Rekap Tahunan',
  refleksi: 'Refleksi Peserta Didik',
  catatan_orang_tua: 'Catatan Orang Tua',
  pengamatan_guru: 'Catatan Pengamatan Guru',
  verifikasi: 'Hasil Verifikasi',
  pembinaan: 'Catatan Pembinaan',
  bukti_pendukung: 'Bukti Pendukung',
  capaian_skl: 'Kategori Capaian SKL',
  tindak_lanjut: 'Rencana Tindak Lanjut',
};

export const PORTFOLIO_VERIFICATION_META: Record<
  MutabaahPortfolioVerificationStatus,
  { label: string; className: string }
> = {
  belum_diperiksa: { label: 'Belum Diperiksa', className: 'bg-slate-100 text-slate-700 border-slate-300' },
  diperiksa: { label: 'Sudah Diperiksa', className: 'bg-blue-50 text-blue-800 border-blue-200' },
  terverifikasi: { label: 'Terverifikasi', className: 'bg-toska-50 text-toska-800 border-toska-200' },
};

// ------------------------------------------------------------------
// Deterministic IDs (duplicate-safe)
// ------------------------------------------------------------------
function fnv1aHex32(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function makeReflectionId(
  academicYearId: string,
  studentId: string,
  weekStart: string
): string {
  const key = `${academicYearId.trim()}|${studentId.trim()}|${weekStart.trim()}`;
  const compact = weekStart.replace(/[^0-9]/g, '').slice(0, 8) || '00000000';
  return `mref-${compact}-${fnv1aHex32(key, 0x811c9dc5)}${fnv1aHex32(key, 0x050c5d1f)}`;
}

export function makeSklAssessmentId(
  academicYearId: string,
  semester: SemesterType,
  studentId: string
): string {
  const key = `${academicYearId.trim()}|${semester}|${studentId.trim()}`;
  return `mskl-${semester}-${fnv1aHex32(key, 0x811c9dc5)}${fnv1aHex32(key, 0x050c5d1f)}`;
}

// ------------------------------------------------------------------
// Minimum evidence threshold for sufficient monitoring data
// (Strictly qualitative gate — prevents premature conclusions!)
// ------------------------------------------------------------------
export const MIN_RECORDS_FOR_ADEQUATE_DATA = 4;
export const MIN_DISTINCT_DAYS_FOR_ADEQUATE_DATA = 2;

export interface MutabaahAnalysisFilter {
  semester: 'all' | SemesterType;
  phase: 'all' | CurriculumPhase;
  classId: string; // 'all' or specific id
  studentQuery: string;
  studentId: string; // 'all' or specific id
  category: 'all' | MutabaahIndicatorCategory;
  verificationStatus: 'all' | 'belum_diperiksa' | 'perlu_klarifikasi' | 'terverifikasi' | 'belum_ada';
  dateFrom: string;
  dateTo: string;
}

export function filterActiveRecordsForAnalysis(
  records: MutabaahRecord[],
  filter: Partial<MutabaahAnalysisFilter>
): MutabaahRecord[] {
  const active = deduplicateActiveMutabaahRecords(records);
  const q = (filter.studentQuery || '').trim().toLowerCase();
  return active.filter((r) => {
    if (filter.semester && filter.semester !== 'all' && r.semester !== filter.semester) return false;
    if (filter.phase && filter.phase !== 'all' && r.phase !== filter.phase) return false;
    if (filter.classId && filter.classId !== 'all' && r.classId !== filter.classId) return false;
    if (filter.studentId && filter.studentId !== 'all' && r.studentId !== filter.studentId) return false;
    if (filter.category && filter.category !== 'all' && r.indicatorCategory !== filter.category) return false;
    if (filter.dateFrom && r.date < filter.dateFrom) return false;
    if (filter.dateTo && r.date > filter.dateTo) return false;
    if (q && !r.studentName.toLowerCase().includes(q)) return false;
    return true;
  });
}

export interface StudentMonitoringSummary {
  student: Student;
  classRoom: ClassRoom | null;
  phase: CurriculumPhase;
  totalMonitored: number;
  distinctDatesCount: number;
  mandiriCount: number;
  bimbinganCount: number;
  belumCount: number;
  homeCount: number;
  schoolCount: number;
  verifiedHomeReportCount: number;
  unverifiedHomeReportCount: number;
  clarificationHomeReportCount: number;
  reflectionCount: number;
  portfolioReviewedCount: number;
  activeFollowUpCount: number;
  sklAssessment: MutabaahSklAssessment | null;
  hasRecords: boolean;
  isAdequateData: boolean;
  needsMentoring: boolean;
  dataState: MutabaahDataAvailabilityState;
}

export interface AnalysisDashboardSummary {
  totalStudents: number;
  studentsWithRecords: number;
  studentsWithoutRecords: number;
  studentsWithAdequateData: number;
  studentsNeedingMentoring: number;
  portfoliosReviewedCount: number;
  unverifiedReportsCount: number;
  clarificationReportsCount: number;
  verifiedReportsCount: number;
  totalHomeRecords: number;
  totalSchoolRecords: number;
  totalReflections: number;
  studentSummaries: StudentMonitoringSummary[];
}

export function computeAnalysisDashboard(params: {
  students: Student[];
  classes: ClassRoom[];
  records: MutabaahRecord[];
  homeReports: MutabaahHomeReport[];
  reflections: MutabaahReflection[];
  portfolioItems: MutabaahPortfolioItem[];
  followUps: MutabaahFollowUp[];
  sklAssessments: MutabaahSklAssessment[];
  filter: MutabaahAnalysisFilter;
}): AnalysisDashboardSummary {
  const {
    students,
    classes,
    records,
    homeReports,
    reflections,
    portfolioItems,
    followUps,
    sklAssessments,
    filter,
  } = params;

  const classById = new Map(classes.map((c) => [c.id, c]));
  const queryText = filter.studentQuery.trim().toLowerCase();

  // Scope students first (never omit students without records!)
  const scopedStudents = students.filter((s) => {
    if (s.status !== 'active') return false;
    const cls = classById.get(s.currentClassId) || null;
    if (filter.classId !== 'all' && s.currentClassId !== filter.classId) return false;
    if (filter.phase !== 'all' && cls?.phase !== filter.phase) return false;
    if (filter.studentId !== 'all' && s.id !== filter.studentId) return false;
    if (queryText && !s.fullName.toLowerCase().includes(queryText) && !s.nis.toLowerCase().includes(queryText)) {
      return false;
    }
    return true;
  });

  const filteredRecords = filterActiveRecordsForAnalysis(records, {
    ...filter,
    studentQuery: '',
    studentId: 'all',
  });

  const filteredReports = homeReports.filter((rep) => {
    if (filter.semester !== 'all' && rep.semester !== filter.semester) return false;
    if (filter.phase !== 'all' && rep.phase !== filter.phase) return false;
    if (filter.classId !== 'all' && rep.classId !== filter.classId) return false;
    if (filter.dateFrom && rep.weekEnd < filter.dateFrom) return false;
    if (filter.dateTo && rep.weekStart > filter.dateTo) return false;
    return true;
  });

  const filteredReflections = reflections.filter((ref) => {
    if (filter.semester !== 'all' && ref.semester !== filter.semester) return false;
    if (filter.phase !== 'all' && ref.phase !== filter.phase) return false;
    if (filter.classId !== 'all' && ref.classId !== filter.classId) return false;
    if (filter.dateFrom && ref.date < filter.dateFrom) return false;
    if (filter.dateTo && ref.date > filter.dateTo) return false;
    return true;
  });

  const filteredPortfolio = portfolioItems.filter((p) => {
    if (p.isArchived) return false;
    if (filter.semester !== 'all' && p.semester !== filter.semester) return false;
    if (filter.phase !== 'all' && p.phase !== filter.phase) return false;
    if (filter.classId !== 'all' && p.classId !== filter.classId) return false;
    if (filter.dateFrom && p.date < filter.dateFrom) return false;
    if (filter.dateTo && p.date > filter.dateTo) return false;
    return true;
  });

  const recordsByStudent = new Map<string, MutabaahRecord[]>();
  for (const r of filteredRecords) {
    const arr = recordsByStudent.get(r.studentId) || [];
    arr.push(r);
    recordsByStudent.set(r.studentId, arr);
  }
  const reportsByStudent = new Map<string, MutabaahHomeReport[]>();
  for (const rep of filteredReports) {
    const arr = reportsByStudent.get(rep.studentId) || [];
    arr.push(rep);
    reportsByStudent.set(rep.studentId, arr);
  }
  const refsByStudent = new Map<string, MutabaahReflection[]>();
  for (const ref of filteredReflections) {
    const arr = refsByStudent.get(ref.studentId) || [];
    arr.push(ref);
    refsByStudent.set(ref.studentId, arr);
  }
  const portByStudent = new Map<string, MutabaahPortfolioItem[]>();
  for (const p of filteredPortfolio) {
    const arr = portByStudent.get(p.studentId) || [];
    arr.push(p);
    portByStudent.set(p.studentId, arr);
  }
  const followUpByStudent = new Map<string, MutabaahFollowUp[]>();
  for (const f of followUps) {
    if (filter.semester !== 'all' && f.semester !== filter.semester) continue;
    const arr = followUpByStudent.get(f.studentId) || [];
    arr.push(f);
    followUpByStudent.set(f.studentId, arr);
  }
  const sklByStudent = new Map<string, MutabaahSklAssessment>();
  for (const skl of sklAssessments) {
    if (filter.semester !== 'all' && skl.semester !== filter.semester) continue;
    sklByStudent.set(skl.studentId, skl);
  }

  let studentSummaries: StudentMonitoringSummary[] = scopedStudents.map((student) => {
    const cls = classById.get(student.currentClassId) || null;
    const phase: CurriculumPhase =
      cls?.phase || (student.currentGrade <= 2 ? 'A' : student.currentGrade <= 4 ? 'B' : 'C');
    const sRecs = recordsByStudent.get(student.id) || [];
    const sReps = reportsByStudent.get(student.id) || [];
    const sRefs = refsByStudent.get(student.id) || [];
    const sPorts = portByStudent.get(student.id) || [];
    const sFollowUps = (followUpByStudent.get(student.id) || []).filter(
      (f) => f.status !== 'selesai'
    );
    const skl = sklByStudent.get(student.id) || null;

    let mandiriCount = 0;
    let bimbinganCount = 0;
    let belumCount = 0;
    let homeCount = 0;
    let schoolCount = 0;
    const distinctDates = new Set<string>();

    for (const r of sRecs) {
      distinctDates.add(r.date);
      if (r.achievementCode === 'M') mandiriCount += 1;
      else if (r.achievementCode === 'B') bimbinganCount += 1;
      else belumCount += 1;

      if (isHomeObservationSource(r.observationSource)) homeCount += 1;
      else if (isSchoolObservationSource(r.observationSource)) schoolCount += 1;
    }

    const verifiedHomeReportCount = sReps.filter((r) => r.status === 'terverifikasi').length;
    const unverifiedHomeReportCount = sReps.filter((r) => r.status === 'masuk').length;
    const clarificationHomeReportCount = sReps.filter(
      (r) => r.status === 'perlu_klarifikasi'
    ).length;
    const portfolioReviewedCount = sPorts.filter(
      (p) => p.verificationStatus === 'diperiksa' || p.verificationStatus === 'terverifikasi'
    ).length;

    const totalMonitored = sRecs.length;
    const hasRecords = totalMonitored > 0 || sReps.length > 0;
    const isAdequateData =
      totalMonitored >= MIN_RECORDS_FOR_ADEQUATE_DATA &&
      distinctDates.size >= MIN_DISTINCT_DAYS_FOR_ADEQUATE_DATA;

    const needsMentoring =
      sFollowUps.some(
        (f) => f.needType === 'pendampingan_intensif' || f.needType === 'penguatan'
      ) ||
      (isAdequateData && belumCount >= 2) ||
      (isAdequateData && bimbinganCount + belumCount > mandiriCount);

    let dataState: MutabaahDataAvailabilityState = 'belum_tersedia';
    if (verifiedHomeReportCount > 0 || (skl && skl.status === 'dikunci')) {
      dataState = 'sudah_diverifikasi';
    } else if (totalMonitored > 0) {
      dataState = 'telah_dipantau';
    } else if (sReps.length > 0) {
      dataState = 'belum_dipantau';
    }

    return {
      student,
      classRoom: cls,
      phase,
      totalMonitored,
      distinctDatesCount: distinctDates.size,
      mandiriCount,
      bimbinganCount,
      belumCount,
      homeCount,
      schoolCount,
      verifiedHomeReportCount,
      unverifiedHomeReportCount,
      clarificationHomeReportCount,
      reflectionCount: sRefs.length,
      portfolioReviewedCount,
      activeFollowUpCount: sFollowUps.length,
      sklAssessment: skl,
      hasRecords,
      isAdequateData,
      needsMentoring,
      dataState,
    };
  });

  // Apply verification status filter cleanly
  if (filter.verificationStatus !== 'all') {
    studentSummaries = studentSummaries.filter((item) => {
      if (filter.verificationStatus === 'terverifikasi') return item.verifiedHomeReportCount > 0;
      if (filter.verificationStatus === 'belum_diperiksa') return item.unverifiedHomeReportCount > 0;
      if (filter.verificationStatus === 'perlu_klarifikasi') return item.clarificationHomeReportCount > 0;
      return !item.hasRecords;
    });
  }

  // Sort alphabetically by class & name — NEVER by character/M count!
  studentSummaries.sort((a, b) => {
    const gradeA = a.classRoom?.grade ?? a.student.currentGrade;
    const gradeB = b.classRoom?.grade ?? b.student.currentGrade;
    if (gradeA !== gradeB) return gradeA - gradeB;
    return a.student.fullName.localeCompare(b.student.fullName, 'id');
  });

  const scopedIds = new Set(studentSummaries.map((s) => s.student.id));
  const scopedReportsForTotals = filteredReports.filter((rep) => scopedIds.has(rep.studentId));

  return {
    totalStudents: studentSummaries.length,
    studentsWithRecords: studentSummaries.filter((s) => s.hasRecords).length,
    studentsWithoutRecords: studentSummaries.filter((s) => !s.hasRecords).length,
    studentsWithAdequateData: studentSummaries.filter((s) => s.isAdequateData).length,
    studentsNeedingMentoring: studentSummaries.filter((s) => s.needsMentoring).length,
    portfoliosReviewedCount: filteredPortfolio.filter(
      (p) =>
        scopedIds.has(p.studentId) &&
        (p.verificationStatus === 'diperiksa' || p.verificationStatus === 'terverifikasi')
    ).length,
    unverifiedReportsCount: scopedReportsForTotals.filter((r) => r.status === 'masuk').length,
    clarificationReportsCount: scopedReportsForTotals.filter(
      (r) => r.status === 'perlu_klarifikasi'
    ).length,
    verifiedReportsCount: scopedReportsForTotals.filter((r) => r.status === 'terverifikasi').length,
    totalHomeRecords: studentSummaries.reduce((acc, s) => acc + s.homeCount, 0),
    totalSchoolRecords: studentSummaries.reduce((acc, s) => acc + s.schoolCount, 0),
    totalReflections: studentSummaries.reduce((acc, s) => acc + s.reflectionCount, 0),
    studentSummaries,
  };
}

// ------------------------------------------------------------------
// Indicator-level Qualitative Analysis
// ------------------------------------------------------------------
export interface IndicatorNoteItem {
  date: string;
  studentName: string;
  sourceLabel: string;
  location: 'rumah' | 'sekolah';
  code: 'M' | 'B' | 'BELUM';
  note: string;
}

export interface IndicatorProgressionPoint {
  period: string; // YYYY-MM
  mandiri: number;
  bimbingan: number;
  belum: number;
  total: number;
}

export interface IndicatorAnalysisRow {
  indicator: MutabaahIndicator;
  categoryLabel: string;
  observationCount: number;
  mandiriCount: number;
  bimbinganCount: number;
  belumCount: number;
  unmonitoredCount: number;
  homeCount: number;
  schoolCount: number;
  verifiedLinkedCount: number;
  dataState: MutabaahDataAvailabilityState;
  progression: IndicatorProgressionPoint[];
  parentNotes: IndicatorNoteItem[];
  teacherNotes: IndicatorNoteItem[];
  relatedReflections: MutabaahReflection[];
}

export function analyzeIndicators(params: {
  indicators: MutabaahIndicator[];
  records: MutabaahRecord[];
  homeReports: MutabaahHomeReport[];
  reflections: MutabaahReflection[];
  expectedStudentsCount: number;
  expectedWeeksCount?: number;
  filter: Partial<MutabaahAnalysisFilter>;
}): IndicatorAnalysisRow[] {
  const {
    indicators,
    records,
    homeReports,
    reflections,
    expectedStudentsCount,
    expectedWeeksCount = 1,
    filter,
  } = params;

  const filteredRecords = filterActiveRecordsForAnalysis(records, filter);
  const verifiedHomeKeys = new Set<string>();
  for (const rep of homeReports) {
    if (rep.status !== 'terverifikasi') continue;
    verifiedHomeKeys.add(`${rep.studentId}|${rep.weekStart}|${rep.weekEnd}`);
  }

  const scopedIndicators = indicators.filter((ind) => {
    if (!ind.isActive) return false;
    if (filter.phase && filter.phase !== 'all' && ind.phase !== filter.phase) return false;
    if (filter.category && filter.category !== 'all' && ind.category !== filter.category) return false;
    return true;
  });

  const recsByIndicator = new Map<string, MutabaahRecord[]>();
  for (const r of filteredRecords) {
    const arr = recsByIndicator.get(r.indicatorId) || [];
    arr.push(r);
    recsByIndicator.set(r.indicatorId, arr);
  }

  const scopedReflections = reflections.filter((ref) => {
    if (filter.semester && filter.semester !== 'all' && ref.semester !== filter.semester) return false;
    if (filter.phase && filter.phase !== 'all' && ref.phase !== filter.phase) return false;
    if (filter.classId && filter.classId !== 'all' && ref.classId !== filter.classId) return false;
    if (filter.studentId && filter.studentId !== 'all' && ref.studentId !== filter.studentId) return false;
    return true;
  });

  return scopedIndicators
    .map((indicator) => {
      const indRecs = (recsByIndicator.get(indicator.id) || []).sort((a, b) =>
        a.date.localeCompare(b.date)
      );
      let mandiriCount = 0;
      let bimbinganCount = 0;
      let belumCount = 0;
      let homeCount = 0;
      let schoolCount = 0;
      let verifiedLinkedCount = 0;
      const monthMap = new Map<string, IndicatorProgressionPoint>();
      const parentNotes: IndicatorNoteItem[] = [];
      const teacherNotes: IndicatorNoteItem[] = [];

      for (const r of indRecs) {
        if (r.achievementCode === 'M') mandiriCount += 1;
        else if (r.achievementCode === 'B') bimbinganCount += 1;
        else belumCount += 1;

        const isHome = isHomeObservationSource(r.observationSource);
        if (isHome) {
          homeCount += 1;
          for (const key of verifiedHomeKeys) {
            const [sId, wStart, wEnd] = key.split('|');
            if (sId === r.studentId && r.date >= wStart && r.date <= wEnd) {
              verifiedLinkedCount += 1;
              break;
            }
          }
        } else {
          schoolCount += 1;
        }

        const monthKey = r.date.slice(0, 7);
        const pt = monthMap.get(monthKey) || {
          period: monthKey,
          mandiri: 0,
          bimbingan: 0,
          belum: 0,
          total: 0,
        };
        pt.total += 1;
        if (r.achievementCode === 'M') pt.mandiri += 1;
        else if (r.achievementCode === 'B') pt.bimbingan += 1;
        else pt.belum += 1;
        monthMap.set(monthKey, pt);

        if (r.notes.trim()) {
          const item: IndicatorNoteItem = {
            date: r.date,
            studentName: r.studentName,
            sourceLabel: isHome ? 'Rumah' : 'Sekolah',
            location: r.location,
            code: r.achievementCode,
            note: r.notes.trim(),
          };
          if (isHome) parentNotes.push(item);
          else teacherNotes.push(item);
        }
      }

      const expectedSlots = Math.max(
        indRecs.length,
        Math.max(1, expectedStudentsCount) * Math.max(1, expectedWeeksCount)
      );
      const unmonitoredCount =
        expectedStudentsCount > 0 ? Math.max(0, expectedSlots - indRecs.length) : 0;

      let dataState: MutabaahDataAvailabilityState = 'belum_tersedia';
      if (verifiedLinkedCount > 0) dataState = 'sudah_diverifikasi';
      else if (indRecs.length > 0) dataState = 'telah_dipantau';
      else if (expectedStudentsCount > 0) dataState = 'belum_dipantau';

      const phaseRefs = scopedReflections.filter((ref) => ref.phase === indicator.phase);

      return {
        indicator,
        categoryLabel: MUTABAAH_CATEGORY_LABELS[indicator.category],
        observationCount: indRecs.length,
        mandiriCount,
        bimbinganCount,
        belumCount,
        unmonitoredCount,
        homeCount,
        schoolCount,
        verifiedLinkedCount,
        dataState,
        progression: Array.from(monthMap.values()).sort((a, b) => a.period.localeCompare(b.period)),
        parentNotes: parentNotes.slice(-15).reverse(),
        teacherNotes: teacherNotes.slice(-15).reverse(),
        relatedReflections: phaseRefs.slice(0, 10),
      };
    })
    .sort((a, b) => {
      if (a.indicator.phase !== b.indicator.phase) {
        return a.indicator.phase.localeCompare(b.indicator.phase);
      }
      if (a.indicator.category !== b.indicator.category) {
        return a.indicator.category.localeCompare(b.indicator.category);
      }
      return a.indicator.orderIndex - b.indicator.orderIndex;
    });
}

// ------------------------------------------------------------------
// Qualitative SKL Draft Recommendation (NEVER numeric, NEVER automatic final!)
// ------------------------------------------------------------------
export interface SklEvidenceRecommendation {
  recommendedCategory: MutabaahSklRecommendation;
  reason: string;
  evidenceSummary: string;
  monitoredCount: number;
  unmonitoredCount: number;
  homeMonitoredCount: number;
  schoolMonitoredCount: number;
  mandiriCount: number;
  bimbinganCount: number;
  belumCount: number;
  distinctDatesCount: number;
  reflectionCount: number;
  verifiedReportCount: number;
  hasBothContexts: boolean;
  trendNote: string;
}

export function computeSklRecommendation(params: {
  studentRecords: MutabaahRecord[];
  studentReports: MutabaahHomeReport[];
  studentReflections: MutabaahReflection[];
  activePhaseIndicatorsCount: number;
}): SklEvidenceRecommendation {
  const activeRecs = deduplicateActiveMutabaahRecords(params.studentRecords).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const homeRecs = activeRecs.filter((r) => isHomeObservationSource(r.observationSource));
  const schoolRecs = activeRecs.filter((r) => isSchoolObservationSource(r.observationSource));

  let mandiriCount = 0;
  let bimbinganCount = 0;
  let belumCount = 0;
  const distinctDates = new Set<string>();
  for (const r of activeRecs) {
    distinctDates.add(r.date);
    if (r.achievementCode === 'M') mandiriCount += 1;
    else if (r.achievementCode === 'B') bimbinganCount += 1;
    else belumCount += 1;
  }

  const verifiedReportCount = params.studentReports.filter(
    (r) => r.status === 'terverifikasi'
  ).length;
  const reflectionCount = params.studentReflections.length;
  const hasBothContexts = homeRecs.length > 0 && schoolRecs.length > 0;
  const expectedMinSlots = Math.max(activeRecs.length, params.activePhaseIndicatorsCount * 2);
  const unmonitoredCount = Math.max(0, expectedMinSlots - activeRecs.length);

  // Qualitative trend note comparing early half vs recent half (no numeric scoring!)
  let trendNote = 'Pengamatan masih terbatas untuk menilai arah perkembangan.';
  if (activeRecs.length >= 6) {
    const mid = Math.floor(activeRecs.length / 2);
    const earlyM = activeRecs.slice(0, mid).filter((r) => r.achievementCode === 'M').length;
    const lateM = activeRecs.slice(mid).filter((r) => r.achievementCode === 'M').length;
    const earlyBelum = activeRecs.slice(0, mid).filter((r) => r.achievementCode === 'BELUM').length;
    const lateBelum = activeRecs.slice(mid).filter((r) => r.achievementCode === 'BELUM').length;
    if (lateM > earlyM && lateBelum <= earlyBelum) {
      trendNote = 'Catatan kemandirian tampak meningkat pada periode pengamatan terbaru.';
    } else if (lateBelum > earlyBelum) {
      trendNote = 'Pada periode terbaru tampak beberapa catatan yang memerlukan penguatan ulang.';
    } else {
      trendNote = 'Pola pembiasaan tampak relatif stabil antar periode pengamatan.';
    }
  }

  const evidenceSummary =
    `Terpantau ${activeRecs.length} catatan (${distinctDates.size} hari): ` +
    `${homeRecs.length} rumah, ${schoolRecs.length} sekolah, ` +
    `${verifiedReportCount} laporan terverifikasi, ${reflectionCount} refleksi siswa. ` +
    `Rincian kualitatif: Mandiri=${mandiriCount}, Bimbingan=${bimbinganCount}, Belum Terlaksana=${belumCount}. ` +
    `${unmonitoredCount} slot pemantauan belum tercatat (bukan belum terlaksana).`;

  // Gate: do NOT draw a conclusion from insufficient data!
  if (
    activeRecs.length < MIN_RECORDS_FOR_ADEQUATE_DATA ||
    distinctDates.size < MIN_DISTINCT_DAYS_FOR_ADEQUATE_DATA
  ) {
    return {
      recommendedCategory: 'belum_memadai',
      reason:
        `Bukti pengamatan belum memadai (baru ${activeRecs.length} catatan pada ${distinctDates.size} hari). ` +
        'Lakukan pengamatan tambahan dari rumah dan sekolah sebelum menetapkan kategori SKL.',
      evidenceSummary,
      monitoredCount: activeRecs.length,
      unmonitoredCount,
      homeMonitoredCount: homeRecs.length,
      schoolMonitoredCount: schoolRecs.length,
      mandiriCount,
      bimbinganCount,
      belumCount,
      distinctDatesCount: distinctDates.size,
      reflectionCount,
      verifiedReportCount,
      hasBothContexts,
      trendNote,
    };
  }

  // Strictly qualitative multi-evidence heuristic (never a percentage formula, never auto-final!)
  const hasStrongMandiri = mandiriCount > bimbinganCount + belumCount;
  const hasLowBelum = belumCount === 0;
  const hasBalancedEvidence = hasBothContexts && (verifiedReportCount > 0 || reflectionCount > 0);
  const hasConsistentPractice = mandiriCount + bimbinganCount >= belumCount * 3;
  const mostlyBelum = belumCount > mandiriCount + bimbinganCount;

  let recommendedCategory: MutabaahSklRecommendation;
  let reason: string;

  if (hasStrongMandiri && hasLowBelum && hasBalancedEvidence && distinctDates.size >= 4) {
    recommendedCategory = 'SB';
    reason =
      'Rekomendasi awal SB (Sangat Berkembang): catatan kemandirian dominan tanpa catatan belum terlaksana, didukung bukti rumah dan sekolah serta refleksi/verifikasi. Guru tetap wajib meninjau konteks sebelum menetapkan.';
  } else if (hasConsistentPractice && mandiriCount >= bimbinganCount) {
    recommendedCategory = 'C';
    reason =
      'Rekomendasi awal C (Cakap): pembiasaan terlaksana cukup konsisten dengan kemandirian yang mulai kuat, meski sebagian aspek masih memerlukan pengingat ringan atau kelengkapan bukti tambahan.';
  } else if (!mostlyBelum) {
    recommendedCategory = 'B';
    reason =
      'Rekomendasi awal B (Berkembang): pembiasaan sedang dibangun dengan dukungan bimbingan rutin di rumah maupun sekolah. Perlu penguatan konsistensi dan pengamatan berkelanjutan.';
  } else {
    recommendedCategory = 'BM';
    reason =
      'Rekomendasi awal BM (Baru Memulai): sebagian besar catatan yang terpantau masih belum terlaksana sehingga peserta didik membutuhkan pendampingan bertahap, hangat, dan komunikasi erat dengan orang tua.';
  }

  return {
    recommendedCategory,
    reason,
    evidenceSummary,
    monitoredCount: activeRecs.length,
    unmonitoredCount,
    homeMonitoredCount: homeRecs.length,
    schoolMonitoredCount: schoolRecs.length,
    mandiriCount,
    bimbinganCount,
    belumCount,
    distinctDatesCount: distinctDates.size,
    reflectionCount,
    verifiedReportCount,
    hasBothContexts,
    trendNote,
  };
}

// ------------------------------------------------------------------
// Class-level Qualitative Summary (NO rankings!)
// ------------------------------------------------------------------
export interface ClassAnalysisSummary {
  classRoom: ClassRoom;
  studentCount: number;
  studentsWithHomeReports: number;
  studentsWithSchoolRecords: number;
  studentsWithoutAnyData: number;
  verifiedReportsCount: number;
  unverifiedReportsCount: number;
  developingIndicators: Array<{ indicatorId: string; label: string; categoryLabel: string; count: number }>;
  needsReinforcementIndicators: Array<{ indicatorId: string; label: string; categoryLabel: string; count: number }>;
  sharedCoachingNeed: string;
  parentCommunicationNeed: string;
}

export function computeClassSummaries(params: {
  classes: ClassRoom[];
  students: Student[];
  indicators: MutabaahIndicator[];
  records: MutabaahRecord[];
  homeReports: MutabaahHomeReport[];
  filter?: Partial<MutabaahAnalysisFilter>;
}): ClassAnalysisSummary[] {
  const { classes, students, indicators, records, homeReports, filter } = params;
  const activeRecords = filterActiveRecordsForAnalysis(records, filter || {});
  const indById = new Map(indicators.map((i) => [i.id, i]));

  return classes
    .filter((cls) => {
      if (!cls.isActive) return false;
      if (filter?.phase && filter.phase !== 'all' && cls.phase !== filter.phase) return false;
      if (filter?.classId && filter.classId !== 'all' && cls.id !== filter.classId) return false;
      return true;
    })
    .sort((a, b) => (a.grade !== b.grade ? a.grade - b.grade : a.name.localeCompare(b.name, 'id')))
    .map((cls) => {
      const clsStudents = students.filter(
        (s) => s.status === 'active' && s.currentClassId === cls.id
      );
      const stuIds = new Set(clsStudents.map((s) => s.id));
      const clsRecords = activeRecords.filter((r) => stuIds.has(r.studentId));
      const clsReports = homeReports.filter(
        (rep) =>
          stuIds.has(rep.studentId) &&
          (!filter?.semester || filter.semester === 'all' || rep.semester === filter.semester)
      );

      const studentsWithHome = new Set(
        clsReports.filter((r) => r.status !== 'draft').map((r) => r.studentId)
      );
      clsRecords
        .filter((r) => isHomeObservationSource(r.observationSource))
        .forEach((r) => studentsWithHome.add(r.studentId));

      const studentsWithSchool = new Set(
        clsRecords
          .filter((r) => isSchoolObservationSource(r.observationSource))
          .map((r) => r.studentId)
      );
      const studentsWithAny = new Set([...studentsWithHome, ...studentsWithSchool]);

      const indicatorTallies = new Map<
        string,
        { label: string; categoryLabel: string; m: number; b: number; belum: number }
      >();
      for (const r of clsRecords) {
        const ind = indById.get(r.indicatorId);
        const existing = indicatorTallies.get(r.indicatorId) || {
          label: r.indicatorLabel,
          categoryLabel: MUTABAAH_CATEGORY_LABELS[ind?.category || r.indicatorCategory],
          m: 0,
          b: 0,
          belum: 0,
        };
        if (r.achievementCode === 'M') existing.m += 1;
        else if (r.achievementCode === 'B') existing.b += 1;
        else existing.belum += 1;
        indicatorTallies.set(r.indicatorId, existing);
      }

      const developingIndicators: ClassAnalysisSummary['developingIndicators'] = [];
      const needsReinforcementIndicators: ClassAnalysisSummary['needsReinforcementIndicators'] = [];

      for (const [indicatorId, t] of indicatorTallies.entries()) {
        const total = t.m + t.b + t.belum;
        if (total < 2) continue;
        if (t.m >= t.b + t.belum && t.belum === 0) {
          developingIndicators.push({
            indicatorId,
            label: t.label,
            categoryLabel: t.categoryLabel,
            count: total,
          });
        } else if (t.b + t.belum > t.m) {
          needsReinforcementIndicators.push({
            indicatorId,
            label: t.label,
            categoryLabel: t.categoryLabel,
            count: total,
          });
        }
      }

      const missingHomeCount = Math.max(0, clsStudents.length - studentsWithHome.size);
      const sharedCoachingNeed =
        needsReinforcementIndicators.length > 0
          ? `Fokus penguatan bersama pada: ${needsReinforcementIndicators
              .slice(0, 3)
              .map((i) => i.label)
              .join(', ')}.`
          : clsRecords.length === 0
          ? 'Belum tersedia catatan pengamatan cukup untuk memetakan pembinaan bersama.'
          : 'Pembiasaan kelas berjalan baik; pertahankan kegiatan teladan dan refleksi rutin.';

      const parentCommunicationNeed =
        clsStudents.length === 0
          ? 'Belum ada peserta didik aktif pada kelas ini.'
          : missingHomeCount > 0
          ? `${missingHomeCount} peserta didik belum memiliki laporan rumah pada periode ini. Lakukan komunikasi suportif terkait penggunaan kartu cetak atau jadwal pengumpulan.`
          : 'Seluruh peserta didik aktif telah memiliki catatan monitoring rumah pada periode ini.';

      return {
        classRoom: cls,
        studentCount: clsStudents.length,
        studentsWithHomeReports: studentsWithHome.size,
        studentsWithSchoolRecords: studentsWithSchool.size,
        studentsWithoutAnyData: Math.max(0, clsStudents.length - studentsWithAny.size),
        verifiedReportsCount: clsReports.filter((r) => r.status === 'terverifikasi').length,
        unverifiedReportsCount: clsReports.filter((r) => r.status === 'masuk').length,
        developingIndicators: developingIndicators.slice(0, 5),
        needsReinforcementIndicators: needsReinforcementIndicators.slice(0, 5),
        sharedCoachingNeed,
        parentCommunicationNeed,
      };
    });
}

// ------------------------------------------------------------------
// Longitudinal History Builder (Kelas 1–6 across Academic Years)
// ------------------------------------------------------------------
export interface LongitudinalYearEntry {
  academicYearId: string;
  academicYearName: string;
  isHistorical: boolean;
  grade: number | null;
  phase: CurriculumPhase | null;
  className: string;
  enrollmentStatus: string;
  recordCount: number;
  homeCount: number;
  schoolCount: number;
  mandiriCount: number;
  bimbinganCount: number;
  belumCount: number;
  reflectionCount: number;
  portfolioCount: number;
  followUpCount: number;
  indicatorsUsed: string[];
  sklBySemester: Partial<Record<SemesterType, MutabaahSklAssessment>>;
  records: MutabaahRecord[];
  homeReports: MutabaahHomeReport[];
  reflections: MutabaahReflection[];
  portfolioItems: MutabaahPortfolioItem[];
  followUps: MutabaahFollowUp[];
}

export function buildLongitudinalStudentHistory(params: {
  studentId: string;
  currentAcademicYearId: string;
  academicYears: AcademicYear[];
  enrollments: Enrollment[];
  records: MutabaahRecord[];
  homeReports: MutabaahHomeReport[];
  reflections: MutabaahReflection[];
  sklAssessments: MutabaahSklAssessment[];
  followUps: MutabaahFollowUp[];
  portfolioItems: MutabaahPortfolioItem[];
}): { entries: LongitudinalYearEntry[]; phaseChangedWarning: boolean } {
  const {
    studentId,
    currentAcademicYearId,
    academicYears,
    enrollments,
    records,
    homeReports,
    reflections,
    sklAssessments,
    followUps,
    portfolioItems,
  } = params;

  const yearById = new Map(academicYears.map((y) => [y.id, y]));
  const yearIds = new Set<string>();
  enrollments.filter((e) => e.studentId === studentId).forEach((e) => yearIds.add(e.academicYearId));
  records.filter((r) => r.studentId === studentId && !r.isDeleted).forEach((r) => yearIds.add(r.academicYearId));
  homeReports.filter((r) => r.studentId === studentId).forEach((r) => yearIds.add(r.academicYearId));
  reflections.filter((r) => r.studentId === studentId).forEach((r) => yearIds.add(r.academicYearId));
  sklAssessments.filter((r) => r.studentId === studentId).forEach((r) => yearIds.add(r.academicYearId));
  followUps.filter((r) => r.studentId === studentId).forEach((r) => yearIds.add(r.academicYearId));
  portfolioItems.filter((r) => r.studentId === studentId && !r.isArchived).forEach((r) => yearIds.add(r.academicYearId));

  const activeRecords = deduplicateActiveMutabaahRecords(records).filter(
    (r) => r.studentId === studentId
  );

  const entries: LongitudinalYearEntry[] = Array.from(yearIds).map((yId) => {
    const yearObj = yearById.get(yId);
    const enr = enrollments.find((e) => e.studentId === studentId && e.academicYearId === yId);
    const yRecs = activeRecords.filter((r) => r.academicYearId === yId);
    const yReps = homeReports.filter((r) => r.studentId === studentId && r.academicYearId === yId);
    const yRefs = reflections.filter((r) => r.studentId === studentId && r.academicYearId === yId);
    const yPorts = portfolioItems.filter(
      (r) => r.studentId === studentId && r.academicYearId === yId && !r.isArchived
    );
    const yFollowUps = followUps.filter(
      (r) => r.studentId === studentId && r.academicYearId === yId
    );
    const ySkls = sklAssessments.filter(
      (r) => r.studentId === studentId && r.academicYearId === yId
    );

    const sklBySemester: Partial<Record<SemesterType, MutabaahSklAssessment>> = {};
    for (const s of ySkls) {
      sklBySemester[s.semester] = s;
    }

    const grade = enr?.grade ?? yRecs[0]?.grade ?? yReps[0]?.grade ?? yPorts[0]?.grade ?? null;
    const phase: CurriculumPhase | null =
      yRecs[0]?.phase ??
      yReps[0]?.phase ??
      yPorts[0]?.phase ??
      (grade !== null ? (grade <= 2 ? 'A' : grade <= 4 ? 'B' : 'C') : null);

    const indicatorsUsed = Array.from(new Set(yRecs.map((r) => r.indicatorLabel)));
    const isHistorical = yId !== currentAcademicYearId || yearObj?.status === 'archived';

    return {
      academicYearId: yId,
      academicYearName: yearObj?.name || enr?.academicYearName || yId,
      isHistorical,
      grade,
      phase,
      className: enr?.className || yRecs[0]?.className || yReps[0]?.className || '-',
      enrollmentStatus: enr?.status || '-',
      recordCount: yRecs.length,
      homeCount: yRecs.filter((r) => isHomeObservationSource(r.observationSource)).length,
      schoolCount: yRecs.filter((r) => isSchoolObservationSource(r.observationSource)).length,
      mandiriCount: yRecs.filter((r) => r.achievementCode === 'M').length,
      bimbinganCount: yRecs.filter((r) => r.achievementCode === 'B').length,
      belumCount: yRecs.filter((r) => r.achievementCode === 'BELUM').length,
      reflectionCount: yRefs.length,
      portfolioCount: yPorts.length,
      followUpCount: yFollowUps.length,
      indicatorsUsed,
      sklBySemester,
      records: yRecs,
      homeReports: yReps,
      reflections: yRefs,
      portfolioItems: yPorts,
      followUps: yFollowUps,
    };
  });

  entries.sort((a, b) => a.academicYearName.localeCompare(b.academicYearName, 'id'));
  const distinctPhases = new Set(entries.map((e) => e.phase).filter(Boolean));
  return { entries, phaseChangedWarning: distinctPhases.size > 1 };
}

// ------------------------------------------------------------------
// Safe Form Validators
// ------------------------------------------------------------------
export function isValidOptionalHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  return /^https?:\/\/.+/i.test(trimmed);
}

export function validateReflectionInput(input: {
  studentId: string;
  weekStart: string;
  goodHabit: string;
  needsImprovement: string;
  nextWeekStep: string;
  teacherNote: string;
}): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (!input.studentId.trim()) errors.studentId = 'Pilih peserta didik terlebih dahulu.';
  if (!isValidCalendarDate(input.weekStart)) errors.weekStart = 'Tanggal awal pekan tidak valid.';
  if (
    !input.goodHabit.trim() &&
    !input.needsImprovement.trim() &&
    !input.nextWeekStep.trim()
  ) {
    errors.content = 'Isi minimal satu kolom refleksi peserta didik.';
  }
  if (input.goodHabit.length > 500) errors.goodHabit = 'Maksimal 500 karakter.';
  if (input.needsImprovement.length > 500) errors.needsImprovement = 'Maksimal 500 karakter.';
  if (input.nextWeekStep.length > 500) errors.nextWeekStep = 'Maksimal 500 karakter.';
  if (input.teacherNote.length > 500) errors.teacherNote = 'Maksimal 500 karakter.';
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateSklDecisionInput(input: {
  studentId: string;
  finalCategory: MutabaahSklCategory;
  teacherRationale: string;
}): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (!input.studentId.trim()) errors.studentId = 'Pilih peserta didik.';
  if (!['SB', 'C', 'B', 'BM'].includes(input.finalCategory)) {
    errors.finalCategory = 'Pilih kategori SB, C, B, atau BM.';
  }
  if (input.teacherRationale.trim().length < 5) {
    errors.teacherRationale = 'Tuliskan pertimbangan profesional guru (minimal 5 karakter).';
  }
  if (input.teacherRationale.length > 800) {
    errors.teacherRationale = 'Pertimbangan maksimal 800 karakter.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateFollowUpInput(input: {
  studentId: string;
  finding: string;
  coachingPlan: string;
  targetDate: string;
  evaluationDate: string;
}): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (!input.studentId.trim()) errors.studentId = 'Pilih peserta didik.';
  if (input.finding.trim().length < 3 || input.finding.length > 500) {
    errors.finding = 'Uraian kebutuhan/temuan wajib diisi (3–500 karakter).';
  }
  if (input.coachingPlan.trim().length < 3 || input.coachingPlan.length > 600) {
    errors.coachingPlan = 'Rencana pembinaan wajib diisi (3–600 karakter).';
  }
  if (input.targetDate && !isValidCalendarDate(input.targetDate)) {
    errors.targetDate = 'Tanggal target tidak valid.';
  }
  if (input.evaluationDate && !isValidCalendarDate(input.evaluationDate)) {
    errors.evaluationDate = 'Tanggal evaluasi tidak valid.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validatePortfolioItemInput(input: {
  studentId: string;
  title: string;
  date: string;
  source: string;
  summary: string;
  evidenceUrl: string;
}): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (!input.studentId.trim()) errors.studentId = 'Pilih peserta didik.';
  if (input.title.trim().length < 3 || input.title.length > 160) {
    errors.title = 'Judul item portofolio wajib diisi (3–160 karakter).';
  }
  if (!isValidCalendarDate(input.date)) errors.date = 'Tanggal bukti tidak valid.';
  if (input.source.trim().length < 2 || input.source.length > 80) {
    errors.source = 'Sumber data wajib diisi (2–80 karakter).';
  }
  if (input.summary.length > 800) errors.summary = 'Ringkasan maksimal 800 karakter.';
  if (!isValidOptionalHttpUrl(input.evidenceUrl)) {
    errors.evidenceUrl = 'Tautan bukti harus berupa URL http:// atau https:// yang valid (maks. 500 karakter).';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}
