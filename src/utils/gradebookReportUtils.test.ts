import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildAnnualFactualDescription,
  buildAnnualRecapRows,
  buildClassComparisonRows,
  buildCsvContent,
  buildFivePillarAnalytics,
  buildStudentSourceTraceability,
  computeDistributionStats,
  computeMedian,
  generateReportArchiveNumber,
} from './gradebookReportUtils';
import {
  DEFAULT_WEIGHT_PRESET,
  buildFinalReportEngineRows,
  extractWeightValues,
} from './finalReportUtils';
import { sanitizeExcelCell } from './studentUtils';
import type { Student } from '../types';
import type { StudentSummativeSummaryRow } from './summativeGradeUtils';
import type { IntegratedStudentStage3Row } from './attitudeDisciplineUtils';
import type { IntegratedStudentStage4Row } from './tahfidzHabituationUtils';

function makeStudent(id: string, fullName: string, classId: string, grade: number): Student {
  return {
    id,
    schoolId: 'sdn-3-genteng-wetan',
    nis: id.slice(-4),
    nisn: '0012345678',
    fullName,
    gender: 'L',
    birthPlace: 'Banyuwangi',
    birthDate: '2015-05-01',
    guardianName: 'Wali Siswa',
    currentClassId: classId,
    currentGrade: grade,
    isActive: true,
    status: 'active',
    createdBy: 'u1',
    updatedBy: 'u1',
  };
}

function makeStage2(student: Student, avg: number | null): StudentSummativeSummaryRow {
  return {
    studentId: student.id,
    studentName: student.fullName,
    nis: student.nis,
    nisn: student.nisn,
    classId: student.currentClassId,
    grade: student.currentGrade,
    cellsByAssessment: {},
    weightedAverage: avg,
    rawWeightedAverage: avg,
    totalWeightUsed: avg !== null ? 100 : 0,
    totalWeightAvailable: 100,
    completedSummativeCount: avg !== null ? 2 : 0,
    missingSummativeCount: avg !== null ? 0 : 2,
    remedialActiveCount: 0,
    remedialCompletedCount: 0,
    enrichmentCount: 0,
    supportingScoreCount: 0,
    supportingAverageRef: null,
    overallStatus: avg !== null ? 'tuntas' : 'belum_dinilai',
    predicate: avg !== null ? { code: 'B', label: 'Baik' } : { code: '-', label: 'Belum Dinilai' },
  };
}

function makeStage3(
  student: Student,
  sp: number | null,
  so: number | null,
  disc: number | null,
  alpa = 0
): IntegratedStudentStage3Row {
  return {
    studentId: student.id,
    studentName: student.fullName,
    nis: student.nis,
    nisn: student.nisn,
    classId: student.currentClassId,
    grade: student.currentGrade,
    attitude: {
      studentId: student.id,
      studentName: student.fullName,
      nis: student.nis,
      classId: student.currentClassId,
      aspects: {} as IntegratedStudentStage3Row['attitude']['aspects'],
      spiritualAverage: sp,
      socialAverage: so,
      totalValidObservations: sp !== null || so !== null ? 3 : 0,
      totalBtdObservations: 0,
      observedAspectCount: 2,
    },
    attendance: {
      source: 'attendance_sessions',
      sessionCount: 10,
      hadir: 9 - alpa,
      sakit: 1,
      izinSah: 0,
      alpa,
      terlambat: 1,
      totalRecorded: 10,
      physicalAttendancePct: 80,
      excusedSafeAttendancePct: 90,
      alpaRatePct: alpa * 10,
      hasAttendanceData: true,
      hasLateData: true,
    },
    discipline: {
      orderlinessAverage: disc,
      orderlinessCount: disc !== null ? 1 : 0,
      agreementAverage: disc,
      agreementCount: disc !== null ? 1 : 0,
      behaviorAverage: disc,
      attendanceDisciplineScore: disc,
      overallDisciplineScore: disc,
      overallDisciplineCategory: disc !== null ? 'berkembang' : 'btd',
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

function makeStage4(
  student: Student,
  quality100: number | null,
  habQ4: number | null
): IntegratedStudentStage4Row {
  const validHab = habQ4 !== null ? 2 : 0;
  return {
    studentId: student.id,
    studentName: student.fullName,
    nis: student.nis,
    nisn: student.nisn,
    classId: student.currentClassId,
    className: student.currentClassId === 'cls-4a' ? 'Kelas 4A' : 'Kelas 5A',
    grade: student.currentGrade,
    quantity: {
      setoranCount: quality100 !== null ? 2 : 0,
      murajaahCount: 1,
      totalEntries: quality100 !== null ? 3 : 0,
      passedSetoranCount: quality100 !== null ? 2 : 0,
      repeatSetoranCount: 0,
      uniquePassedVerses: quality100 !== null ? 12 : 0,
      totalSubmittedVerses: quality100 !== null ? 12 : 0,
      totalMurajaahVerses: 6,
      surahsPassed: quality100 !== null ? [112] : [],
      surahNamesPassed: quality100 !== null ? ['Al-Ikhlas'] : [],
      completedSurahs: quality100 !== null ? [112] : [],
      completedSurahNames: quality100 !== null ? ['Al-Ikhlas'] : [],
      targetVerseCount: 12,
      coveredTargetVerses: quality100 !== null ? 12 : 0,
      targetCompletionPct: quality100 !== null ? 100 : null,
      latestDate: '2026-11-15',
    },
    quality: {
      overallAverage100: quality100,
      overallAverage4: quality100 !== null ? quality100 / 25 : null,
      setoranAverage100: quality100,
      murajaahAverage100: null,
      predicate: quality100 !== null ? 'mumtaz' : null,
      aspects: {
        fluency: { key: 'fluency', label: 'Kelancaran', avg100: quality100, avg4: quality100 !== null ? quality100 / 25 : null },
        accuracy: { key: 'accuracy', label: 'Ketepatan', avg100: quality100, avg4: quality100 !== null ? quality100 / 25 : null },
        tajwid: { key: 'tajwid', label: 'Tajwid', avg100: quality100, avg4: quality100 !== null ? quality100 / 25 : null },
        makhraj: { key: 'makhraj', label: 'Makhraj', avg100: quality100, avg4: quality100 !== null ? quality100 / 25 : null },
        adab: { key: 'adab', label: 'Adab', avg100: quality100, avg4: quality100 !== null ? quality100 / 25 : null },
      },
      passRatePct: quality100 !== null ? 100 : null,
      strongestAspectLabels: [],
      reinforcementAspectLabels: [],
      recentNotes: [],
      labelingWarnings: [],
    },
    sync: {
      pendingCount: 0,
      failedCount: 0,
      conflictCount: 0,
      totalUnsynced: 0,
      items: [],
    },
    habituation: {
      totalRecords: validHab,
      validRecords: validHab,
      btdRecords: 0,
      totalFrequency: validHab > 0 ? 4 : null,
      statusCounts: { rutin: validHab, sering: 0, mulai: 0, perlu_bimbingan: 0, btd: 0 },
      dominantStatus: validHab > 0 ? 'rutin' : 'btd',
      qualityAverage4: habQ4,
      activitiesCovered: validHab > 0 ? ['Salat Dhuha'] : [],
      latestDate: validHab > 0 ? '2026-11-15' : '',
      evidenceExcerpts: [],
      byActivity: validHab > 0
        ? [{ activityName: 'Salat Dhuha', recordCount: 2, totalFrequency: 4, dominantStatus: 'rutin', qualityAverage4: habQ4, latestDate: '2026-11-15' }]
        : [],
      labelingWarnings: [],
    },
    description: {
      tahfidzQuantityText: '',
      tahfidzQualityText: '',
      habituationText: '',
      combinedText: '',
      hasAnyData: quality100 !== null || validHab > 0,
      hasSufficientEvidence: quality100 !== null && validHab > 0,
    },
    records: [],
    habituationRecords: [],
    dataStatus: quality100 !== null && validHab > 0 ? 'lengkap' : 'btd',
  };
}

describe('gradebookReportUtils — Stage 6 Laporan, Analisis, Arsip & Jejak Sumber', () => {
  it('computes median and distribution statistics without turning BTD nulls into zero', () => {
    assert.equal(computeMedian([]), null);
    assert.equal(computeMedian([70, 80, 90]), 80);
    assert.equal(computeMedian([70, 80, 90, 100]), 85);

    const dist = computeDistributionStats('Akademik', [90, 80, 70, null, null], 75);
    assert.equal(dist.count, 3);
    assert.equal(dist.btdCount, 2);
    assert.equal(dist.mean, 80);
    assert.equal(dist.median, 80);
    assert.equal(dist.min, 70);
    assert.equal(dist.max, 90);
    assert.equal(dist.belowKktpCount, 1);
    assert.equal(dist.kktpPassRatePct, 66.7);
    assert.equal(dist.predicates['-'], 2);
    assert.equal(dist.predicates.A, 1);
    assert.equal(dist.predicates.B, 1);
    assert.equal(dist.predicates.C, 1);
  });

  it('builds 5-pillar analytics and class comparison accurately', () => {
    const s1 = makeStudent('stu-1001', 'Aisyah', 'cls-4a', 4);
    const s2 = makeStudent('stu-1002', 'Budi', 'cls-4a', 4);
    const s3 = makeStudent('stu-1003', 'Citra', 'cls-5a', 5);
    const classMap = new Map([
      ['cls-4a', { name: 'Kelas 4A' }],
      ['cls-5a', { name: 'Kelas 5A' }],
    ]);

    const rows = buildFinalReportEngineRows({
      students: [s1, s2, s3],
      classMap,
      stage2Rows: [makeStage2(s1, 90), makeStage2(s2, null), makeStage2(s3, 80)],
      stage3Rows: [
        makeStage3(s1, 4, 3.6, 4, 0),
        makeStage3(s2, null, null, null, 0),
        makeStage3(s3, 3.2, 3.2, 3.6, 1),
      ],
      stage4Rows: [
        makeStage4(s1, 92, 4),
        makeStage4(s2, null, null),
        makeStage4(s3, 84, 3),
      ],
      weights: extractWeightValues(DEFAULT_WEIGHT_PRESET),
      configVersion: 1,
      exemptions: [],
      savedReports: [],
    });

    const analytics = buildFivePillarAnalytics(rows, 75);
    assert.equal(analytics.totalStudents, 3);
    assert.equal(analytics.completeness.allFiveComplete, 2);
    assert.equal(analytics.completeness.btdAll, 1);
    assert.equal(analytics.tahfidzTotals.totalUniquePassedVerses, 24);
    assert.equal(analytics.habituationTotals.topActivities[0]?.name, 'Salat Dhuha');
    assert.equal(analytics.attitudeTotals.studentsWithKi1, 2);

    const clsRows = buildClassComparisonRows(rows, 75);
    assert.equal(clsRows.length, 2);
    assert.equal(clsRows[0].className, 'Kelas 4A');
    assert.equal(clsRows[0].btdCount, 1);
    assert.equal(clsRows[0].computedCount, 1);
    assert.equal(clsRows[0].lockStatus, 'open');
  });

  it('builds annual recap without inventing missing semester data', () => {
    const s1 = makeStudent('stu-2001', 'Zaid', 'cls-4a', 4);
    const s2 = makeStudent('stu-2002', 'Hana', 'cls-4a', 4);
    const classMap = new Map([['cls-4a', { name: 'Kelas 4A' }]]);
    const weights = extractWeightValues(DEFAULT_WEIGHT_PRESET);

    const ganjil = buildFinalReportEngineRows({
      students: [s1, s2],
      classMap,
      stage2Rows: [makeStage2(s1, 80), makeStage2(s2, null)],
      stage3Rows: [],
      stage4Rows: [],
      weights,
      configVersion: 1,
      exemptions: [],
      savedReports: [],
    });
    const genap = buildFinalReportEngineRows({
      students: [s1, s2],
      classMap,
      stage2Rows: [makeStage2(s1, 90), makeStage2(s2, null)],
      stage3Rows: [],
      stage4Rows: [],
      weights,
      configVersion: 1,
      exemptions: [],
      savedReports: [],
    });

    const annual = buildAnnualRecapRows({
      students: [s1, s2],
      classMap,
      ganjilRows: ganjil,
      genapRows: genap,
      kktpThreshold: 75,
    });

    const hana = annual.find((r) => r.student.id === 'stu-2002')!;
    const zaid = annual.find((r) => r.student.id === 'stu-2001')!;
    assert.equal(zaid.annualAverage, 85);
    assert.equal(zaid.progressionDelta, 10);
    assert.ok(zaid.annualDescription.includes('+10'));
    assert.equal(hana.annualAverage, null);
    assert.equal(hana.annualPredicateCode, '-');
    assert.ok(hana.annualDescription.includes('BTD'));

    const singleSemDesc = buildAnnualFactualDescription({
      studentName: 'Umar',
      ganjilScore: 84,
      genapScore: null,
      annualAverage: 84,
      annualPredicateLabel: 'Baik',
      kktpThreshold: 75,
      ganjilExemptCount: 0,
      genapExemptCount: 0,
    });
    assert.ok(singleSemDesc.includes('tidak dihitung nol'));
  });

  it('produces verifiable deterministic source traceability and safe CSV output', () => {
    const s1 = makeStudent('stu-3001', '=MALICIOUS()', 'cls-4a', 4);
    const classMap = new Map([['cls-4a', { name: 'Kelas 4A' }]]);
    const rows = buildFinalReportEngineRows({
      students: [s1],
      classMap,
      stage2Rows: [makeStage2(s1, 88)],
      stage3Rows: [makeStage3(s1, 4, 4, 4, 0)],
      stage4Rows: [makeStage4(s1, 90, 4)],
      weights: extractWeightValues(DEFAULT_WEIGHT_PRESET),
      configVersion: 1,
      exemptions: [],
      savedReports: [],
    });

    const trace = buildStudentSourceTraceability(rows[0]);
    assert.equal(trace.items.length, 5);
    assert.match(trace.traceHashCode, /^PAI-[0-9A-F]{8}$/);
    assert.equal(trace.items[0].recordCount, 2); // 2 summative assessments
    assert.equal(trace.items[3].recordCount, 3); // 3 tahfidz entries

    const csv = buildCsvContent(
      ['Nama', 'Nilai', 'Catatan'],
      [['=SUM(A1:A2)', null, 'Baik, "sangat tertib"']],
      sanitizeExcelCell
    );
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes("'=SUM(A1:A2)"));
    assert.ok(csv.includes(',BTD,'));
    assert.ok(csv.includes('"Baik, ""sangat tertib"""'));

    const archiveNum = generateReportArchiveNumber({
      academicYearName: '2026/2027',
      semester: 'tahunan',
      classLabel: 'Kelas 4A',
      dateIso: '2026-12-28',
    });
    assert.equal(archiveNum, 'LAP-PAI/20262027/THN/KELAS4A/20261228');
  });
});
