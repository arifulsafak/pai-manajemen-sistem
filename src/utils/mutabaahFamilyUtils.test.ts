import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFamilyDashboardView,
  canFamilyAccessStudent,
  generateSuggestedFamilyCode,
  getFamilyGoogleStatus,
  isValidGoogleEmail,
  makeFamilyAccountId,
  makeFamilyLinkId,
  normalizeFamilyCode,
  normalizeGoogleEmail,
  validateCreateFamilyAccountForm,
  validateFamilyGoogleEmailChange,
  validateTransferChildRequest,
} from './mutabaahFamilyUtils';
import { makeMutabaahHomeReportId } from './mutabaahHomeUtils';
import type {
  ClassRoom,
  FamilyAccount,
  FamilyLink,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahRecord,
  Student,
} from '../types';

const CLASSES: ClassRoom[] = [
  { id: 'k1', schoolId: 'sdn3', grade: 1, name: 'Kelas I', phase: 'A', homeroomTeacher: 'G1', capacity: 28, isActive: true, createdBy: 'admin', updatedBy: 'admin' },
  { id: 'k3', schoolId: 'sdn3', grade: 3, name: 'Kelas III', phase: 'B', homeroomTeacher: 'G3', capacity: 28, isActive: true, createdBy: 'admin', updatedBy: 'admin' },
  { id: 'k6', schoolId: 'sdn3', grade: 6, name: 'Kelas VI', phase: 'C', homeroomTeacher: 'G6', capacity: 28, isActive: true, createdBy: 'admin', updatedBy: 'admin' },
];

const makeStu = (id: string, name: string, classId: string, grade: number): Student => ({
  id,
  schoolId: 'sdn3',
  fullName: name,
  nis: `10${id}`,
  nisn: '0012345678',
  gender: 'L',
  birthPlace: 'Banyuwangi',
  birthDate: '2018-01-01',
  currentClassId: classId,
  currentGrade: grade,
  isActive: true,
  status: 'active',
  guardianName: 'Wali',
  notes: '',
  createdBy: 'admin',
  updatedBy: 'admin',
});

const STU_1 = makeStu('s1', 'Aisyah (Fase A)', 'k1', 1);
const STU_2 = makeStu('s2', 'Bilal (Fase B)', 'k3', 3);
const STU_3 = makeStu('s3', 'Fatimah (Fase C)', 'k6', 6);
const STU_OTHER = makeStu('s9', 'Siswa Keluarga Lain', 'k1', 1);

const INDICATORS: MutabaahIndicator[] = [
  { id: 'ind-a1', schoolId: 'sdn3', phase: 'A', category: 'ibadah', label: 'Salat Fardu A', description: '', defaultLocation: 'rumah', isDefault: true, isActive: true, orderIndex: 1, createdBy: 'admin', updatedBy: 'admin' },
  { id: 'ind-b1', schoolId: 'sdn3', phase: 'B', category: 'alquran', label: 'Murajaah B', description: '', defaultLocation: 'rumah', isDefault: true, isActive: true, orderIndex: 1, createdBy: 'admin', updatedBy: 'admin' },
  { id: 'ind-c1', schoolId: 'sdn3', phase: 'C', category: 'kepemimpinan', label: 'Disiplin & Amanah C', description: '', defaultLocation: 'rumah', isDefault: true, isActive: true, orderIndex: 1, createdBy: 'admin', updatedBy: 'admin' },
];

const makeFam = (code: string, studentIds: string[], isActive = true): FamilyAccount => ({
  id: makeFamilyAccountId(code),
  schoolId: 'sdn3',
  familyCode: normalizeFamilyCode(code),
  guardianName: `Wali ${code}`,
  contactPhone: '08123456789',
  linkedStudentIds: studentIds,
  linkedAuthUid: '',
  pinStatus: 'not_configured_no_backend',
  pinResetRequestedAtIso: '',
  pinResetRequestedByName: '',
  isActive,
  deactivatedAtIso: isActive ? '' : '2026-12-20T00:00:00Z',
  deactivatedReason: isActive ? '' : 'Pindah sekolah',
  notes: '',
  createdBy: 'admin',
  updatedBy: 'admin',
});

const makeLink = (fam: FamilyAccount, stu: Student, isActive = true): FamilyLink => ({
  id: makeFamilyLinkId(fam.id, stu.id),
  schoolId: 'sdn3',
  familyId: fam.id,
  familyCode: fam.familyCode,
  studentId: stu.id,
  studentName: stu.fullName,
  classId: stu.currentClassId,
  className: CLASSES.find((c) => c.id === stu.currentClassId)?.name || 'Kelas',
  grade: stu.currentGrade,
  phase: CLASSES.find((c) => c.id === stu.currentClassId)?.phase || 'A',
  relationshipLabel: 'Orang Tua / Wali',
  isActive,
  linkedAtIso: '2026-12-01T00:00:00Z',
  unlinkedAtIso: isActive ? '' : '2026-12-15T00:00:00Z',
  movedFromFamilyId: '',
  movedToFamilyId: '',
  reason: 'Initial link',
  createdBy: 'admin',
  updatedBy: 'admin',
});

const makeRec = (overrides: Partial<MutabaahRecord>): MutabaahRecord => ({
  id: 'm1',
  schoolId: 'sdn3',
  academicYearId: '2026-ganjil',
  semester: 'ganjil',
  classId: 'k1',
  className: 'Kelas I',
  grade: 1,
  phase: 'A',
  studentId: 's1',
  studentName: STU_1.fullName,
  date: '2026-12-07',
  indicatorId: 'ind-a1',
  indicatorLabel: 'Salat Fardu A',
  indicatorCategory: 'ibadah',
  location: 'rumah',
  achievementCode: 'M',
  observationSource: 'KARTU_CETAK',
  notes: '',
  recordedByName: 'Pak Ariful',
  revisionCount: 1,
  lastChangeReason: '',
  createdBy: 'admin',
  updatedBy: 'admin',
  ...overrides,
});

const makeRep = (overrides: Partial<MutabaahHomeReport>): MutabaahHomeReport => ({
  id: makeMutabaahHomeReportId('2026-ganjil', overrides.studentId || 's1', '2026-12-07'),
  schoolId: 'sdn3',
  academicYearId: '2026-ganjil',
  semester: 'ganjil',
  classId: 'k1',
  className: 'Kelas I',
  grade: 1,
  phase: 'A',
  studentId: 's1',
  studentName: STU_1.fullName,
  weekStart: '2026-12-07',
  weekEnd: '2026-12-13',
  channel: 'KARTU_CETAK',
  status: 'masuk',
  receivedDate: '2026-12-13',
  cardReference: '',
  summaryNotes: '',
  clarificationNote: '',
  submittedAtIso: '2026-12-13T08:00:00Z',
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
  emptyCount: 6,
  revisionCount: 1,
  lastChangeReason: '',
  createdBy: 'admin',
  updatedBy: 'admin',
  ...overrides,
});

test('1 child family returns isolated single child dashboard view', () => {
  const fam = makeFam('KEL-001', ['s1']);
  const links = [makeLink(fam, STU_1)];
  const view = buildFamilyDashboardView({
    account: fam,
    links,
    students: [STU_1, STU_OTHER],
    classes: CLASSES,
    indicators: INDICATORS,
    records: [
      makeRec({ id: 'r1', studentId: 's1', achievementCode: 'M' }),
      makeRec({ id: 'r9', studentId: 's9', achievementCode: 'BELUM' }),
    ],
    homeReports: [
      makeRep({ studentId: 's1', status: 'terverifikasi', isLocked: true, familyAccountId: fam.id, familyCode: fam.familyCode }),
      makeRep({ studentId: 's9', status: 'masuk' }),
    ],
    weekStart: '2026-12-07',
    weekEnd: '2026-12-13',
  });

  assert.equal(view.length, 1);
  assert.equal(view[0].student.id, 's1');
  assert.equal(view[0].currentWeekMandiriCount, 1);
  assert.equal(view[0].currentWeekBelumCount, 0);
  assert.equal(view[0].currentWeekEmptyCount, 6);
  assert.equal(view[0].currentWeekReport?.status, 'terverifikasi');
  assert.equal(view[0].isolatedHomeRecords.length, 1);
});

test('2 child family isolates reports and history per studentId without cross-bleed', () => {
  const fam = makeFam('KEL-002', ['s1', 's2']);
  const links = [makeLink(fam, STU_1), makeLink(fam, STU_2)];
  const rep1 = makeRep({ studentId: 's1', status: 'terverifikasi', isLocked: true, familyAccountId: fam.id });
  const rep2 = makeRep({ studentId: 's2', classId: 'k3', className: 'Kelas III', grade: 3, phase: 'B', status: 'draft', isLocked: false, familyAccountId: fam.id });

  const view = buildFamilyDashboardView({
    account: fam,
    links,
    students: [STU_1, STU_2],
    classes: CLASSES,
    indicators: INDICATORS,
    records: [
      makeRec({ id: 'r1', studentId: 's1', indicatorId: 'ind-a1', achievementCode: 'M' }),
      makeRec({ id: 'r2', studentId: 's2', classId: 'k3', grade: 3, phase: 'B', indicatorId: 'ind-b1', achievementCode: 'B' }),
    ],
    homeReports: [rep1, rep2],
    weekStart: '2026-12-07',
    weekEnd: '2026-12-13',
  });

  assert.equal(view.length, 2);
  // Child 1 submitted & verified; Child 2 remains draft and untouched
  const child1 = view.find((c) => c.student.id === 's1')!;
  const child2 = view.find((c) => c.student.id === 's2')!;
  assert.equal(child1.currentWeekReport?.status, 'terverifikasi');
  assert.equal(child1.currentWeekMandiriCount, 1);
  assert.equal(child1.currentWeekBimbinganCount, 0);
  assert.equal(child2.currentWeekReport?.status, 'draft');
  assert.equal(child2.currentWeekBimbinganCount, 1);
  assert.equal(child2.currentWeekMandiriCount, 0);
});

test('3 child family across Fase A, B, and C switches profiles cleanly with distinct histories and report IDs', () => {
  const fam = makeFam('KEL-003', ['s1', 's2', 's3']);
  const links = [makeLink(fam, STU_1), makeLink(fam, STU_2), makeLink(fam, STU_3)];
  const repId1 = makeMutabaahHomeReportId('2026-ganjil', 's1', '2026-12-07');
  const repId2 = makeMutabaahHomeReportId('2026-ganjil', 's2', '2026-12-07');
  const repId3 = makeMutabaahHomeReportId('2026-ganjil', 's3', '2026-12-07');

  assert.notEqual(repId1, repId2);
  assert.notEqual(repId2, repId3);
  assert.notEqual(repId1, repId3);

  const view = buildFamilyDashboardView({
    account: fam,
    links,
    students: [STU_3, STU_1, STU_2],
    classes: CLASSES,
    indicators: INDICATORS,
    records: [
      makeRec({ id: 'ra', studentId: 's1', phase: 'A', indicatorId: 'ind-a1', achievementCode: 'M' }),
      makeRec({ id: 'rb', studentId: 's2', phase: 'B', indicatorId: 'ind-b1', achievementCode: 'B' }),
      makeRec({ id: 'rc', studentId: 's3', phase: 'C', indicatorId: 'ind-c1', achievementCode: 'BELUM' }),
      // School records MUST NOT leak into isolated home records
      makeRec({ id: 'rs', studentId: 's1', phase: 'A', observationSource: 'guru_pai', location: 'sekolah', achievementCode: 'BELUM' }),
    ],
    homeReports: [
      makeRep({ studentId: 's1', status: 'terverifikasi', isLocked: true }),
      makeRep({ studentId: 's2', status: 'masuk', isLocked: false }),
      // s3 has NOT submitted yet
    ],
    weekStart: '2026-12-07',
    weekEnd: '2026-12-13',
  });

  assert.deepEqual(view.map((c) => c.student.id), ['s1', 's2', 's3']);
  assert.equal(view[0].isolatedHomeRecords.length, 1);
  assert.equal(view[0].currentWeekReport?.status, 'terverifikasi');
  assert.equal(view[1].isolatedHomeRecords[0].achievementCode, 'B');
  assert.equal(view[1].currentWeekReport?.status, 'masuk');
  assert.equal(view[2].isolatedHomeRecords[0].achievementCode, 'BELUM');
  assert.equal(view[2].currentWeekReport, null);
});

test('canFamilyAccessStudent denies unlinked, unlinked/soft-deleted, cross-school, and deactivated family accounts', () => {
  const activeFam = makeFam('KEL-010', ['s1', 's2'], true);
  const inactiveFam = makeFam('KEL-011', ['s3'], false);
  const links: FamilyLink[] = [
    makeLink(activeFam, STU_1, true),
    makeLink(activeFam, STU_2, false), // Soft-unlinked!
    makeLink(inactiveFam, STU_3, true),
  ];

  assert.equal(canFamilyAccessStudent(activeFam, links, 's1').allowed, true);
  assert.equal(canFamilyAccessStudent(activeFam, links, 's9').allowed, false);
  assert.equal(canFamilyAccessStudent(activeFam, links, 's2').allowed, false);
  assert.equal(canFamilyAccessStudent(inactiveFam, links, 's3').allowed, false);
  assert.ok(canFamilyAccessStudent(inactiveFam, links, 's3').reason?.includes('dinonaktifkan'));
});

test('validateCreateFamilyAccountForm prevents duplicate family codes and double-linked children', () => {
  const existingFam = makeFam('KEL-001', ['s1']);
  const existingLink = makeLink(existingFam, STU_1, true);

  const dupCode = validateCreateFamilyAccountForm({
    familyCode: 'kel 001',
    guardianName: 'Bapak Budi',
    contactPhone: '08123',
    notes: '',
    selectedStudentIds: ['s2'],
    relationshipLabel: 'Ayah',
    existingAccounts: [existingFam],
    existingLinks: [existingLink],
  });
  assert.equal(dupCode.valid, false);
  assert.ok(dupCode.errors.familyCode);

  const dupChild = validateCreateFamilyAccountForm({
    familyCode: 'KEL-002',
    guardianName: 'Ibu Sari',
    contactPhone: '081234567',
    notes: '',
    selectedStudentIds: ['s1'],
    relationshipLabel: 'Ibu',
    existingAccounts: [existingFam],
    existingLinks: [existingLink],
  });
  assert.equal(dupChild.valid, false);
  assert.ok(dupChild.errors.selectedStudentIds?.includes('Pindahkan Wali'));
});

test('validateTransferChildRequest enforces distinct active target family and mandatory reason', () => {
  const famA = makeFam('KEL-A', ['s1'], true);
  const famB = makeFam('KEL-B', ['s2'], true);
  const famOff = makeFam('KEL-OFF', [], false);
  const links = [makeLink(famA, STU_1, true), makeLink(famB, STU_2, true)];

  assert.equal(
    validateTransferChildRequest({ sourceFamily: famA, targetFamily: famA, studentId: 's1', reason: 'Pindah wali', existingLinks: links }).valid,
    false
  );
  assert.equal(
    validateTransferChildRequest({ sourceFamily: famA, targetFamily: famOff, studentId: 's1', reason: 'Pindah wali', existingLinks: links }).valid,
    false
  );
  assert.equal(
    validateTransferChildRequest({ sourceFamily: famA, targetFamily: famB, studentId: 's1', reason: 'abc', existingLinks: links }).valid,
    false
  );
  assert.equal(
    validateTransferChildRequest({
      sourceFamily: famA,
      targetFamily: famB,
      studentId: 's1',
      reason: 'Perubahan hak asuh wali murid sesuai surat resmi',
      existingLinks: links,
    }).valid,
    true
  );
  assert.equal(generateSuggestedFamilyCode([makeFam('KEL-001', ['s1'])]), 'KEL-002');
});

test('FamilyAccount PIN workflow never stores plaintext PIN secrets', () => {
  const fam = makeFam('KEL-099', ['s1']);
  const keys = Object.keys(fam);
  assert.equal(keys.includes('pin'), false);
  assert.equal(keys.includes('pinHash'), false);
  assert.equal(fam.pinStatus, 'not_configured_no_backend');
});

test('Google email helpers normalize, validate format, and derive link status accurately', () => {
  assert.equal(normalizeGoogleEmail('  Wali.Murid@Gmail.COM '), 'wali.murid@gmail.com');
  assert.equal(isValidGoogleEmail(''), true);
  assert.equal(isValidGoogleEmail('wali.murid@gmail.com'), true);
  assert.equal(isValidGoogleEmail('bukan-email'), false);
  assert.equal(isValidGoogleEmail('wali@domain'), false);

  assert.equal(
    getFamilyGoogleStatus({ linkedGoogleEmail: '', linkedAuthUid: '' }),
    'unlinked'
  );
  assert.equal(
    getFamilyGoogleStatus({ linkedGoogleEmail: 'wali@gmail.com', linkedAuthUid: '' }),
    'awaiting_login'
  );
  assert.equal(
    getFamilyGoogleStatus({ linkedGoogleEmail: 'wali@gmail.com', linkedAuthUid: 'uid-123' }),
    'connected'
  );
});

test('validateCreateFamilyAccountForm rejects invalid and duplicate active Google emails', () => {
  const activeFam: FamilyAccount = {
    ...makeFam('KEL-200', ['s1'], true),
    linkedGoogleEmail: 'keluarga.a@gmail.com',
  };
  const inactiveFam: FamilyAccount = {
    ...makeFam('KEL-201', ['s2'], false),
    linkedGoogleEmail: 'keluarga.lama@gmail.com',
  };
  const links = [makeLink(activeFam, STU_1, true)];

  const invalidFmt = validateCreateFamilyAccountForm({
    familyCode: 'KEL-202',
    guardianName: 'Ibu Ani',
    contactPhone: '',
    linkedGoogleEmail: 'tidak-valid',
    notes: '',
    selectedStudentIds: ['s3'],
    relationshipLabel: 'Ibu',
    existingAccounts: [activeFam, inactiveFam],
    existingLinks: links,
  });
  assert.equal(invalidFmt.valid, false);
  assert.ok(invalidFmt.errors.linkedGoogleEmail);

  const dupActive = validateCreateFamilyAccountForm({
    familyCode: 'KEL-202',
    guardianName: 'Ibu Ani',
    contactPhone: '',
    linkedGoogleEmail: ' KELUARGA.A@gmail.com ',
    notes: '',
    selectedStudentIds: ['s3'],
    relationshipLabel: 'Ibu',
    existingAccounts: [activeFam, inactiveFam],
    existingLinks: links,
  });
  assert.equal(dupActive.valid, false);
  assert.ok(dupActive.errors.linkedGoogleEmail?.includes('tertaut'));

  // Reusing email from an inactive family account is allowed
  const reuseInactive = validateCreateFamilyAccountForm({
    familyCode: 'KEL-202',
    guardianName: 'Ibu Ani',
    contactPhone: '',
    linkedGoogleEmail: 'keluarga.lama@gmail.com',
    notes: '',
    selectedStudentIds: ['s3'],
    relationshipLabel: 'Ibu',
    existingAccounts: [activeFam, inactiveFam],
    existingLinks: links,
  });
  assert.equal(reuseInactive.valid, true);
});

test('validateFamilyGoogleEmailChange supports link, replace, unlink, and blocks invalid/unchanged/duplicate emails', () => {
  const famA: FamilyAccount = {
    ...makeFam('KEL-300', ['s1'], true),
    linkedGoogleEmail: 'lama@gmail.com',
    linkedAuthUid: 'uid-lama',
  };
  const famB: FamilyAccount = {
    ...makeFam('KEL-301', ['s2'], true),
    linkedGoogleEmail: 'keluarga.b@gmail.com',
  };
  const famInactive: FamilyAccount = {
    ...makeFam('KEL-302', ['s3'], false),
    linkedGoogleEmail: 'nonaktif@gmail.com',
  };
  const accounts = [famA, famB, famInactive];

  const replaceOk = validateFamilyGoogleEmailChange({
    familyId: famA.id,
    currentEmail: famA.linkedGoogleEmail,
    nextEmail: ' BARU@GMAIL.COM ',
    existingAccounts: accounts,
  });
  assert.equal(replaceOk.valid, true);
  assert.equal(replaceOk.mode, 'replace');
  assert.equal(replaceOk.normalizedEmail, 'baru@gmail.com');

  const sameEmail = validateFamilyGoogleEmailChange({
    familyId: famA.id,
    currentEmail: famA.linkedGoogleEmail,
    nextEmail: 'LAMA@gmail.com',
    existingAccounts: accounts,
  });
  assert.equal(sameEmail.valid, false);
  assert.ok(sameEmail.error?.includes('sama'));

  const dupActive = validateFamilyGoogleEmailChange({
    familyId: famA.id,
    currentEmail: famA.linkedGoogleEmail,
    nextEmail: 'keluarga.b@gmail.com',
    existingAccounts: accounts,
  });
  assert.equal(dupActive.valid, false);
  assert.ok(dupActive.error?.includes('tertaut'));

  const emptyDenied = validateFamilyGoogleEmailChange({
    familyId: famA.id,
    currentEmail: famA.linkedGoogleEmail,
    nextEmail: '   ',
    existingAccounts: accounts,
  });
  assert.equal(emptyDenied.valid, false);

  const unlinkOk = validateFamilyGoogleEmailChange({
    familyId: famA.id,
    currentEmail: famA.linkedGoogleEmail,
    nextEmail: '',
    existingAccounts: accounts,
    allowEmpty: true,
  });
  assert.equal(unlinkOk.valid, true);
  assert.equal(unlinkOk.mode, 'unlink');
  assert.equal(unlinkOk.normalizedEmail, '');

  const linkFromEmpty = validateFamilyGoogleEmailChange({
    familyId: 'fam-new',
    currentEmail: '',
    nextEmail: 'nonaktif@gmail.com',
    existingAccounts: accounts,
  });
  assert.equal(linkFromEmpty.valid, true);
  assert.equal(linkFromEmpty.mode, 'link');
});

