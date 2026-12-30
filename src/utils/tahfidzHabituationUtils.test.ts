import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIntegratedTahfidzHabituationRecap,
  computeStage4OverviewStats,
  validateHabituationEntry,
} from './tahfidzHabituationUtils';
import type {
  ClassRoom,
  HabituationRecord,
  OfflineQueueItem,
  Student,
  TahfidzRecord,
  TahfidzTarget,
} from '../types';

const classes: ClassRoom[] = [
  {
    id: 'cls-4a',
    schoolId: 'sch-1',
    name: 'Kelas IV',
    grade: 4,
    phase: 'B',
    homeroomTeacher: 'Guru A',
    isActive: true,
    createdBy: 'u1',
    updatedBy: 'u1',
  },
];

const students: Student[] = [
  {
    id: 'stu-1',
    schoolId: 'sch-1',
    nis: '101',
    nisn: '000101',
    fullName: 'Amina Zahra',
    gender: 'P',
    birthPlace: 'Banyuwangi',
    birthDate: '2016-05-10',
    currentClassId: 'cls-4a',
    currentGrade: 4,
    isActive: true,
    status: 'active',
    guardianName: 'Bapak Amina',
    notes: '',
    createdBy: 'u1',
    updatedBy: 'u1',
  },
  {
    id: 'stu-2',
    schoolId: 'sch-1',
    nis: '102',
    nisn: '000102',
    fullName: 'Budi Pratama',
    gender: 'L',
    birthPlace: 'Banyuwangi',
    birthDate: '2016-08-22',
    currentClassId: 'cls-4a',
    currentGrade: 4,
    isActive: true,
    status: 'active',
    guardianName: 'Bapak Budi',
    notes: '',
    createdBy: 'u1',
    updatedBy: 'u1',
  },
];

function makeTahfidzRecord(overrides: Partial<TahfidzRecord> = {}): TahfidzRecord {
  return {
    id: 'thf-1',
    schoolId: 'sch-1',
    academicYearId: 'ta-2026',
    studentId: 'stu-1',
    studentName: 'Amina Zahra',
    classId: 'cls-4a',
    className: 'Kelas IV',
    grade: 4,
    phase: 'B',
    semester: 'ganjil',
    targetId: 'tgt-1',
    date: '2026-08-10',
    entryType: 'setoran',
    surahNumber: 112, // Al-Ikhlas (4 ayat)
    surahName: 'Al-Ikhlas',
    startVerse: 1,
    endVerse: 4,
    verseCount: 4,
    fluencyScore: 100,
    accuracyScore: 100,
    tajwidScore: 75,
    makhrajScore: 75,
    adabScore: 100,
    averageScore: 90,
    predicate: 'mumtaz',
    status: 'lulus',
    notes: 'Lancar dan tartil.',
    examinerName: 'Guru PAI',
    createdBy: 'u1',
    updatedBy: 'u1',
    ...overrides,
  };
}

function makeTarget(overrides: Partial<TahfidzTarget> = {}): TahfidzTarget {
  return {
    id: 'tgt-1',
    schoolId: 'sch-1',
    academicYearId: 'ta-2026',
    scope: 'class',
    classId: 'cls-4a',
    className: 'Kelas IV',
    grade: 4,
    phase: 'B',
    semester: 'ganjil',
    surahNumber: 112, // 4 ayat
    surahName: 'Al-Ikhlas',
    startVerse: 1,
    endVerse: 4,
    verseCount: 4,
    createdBy: 'u1',
    updatedBy: 'u1',
    ...overrides,
  };
}

function makeHabituation(overrides: Partial<HabituationRecord> = {}): HabituationRecord {
  return {
    id: 'hab-1',
    schoolId: 'sch-1',
    academicYearId: 'ta-2026',
    semester: 'ganjil',
    classId: 'cls-4a',
    className: 'Kelas IV',
    studentId: 'stu-1',
    studentName: 'Amina Zahra',
    activityName: 'Salat Duha berjamaah',
    date: '2026-08-12',
    participationStatus: 'rutin',
    frequency: 12,
    qualityScore: 4,
    notes: 'Hadir tepat waktu dan tertib saat salat berjamaah.',
    source: 'manual',
    importBatchId: '',
    createdBy: 'u1',
    updatedBy: 'u1',
    ...overrides,
  };
}

test('separates quantity and quality metrics without double-counting repeated verses', () => {
  const records: TahfidzRecord[] = [
    makeTahfidzRecord({ id: 'thf-1', surahNumber: 112, surahName: 'Al-Ikhlas', startVerse: 1, endVerse: 4, verseCount: 4, averageScore: 90, status: 'lulus' }),
    // Repeat deposit of Al-Ikhlas 1-2 must NOT double count uniquePassedVerses
    makeTahfidzRecord({ id: 'thf-2', date: '2026-08-12', surahNumber: 112, surahName: 'Al-Ikhlas', startVerse: 1, endVerse: 2, verseCount: 2, averageScore: 80, status: 'lulus' }),
    // Partial Al-Falaq (1-3 of 5) with status ulang
    makeTahfidzRecord({ id: 'thf-3', date: '2026-08-15', surahNumber: 113, surahName: 'Al-Falaq', startVerse: 1, endVerse: 3, verseCount: 3, fluencyScore: 50, accuracyScore: 50, tajwidScore: 50, makhrajScore: 50, adabScore: 75, averageScore: 55, predicate: 'perlu_bimbingan', status: 'ulang' }),
    // Murajaah should not increase uniquePassedVerses
    makeTahfidzRecord({ id: 'thf-4', date: '2026-08-18', entryType: 'murajaah', surahNumber: 114, surahName: 'An-Nas', startVerse: 1, endVerse: 6, verseCount: 6, averageScore: 95, status: 'lulus' }),
  ];
  const targets: TahfidzTarget[] = [
    makeTarget({ id: 'tgt-1', surahNumber: 112, startVerse: 1, endVerse: 4 }), // 4
    makeTarget({ id: 'tgt-2', surahNumber: 113, startVerse: 1, endVerse: 5, verseCount: 5 }), // 5 -> total 9
  ];

  const rows = buildIntegratedTahfidzHabituationRecap({
    students,
    classes,
    tahfidzTargets: targets,
    tahfidzRecords: records,
    habituationRecords: [],
    periodScope: 'ganjil',
  });
  const amina = rows.find((r) => r.studentId === 'stu-1')!;
  assert.equal(amina.quantity.uniquePassedVerses, 4); // Al-Ikhlas only
  assert.equal(amina.quantity.totalSubmittedVerses, 9); // 4 + 2 + 3 raw setoran
  assert.equal(amina.quantity.totalMurajaahVerses, 6);
  assert.equal(amina.quantity.setoranCount, 3);
  assert.equal(amina.quantity.murajaahCount, 1);
  assert.deepEqual(amina.quantity.completedSurahNames, ['Al-Ikhlas']);
  assert.equal(amina.quantity.targetVerseCount, 9);
  assert.equal(amina.quantity.coveredTargetVerses, 4);
  assert.equal(amina.quantity.targetCompletionPct, 44.4);

  // Quality kept separate from quantity
  assert.equal(amina.quality.overallAverage100, 80); // (90 + 80 + 55 + 95) / 4
  assert.equal(amina.quality.setoranAverage100, 75); // (90 + 80 + 55) / 3
  assert.equal(amina.quality.murajaahAverage100, 95);
  assert.equal(amina.quality.predicate, 'jayyid');
  assert.equal(amina.quality.passRatePct, 66.7); // 2 of 3 setoran passed
  assert.ok(amina.quality.reinforcementAspectLabels.includes('Tajwid'));
});

test('never assigns zero to missing data (BTD) for tahfidz, target, or habituation', () => {
  const rows = buildIntegratedTahfidzHabituationRecap({
    students,
    classes,
    tahfidzTargets: [],
    tahfidzRecords: [],
    habituationRecords: [
      makeHabituation({
        id: 'hab-btd',
        studentId: 'stu-2',
        studentName: 'Budi Pratama',
        participationStatus: 'btd',
        frequency: 0,
        qualityScore: null,
        notes: 'Siswa belum dapat diamati minggu ini.',
      }),
    ],
    periodScope: 'ganjil',
  });
  const budi = rows.find((r) => r.studentId === 'stu-2')!;
  assert.equal(budi.quantity.targetCompletionPct, null);
  assert.equal(budi.quality.overallAverage100, null);
  assert.equal(budi.quality.predicate, null);
  assert.equal(budi.quality.passRatePct, null);
  assert.equal(budi.habituation.totalFrequency, null);
  assert.equal(budi.habituation.qualityAverage4, null);
  assert.equal(budi.habituation.dominantStatus, 'btd');
  assert.equal(budi.dataStatus, 'btd');
  assert.match(budi.description.tahfidzQuantityText, /BTD|belum ada/i);
  assert.match(budi.description.habituationText, /BTD|belum tersedia/i);
});

test('tracks offline unsynced tahfidz queue separately without inflating confirmed averages', () => {
  const syncItems: OfflineQueueItem[] = [
    {
      clientTxId: 'tx-1',
      schoolId: 'sch-1',
      entityType: 'tahfidzRecord',
      operation: 'create',
      documentId: 'thf-queued-1',
      status: 'pending',
      createdAtIso: '2026-08-20T01:00:00.000Z',
      retries: 0,
      payload: {
        academicYearId: 'ta-2026',
        surahName: 'Al-Falaq',
        averageScore: 100,
        input: {
          studentId: 'stu-2',
          targetId: '',
          semester: 'ganjil',
          date: '2026-08-20',
          entryType: 'setoran',
          surahNumber: 113,
          startVerse: 1,
          endVerse: 5,
          fluencyScore: 100,
          accuracyScore: 100,
          tajwidScore: 100,
          makhrajScore: 100,
          adabScore: 100,
          notes: 'Belum tersinkron',
          examinerName: 'Guru PAI',
        },
      },
    },
    {
      clientTxId: 'tx-2',
      schoolId: 'sch-1',
      entityType: 'tahfidzRecord',
      operation: 'create',
      documentId: 'thf-failed-1',
      status: 'failed',
      createdAtIso: '2026-08-21T01:00:00.000Z',
      retries: 1,
      payload: {
        academicYearId: 'ta-2026',
        surahName: 'An-Nas',
        averageScore: 80,
        input: {
          studentId: 'stu-2',
          targetId: '',
          semester: 'ganjil',
          date: '2026-08-21',
          entryType: 'murajaah',
          surahNumber: 114,
          startVerse: 1,
          endVerse: 6,
          fluencyScore: 75,
          accuracyScore: 75,
          tajwidScore: 75,
          makhrajScore: 75,
          adabScore: 100,
          notes: 'Gagal kirim',
          examinerName: 'Guru PAI',
        },
      },
    },
  ];

  const rows = buildIntegratedTahfidzHabituationRecap({
    students,
    classes,
    tahfidzTargets: [],
    tahfidzRecords: [],
    habituationRecords: [],
    syncItems,
    academicYearId: 'ta-2026',
    periodScope: 'ganjil',
  });
  const budi = rows.find((r) => r.studentId === 'stu-2')!;
  // Must NOT count queued records into confirmed Firestore metrics
  assert.equal(budi.quantity.totalEntries, 0);
  assert.equal(budi.quality.overallAverage100, null);
  // Must surface sync status clearly
  assert.equal(budi.sync.pendingCount, 1);
  assert.equal(budi.sync.failedCount, 1);
  assert.equal(budi.sync.totalUnsynced, 2);
  assert.match(budi.description.tahfidzQuantityText, /menunggu sinkronisasi/i);

  const stats = computeStage4OverviewStats(rows);
  assert.equal(stats.totalUnsyncedTahfidzQueue, 2);
  assert.equal(stats.failedOrConflictSyncCount, 1);
});

test('aggregates habituation frequencies, participation status, evidence, and labeling warnings', () => {
  const habs: HabituationRecord[] = [
    makeHabituation({ id: 'h1', activityName: 'Salat Duha berjamaah', participationStatus: 'rutin', frequency: 10, qualityScore: 4, notes: 'Hadir lebih awal dan tertib.' }),
    makeHabituation({ id: 'h2', activityName: 'Salat Duha berjamaah', participationStatus: 'rutin', frequency: 8, qualityScore: 3, notes: 'Berdoa bersama dengan khusyuk.' }),
    makeHabituation({ id: 'h3', activityName: 'Tadarus pagi', participationStatus: 'sering', frequency: 6, qualityScore: 3, notes: 'Kadang terlihat malas membawa mushaf.' }),
  ];

  const rows = buildIntegratedTahfidzHabituationRecap({
    students,
    classes,
    tahfidzTargets: [],
    tahfidzRecords: [makeTahfidzRecord()],
    habituationRecords: habs,
    periodScope: 'ganjil',
  });
  const amina = rows.find((r) => r.studentId === 'stu-1')!;
  assert.equal(amina.habituation.totalFrequency, 24);
  assert.equal(amina.habituation.dominantStatus, 'rutin');
  assert.equal(amina.habituation.qualityAverage4, 3.33);
  assert.equal(amina.habituation.byActivity.length, 2);
  assert.equal(amina.dataStatus, 'lengkap');
  assert.ok(amina.habituation.labelingWarnings.includes('malas'));
  assert.match(amina.description.habituationText, /Rutin \/ Konsisten/);
  assert.match(amina.description.habituationText, /24 kali/);
});

test('validates habituation entries against Firestore rule boundaries', () => {
  const ok = validateHabituationEntry({
    activityName: 'Infak Jumat',
    date: '2026-08-21',
    participationStatus: 'sering',
    frequency: 4,
    qualityScore: 3,
    notes: 'Berpartisipasi aktif saat pengumpulan infak.',
  });
  assert.equal(ok.valid, true);

  const bad = validateHabituationEntry({
    activityName: 'A',
    date: '21-08-2026',
    participationStatus: 'rutin',
    frequency: 500,
    qualityScore: 5,
    notes: 'x'.repeat(401),
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.activityName);
  assert.ok(bad.errors.date);
  assert.ok(bad.errors.frequency);
  assert.ok(bad.errors.qualityScore);
  assert.ok(bad.errors.notes);
});
