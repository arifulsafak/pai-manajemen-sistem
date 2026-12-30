import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STARTER_MUTABAAH_INDICATORS,
  computeMutabaahCounts,
  computeMutabaahDashboardStats,
  findDuplicateMutabaahRecord,
  makeMutabaahRecordId,
  validateMutabaahIndicatorForm,
  validateMutabaahRecordForm,
} from './mutabaahUtils.ts';
import { deduplicateQueue } from './syncLogic.ts';
import type {
  ClassRoom,
  MutabaahIndicator,
  MutabaahRecord,
  OfflineQueueItem,
  Student,
} from '../types/index.ts';

test('STARTER_MUTABAAH_INDICATORS provides 8 distinct indicators each for Fase A, B, and C', () => {
  const countA = STARTER_MUTABAAH_INDICATORS.filter((i) => i.phase === 'A').length;
  const countB = STARTER_MUTABAAH_INDICATORS.filter((i) => i.phase === 'B').length;
  const countC = STARTER_MUTABAAH_INDICATORS.filter((i) => i.phase === 'C').length;
  assert.equal(countA, 8);
  assert.equal(countB, 8);
  assert.equal(countC, 8);
  const ids = new Set(STARTER_MUTABAAH_INDICATORS.map((i) => i.id));
  assert.equal(ids.size, 24);
});

test('makeMutabaahRecordId is deterministic, short, safe, and sensitive to source/date/indicator', () => {
  const id1 = makeMutabaahRecordId('ta-2026', 'stu-001', 'ind-a-01', '2026-12-29', 'guru_pai');
  const id2 = makeMutabaahRecordId('ta-2026', 'stu-001', 'ind-a-01', '2026-12-29', 'guru_pai');
  const idDiffSource = makeMutabaahRecordId('ta-2026', 'stu-001', 'ind-a-01', '2026-12-29', 'wali_murid');
  const idDiffDate = makeMutabaahRecordId('ta-2026', 'stu-001', 'ind-a-01', '2026-12-30', 'guru_pai');
  const idDiffInd = makeMutabaahRecordId('ta-2026', 'stu-001', 'ind-a-02', '2026-12-29', 'guru_pai');

  assert.equal(id1, id2);
  assert.notEqual(id1, idDiffSource);
  assert.notEqual(id1, idDiffDate);
  assert.notEqual(id1, idDiffInd);
  assert.ok(id1.length <= 40);
  assert.match(id1, /^[a-zA-Z0-9_-]+$/);
});

test('validateMutabaahIndicatorForm and validateMutabaahRecordForm enforce Firestore bounds', () => {
  assert.equal(
    validateMutabaahIndicatorForm({
      phase: 'A',
      category: 'ibadah',
      label: 'ab',
      description: 'x'.repeat(360),
      defaultLocation: 'sekolah',
      isActive: true,
      orderIndex: 600,
    }).valid,
    false
  );
  assert.equal(
    validateMutabaahIndicatorForm({
      phase: 'B',
      category: 'alquran',
      label: 'Murajaah surah pendek',
      description: 'Dilakukan setiap pagi atau setelah Magrib.',
      defaultLocation: 'keduanya',
      isActive: true,
      orderIndex: 10,
    }).valid,
    true
  );

  assert.equal(
    validateMutabaahRecordForm({
      semester: 'ganjil',
      classId: '',
      studentId: '',
      date: '29-12-2026',
      indicatorId: '',
      location: 'sekolah',
      achievementCode: 'M',
      observationSource: 'guru_pai',
      notes: 'x'.repeat(420),
    }).valid,
    false
  );
  assert.equal(
    validateMutabaahRecordForm({
      semester: 'ganjil',
      classId: 'kelas-1',
      studentId: 'stu-1',
      date: '2026-12-29',
      indicatorId: 'ind-a-01',
      location: 'sekolah',
      achievementCode: 'BELUM',
      observationSource: 'guru_pai',
      notes: 'Perlu didampingi saat mengaji.',
    }).valid,
    true
  );
});

test('computeMutabaahCounts keeps unmonitored strictly separate from BELUM (–)', () => {
  const sampleRecords: MutabaahRecord[] = [
    {
      id: 'r1',
      schoolId: 's',
      academicYearId: 'ta',
      semester: 'ganjil',
      classId: 'kelas-1',
      className: 'Kelas I',
      grade: 1,
      phase: 'A',
      studentId: 'stu-1',
      studentName: 'Ahmad',
      date: '2026-12-29',
      indicatorId: 'ind-a-01',
      indicatorLabel: 'Mengaji',
      indicatorCategory: 'alquran',
      location: 'sekolah',
      achievementCode: 'M',
      observationSource: 'guru_pai',
      notes: '',
      recordedByName: 'Guru',
      revisionCount: 1,
      lastChangeReason: '',
      createdBy: 'u1',
      updatedBy: 'u1',
    },
    {
      id: 'r2',
      schoolId: 's',
      academicYearId: 'ta',
      semester: 'ganjil',
      classId: 'kelas-1',
      className: 'Kelas I',
      grade: 1,
      phase: 'A',
      studentId: 'stu-1',
      studentName: 'Ahmad',
      date: '2026-12-29',
      indicatorId: 'ind-a-02',
      indicatorLabel: 'Doa harian',
      indicatorCategory: 'doa_zikir',
      location: 'sekolah',
      achievementCode: 'B',
      observationSource: 'guru_pai',
      notes: '',
      recordedByName: 'Guru',
      revisionCount: 1,
      lastChangeReason: '',
      createdBy: 'u1',
      updatedBy: 'u1',
    },
    {
      id: 'r3',
      schoolId: 's',
      academicYearId: 'ta',
      semester: 'ganjil',
      classId: 'kelas-1',
      className: 'Kelas I',
      grade: 1,
      phase: 'A',
      studentId: 'stu-1',
      studentName: 'Ahmad',
      date: '2026-12-29',
      indicatorId: 'ind-a-03',
      indicatorLabel: 'Wudu',
      indicatorCategory: 'ibadah',
      location: 'sekolah',
      achievementCode: 'BELUM',
      observationSource: 'guru_pai',
      notes: '',
      recordedByName: 'Guru',
      revisionCount: 1,
      lastChangeReason: '',
      createdBy: 'u1',
      updatedBy: 'u1',
    },
  ];

  const counts = computeMutabaahCounts(sampleRecords, 8);
  assert.equal(counts.totalExpected, 8);
  assert.equal(counts.monitored, 3);
  assert.equal(counts.unmonitored, 5);
  assert.equal(counts.mandiri, 1);
  assert.equal(counts.bimbingan, 1);
  assert.equal(counts.belum, 1);

  const dup = findDuplicateMutabaahRecord(sampleRecords, {
    academicYearId: 'ta',
    studentId: 'stu-1',
    indicatorId: 'ind-a-01',
    date: '2026-12-29',
    observationSource: 'guru_pai',
  });
  assert.equal(dup?.id, 'r1');

  const diffSource = findDuplicateMutabaahRecord(sampleRecords, {
    academicYearId: 'ta',
    studentId: 'stu-1',
    indicatorId: 'ind-a-01',
    date: '2026-12-29',
    observationSource: 'wali_murid',
  });
  assert.equal(diffSource, undefined);
});

test('computeMutabaahDashboardStats aggregates by phase, location, and source without numeric scores', () => {
  const classes: ClassRoom[] = [
    {
      id: 'kelas-1',
      schoolId: 's',
      grade: 1,
      name: 'Kelas I',
      phase: 'A',
      isActive: true,
      createdBy: 'u1',
      updatedBy: 'u1',
    },
    {
      id: 'kelas-5',
      schoolId: 's',
      grade: 5,
      name: 'Kelas V',
      phase: 'C',
      isActive: true,
      createdBy: 'u1',
      updatedBy: 'u1',
    },
  ];
  const students: Student[] = [
    {
      id: 's1',
      schoolId: 's',
      fullName: 'Aisyah',
      nis: '1',
      nisn: '',
      gender: 'P',
      birthPlace: '',
      birthDate: '',
      currentClassId: 'kelas-1',
      currentGrade: 1,
      isActive: true,
      status: 'active',
      createdBy: 'u1',
      updatedBy: 'u1',
    },
    {
      id: 's2',
      schoolId: 's',
      fullName: 'Budi',
      nis: '2',
      nisn: '',
      gender: 'L',
      birthPlace: '',
      birthDate: '',
      currentClassId: 'kelas-5',
      currentGrade: 5,
      isActive: true,
      status: 'active',
      createdBy: 'u1',
      updatedBy: 'u1',
    },
  ];
  const indicators: MutabaahIndicator[] = [
    {
      id: 'ind-a-01',
      schoolId: 's',
      phase: 'A',
      category: 'alquran',
      label: 'Mengaji',
      description: '',
      defaultLocation: 'keduanya',
      isDefault: true,
      isActive: true,
      orderIndex: 10,
      createdBy: 'u1',
      updatedBy: 'u1',
    },
    {
      id: 'ind-c-01',
      schoolId: 's',
      phase: 'C',
      category: 'kepemimpinan',
      label: 'Amanah',
      description: '',
      defaultLocation: 'sekolah',
      isDefault: true,
      isActive: false,
      orderIndex: 10,
      createdBy: 'u1',
      updatedBy: 'u1',
    },
  ];
  const records: MutabaahRecord[] = [
    {
      id: 'r1',
      schoolId: 's',
      academicYearId: 'ta',
      semester: 'ganjil',
      classId: 'kelas-1',
      className: 'Kelas I',
      grade: 1,
      phase: 'A',
      studentId: 's1',
      studentName: 'Aisyah',
      date: '2026-12-29',
      indicatorId: 'ind-a-01',
      indicatorLabel: 'Mengaji',
      indicatorCategory: 'alquran',
      location: 'rumah',
      achievementCode: 'M',
      observationSource: 'wali_murid',
      notes: '',
      recordedByName: 'Guru',
      revisionCount: 1,
      lastChangeReason: '',
      createdBy: 'u1',
      updatedBy: 'u1',
    },
  ];

  const stats = computeMutabaahDashboardStats(records, indicators, students, classes, {
    todayIso: '2026-12-29',
  });
  assert.equal(stats.activeStudentCount, 2);
  assert.equal(stats.monitoredStudentCount, 1);
  assert.equal(stats.todayRecords, 1);
  assert.equal(stats.mandiriCount, 1);
  assert.equal(stats.byLocation.rumah, 1);
  assert.equal(stats.bySource.wali_murid, 1);
  assert.equal(stats.activeIndicatorsByPhase.A, 1);
  assert.equal(stats.inactiveIndicatorCount, 1);
});

test('deduplicateQueue merges consecutive pending mutabaahRecord writes for same deterministic ID', () => {
  const base: OfflineQueueItem = {
    clientTxId: 'tx-1',
    entityType: 'mutabaahRecord',
    operation: 'create',
    schoolId: 'sdn',
    documentId: 'mut-20261229-abcd1234',
    payload: { input: { achievementCode: 'B' } },
    status: 'pending',
    createdAtIso: '2026-12-29T01:00:00Z',
    retries: 0,
  };
  const next: OfflineQueueItem = {
    clientTxId: 'tx-2',
    entityType: 'mutabaahRecord',
    operation: 'create',
    schoolId: 'sdn',
    documentId: 'mut-20261229-abcd1234',
    payload: { input: { achievementCode: 'M' } },
    status: 'pending',
    createdAtIso: '2026-12-29T01:01:00Z',
    retries: 0,
  };
  const merged = deduplicateQueue([base], next);
  assert.equal(merged.length, 1);
  assert.equal((merged[0].payload.input as { achievementCode: string }).achievementCode, 'M');
});
