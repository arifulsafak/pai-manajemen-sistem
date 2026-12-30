import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectPrintedCardDayColumns,
  parseFlexibleIsoDate,
  parsePrintedCardCodeCell,
  selectStudentsForPrintedCardTemplate,
  validatePrintedCardImportRows,
} from './mutabaahPrintedCardImportUtils';
import { makeMutabaahHomeReportId } from './mutabaahHomeUtils';
import type {
  ClassRoom,
  MutabaahHomeReport,
  MutabaahIndicator,
  Student,
} from '../types';

const CLASS_1: ClassRoom = {
  id: 'k1',
  schoolId: 'sdn3',
  grade: 1,
  name: 'Kelas I',
  phase: 'A',
  homeroomTeacher: 'Ibu Siti',
  capacity: 28,
  isActive: true,
  createdBy: 'admin',
  updatedBy: 'admin',
};

const makeStu = (id: string, nis: string, fullName: string, classId = 'k1'): Student => ({
  id,
  schoolId: 'sdn3',
  fullName,
  nis,
  nisn: `00000000${nis}`,
  gender: 'L',
  birthPlace: 'Banyuwangi',
  birthDate: '2019-01-01',
  currentClassId: classId,
  currentGrade: classId === 'k1' ? 1 : 3,
  isActive: true,
  status: 'active',
  guardianName: 'Wali',
  notes: '',
  createdBy: 'admin',
  updatedBy: 'admin',
});

const STU_A = makeStu('s1', '101', 'Aisyah Putri');
const STU_B = makeStu('s2', '102', 'Bilal Ahmad');
const STU_C = makeStu('s3', '103', 'Cahya Ramadhani');
const STU_D = makeStu('s4', '104', 'Daffa Pratama');
const STU_OTHER_CLASS = makeStu('s9', '909', 'Siswa Kelas Lain', 'k3');

const INDICATORS: MutabaahIndicator[] = [
  {
    id: 'ind-1',
    schoolId: 'sdn3',
    phase: 'A',
    category: 'ibadah',
    label: 'Salat Fardu',
    description: '',
    defaultLocation: 'rumah',
    isDefault: true,
    isActive: true,
    orderIndex: 1,
    createdBy: 'admin',
    updatedBy: 'admin',
  },
  {
    id: 'ind-2',
    schoolId: 'sdn3',
    phase: 'A',
    category: 'alquran',
    label: 'Membaca Iqra / Al-Quran',
    description: '',
    defaultLocation: 'rumah',
    isDefault: true,
    isActive: true,
    orderIndex: 2,
    createdBy: 'admin',
    updatedBy: 'admin',
  },
];

const WEEK_DATES = [
  '2026-12-21',
  '2026-12-22',
  '2026-12-23',
  '2026-12-24',
  '2026-12-25',
  '2026-12-26',
  '2026-12-27',
];

const HEADERS = [
  'studentId',
  'NIS',
  'Nama Peserta Didik',
  'indicatorId',
  'Indikator Pembiasaan',
  'Senin (21 Des)',
  'Selasa (22 Des)',
  'Rabu (23 Des)',
  'Kamis (24 Des)',
  'Jumat (25 Des)',
  'Sabtu (26 Des)',
  'Minggu (27 Des)',
  'No. Kartu',
  'Tanggal Terima (YYYY-MM-DD)',
  'Catatan Singkat',
];

const makeReport = (overrides: Partial<MutabaahHomeReport>): MutabaahHomeReport => ({
  id: makeMutabaahHomeReportId('2026-ganjil', overrides.studentId || 's1', '2026-12-21'),
  schoolId: 'sdn3',
  academicYearId: '2026-ganjil',
  semester: 'ganjil',
  classId: 'k1',
  className: 'Kelas I',
  grade: 1,
  phase: 'A',
  studentId: 's1',
  studentName: 'Aisyah Putri',
  weekStart: '2026-12-21',
  weekEnd: '2026-12-27',
  channel: 'KARTU_CETAK',
  status: 'masuk',
  receivedDate: '2026-12-27',
  cardReference: '',
  summaryNotes: '',
  clarificationNote: '',
  submittedAtIso: '2026-12-27T08:00:00Z',
  inputByUid: 'admin',
  inputByName: 'Admin',
  verifiedByUid: '',
  verifiedByName: '',
  verifiedAtIso: '',
  isLocked: false,
  recordCount: 1,
  mCount: 1,
  bCount: 0,
  belumCount: 0,
  emptyCount: 13,
  revisionCount: 1,
  lastChangeReason: '',
  createdBy: 'admin',
  updatedBy: 'admin',
  ...overrides,
});

test('parsePrintedCardCodeCell strictly separates blank/unmonitored from BELUM', () => {
  assert.deepEqual(parsePrintedCardCodeCell(''), { ok: true, code: null });
  assert.deepEqual(parsePrintedCardCodeCell('   '), { ok: true, code: null });
  assert.deepEqual(parsePrintedCardCodeCell('kosong'), { ok: true, code: null });
  assert.deepEqual(parsePrintedCardCodeCell('Belum Dipantau'), { ok: true, code: null });
  assert.deepEqual(parsePrintedCardCodeCell('○'), { ok: true, code: null });

  assert.deepEqual(parsePrintedCardCodeCell('M'), { ok: true, code: 'M' });
  assert.deepEqual(parsePrintedCardCodeCell('mandiri'), { ok: true, code: 'M' });
  assert.deepEqual(parsePrintedCardCodeCell('b'), { ok: true, code: 'B' });
  assert.deepEqual(parsePrintedCardCodeCell('Bimbingan'), { ok: true, code: 'B' });
  assert.deepEqual(parsePrintedCardCodeCell('-'), { ok: true, code: 'BELUM' });
  assert.deepEqual(parsePrintedCardCodeCell('–'), { ok: true, code: 'BELUM' });
  assert.deepEqual(parsePrintedCardCodeCell('belum terlaksana'), { ok: true, code: 'BELUM' });

  assert.deepEqual(parsePrintedCardCodeCell('Z'), { ok: false, code: null });
  assert.deepEqual(parsePrintedCardCodeCell('100'), { ok: false, code: null });
});

test('parseFlexibleIsoDate supports YYYY-MM-DD and DD/MM/YYYY and rejects invalid dates', () => {
  assert.equal(parseFlexibleIsoDate('2026-12-28'), '2026-12-28');
  assert.equal(parseFlexibleIsoDate('28/12/2026'), '2026-12-28');
  assert.equal(parseFlexibleIsoDate('5-1-2026'), '2026-01-05');
  assert.equal(parseFlexibleIsoDate('2026-02-30'), null);
  assert.equal(parseFlexibleIsoDate('bukan-tanggal'), null);
});

test('detectPrintedCardDayColumns matches Indonesian day headers with date labels', () => {
  const res = detectPrintedCardDayColumns(HEADERS, WEEK_DATES);
  assert.equal(res.detected.length, 7);
  assert.equal(res.missing.length, 0);
  assert.equal(res.detected[0].dateIso, '2026-12-21');
  assert.equal(res.detected[6].dateIso, '2026-12-27');

  const partial = detectPrintedCardDayColumns(['studentId', 'Sen', 'Min'], WEEK_DATES);
  assert.equal(partial.detected.length, 2);
  assert.equal(partial.missing.length, 5);
});

test('validatePrintedCardImportRows groups students, skips empty, and blocks portal/locked conflicts', () => {
  const existingReports: MutabaahHomeReport[] = [
    makeReport({ studentId: 's3', studentName: STU_C.fullName, channel: 'PORTAL_ORANG_TUA', isLocked: false }),
    makeReport({ studentId: 's4', studentName: STU_D.fullName, channel: 'KARTU_CETAK', status: 'terverifikasi', isLocked: true }),
  ];

  const rows: Record<string, string>[] = [
    // Student A: valid, matched by studentId, blanks stay unmonitored
    {
      studentId: 's1',
      NIS: '101',
      'Nama Peserta Didik': 'Aisyah Putri',
      indicatorId: 'ind-1',
      'Indikator Pembiasaan': 'Salat Fardu',
      'Senin (21 Des)': 'M',
      'Selasa (22 Des)': 'B',
      'Rabu (23 Des)': '–',
      'Kamis (24 Des)': '',
      'Jumat (25 Des)': 'M',
      'Sabtu (26 Des)': '',
      'Minggu (27 Des)': '',
      'No. Kartu': 'KMC-01',
      'Tanggal Terima (YYYY-MM-DD)': '28/12/2026',
      'Catatan Singkat': 'Rajin sekali',
    },
    {
      studentId: 's1',
      NIS: '101',
      'Nama Peserta Didik': 'Aisyah Putri',
      indicatorId: 'ind-2',
      'Indikator Pembiasaan': 'Membaca Iqra / Al-Quran',
      'Senin (21 Des)': 'M',
      'Selasa (22 Des)': '',
      'Rabu (23 Des)': '',
      'Kamis (24 Des)': '',
      'Jumat (25 Des)': '',
      'Sabtu (26 Des)': '',
      'Minggu (27 Des)': '',
    },
    // Student B: all blank -> skip_empty (matched by NIS fallback)
    {
      studentId: '',
      NIS: '102',
      'Nama Peserta Didik': '',
      indicatorId: '',
      'Indikator Pembiasaan': 'Salat Fardu',
      'Senin (21 Des)': '',
    },
    // Student C: already submitted via PORTAL_ORANG_TUA -> blocked_portal
    {
      studentId: 's3',
      indicatorId: 'ind-1',
      'Senin (21 Des)': 'M',
    },
    // Student D: already locked -> blocked_locked
    {
      studentId: 's4',
      indicatorId: 'ind-1',
      'Senin (21 Des)': 'M',
    },
  ];

  const result = validatePrintedCardImportRows({
    academicYearId: '2026-ganjil',
    classRoom: CLASS_1,
    weekStart: '2026-12-21',
    weekDates: WEEK_DATES,
    defaultReceivedDate: '2026-12-27',
    students: [STU_A, STU_B, STU_C, STU_D, STU_OTHER_CLASS],
    indicators: INDICATORS,
    existingReports,
    headers: HEADERS,
    rows,
  });

  assert.equal(result.errors.length, 0);
  assert.equal(result.summary.readyStudents, 1);
  assert.equal(result.summary.readyRecords, 5);
  assert.equal(result.summary.skippedEmptyStudents, 1);
  assert.equal(result.summary.blockedPortalStudents, 1);
  assert.equal(result.summary.blockedLockedStudents, 1);

  const planA = result.plans.find((p) => p.student.id === 's1')!;
  assert.equal(planA.status, 'ready');
  assert.equal(planA.mCount, 3);
  assert.equal(planA.bCount, 1);
  assert.equal(planA.belumCount, 1);
  assert.equal(planA.emptyCount, 9);
  assert.equal(planA.receivedDate, '2026-12-28');
  assert.equal(planA.cardReference, 'KMC-01');
  assert.equal(planA.summaryNotes, 'Rajin sekali');
  assert.equal(Object.keys(planA.matrixValues).length, 5);
});

test('validatePrintedCardImportRows catches invalid codes, duplicate indicators, and wrong-class students', () => {
  const result = validatePrintedCardImportRows({
    academicYearId: '2026-ganjil',
    classRoom: CLASS_1,
    weekStart: '2026-12-21',
    weekDates: WEEK_DATES,
    defaultReceivedDate: '2026-12-27',
    students: [STU_A, STU_OTHER_CLASS],
    indicators: INDICATORS,
    existingReports: [],
    headers: HEADERS,
    rows: [
      { studentId: 's1', indicatorId: 'ind-1', 'Senin (21 Des)': 'INVALID' },
      { studentId: 's1', indicatorId: 'ind-1', 'Senin (21 Des)': 'M' }, // duplicate
      { studentId: 's9', indicatorId: 'ind-1', 'Senin (21 Des)': 'M' }, // wrong class
    ],
  });

  assert.equal(result.errors.length, 3);
  assert.equal(result.summary.readyStudents, 0);
  const planA = result.plans.find((p) => p.student.id === 's1')!;
  assert.equal(planA.status, 'error');
});

test('selectStudentsForPrintedCardTemplate filters selected subset strictly within one active class', () => {
  const inactiveStu: Student = { ...makeStu('s5', '105', 'Nonaktif', 'k1'), status: 'inactive' };
  const pool = [STU_C, STU_A, STU_OTHER_CLASS, inactiveStu, STU_B, STU_D];

  // Omitted or empty selection -> all active students in k1 sorted alphabetically
  assert.deepEqual(
    selectStudentsForPrintedCardTemplate(pool, 'k1').map((s) => s.id),
    ['s1', 's2', 's3', 's4']
  );
  assert.deepEqual(
    selectStudentsForPrintedCardTemplate(pool, 'k1', []).map((s) => s.id),
    ['s1', 's2', 's3', 's4']
  );

  // Subset selection ignores wrong-class and inactive IDs
  assert.deepEqual(
    selectStudentsForPrintedCardTemplate(pool, 'k1', ['s4', 's1', 's9', 's5']).map((s) => s.id),
    ['s1', 's4']
  );
});
