import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeHomeDashboardPriorities,
  computeMutabaah3ChannelSplit,
  countDraftMatrixCodes,
  detectExistingHomeReport,
  makeMutabaahHomeReportId,
  validatePrintedCardInput,
} from './mutabaahHomeUtils';
import { buildStudentWeeklyMatrix, getWeekDatesFromAnchor } from './mutabaahRecapUtils';
import type {
  ClassRoom,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahRecord,
  Student,
} from '../types';

const CLS_1: ClassRoom = {
  id: 'k1',
  schoolId: 'sdn3',
  grade: 1,
  name: 'Kelas I',
  phase: 'A',
  homeroomTeacher: 'Guru',
  capacity: 28,
  isActive: true,
  createdBy: 'u1',
  updatedBy: 'u1',
};

const makeStudent = (id: string, fullName: string): Student => ({
  id,
  schoolId: 'sdn3',
  fullName,
  nis: '100' + id,
  nisn: '0012345678',
  gender: 'L',
  birthPlace: 'Banyuwangi',
  birthDate: '2019-01-01',
  currentClassId: 'k1',
  currentGrade: 1,
  isActive: true,
  status: 'active',
  guardianName: 'Wali',
  notes: '',
  createdBy: 'u1',
  updatedBy: 'u1',
});

const STU_A = makeStudent('s1', 'Ahmad');
const STU_B = makeStudent('s2', 'Budi');
const STU_C = makeStudent('s3', 'Citra');
const STU_D = makeStudent('s4', 'Dina');

const IND_1: MutabaahIndicator = {
  id: 'ind-1',
  schoolId: 'sdn3',
  phase: 'A',
  category: 'ibadah',
  label: 'Salat Fardu',
  description: '',
  defaultLocation: 'rumah',
  isDefault: true,
  isActive: true,
  orderIndex: 10,
  createdBy: 'u1',
  updatedBy: 'u1',
};

const makeRec = (overrides: Partial<MutabaahRecord>): MutabaahRecord => ({
  id: 'mut-1',
  schoolId: 'sdn3',
  academicYearId: '2026-ganjil',
  semester: 'ganjil',
  classId: 'k1',
  className: 'Kelas I',
  grade: 1,
  phase: 'A',
  studentId: 's1',
  studentName: 'Ahmad',
  date: '2026-12-07',
  indicatorId: 'ind-1',
  indicatorLabel: 'Salat Fardu',
  indicatorCategory: 'ibadah',
  location: 'rumah',
  achievementCode: 'M',
  observationSource: 'KARTU_CETAK',
  notes: '',
  recordedByName: 'Pak Ariful',
  revisionCount: 1,
  lastChangeReason: '',
  createdBy: 'u1',
  updatedBy: 'u1',
  ...overrides,
});

const makeHomeRep = (overrides: Partial<MutabaahHomeReport>): MutabaahHomeReport => ({
  id: makeMutabaahHomeReportId('2026-ganjil', 's1', '2026-12-07'),
  schoolId: 'sdn3',
  academicYearId: '2026-ganjil',
  semester: 'ganjil',
  classId: 'k1',
  className: 'Kelas I',
  grade: 1,
  phase: 'A',
  studentId: 's1',
  studentName: 'Ahmad',
  weekStart: '2026-12-07',
  weekEnd: '2026-12-13',
  channel: 'KARTU_CETAK',
  status: 'masuk',
  receivedDate: '2026-12-13',
  cardReference: 'KC-01',
  summaryNotes: '',
  clarificationNote: '',
  submittedAtIso: '2026-12-13T10:00:00Z',
  inputByUid: 'u1',
  inputByName: 'Pak Ariful',
  verifiedByUid: '',
  verifiedByName: '',
  verifiedAtIso: '',
  isLocked: false,
  recordCount: 5,
  mCount: 4,
  bCount: 1,
  belumCount: 0,
  emptyCount: 2,
  revisionCount: 1,
  lastChangeReason: '',
  createdBy: 'u1',
  updatedBy: 'u1',
  ...overrides,
});

test('makeMutabaahHomeReportId is deterministic per student and week regardless of channel', () => {
  const id1 = makeMutabaahHomeReportId('2026-ganjil', 's1', '2026-12-07');
  const id2 = makeMutabaahHomeReportId('2026-ganjil', 's1', '2026-12-07');
  const idOtherWeek = makeMutabaahHomeReportId('2026-ganjil', 's1', '2026-12-14');
  assert.equal(id1, id2);
  assert.notEqual(id1, idOtherWeek);
});

test('computeHomeDashboardPriorities returns exact 6 ordered home-first metrics', () => {
  const reports: MutabaahHomeReport[] = [
    makeHomeRep({ studentId: 's1', status: 'masuk', channel: 'KARTU_CETAK' }),
    makeHomeRep({ id: 'r2', studentId: 's2', status: 'terverifikasi', isLocked: true, channel: 'PORTAL_ORANG_TUA' }),
    makeHomeRep({ id: 'r3', studentId: 's3', status: 'perlu_klarifikasi', channel: 'KARTU_CETAK' }),
    // s4 has NOT submitted a report
  ];
  const records: MutabaahRecord[] = [
    makeRec({ id: 'rec1', date: '2026-12-08', observationSource: 'guru_pai', location: 'sekolah' }),
    makeRec({ id: 'rec2', date: '2026-12-09', observationSource: 'wali_kelas', location: 'sekolah' }),
    makeRec({ id: 'rec3', date: '2026-12-09', observationSource: 'KARTU_CETAK', location: 'rumah' }),
  ];

  const stats = computeHomeDashboardPriorities({
    students: [STU_A, STU_B, STU_C, STU_D],
    classes: [CLS_1],
    homeReports: reports,
    records,
    weekStart: '2026-12-07',
    weekEnd: '2026-12-13',
  });

  assert.equal(stats.incomingCount, 3);
  assert.equal(stats.unreviewedCount, 1);
  assert.equal(stats.verifiedCount, 1);
  assert.equal(stats.notSubmittedCount, 1);
  assert.equal(stats.needsClarificationCount, 1);
  assert.equal(stats.portalCount, 1);
  assert.equal(stats.printedCardCount, 2);
  assert.equal(stats.schoolSupportCount, 2);
});

test('computeMutabaah3ChannelSplit keeps channels distinct and prioritizes home without double counting', () => {
  const records: MutabaahRecord[] = [
    makeRec({ id: 'a1', date: '2026-12-07', observationSource: 'PORTAL_ORANG_TUA', achievementCode: 'M' }),
    makeRec({ id: 'a2', date: '2026-12-07', observationSource: 'KARTU_CETAK', achievementCode: 'B' }),
    makeRec({ id: 'a3', date: '2026-12-07', observationSource: 'guru_pai', location: 'sekolah', achievementCode: 'BELUM' }),
    makeRec({ id: 'b1', date: '2026-12-08', observationSource: 'KARTU_CETAK', achievementCode: 'M' }),
    makeRec({ id: 'c1', date: '2026-12-09', observationSource: 'wali_kelas', location: 'sekolah', achievementCode: 'B' }),
  ];

  const split = computeMutabaah3ChannelSplit(records, 7);
  assert.equal(split.portal.total, 1);
  assert.equal(split.printedCard.total, 2);
  assert.equal(split.school.total, 2);
  // Combined counts ONLY 3 unique (student, indicator, date) slots, preferring PORTAL_ORANG_TUA on 2026-12-07
  assert.equal(split.combined.uniqueSlots, 3);
  assert.equal(split.combined.mandiri, 2); // 2026-12-07 (portal M) + 2026-12-08 (card M)
  assert.equal(split.combined.bimbingan, 1); // 2026-12-09 (school B)
  assert.equal(split.combined.belum, 0);
});

test('buildStudentWeeklyMatrix prioritizes home monitoring over school monitoring on shared slot', () => {
  const weekDates = getWeekDatesFromAnchor('2026-12-07');
  const rows = buildStudentWeeklyMatrix({
    studentId: 's1',
    weekDates,
    indicators: [IND_1],
    records: [
      makeRec({ id: 'sch', date: '2026-12-07', observationSource: 'guru_pai', location: 'sekolah', achievementCode: 'B' }),
      makeRec({ id: 'card', date: '2026-12-07', observationSource: 'KARTU_CETAK', location: 'rumah', achievementCode: 'M' }),
    ],
  });
  assert.equal(rows[0].cells[0].primaryRecord?.observationSource, 'KARTU_CETAK');
  assert.equal(rows[0].cells[0].achievementCode, 'M');
  assert.equal(rows[0].cells[0].hasConflict, true);
});

test('validatePrintedCardInput blocks duplicate PORTAL_ORANG_TUA and locked reports', () => {
  const portalExisting = makeHomeRep({ channel: 'PORTAL_ORANG_TUA', status: 'masuk' });
  const lockedExisting = makeHomeRep({ channel: 'KARTU_CETAK', status: 'terverifikasi', isLocked: true });

  const dupPortal = validatePrintedCardInput({
    academicYearId: '2026-ganjil',
    student: STU_A,
    classRoom: CLS_1,
    weekStart: '2026-12-07',
    receivedDate: '2026-12-13',
    cardReference: 'KC-99',
    summaryNotes: '',
    filledCount: 3,
    existingReports: [portalExisting],
  });
  assert.equal(dupPortal.valid, false);
  assert.ok(dupPortal.errors.duplicate?.includes('Portal Orang Tua'));

  const dupLocked = validatePrintedCardInput({
    academicYearId: '2026-ganjil',
    student: STU_A,
    classRoom: CLS_1,
    weekStart: '2026-12-07',
    receivedDate: '2026-12-13',
    cardReference: 'KC-99',
    summaryNotes: '',
    filledCount: 3,
    existingReports: [lockedExisting],
  });
  assert.equal(dupLocked.valid, false);
  assert.ok(dupLocked.errors.duplicate?.includes('terkunci'));
  assert.equal(detectExistingHomeReport([portalExisting], '2026-ganjil', 's1', '2026-12-07')?.channel, 'PORTAL_ORANG_TUA');
});

test('countDraftMatrixCodes keeps empty slots distinct from BELUM', () => {
  const counts = countDraftMatrixCodes(
    { 'ind-1|2026-12-07': 'M', 'ind-1|2026-12-08': 'BELUM', 'ind-1|2026-12-09': null },
    7
  );
  assert.equal(counts.recordCount, 2);
  assert.equal(counts.mCount, 1);
  assert.equal(counts.bCount, 0);
  assert.equal(counts.belumCount, 1);
  assert.equal(counts.emptyCount, 5);
});
