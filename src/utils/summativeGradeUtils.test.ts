import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeClassSummativeOverview,
  computeEqualWeights,
  computeNormalizedScore,
  computeStudentSummativeSummary,
  computeSummativeTpBreakdown,
  getAcademicPredicate,
  isSummativeAssessment,
  isSupportingAssessment,
  validateSummativeWeights,
} from './summativeGradeUtils.ts';
import type { Assessment, LearningObjective, Score, Student } from '../types/index.ts';

function makeStudent(id: string, name: string, classId = 'c-4a'): Student {
  return {
    id,
    schoolId: 'sdn-3-genteng-wetan',
    fullName: name,
    nis: `NIS-${id}`,
    nisn: `00000000${id}`,
    gender: 'L',
    birthPlace: 'Banyuwangi',
    birthDate: '2016-01-01',
    currentClassId: classId,
    currentGrade: 4,
    isActive: true,
    status: 'active',
    createdBy: 'u1',
    updatedBy: 'u1',
  };
}

function makeAssessment(
  id: string,
  type: Assessment['type'],
  opts: Partial<Assessment> = {}
): Assessment {
  return {
    id,
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    title: `Asesmen ${id}`,
    type,
    classId: 'c-4a',
    className: 'Kelas 4A',
    grade: 4,
    phase: 'B',
    semester: 'ganjil',
    learningObjectiveId: 'tp-1',
    date: '2026-09-10',
    maxScore: 100,
    kktpScore: 75,
    weight: 50,
    description: '',
    rubricCriteria: [],
    questionIds: [],
    createdBy: 'u1',
    updatedBy: 'u1',
    ...opts,
  };
}

function makeScore(
  assessmentId: string,
  studentId: string,
  finalScore: number,
  opts: Partial<Score> = {}
): Score {
  return {
    id: `${assessmentId}_${studentId}`,
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    assessmentId,
    studentId,
    studentName: `Siswa ${studentId}`,
    classId: 'c-4a',
    grade: 4,
    semester: 'ganjil',
    learningObjectiveId: 'tp-1',
    rawScore: finalScore,
    hasRemedial: false,
    remedialScore: 0,
    finalScore,
    status: finalScore >= 90 ? 'pengayaan' : finalScore >= 75 ? 'tuntas' : 'belum_tuntas',
    remedialNote: '',
    enrichmentNote: '',
    feedback: '',
    revisionCount: 1,
    lastChangeReason: 'Input awal',
    createdBy: 'u1',
    updatedBy: 'u1',
    ...opts,
  };
}

describe('summativeGradeUtils', () => {
  it('classifies summative vs supporting assessment types strictly', () => {
    assert.equal(isSummativeAssessment({ type: 'sumatif' }), true);
    assert.equal(isSummativeAssessment({ type: 'praktik' }), true);
    assert.equal(isSummativeAssessment({ type: 'proyek' }), true);

    for (const t of ['diagnostik', 'formatif', 'observasi', 'portofolio'] as const) {
      assert.equal(isSummativeAssessment({ type: t }), false);
      assert.equal(isSupportingAssessment({ type: t }), true);
    }
  });

  it('STRICTLY excludes formatif, diagnostik, observasi, and portofolio from academic weighted average', () => {
    const stu = makeStudent('1', 'Ahmad');
    const assessments: Assessment[] = [
      makeAssessment('s1', 'sumatif', { weight: 60 }),
      makeAssessment('s2', 'praktik', { weight: 40 }),
      makeAssessment('f1', 'formatif', { weight: 100 }),
      makeAssessment('d1', 'diagnostik', { weight: 100 }),
      makeAssessment('o1', 'observasi', { weight: 100 }),
      makeAssessment('p1', 'portofolio', { weight: 100 }),
    ];
    const scores: Score[] = [
      makeScore('s1', '1', 80),
      makeScore('s2', '1', 90),
      // Supporting scores are extreme zeros/hundreds — must NOT affect weightedAverage!
      makeScore('f1', '1', 10),
      makeScore('d1', '1', 20),
      makeScore('o1', '1', 0),
      makeScore('p1', '1', 15),
    ];

    const res = computeStudentSummativeSummary([stu], assessments, scores, {
      classId: 'c-4a',
      semester: 'ganjil',
    });

    assert.equal(res.summativeAssessments.length, 2);
    assert.equal(res.supportingAssessments.length, 4);
    assert.equal(res.rows[0].weightedAverage, 84); // (80*60 + 90*40)/100 = 84
    assert.equal(res.rows[0].supportingScoreCount, 4);
    assert.equal(res.rows[0].supportingAverageRef, 11.3); // (10+20+0+15)/4 = 11.25 -> 11.3
    assert.equal(res.rows[0].overallStatus, 'tuntas');
  });

  it('handles uneven weights and normalizes when weights do not sum to 100', () => {
    const stu = makeStudent('1', 'Budi');
    const assessments = [
      makeAssessment('s1', 'sumatif', { weight: 30 }),
      makeAssessment('s2', 'proyek', { weight: 10 }),
    ];
    const scores = [
      makeScore('s1', '1', 80),
      makeScore('s2', '1', 100),
    ];

    const res = computeStudentSummativeSummary([stu], assessments, scores, {
      classId: 'c-4a',
      semester: 'ganjil',
    });
    // (80*30 + 100*10) / 40 = 3400/40 = 85
    assert.equal(res.rows[0].weightedAverage, 85);
    assert.equal(res.rows[0].totalWeightUsed, 40);
  });

  it('normalizes scores with different maxScore values to a 0-100 scale', () => {
    assert.equal(computeNormalizedScore(40, 50), 80);
    assert.equal(computeNormalizedScore(10, 0), 0);

    const stu = makeStudent('1', 'Citra');
    const assessments = [
      makeAssessment('s1', 'sumatif', { maxScore: 50, kktpScore: 38, weight: 50 }),
      makeAssessment('s2', 'praktik', { maxScore: 100, kktpScore: 75, weight: 50 }),
    ];
    const scores = [
      makeScore('s1', '1', 45), // 90/100 normalized
      makeScore('s2', '1', 80), // 80/100 normalized
    ];

    const res = computeStudentSummativeSummary([stu], assessments, scores, {
      classId: 'c-4a',
      semester: 'ganjil',
    });
    assert.equal(res.rows[0].weightedAverage, 85);
  });

  it('preserves raw score separately from remedial final score', () => {
    const stu = makeStudent('1', 'Dina');
    const assessments = [makeAssessment('s1', 'sumatif', { weight: 100, kktpScore: 75 })];
    const scores = [
      makeScore('s1', '1', 75, {
        rawScore: 55,
        hasRemedial: true,
        remedialScore: 88,
        finalScore: 75,
        status: 'tuntas',
      }),
    ];

    const res = computeStudentSummativeSummary([stu], assessments, scores, {
      classId: 'c-4a',
      semester: 'ganjil',
    });

    assert.equal(res.rows[0].rawWeightedAverage, 55);
    assert.equal(res.rows[0].weightedAverage, 75);
    assert.equal(res.rows[0].remedialCompletedCount, 1);
    assert.equal(res.rows[0].remedialActiveCount, 0);
    assert.equal(res.rows[0].cellsByAssessment['s1'].rawScore, 55);
    assert.equal(res.rows[0].cellsByAssessment['s1'].remedialScore, 88);
    assert.equal(res.rows[0].cellsByAssessment['s1'].finalScore, 75);
  });

  it('does NOT count missing assessments as zero in weighted average', () => {
    const stu = makeStudent('1', 'Eko');
    const assessments = [
      makeAssessment('s1', 'sumatif', { weight: 50 }),
      makeAssessment('s2', 'sumatif', { weight: 50 }),
    ];
    const scores = [makeScore('s1', '1', 84)];

    const res = computeStudentSummativeSummary([stu], assessments, scores, {
      classId: 'c-4a',
      semester: 'ganjil',
    });
    assert.equal(res.rows[0].weightedAverage, 84);
    assert.equal(res.rows[0].completedSummativeCount, 1);
    assert.equal(res.rows[0].missingSummativeCount, 1);
  });

  it('validates summative weights and warns when total != 100', () => {
    const bad = validateSummativeWeights([
      { id: 'a', title: 'A', weight: 0 },
      { id: 'b', title: 'B', weight: 101 },
      { id: 'c', title: 'C', weight: 12.5 },
    ]);
    assert.equal(bad.valid, false);
    assert.ok(bad.errors['a']);
    assert.ok(bad.errors['b']);
    assert.ok(bad.errors['c']);

    const proportional = validateSummativeWeights([
      { id: 'a', title: 'A', weight: 30 },
      { id: 'b', title: 'B', weight: 20 },
    ]);
    assert.equal(proportional.valid, true);
    assert.equal(proportional.isExactHundred, false);
    assert.ok(proportional.warning);
    assert.equal(proportional.items[0].normalizedPct, 60);
    assert.equal(proportional.items[1].normalizedPct, 40);

    const equal = computeEqualWeights(3);
    assert.deepEqual(equal, [34, 33, 33]);
    assert.equal(equal.reduce((a, b) => a + b, 0), 100);
  });

  it('computes overview safely on empty data and calculates predicates', () => {
    const overview = computeClassSummativeOverview([], []);
    assert.equal(overview.totalStudents, 0);
    assert.equal(overview.classAverage, null);
    assert.equal(overview.passRatePct, 0);
    assert.equal(overview.completionRatePct, 0);

    assert.equal(getAcademicPredicate(null).code, '-');
    assert.equal(getAcademicPredicate(92).code, 'A');
    assert.equal(getAcademicPredicate(82).code, 'B');
    assert.equal(getAcademicPredicate(74).code, 'C');
    assert.equal(getAcademicPredicate(60).code, 'D');
  });

  it('handles linked TPs and unlinked "umum" assessments gracefully in TP breakdown', () => {
    const tps: LearningObjective[] = [
      {
        id: 'tp-1',
        schoolId: 'sdn-3-genteng-wetan',
        academicYearId: 'ay-1',
        curriculumItemId: 'cp-1',
        code: 'TP 4.1',
        phase: 'B',
        grade: 4,
        semester: 'ganjil',
        element: 'Al-Quran & Hadits',
        description: 'Membaca Q.S. Al-Hujurat ayat 13',
        atpOrder: 1,
        jpAllocation: 4,
        createdBy: 'u1',
        updatedBy: 'u1',
      },
    ];
    const assessments = [
      makeAssessment('s1', 'sumatif', { learningObjectiveId: 'tp-1' }),
      makeAssessment('s2', 'sumatif', { learningObjectiveId: 'umum' }),
    ];
    const scores = [
      makeScore('s1', '1', 80),
      makeScore('s1', '2', 60),
      makeScore('s2', '1', 90),
    ];

    const breakdown = computeSummativeTpBreakdown(tps, assessments, scores);
    assert.equal(breakdown.hasLinkedTp, true);
    assert.equal(breakdown.tpRows.length, 1);
    assert.equal(breakdown.tpRows[0].averageNormalized, 70);
    assert.equal(breakdown.tpRows[0].passRatePct, 50);
    assert.equal(breakdown.unlinkedSummativeAssessments.length, 1);
    assert.equal(breakdown.unlinkedScoreCount, 1);
  });
});
