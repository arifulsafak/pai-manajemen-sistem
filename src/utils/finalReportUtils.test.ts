import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_WEIGHT_PRESET,
  buildFinalReportEngineRows,
  computeStage5OverviewStats,
  computeWeightedFinalScore,
  extractWeightValues,
  generateFinalReportDescription,
  makeExemptionId,
  makeFinalReportId,
  makeWeightConfigId,
  resolveStudentComponentScores,
  simulateWeightComparison,
  validateWeightConfig,
} from './finalReportUtils';
import type { GradebookExemption, Student } from '../types';
import type { IntegratedStudentStage3Row } from './attitudeDisciplineUtils';
import type { IntegratedStudentStage4Row } from './tahfidzHabituationUtils';
import type { StudentSummativeSummaryRow } from './summativeGradeUtils';

const BASE_STUDENT: Student = {
  id: 'stu-1',
  schoolId: 'sdn-3-genteng-wetan',
  nis: '1001',
  nisn: '0012345678',
  fullName: 'Ahmad Fauzan',
  gender: 'L',
  birthPlace: 'Banyuwangi',
  birthDate: '2015-04-12',
  guardianName: 'Budi Santoso',
  currentClassId: 'cls-4a',
  currentGrade: 4,
  isActive: true,
  status: 'active',
  createdBy: 'u1',
  updatedBy: 'u1',
};

function makeStage2(avg: number | null): StudentSummativeSummaryRow {
  return {
    studentId: 'stu-1',
    studentName: 'Ahmad Fauzan',
    nis: '1001',
    nisn: '0012345678',
    classId: 'cls-4a',
    grade: 4,
    cellsByAssessment: {},
    weightedAverage: avg,
    rawWeightedAverage: avg,
    totalWeightUsed: avg !== null ? 100 : 0,
    totalWeightAvailable: 100,
    completedSummativeCount: avg !== null ? 3 : 0,
    missingSummativeCount: avg !== null ? 0 : 3,
    remedialActiveCount: 0,
    remedialCompletedCount: 0,
    enrichmentCount: 0,
    supportingScoreCount: 0,
    supportingAverageRef: null,
    overallStatus: avg !== null ? 'tuntas' : 'belum_dinilai',
    predicate: avg !== null ? { code: 'B', label: 'Baik' } : { code: '-', label: 'Belum Dinilai' },
  };
}

function makeStage3(params: {
  spiritual: number | null;
  social: number | null;
  discipline: number | null;
}): IntegratedStudentStage3Row {
  return {
    studentId: 'stu-1',
    studentName: 'Ahmad Fauzan',
    nis: '1001',
    nisn: '0012345678',
    classId: 'cls-4a',
    grade: 4,
    attitude: {
      studentId: 'stu-1',
      studentName: 'Ahmad Fauzan',
      nis: '1001',
      classId: 'cls-4a',
      aspects: {} as IntegratedStudentStage3Row['attitude']['aspects'],
      spiritualAverage: params.spiritual,
      socialAverage: params.social,
      totalValidObservations: 4,
      totalBtdObservations: 0,
      observedAspectCount: 4,
    },
    attendance: {
      source: 'attendance_sessions',
      sessionCount: 10,
      hadir: 8,
      sakit: 1,
      izinSah: 1,
      alpa: 0,
      terlambat: 0,
      totalRecorded: 10,
      physicalAttendancePct: 80,
      excusedSafeAttendancePct: 100,
      alpaRatePct: 0,
      hasAttendanceData: true,
      hasLateData: false,
    },
    discipline: {
      orderlinessAverage: params.discipline,
      orderlinessCount: params.discipline !== null ? 2 : 0,
      agreementAverage: params.discipline,
      agreementCount: params.discipline !== null ? 2 : 0,
      behaviorAverage: params.discipline,
      attendanceDisciplineScore: params.discipline,
      overallDisciplineScore: params.discipline,
      overallDisciplineCategory: params.discipline !== null ? 'berkembang' : 'btd',
      evidenceSources: [],
      notes: [],
    },
    availablePillarsCount: 3,
    labelingWarningCount: 0,
    recentEvidenceExcerpts: [],
    descriptionDraft: {
      spiritualText: '',
      socialText: '',
      disciplineText: '',
      combinedText: '',
    },
  };
}

function makeStage4(params: {
  quality100: number | null;
  targetPct: number | null;
  habQuality4: number | null;
  habValid?: number;
  habStatus?: 'rutin' | 'sering' | 'mulai' | 'perlu_bimbingan' | 'btd';
  unsynced?: number;
}): IntegratedStudentStage4Row {
  const valid = params.habValid ?? (params.habQuality4 !== null ? 3 : 0);
  const status = params.habStatus ?? (params.habQuality4 !== null ? 'sering' : 'btd');
  return {
    studentId: 'stu-1',
    studentName: 'Ahmad Fauzan',
    nis: '1001',
    nisn: '0012345678',
    classId: 'cls-4a',
    className: 'Kelas 4A',
    grade: 4,
    quantity: {
      setoranCount: params.quality100 !== null ? 3 : 0,
      murajaahCount: 1,
      totalEntries: params.quality100 !== null ? 4 : 0,
      passedSetoranCount: params.quality100 !== null ? 3 : 0,
      repeatSetoranCount: 0,
      uniquePassedVerses: params.quality100 !== null ? 15 : 0,
      totalSubmittedVerses: params.quality100 !== null ? 15 : 0,
      totalMurajaahVerses: 7,
      surahsPassed: [112, 113, 114],
      surahNamesPassed: ['Al-Ikhlas', 'Al-Falaq', 'An-Nas'],
      completedSurahs: [112],
      completedSurahNames: ['Al-Ikhlas'],
      targetVerseCount: params.targetPct !== null ? 20 : 0,
      coveredTargetVerses: params.targetPct !== null ? 15 : 0,
      targetCompletionPct: params.targetPct,
      latestDate: '2026-11-10',
    },
    quality: {
      overallAverage100: params.quality100,
      overallAverage4: params.quality100 !== null ? params.quality100 / 25 : null,
      setoranAverage100: params.quality100,
      murajaahAverage100: null,
      predicate: params.quality100 !== null ? 'jayyid_jiddan' : null,
      aspects: {
        fluency: { key: 'fluency', label: 'Kelancaran', avg100: params.quality100, avg4: params.quality100 !== null ? params.quality100 / 25 : null },
        accuracy: { key: 'accuracy', label: 'Ketepatan', avg100: params.quality100, avg4: params.quality100 !== null ? params.quality100 / 25 : null },
        tajwid: { key: 'tajwid', label: 'Tajwid', avg100: params.quality100, avg4: params.quality100 !== null ? params.quality100 / 25 : null },
        makhraj: { key: 'makhraj', label: 'Makhraj', avg100: params.quality100, avg4: params.quality100 !== null ? params.quality100 / 25 : null },
        adab: { key: 'adab', label: 'Adab', avg100: params.quality100, avg4: params.quality100 !== null ? params.quality100 / 25 : null },
      },
      passRatePct: params.quality100 !== null ? 100 : null,
      strongestAspectLabels: [],
      reinforcementAspectLabels: [],
      recentNotes: [],
      labelingWarnings: [],
    },
    sync: {
      pendingCount: params.unsynced ?? 0,
      failedCount: 0,
      conflictCount: 0,
      totalUnsynced: params.unsynced ?? 0,
      items: [],
    },
    habituation: {
      totalRecords: valid,
      validRecords: valid,
      btdRecords: 0,
      totalFrequency: valid > 0 ? valid * 2 : null,
      statusCounts: { rutin: 0, sering: valid, mulai: 0, perlu_bimbingan: 0, btd: 0 },
      dominantStatus: status,
      qualityAverage4: params.habQuality4,
      activitiesCovered: valid > 0 ? ['Salat Dhuha', 'Berdoa'] : [],
      latestDate: valid > 0 ? '2026-11-10' : '',
      evidenceExcerpts: [],
      byActivity: [],
      labelingWarnings: [],
    },
    description: {
      tahfidzQuantityText: '',
      tahfidzQualityText: '',
      habituationText: '',
      combinedText: '',
      hasAnyData: params.quality100 !== null || valid > 0,
      hasSufficientEvidence: params.quality100 !== null && valid > 0,
    },
    records: [],
    habituationRecords: [],
    dataStatus:
      params.quality100 !== null && valid > 0
        ? 'lengkap'
        : params.quality100 !== null || valid > 0
          ? 'sebagian'
          : 'btd',
  };
}

describe('finalReportUtils — Stage 5 Mesin Pengolahan Nilai Rapor PAI', () => {
  it('validates default 70/10/5/10/5 preset and rejects weights not summing to 100', () => {
    const validRes = validateWeightConfig(extractWeightValues(DEFAULT_WEIGHT_PRESET));
    assert.equal(validRes.valid, true);
    assert.equal(validRes.total, 100);

    const invalidSum = validateWeightConfig({
      ...extractWeightValues(DEFAULT_WEIGHT_PRESET),
      academicWeight: 65,
    });
    assert.equal(invalidSum.valid, false);
    assert.equal(invalidSum.total, 95);
    assert.ok(invalidSum.errors.some((e) => e.includes('95%')));

    const nonInt = validateWeightConfig({
      ...extractWeightValues(DEFAULT_WEIGHT_PRESET),
      academicWeight: 69.5,
      attitudeWeight: 10.5,
    });
    assert.equal(nonInt.valid, false);
  });

  it('computes exact weighted final score with default 70/10/5/10/5 preset', () => {
    const weights = extractWeightValues(DEFAULT_WEIGHT_PRESET);
    const res = computeWeightedFinalScore({
      componentScores: {
        academic: 80,
        attitude: 90,
        discipline: 100,
        tahfidz: 85,
        habituation: 90,
      },
      weights,
    });

    // 80*0.7 + 90*0.1 + 100*0.05 + 85*0.1 + 90*0.05 = 56 + 9 + 5 + 8.5 + 4.5 = 83
    assert.equal(res.finalScoreRaw, 83);
    assert.equal(res.finalScore, 83);
    assert.equal(res.predicateCode, 'B');
    assert.equal(res.wasRenormalized, false);
    assert.equal(res.blockedIncomplete, false);
    assert.equal(res.missingComponents.length, 0);
  });

  it('renormalizes proportionally when a component is missing (NEVER treats missing as 0)', () => {
    const weights = extractWeightValues(DEFAULT_WEIGHT_PRESET);
    const res = computeWeightedFinalScore({
      componentScores: {
        academic: 90,
        attitude: 80,
        discipline: null, // missing (5%)
        tahfidz: null, // missing (10%)
        habituation: null, // missing (5%)
      },
      weights,
    });

    // Used weight = 70 + 10 = 80; eff academic = 87.5%, eff attitude = 12.5%
    // 90 * 0.875 + 80 * 0.125 = 78.75 + 10 = 88.75 -> 89
    assert.equal(res.totalWeightUsed, 80);
    assert.equal(res.wasRenormalized, true);
    assert.equal(res.finalScoreRaw, 88.75);
    assert.equal(res.finalScore, 89);
    assert.equal(res.predicateCode, 'B');
    assert.deepEqual(res.missingComponents, ['discipline', 'tahfidz', 'habituation']);
    assert.ok(res.formulaText.includes('Normalisasi proporsional'));
  });

  it('returns null (not 0) when all components are BTD', () => {
    const res = computeWeightedFinalScore({
      componentScores: {
        academic: null,
        attitude: null,
        discipline: null,
        tahfidz: null,
        habituation: null,
      },
      weights: extractWeightValues(DEFAULT_WEIGHT_PRESET),
    });

    assert.equal(res.finalScoreRaw, null);
    assert.equal(res.finalScore, null);
    assert.equal(res.predicateCode, '-');
    assert.equal(res.predicateLabel, 'Belum Dinilai');
  });

  it('blocks require_complete policy on missing components and unblocks with approved exemption', () => {
    const strictWeights = {
      ...extractWeightValues(DEFAULT_WEIGHT_PRESET),
      normalizationPolicy: 'require_complete' as const,
    };

    const blocked = computeWeightedFinalScore({
      componentScores: {
        academic: 80,
        attitude: 80,
        discipline: 80,
        tahfidz: null,
        habituation: 80,
      },
      weights: strictWeights,
    });
    assert.equal(blocked.blockedIncomplete, true);
    assert.equal(blocked.finalScore, null);

    const unblocked = computeWeightedFinalScore({
      componentScores: {
        academic: 80,
        attitude: 80,
        discipline: 80,
        tahfidz: null,
        habituation: 80,
      },
      weights: strictWeights,
      exemptComponents: ['tahfidz'],
    });
    assert.equal(unblocked.blockedIncomplete, false);
    assert.equal(unblocked.finalScoreRaw, 80);
    assert.equal(unblocked.finalScore, 80);
    assert.deepEqual(unblocked.exemptComponents, ['tahfidz']);
  });

  it('supports one_decimal vs nearest_int rounding modes', () => {
    const base = {
      academic: 84,
      attitude: 90,
      discipline: 80,
      tahfidz: 88,
      habituation: 80,
    };
    // 84*0.7 + 90*0.1 + 80*0.05 + 88*0.1 + 80*0.05 = 58.8 + 9 + 4 + 8.8 + 4 = 84.6
    const oneDec = computeWeightedFinalScore({
      componentScores: base,
      weights: { ...extractWeightValues(DEFAULT_WEIGHT_PRESET), roundingMode: 'one_decimal' },
    });
    const nearest = computeWeightedFinalScore({
      componentScores: base,
      weights: { ...extractWeightValues(DEFAULT_WEIGHT_PRESET), roundingMode: 'nearest_int' },
    });

    assert.equal(oneDec.finalScoreRaw, 84.6);
    assert.equal(oneDec.finalScore, 84.6);
    assert.equal(nearest.finalScore, 85);
  });

  it('falls back cleanly for Tahfidz without target and Attitude with only one domain', () => {
    const weights = extractWeightValues(DEFAULT_WEIGHT_PRESET);
    const resolved = resolveStudentComponentScores({
      stage2: makeStage2(85),
      stage3: makeStage3({ spiritual: 3.6, social: null, discipline: 3.2 }),
      stage4: makeStage4({ quality100: 88, targetPct: null, habQuality4: null, habValid: 2, habStatus: 'rutin' }),
      weights,
    });

    assert.equal(resolved.academic.score, 85);
    assert.equal(resolved.attitude.score, 90); // 3.6 * 25 = 90 (100% from KI-1)
    assert.equal(resolved.discipline.score, 80); // 3.2 * 25 = 80
    assert.equal(resolved.tahfidz.score, 88); // 100% quality because target is null
    assert.equal(resolved.habituation.score, 95); // status 'rutin' mapped to 95
  });

  it('builds Stage 5 rows, simulates weight shifts, and cites exemptions in description', () => {
    const weights = extractWeightValues(DEFAULT_WEIGHT_PRESET);
    const exemption: GradebookExemption = {
      id: makeExemptionId('ay-2026', 'ganjil', 'stu-1', 'habituation'),
      schoolId: 'sdn-3-genteng-wetan',
      academicYearId: 'ay-2026',
      semester: 'ganjil',
      classId: 'cls-4a',
      studentId: 'stu-1',
      studentName: 'Ahmad Fauzan',
      component: 'habituation',
      reason: 'Kondisi medis semester berjalan',
      status: 'approved',
      approvedBy: 'u1',
      approvedByName: 'Guru PAI',
      approvedAtIso: '2026-11-12T00:00:00.000Z',
      isActive: true,
      createdBy: 'u1',
      updatedBy: 'u1',
    };

    const rows = buildFinalReportEngineRows({
      students: [BASE_STUDENT],
      classMap: new Map([['cls-4a', { name: 'Kelas 4A' }]]),
      stage2Rows: [makeStage2(78)],
      stage3Rows: [makeStage3({ spiritual: 4, social: 3.6, discipline: 4 })],
      stage4Rows: [makeStage4({ quality100: 96, targetPct: 90, habQuality4: null, unsynced: 1 })],
      weights,
      configVersion: 1,
      exemptions: [exemption],
      savedReports: [],
    });

    assert.equal(rows.length, 1);
    assert.equal(rows[0].hasUnsyncedTahfidz, true);
    assert.deepEqual(rows[0].calc.exemptComponents, ['habituation']);
    assert.ok(rows[0].suggestedDescription.includes('Kondisi medis semester berjalan'));
    assert.ok(rows[0].suggestedDescription.includes('Al-Ikhlas'));

    const sim = simulateWeightComparison({
      rows,
      simulatedWeights: {
        ...weights,
        academicWeight: 50,
        tahfidzWeight: 30,
      },
    });
    assert.equal(sim.comparisons.length, 1);
    assert.ok((sim.comparisons[0].delta ?? 0) > 0);
    assert.equal(sim.increasedCount, 1);

    const stats = computeStage5OverviewStats(rows, 75);
    assert.equal(stats.totalStudents, 1);
    assert.equal(stats.exemptedStudentsCount, 1);
    assert.equal(stats.unsyncedTahfidzStudentsCount, 1);
  });

  it('generates safe Firestore document IDs and handles narrative BTD messaging', () => {
    assert.match(
      makeWeightConfigId('2026/2027', 'ganjil', 'cls 4a'),
      /^[a-zA-Z0-9_-]+$/
    );
    assert.match(
      makeFinalReportId('2026/2027', 'genap', 'stu/123'),
      /^[a-zA-Z0-9_-]+$/
    );

    const weights = extractWeightValues(DEFAULT_WEIGHT_PRESET);
    const components = resolveStudentComponentScores({ weights });
    const calc = computeWeightedFinalScore({
      componentScores: {
        academic: null,
        attitude: null,
        discipline: null,
        tahfidz: null,
        habituation: null,
      },
      weights,
    });
    const desc = generateFinalReportDescription({
      studentName: 'Siti Aisyah',
      calc,
      components,
      kktpThreshold: 75,
    });
    assert.ok(desc.text.includes('BTD'));
    assert.equal(desc.labelingWarnings.length, 0);
  });
});
