import test from 'node:test';
import assert from 'node:assert/strict';
import {
  academicYearSlug,
  canEditAcademicScores,
  canManageSystemConfig,
  validateAcademicYearForm,
  validateLoginForm,
  validateRegisterForm,
  validateSchoolForm,
} from './validators';

test('validateLoginForm rejects invalid email and short password', () => {
  const invalid = validateLoginForm('bukan-email', '123');
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.password);

  const ok = validateLoginForm('guru@sdn3gentengwetan.sch.id', 'rahasia123');
  assert.equal(ok.valid, true);
});

test('validateRegisterForm enforces name length and password match', () => {
  const mismatch = validateRegisterForm('A', 'a@b.id', '123456', '654321');
  assert.equal(mismatch.valid, false);
  assert.ok(mismatch.errors.displayName);
  assert.ok(mismatch.errors.confirmPassword);

  const ok = validateRegisterForm('Ahmad Fauzi', 'ahmad@sdn3.sch.id', '123456', '123456');
  assert.equal(ok.valid, true);
});

test('validateAcademicYearForm enforces YYYY/YYYY format, consecutive years, date range, and per-semester uniqueness', () => {
  const existing = [
    { id: 'ta-2025-2026', name: '2025/2026', activeSemester: 'ganjil' as const },
  ];

  const badFormat = validateAcademicYearForm(
    {
      name: '2025-2026',
      startDate: '2025-07-14',
      endDate: '2026-06-20',
      activeSemester: 'ganjil',
      curriculumType: 'Kurikulum Merdeka',
      status: 'active',
      notes: '',
    },
    existing
  );
  assert.equal(badFormat.valid, false);
  assert.ok(badFormat.errors.name);

  const nonConsecutive = validateAcademicYearForm(
    {
      name: '2025/2027',
      startDate: '2025-07-14',
      endDate: '2026-06-20',
      activeSemester: 'ganjil',
      curriculumType: 'Kurikulum Merdeka',
      status: 'active',
      notes: '',
    },
    existing
  );
  assert.equal(nonConsecutive.valid, false);

  const duplicate = validateAcademicYearForm(
    {
      name: '2025/2026',
      startDate: '2025-07-14',
      endDate: '2026-06-20',
      activeSemester: 'ganjil',
      curriculumType: 'Kurikulum Merdeka',
      status: 'active',
      notes: '',
    },
    existing
  );
  assert.equal(duplicate.valid, false);
  assert.match(duplicate.errors.name || '', /Ganjil/);

  const sameYearDifferentSemester = validateAcademicYearForm(
    {
      name: '2025/2026',
      startDate: '2026-01-05',
      endDate: '2026-06-20',
      activeSemester: 'genap',
      curriculumType: 'Kurikulum Merdeka',
      status: 'inactive',
      notes: 'Semester Genap',
    },
    existing
  );
  assert.equal(sameYearDifferentSemester.valid, true);

  const duplicateGenap = validateAcademicYearForm(
    {
      name: '2025/2026',
      startDate: '2026-01-05',
      endDate: '2026-06-20',
      activeSemester: 'genap',
      curriculumType: 'Kurikulum Merdeka',
      status: 'inactive',
      notes: '',
    },
    [
      ...existing,
      { id: 'ta-2025-2026-genap', name: '2025/2026', activeSemester: 'genap' as const },
    ]
  );
  assert.equal(duplicateGenap.valid, false);
  assert.match(duplicateGenap.errors.name || '', /Genap/);

  const invertedDates = validateAcademicYearForm(
    {
      name: '2026/2027',
      startDate: '2027-07-14',
      endDate: '2026-06-20',
      activeSemester: 'ganjil',
      curriculumType: 'Kurikulum Merdeka',
      status: 'inactive',
      notes: '',
    },
    existing
  );
  assert.equal(invertedDates.valid, false);
  assert.ok(invertedDates.errors.endDate);

  const valid = validateAcademicYearForm(
    {
      name: '2026/2027',
      startDate: '2026-07-13',
      endDate: '2027-06-19',
      activeSemester: 'ganjil',
      curriculumType: 'Kurikulum Merdeka',
      status: 'inactive',
      notes: 'Tahun ajaran baru',
    },
    existing
  );
  assert.equal(valid.valid, true);
});

test('validateSchoolForm checks 8-digit NPSN', () => {
  const bad = validateSchoolForm({
    name: 'SDN 3 Genteng Wetan',
    npsn: '20525',
    educationLevel: 'SD',
    address: 'Banyuwangi',
    headmasterName: 'Kepala Sekolah',
    headmasterNip: '',
    paiTeacherName: 'Guru PAI',
    paiTeacherNip: '',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.npsn);

  const ok = validateSchoolForm({
    name: 'SDN 3 Genteng Wetan',
    npsn: '20525366',
    educationLevel: 'Sekolah Dasar (SD)',
    address: 'Genteng Wetan, Banyuwangi',
    headmasterName: 'Kepala Sekolah',
    headmasterNip: '197001011999031001',
    paiTeacherName: 'Guru PAI',
    paiTeacherNip: '198505052010011002',
  });
  assert.equal(ok.valid, true);
});

test('academicYearSlug and RBAC helpers behave properly', () => {
  assert.equal(academicYearSlug('2025/2026'), 'ta-2025-2026');
  assert.equal(academicYearSlug('2025/2026', 'ganjil'), 'ta-2025-2026-ganjil');
  assert.equal(academicYearSlug('2025/2026', 'genap'), 'ta-2025-2026-genap');
  assert.equal(canManageSystemConfig('admin'), true);
  assert.equal(canManageSystemConfig('guru'), false);
  // Admin tidak otomatis dapat mengubah nilai akademik
  assert.equal(canEditAcademicScores('admin'), false);
  assert.equal(canEditAcademicScores('guru'), true);
});
