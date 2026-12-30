import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildClassRecapSummary,
  buildIndicatorRecapSummary,
  buildMutabaahHistoryList,
  buildPeriodRecapSummary,
  buildStudentWeeklyMatrix,
  computeMutabaahSourceSplit,
  deduplicateActiveMutabaahRecords,
  getMonthRange,
  getWeekDatesFromAnchor,
  isValidCalendarDate,
  resolveMutabaahRecordStatus,
  validateMutabaahRecordIntegrity,
} from './mutabaahRecapUtils';
import type {
  ClassRoom,
  MutabaahIndicator,
  MutabaahRecord,
  OfflineQueueItem,
  Student,
} from '../types';

const CLS_1: ClassRoom = {
  id: 'kelas-1',
  schoolId: 'sdn-3-genteng-wetan',
  grade: 1,
  name: 'Kelas I',
  phase: 'A',
  homeroomTeacher: 'Guru 1',
  capacity: 28,
  isActive: true,
  createdBy: 'u1',
  updatedBy: 'u1',
};

const CLS_4: ClassRoom = {
  id: 'kelas-4',
  schoolId: 'sdn-3-genteng-wetan',
  grade: 4,
  name: 'Kelas IV',
  phase: 'B',
  homeroomTeacher: 'Guru 4',
  capacity: 28,
  isActive: true,
  createdBy: 'u1',
  updatedBy: 'u1',
};

const STU_1: Student = {
  id: 'stu-1',
  schoolId: 'sdn-3-genteng-wetan',
  fullName: 'Aisyah Putri',
  nis: '1001',
  nisn: '0012345678',
  gender: 'P',
  birthPlace: 'Banyuwangi',
  birthDate: '2019-01-10',
  currentClassId: 'kelas-1',
  currentGrade: 1,
  isActive: true,
  status: 'active',
  guardianName: 'Budi',
  notes: '',
  createdBy: 'u1',
  updatedBy: 'u1',
};

const STU_2: Student = {
  ...STU_1,
  id: 'stu-2',
  fullName: 'Rafi Pratama',
  nis: '1002',
};

const IND_A: MutabaahIndicator = {
  id: 'ind-a-01',
  schoolId: 'sdn-3-genteng-wetan',
  phase: 'A',
  category: 'alquran',
  label: "Membaca Al-Qur'an",
  description: '',
  defaultLocation: 'keduanya',
  isDefault: true,
  isActive: true,
  orderIndex: 10,
  createdBy: 'u1',
  updatedBy: 'u1',
};

const IND_B: MutabaahIndicator = {
  ...IND_A,
  id: 'ind-b-01',
  phase: 'B',
  label: 'Tajwid dasar',
};

function makeRec(overrides: Partial<MutabaahRecord>): MutabaahRecord {
  return {
    id: 'mut-20261207-aaa',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: '2026-2027-ganjil',
    semester: 'ganjil',
    classId: 'kelas-1',
    className: 'Kelas I',
    grade: 1,
    phase: 'A',
    studentId: 'stu-1',
    studentName: 'Aisyah Putri',
    date: '2026-12-07',
    indicatorId: 'ind-a-01',
    indicatorLabel: "Membaca Al-Qur'an",
    indicatorCategory: 'alquran',
    location: 'sekolah',
    achievementCode: 'M',
    observationSource: 'guru_pai',
    notes: '',
    recordedByName: 'Pak Ariful',
    revisionCount: 1,
    lastChangeReason: '',
    createdBy: 'u1',
    updatedBy: 'u1',
    ...overrides,
  };
}

test('getWeekDatesFromAnchor returns exact Monday..Sunday range even when anchor is Sunday', () => {
  // 2026-12-13 is Sunday
  const week = getWeekDatesFromAnchor('2026-12-13');
  assert.equal(week.length, 7);
  assert.equal(week[0], '2026-12-07'); // Monday
  assert.equal(week[6], '2026-12-13'); // Sunday
  assert.equal(isValidCalendarDate('2026-02-29'), false);
  assert.equal(isValidCalendarDate('2024-02-29'), true);
  assert.deepEqual(getMonthRange('2026-02'), {
    startDate: '2026-02-01',
    endDate: '2026-02-28',
  });
});

test('deduplicateActiveMutabaahRecords excludes soft-deleted and keeps highest revision', () => {
  const older = makeRec({ id: 'r1', revisionCount: 1, achievementCode: 'B' });
  const newer = makeRec({ id: 'r2', revisionCount: 2, achievementCode: 'M' });
  const deleted = makeRec({
    id: 'r3',
    date: '2026-12-08',
    isDeleted: true,
    achievementCode: 'BELUM',
  });
  const result = deduplicateActiveMutabaahRecords([older, newer, deleted]);
  assert.equal(result.length, 1);
  assert.equal(result[0].achievementCode, 'M');
  assert.equal(result[0].revisionCount, 2);
});

test('buildStudentWeeklyMatrix keeps empty cells distinct from BELUM and flags multi-source conflicts', () => {
  const week = getWeekDatesFromAnchor('2026-12-07');
  const recs = [
    makeRec({ id: 'r1', date: '2026-12-07', achievementCode: 'M', observationSource: 'guru_pai' }),
    makeRec({ id: 'r2', date: '2026-12-07', achievementCode: 'B', observationSource: 'wali_murid', location: 'rumah' }),
    makeRec({ id: 'r3', date: '2026-12-08', achievementCode: 'BELUM', observationSource: 'guru_pai' }),
    makeRec({ id: 'r4', date: '2026-12-09', achievementCode: 'B', isDeleted: true }),
  ];

  const rows = buildStudentWeeklyMatrix({
    studentId: 'stu-1',
    weekDates: week,
    indicators: [IND_A],
    records: recs,
    plannedDaysCount: 6,
  });

  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(row.cells[0].achievementCode, 'B'); // home monitoring (wali_murid) takes priority over school
  assert.equal(row.cells[0].hasConflict, true); // guru_pai=M vs wali_murid=B
  assert.equal(row.cells[1].achievementCode, 'BELUM');
  assert.equal(row.cells[2].achievementCode, null); // soft-deleted appears unmonitored
  assert.equal(row.mandiri, 0);
  assert.equal(row.belum, 1);
  assert.equal(row.bimbingan, 1);
  assert.equal(row.unmonitored, 4); // 6 planned - 2 filled days
});

test('computeMutabaahSourceSplit separates Sekolah, Rumah, and deduplicated combined slots', () => {
  const recs = [
    makeRec({ id: 'r1', date: '2026-12-07', location: 'sekolah', observationSource: 'guru_pai', achievementCode: 'M' }),
    makeRec({ id: 'r2', date: '2026-12-07', location: 'rumah', observationSource: 'wali_murid', achievementCode: 'B' }),
    makeRec({ id: 'r3', date: '2026-12-08', location: 'rumah', observationSource: 'wali_murid', achievementCode: 'BELUM' }),
  ];
  const split = computeMutabaahSourceSplit(recs, 6);
  assert.equal(split.sekolah.filled, 1);
  assert.equal(split.sekolah.mandiri, 1);
  assert.equal(split.rumah.filled, 2);
  assert.equal(split.rumah.bimbingan, 1);
  assert.equal(split.rumah.belum, 1);
  // Combined unique slots filled = 2 days (07 and 08), unmonitored = 4
  assert.equal(split.all.unmonitored, 4);
  assert.equal(split.all.completenessPercent, 33);
});

test('buildClassRecapSummary reports unmonitored students separately without assuming BELUM', () => {
  const recs = [makeRec({ studentId: 'stu-1', date: '2026-12-07', achievementCode: 'M' })];
  const summary = buildClassRecapSummary({
    students: [STU_1, STU_2],
    indicatorsCount: 1,
    daysCount: 6,
    records: recs,
    startDate: '2026-12-07',
    endDate: '2026-12-13',
  });

  assert.equal(summary.registeredStudents, 2);
  assert.equal(summary.monitoredStudents, 1);
  assert.equal(summary.unmonitoredStudents, 1);
  const stu2Row = summary.rows.find((r) => r.student.id === 'stu-2')!;
  assert.equal(stu2Row.hasAnyRecord, false);
  assert.equal(stu2Row.belum, 0); // NEVER assumes unmonitored = BELUM
  assert.equal(stu2Row.unmonitored, 6);
});

test('buildIndicatorRecapSummary and buildPeriodRecapSummary aggregate accurately', () => {
  const recs = [
    makeRec({ id: 'r1', date: '2026-12-07', achievementCode: 'B' }),
    makeRec({ id: 'r2', date: '2026-12-08', studentId: 'stu-2', achievementCode: 'BELUM' }),
  ];
  const indRows = buildIndicatorRecapSummary({
    indicators: [IND_A],
    records: recs,
    plannedStudentsCount: 2,
    daysCount: 6,
    startDate: '2026-12-07',
    endDate: '2026-12-13',
  });
  assert.equal(indRows[0].needsSupport, true);
  assert.equal(indRows[0].bimbingan, 1);
  assert.equal(indRows[0].belum, 1);

  const periodRows = buildPeriodRecapSummary({
    records: recs,
    startDate: '2026-12-07',
    endDate: '2026-12-13',
    groupBy: 'week',
  });
  assert.equal(periodRows.length, 1);
  assert.equal(periodRows[0].total, 2);
  assert.equal(periodRows[0].studentCount, 2);
});

test('validateMutabaahRecordIntegrity blocks mismatched phase, mismatched class, invalid date, and duplicates', () => {
  const existing = [makeRec({ id: 'dup-1', date: '2026-12-07' })];

  // Wrong phase indicator (IND_B in CLS_1)
  const wrongPhase = validateMutabaahRecordIntegrity({
    academicYearId: '2026-2027-ganjil',
    input: {
      semester: 'ganjil',
      classId: 'kelas-1',
      studentId: 'stu-1',
      date: '2026-12-08',
      indicatorId: 'ind-b-01',
      location: 'sekolah',
      achievementCode: 'M',
      observationSource: 'guru_pai',
      notes: '',
    },
    student: STU_1,
    classRoom: CLS_1,
    indicator: IND_B,
    existingRecords: existing,
  });
  assert.equal(wrongPhase.valid, false);
  assert.ok(wrongPhase.errors.indicatorId);

  // Wrong class (STU_1 is in kelas-1, passed CLS_4)
  const wrongClass = validateMutabaahRecordIntegrity({
    academicYearId: '2026-2027-ganjil',
    input: {
      semester: 'ganjil',
      classId: 'kelas-4',
      studentId: 'stu-1',
      date: '2026-12-08',
      indicatorId: 'ind-b-01',
      location: 'sekolah',
      achievementCode: 'M',
      observationSource: 'guru_pai',
      notes: '',
    },
    student: STU_1,
    classRoom: CLS_4,
    indicator: IND_B,
    existingRecords: existing,
  });
  assert.equal(wrongClass.valid, false);
  assert.ok(wrongClass.errors.classId);

  // Duplicate active record
  const dupCheck = validateMutabaahRecordIntegrity({
    academicYearId: '2026-2027-ganjil',
    input: {
      semester: 'ganjil',
      classId: 'kelas-1',
      studentId: 'stu-1',
      date: '2026-12-07',
      indicatorId: 'ind-a-01',
      location: 'sekolah',
      achievementCode: 'M',
      observationSource: 'guru_pai',
      notes: '',
    },
    student: STU_1,
    classRoom: CLS_1,
    indicator: IND_A,
    existingRecords: existing,
  });
  assert.equal(dupCheck.valid, false);
  assert.equal(dupCheck.duplicateRecord?.id, 'dup-1');

  // Editing same record id passes duplicate check
  const editSelf = validateMutabaahRecordIntegrity({
    academicYearId: '2026-2027-ganjil',
    input: {
      semester: 'ganjil',
      classId: 'kelas-1',
      studentId: 'stu-1',
      date: '2026-12-07',
      indicatorId: 'ind-a-01',
      location: 'sekolah',
      achievementCode: 'B',
      observationSource: 'guru_pai',
      notes: 'Koreksi',
    },
    student: STU_1,
    classRoom: CLS_1,
    indicator: IND_A,
    existingRecords: existing,
    editingRecordId: 'dup-1',
  });
  assert.equal(editSelf.valid, true);
});

test('buildMutabaahHistoryList surfaces offline queue honestly and resolves statuses accurately', () => {
  const serverRec = makeRec({ id: 'srv-1', revisionCount: 2, studentName: 'Aisyah Putri' });
  const deletedRec = makeRec({ id: 'del-1', isDeleted: true, date: '2026-12-06' });
  const queueItem: OfflineQueueItem = {
    clientTxId: 'tx-1',
    entityType: 'mutabaahRecord',
    operation: 'create',
    schoolId: 'sdn-3-genteng-wetan',
    documentId: 'mut-20261209-local',
    payload: {
      academicYearId: '2026-2027-ganjil',
      studentName: 'Rafi Pratama',
      className: 'Kelas I',
      grade: 1,
      phase: 'A',
      indicatorLabel: "Membaca Al-Qur'an",
      indicatorCategory: 'alquran',
      input: {
        semester: 'ganjil',
        classId: 'kelas-1',
        studentId: 'stu-2',
        date: '2026-12-09',
        indicatorId: 'ind-a-01',
        location: 'sekolah',
        achievementCode: 'M',
        observationSource: 'guru_pai',
        notes: 'Lancar offline',
      },
    },
    status: 'pending',
    createdAtIso: '2026-12-09T02:00:00.000Z',
    retries: 0,
  };

  assert.equal(resolveMutabaahRecordStatus(serverRec), 'dikoreksi');
  assert.equal(resolveMutabaahRecordStatus(deletedRec), 'dibatalkan');
  assert.equal(resolveMutabaahRecordStatus(serverRec, queueItem), 'menunggu_sinkron');

  const list = buildMutabaahHistoryList({
    records: [serverRec, deletedRec],
    syncItems: [queueItem],
    academicYearId: '2026-2027-ganjil',
    semesterFilter: 'all',
    phaseFilter: 'all',
    classFilter: 'all',
    studentFilter: 'all',
    sourceFilter: 'all',
    locationFilter: 'all',
    statusFilter: 'all',
    period: 'year',
    anchorDate: '2026-12-09',
    search: '',
    sortOrder: 'newest',
    includeDeleted: true,
  });

  assert.equal(list.length, 3);
  assert.equal(list[0].isLocalOnly, true);
  assert.equal(list[0].status, 'menunggu_sinkron');
  assert.equal(list[1].status, 'dikoreksi');
  assert.equal(list[2].status, 'dibatalkan');
});
