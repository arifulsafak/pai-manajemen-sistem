import { ISO_DATE_PATTERN } from './constants';
import {
  ATTITUDE_ASPECTS,
  ATTITUDE_ASPECT_MAP,
  ATTITUDE_LABELING_TERMS,
  DEFAULT_ATTITUDE_INDICATORS,
} from './attitudeConstants';
import type {
  AttitudeAspectCode,
  AttitudeCategoryKey,
  AttitudeIndicator,
  AttitudeObservation,
  AttitudeObservationFormInput,
  AttitudePeriodScope,
  Student,
} from '../types';

export interface AttitudeValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

/**
 * Returns active + default indicators merged cleanly so teachers always have
 * all 41 standard indicators even before saving custom edits to Firestore.
 */
export function mergeAttitudeIndicators(
  schoolId: string,
  academicYearId: string,
  customIndicators: AttitudeIndicator[]
): AttitudeIndicator[] {
  const customById = new Map(customIndicators.map((ind) => [ind.id, ind]));
  const result: AttitudeIndicator[] = [];

  for (const seed of DEFAULT_ATTITUDE_INDICATORS) {
    const override = customById.get(seed.id);
    if (override) {
      result.push(override);
      customById.delete(seed.id);
    } else {
      result.push({
        id: seed.id,
        schoolId,
        academicYearId,
        aspectType: seed.aspectType,
        aspectCode: seed.aspectCode,
        text: seed.text,
        isDefault: true,
        isActive: true,
        orderIndex: seed.orderIndex,
        createdBy: 'system',
        updatedBy: 'system',
      });
    }
  }

  for (const extra of customById.values()) {
    result.push(extra);
  }

  return result.sort((a, b) => a.orderIndex - b.orderIndex || a.text.localeCompare(b.text));
}

/**
 * Detects potentially judgmental/labeling terms so teachers receive gentle,
 * constructive feedback while recording factual behavioral evidence.
 */
export function detectLabelingTerms(text: string): string[] {
  const lower = (text || '').toLowerCase();
  return ATTITUDE_LABELING_TERMS.filter((term) => {
    const re = new RegExp(`\\b${term.replace(/\s+/g, '\\s+')}\\b`, 'i');
    return re.test(lower);
  });
}

export function validateAttitudeObservationForm(
  input: AttitudeObservationFormInput,
  options?: { requireEvidenceForScored?: boolean }
): AttitudeValidationResult {
  const errors: Record<string, string> = {};
  const requireEvidence = options?.requireEvidenceForScored !== false;

  if (!input.classId.trim()) {
    errors.classId = 'Pilih kelas terlebih dahulu.';
  }
  if (!input.studentId.trim()) {
    errors.studentId = 'Pilih peserta didik terlebih dahulu.';
  }
  if (!ATTITUDE_ASPECT_MAP[input.aspectCode]) {
    errors.aspectCode = 'Pilih aspek sikap KI-1 atau KI-2 yang valid.';
  }
  if (!input.indicatorId.trim()) {
    errors.indicatorId = 'Pilih indikator perilaku yang diamati.';
  }
  if (!ISO_DATE_PATTERN.test(input.observationDate.trim())) {
    errors.observationDate = 'Tanggal pengamatan wajib format YYYY-MM-DD.';
  }
  if (input.context.trim().length > 250) {
    errors.context = 'Situasi/kegiatan maksimal 250 karakter.';
  }
  const evidence = input.factualEvidence.trim();
  if (evidence.length > 1000) {
    errors.factualEvidence = 'Deskripsi bukti faktual maksimal 1000 karakter.';
  } else if (input.status === 'scored' && requireEvidence && evidence.length < 10) {
    errors.factualEvidence =
      'Tuliskan bukti perilaku faktual minimal 10 karakter agar skor dapat dipertanggungjawabkan.';
  }
  if (input.status === 'scored') {
    if (
      input.score === null ||
      !Number.isInteger(input.score) ||
      input.score < 1 ||
      input.score > 4
    ) {
      errors.score = 'Pilih skor 1, 2, 3, atau 4 untuk catatan yang memiliki bukti.';
    }
  }
  if ((input.changeReason || '').trim().length > 250) {
    errors.changeReason = 'Alasan perubahan maksimal 250 karakter.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function getAttitudeCategory(average: number | null): AttitudeCategoryKey {
  if (average === null || !Number.isFinite(average)) return 'btd';
  if (average >= 3.51) return 'membudaya';
  if (average >= 2.51) return 'berkembang';
  if (average >= 1.51) return 'mulai_berkembang';
  return 'perlu_bimbingan';
}

export function formatAttitudeScoreId(average: number | null): string {
  if (average === null || !Number.isFinite(average)) return 'BTD';
  return average.toFixed(2).replace('.', ',');
}

export interface AspectRecapCell {
  aspectCode: AttitudeAspectCode;
  average: number | null;
  category: AttitudeCategoryKey;
  validCount: number;
  btdCount: number;
  observations: AttitudeObservation[];
}

export interface StudentAttitudeRecapRow {
  studentId: string;
  studentName: string;
  nis: string;
  classId: string;
  aspects: Record<AttitudeAspectCode, AspectRecapCell>;
  spiritualAverage: number | null;
  socialAverage: number | null;
  totalValidObservations: number;
  totalBtdObservations: number;
  observedAspectCount: number;
}

export function filterObservationsByPeriod(
  observations: AttitudeObservation[],
  period: AttitudePeriodScope
): AttitudeObservation[] {
  if (period === 'tahunan') return observations;
  return observations.filter((o) => o.semester === period);
}

/**
 * Computes objective per-student, per-aspect recap.
 * - Excludes BTD strictly from averages.
 * - Never calculates a score when valid observation count is 0.
 * - Rounds averages to 2 decimal places.
 * - Produces NO rankings or leaderboards.
 */
export function buildStudentAttitudeRecap(
  students: Student[],
  observations: AttitudeObservation[],
  period: AttitudePeriodScope
): StudentAttitudeRecapRow[] {
  const scoped = filterObservationsByPeriod(observations, period);
  const byStudentAspect = new Map<string, AttitudeObservation[]>();

  for (const obs of scoped) {
    const key = `${obs.studentId}__${obs.aspectCode}`;
    const list = byStudentAspect.get(key) || [];
    list.push(obs);
    byStudentAspect.set(key, list);
  }

  const sortedStudents = [...students].sort((a, b) =>
    a.fullName.localeCompare(b.fullName)
  );

  return sortedStudents.map((stu) => {
    const aspects = {} as Record<AttitudeAspectCode, AspectRecapCell>;
    let spiritualSum = 0;
    let spiritualCount = 0;
    let socialSum = 0;
    let socialCount = 0;
    let totalValid = 0;
    let totalBtd = 0;
    let observedAspectCount = 0;

    for (const meta of ATTITUDE_ASPECTS) {
      const obsList = (byStudentAspect.get(`${stu.id}__${meta.code}`) || []).sort(
        (a, b) => b.observationDate.localeCompare(a.observationDate)
      );
      const validObs = obsList.filter(
        (o) =>
          o.status === 'scored' &&
          o.score !== null &&
          o.score >= 1 &&
          o.score <= 4
      );
      const btdObs = obsList.filter((o) => o.status === 'btd' || o.score === null);

      let avg: number | null = null;
      if (validObs.length > 0) {
        const sum = validObs.reduce((acc, o) => acc + (o.score || 0), 0);
        avg = Math.round((sum / validObs.length) * 100) / 100;
        observedAspectCount += 1;
        totalValid += validObs.length;
        if (meta.type === 'spiritual') {
          spiritualSum += avg;
          spiritualCount += 1;
        } else {
          socialSum += avg;
          socialCount += 1;
        }
      }
      totalBtd += btdObs.length;

      aspects[meta.code] = {
        aspectCode: meta.code,
        average: avg,
        category: getAttitudeCategory(avg),
        validCount: validObs.length,
        btdCount: btdObs.length,
        observations: obsList,
      };
    }

    return {
      studentId: stu.id,
      studentName: stu.fullName,
      nis: stu.nis || '',
      classId: stu.currentClassId,
      aspects,
      spiritualAverage:
        spiritualCount > 0
          ? Math.round((spiritualSum / spiritualCount) * 100) / 100
          : null,
      socialAverage:
        socialCount > 0
          ? Math.round((socialSum / socialCount) * 100) / 100
          : null,
      totalValidObservations: totalValid,
      totalBtdObservations: totalBtd,
      observedAspectCount,
    };
  });
}

export interface AttitudeDashboardStats {
  totalStudents: number;
  observedStudents: number;
  insufficientDataStudents: number;
  totalObservations: number;
  validObservations: number;
  btdObservations: number;
  aspectAverages: Array<{
    aspectCode: AttitudeAspectCode;
    label: string;
    type: 'spiritual' | 'social';
    average: number | null;
    category: AttitudeCategoryKey;
    observationCount: number;
    needsGuidanceCount: number;
  }>;
  followUpAspects: AttitudeAspectCode[];
}

export function computeAttitudeDashboardStats(
  students: Student[],
  observations: AttitudeObservation[],
  period: AttitudePeriodScope
): AttitudeDashboardStats {
  const scoped = filterObservationsByPeriod(observations, period);
  const recap = buildStudentAttitudeRecap(students, scoped, 'tahunan');

  const observedStudents = recap.filter((r) => r.totalValidObservations > 0).length;
  const insufficientDataStudents = students.length - observedStudents;
  const validObservations = scoped.filter(
    (o) => o.status === 'scored' && o.score !== null
  ).length;
  const btdObservations = scoped.length - validObservations;

  const aspectAverages = ATTITUDE_ASPECTS.map((meta) => {
    const scoredForAspect = scoped.filter(
      (o) => o.aspectCode === meta.code && o.status === 'scored' && o.score !== null
    );
    const avg =
      scoredForAspect.length > 0
        ? Math.round(
            (scoredForAspect.reduce((acc, o) => acc + (o.score || 0), 0) /
              scoredForAspect.length) *
              100
          ) / 100
        : null;
    const needsGuidanceCount = recap.filter((r) => {
      const cell = r.aspects[meta.code];
      return cell.category === 'perlu_bimbingan' || cell.category === 'mulai_berkembang';
    }).length;

    return {
      aspectCode: meta.code,
      label: meta.label,
      type: meta.type,
      average: avg,
      category: getAttitudeCategory(avg),
      observationCount: scoredForAspect.length,
      needsGuidanceCount,
    };
  });

  const followUpAspects = aspectAverages
    .filter((a) => a.observationCount > 0 && a.average !== null && a.average < 2.51)
    .map((a) => a.aspectCode);

  return {
    totalStudents: students.length,
    observedStudents,
    insufficientDataStudents,
    totalObservations: scoped.length,
    validObservations,
    btdObservations,
    aspectAverages,
    followUpAspects,
  };
}

/**
 * Generates an objective, constructive narrative draft strictly from actual
 * recorded observations. NEVER fabricates behaviors or conclusions when no
 * data exists for an aspect.
 */
export function generateFactualDescriptionDraft(row: StudentAttitudeRecapRow): {
  spiritualText: string;
  socialText: string;
  combinedText: string;
} {
  const buildDomainText = (
    domainLabel: string,
    codes: AttitudeAspectCode[]
  ): string => {
    const strong: string[] = [];
    const developing: string[] = [];
    const guidance: string[] = [];
    const noData: string[] = [];

    for (const code of codes) {
      const cell = row.aspects[code];
      const name = ATTITUDE_ASPECT_MAP[code].label.toLowerCase();
      if (cell.average === null) {
        noData.push(name);
      } else if (cell.category === 'membudaya' || cell.category === 'berkembang') {
        strong.push(name);
      } else if (cell.category === 'mulai_berkembang') {
        developing.push(name);
      } else {
        guidance.push(name);
      }
    }

    const sentences: string[] = [];
    if (strong.length > 0) {
      sentences.push(
        `Berdasarkan catatan pengamatan, ananda menunjukkan perkembangan yang baik pada aspek ${strong.join(', ')}.`
      );
    }
    if (developing.length > 0) {
      sentences.push(
        `Pada aspek ${developing.join(', ')}, perilaku positif mulai tampak dan perlu penguatan berkelanjutan.`
      );
    }
    if (guidance.length > 0) {
      sentences.push(
        `Ananda masih memerlukan pendampingan bertahap dan keteladanan positif pada aspek ${guidance.join(', ')}.`
      );
    }
    if (sentences.length === 0) {
      return `Belum tersedia bukti pengamatan yang memadai untuk menyusun deskripsi ${domainLabel} pada periode ini.`;
    }
    if (noData.length > 0) {
      sentences.push(
        `Catatan tambahan: aspek ${noData.join(', ')} belum memiliki data pengamatan yang cukup.`
      );
    }
    return sentences.join(' ');
  };

  const spiritualCodes: AttitudeAspectCode[] = [
    'ketaatan_beribadah',
    'berperilaku_syukur',
    'berdoa',
    'toleransi',
  ];
  const socialCodes: AttitudeAspectCode[] = [
    'jujur',
    'disiplin',
    'tanggung_jawab',
    'santun',
    'peduli',
    'percaya_diri',
  ];

  const spiritualText = buildDomainText('sikap spiritual (KI-1)', spiritualCodes);
  const socialText = buildDomainText('sikap sosial (KI-2)', socialCodes);
  const combinedText = `${spiritualText} ${socialText}`.trim();

  return { spiritualText, socialText, combinedText };
}

export function makeAttitudeLockId(
  academicYearId: string,
  semester: string,
  classId: string
): string {
  const clean = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  return `attlock-${clean(academicYearId)}-${clean(semester)}-${clean(classId)}`.slice(0, 128);
}

export function makeAttitudeDescriptionId(
  academicYearId: string,
  period: AttitudePeriodScope,
  studentId: string
): string {
  const clean = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  return `attdesc-${clean(academicYearId)}-${clean(period)}-${clean(studentId)}`.slice(0, 128);
}

export function getNextStudentInList(
  students: Student[],
  currentStudentId: string
): Student | null {
  if (students.length === 0) return null;
  const idx = students.findIndex((s) => s.id === currentStudentId);
  if (idx === -1 || idx >= students.length - 1) return students[0];
  return students[idx + 1];
}
