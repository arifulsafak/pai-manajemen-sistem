import { detectLabelingTerms } from './attitudeUtils';
import { getAcademicPredicate, roundTo } from './summativeGradeUtils';
import type { IntegratedStudentStage3Row } from './attitudeDisciplineUtils';
import type { IntegratedStudentStage4Row } from './tahfidzHabituationUtils';
import type { StudentSummativeSummaryRow } from './summativeGradeUtils';
import type {
  FinalPredicateCode,
  FinalRoundingMode,
  GradebookComponentKey,
  GradebookExemption,
  GradebookFinalReport,
  GradebookWeightConfig,
  HabituationParticipationStatus,
  NormalizationPolicy,
  SemesterType,
  Student,
} from '../types';

export const GRADEBOOK_COMPONENTS: readonly GradebookComponentKey[] = [
  'academic',
  'attitude',
  'discipline',
  'tahfidz',
  'habituation',
] as const;

export const COMPONENT_LABELS: Record<GradebookComponentKey, string> = {
  academic: 'Akademik Sumatif',
  attitude: 'Sikap (KI-1 & KI-2)',
  discipline: 'Kedisiplinan',
  tahfidz: 'Tahfidz Al-Qur\'an',
  habituation: 'Pembiasaan',
};

export const COMPONENT_SHORT_LABELS: Record<GradebookComponentKey, string> = {
  academic: 'Akademik',
  attitude: 'Sikap',
  discipline: 'Disiplin',
  tahfidz: 'Tahfidz',
  habituation: 'Pembiasaan',
};

export interface WeightPresetDefinition {
  id: string;
  label: string;
  description: string;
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
}

/**
 * Default report-card weight configuration required for PAI SDN 3 Genteng Wetan:
 * Akademik 70% | Sikap 10% | Kedisiplinan 5% | Tahfidz 10% | Pembiasaan 5%.
 */
export const DEFAULT_WEIGHT_PRESET: WeightPresetDefinition = {
  id: 'standar_pai_70_10_5_10_5',
  label: 'Standar PAI (70/10/5/10/5)',
  description:
    'Komposisi awal seimbang dengan penekanan utama pada capaian akademik sumatif serta dukungan sikap, kedisiplinan, tahfidz, dan pembiasaan.',
  academicWeight: 70,
  attitudeWeight: 10,
  disciplineWeight: 5,
  tahfidzWeight: 10,
  habituationWeight: 5,
  tahfidzQualityShare: 70,
  attitudeSpiritualShare: 50,
  normalizationPolicy: 'renormalize_available',
  roundingMode: 'nearest_int',
  kktpThreshold: 75,
};

export const WEIGHT_PRESETS: readonly WeightPresetDefinition[] = [
  DEFAULT_WEIGHT_PRESET,
  {
    id: 'praktik_tahfidz_60_10_5_20_5',
    label: 'Penguatan Tahfidz (60/10/5/20/5)',
    description:
      'Cocok untuk kelas dengan program penguatan tahfidz intensif dan target hafalan semester yang tinggi.',
    academicWeight: 60,
    attitudeWeight: 10,
    disciplineWeight: 5,
    tahfidzWeight: 20,
    habituationWeight: 5,
    tahfidzQualityShare: 65,
    attitudeSpiritualShare: 50,
    normalizationPolicy: 'renormalize_available',
    roundingMode: 'nearest_int',
    kktpThreshold: 75,
  },
  {
    id: 'karakter_60_15_10_10_5',
    label: 'Penekanan Karakter (60/15/10/10/5)',
    description:
      'Memberi porsi lebih besar pada pembentukan sikap spiritual-sosial dan kedisiplinan peserta didik.',
    academicWeight: 60,
    attitudeWeight: 15,
    disciplineWeight: 10,
    tahfidzWeight: 10,
    habituationWeight: 5,
    tahfidzQualityShare: 70,
    attitudeSpiritualShare: 50,
    normalizationPolicy: 'renormalize_available',
    roundingMode: 'nearest_int',
    kktpThreshold: 75,
  },
] as const;

export const HABITUATION_STATUS_SCORE_MAP: Record<
  Exclude<HabituationParticipationStatus, 'btd'>,
  number
> = {
  rutin: 95,
  sering: 85,
  mulai: 75,
  perlu_bimbingan: 65,
};

export interface WeightConfigValues {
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
}

export function extractWeightValues(
  config?: Partial<WeightConfigValues> | null
): WeightConfigValues {
  return {
    presetLabel: config?.presetLabel || DEFAULT_WEIGHT_PRESET.label,
    academicWeight: config?.academicWeight ?? DEFAULT_WEIGHT_PRESET.academicWeight,
    attitudeWeight: config?.attitudeWeight ?? DEFAULT_WEIGHT_PRESET.attitudeWeight,
    disciplineWeight:
      config?.disciplineWeight ?? DEFAULT_WEIGHT_PRESET.disciplineWeight,
    tahfidzWeight: config?.tahfidzWeight ?? DEFAULT_WEIGHT_PRESET.tahfidzWeight,
    habituationWeight:
      config?.habituationWeight ?? DEFAULT_WEIGHT_PRESET.habituationWeight,
    tahfidzQualityShare:
      config?.tahfidzQualityShare ?? DEFAULT_WEIGHT_PRESET.tahfidzQualityShare,
    attitudeSpiritualShare:
      config?.attitudeSpiritualShare ??
      DEFAULT_WEIGHT_PRESET.attitudeSpiritualShare,
    normalizationPolicy:
      config?.normalizationPolicy ?? DEFAULT_WEIGHT_PRESET.normalizationPolicy,
    roundingMode: config?.roundingMode ?? DEFAULT_WEIGHT_PRESET.roundingMode,
    kktpThreshold: config?.kktpThreshold ?? DEFAULT_WEIGHT_PRESET.kktpThreshold,
  };
}

export function getComponentConfiguredWeight(
  weights: WeightConfigValues,
  component: GradebookComponentKey
): number {
  switch (component) {
    case 'academic':
      return weights.academicWeight;
    case 'attitude':
      return weights.attitudeWeight;
    case 'discipline':
      return weights.disciplineWeight;
    case 'tahfidz':
      return weights.tahfidzWeight;
    case 'habituation':
      return weights.habituationWeight;
  }
}

export function sanitizeIdSegment(raw: string): string {
  return (raw || 'all')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 60);
}

export function makeWeightConfigId(
  academicYearId: string,
  semester: SemesterType,
  classId: string
): string {
  const scope = classId.trim() ? sanitizeIdSegment(classId) : 'default';
  return `wcfg_${sanitizeIdSegment(academicYearId)}_${semester}_${scope}`.slice(
    0,
    120
  );
}

export function makeExemptionId(
  academicYearId: string,
  semester: SemesterType,
  studentId: string,
  component: GradebookComponentKey
): string {
  return `exm_${sanitizeIdSegment(academicYearId)}_${semester}_${sanitizeIdSegment(studentId)}_${component}`.slice(
    0,
    120
  );
}

export function makeFinalReportId(
  academicYearId: string,
  semester: SemesterType,
  studentId: string
): string {
  return `frp_${sanitizeIdSegment(academicYearId)}_${semester}_${sanitizeIdSegment(studentId)}`.slice(
    0,
    120
  );
}

export interface WeightValidationResult {
  valid: boolean;
  total: number;
  errors: string[];
}

export function validateWeightConfig(values: WeightConfigValues): WeightValidationResult {
  const errors: string[] = [];
  const mainFields: Array<{ label: string; value: number }> = [
    { label: 'Akademik Sumatif', value: values.academicWeight },
    { label: 'Sikap (KI-1 & KI-2)', value: values.attitudeWeight },
    { label: 'Kedisiplinan', value: values.disciplineWeight },
    { label: 'Tahfidz', value: values.tahfidzWeight },
    { label: 'Pembiasaan', value: values.habituationWeight },
  ];

  let total = 0;
  for (const field of mainFields) {
    if (!Number.isFinite(field.value) || !Number.isInteger(field.value)) {
      errors.push(`Bobot ${field.label} harus berupa bilangan bulat.`);
    } else if (field.value < 0 || field.value > 100) {
      errors.push(`Bobot ${field.label} wajib berada di rentang 0–100%.`);
    } else {
      total += field.value;
    }
  }

  if (total !== 100) {
    errors.push(`Total kelima bobot saat ini ${total}%, harus tepat 100%.`);
  }

  if (
    !Number.isInteger(values.tahfidzQualityShare) ||
    values.tahfidzQualityShare < 0 ||
    values.tahfidzQualityShare > 100
  ) {
    errors.push('Porsi kualitas tahfidz harus bilangan bulat 0–100%.');
  }

  if (
    !Number.isInteger(values.attitudeSpiritualShare) ||
    values.attitudeSpiritualShare < 0 ||
    values.attitudeSpiritualShare > 100
  ) {
    errors.push('Porsi KI-1 Sikap Spiritual harus bilangan bulat 0–100%.');
  }

  if (
    !Number.isInteger(values.kktpThreshold) ||
    values.kktpThreshold < 0 ||
    values.kktpThreshold > 100
  ) {
    errors.push('Batas KKTP harus bilangan bulat 0–100.');
  }

  const trimmedLabel = values.presetLabel.trim();
  if (trimmedLabel.length < 2 || trimmedLabel.length > 80) {
    errors.push('Nama konfigurasi bobot wajib 2–80 karakter.');
  }

  return {
    valid: errors.length === 0,
    total,
    errors,
  };
}

export function formatWeightSummary(weights: WeightConfigValues): string {
  return `Akd ${weights.academicWeight}% • Skp ${weights.attitudeWeight}% • Dsp ${weights.disciplineWeight}% • Thf ${weights.tahfidzWeight}% • Pmb ${weights.habituationWeight}%`;
}

export function formatEffectiveWeightsSummary(
  effectiveWeights: Record<GradebookComponentKey, number>,
  exemptComponents: GradebookComponentKey[]
): string {
  const parts: string[] = [];
  for (const key of GRADEBOOK_COMPONENTS) {
    if (exemptComponents.includes(key)) {
      parts.push(`${COMPONENT_SHORT_LABELS[key]} Pengecualian`);
    } else if (effectiveWeights[key] > 0) {
      parts.push(`${COMPONENT_SHORT_LABELS[key]} ${roundTo(effectiveWeights[key], 1)}%`);
    }
  }
  return parts.length > 0 ? parts.join(' • ') : 'Belum ada bobot aktif';
}

export function resolveActiveWeightConfig(
  configs: GradebookWeightConfig[],
  academicYearId: string,
  semester: SemesterType,
  classId: string
): {
  config: GradebookWeightConfig | null;
  values: WeightConfigValues;
  scope: 'class' | 'semester_default' | 'preset_default';
  version: number;
} {
  const classMatch = classId
    ? configs.find(
        (c) =>
          c.academicYearId === academicYearId &&
          c.semester === semester &&
          c.classId === classId
      )
    : undefined;
  if (classMatch) {
    return {
      config: classMatch,
      values: extractWeightValues(classMatch),
      scope: 'class',
      version: classMatch.version,
    };
  }

  const defaultMatch = configs.find(
    (c) =>
      c.academicYearId === academicYearId &&
      c.semester === semester &&
      (!c.classId || c.classId === '')
  );
  if (defaultMatch) {
    return {
      config: defaultMatch,
      values: extractWeightValues(defaultMatch),
      scope: 'semester_default',
      version: defaultMatch.version,
    };
  }

  return {
    config: null,
    values: extractWeightValues(DEFAULT_WEIGHT_PRESET),
    scope: 'preset_default',
    version: 1,
  };
}

export interface ComponentScoreResolution {
  score: number | null;
  sourceLabel: string;
  detailNote: string;
}

export interface ComponentScoreMap {
  academic: ComponentScoreResolution;
  attitude: ComponentScoreResolution;
  discipline: ComponentScoreResolution;
  tahfidz: ComponentScoreResolution;
  habituation: ComponentScoreResolution;
}

/**
 * Converts Stage 2, 3, and 4 evidence into 0–100 component scores.
 * Missing/BTD data strictly remains `null` — NEVER converted to `0`.
 */
export function resolveStudentComponentScores(params: {
  stage2?: StudentSummativeSummaryRow | null;
  stage3?: IntegratedStudentStage3Row | null;
  stage4?: IntegratedStudentStage4Row | null;
  weights: Pick<WeightConfigValues, 'tahfidzQualityShare' | 'attitudeSpiritualShare'>;
}): ComponentScoreMap {
  const { stage2, stage3, stage4, weights } = params;

  // 1. Academic Summative (Stage 2)
  const academicScore =
    stage2 && stage2.weightedAverage !== null && Number.isFinite(stage2.weightedAverage)
      ? roundTo(Math.max(0, Math.min(100, stage2.weightedAverage)), 2)
      : null;
  const academic: ComponentScoreResolution = {
    score: academicScore,
    sourceLabel: academicScore !== null ? 'Rekap Akademik Sumatif (Tahap 2)' : 'BTD',
    detailNote:
      academicScore !== null
        ? `${stage2?.completedSummativeCount || 0} asesmen sumatif dinilai`
        : 'Belum ada nilai asesmen sumatif yang tercatat.',
  };

  // 2. Attitude KI-1 & KI-2 (Stage 3 — 1..4 converted to 0..100)
  const spAvg = stage3?.attitude.spiritualAverage ?? null;
  const soAvg = stage3?.attitude.socialAverage ?? null;
  const sp100 = spAvg !== null ? roundTo(spAvg * 25, 2) : null;
  const so100 = soAvg !== null ? roundTo(soAvg * 25, 2) : null;
  let attitudeScore: number | null = null;
  let attitudeNote = 'Belum ada observasi sikap spiritual atau sosial yang dinilai.';

  if (sp100 !== null && so100 !== null) {
    const spShare = weights.attitudeSpiritualShare / 100;
    const soShare = 1 - spShare;
    attitudeScore = roundTo(sp100 * spShare + so100 * soShare, 2);
    attitudeNote = `KI-1 ${roundTo(sp100, 1)} (${weights.attitudeSpiritualShare}%) + KI-2 ${roundTo(so100, 1)} (${100 - weights.attitudeSpiritualShare}%)`;
  } else if (sp100 !== null) {
    attitudeScore = sp100;
    attitudeNote = `Hanya KI-1 tersedia (${roundTo(sp100, 1)}); KI-2 masih BTD sehingga dinormalisasi 100% dari KI-1.`;
  } else if (so100 !== null) {
    attitudeScore = so100;
    attitudeNote = `Hanya KI-2 tersedia (${roundTo(so100, 1)}); KI-1 masih BTD sehingga dinormalisasi 100% dari KI-2.`;
  }

  const attitude: ComponentScoreResolution = {
    score: attitudeScore,
    sourceLabel: attitudeScore !== null ? 'Observasi Sikap KI-1 & KI-2 (Tahap 3)' : 'BTD',
    detailNote: attitudeNote,
  };

  // 3. Discipline (Stage 3 — 1..4 converted to 0..100, sakit/izin sah already protected)
  const disc4 = stage3?.discipline.overallDisciplineScore ?? null;
  const disciplineScore =
    disc4 !== null && Number.isFinite(disc4)
      ? roundTo(Math.max(0, Math.min(100, disc4 * 25)), 2)
      : null;
  const discipline: ComponentScoreResolution = {
    score: disciplineScore,
    sourceLabel: disciplineScore !== null ? 'Presensi & Rubrik Disiplin (Tahap 3)' : 'BTD',
    detailNote:
      disciplineScore !== null
        ? `Skor ${disc4?.toFixed(2)}/4 (Sakit: ${stage3?.attendance.sakit ?? 0}, Izin Sah: ${stage3?.attendance.izinSah ?? 0}, Alpa: ${stage3?.attendance.alpa ?? 0}, Terlambat: ${stage3?.attendance.terlambat ?? 0})`
        : 'Belum ada data presensi atau rubrik kedisiplinan.',
  };

  // 4. Tahfidz (Stage 4 — quality vs target completion)
  const q100 = stage4?.quality.overallAverage100 ?? null;
  const tPct = stage4?.quantity.targetCompletionPct ?? null;
  let tahfidzScore: number | null = null;
  let tahfidzNote = 'Belum ada setoran tahfidz yang terkonfirmasi.';

  if (q100 !== null && tPct !== null) {
    const qShare = weights.tahfidzQualityShare / 100;
    const tShare = 1 - qShare;
    tahfidzScore = roundTo(q100 * qShare + Math.min(100, Math.max(0, tPct)) * tShare, 2);
    tahfidzNote = `Kualitas ${roundTo(q100, 1)} (${weights.tahfidzQualityShare}%) + Capaian Target ${roundTo(tPct, 1)}% (${100 - weights.tahfidzQualityShare}%)`;
  } else if (q100 !== null) {
    tahfidzScore = roundTo(q100, 2);
    tahfidzNote = `Kualitas ${roundTo(q100, 1)} (100% digunakan karena target hafalan belum ditetapkan/BTD).`;
  } else if (tPct !== null && (stage4?.quantity.totalEntries ?? 0) > 0) {
    tahfidzScore = roundTo(Math.min(100, Math.max(0, tPct)), 2);
    tahfidzNote = `Capaian target ${roundTo(tPct, 1)}% (skor kualitas belum tersedia).`;
  }

  const tahfidz: ComponentScoreResolution = {
    score: tahfidzScore,
    sourceLabel: tahfidzScore !== null ? 'Jurnal Tahfidz Digital (Tahap 4)' : 'BTD',
    detailNote: tahfidzNote,
  };

  // 5. Habituation (Stage 4 — rubric qualityAverage4 * 25, else status map)
  const habAvg4 = stage4?.habituation.qualityAverage4 ?? null;
  const habValidCount = stage4?.habituation.validRecords ?? 0;
  const habStatus = stage4?.habituation.dominantStatus ?? 'btd';
  let habituationScore: number | null = null;
  let habituationNote = 'Belum ada catatan pembiasaan yang teramati (BTD).';

  if (habAvg4 !== null && Number.isFinite(habAvg4)) {
    habituationScore = roundTo(Math.max(0, Math.min(100, habAvg4 * 25)), 2);
    habituationNote = `Rubrik pembiasaan ${habAvg4.toFixed(2)}/4 dari ${habValidCount} catatan.`;
  } else if (habValidCount > 0 && habStatus !== 'btd') {
    habituationScore = HABITUATION_STATUS_SCORE_MAP[habStatus];
    habituationNote = `Konversi status dominan "${habStatus.replace('_', ' ')}" dari ${habValidCount} catatan.`;
  }

  const habituation: ComponentScoreResolution = {
    score: habituationScore,
    sourceLabel: habituationScore !== null ? 'Catatan Pembiasaan (Tahap 4)' : 'BTD',
    detailNote: habituationNote,
  };

  return { academic, attitude, discipline, tahfidz, habituation };
}

export interface WeightedCalculationResult {
  scores: Record<GradebookComponentKey, number | null>;
  configuredWeights: Record<GradebookComponentKey, number>;
  effectiveWeights: Record<GradebookComponentKey, number>;
  contributions: Record<GradebookComponentKey, number | null>;
  exemptComponents: GradebookComponentKey[];
  missingComponents: GradebookComponentKey[];
  usedComponents: GradebookComponentKey[];
  totalWeightAvailable: number;
  totalWeightUsed: number;
  wasRenormalized: boolean;
  blockedIncomplete: boolean;
  finalScoreRaw: number | null;
  finalScore: number | null;
  predicateCode: FinalPredicateCode;
  predicateLabel: string;
  formulaText: string;
  effectiveWeightsSummary: string;
}

export function applyRounding(value: number, mode: FinalRoundingMode): number {
  return mode === 'nearest_int' ? Math.round(value) : roundTo(value, 1);
}

/**
 * Core deterministic report-card formula engine.
 * - Never turns missing/BTD values (`null`) into `0`.
 * - Removes approved active exemptions from both numerator and denominator.
 * - When `normalizationPolicy === 'renormalize_available'`, scales remaining
 *   non-exempt available weights proportionally to 100%.
 * - When `normalizationPolicy === 'require_complete'`, blocks final score
 *   generation (`null`) if any non-exempt component with weight > 0 is missing.
 */
export function computeWeightedFinalScore(params: {
  componentScores: Record<GradebookComponentKey, number | null>;
  weights: WeightConfigValues;
  exemptComponents?: GradebookComponentKey[];
}): WeightedCalculationResult {
  const { componentScores, weights } = params;
  const exemptSet = new Set<GradebookComponentKey>(params.exemptComponents || []);

  const configuredWeights: Record<GradebookComponentKey, number> = {
    academic: weights.academicWeight,
    attitude: weights.attitudeWeight,
    discipline: weights.disciplineWeight,
    tahfidz: weights.tahfidzWeight,
    habituation: weights.habituationWeight,
  };

  const exemptComponents: GradebookComponentKey[] = [];
  const missingComponents: GradebookComponentKey[] = [];
  const usedComponents: GradebookComponentKey[] = [];

  let totalWeightAvailable = 0;
  let totalWeightUsed = 0;

  for (const key of GRADEBOOK_COMPONENTS) {
    const w = configuredWeights[key];
    const score = componentScores[key];
    if (exemptSet.has(key)) {
      exemptComponents.push(key);
      continue;
    }
    if (w > 0) {
      totalWeightAvailable += w;
      if (score !== null && Number.isFinite(score)) {
        usedComponents.push(key);
        totalWeightUsed += w;
      } else {
        missingComponents.push(key);
      }
    } else if (score === null || !Number.isFinite(score)) {
      missingComponents.push(key);
    }
  }

  const effectiveWeights: Record<GradebookComponentKey, number> = {
    academic: 0,
    attitude: 0,
    discipline: 0,
    tahfidz: 0,
    habituation: 0,
  };
  const contributions: Record<GradebookComponentKey, number | null> = {
    academic: null,
    attitude: null,
    discipline: null,
    tahfidz: null,
    habituation: null,
  };

  const requiredMissingCount = missingComponents.filter(
    (k) => configuredWeights[k] > 0 && !exemptSet.has(k)
  ).length;

  const blockedIncomplete =
    weights.normalizationPolicy === 'require_complete' && requiredMissingCount > 0;

  if (blockedIncomplete || totalWeightUsed <= 0) {
    const emptyPredicate = getAcademicPredicate(null);
    const formulaText = blockedIncomplete
      ? `Menunggu kelengkapan komponen wajib (${missingComponents
          .filter((k) => configuredWeights[k] > 0)
          .map((k) => COMPONENT_SHORT_LABELS[k])
          .join(', ')}). Data kosong tidak diubah menjadi 0.`
      : 'Belum ada komponen berdata (BTD). Nilai akhir tidak dihitung menjadi 0.';
    return {
      scores: componentScores,
      configuredWeights,
      effectiveWeights,
      contributions,
      exemptComponents,
      missingComponents,
      usedComponents,
      totalWeightAvailable,
      totalWeightUsed,
      wasRenormalized: false,
      blockedIncomplete,
      finalScoreRaw: null,
      finalScore: null,
      predicateCode: emptyPredicate.code,
      predicateLabel: emptyPredicate.label,
      formulaText,
      effectiveWeightsSummary: formatEffectiveWeightsSummary(
        effectiveWeights,
        exemptComponents
      ),
    };
  }

  const wasRenormalized = totalWeightUsed !== 100;
  let rawSum = 0;
  const formulaTerms: string[] = [];

  for (const key of usedComponents) {
    const rawW = configuredWeights[key];
    const score = componentScores[key]!;
    const effW = (rawW / totalWeightUsed) * 100;
    const contrib = (score * effW) / 100;
    effectiveWeights[key] = roundTo(effW, 2);
    contributions[key] = roundTo(contrib, 2);
    rawSum += contrib;
    formulaTerms.push(
      `(${roundTo(score, 1)} × ${roundTo(effW, 1)}%)`
    );
  }

  const finalScoreRaw = roundTo(Math.max(0, Math.min(100, rawSum)), 2);
  const finalScore = applyRounding(finalScoreRaw, weights.roundingMode);
  const pred = getAcademicPredicate(finalScore);

  const formulaPrefix = wasRenormalized
    ? `Normalisasi proporsional (bobot aktif ${totalWeightUsed}% → 100%): `
    : '';
  const formulaText = `${formulaPrefix}${formulaTerms.join(' + ')} = ${finalScoreRaw.toFixed(2)} → ${finalScore}`;

  return {
    scores: componentScores,
    configuredWeights,
    effectiveWeights,
    contributions,
    exemptComponents,
    missingComponents,
    usedComponents,
    totalWeightAvailable,
    totalWeightUsed,
    wasRenormalized,
    blockedIncomplete: false,
    finalScoreRaw,
    finalScore,
    predicateCode: pred.code,
    predicateLabel: pred.label,
    formulaText,
    effectiveWeightsSummary: formatEffectiveWeightsSummary(
      effectiveWeights,
      exemptComponents
    ),
  };
}

export function generateFinalReportDescription(params: {
  studentName: string;
  calc: WeightedCalculationResult;
  components: ComponentScoreMap;
  stage3?: IntegratedStudentStage3Row | null;
  stage4?: IntegratedStudentStage4Row | null;
  exemptions?: GradebookExemption[];
  kktpThreshold: number;
}): { text: string; labelingWarnings: string[] } {
  const { studentName, calc, components, stage3, stage4, exemptions, kktpThreshold } =
    params;

  const sentences: string[] = [];
  const labelHits = new Set<string>();

  if (calc.finalScore !== null) {
    const attainment =
      calc.finalScore >= kktpThreshold
        ? 'telah memenuhi kriteria ketercapaian tujuan pembelajaran (KKTP)'
        : 'masih memerlukan penguatan dan pendampingan bertahap untuk mencapai KKTP';
    sentences.push(
      `Ananda ${studentName} memperoleh capaian akhir PAI sebesar ${calc.finalScore} (${calc.predicateLabel}) dan ${attainment} (${kktpThreshold}).`
    );
  } else if (calc.blockedIncomplete) {
    const waiting = calc.missingComponents
      .filter((k) => calc.configuredWeights[k] > 0)
      .map((k) => COMPONENT_LABELS[k]);
    sentences.push(
      `Nilai akhir ananda ${studentName} belum dapat diterbitkan karena masih menunggu kelengkapan bukti pada komponen ${waiting.join(', ')}.`
    );
  } else {
    sentences.push(
      `Belum tersedia bukti penilaian yang memadai (BTD) untuk menetapkan nilai akhir PAI ananda ${studentName} pada semester ini.`
    );
  }

  // Academic highlight
  if (components.academic.score !== null) {
    const acd = roundTo(components.academic.score, 1);
    sentences.push(
      `Pada ranah akademik sumatif, ananda menunjukkan capaian ${acd} (${getAcademicPredicate(acd).label.toLowerCase()}) berdasarkan ${components.academic.detailNote}.`
    );
  }

  // Attitude highlight
  if (components.attitude.score !== null) {
    const sp = stage3?.attitude.spiritualAverage;
    const so = stage3?.attitude.socialAverage;
    const parts: string[] = [];
    if (sp !== null && sp !== undefined) {
      parts.push(`sikap spiritual (KI-1) skor ${sp.toFixed(2)}/4`);
    }
    if (so !== null && so !== undefined) {
      parts.push(`sikap sosial (KI-2) skor ${so.toFixed(2)}/4`);
    }
    sentences.push(
      `Pada pengamatan sikap, tercatat ${parts.join(' dan ')}.`
    );
  }

  // Discipline highlight
  if (components.discipline.score !== null && stage3) {
    const att = stage3.attendance;
    sentences.push(
      `Kedisiplinan tercatat dengan skor ${roundTo(components.discipline.score, 1)} (hadir ${att.hadir}, sakit ${att.sakit}, izin sah ${att.izinSah}, alpa ${att.alpa}, terlambat ${att.terlambat}).`
    );
  }

  // Tahfidz highlight
  if (components.tahfidz.score !== null && stage4) {
    const q = stage4.quality.overallAverage100;
    const verses = stage4.quantity.uniquePassedVerses;
    const surahNote =
      stage4.quantity.completedSurahNames.length > 0
        ? `, tuntas surah ${stage4.quantity.completedSurahNames.slice(0, 3).join(', ')}`
        : '';
    sentences.push(
      `Dalam program tahfidz, ananda telah menyetorkan ${verses} ayat unik lulus${surahNote}${q !== null ? ` dengan rerata kualitas ${roundTo(q, 1)}` : ''}.`
    );
  }

  // Habituation highlight
  if (components.habituation.score !== null && stage4) {
    const acts = stage4.habituation.activitiesCovered.slice(0, 3);
    const actText = acts.length > 0 ? ` pada kegiatan ${acts.join(', ')}` : '';
    sentences.push(
      `Pembiasaan keagamaan menunjukkan capaian ${roundTo(components.habituation.score, 1)}${actText}.`
    );
  }

  // Exemptions note
  const activeApprovedExemptions = (exemptions || []).filter(
    (e) => e.isActive && e.status === 'approved'
  );
  if (activeApprovedExemptions.length > 0) {
    const exLabels = activeApprovedExemptions.map(
      (e) => `${COMPONENT_LABELS[e.component]} (${e.reason})`
    );
    sentences.push(
      `Catatan pengecualian yang disetujui: ${exLabels.join('; ')}; komponen tersebut dikeluarkan dari penyebut pembobotan secara adil.`
    );
  }

  // Renormalization transparency note
  if (calc.wasRenormalized && calc.finalScore !== null) {
    const missingNames = calc.missingComponents
      .filter((k) => calc.configuredWeights[k] > 0)
      .map((k) => COMPONENT_SHORT_LABELS[k]);
    if (missingNames.length > 0) {
      sentences.push(
        `Komponen ${missingNames.join(', ')} berstatus belum tersedia (BTD) dan tidak dihitung nol; bobot komponen tersedia dinormalisasi proporsional.`
      );
    }
  }

  const text = sentences.join(' ').trim();
  for (const hit of detectLabelingTerms(text)) {
    labelHits.add(hit);
  }

  return {
    text,
    labelingWarnings: Array.from(labelHits),
  };
}

export interface FinalReportEngineRow {
  student: Student;
  className: string;
  components: ComponentScoreMap;
  calc: WeightedCalculationResult;
  activeExemptions: GradebookExemption[];
  allStudentExemptions: GradebookExemption[];
  suggestedDescription: string;
  labelingWarnings: string[];
  savedReport: GradebookFinalReport | null;
  status: 'unrecorded' | 'draft' | 'approved' | 'finalized';
  isReadyForApproval: boolean;
  isReadyForFinalize: boolean;
  hasUnsyncedTahfidz: boolean;
  isStaleComparedToSaved: boolean;
  stage2?: StudentSummativeSummaryRow | null;
  stage3?: IntegratedStudentStage3Row | null;
  stage4?: IntegratedStudentStage4Row | null;
}

export function buildFinalReportEngineRows(params: {
  students: Student[];
  classMap: Map<string, { name: string }>;
  stage2Rows: StudentSummativeSummaryRow[];
  stage3Rows: IntegratedStudentStage3Row[];
  stage4Rows: IntegratedStudentStage4Row[];
  weights: WeightConfigValues;
  configVersion: number;
  exemptions: GradebookExemption[];
  savedReports: GradebookFinalReport[];
  classId?: string;
}): FinalReportEngineRow[] {
  const {
    students,
    classMap,
    stage2Rows,
    stage3Rows,
    stage4Rows,
    weights,
    configVersion,
    exemptions,
    savedReports,
    classId,
  } = params;

  const s2Map = new Map(stage2Rows.map((r) => [r.studentId, r]));
  const s3Map = new Map(stage3Rows.map((r) => [r.studentId, r]));
  const s4Map = new Map(stage4Rows.map((r) => [r.studentId, r]));
  const savedMap = new Map(savedReports.map((r) => [r.studentId, r]));

  const scopedStudents = students
    .filter((s) => s.isActive && (!classId || s.currentClassId === classId))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  return scopedStudents.map((student) => {
    const stage2 = s2Map.get(student.id) || null;
    const stage3 = s3Map.get(student.id) || null;
    const stage4 = s4Map.get(student.id) || null;
    const savedReport = savedMap.get(student.id) || null;

    const allStudentExemptions = exemptions.filter(
      (e) => e.studentId === student.id
    );
    const activeExemptions = allStudentExemptions.filter(
      (e) => e.isActive && e.status === 'approved'
    );
    const exemptComponents = activeExemptions.map((e) => e.component);

    const components = resolveStudentComponentScores({
      stage2,
      stage3,
      stage4,
      weights,
    });

    const calc = computeWeightedFinalScore({
      componentScores: {
        academic: components.academic.score,
        attitude: components.attitude.score,
        discipline: components.discipline.score,
        tahfidz: components.tahfidz.score,
        habituation: components.habituation.score,
      },
      weights,
      exemptComponents,
    });

    const desc = generateFinalReportDescription({
      studentName: student.fullName,
      calc,
      components,
      stage3,
      stage4,
      exemptions: activeExemptions,
      kktpThreshold: weights.kktpThreshold,
    });

    const status: FinalReportEngineRow['status'] = savedReport
      ? savedReport.status
      : 'unrecorded';

    const hasUnsyncedTahfidz = (stage4?.sync.totalUnsynced ?? 0) > 0;

    const isStaleComparedToSaved = Boolean(
      savedReport &&
        savedReport.status !== 'finalized' &&
        (savedReport.finalScore !== calc.finalScore ||
          savedReport.configVersion !== configVersion)
    );

    const isReadyForApproval = calc.finalScore !== null && !calc.blockedIncomplete;
    const isReadyForFinalize = Boolean(
      savedReport &&
        savedReport.status === 'approved' &&
        savedReport.teacherApprovedBy &&
        savedReport.descriptionApproved.trim().length >= 10 &&
        savedReport.finalScore !== null &&
        !isStaleComparedToSaved
    );

    return {
      student,
      className:
        classMap.get(student.currentClassId)?.name || `Kelas ${student.currentGrade}`,
      components,
      calc,
      activeExemptions,
      allStudentExemptions,
      suggestedDescription: desc.text,
      labelingWarnings: desc.labelingWarnings,
      savedReport,
      status,
      isReadyForApproval,
      isReadyForFinalize,
      hasUnsyncedTahfidz,
      isStaleComparedToSaved,
      stage2,
      stage3,
      stage4,
    };
  });
}

export interface SimulationComparisonRow {
  studentId: string;
  studentName: string;
  className: string;
  baselineScore: number | null;
  baselinePredicate: FinalPredicateCode;
  simulatedScore: number | null;
  simulatedPredicate: FinalPredicateCode;
  delta: number | null;
  predicateChanged: boolean;
  wasBlockedInBaseline: boolean;
  blockedInSimulated: boolean;
}

export function simulateWeightComparison(params: {
  rows: FinalReportEngineRow[];
  simulatedWeights: WeightConfigValues;
}): {
  comparisons: SimulationComparisonRow[];
  avgBaseline: number | null;
  avgSimulated: number | null;
  avgDelta: number | null;
  increasedCount: number;
  decreasedCount: number;
  predicateShiftCount: number;
} {
  const { rows, simulatedWeights } = params;

  const comparisons: SimulationComparisonRow[] = rows.map((row) => {
    const recomputedComponents = resolveStudentComponentScores({
      stage2: row.stage2,
      stage3: row.stage3,
      stage4: row.stage4,
      weights: simulatedWeights,
    });
    const simCalc = computeWeightedFinalScore({
      componentScores: {
        academic: recomputedComponents.academic.score,
        attitude: recomputedComponents.attitude.score,
        discipline: recomputedComponents.discipline.score,
        tahfidz: recomputedComponents.tahfidz.score,
        habituation: recomputedComponents.habituation.score,
      },
      weights: simulatedWeights,
      exemptComponents: row.activeExemptions.map((e) => e.component),
    });

    const b = row.calc.finalScore;
    const s = simCalc.finalScore;
    const delta = b !== null && s !== null ? roundTo(s - b, 1) : null;

    return {
      studentId: row.student.id,
      studentName: row.student.fullName,
      className: row.className,
      baselineScore: b,
      baselinePredicate: row.calc.predicateCode,
      simulatedScore: s,
      simulatedPredicate: simCalc.predicateCode,
      delta,
      predicateChanged: row.calc.predicateCode !== simCalc.predicateCode,
      wasBlockedInBaseline: row.calc.blockedIncomplete,
      blockedInSimulated: simCalc.blockedIncomplete,
    };
  });

  const baseScores = comparisons
    .map((c) => c.baselineScore)
    .filter((v): v is number => v !== null);
  const simScores = comparisons
    .map((c) => c.simulatedScore)
    .filter((v): v is number => v !== null);

  const avgBaseline =
    baseScores.length > 0
      ? roundTo(baseScores.reduce((a, b) => a + b, 0) / baseScores.length, 1)
      : null;
  const avgSimulated =
    simScores.length > 0
      ? roundTo(simScores.reduce((a, b) => a + b, 0) / simScores.length, 1)
      : null;
  const avgDelta =
    avgBaseline !== null && avgSimulated !== null
      ? roundTo(avgSimulated - avgBaseline, 1)
      : null;

  return {
    comparisons,
    avgBaseline,
    avgSimulated,
    avgDelta,
    increasedCount: comparisons.filter((c) => (c.delta ?? 0) > 0).length,
    decreasedCount: comparisons.filter((c) => (c.delta ?? 0) < 0).length,
    predicateShiftCount: comparisons.filter((c) => c.predicateChanged).length,
  };
}

export interface Stage5OverviewStats {
  totalStudents: number;
  computedCount: number;
  blockedIncompleteCount: number;
  btdAllCount: number;
  completeFiveCount: number;
  renormalizedCount: number;
  exemptedStudentsCount: number;
  averageFinalScore: number | null;
  belowKktpCount: number;
  approvedCount: number;
  finalizedCount: number;
  draftCount: number;
  readyToFinalizeCount: number;
  unsyncedTahfidzStudentsCount: number;
}

export function computeStage5OverviewStats(
  rows: FinalReportEngineRow[],
  kktpThreshold: number
): Stage5OverviewStats {
  const scores = rows
    .map((r) => r.calc.finalScore)
    .filter((v): v is number => v !== null);

  return {
    totalStudents: rows.length,
    computedCount: scores.length,
    blockedIncompleteCount: rows.filter((r) => r.calc.blockedIncomplete).length,
    btdAllCount: rows.filter(
      (r) => !r.calc.blockedIncomplete && r.calc.finalScore === null
    ).length,
    completeFiveCount: rows.filter(
      (r) => r.calc.usedComponents.length + r.calc.exemptComponents.length === 5
    ).length,
    renormalizedCount: rows.filter(
      (r) => r.calc.finalScore !== null && r.calc.wasRenormalized
    ).length,
    exemptedStudentsCount: rows.filter((r) => r.activeExemptions.length > 0).length,
    averageFinalScore:
      scores.length > 0
        ? roundTo(scores.reduce((a, b) => a + b, 0) / scores.length, 1)
        : null,
    belowKktpCount: scores.filter((s) => s < kktpThreshold).length,
    approvedCount: rows.filter((r) => r.status === 'approved').length,
    finalizedCount: rows.filter((r) => r.status === 'finalized').length,
    draftCount: rows.filter((r) => r.status === 'draft').length,
    readyToFinalizeCount: rows.filter((r) => r.isReadyForFinalize).length,
    unsyncedTahfidzStudentsCount: rows.filter((r) => r.hasUnsyncedTahfidz).length,
  };
}
