import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAttendanceSummary,
  computeClassRecap,
  computeJournalStats,
  computeScoreOutcome,
  computeTpAnalytics,
  determineScoreChangeType,
  makeScoreDocId,
  validateAssessmentForm,
  validateBulkScoreEntries,
  validateQuestionBankForm,
  validateTeachingJournalForm,
} from './assessmentUtils';
import type {
  Assessment,
  LearningObjective,
  Score,
  Student,
  TeachingJournal,
} from '../types';

test('computeAttendanceSummary tallies H/S/I/A accurately', () => {
  const summary = computeAttendanceSummary({
    s1: 'H',
    s2: 'H',
    s3: 'S',
    s4: 'I',
    s5: 'A',
  });
  assert.deepEqual(summary, { hadir: 2, sakit: 1, izin: 1, alpha: 1, total: 5 });
});

test('computeScoreOutcome applies KKTP, remedial cap, and pengayaan threshold', () => {
  // Below KKTP without remedial
  assert.deepEqual(computeScoreOutcome(65, false, 0, 75, 100), {
    finalScore: 65,
    status: 'belum_tuntas',
  });
  // Below KKTP with remedial score above KKTP -> capped at KKTP
  assert.deepEqual(computeScoreOutcome(60, true, 88, 75, 100), {
    finalScore: 75,
    status: 'tuntas',
  });
  // Below KKTP with remedial still below KKTP -> uses remedial score
  assert.deepEqual(computeScoreOutcome(55, true, 68, 75, 100), {
    finalScore: 68,
    status: 'belum_tuntas',
  });
  // At KKTP
  assert.deepEqual(computeScoreOutcome(75, false, 0, 75, 100), {
    finalScore: 75,
    status: 'tuntas',
  });
  // Enrichment threshold (75 + 15 = 90)
  assert.deepEqual(computeScoreOutcome(92, false, 0, 75, 100), {
    finalScore: 92,
    status: 'pengayaan',
  });
  // Custom maxScore (50) with KKTP 38 -> enrichment threshold 50
  assert.deepEqual(computeScoreOutcome(45, false, 0, 38, 50), {
    finalScore: 45,
    status: 'tuntas',
  });
});

test('determineScoreChangeType and makeScoreDocId work deterministically', () => {
  assert.equal(makeScoreDocId('asm-1', 'stu-9'), 'asm-1_stu-9');
  assert.equal(determineScoreChangeType(undefined, 80, false, 0, 'tuntas'), 'input');

  const prev = {
    hasRemedial: false,
    remedialScore: 0,
    rawScore: 60,
    status: 'belum_tuntas',
  } as Score;

  assert.equal(determineScoreChangeType(prev, 60, true, 78, 'tuntas'), 'remedial');
  assert.equal(determineScoreChangeType(prev, 95, false, 0, 'pengayaan'), 'pengayaan');
  assert.equal(determineScoreChangeType(prev, 70, false, 0, 'belum_tuntas'), 'koreksi');
});

test('validateTeachingJournalForm rejects invalid inputs and accepts valid data', () => {
  const invalid = validateTeachingJournalForm({
    date: '26-12-2026',
    classId: '',
    semester: 'ganjil',
    jpCount: 0,
    learningObjectiveId: '',
    lessonModuleId: '',
    materialTitle: 'A',
    method: 'X',
    activities: 'ok',
    reflection: '',
    followUp: '',
    attendanceRecords: {},
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.date);
  assert.ok(invalid.errors.classId);
  assert.ok(invalid.errors.jpCount);
  assert.ok(invalid.errors.learningObjectiveId);
  assert.ok(invalid.errors.materialTitle);
  assert.ok(invalid.errors.method);
  assert.ok(invalid.errors.activities);

  const valid = validateTeachingJournalForm({
    date: '2026-08-12',
    classId: 'kelas-4',
    semester: 'ganjil',
    jpCount: 4,
    learningObjectiveId: 'tp-1',
    lessonModuleId: 'mod-1',
    materialTitle: 'Teladan Asmaul Husna',
    method: 'Diskusi kelompok & refleksi',
    activities: 'Peserta didik mengidentifikasi makna Asmaul Husna dalam kehidupan sehari-hari.',
    reflection: 'Siswa antusias.',
    followUp: 'Latihan pembiasaan.',
    attendanceRecords: { s1: 'H', s2: 'S' },
  });
  assert.equal(valid.valid, true);
});

test('validateQuestionBankForm and validateAssessmentForm enforce bounds', () => {
  const badQ = validateQuestionBankForm({
    learningObjectiveId: '',
    questionType: 'pg',
    cognitiveLevel: 'C2',
    difficulty: 'mudah',
    indicator: 'x',
    prompt: 'y',
    options: ['A saja', '', '', ''],
    answerKey: '',
    maxScore: 0,
    sourceReference: '',
  });
  assert.equal(badQ.valid, false);
  assert.ok(badQ.errors.options);
  assert.ok(badQ.errors.maxScore);

  const badA = validateAssessmentForm({
    title: 'U',
    type: 'sumatif',
    classId: 'kelas-4',
    semester: 'ganjil',
    learningObjectiveId: 'tp-1',
    date: '2026-09-10',
    maxScore: 100,
    kktpScore: 120,
    weight: 0,
    description: '',
    rubricCriteria: [{ id: 'r1', criterion: '', maxPoints: 0, descriptor: '' }],
    questionIds: [],
  });
  assert.equal(badA.valid, false);
  assert.ok(badA.errors.title);
  assert.ok(badA.errors.kktpScore);
  assert.ok(badA.errors.weight);
  assert.ok(badA.errors.rubricCriteria);

  const goodA = validateAssessmentForm({
    title: 'Sumatif Bab 1',
    type: 'sumatif',
    classId: 'kelas-4',
    semester: 'ganjil',
    learningObjectiveId: 'tp-1',
    date: '2026-09-10',
    maxScore: 100,
    kktpScore: 75,
    weight: 20,
    description: 'Asesmen tertulis bab 1.',
    rubricCriteria: [{ id: 'r1', criterion: 'Ketepatan Jawaban', maxPoints: 100, descriptor: 'Sangat tepat' }],
    questionIds: ['q1'],
  });
  assert.equal(goodA.valid, true);
});

test('validateBulkScoreEntries rejects out-of-range scores', () => {
  const res = validateBulkScoreEntries(
    [
      {
        studentId: 's1',
        studentName: 'Ahmad',
        rawScore: 105,
        hasRemedial: false,
        remedialScore: 0,
        remedialNote: '',
        enrichmentNote: '',
        feedback: '',
        reason: 'Input awal',
      },
    ],
    100
  );
  assert.equal(res.valid, false);
  assert.ok(res.errors.s1);
});

test('computeJournalStats, computeTpAnalytics, and computeClassRecap aggregate correctly', () => {
  const journals = [
    {
      classId: 'kelas-4',
      jpCount: 4,
      attendanceSummary: { hadir: 18, sakit: 1, izin: 1, alpha: 0, total: 20 },
    },
    {
      classId: 'kelas-5',
      jpCount: 4,
      attendanceSummary: { hadir: 19, sakit: 1, izin: 0, alpha: 0, total: 20 },
    },
  ] as TeachingJournal[];

  const jStats = computeJournalStats(journals);
  assert.equal(jStats.totalSessions, 2);
  assert.equal(jStats.totalJp, 8);
  assert.equal(jStats.averageAttendancePct, 92.5);
  assert.equal(jStats.classCount, 2);

  const tps = [
    { id: 'tp-1', code: 'TP 4.1', description: 'Memahami Q.S. Al-Hujurat', element: "Al-Qur'an dan Hadis", grade: 4, semester: 'ganjil' },
  ] as LearningObjective[];

  const assessments = [
    { id: 'a-1', learningObjectiveId: 'tp-1', kktpScore: 75, weight: 1 },
    { id: 'a-2', learningObjectiveId: 'tp-1', kktpScore: 75, weight: 3 },
  ] as Assessment[];

  const students = [
    { id: 's-1', fullName: 'Aisyah', nis: '101', currentClassId: 'kelas-4', currentGrade: 4 },
    { id: 's-2', fullName: 'Budi', nis: '102', currentClassId: 'kelas-4', currentGrade: 4 },
  ] as Student[];

  const scores = [
    { assessmentId: 'a-1', studentId: 's-1', learningObjectiveId: 'tp-1', finalScore: 80, status: 'tuntas' },
    { assessmentId: 'a-2', studentId: 's-1', learningObjectiveId: 'tp-1', finalScore: 92, status: 'pengayaan' },
    { assessmentId: 'a-1', studentId: 's-2', learningObjectiveId: 'tp-1', finalScore: 60, status: 'belum_tuntas' },
  ] as Score[];

  const tpAnalytics = computeTpAnalytics(tps, assessments, scores);
  assert.equal(tpAnalytics.length, 1);
  assert.equal(tpAnalytics[0].assessmentCount, 2);
  assert.equal(tpAnalytics[0].scoreCount, 3);
  assert.equal(tpAnalytics[0].passRatePct, 66.7);
  assert.equal(tpAnalytics[0].remedialCount, 1);
  assert.equal(tpAnalytics[0].pengayaanCount, 1);

  const recap = computeClassRecap(students, assessments, scores);
  assert.equal(recap[0].studentName, 'Aisyah');
  // Weighted: (80*1 + 92*3) / 4 = 356/4 = 89
  assert.equal(recap[0].weightedAverage, 89);
  assert.equal(recap[0].overallStatus, 'tuntas');
  assert.equal(recap[0].missingCount, 0);

  assert.equal(recap[1].studentName, 'Budi');
  assert.equal(recap[1].weightedAverage, 60);
  assert.equal(recap[1].overallStatus, 'belum_tuntas');
  assert.equal(recap[1].missingCount, 1);
});
