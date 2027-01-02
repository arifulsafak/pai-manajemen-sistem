export type UserRole = 'admin' | 'guru';
export type SemesterType = 'ganjil' | 'genap';
export type AcademicYearStatus = 'active' | 'inactive' | 'archived';
export type AdminTaskCategory =
  | 'kurikulum'
  | 'jurnal'
  | 'asesmen'
  | 'tahfidz'
  | 'administrasi';
export type AdminTaskStatus = 'pending' | 'completed';
export type SyncItemStatus = 'pending' | 'synced' | 'failed' | 'conflict';

export interface FirestoreTimestampLike {
  toDate?: () => Date;
  seconds?: number;
  nanoseconds?: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  schoolId: string;
  isActive: boolean;
  nip?: string;
  photoURL?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
}

export interface School {
  schoolId: string;
  name: string;
  npsn: string;
  educationLevel: string;
  address: string;
  headmasterName: string;
  headmasterNip?: string;
  paiTeacherName: string;
  paiTeacherNip?: string;
  activeAcademicYearId?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface AcademicYear {
  id: string;
  schoolId: string;
  name: string;
  startDate: string;
  endDate: string;
  activeSemester: SemesterType;
  curriculumType: string;
  status: AcademicYearStatus;
  isActive: boolean;
  notes?: string;
  clientTxId?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface AdminTask {
  id: string;
  schoolId: string;
  academicYearId: string;
  title: string;
  category: AdminTaskCategory;
  dueDate: string;
  status: AdminTaskStatus;
  notes?: string;
  clientTxId?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface AuditLog {
  id: string;
  schoolId: string;
  academicYearId?: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
}

export interface OfflineQueueItem {
  clientTxId: string;
  entityType: 'academicYear' | 'adminTask' | 'school' | 'tahfidzRecord' | 'attendanceSession' | 'attitudeObservation' | 'mutabaahRecord';
  operation: 'create' | 'update' | 'delete';
  schoolId: string;
  documentId: string;
  payload: Record<string, unknown>;
  baseUpdatedAtMs?: number;
  remoteUpdatedAtMs?: number;
  status: SyncItemStatus;
  errorMessage?: string;
  createdAtIso: string;
  retries: number;
}

export type AppRoute =
  | 'dashboard'
  | 'academic-years'
  | 'settings-school'
  | 'settings-users'
  | 'sync-queue'
  | 'audit-logs'
  | 'students'
  | 'curriculum'
  | 'planning'
  | 'attendance'
  | 'journals'
  | 'assessments'
  | 'gradebook'
  | 'analysis'
  | 'attitude'
  | 'tahfidz'
  | 'mutabaah'
  | 'administration'
  | 'reports'
  | 'integrated-reports';

export interface AcademicYearFormInput {
  name: string;
  startDate: string;
  endDate: string;
  activeSemester: SemesterType;
  curriculumType: string;
  status: AcademicYearStatus;
  notes: string;
}

export interface SchoolFormInput {
  name: string;
  npsn: string;
  educationLevel: string;
  address: string;
  headmasterName: string;
  headmasterNip: string;
  paiTeacherName: string;
  paiTeacherNip: string;
}

export interface AdminTaskFormInput {
  title: string;
  category: AdminTaskCategory;
  dueDate: string;
  notes: string;
}

// ------------------------------------------------------------------
// Stage 2 — Manajemen Peserta Didik & Enrollment
// ------------------------------------------------------------------
export type StudentGender = 'L' | 'P';
export type StudentStatus = 'active' | 'inactive' | 'graduated' | 'transferred';
export type EnrollmentStatus =
  | 'active'
  | 'promoted'
  | 'retained'
  | 'graduated'
  | 'transferred'
  | 'inactive';
export type CurriculumPhase = 'A' | 'B' | 'C';

export interface ClassRoom {
  id: string;
  schoolId: string;
  grade: number;
  name: string;
  phase: CurriculumPhase;
  homeroomTeacher?: string;
  capacity?: number;
  isActive: boolean;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface ClassFormInput {
  grade: number;
  name: string;
  homeroomTeacher: string;
  capacity: number;
  isActive: boolean;
}

export interface Student {
  id: string;
  schoolId: string;
  fullName: string;
  nis: string;
  nisn: string;
  gender: StudentGender;
  birthPlace: string;
  birthDate: string;
  currentClassId: string;
  currentGrade: number;
  isActive: boolean;
  status: StudentStatus;
  guardianName?: string;
  photoURL?: string;
  notes?: string;
  clientTxId?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface StudentFormInput {
  fullName: string;
  nis: string;
  nisn: string;
  gender: StudentGender;
  birthPlace: string;
  birthDate: string;
  currentClassId: string;
  status: StudentStatus;
  guardianName: string;
  photoURL?: string;
  notes: string;
}

export interface Enrollment {
  id: string;
  schoolId: string;
  studentId: string;
  academicYearId: string;
  academicYearName: string;
  classId: string;
  className: string;
  grade: number;
  status: EnrollmentStatus;
  enrolledAt: string;
  notes?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface ImportPreviewRow {
  rowNumber: number;
  fullName: string;
  nis: string;
  nisn: string;
  gender: StudentGender | '';
  birthPlace: string;
  birthDate: string;
  className: string;
  matchedClassId: string;
  matchedGrade: number;
  guardianName: string;
  notes: string;
  valid: boolean;
  errors: string[];
  warnings: string[];
}

// ------------------------------------------------------------------
// Stage 3 — Modul Kurikulum PAI (CP, TP, ATP, Materi, Prota, Prosem)
// ------------------------------------------------------------------
export type PlanType = 'prota' | 'prosem';

export interface CurriculumItem {
  id: string;
  schoolId: string;
  academicYearId: string;
  phase: CurriculumPhase;
  element: string;
  code: string;
  cpText: string;
  sourceDocument: string;
  sourceUrl?: string;
  notes?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface CurriculumItemFormInput {
  phase: CurriculumPhase;
  element: string;
  code: string;
  cpText: string;
  sourceDocument: string;
  sourceUrl: string;
  notes: string;
}

export interface LearningObjective {
  id: string;
  schoolId: string;
  academicYearId: string;
  curriculumItemId: string;
  phase: CurriculumPhase;
  grade: number;
  element: string;
  code: string;
  description: string;
  atpOrder: number;
  semester: SemesterType;
  jpAllocation: number;
  sourceReference?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface LearningObjectiveFormInput {
  curriculumItemId: string;
  grade: number;
  code: string;
  description: string;
  atpOrder: number;
  semester: SemesterType;
  jpAllocation: number;
  sourceReference: string;
}

export interface MaterialItem {
  id: string;
  schoolId: string;
  academicYearId: string;
  learningObjectiveId: string;
  phase: CurriculumPhase;
  grade: number;
  semester: SemesterType;
  title: string;
  summary: string;
  jpAllocation: number;
  resourceRef?: string;
  resourceUrl?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface MaterialFormInput {
  learningObjectiveId: string;
  title: string;
  summary: string;
  jpAllocation: number;
  resourceRef: string;
  resourceUrl: string;
}

export interface LearningPlan {
  id: string;
  schoolId: string;
  academicYearId: string;
  planType: PlanType;
  grade: number;
  phase: CurriculumPhase;
  semester: SemesterType;
  learningObjectiveId: string;
  materialTitle: string;
  jpAllocation: number;
  month: string;
  weekRange: string;
  notes?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface LearningPlanFormInput {
  planType: PlanType;
  learningObjectiveId: string;
  materialTitle: string;
  jpAllocation: number;
  month: string;
  weekRange: string;
  notes: string;
}

// ------------------------------------------------------------------
// Stage 4 — Modul Perencanaan Pembelajaran PAI
// ------------------------------------------------------------------
export type AcademicEventCategory =
  | 'efektif'
  | 'asesmen'
  | 'libur'
  | 'kegiatan'
  | 'keagamaan'
  | 'rapor';

export type LessonModuleStatus = 'draft' | 'ready' | 'archived';

export interface AcademicEvent {
  id: string;
  schoolId: string;
  academicYearId: string;
  title: string;
  category: AcademicEventCategory;
  semester: SemesterType;
  startDate: string;
  endDate: string;
  affectsTeaching: boolean;
  notes?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface AcademicEventFormInput {
  title: string;
  category: AcademicEventCategory;
  semester: SemesterType;
  startDate: string;
  endDate: string;
  affectsTeaching: boolean;
  notes: string;
}

export interface TeachingSchedule {
  id: string;
  schoolId: string;
  academicYearId: string;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  semester: SemesterType;
  dayOfWeek: number; // 1 = Senin .. 6 = Sabtu
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  jpCount: number;
  room?: string;
  notes?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface TeachingScheduleFormInput {
  classId: string;
  semester: SemesterType;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  jpCount: number;
  room: string;
  notes: string;
}

export interface LessonModule {
  id: string;
  schoolId: string;
  academicYearId: string;
  title: string;
  code: string;
  curriculumItemId: string;
  learningObjectiveId: string;
  materialId?: string;
  classId?: string;
  grade: number;
  phase: CurriculumPhase;
  semester: SemesterType;
  jpAllocation: number;
  meetingCount: number;
  status: LessonModuleStatus;
  learningGoal: string;
  materialSummary: string;
  prerequisites: string;
  mediaResources: string;
  openingActivity: string;
  coreActivity: string;
  closingActivity: string;
  assessmentPlan: string;
  differentiation: string;
  reflection: string;
  deepLearning: string;
  loveCurriculumThemes: string[];
  loveCurriculumNotes: string;
  sourceDocument: string;
  sourceUrl?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface LessonModuleFormInput {
  title: string;
  code: string;
  curriculumItemId: string;
  learningObjectiveId: string;
  materialId: string;
  classId: string;
  jpAllocation: number;
  meetingCount: number;
  status: LessonModuleStatus;
  learningGoal: string;
  materialSummary: string;
  prerequisites: string;
  mediaResources: string;
  openingActivity: string;
  coreActivity: string;
  closingActivity: string;
  assessmentPlan: string;
  differentiation: string;
  reflection: string;
  deepLearning: string;
  loveCurriculumThemes: string[];
  loveCurriculumNotes: string;
  sourceDocument: string;
  sourceUrl: string;
}

// ------------------------------------------------------------------
// Stage 5 — Jurnal Mengajar & Kehadiran
// ------------------------------------------------------------------
export type AttendanceCode = 'H' | 'S' | 'I' | 'A';

export interface AttendanceSummary {
  hadir: number;
  sakit: number;
  izin: number;
  alpha: number;
  total: number;
}

export interface TeachingJournal {
  id: string;
  schoolId: string;
  academicYearId: string;
  date: string;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  semester: SemesterType;
  jpCount: number;
  learningObjectiveId: string;
  lessonModuleId?: string;
  materialTitle: string;
  method: string;
  activities: string;
  reflection: string;
  followUp: string;
  attendanceSummary: AttendanceSummary;
  attendanceRecords: Record<string, AttendanceCode>;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface TeachingJournalFormInput {
  date: string;
  classId: string;
  semester: SemesterType;
  jpCount: number;
  learningObjectiveId: string;
  lessonModuleId: string;
  materialTitle: string;
  method: string;
  activities: string;
  reflection: string;
  followUp: string;
  attendanceRecords: Record<string, AttendanceCode>;
}

// ------------------------------------------------------------------
// Modul Absensi Peserta Didik (Terintegrasi Kelas & Siswa)
// ------------------------------------------------------------------
export interface AttendanceSession {
  id: string;
  schoolId: string;
  academicYearId: string;
  date: string;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  semester: SemesterType;
  sessionLabel?: string;
  records: Record<string, AttendanceCode>;
  studentNotes: Record<string, string>;
  summary: AttendanceSummary;
  notes?: string;
  recordedByName: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface AttendanceSessionFormInput {
  date: string;
  classId: string;
  semester: SemesterType;
  sessionLabel: string;
  records: Record<string, AttendanceCode>;
  studentNotes: Record<string, string>;
  notes: string;
}

// ------------------------------------------------------------------
// Modul Penilaian Sikap Spiritual (KI-1) dan Sosial (KI-2)
// ------------------------------------------------------------------
export type AttitudeAspectType = 'spiritual' | 'social';

export type AttitudeAspectCode =
  | 'ketaatan_beribadah'
  | 'berperilaku_syukur'
  | 'berdoa'
  | 'toleransi'
  | 'jujur'
  | 'disiplin'
  | 'tanggung_jawab'
  | 'santun'
  | 'peduli'
  | 'percaya_diri';

export type AttitudeObservationType =
  | 'observasi_langsung'
  | 'pembiasaan'
  | 'pembelajaran'
  | 'kelompok'
  | 'keagamaan'
  | 'refleksi_diri';

export type AttitudeScoreValue = 1 | 2 | 3 | 4;
export type AttitudeObservationStatus = 'scored' | 'btd';
export type AttitudePeriodScope = 'ganjil' | 'genap' | 'tahunan';

export type AttitudeCategoryKey =
  | 'membudaya'
  | 'berkembang'
  | 'mulai_berkembang'
  | 'perlu_bimbingan'
  | 'btd';

export interface AttitudeIndicator {
  id: string;
  schoolId: string;
  academicYearId: string;
  aspectType: AttitudeAspectType;
  aspectCode: AttitudeAspectCode;
  text: string;
  isDefault: boolean;
  isActive: boolean;
  orderIndex: number;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface AttitudeIndicatorFormInput {
  aspectType: AttitudeAspectType;
  aspectCode: AttitudeAspectCode;
  text: string;
  isActive: boolean;
}

export interface AttitudeRevisionEntry {
  updatedAtIso: string;
  actorUid: string;
  actorName: string;
  previousScore: number | null;
  previousStatus: AttitudeObservationStatus;
  reason: string;
}

export interface AttitudeObservation {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  className: string;
  grade: number;
  studentId: string;
  studentName: string;
  teacherId: string;
  aspectType: AttitudeAspectType;
  aspectCode: AttitudeAspectCode;
  indicatorId: string;
  indicatorText: string;
  observationDate: string;
  observationType: AttitudeObservationType;
  context: string;
  factualEvidence: string;
  score: AttitudeScoreValue | null;
  status: AttitudeObservationStatus;
  observerId: string;
  observerName: string;
  revisionCount: number;
  lastChangeReason: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface AttitudeObservationFormInput {
  semester: SemesterType;
  classId: string;
  studentId: string;
  aspectType: AttitudeAspectType;
  aspectCode: AttitudeAspectCode;
  indicatorId: string;
  observationDate: string;
  observationType: AttitudeObservationType;
  context: string;
  factualEvidence: string;
  score: AttitudeScoreValue | null;
  status: AttitudeObservationStatus;
  changeReason?: string;
}

export interface AttitudeAssessmentLock {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  className: string;
  teacherId: string;
  isLocked: boolean;
  lockedAtIso?: string;
  lockedByName?: string;
  periodLabel?: string;
  unlockReason?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface AttitudeDescription {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: AttitudePeriodScope;
  classId: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  spiritualText: string;
  socialText: string;
  combinedText: string;
  isApproved: boolean;
  approvedByName?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface AttitudeDescriptionFormInput {
  semester: AttitudePeriodScope;
  classId: string;
  studentId: string;
  spiritualText: string;
  socialText: string;
  combinedText: string;
  isApproved: boolean;
}

// ------------------------------------------------------------------
// Stage 6 — Asesmen, Bank Soal, Rubrik, Nilai & Analisis TP
// ------------------------------------------------------------------
export type AssessmentType =
  | 'diagnostik'
  | 'formatif'
  | 'sumatif'
  | 'praktik'
  | 'proyek'
  | 'observasi'
  | 'portofolio';

export type QuestionType = 'pg' | 'isian' | 'uraian' | 'praktik' | 'proyek' | 'lisan';
export type CognitiveLevel = 'C1' | 'C2' | 'C3' | 'C4' | 'C5' | 'C6';
export type DifficultyLevel = 'mudah' | 'sedang' | 'sukar';
export type ScoreStatus = 'tuntas' | 'belum_tuntas' | 'pengayaan';
export type ScoreChangeType = 'input' | 'koreksi' | 'remedial' | 'pengayaan';

export interface RubricCriterion {
  id: string;
  criterion: string;
  maxPoints: number;
  descriptor: string;
}

export interface QuestionBankItem {
  id: string;
  schoolId: string;
  academicYearId: string;
  learningObjectiveId: string;
  grade: number;
  phase: CurriculumPhase;
  semester: SemesterType;
  element: string;
  questionType: QuestionType;
  cognitiveLevel: CognitiveLevel;
  difficulty: DifficultyLevel;
  indicator: string;
  prompt: string;
  options: string[];
  answerKey: string;
  maxScore: number;
  sourceReference?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface QuestionBankFormInput {
  learningObjectiveId: string;
  questionType: QuestionType;
  cognitiveLevel: CognitiveLevel;
  difficulty: DifficultyLevel;
  indicator: string;
  prompt: string;
  options: string[];
  answerKey: string;
  maxScore: number;
  sourceReference: string;
}

export interface Assessment {
  id: string;
  schoolId: string;
  academicYearId: string;
  title: string;
  type: AssessmentType;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  semester: SemesterType;
  learningObjectiveId: string;
  date: string;
  maxScore: number;
  kktpScore: number;
  weight: number;
  description: string;
  rubricCriteria: RubricCriterion[];
  questionIds: string[];
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface AssessmentFormInput {
  title: string;
  type: AssessmentType;
  classId: string;
  semester: SemesterType;
  learningObjectiveId: string;
  date: string;
  maxScore: number;
  kktpScore: number;
  weight: number;
  description: string;
  rubricCriteria: RubricCriterion[];
  questionIds: string[];
}

export interface Score {
  id: string;
  schoolId: string;
  academicYearId: string;
  assessmentId: string;
  studentId: string;
  studentName: string;
  classId: string;
  grade: number;
  semester: SemesterType;
  learningObjectiveId: string;
  rawScore: number;
  hasRemedial: boolean;
  remedialScore: number;
  finalScore: number;
  status: ScoreStatus;
  remedialNote: string;
  enrichmentNote: string;
  feedback: string;
  revisionCount: number;
  lastChangeReason: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface ScoreHistory {
  id: string;
  schoolId: string;
  academicYearId: string;
  scoreId: string;
  assessmentId: string;
  studentId: string;
  studentName: string;
  previousScore: number;
  newScore: number;
  previousStatus: string;
  newStatus: string;
  changeType: ScoreChangeType;
  reason: string;
  actorUid: string;
  actorName: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
}

export interface BulkScoreEntry {
  studentId: string;
  studentName: string;
  rawScore: number;
  hasRemedial: boolean;
  remedialScore: number;
  remedialNote: string;
  enrichmentNote: string;
  feedback: string;
  reason: string;
}

// ------------------------------------------------------------------
// Stage 7 — Integrasi Jurnal Tahfidz Digital
// ------------------------------------------------------------------
export type TahfidzEntryType = 'setoran' | 'murajaah';
export type TahfidzTargetScope = 'class' | 'student';
export type TahfidzPredicate =
  | 'mumtaz'
  | 'jayyid_jiddan'
  | 'jayyid'
  | 'maqbul'
  | 'perlu_bimbingan';
export type TahfidzStatus = 'lulus' | 'ulang';
export type RevelationPlace = 'Makkiyah' | 'Madaniyah';

export type TahfidzTargetKind =
  | 'reguler'
  | 'penyesuaian'
  | 'tambahan'
  | 'lanjutan'
  | 'penguatan'
  | 'murajaah';

export type TahfidzTargetStatus =
  | 'belum_dimulai'
  | 'sedang_dipelajari'
  | 'siap_disetorkan'
  | 'menunggu_pemeriksaan'
  | 'terverifikasi'
  | 'perlu_penguatan';

export type TahfidzStageStatus =
  | 'sedang_menghafal'
  | 'menunggu_verifikasi'
  | 'terverifikasi'
  | 'perlu_penguatan';

export type TahfidzPracticeStatus = 'sedang_dipelajari' | 'siap_disetorkan';

export interface TahfidzProgramSegment {
  surahNumber: number;
  startVerse: number;
  endVerse: number;
}

export interface TahfidzProgram {
  id: string;
  schoolId: string;
  name: string;
  shortLabel: string;
  juzNumber: number | null; // null for custom development programs
  orderIndex: number;
  stageLabel: 'Program Utama' | 'Lanjutan Pertama' | 'Lanjutan Kedua' | 'Pengembangan';
  prerequisiteProgramId: string | null;
  description: string;
  isDefault: boolean;
  isActive: boolean;
  segments: TahfidzProgramSegment[];
  totalVerses: number;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy?: string;
  updatedBy?: string;
}

export interface SurahMeta {
  surahNumber: number;
  nameLatin: string;
  totalVerses: number;
  revelationPlace: RevelationPlace;
  juzHint: string;
}

export interface TahfidzTarget {
  id: string;
  schoolId: string;
  academicYearId: string;
  scope: TahfidzTargetScope;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  studentId?: string;
  studentName?: string;
  semester: DocumentSemesterScope;
  surahNumber: number;
  surahName: string;
  startVerse: number;
  endVerse: number;
  verseCount: number;
  dueDate?: string;
  notes?: string;
  // Flexible program & lifecycle extensions (all optional for legacy doc compatibility)
  programId?: string;
  juzNumber?: number | null;
  targetKind?: TahfidzTargetKind;
  targetStatus?: TahfidzTargetStatus;
  isActive?: boolean;
  isPublished?: boolean;
  publishedAtIso?: string;
  isNextMemorization?: boolean;
  guidance?: string;
  periodLabel?: string;
  replacesTargetId?: string;
  deactivatedAtIso?: string;
  deactivatedReason?: string;
  revisionCount?: number;
  lastChangeReason?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface TahfidzTargetFormInput {
  scope: TahfidzTargetScope;
  classId: string;
  studentId: string;
  semester: DocumentSemesterScope;
  surahNumber: number;
  startVerse: number;
  endVerse: number;
  dueDate: string;
  notes: string;
  programId?: string;
  targetKind?: TahfidzTargetKind;
  isPublished?: boolean;
  isNextMemorization?: boolean;
  guidance?: string;
  periodLabel?: string;
  replacesTargetId?: string;
  changeReason?: string;
}

export interface TahfidzTargetHistoryEntry {
  id: string;
  schoolId: string;
  targetId: string;
  action: 'create' | 'update' | 'deactivate' | 'reactivate' | 'publish' | 'unpublish' | 'complete' | 'set_next';
  previousSummary: string;
  nextSummary: string;
  reason: string;
  actorUid: string;
  actorName: string;
  createdAtIso: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
}

export interface TahfidzStageVerification {
  id: string;
  schoolId: string;
  academicYearId: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  programId: string;
  programName: string;
  juzNumber: number | null;
  status: TahfidzStageStatus;
  completenessOk: boolean;
  qualityNote: string;
  fluencyNote: string;
  accuracyNote: string;
  tajwidMakhrajNote: string;
  murajaahNote: string;
  decisionNotes: string;
  verifiedDate: string;
  verifiedByUid: string;
  verifiedByName: string;
  verifiedAtIso: string;
  revisionCount: number;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface TahfidzPracticeNote {
  id: string;
  schoolId: string;
  academicYearId: string;
  familyAccountId: string;
  studentId: string;
  targetId: string;
  practiceStatus: TahfidzPracticeStatus;
  note: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAtIso: string;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
}

export interface TahfidzRecord {
  id: string;
  schoolId: string;
  academicYearId: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  semester: SemesterType;
  targetId?: string;
  date: string;
  entryType: TahfidzEntryType;
  surahNumber: number;
  surahName: string;
  startVerse: number;
  endVerse: number;
  verseCount: number;
  fluencyScore: number;
  accuracyScore: number;
  tajwidScore: number;
  makhrajScore: number;
  adabScore: number;
  averageScore: number;
  predicate: TahfidzPredicate;
  status: TahfidzStatus;
  notes: string;
  examinerName: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface TahfidzRecordFormInput {
  studentId: string;
  targetId: string;
  semester: SemesterType;
  date: string;
  entryType: TahfidzEntryType;
  surahNumber: number;
  startVerse: number;
  endVerse: number;
  fluencyScore: number;
  accuracyScore: number;
  tajwidScore: number;
  makhrajScore: number;
  adabScore: number;
  notes: string;
  examinerName: string;
}

// ------------------------------------------------------------------
// Stage 8 & 9 — Laporan, Administrasi Guru, Arsip Dokumen, Backup
// ------------------------------------------------------------------
export type DocumentCategory =
  | 'kurikulum'
  | 'prota_prosem'
  | 'modul_ajar'
  | 'jadwal'
  | 'jurnal'
  | 'asesmen'
  | 'tahfidz'
  | 'surat_sk'
  | 'laporan'
  | 'lainnya';

export type DocumentSemesterScope = 'ganjil' | 'genap' | 'tahunan';
export type DocumentStorageType = 'external_link' | 'physical_archive';
export type DocumentStatus = 'aktif' | 'arsip';

export interface DocumentArchive {
  id: string;
  schoolId: string;
  academicYearId: string;
  title: string;
  category: DocumentCategory;
  semester: DocumentSemesterScope;
  gradeScope: string;
  documentNumber?: string;
  documentDate?: string;
  storageType: DocumentStorageType;
  fileUrl?: string;
  fileFormat?: string;
  status: DocumentStatus;
  notes?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface DocumentArchiveFormInput {
  title: string;
  category: DocumentCategory;
  semester: DocumentSemesterScope;
  gradeScope: string;
  documentNumber: string;
  documentDate: string;
  storageType: DocumentStorageType;
  fileUrl: string;
  fileFormat: string;
  status: DocumentStatus;
  notes: string;
}

export interface AdminChecklistItem {
  id: string;
  label: string;
  description: string;
  count: number;
  target: number;
  completed: boolean;
  route: AppRoute;
}

export interface BackupCollections {
  academicYears: Record<string, unknown>[];
  adminTasks: Record<string, unknown>[];
  classes: Record<string, unknown>[];
  students: Record<string, unknown>[];
  enrollments: Record<string, unknown>[];
  curriculumItems: Record<string, unknown>[];
  learningObjectives: Record<string, unknown>[];
  materials: Record<string, unknown>[];
  learningPlans: Record<string, unknown>[];
  academicEvents: Record<string, unknown>[];
  teachingSchedules: Record<string, unknown>[];
  lessonModules: Record<string, unknown>[];
  teachingJournals: Record<string, unknown>[];
  attendanceSessions: Record<string, unknown>[];
  questionBank: Record<string, unknown>[];
  assessments: Record<string, unknown>[];
  scores: Record<string, unknown>[];
  tahfidzTargets: Record<string, unknown>[];
  tahfidzRecords: Record<string, unknown>[];
  documentArchives: Record<string, unknown>[];
  attitudeIndicators: Record<string, unknown>[];
  attitudeObservations: Record<string, unknown>[];
  attitudeAssessments: Record<string, unknown>[];
  attitudeDescriptions: Record<string, unknown>[];
  gradeImportBatches: Record<string, unknown>[];
  gradeImportErrors: Record<string, unknown>[];
  disciplineRecords: Record<string, unknown>[];
  habituationRecords: Record<string, unknown>[];
}

export type BackupCollectionKey = keyof BackupCollections;

export interface BackupPayload {
  schemaVersion: 1;
  app: 'pai-management-system';
  schoolId: string;
  schoolName: string;
  exportedAtIso: string;
  exportedBy: string;
  counts: Record<BackupCollectionKey, number>;
  totalRecords: number;
  collections: BackupCollections;
}

export interface BackupValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  payload?: BackupPayload;
}

// ------------------------------------------------------------------
// PAI Integrated Gradebook — Stage 1: Pusat Impor, Disiplin & Pembiasaan
// ------------------------------------------------------------------
export type GradeImportCategory =
  | 'sumatif'
  | 'praktik'
  | 'proyek'
  | 'sikap'
  | 'kedisiplinan'
  | 'tahfidz'
  | 'pembiasaan'
  | 'rekap_kelas';

export type GradeDuplicatePolicy = 'skip' | 'update' | 'create_new';
export type GradeImportBatchStatus = 'completed' | 'partial' | 'cancelled';
export type GradeImportRowSeverity = 'valid' | 'warning' | 'duplicate' | 'error';

export interface GradeImportBatch {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  className: string;
  category: GradeImportCategory;
  targetAssessmentId: string;
  targetAssessmentTitle: string;
  fileName: string;
  fileFormat: string;
  sourceNote: string;
  sourceHash: string;
  duplicatePolicy: GradeDuplicatePolicy;
  totalRows: number;
  validRows: number;
  importedRows: number;
  updatedRows: number;
  skippedRows: number;
  errorRows: number;
  status: GradeImportBatchStatus;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface GradeImportErrorRecord {
  id: string;
  schoolId: string;
  academicYearId: string;
  batchId: string;
  rowNumber: number;
  studentRef: string;
  reason: string;
  severity: 'error' | 'duplicate' | 'warning';
  createdAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
}

export interface DisciplineRecord {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  className: string;
  studentId: string;
  studentName: string;
  date: string;
  hadirCount: number;
  sakitCount: number;
  izinCount: number;
  alphaCount: number;
  lateCount: number;
  orderlinessScore: number | null; // 1..4 or null (BTD)
  agreementScore: number | null; // 1..4 or null (BTD)
  disciplineNotes: string;
  source: 'manual' | 'import' | 'attendance_sync';
  importBatchId: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export type HabituationParticipationStatus =
  | 'rutin'
  | 'sering'
  | 'mulai'
  | 'perlu_bimbingan'
  | 'btd';

export interface HabituationRecord {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  className: string;
  studentId: string;
  studentName: string;
  activityName: string;
  date: string;
  participationStatus: HabituationParticipationStatus;
  frequency: number;
  qualityScore: number | null; // 1..4 or null (BTD)
  notes: string;
  source: 'manual' | 'import';
  importBatchId: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface GradeImportColumnMapping {
  studentId?: string;
  nis?: string;
  nisn?: string;
  studentName?: string;
  className?: string;
  academicYear?: string;
  semester?: string;
  score?: string;
  date?: string;
  aspect?: string;
  indicator?: string;
  evidence?: string;
  surah?: string;
  startVerse?: string;
  endVerse?: string;
  fluencyScore?: string;
  accuracyScore?: string;
  tajwidScore?: string;
  makhrajScore?: string;
  adabScore?: string;
  hadir?: string;
  sakit?: string;
  izin?: string;
  alpha?: string;
  late?: string;
  orderlinessScore?: string;
  agreementScore?: string;
  activity?: string;
  participation?: string;
  frequency?: string;
  notes?: string;
}

export interface GradeImportPreviewRow {
  rowNumber: number;
  raw: Record<string, string>;
  severity: GradeImportRowSeverity;
  matchMethod: 'studentId' | 'nisn' | 'nis' | 'name' | 'none';
  matchedStudent: Student | null;
  parsedScore: number | null;
  isBtd: boolean;
  parsedDate: string;
  parsedAspectCode?: AttitudeAspectCode;
  parsedSurahNumber?: number;
  parsedStartVerse?: number;
  parsedEndVerse?: number;
  parsedTahfidzScores?: {
    fluency: number;
    accuracy: number;
    tajwid: number;
    makhraj: number;
    adab: number;
  };
  parsedDiscipline?: {
    hadir: number;
    sakit: number;
    izin: number;
    alpha: number;
    late: number;
    orderlinessScore: number | null;
    agreementScore: number | null;
  };
  parsedHabituation?: {
    activityName: string;
    participationStatus: HabituationParticipationStatus;
    frequency: number;
    qualityScore: number | null;
  };
  notes: string;
  evidence: string;
  messages: string[];
  existingDuplicateId?: string;
}

// ------------------------------------------------------------------
// Stage 5 — Mesin Pengolahan Nilai Rapor PAI
// ------------------------------------------------------------------
export type GradebookComponentKey =
  | 'academic'
  | 'attitude'
  | 'discipline'
  | 'tahfidz'
  | 'habituation';

export type NormalizationPolicy = 'renormalize_available' | 'require_complete';
export type FinalRoundingMode = 'nearest_int' | 'one_decimal';
export type FinalReportStatus = 'draft' | 'approved' | 'finalized';
export type ExemptionStatus = 'pending' | 'approved' | 'rejected';
export type FinalPredicateCode = 'A' | 'B' | 'C' | 'D' | '-';

export interface GradebookWeightConfig {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  presetLabel: string;
  academicWeight: number;
  attitudeWeight: number;
  disciplineWeight: number;
  tahfidzWeight: number;
  habituationWeight: number;
  tahfidzQualityShare: number;
  attitudeSpiritualShare: number;
  normalizationPolicy: NormalizationPolicy;
  roundingMode: FinalRoundingMode;
  kktpThreshold: number;
  changeReason: string;
  version: number;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface GradebookExemption {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  studentId: string;
  studentName: string;
  component: GradebookComponentKey;
  reason: string;
  status: ExemptionStatus;
  approvedBy: string;
  approvedByName: string;
  approvedAtIso: string;
  isActive: boolean;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface GradebookFinalReport {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  className: string;
  grade: number;
  studentId: string;
  studentName: string;
  nis: string;
  nisn: string;
  configVersion: number;
  weightSummary: string;
  effectiveWeightsSummary: string;
  academicScore: number | null;
  attitudeScore: number | null;
  disciplineScore: number | null;
  tahfidzScore: number | null;
  habituationScore: number | null;
  finalScoreRaw: number | null;
  finalScore: number | null;
  predicateCode: FinalPredicateCode;
  predicateLabel: string;
  exemptComponents: GradebookComponentKey[];
  missingComponents: GradebookComponentKey[];
  descriptionDraft: string;
  descriptionApproved: string;
  teacherNote: string;
  status: FinalReportStatus;
  teacherApprovedBy: string;
  teacherApprovedByName: string;
  teacherApprovedAtIso: string;
  finalizedBy: string;
  finalizedByName: string;
  finalizedAtIso: string;
  reopenReason: string;
  revisionNumber: number;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface GradebookChangeLog {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  entityType: 'weight_config' | 'exemption' | 'final_report';
  entityId: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  summary: string;
  previousValue: string;
  newValue: string;
  reason: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
}

// ------------------------------------------------------------------
// Mutaba'ah Digital PAI — Stage 1: Indikator Fase A/B/C & Input Harian
// ------------------------------------------------------------------
export type MutabaahIndicatorCategory =
  | 'ibadah'
  | 'alquran'
  | 'doa_zikir'
  | 'akhlak'
  | 'sosial'
  | 'lingkungan'
  | 'kepemimpinan';

export type MutabaahLocation = 'sekolah' | 'rumah';
export type MutabaahDefaultLocation = 'keduanya' | 'sekolah' | 'rumah';
export type MutabaahAchievementCode = 'M' | 'B' | 'BELUM';
export type MutabaahObservationSource =
  | 'guru_pai'
  | 'wali_kelas'
  | 'wali_murid'
  | 'KARTU_CETAK'
  | 'PORTAL_ORANG_TUA';

export type MutabaahHomeChannel = 'KARTU_CETAK' | 'PORTAL_ORANG_TUA';
export type MutabaahHomeReportStatus =
  | 'draft'
  | 'masuk'
  | 'perlu_klarifikasi'
  | 'terverifikasi';

export interface MutabaahHomeReport {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  studentId: string;
  studentName: string;
  weekStart: string;
  weekEnd: string;
  channel: MutabaahHomeChannel;
  status: MutabaahHomeReportStatus;
  receivedDate: string;
  cardReference: string;
  summaryNotes: string;
  clarificationNote: string;
  submittedAtIso: string;
  inputByUid: string;
  inputByName: string;
  verifiedByUid: string;
  verifiedByName: string;
  verifiedAtIso: string;
  isLocked: boolean;
  familyAccountId?: string;
  familyCode?: string;
  recordCount: number;
  mCount: number;
  bCount: number;
  belumCount: number;
  emptyCount: number;
  revisionCount: number;
  lastChangeReason: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

// ------------------------------------------------------------------
// Mutaba'ah Digital PAI — Akun Keluarga Multi-Anak (Tanpa PIN polos di Firestore)
// ------------------------------------------------------------------
export type FamilyPinStatus =
  | 'not_configured_no_backend'
  | 'reset_requested'
  | 'active_server';

export type FamilyLinkAction =
  | 'create_account'
  | 'update_account'
  | 'link_child'
  | 'unlink_child'
  | 'transfer_child'
  | 'deactivate_account'
  | 'reactivate_account'
  | 'request_pin_reset'
  | 'link_google_email';

export interface FamilyAccount {
  id: string;
  schoolId: string;
  familyCode: string;
  guardianName: string;
  contactPhone: string;
  linkedStudentIds: string[];
  linkedAuthUid: string;
  linkedGoogleEmail?: string;
  pinStatus: FamilyPinStatus;
  pinResetRequestedAtIso: string;
  pinResetRequestedByName: string;
  isActive: boolean;
  deactivatedAtIso: string;
  deactivatedReason: string;
  notes: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface FamilyLink {
  id: string;
  schoolId: string;
  familyId: string;
  familyCode: string;
  studentId: string;
  studentName: string;
  studentPhotoURL?: string;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  relationshipLabel: string;
  isActive: boolean;
  linkedAtIso: string;
  unlinkedAtIso: string;
  movedFromFamilyId: string;
  movedToFamilyId: string;
  reason: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface FamilyLinkLog {
  id: string;
  schoolId: string;
  familyId: string;
  familyCode: string;
  studentId: string;
  studentName: string;
  action: FamilyLinkAction;
  previousValue: string;
  newValue: string;
  reason: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  createdAt?: FirestoreTimestampLike | Date | string | null;
}

export interface FamilyAccountFormInput {
  familyCode: string;
  guardianName: string;
  contactPhone: string;
  notes: string;
  selectedStudentIds: string[];
  relationshipLabel: string;
}

export interface FamilyDashboardChildItem {
  student: Student;
  classRoom: ClassRoom | null;
  link: FamilyLink;
  currentWeekReport: MutabaahHomeReport | null;
  currentWeekFilledCount: number;
  currentWeekPlannedCount: number;
  currentWeekMandiriCount: number;
  currentWeekBimbinganCount: number;
  currentWeekBelumCount: number;
  currentWeekEmptyCount: number;
  recentReports: MutabaahHomeReport[];
  isolatedHomeRecords: MutabaahRecord[];
}

export interface MutabaahHomePriorityStats {
  weekStart: string;
  weekEnd: string;
  registeredFamilies: number;
  incomingCount: number;
  unreviewedCount: number;
  verifiedCount: number;
  notSubmittedCount: number;
  needsClarificationCount: number;
  draftCount: number;
  portalCount: number;
  printedCardCount: number;
  schoolSupportCount: number;
}

export interface MutabaahIndicator {
  id: string;
  schoolId: string;
  phase: CurriculumPhase;
  category: MutabaahIndicatorCategory;
  label: string;
  description: string;
  defaultLocation: MutabaahDefaultLocation;
  isDefault: boolean;
  isActive: boolean;
  orderIndex: number;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface MutabaahIndicatorFormInput {
  phase: CurriculumPhase;
  category: MutabaahIndicatorCategory;
  label: string;
  description: string;
  defaultLocation: MutabaahDefaultLocation;
  isActive: boolean;
  orderIndex: number;
}

export interface MutabaahRecord {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  studentId: string;
  studentName: string;
  date: string;
  indicatorId: string;
  indicatorLabel: string;
  indicatorCategory: MutabaahIndicatorCategory;
  location: MutabaahLocation;
  achievementCode: MutabaahAchievementCode;
  observationSource: MutabaahObservationSource;
  notes: string;
  recordedByName: string;
  revisionCount: number;
  lastChangeReason: string;
  isDeleted?: boolean;
  deletedAtIso?: string;
  deletedBy?: string;
  deletedByName?: string;
  deleteReason?: string;
  replacedByRecordId?: string;
  familyAccountId?: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface MutabaahRecordFormInput {
  semester: SemesterType;
  classId: string;
  studentId: string;
  date: string;
  indicatorId: string;
  location: MutabaahLocation;
  achievementCode: MutabaahAchievementCode;
  observationSource: MutabaahObservationSource;
  notes: string;
  changeReason?: string;
}

export type MutabaahChangeAction =
  | 'create'
  | 'edit'
  | 'move_correct'
  | 'soft_delete'
  | 'restore';

export type MutabaahRecordStatusLabel =
  | 'tersimpan'
  | 'menunggu_sinkron'
  | 'tersinkron'
  | 'gagal_sinkron'
  | 'dikoreksi'
  | 'dibatalkan';

export interface MutabaahChangeLog {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  recordId: string;
  studentId: string;
  studentName: string;
  classId: string;
  indicatorId: string;
  indicatorLabel: string;
  date: string;
  action: MutabaahChangeAction;
  previousValue: string;
  newValue: string;
  reason: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  createdAt?: FirestoreTimestampLike | Date | string | null;
}

export type MutabaahWeeklyViewMode = 'student' | 'class' | 'indicator' | 'period';
export type MutabaahHistoryPeriod = 'daily' | 'weekly' | 'monthly' | 'semester' | 'year';

// ------------------------------------------------------------------
// Mutaba'ah Digital PAI — Stage 4: Refleksi, Analisis, SKL, Tindak Lanjut & Portofolio
// ------------------------------------------------------------------
export type MutabaahSklCategory = 'SB' | 'C' | 'B' | 'BM';
export type MutabaahSklRecommendation = MutabaahSklCategory | 'belum_memadai';
export type MutabaahSklStatus = 'draft' | 'ditetapkan' | 'dikunci';

export type MutabaahReflectionStatus = 'draft' | 'terkirim' | 'diperiksa';
export type MutabaahReflectionSource = 'guru_pai' | 'wali_kelas' | 'KARTU_CETAK' | 'siswa_pendampingan';

export interface MutabaahReflection {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  studentId: string;
  studentName: string;
  weekStart: string;
  weekEnd: string;
  date: string;
  goodHabit: string;
  needsImprovement: string;
  nextWeekStep: string;
  source: MutabaahReflectionSource;
  status: MutabaahReflectionStatus;
  teacherNote: string;
  verifiedByUid: string;
  verifiedByName: string;
  verifiedAtIso: string;
  revisionCount: number;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface MutabaahSklAssessment {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  studentId: string;
  studentName: string;
  recommendedCategory: MutabaahSklRecommendation;
  recommendationReason: string;
  finalCategory: MutabaahSklCategory;
  teacherRationale: string;
  evidenceSummary: string;
  monitoredCount: number;
  unmonitoredCount: number;
  homeMonitoredCount: number;
  schoolMonitoredCount: number;
  reflectionCount: number;
  verifiedReportCount: number;
  status: MutabaahSklStatus;
  decidedByUid: string;
  decidedByName: string;
  decidedAtIso: string;
  revisionCount: number;
  lastChangeReason: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export type MutabaahFollowUpNeedType =
  | 'pertahankan'
  | 'penguatan'
  | 'pendampingan_intensif'
  | 'komunikasi_orang_tua'
  | 'pengamatan_tambahan';

export type MutabaahFollowUpStatus =
  | 'direncanakan'
  | 'berjalan'
  | 'dievaluasi'
  | 'selesai';

export interface MutabaahFollowUp {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  studentId: string;
  studentName: string;
  indicatorId: string;
  indicatorLabel: string;
  needType: MutabaahFollowUpNeedType;
  finding: string;
  coachingPlan: string;
  involvedParties: string;
  targetDate: string;
  evaluationDate: string;
  outcome: string;
  status: MutabaahFollowUpStatus;
  creatorName: string;
  revisionCount: number;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export type MutabaahPortfolioEvidenceType =
  | 'rekap_mingguan'
  | 'rekap_bulanan'
  | 'rekap_semester'
  | 'rekap_tahunan'
  | 'refleksi'
  | 'catatan_orang_tua'
  | 'pengamatan_guru'
  | 'verifikasi'
  | 'pembinaan'
  | 'bukti_pendukung'
  | 'capaian_skl'
  | 'tindak_lanjut';

export type MutabaahPortfolioVerificationStatus =
  | 'belum_diperiksa'
  | 'diperiksa'
  | 'terverifikasi';

export interface MutabaahPortfolioItem {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  studentId: string;
  studentName: string;
  indicatorId: string;
  indicatorLabel: string;
  date: string;
  evidenceType: MutabaahPortfolioEvidenceType;
  source: string;
  title: string;
  summary: string;
  evidenceUrl: string;
  creatorName: string;
  verificationStatus: MutabaahPortfolioVerificationStatus;
  verifiedByUid: string;
  verifiedByName: string;
  verifiedAtIso: string;
  isArchived: boolean;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export type MutabaahReportType =
  | 'profil_individual'
  | 'portofolio_individual'
  | 'rekap_kelas'
  | 'rekap_fase'
  | 'laporan_semester'
  | 'laporan_tahunan'
  | 'ringkasan_skl'
  | 'rencana_tindak_lanjut';

export type MutabaahDataAvailabilityState =
  | 'belum_tersedia'
  | 'belum_dipantau'
  | 'telah_dipantau'
  | 'sudah_diverifikasi';

// ------------------------------------------------------------------
// Stage 5 — Integrasi Mutaba'ah dengan Rapor & Laporan Perkembangan PAI
// ------------------------------------------------------------------
export type IntegratedReportStatus =
  | 'belum_dibuat'
  | 'draf'
  | 'menunggu_pemeriksaan'
  | 'disetujui'
  | 'diterbitkan'
  | 'direvisi';

export type PersistedIntegratedReportStatus = Exclude<
  IntegratedReportStatus,
  'belum_dibuat'
>;

export type IntegratedAcademicSource =
  | 'gradebook_final'
  | 'sumatif_live'
  | 'belum_dinilai';

export type IntegratedReportSklCode = MutabaahSklCategory | 'belum_ditetapkan';

export type ReportApprovalAction =
  | 'buat_draf'
  | 'simpan_draf'
  | 'kirim_pemeriksaan'
  | 'setujui'
  | 'terbitkan'
  | 'batalkan_persetujuan'
  | 'minta_revisi'
  | 'sinkron_keluarga';

export interface IntegratedReport {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  studentId: string;
  studentName: string;
  nis: string;
  nisn: string;
  status: PersistedIntegratedReportStatus;
  versionNumber: number;
  publishedFamilyId: string;
  // Section 1 — Laporan Akademik PAI (terpisah dari Mutaba'ah)
  academicSource: IntegratedAcademicSource;
  academicFinalScore: number | null;
  academicPredicateCode: FinalPredicateCode;
  academicPredicateLabel: string;
  academicKktpThreshold: number;
  academicMasteredTps: string[];
  academicStrengtheningTps: string[];
  academicEvidenceSummary: string;
  academicDescriptionDraft: string;
  academicDescriptionFinal: string;
  academicFollowUp: string;
  // Section 2 — Laporan Mutaba'ah (terpisah dari nilai akademik)
  mutabaahDataSufficient: boolean;
  mutabaahDataWarning: string;
  mutabaahSklCategory: IntegratedReportSklCode;
  mutabaahSklLabel: string;
  mutabaahHomeCount: number;
  mutabaahSchoolCount: number;
  mutabaahReflectionCount: number;
  mutabaahVerifiedReportCount: number;
  mutabaahPortfolioCount: number;
  mutabaahAspectsSummary: string;
  mutabaahHomeInfoText: string;
  mutabaahSchoolObsText: string;
  mutabaahReflectionText: string;
  mutabaahDescriptionDraft: string;
  mutabaahDescriptionFinal: string;
  mutabaahStrengtheningAreas: string;
  mutabaahCoachingRecommendation: string;
  // Section 3 — Laporan Tahfidz (opsional untuk kompatibilitas rapor lama; terpisah dari akademik)
  tahfidzDataAvailable?: boolean;
  tahfidzVerifiedVerseCount?: number;
  tahfidzCompletedSurahCount?: number;
  tahfidzCompletedSurahLabels?: string[];
  tahfidzNewSetoranCount?: number;
  tahfidzMurajaahCount?: number;
  tahfidzRepeatCount?: number;
  tahfidzTargetVerseCount?: number;
  tahfidzTargetCoveredCount?: number;
  tahfidzAverageScore?: number | null;
  tahfidzQualitySummary?: string;
  tahfidzNotesDraft?: string;
  tahfidzNotesFinal?: string;
  tahfidzRecommendation?: string;
  // Approval & Publish Metadata
  createdByName: string;
  approvedBy: string;
  approvedByName: string;
  approvedAtIso: string;
  publishedBy: string;
  publishedByName: string;
  publishedAtIso: string;
  lastChangeReason: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
  updatedAt?: FirestoreTimestampLike | Date | string | null;
  createdBy: string;
  updatedBy: string;
}

export interface ReportVersion {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  studentId: string;
  studentName: string;
  reportId: string;
  versionNumber: number;
  statusAtVersion: PersistedIntegratedReportStatus;
  academicFinalScore: number | null;
  academicDescriptionFinal: string;
  academicFollowUp: string;
  mutabaahSklCategory: IntegratedReportSklCode;
  mutabaahDescriptionFinal: string;
  mutabaahStrengtheningAreas: string;
  mutabaahCoachingRecommendation: string;
  tahfidzVerifiedVerseCount?: number;
  tahfidzCompletedSurahCount?: number;
  tahfidzNotesFinal?: string;
  tahfidzRecommendation?: string;
  changeReason: string;
  actorUid: string;
  actorName: string;
  createdAt?: FirestoreTimestampLike | Date | string | null;
}

export interface ReportApproval {
  id: string;
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  studentId: string;
  studentName: string;
  reportId: string;
  versionNumber: number;
  action: ReportApprovalAction;
  fromStatus: IntegratedReportStatus;
  toStatus: PersistedIntegratedReportStatus;
  reason: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  createdAt?: FirestoreTimestampLike | Date | string | null;
}
