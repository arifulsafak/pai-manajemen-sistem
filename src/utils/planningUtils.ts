import {
  CURRICULUM_LIMITS,
  ISO_DATE_PATTERN,
  TIME_HHMM_PATTERN,
} from './constants';
import { isValidOptionalHttpUrl } from './curriculumUtils';
import type {
  AcademicEvent,
  AcademicEventFormInput,
  LearningObjective,
  LearningPlan,
  LessonModule,
  LessonModuleFormInput,
  MaterialItem,
  SemesterType,
  TeachingSchedule,
  TeachingScheduleFormInput,
} from '../types';
import type { ValidationResult } from './validators';

export interface ScheduleConflict {
  existing: TeachingSchedule;
  reason: string;
}

export interface GradeJpDistribution {
  grade: number;
  weeklyScheduleJp: number;
  scheduleSlotCount: number;
  tpJp: number;
  protaJp: number;
  prosemJp: number;
  moduleJp: number;
  moduleCount: number;
  materialCount: number;
}

export interface ScheduleJpSummary {
  totalWeeklyJp: number;
  totalSlots: number;
  byDay: Record<number, number>;
  bySemester: Record<SemesterType, { weeklyJp: number; slots: number }>;
  byGrade: Record<number, GradeJpDistribution>;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number.parseInt(n, 10));
  return h * 60 + m;
}

export function countEventDays(startDate: string, endDate: string): number {
  if (!ISO_DATE_PATTERN.test(startDate) || !ISO_DATE_PATTERN.test(endDate)) return 0;
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  return Math.floor((end - start) / 86_400_000) + 1;
}

export function validateAcademicEventForm(input: AcademicEventFormInput): ValidationResult {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const startDate = input.startDate.trim();
  const endDate = input.endDate.trim();
  const notes = input.notes.trim();

  if (title.length < 3 || title.length > 160) {
    errors.title = 'Judul agenda wajib diisi (3–160 karakter).';
  }
  if (!['efektif', 'asesmen', 'libur', 'kegiatan', 'keagamaan', 'rapor'].includes(input.category)) {
    errors.category = 'Kategori agenda tidak valid.';
  }
  if (input.semester !== 'ganjil' && input.semester !== 'genap') {
    errors.semester = 'Semester harus Ganjil atau Genap.';
  }
  if (!ISO_DATE_PATTERN.test(startDate)) {
    errors.startDate = 'Tanggal mulai harus berformat YYYY-MM-DD.';
  }
  if (!ISO_DATE_PATTERN.test(endDate)) {
    errors.endDate = 'Tanggal selesai harus berformat YYYY-MM-DD.';
  }
  if (
    ISO_DATE_PATTERN.test(startDate) &&
    ISO_DATE_PATTERN.test(endDate) &&
    startDate > endDate
  ) {
    errors.endDate = 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.';
  }
  if (notes.length > 400) {
    errors.notes = 'Catatan maksimal 400 karakter.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function findScheduleConflicts(
  candidate: Pick<TeachingScheduleFormInput, 'semester' | 'dayOfWeek' | 'startTime' | 'endTime'>,
  existingSchedules: TeachingSchedule[],
  editingId?: string
): ScheduleConflict[] {
  if (
    !TIME_HHMM_PATTERN.test(candidate.startTime) ||
    !TIME_HHMM_PATTERN.test(candidate.endTime)
  ) {
    return [];
  }
  const candStart = timeToMinutes(candidate.startTime);
  const candEnd = timeToMinutes(candidate.endTime);
  if (candStart >= candEnd) return [];

  const conflicts: ScheduleConflict[] = [];
  for (const s of existingSchedules) {
    if (s.id === editingId) continue;
    if (s.semester !== candidate.semester) continue;
    if (s.dayOfWeek !== candidate.dayOfWeek) continue;

    const exStart = timeToMinutes(s.startTime);
    const exEnd = timeToMinutes(s.endTime);
    if (candStart < exEnd && exStart < candEnd) {
      conflicts.push({
        existing: s,
        reason: `Bentrok dengan ${s.className} (${s.startTime}–${s.endTime})`,
      });
    }
  }
  return conflicts;
}

export function validateTeachingScheduleForm(
  input: TeachingScheduleFormInput,
  existingSchedules: TeachingSchedule[],
  editingId?: string
): ValidationResult {
  const errors: Record<string, string> = {};

  if (!input.classId.trim()) {
    errors.classId = 'Kelas wajib dipilih.';
  }
  if (input.semester !== 'ganjil' && input.semester !== 'genap') {
    errors.semester = 'Semester harus Ganjil atau Genap.';
  }
  if (!Number.isInteger(input.dayOfWeek) || input.dayOfWeek < 1 || input.dayOfWeek > 6) {
    errors.dayOfWeek = 'Hari harus Senin sampai Sabtu.';
  }
  if (!TIME_HHMM_PATTERN.test(input.startTime)) {
    errors.startTime = 'Format jam mulai harus HH:MM.';
  }
  if (!TIME_HHMM_PATTERN.test(input.endTime)) {
    errors.endTime = 'Format jam selesai harus HH:MM.';
  }
  if (
    TIME_HHMM_PATTERN.test(input.startTime) &&
    TIME_HHMM_PATTERN.test(input.endTime) &&
    input.startTime >= input.endTime
  ) {
    errors.endTime = 'Jam selesai harus lebih akhir dari jam mulai.';
  }
  if (!Number.isInteger(input.jpCount) || input.jpCount < 1 || input.jpCount > 10) {
    errors.jpCount = 'Jumlah JP harus bilangan bulat 1–10.';
  }
  if (input.room.trim().length > 60) {
    errors.room = 'Nama ruang maksimal 60 karakter.';
  }
  if (input.notes.trim().length > 300) {
    errors.notes = 'Catatan maksimal 300 karakter.';
  }

  if (Object.keys(errors).length === 0) {
    const conflicts = findScheduleConflicts(input, existingSchedules, editingId);
    if (conflicts.length > 0) {
      errors.startTime = conflicts[0].reason;
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateLessonModuleForm(
  input: LessonModuleFormInput,
  existingModules: Pick<LessonModule, 'id' | 'code'>[],
  editingId?: string
): ValidationResult {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const code = input.code.trim();
  const sourceUrl = input.sourceUrl.trim();

  if (title.length < 3 || title.length > 160) {
    errors.title = 'Judul modul ajar wajib diisi (3–160 karakter).';
  }
  if (code.length < 2 || code.length > CURRICULUM_LIMITS.codeMax) {
    errors.code = `Kode modul wajib diisi (2–${CURRICULUM_LIMITS.codeMax} karakter).`;
  } else {
    const dup = existingModules.some(
      (m) => m.id !== editingId && m.code.trim().toLowerCase() === code.toLowerCase()
    );
    if (dup) {
      errors.code = `Kode modul "${code}" sudah terdaftar.`;
    }
  }
  if (!input.curriculumItemId.trim()) {
    errors.curriculumItemId = 'Pilih CP sumber terlebih dahulu.';
  }
  if (!input.learningObjectiveId.trim()) {
    errors.learningObjectiveId = 'Pilih TP/ATP terkait terlebih dahulu.';
  }
  if (!Number.isInteger(input.jpAllocation) || input.jpAllocation < 1 || input.jpAllocation > 100) {
    errors.jpAllocation = 'Alokasi JP harus bilangan bulat 1–100.';
  }
  if (!Number.isInteger(input.meetingCount) || input.meetingCount < 1 || input.meetingCount > 20) {
    errors.meetingCount = 'Jumlah pertemuan harus bilangan bulat 1–20.';
  }
  if (!['draft', 'ready', 'archived'].includes(input.status)) {
    errors.status = 'Status modul tidak valid.';
  }
  if (input.learningGoal.trim().length > 1500) {
    errors.learningGoal = 'Tujuan pembelajaran maksimal 1500 karakter.';
  }
  if (input.materialSummary.trim().length > 1500) {
    errors.materialSummary = 'Ringkasan materi maksimal 1500 karakter.';
  }
  if (input.prerequisites.trim().length > 800) {
    errors.prerequisites = 'Prasyarat / pemahaman bermakna maksimal 800 karakter.';
  }
  if (input.mediaResources.trim().length > 800) {
    errors.mediaResources = 'Media & sumber belajar maksimal 800 karakter.';
  }
  if (input.openingActivity.trim().length > 2000) {
    errors.openingActivity = 'Kegiatan pendahuluan maksimal 2000 karakter.';
  }
  if (input.coreActivity.trim().length > 4000) {
    errors.coreActivity = 'Kegiatan inti maksimal 4000 karakter.';
  }
  if (input.closingActivity.trim().length > 2000) {
    errors.closingActivity = 'Kegiatan penutup maksimal 2000 karakter.';
  }
  if (input.assessmentPlan.trim().length > 2500) {
    errors.assessmentPlan = 'Rencana asesmen maksimal 2500 karakter.';
  }
  if (input.differentiation.trim().length > 2000) {
    errors.differentiation = 'Strategi diferensiasi maksimal 2000 karakter.';
  }
  if (input.reflection.trim().length > 2000) {
    errors.reflection = 'Refleksi maksimal 2000 karakter.';
  }
  if (input.deepLearning.trim().length > 2500) {
    errors.deepLearning = 'Catatan pembelajaran mendalam maksimal 2500 karakter.';
  }
  if (input.loveCurriculumThemes.length > 10) {
    errors.loveCurriculumThemes = 'Maksimal 10 tema Kurikulum Berbasis Cinta.';
  }
  if (input.loveCurriculumNotes.trim().length > 2000) {
    errors.loveCurriculumNotes = 'Catatan Kurikulum Berbasis Cinta maksimal 2000 karakter.';
  }
  if (input.sourceDocument.trim().length > 200) {
    errors.sourceDocument = 'Referensi dokumen maksimal 200 karakter.';
  }
  if (sourceUrl && !isValidOptionalHttpUrl(sourceUrl)) {
    errors.sourceUrl = 'Tautan sumber harus berupa URL http:// atau https:// yang valid.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function computeScheduleJpSummary(
  schedules: TeachingSchedule[],
  learningObjectives: LearningObjective[],
  materials: MaterialItem[],
  learningPlans: LearningPlan[],
  lessonModules: LessonModule[],
  semesterFilter: 'all' | SemesterType = 'all'
): ScheduleJpSummary {
  const byDay: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  const bySemester: ScheduleJpSummary['bySemester'] = {
    ganjil: { weeklyJp: 0, slots: 0 },
    genap: { weeklyJp: 0, slots: 0 },
  };
  const byGrade: Record<number, GradeJpDistribution> = {};
  for (let g = 1; g <= 6; g += 1) {
    byGrade[g] = {
      grade: g,
      weeklyScheduleJp: 0,
      scheduleSlotCount: 0,
      tpJp: 0,
      protaJp: 0,
      prosemJp: 0,
      moduleJp: 0,
      moduleCount: 0,
      materialCount: 0,
    };
  }

  let totalWeeklyJp = 0;
  let totalSlots = 0;

  for (const s of schedules) {
    bySemester[s.semester].weeklyJp += s.jpCount;
    bySemester[s.semester].slots += 1;
    if (semesterFilter !== 'all' && s.semester !== semesterFilter) continue;
    totalWeeklyJp += s.jpCount;
    totalSlots += 1;
    byDay[s.dayOfWeek] = (byDay[s.dayOfWeek] || 0) + s.jpCount;
    if (byGrade[s.grade]) {
      byGrade[s.grade].weeklyScheduleJp += s.jpCount;
      byGrade[s.grade].scheduleSlotCount += 1;
    }
  }

  for (const tp of learningObjectives) {
    if (semesterFilter !== 'all' && tp.semester !== semesterFilter) continue;
    if (byGrade[tp.grade]) byGrade[tp.grade].tpJp += tp.jpAllocation;
  }

  for (const mat of materials) {
    if (semesterFilter !== 'all' && mat.semester !== semesterFilter) continue;
    if (byGrade[mat.grade]) byGrade[mat.grade].materialCount += 1;
  }

  for (const plan of learningPlans) {
    if (semesterFilter !== 'all' && plan.semester !== semesterFilter) continue;
    if (!byGrade[plan.grade]) continue;
    if (plan.planType === 'prota') byGrade[plan.grade].protaJp += plan.jpAllocation;
    else byGrade[plan.grade].prosemJp += plan.jpAllocation;
  }

  for (const mod of lessonModules) {
    if (semesterFilter !== 'all' && mod.semester !== semesterFilter) continue;
    if (byGrade[mod.grade]) {
      byGrade[mod.grade].moduleJp += mod.jpAllocation;
      byGrade[mod.grade].moduleCount += 1;
    }
  }

  return {
    totalWeeklyJp,
    totalSlots,
    byDay,
    bySemester,
    byGrade,
  };
}

export function summarizeCalendarEvents(events: AcademicEvent[]): {
  totalEvents: number;
  effectiveDays: number;
  nonTeachingDays: number;
  assessmentEvents: number;
} {
  let effectiveDays = 0;
  let nonTeachingDays = 0;
  let assessmentEvents = 0;

  for (const ev of events) {
    const days = countEventDays(ev.startDate, ev.endDate);
    if (ev.category === 'efektif') effectiveDays += days;
    if (ev.category === 'libur' || ev.affectsTeaching) nonTeachingDays += days;
    if (ev.category === 'asesmen') assessmentEvents += 1;
  }

  return {
    totalEvents: events.length,
    effectiveDays,
    nonTeachingDays,
    assessmentEvents,
  };
}
