import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildImportPreviewRows,
  gradeToPhase,
  matchClassByLabel,
  sanitizeExcelCell,
  validateClassForm,
  validateStudentForm,
} from './studentUtils';
import type { ClassRoom } from '../types';

const SAMPLE_CLASSES: ClassRoom[] = [
  {
    id: 'kelas-1',
    schoolId: 'sdn-3-genteng-wetan',
    grade: 1,
    name: 'Kelas I',
    phase: 'A',
    isActive: true,
    createdBy: 'u1',
    updatedBy: 'u1',
  },
  {
    id: 'kelas-4',
    schoolId: 'sdn-3-genteng-wetan',
    grade: 4,
    name: 'Kelas IV',
    phase: 'B',
    isActive: true,
    createdBy: 'u1',
    updatedBy: 'u1',
  },
];

test('gradeToPhase maps SD grades correctly to Fase A/B/C', () => {
  assert.equal(gradeToPhase(1), 'A');
  assert.equal(gradeToPhase(2), 'A');
  assert.equal(gradeToPhase(3), 'B');
  assert.equal(gradeToPhase(4), 'B');
  assert.equal(gradeToPhase(5), 'C');
  assert.equal(gradeToPhase(6), 'C');
});

test('sanitizeExcelCell neutralizes formula injection prefixes', () => {
  assert.equal(sanitizeExcelCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(sanitizeExcelCell('+1+1'), "'+1+1");
  assert.equal(sanitizeExcelCell('@cmd'), "'@cmd");
  assert.equal(sanitizeExcelCell('Budi Santoso'), 'Budi Santoso');
});

test('validateClassForm blocks duplicates and invalid grade range', () => {
  const dup = validateClassForm(
    { grade: 1, name: 'Kelas I', homeroomTeacher: '', capacity: 30, isActive: true },
    SAMPLE_CLASSES
  );
  assert.equal(dup.valid, false);
  assert.ok(dup.errors.name);

  const badGrade = validateClassForm(
    { grade: 7, name: 'Kelas VII', homeroomTeacher: '', capacity: 30, isActive: true },
    SAMPLE_CLASSES
  );
  assert.equal(badGrade.valid, false);
  assert.ok(badGrade.errors.grade);
});

test('validateStudentForm checks NISN 10 digits and detects duplicate NIS/NISN', () => {
  const existing = [{ id: 'stu-1', nis: '240101', nisn: '0123456789' }];

  const dup = validateStudentForm(
    {
      fullName: 'Siti Aminah',
      nis: '240101',
      nisn: '0123456789',
      gender: 'P',
      birthPlace: 'Banyuwangi',
      birthDate: '2016-04-01',
      currentClassId: 'kelas-4',
      status: 'active',
      guardianName: '',
      notes: '',
    },
    existing
  );
  assert.equal(dup.valid, false);
  assert.ok(dup.errors.nis);
  assert.ok(dup.errors.nisn);

  const badNisn = validateStudentForm(
    {
      fullName: 'Siti Aminah',
      nis: '240102',
      nisn: '12345',
      gender: 'P',
      birthPlace: 'Banyuwangi',
      birthDate: '2016-04-01',
      currentClassId: 'kelas-4',
      status: 'active',
      guardianName: '',
      notes: '',
    },
    existing
  );
  assert.equal(badNisn.valid, false);
  assert.ok(badNisn.errors.nisn);

  const ok = validateStudentForm(
    {
      fullName: 'Siti Aminah',
      nis: '240102',
      nisn: '0987654321',
      gender: 'P',
      birthPlace: 'Banyuwangi',
      birthDate: '2016-04-01',
      currentClassId: 'kelas-4',
      status: 'active',
      guardianName: 'Ibu Aminah',
      notes: '',
    },
    existing
  );
  assert.equal(ok.valid, true);
});

test('matchClassByLabel matches roman numerals, arabic digits, and full names', () => {
  assert.equal(matchClassByLabel('Kelas IV', SAMPLE_CLASSES)?.id, 'kelas-4');
  assert.equal(matchClassByLabel('4', SAMPLE_CLASSES)?.id, 'kelas-4');
  assert.equal(matchClassByLabel('iv', SAMPLE_CLASSES)?.id, 'kelas-4');
  assert.equal(matchClassByLabel('Kelas IX', SAMPLE_CLASSES), null);
});

test('buildImportPreviewRows flags in-file and database duplicates plus invalid rows', () => {
  const existing = [{ nis: '1001', nisn: '0111111111' }];
  const preview = buildImportPreviewRows(
    [
      {
        'Nama Lengkap': 'Siswa Valid',
        NIS: '1002',
        NISN: '0222222222',
        'Jenis Kelamin': 'Laki-laki',
        'Tanggal Lahir': '15/05/2016',
        Kelas: '4',
      },
      {
        'Nama Lengkap': 'Duplikat DB',
        NIS: '1001',
        NISN: '0111111111',
        JK: 'P',
        Kelas: 'Kelas I',
      },
      {
        'Nama Lengkap': 'Duplikat File',
        NIS: '1002',
        NISN: '0222222222',
        JK: 'L',
        Kelas: 'IV',
      },
      {
        'Nama Lengkap': 'A',
        NIS: '1004',
        NISN: '999',
        JK: 'X',
        Kelas: 'XII',
      },
    ],
    SAMPLE_CLASSES,
    existing
  );

  assert.equal(preview.length, 4);
  assert.equal(preview[0].valid, true);
  assert.equal(preview[0].gender, 'L');
  assert.equal(preview[0].birthDate, '2016-05-15');
  assert.equal(preview[0].matchedClassId, 'kelas-4');

  assert.equal(preview[1].valid, false);
  assert.ok(preview[1].errors.some((e) => e.includes('database')));

  assert.equal(preview[2].valid, false);
  assert.ok(preview[2].errors.some((e) => e.includes('Duplikat')));

  assert.equal(preview[3].valid, false);
  assert.ok(preview[3].errors.length >= 3);
});
