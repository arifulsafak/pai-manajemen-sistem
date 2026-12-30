import {
  DEFAULT_ENRICHMENT_BONUS,
  DEFAULT_KKTP_SCORE,
  ISO_DATE_PATTERN,
} from './constants';
import type {
  Assessment,
  AssessmentFormInput,
  AttendanceCode,
  AttendanceSummary,
  BulkScoreEntry,
  LearningObjective,
  QuestionBankFormInput,
  RubricCriterion,
  Score,
  ScoreChangeType,
  ScoreStatus,
  Student,
  TeachingJournal,
  TeachingJournalFormInput,
} from '../types';

export function computeAttendanceSummary(
  records: Record<string, AttendanceCode>
): AttendanceSummary {
  let hadir = 0;
  let sakit = 0;
  let izin = 0;
  let alpha = 0;

  for (const code of Object.values(records)) {
    if (code === 'H') hadir += 1;
    else if (code === 'S') sakit += 1;
    else if (code === 'I') izin += 1;
    else if (code === 'A') alpha += 1;
  }

  return {
    hadir,
    sakit,
    izin,
    alpha,
    total: hadir + sakit + izin + alpha,
  };
}

export interface ScoreOutcome {
  finalScore: number;
  status: ScoreStatus;
}

/**
 * Computes final score and mastery status against configurable KKTP.
 * - If rawScore >= kktpScore + min(DEFAULT_ENRICHMENT_BONUS, maxScore - kktpScore) -> 'pengayaan'
 * - Else if finalScore >= kktpScore -> 'tuntas'
 * - Else -> 'belum_tuntas'
 * When remedial is active and remedialScore is higher than rawScore, finalScore uses
 * the standard Indonesian KKTP rule (capped at kktpScore when rawScore < kktpScore)
 * so remedial lifts a student to mastery without inflating above initial passing peers.
 */
export function computeScoreOutcome(
  rawScore: number,
  hasRemedial: boolean,
  remedialScore: number,
  kktpScore: number = DEFAULT_KKTP_SCORE,
  maxScore: number = 100
): ScoreOutcome {
  const safeMax = Math.max(1, Math.min(100, maxScore));
  const safeKktp = Math.max(0, Math.min(safeMax, kktpScore));
  const safeRaw = Math.max(0, Math.min(safeMax, Number.isFinite(rawScore) ? rawScore : 0));
  const safeRem = Math.max(
    0,
    Math.min(safeMax, Number.isFinite(remedialScore) ? remedialScore : 0)
  );

  let finalScore = safeRaw;
  if (hasRemedial && safeRaw < safeKktp && safeRem > safeRaw) {
    finalScore = Math.min(safeRem, safeKktp);
  }

  finalScore = Math.round(finalScore * 100) / 100;

  const enrichmentThreshold =
    safeKktp + Math.min(DEFAULT_ENRICHMENT_BONUS, Math.max(0, safeMax - safeKktp));

  let status: ScoreStatus;
  if (safeRaw >= enrichmentThreshold && safeMax > safeKktp) {
    status = 'pengayaan';
  } else if (finalScore >= safeKktp) {
    status = 'tuntas';
  } else {
    status = 'belum_tuntas';
  }

  return { finalScore, status };
}

export function determineScoreChangeType(
  previous: Score | undefined,
  nextRaw: number,
  nextHasRemedial: boolean,
  nextRemedialScore: number,
  nextStatus: ScoreStatus
): ScoreChangeType {
  if (!previous) return 'input';
  if (
    nextHasRemedial &&
    (!previous.hasRemedial || nextRemedialScore !== previous.remedialScore)
  ) {
    return 'remedial';
  }
  if (nextStatus === 'pengayaan' && previous.status !== 'pengayaan' && nextRaw >= previous.rawScore) {
    return 'pengayaan';
  }
  return 'koreksi';
}

export function makeScoreDocId(assessmentId: string, studentId: string): string {
  return `${assessmentId}_${studentId}`.slice(0, 200);
}

// ------------------------------------------------------------------
// Form Validators (synchronized with firestore.rules limits)
// ------------------------------------------------------------------
export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateTeachingJournalForm(
  input: TeachingJournalFormInput
): ValidationResult {
  const errors: Record<string, string> = {};

  if (!ISO_DATE_PATTERN.test(input.date.trim())) {
    errors.date = 'Tanggal wajib diisi dengan format YYYY-MM-DD.';
  }
  if (!input.classId.trim()) {
    errors.classId = 'Pilih kelas yang diajar.';
  }
  if (!Number.isInteger(input.jpCount) || input.jpCount < 1 || input.jpCount > 10) {
    errors.jpCount = 'Jumlah JP harus berupa bilangan bulat 1–10.';
  }
  if (!input.learningObjectiveId.trim()) {
    errors.learningObjectiveId = 'Pilih Tujuan Pembelajaran (TP).';
  }
  const titleLen = input.materialTitle.trim().length;
  if (titleLen < 2 || titleLen > 160) {
    errors.materialTitle = 'Materi pokok wajib 2–160 karakter.';
  }
  const methodLen = input.method.trim().length;
  if (methodLen < 2 || methodLen > 160) {
    errors.method = 'Metode pembelajaran wajib 2–160 karakter.';
  }
  const actLen = input.activities.trim().length;
  if (actLen < 5 || actLen > 2500) {
    errors.activities = 'Ringkasan aktivitas wajib 5–2500 karakter.';
  }
  if (input.reflection.trim().length > 1500) {
    errors.reflection = 'Refleksi maksimal 1500 karakter.';
  }
  if (input.followUp.trim().length > 1500) {
    errors.followUp = 'Tindak lanjut maksimal 1500 karakter.';
  }
  if (Object.keys(input.attendanceRecords).length > 100) {
    errors.attendance = 'Maksimal 100 catatan kehadiran per jurnal.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateQuestionBankForm(
  input: QuestionBankFormInput
): ValidationResult {
  const errors: Record<string, string> = {};

  if (!input.learningObjectiveId.trim()) {
    errors.learningObjectiveId = 'Pilih TP acuan kisi-kisi.';
  }
  const indLen = input.indicator.trim().length;
  if (indLen < 3 || indLen > 300) {
    errors.indicator = 'Indikator soal wajib 3–300 karakter.';
  }
  const promptLen = input.prompt.trim().length;
  if (promptLen < 3 || promptLen > 2000) {
    errors.prompt = 'Pertanyaan / instruksi soal wajib 3–2000 karakter.';
  }
  if (input.questionType === 'pg') {
    const filledOptions = input.options.filter((o) => o.trim().length > 0);
    if (filledOptions.length < 2) {
      errors.options = 'Pilihan ganda minimal memiliki 2 opsi jawaban.';
    }
    if (input.options.length > 5) {
      errors.options = 'Maksimal 5 opsi jawaban.';
    }
  }
  if (input.answerKey.trim().length > 1000) {
    errors.answerKey = 'Kunci jawaban maksimal 1000 karakter.';
  }
  if (!Number.isInteger(input.maxScore) || input.maxScore < 1 || input.maxScore > 100) {
    errors.maxScore = 'Skor maksimal harus bilangan bulat 1–100.';
  }
  if (input.sourceReference.trim().length > 200) {
    errors.sourceReference = 'Referensi sumber maksimal 200 karakter.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateRubricCriteria(criteria: RubricCriterion[]): string | null {
  if (criteria.length > 15) return 'Maksimal 15 kriteria rubrik.';
  for (let i = 0; i < criteria.length; i += 1) {
    const item = criteria[i];
    if (!item.criterion.trim()) {
      return `Kriteria rubrik baris ${i + 1} belum diisi.`;
    }
    if (!Number.isFinite(item.maxPoints) || item.maxPoints < 1 || item.maxPoints > 100) {
      return `Skor maksimal rubrik baris ${i + 1} harus 1–100.`;
    }
  }
  return null;
}

export function validateAssessmentForm(input: AssessmentFormInput): ValidationResult {
  const errors: Record<string, string> = {};

  const titleLen = input.title.trim().length;
  if (titleLen < 3 || titleLen > 160) {
    errors.title = 'Judul asesmen wajib 3–160 karakter.';
  }
  if (!input.classId.trim()) {
    errors.classId = 'Pilih kelas sasaran.';
  }
  if (!input.learningObjectiveId.trim()) {
    errors.learningObjectiveId = 'Pilih Tujuan Pembelajaran (TP).';
  }
  if (!ISO_DATE_PATTERN.test(input.date.trim())) {
    errors.date = 'Tanggal asesmen wajib berformat YYYY-MM-DD.';
  }
  if (!Number.isInteger(input.maxScore) || input.maxScore < 1 || input.maxScore > 100) {
    errors.maxScore = 'Skor maksimal wajib bilangan bulat 1–100.';
  }
  if (
    !Number.isInteger(input.kktpScore) ||
    input.kktpScore < 0 ||
    input.kktpScore > input.maxScore
  ) {
    errors.kktpScore = `KKTP harus bilangan bulat 0–${Math.max(1, input.maxScore)}.`;
  }
  if (!Number.isInteger(input.weight) || input.weight < 1 || input.weight > 100) {
    errors.weight = 'Bobot nilai harus bilangan bulat 1–100.';
  }
  if (input.description.trim().length > 1000) {
    errors.description = 'Deskripsi maksimal 1000 karakter.';
  }
  const rubricError = validateRubricCriteria(input.rubricCriteria);
  if (rubricError) {
    errors.rubricCriteria = rubricError;
  }
  if (input.questionIds.length > 100) {
    errors.questionIds = 'Maksimal 100 soal dapat ditautkan ke satu asesmen.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateBulkScoreEntries(
  entries: BulkScoreEntry[],
  maxScore: number
): ValidationResult {
  const errors: Record<string, string> = {};
  const safeMax = Math.max(1, Math.min(100, maxScore));

  for (const entry of entries) {
    if (!Number.isFinite(entry.rawScore) || entry.rawScore < 0 || entry.rawScore > safeMax) {
      errors[entry.studentId] = `Nilai awal ${entry.studentName} harus 0–${safeMax}.`;
      continue;
    }
    if (
      entry.hasRemedial &&
      (!Number.isFinite(entry.remedialScore) ||
        entry.remedialScore < 0 ||
        entry.remedialScore > safeMax)
    ) {
      errors[entry.studentId] = `Nilai remedial ${entry.studentName} harus 0–${safeMax}.`;
      continue;
    }
    if (entry.reason.trim().length > 200) {
      errors[entry.studentId] = `Alasan perubahan ${entry.studentName} maksimal 200 karakter.`;
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

// ------------------------------------------------------------------
// Analytics & Class Recap Helpers
// ------------------------------------------------------------------
export interface JournalStats {
  totalSessions: number;
  totalJp: number;
  averageAttendancePct: number;
  totalHadir: number;
  totalSakit: number;
  totalIzin: number;
  totalAlpha: number;
  classCount: number;
}

export function computeJournalStats(journals: TeachingJournal[]): JournalStats {
  let totalJp = 0;
  let totalHadir = 0;
  let totalSakit = 0;
  let totalIzin = 0;
  let totalAlpha = 0;
  let totalStudentsRecorded = 0;
  const classIds = new Set<string>();

  for (const j of journals) {
    totalJp += j.jpCount || 0;
    totalHadir += j.attendanceSummary?.hadir || 0;
    totalSakit += j.attendanceSummary?.sakit || 0;
    totalIzin += j.attendanceSummary?.izin || 0;
    totalAlpha += j.attendanceSummary?.alpha || 0;
    totalStudentsRecorded += j.attendanceSummary?.total || 0;
    if (j.classId) classIds.add(j.classId);
  }

  const averageAttendancePct =
    totalStudentsRecorded > 0
      ? Math.round((totalHadir / totalStudentsRecorded) * 1000) / 10
      : 0;

  return {
    totalSessions: journals.length,
    totalJp,
    averageAttendancePct,
    totalHadir,
    totalSakit,
    totalIzin,
    totalAlpha,
    classCount: classIds.size,
  };
}

export interface TpAnalyticRow {
  tpId: string;
  code: string;
  description: string;
  element: string;
  grade: number;
  semester: 'ganjil' | 'genap';
  assessmentCount: number;
  scoreCount: number;
  averageScore: number;
  tuntasCount: number;
  pengayaanCount: number;
  remedialCount: number;
  passRatePct: number;
}

export function computeTpAnalytics(
  tps: LearningObjective[],
  assessments: Assessment[],
  scores: Score[]
): TpAnalyticRow[] {
  const assessmentCountByTp = new Map<string, number>();
  for (const a of assessments) {
    assessmentCountByTp.set(
      a.learningObjectiveId,
      (assessmentCountByTp.get(a.learningObjectiveId) || 0) + 1
    );
  }

  const scoresByTp = new Map<string, Score[]>();
  for (const s of scores) {
    const arr = scoresByTp.get(s.learningObjectiveId) || [];
    arr.push(s);
    scoresByTp.set(s.learningObjectiveId, arr);
  }

  return tps
    .map((tp) => {
      const list = scoresByTp.get(tp.id) || [];
      const scoreCount = list.length;
      const sum = list.reduce((acc, s) => acc + s.finalScore, 0);
      const tuntasCount = list.filter((s) => s.status === 'tuntas').length;
      const pengayaanCount = list.filter((s) => s.status === 'pengayaan').length;
      const remedialCount = list.filter((s) => s.status === 'belum_tuntas').length;
      const passed = tuntasCount + pengayaanCount;

      return {
        tpId: tp.id,
        code: tp.code,
        description: tp.description,
        element: tp.element,
        grade: tp.grade,
        semester: tp.semester,
        assessmentCount: assessmentCountByTp.get(tp.id) || 0,
        scoreCount,
        averageScore: scoreCount > 0 ? Math.round((sum / scoreCount) * 10) / 10 : 0,
        tuntasCount,
        pengayaanCount,
        remedialCount,
        passRatePct: scoreCount > 0 ? Math.round((passed / scoreCount) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => {
      if (a.grade !== b.grade) return a.grade - b.grade;
      return a.code.localeCompare(b.code);
    });
}

export interface ClassRecapRow {
  studentId: string;
  studentName: string;
  nis: string;
  classId: string;
  grade: number;
  scoresByAssessment: Record<string, Score>;
  weightedAverage: number;
  completedCount: number;
  missingCount: number;
  remedialCount: number;
  enrichmentCount: number;
  overallStatus: ScoreStatus | 'belum_dinilai';
}

export function computeClassRecap(
  students: Student[],
  assessments: Assessment[],
  scores: Score[]
): ClassRecapRow[] {
  const scoreMap = new Map<string, Score>();
  for (const s of scores) {
    scoreMap.set(`${s.assessmentId}_${s.studentId}`, s);
  }

  return students
    .map((stu) => {
      const scoresByAssessment: Record<string, Score> = {};
      let weightedSum = 0;
      let totalWeight = 0;
      let completedCount = 0;
      let remedialCount = 0;
      let enrichmentCount = 0;
      let kktpSum = 0;

      for (const a of assessments) {
        const sc = scoreMap.get(`${a.id}_${stu.id}`);
        if (sc) {
          scoresByAssessment[a.id] = sc;
          completedCount += 1;
          const w = a.weight > 0 ? a.weight : 1;
          weightedSum += sc.finalScore * w;
          totalWeight += w;
          kktpSum += a.kktpScore * w;
          if (sc.status === 'belum_tuntas') remedialCount += 1;
          if (sc.status === 'pengayaan') enrichmentCount += 1;
        }
      }

      const weightedAverage =
        totalWeight > 0 ? Math.round((weightedSum / totalWeight) * 10) / 10 : 0;
      const weightedKktp = totalWeight > 0 ? kktpSum / totalWeight : DEFAULT_KKTP_SCORE;
      const missingCount = Math.max(0, assessments.length - completedCount);

      let overallStatus: ScoreStatus | 'belum_dinilai' = 'belum_dinilai';
      if (completedCount > 0) {
        if (weightedAverage >= weightedKktp + DEFAULT_ENRICHMENT_BONUS) {
          overallStatus = 'pengayaan';
        } else if (weightedAverage >= weightedKktp && remedialCount === 0) {
          overallStatus = 'tuntas';
        } else {
          overallStatus = 'belum_tuntas';
        }
      }

      return {
        studentId: stu.id,
        studentName: stu.fullName,
        nis: stu.nis,
        classId: stu.currentClassId,
        grade: stu.currentGrade,
        scoresByAssessment,
        weightedAverage,
        completedCount,
        missingCount,
        remedialCount,
        enrichmentCount,
        overallStatus,
      };
    })
    .sort((a, b) => a.studentName.localeCompare(b.studentName));
}
