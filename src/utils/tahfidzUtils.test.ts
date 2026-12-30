import test from 'node:test';
import assert from 'node:assert/strict';
import {
  QURAN_SURAHS,
  QURAN_TOTAL_SURAHS,
  QURAN_TOTAL_VERSES,
  formatSurahRange,
  getSurahMeta,
  isValidVerseRange,
} from './quranSurahs';
import {
  computeClassTahfidzSummary,
  computeDailyClassDepositStatuses,
  computeLevel4Evaluation,
  computeStudentTahfidzProgress,
  computeTahfidzEvaluation,
  countUniquePassedVerses,
  findDuplicateTahfidzRecord,
  getLocalTodayIso,
  getNextStudentInRoster,
  level4ToScore100,
  score100ToLevel4,
  validateTahfidzRecordForm,
  validateTahfidzTargetForm,
} from './tahfidzUtils';
import type { ClassRoom, Student, TahfidzRecord, TahfidzTarget } from '../types';

test('canonical 114 surah metadata has sequential IDs 1..114 and exact total 6,236 verses', () => {
  assert.equal(QURAN_SURAHS.length, QURAN_TOTAL_SURAHS);
  let sum = 0;
  for (let i = 0; i < QURAN_SURAHS.length; i += 1) {
    assert.equal(QURAN_SURAHS[i].surahNumber, i + 1);
    assert.ok(QURAN_SURAHS[i].totalVerses >= 3);
    assert.ok(QURAN_SURAHS[i].totalVerses <= 286);
    sum += QURAN_SURAHS[i].totalVerses;
  }
  assert.equal(sum, QURAN_TOTAL_VERSES);
  assert.equal(getSurahMeta(1)?.totalVerses, 7);
  assert.equal(getSurahMeta(2)?.totalVerses, 286);
  assert.equal(getSurahMeta(114)?.totalVerses, 6);
});

test('isValidVerseRange and formatSurahRange validate flexible verse ranges accurately', () => {
  assert.equal(isValidVerseRange(112, 1, 4), true);
  assert.equal(isValidVerseRange(112, 1, 5), false);
  assert.equal(isValidVerseRange(78, 10, 5), false);
  assert.equal(isValidVerseRange(0, 1, 1), false);
  assert.equal(isValidVerseRange(115, 1, 1), false);
  assert.equal(formatSurahRange(112, 'Al-Ikhlas', 1, 4), '112. Al-Ikhlas : 1–4');
  assert.equal(formatSurahRange(1, 'Al-Fatihah', 7, 7), '1. Al-Fatihah : 7');
});

test('computeTahfidzEvaluation averages all 5 rubric aspects and assigns predicate/status', () => {
  assert.deepEqual(computeTahfidzEvaluation(95, 90, 90, 90, 95), {
    averageScore: 92,
    predicate: 'mumtaz',
    status: 'lulus',
  });
  assert.deepEqual(computeTahfidzEvaluation(85, 80, 82, 83, 85), {
    averageScore: 83,
    predicate: 'jayyid_jiddan',
    status: 'lulus',
  });
  assert.deepEqual(computeTahfidzEvaluation(75, 75, 75, 75, 75), {
    averageScore: 75,
    predicate: 'jayyid',
    status: 'lulus',
  });
  assert.deepEqual(computeTahfidzEvaluation(70, 68, 65, 67, 70), {
    averageScore: 68,
    predicate: 'maqbul',
    status: 'ulang',
  });
  assert.deepEqual(computeTahfidzEvaluation(55, 50, 50, 55, 60), {
    averageScore: 54,
    predicate: 'perlu_bimbingan',
    status: 'ulang',
  });
});

test('validateTahfidzTargetForm and validateTahfidzRecordForm enforce surah/verse and score bounds', () => {
  const badTarget = validateTahfidzTargetForm({
    scope: 'student',
    classId: '',
    studentId: '',
    semester: 'ganjil',
    surahNumber: 112,
    startVerse: 1,
    endVerse: 10,
    dueDate: '2026/12/01',
    notes: '',
  });
  assert.equal(badTarget.valid, false);
  assert.ok(badTarget.errors.classId);
  assert.ok(badTarget.errors.studentId);
  assert.ok(badTarget.errors.endVerse);
  assert.ok(badTarget.errors.dueDate);

  const badRec = validateTahfidzRecordForm({
    studentId: '',
    targetId: '',
    semester: 'ganjil',
    date: 'bad-date',
    entryType: 'setoran',
    surahNumber: 114,
    startVerse: 1,
    endVerse: 7,
    fluencyScore: 101,
    accuracyScore: 80,
    tajwidScore: -1,
    makhrajScore: 80,
    adabScore: 90,
    notes: '',
    examinerName: 'A',
  });
  assert.equal(badRec.valid, false);
  assert.ok(badRec.errors.studentId);
  assert.ok(badRec.errors.date);
  assert.ok(badRec.errors.endVerse);
  assert.ok(badRec.errors.fluencyScore);
  assert.ok(badRec.errors.tajwidScore);
  assert.ok(badRec.errors.examinerName);
});

test('progress aggregation deduplicates repeated verse deposits and ignores failed/murajaah for new verse count', () => {
  const classes = [{ id: 'kelas-4', name: 'Kelas IV', grade: 4, phase: 'B' }] as ClassRoom[];
  const students = [
    { id: 's1', fullName: 'Aisyah', nis: '101', currentClassId: 'kelas-4', currentGrade: 4 },
  ] as Student[];
  const targets = [
    { scope: 'class', classId: 'kelas-4', surahNumber: 112, startVerse: 1, endVerse: 4 }, // 4 verses
    { scope: 'student', studentId: 's1', classId: 'kelas-4', surahNumber: 113, startVerse: 1, endVerse: 5 }, // 5 verses
  ] as TahfidzTarget[];
  const records = [
    {
      studentId: 's1',
      entryType: 'setoran',
      surahNumber: 112,
      startVerse: 1,
      endVerse: 4,
      status: 'lulus',
      averageScore: 90,
      fluencyScore: 90,
      accuracyScore: 90,
      tajwidScore: 90,
      makhrajScore: 90,
      adabScore: 90,
      date: '2026-08-01',
    },
    // Repeat overlap on Al-Ikhlas 2-4 should NOT double count
    {
      studentId: 's1',
      entryType: 'setoran',
      surahNumber: 112,
      startVerse: 2,
      endVerse: 4,
      status: 'lulus',
      averageScore: 95,
      fluencyScore: 95,
      accuracyScore: 95,
      tajwidScore: 95,
      makhrajScore: 95,
      adabScore: 95,
      date: '2026-08-05',
    },
    // Murajaah does NOT increase new unique verses
    {
      studentId: 's1',
      entryType: 'murajaah',
      surahNumber: 113,
      startVerse: 1,
      endVerse: 5,
      status: 'lulus',
      averageScore: 85,
      fluencyScore: 85,
      accuracyScore: 85,
      tajwidScore: 85,
      makhrajScore: 85,
      adabScore: 85,
      date: '2026-08-10',
    },
    // Failed setoran does NOT count as passed
    {
      studentId: 's1',
      entryType: 'setoran',
      surahNumber: 114,
      startVerse: 1,
      endVerse: 6,
      status: 'ulang',
      averageScore: 60,
      fluencyScore: 60,
      accuracyScore: 60,
      tajwidScore: 60,
      makhrajScore: 60,
      adabScore: 60,
      date: '2026-08-12',
    },
  ] as TahfidzRecord[];

  assert.equal(countUniquePassedVerses(records), 4);
  const stuProg = computeStudentTahfidzProgress(students, classes, targets, records);
  assert.equal(stuProg[0].passedVerseCount, 4);
  assert.equal(stuProg[0].targetVerseCount, 9);
  assert.equal(stuProg[0].coveredTargetVerses, 4);
  assert.equal(stuProg[0].targetPct, 44.4);
  assert.equal(stuProg[0].setoranCount, 3);
  assert.equal(stuProg[0].murajaahCount, 1);
  assert.equal(stuProg[0].averageScore, 82.5);

  const clsSum = computeClassTahfidzSummary(classes, stuProg);
  assert.equal(clsSum[0].activeStudentCount, 1);
  assert.equal(clsSum[0].averageTargetPct, 44.4);
  assert.equal(clsSum[0].averageScore, 82.5);
});

test('computeLevel4Evaluation uses (sum/20)*100 formula and maps cleanly with 0-100 scale', () => {
  const perfect = computeLevel4Evaluation({
    fluency: 4,
    accuracy: 4,
    tajwid: 4,
    makhraj: 4,
    adab: 4,
  });
  assert.equal(perfect.totalRawScore, 20);
  assert.equal(perfect.finalScore, 100);
  assert.equal(perfect.status, 'lulus');
  assert.equal(perfect.predicate, 'mumtaz');
  assert.equal(perfect.scaledScores.fluencyScore, 100);

  const good = computeLevel4Evaluation({
    fluency: 3,
    accuracy: 3,
    tajwid: 3,
    makhraj: 3,
    adab: 3,
  });
  assert.equal(good.totalRawScore, 15);
  assert.equal(good.finalScore, 75);
  assert.equal(good.status, 'lulus');
  assert.equal(good.predicate, 'jayyid');

  const mixed = computeLevel4Evaluation({
    fluency: 4,
    accuracy: 3,
    tajwid: 2,
    makhraj: 2,
    adab: 3,
  });
  assert.equal(mixed.totalRawScore, 14);
  assert.equal(mixed.finalScore, 70);
  assert.equal(mixed.status, 'ulang');

  const lowest = computeLevel4Evaluation({
    fluency: 1,
    accuracy: 1,
    tajwid: 1,
    makhraj: 1,
    adab: 1,
  });
  assert.equal(lowest.totalRawScore, 5);
  assert.equal(lowest.finalScore, 25);
  assert.equal(lowest.status, 'ulang');
  assert.equal(lowest.predicate, 'perlu_bimbingan');

  assert.equal(level4ToScore100(4), 100);
  assert.equal(level4ToScore100(1), 25);
  assert.equal(score100ToLevel4(100), 4);
  assert.equal(score100ToLevel4(75), 3);
  assert.equal(score100ToLevel4(50), 2);
  assert.equal(score100ToLevel4(25), 1);

  assert.match(getLocalTodayIso(new Date(2026, 0, 5, 1, 0, 0)), /^2026-01-05$/);
});

test('findDuplicateTahfidzRecord, daily class statuses, and next-student flow work accurately', () => {
  const students = [
    { id: 's1', fullName: 'Aisyah', nis: '001', currentClassId: 'k1', currentGrade: 1 },
    { id: 's2', fullName: 'Budi', nis: '002', currentClassId: 'k1', currentGrade: 1 },
    { id: 's3', fullName: 'Citra', nis: '003', currentClassId: 'k1', currentGrade: 1 },
  ] as Student[];

  const records = [
    {
      id: 'r1',
      studentId: 's1',
      date: '2026-12-27',
      entryType: 'setoran',
      surahNumber: 112,
      surahName: 'Al-Ikhlas',
      startVerse: 1,
      endVerse: 4,
      averageScore: 85,
      status: 'lulus',
    },
    {
      id: 'r2',
      studentId: 's2',
      date: '2026-12-27',
      entryType: 'setoran',
      surahNumber: 112,
      surahName: 'Al-Ikhlas',
      startVerse: 1,
      endVerse: 4,
      averageScore: 50,
      status: 'ulang',
    },
  ] as TahfidzRecord[];

  const queueItems = [
    {
      entityType: 'tahfidzRecord',
      operation: 'create',
      status: 'pending',
      documentId: 'thf-q1',
      payload: {
        academicYearId: 'ta-2026-2027',
        surahName: 'Al-Falaq',
        input: {
          studentId: 's3',
          targetId: '',
          semester: 'ganjil',
          date: '2026-12-27',
          entryType: 'setoran',
          surahNumber: 113,
          startVerse: 1,
          endVerse: 5,
          fluencyScore: 75,
          accuracyScore: 75,
          tajwidScore: 75,
          makhrajScore: 75,
          adabScore: 100,
          notes: '',
          examinerName: 'Guru PAI',
        },
      },
    },
  ];

  assert.equal(
    findDuplicateTahfidzRecord(records, queueItems, {
      studentId: 's1',
      date: '2026-12-27',
      entryType: 'setoran',
      surahNumber: 112,
      startVerse: 1,
      endVerse: 4,
    }).source,
    'server'
  );
  assert.equal(
    findDuplicateTahfidzRecord(records, queueItems, {
      studentId: 's3',
      date: '2026-12-27',
      entryType: 'setoran',
      surahNumber: 113,
      startVerse: 1,
      endVerse: 5,
    }).source,
    'queue'
  );
  assert.equal(
    findDuplicateTahfidzRecord(
      records,
      queueItems,
      {
        studentId: 's1',
        date: '2026-12-27',
        entryType: 'setoran',
        surahNumber: 112,
        startVerse: 1,
        endVerse: 4,
      },
      'r1'
    ).isDuplicate,
    false
  );

  const { rows, summary } = computeDailyClassDepositStatuses(
    students,
    records,
    queueItems,
    '2026-12-27',
    'setoran',
    'ta-2026-2027'
  );
  assert.equal(summary.total, 3);
  assert.equal(summary.sudahSetor, 2); // s1 (server) + s3 (pending_sync)
  assert.equal(summary.perluBimbingan, 1); // s2
  assert.equal(summary.belumSetor, 0);
  assert.equal(summary.pendingSync, 1);
  assert.equal(rows[2].pendingSync, true);

  // Next student prioritizes belum_setor
  const nextRows = rows.map((r, i) =>
    i === 2 ? { ...r, status: 'belum_setor' as const, pendingSync: false } : r
  );
  assert.equal(getNextStudentInRoster(nextRows, 's1')?.id, 's3');
});
