import type {
  Assessment,
  AssessmentType,
  LearningObjective,
  Score,
  ScoreStatus,
  SemesterType,
  Student,
} from '../types';

/**
 * Assessment types eligible for the report-card academic (summative) score.
 * Formative, diagnostic, observation, and portfolio assessments are strictly
 * supporting data and MUST NOT automatically enter the academic grade average.
 */
export const SUMMATIVE_ASSESSMENT_TYPES: readonly AssessmentType[] = [
  'sumatif',
  'praktik',
  'proyek',
] as const;

export const SUPPORTING_ASSESSMENT_TYPES: readonly AssessmentType[] = [
  'diagnostik',
  'formatif',
  'observasi',
  'portofolio',
] as const;

export function isSummativeType(type: AssessmentType): boolean {
  return SUMMATIVE_ASSESSMENT_TYPES.includes(type);
}

export function isSummativeAssessment(assessment: Pick<Assessment, 'type'>): boolean {
  return isSummativeType(assessment.type);
}

export function isSupportingAssessment(assessment: Pick<Assessment, 'type'>): boolean {
  return !isSummativeType(assessment.type);
}

export function roundTo(value: number, decimals = 1): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/**
 * Normalizes a score to a 0–100 scale so assessments with different maxScore
 * values (e.g. 50 vs 100) can be fairly combined in a weighted academic score.
 */
export function computeNormalizedScore(score: number, maxScore: number): number {
  if (!Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0) {
    return 0;
  }
  const clamped = Math.max(0, Math.min(maxScore, score));
  return roundTo((clamped / maxScore) * 100, 2);
}

export function getAcademicPredicate(score: number | null): {
  code: 'A' | 'B' | 'C' | 'D' | '-';
  label: string;
} {
  if (score === null || !Number.isFinite(score)) {
    return { code: '-', label: 'Belum Dinilai' };
  }
  if (score >= 90) return { code: 'A', label: 'Sangat Baik' };
  if (score >= 80) return { code: 'B', label: 'Baik' };
  if (score >= 70) return { code: 'C', label: 'Cukup' };
  return { code: 'D', label: 'Perlu Bimbingan' };
}

export interface WeightValidationItem {
  id: string;
  title: string;
  weight: number;
}

export interface NormalizedWeightItem extends WeightValidationItem {
  normalizedPct: number;
  error?: string;
}

export interface SummativeWeightValidationResult {
  valid: boolean;
  totalWeight: number;
  isExactHundred: boolean;
  warning: string | null;
  items: NormalizedWeightItem[];
  errors: Record<string, string>;
}

/**
 * Validates integer weights (1..100, matching firestore.rules) across a set of
 * summative assessments and computes each assessment's normalized percentage share.
 */
export function validateSummativeWeights(
  items: WeightValidationItem[]
): SummativeWeightValidationResult {
  const errors: Record<string, string> = {};
  let totalValidWeight = 0;

  for (const item of items) {
    if (!Number.isFinite(item.weight) || !Number.isInteger(item.weight)) {
      errors[item.id] = 'Bobot harus bilangan bulat.';
    } else if (item.weight < 1 || item.weight > 100) {
      errors[item.id] = 'Bobot wajib antara 1 sampai 100.';
    } else {
      totalValidWeight += item.weight;
    }
  }

  const normalizedItems: NormalizedWeightItem[] = items.map((item) => {
    const hasErr = Boolean(errors[item.id]);
    const normalizedPct =
      !hasErr && totalValidWeight > 0
        ? roundTo((item.weight / totalValidWeight) * 100, 1)
        : 0;
    return {
      ...item,
      normalizedPct,
      error: errors[item.id],
    };
  });

  const valid = Object.keys(errors).length === 0;
  const isExactHundred = valid && totalValidWeight === 100;
  let warning: string | null = null;
  if (items.length > 0 && valid && totalValidWeight !== 100) {
    warning = `Total bobot saat ini ${totalValidWeight} (bukan 100). Sistem akan menormalkan secara proporsional menjadi 100% saat menghitung nilai akhir akademik.`;
  }

  return {
    valid,
    totalWeight: totalValidWeight,
    isExactHundred,
    warning,
    items: normalizedItems,
    errors,
  };
}

/**
 * Produces evenly distributed integer weights that sum to 100 when possible
 * (each weight clamped to 1..100).
 */
export function computeEqualWeights(count: number): number[] {
  if (count <= 0) return [];
  if (count > 100) return Array.from({ length: count }, () => 1);
  const base = Math.floor(100 / count);
  const remainder = 100 - base * count;
  return Array.from({ length: count }, (_, idx) => base + (idx < remainder ? 1 : 0));
}

export interface StudentSummativeCell {
  assessmentId: string;
  scoreId: string;
  rawScore: number;
  hasRemedial: boolean;
  remedialScore: number;
  finalScore: number;
  maxScore: number;
  kktpScore: number;
  normalizedFinalScore: number;
  normalizedRawScore: number;
  status: ScoreStatus;
  revisionCount: number;
  remedialNote: string;
  enrichmentNote: string;
  feedback: string;
}

export interface StudentSummativeSummaryRow {
  studentId: string;
  studentName: string;
  nis: string;
  nisn: string;
  classId: string;
  grade: number;
  cellsByAssessment: Record<string, StudentSummativeCell>;
  /** Weighted academic score (0–100 scale) using ONLY summative assessments that have a score. */
  weightedAverage: number | null;
  /** Weighted average BEFORE remedial (using rawScore normalized to 0–100). */
  rawWeightedAverage: number | null;
  /** Sum of weights of summative assessments that were scored for this student. */
  totalWeightUsed: number;
  /** Sum of weights of ALL summative assessments in scope. */
  totalWeightAvailable: number;
  completedSummativeCount: number;
  missingSummativeCount: number;
  remedialActiveCount: number;
  remedialCompletedCount: number;
  enrichmentCount: number;
  /** Count of formative/diagnostic/observation/portfolio scores (supporting data ONLY). */
  supportingScoreCount: number;
  /** Simple average of supporting formative scores (0–100 normalized) for reference only. */
  supportingAverageRef: number | null;
  overallStatus: ScoreStatus | 'belum_dinilai';
  predicate: { code: 'A' | 'B' | 'C' | 'D' | '-'; label: string };
}

export function computeStudentSummativeSummary(
  students: Student[],
  allAssessments: Assessment[],
  scores: Score[],
  options?: {
    classId?: string;
    semester?: SemesterType;
  }
): {
  summativeAssessments: Assessment[];
  supportingAssessments: Assessment[];
  rows: StudentSummativeSummaryRow[];
} {
  const scopedAssessments = allAssessments.filter((a) => {
    if (options?.classId && a.classId !== options.classId) return false;
    if (options?.semester && a.semester !== options.semester) return false;
    return true;
  });

  const summativeAssessments = scopedAssessments
    .filter(isSummativeAssessment)
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));

  const supportingAssessments = scopedAssessments
    .filter(isSupportingAssessment)
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));

  const summativeIds = new Set(summativeAssessments.map((a) => a.id));
  const supportingMap = new Map(supportingAssessments.map((a) => [a.id, a]));
  const totalWeightAvailable = summativeAssessments.reduce(
    (sum, a) => sum + (a.weight > 0 ? a.weight : 0),
    0
  );

  // Index scores by studentId -> assessmentId for O(1) lookup
  const scoreIndex = new Map<string, Map<string, Score>>();
  for (const s of scores) {
    if (!scoreIndex.has(s.studentId)) {
      scoreIndex.set(s.studentId, new Map());
    }
    scoreIndex.get(s.studentId)!.set(s.assessmentId, s);
  }

  const scopedStudents = students
    .filter((stu) => {
      if (!stu.isActive) return false;
      if (options?.classId && stu.currentClassId !== options.classId) return false;
      return true;
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  const rows: StudentSummativeSummaryRow[] = scopedStudents.map((stu) => {
    const stuScores = scoreIndex.get(stu.id);
    const cellsByAssessment: Record<string, StudentSummativeCell> = {};

    let weightedSum = 0;
    let rawWeightedSum = 0;
    let totalWeightUsed = 0;
    let completedSummativeCount = 0;
    let remedialActiveCount = 0;
    let remedialCompletedCount = 0;
    let enrichmentCount = 0;

    for (const a of summativeAssessments) {
      if (!summativeIds.has(a.id)) continue;
      const sc = stuScores?.get(a.id);
      if (!sc) continue;

      const normFinal = computeNormalizedScore(sc.finalScore, a.maxScore);
      const normRaw = computeNormalizedScore(sc.rawScore, a.maxScore);
      const w = a.weight > 0 ? a.weight : 1;

      cellsByAssessment[a.id] = {
        assessmentId: a.id,
        scoreId: sc.id,
        rawScore: sc.rawScore,
        hasRemedial: sc.hasRemedial,
        remedialScore: sc.remedialScore,
        finalScore: sc.finalScore,
        maxScore: a.maxScore,
        kktpScore: a.kktpScore,
        normalizedFinalScore: normFinal,
        normalizedRawScore: normRaw,
        status: sc.status,
        revisionCount: sc.revisionCount,
        remedialNote: sc.remedialNote,
        enrichmentNote: sc.enrichmentNote,
        feedback: sc.feedback,
      };

      weightedSum += normFinal * w;
      rawWeightedSum += normRaw * w;
      totalWeightUsed += w;
      completedSummativeCount += 1;

      if (sc.status === 'belum_tuntas') remedialActiveCount += 1;
      if (sc.hasRemedial) remedialCompletedCount += 1;
      if (sc.status === 'pengayaan') enrichmentCount += 1;
    }

    // Supporting (formative/diagnostic/observasi/portofolio) — strictly reference only
    let supportingScoreCount = 0;
    let supportingNormSum = 0;
    if (stuScores) {
      for (const [asmId, sc] of stuScores.entries()) {
        const supAsm = supportingMap.get(asmId);
        if (!supAsm) continue;
        supportingScoreCount += 1;
        supportingNormSum += computeNormalizedScore(sc.finalScore, supAsm.maxScore);
      }
    }

    const weightedAverage =
      totalWeightUsed > 0 ? roundTo(weightedSum / totalWeightUsed, 1) : null;
    const rawWeightedAverage =
      totalWeightUsed > 0 ? roundTo(rawWeightedSum / totalWeightUsed, 1) : null;
    const supportingAverageRef =
      supportingScoreCount > 0
        ? roundTo(supportingNormSum / supportingScoreCount, 1)
        : null;

    let overallStatus: ScoreStatus | 'belum_dinilai' = 'belum_dinilai';
    if (completedSummativeCount > 0) {
      if (remedialActiveCount > 0) {
        overallStatus = 'belum_tuntas';
      } else if (weightedAverage !== null && weightedAverage >= 90) {
        overallStatus = 'pengayaan';
      } else {
        overallStatus = 'tuntas';
      }
    }

    return {
      studentId: stu.id,
      studentName: stu.fullName,
      nis: stu.nis,
      nisn: stu.nisn,
      classId: stu.currentClassId,
      grade: stu.currentGrade,
      cellsByAssessment,
      weightedAverage,
      rawWeightedAverage,
      totalWeightUsed,
      totalWeightAvailable,
      completedSummativeCount,
      missingSummativeCount: Math.max(
        0,
        summativeAssessments.length - completedSummativeCount
      ),
      remedialActiveCount,
      remedialCompletedCount,
      enrichmentCount,
      supportingScoreCount,
      supportingAverageRef,
      overallStatus,
      predicate: getAcademicPredicate(weightedAverage),
    };
  });

  return { summativeAssessments, supportingAssessments, rows };
}

export interface ClassSummativeOverview {
  totalStudents: number;
  scoredStudents: number;
  unscoredStudents: number;
  summativeAssessmentCount: number;
  classAverage: number | null;
  highestScore: number | null;
  lowestScore: number | null;
  tuntasStudents: number;
  pengayaanStudents: number;
  needsRemedialStudents: number;
  hadRemedialScoreCount: number;
  passRatePct: number;
  completionRatePct: number;
}

export function computeClassSummativeOverview(
  rows: StudentSummativeSummaryRow[],
  summativeAssessments: Assessment[]
): ClassSummativeOverview {
  const totalStudents = rows.length;
  const averages = rows
    .map((r) => r.weightedAverage)
    .filter((v): v is number => v !== null);
  const scoredStudents = averages.length;
  const unscoredStudents = Math.max(0, totalStudents - scoredStudents);

  const classAverage =
    scoredStudents > 0
      ? roundTo(averages.reduce((a, b) => a + b, 0) / scoredStudents, 1)
      : null;
  const highestScore = scoredStudents > 0 ? Math.max(...averages) : null;
  const lowestScore = scoredStudents > 0 ? Math.min(...averages) : null;

  const tuntasStudents = rows.filter((r) => r.overallStatus === 'tuntas').length;
  const pengayaanStudents = rows.filter((r) => r.overallStatus === 'pengayaan').length;
  const needsRemedialStudents = rows.filter(
    (r) => r.overallStatus === 'belum_tuntas'
  ).length;
  const hadRemedialScoreCount = rows.reduce(
    (sum, r) => sum + r.remedialCompletedCount,
    0
  );

  const passCount = tuntasStudents + pengayaanStudents;
  const passRatePct =
    scoredStudents > 0 ? roundTo((passCount / scoredStudents) * 100, 1) : 0;
  const completionRatePct =
    totalStudents > 0 ? roundTo((scoredStudents / totalStudents) * 100, 1) : 0;

  return {
    totalStudents,
    scoredStudents,
    unscoredStudents,
    summativeAssessmentCount: summativeAssessments.length,
    classAverage,
    highestScore,
    lowestScore,
    tuntasStudents,
    pengayaanStudents,
    needsRemedialStudents,
    hadRemedialScoreCount,
    passRatePct,
    completionRatePct,
  };
}

export interface SummativeTpRow {
  tpId: string;
  code: string;
  grade: number;
  semester: SemesterType;
  element: string;
  description: string;
  assessmentCount: number;
  scoreCount: number;
  averageNormalized: number;
  tuntasCount: number;
  pengayaanCount: number;
  remedialCount: number;
  passRatePct: number;
}

export interface SummativeTpBreakdown {
  hasLinkedTp: boolean;
  tpRows: SummativeTpRow[];
  unlinkedSummativeAssessments: Assessment[];
  unlinkedScoreCount: number;
}

export function isUnlinkedTpId(tpId?: string | null): boolean {
  if (!tpId) return true;
  const trimmed = tpId.trim().toLowerCase();
  return trimmed === '' || trimmed === 'umum' || trimmed === 'tanpa-tp';
}

export function computeSummativeTpBreakdown(
  tps: LearningObjective[],
  summativeAssessments: Assessment[],
  scores: Score[]
): SummativeTpBreakdown {
  const tpMap = new Map(tps.map((t) => [t.id, t]));
  const assessmentMap = new Map(summativeAssessments.map((a) => [a.id, a]));

  const unlinkedAssessments: Assessment[] = [];
  const assessmentsByTp = new Map<string, Assessment[]>();

  for (const a of summativeAssessments) {
    if (isUnlinkedTpId(a.learningObjectiveId) || !tpMap.has(a.learningObjectiveId)) {
      unlinkedAssessments.push(a);
      continue;
    }
    if (!assessmentsByTp.has(a.learningObjectiveId)) {
      assessmentsByTp.set(a.learningObjectiveId, []);
    }
    assessmentsByTp.get(a.learningObjectiveId)!.push(a);
  }

  const scoresByTp = new Map<string, Array<{ score: Score; maxScore: number }>>();
  let unlinkedScoreCount = 0;

  for (const s of scores) {
    const a = assessmentMap.get(s.assessmentId);
    if (!a) continue;
    if (isUnlinkedTpId(a.learningObjectiveId) || !tpMap.has(a.learningObjectiveId)) {
      unlinkedScoreCount += 1;
      continue;
    }
    if (!scoresByTp.has(a.learningObjectiveId)) {
      scoresByTp.set(a.learningObjectiveId, []);
    }
    scoresByTp.get(a.learningObjectiveId)!.push({ score: s, maxScore: a.maxScore });
  }

  const tpRows: SummativeTpRow[] = [];
  for (const [tpId, asmList] of assessmentsByTp.entries()) {
    const tp = tpMap.get(tpId);
    if (!tp) continue;
    const entries = scoresByTp.get(tpId) || [];
    const scoreCount = entries.length;
    const normSum = entries.reduce(
      (sum, e) => sum + computeNormalizedScore(e.score.finalScore, e.maxScore),
      0
    );
    const tuntasCount = entries.filter((e) => e.score.status === 'tuntas').length;
    const pengayaanCount = entries.filter((e) => e.score.status === 'pengayaan').length;
    const remedialCount = entries.filter((e) => e.score.status === 'belum_tuntas').length;

    tpRows.push({
      tpId,
      code: tp.code,
      grade: tp.grade,
      semester: tp.semester,
      element: tp.element,
      description: tp.description,
      assessmentCount: asmList.length,
      scoreCount,
      averageNormalized: scoreCount > 0 ? roundTo(normSum / scoreCount, 1) : 0,
      tuntasCount,
      pengayaanCount,
      remedialCount,
      passRatePct:
        scoreCount > 0
          ? roundTo(((tuntasCount + pengayaanCount) / scoreCount) * 100, 1)
          : 0,
    });
  }

  tpRows.sort((a, b) => a.grade - b.grade || a.code.localeCompare(b.code));

  return {
    hasLinkedTp: tpRows.length > 0,
    tpRows,
    unlinkedSummativeAssessments: unlinkedAssessments,
    unlinkedScoreCount,
  };
}
