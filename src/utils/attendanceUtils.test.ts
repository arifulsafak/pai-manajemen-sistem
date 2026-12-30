import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudentAttendanceRecap,
  computeAttendanceOverviewStats,
  computeAttendanceRate,
  extractMonthOptions,
  formatYearMonthId,
  getAttendanceAttentionLevel,
  makeAttendanceSessionId,
  sanitizeAttendanceRecords,
  sanitizeStudentNotes,
  validateAttendanceSessionForm,
} from './attendanceUtils';
import type { AttendanceSession, Student } from '../types';

function makeStudent(overrides: Partial<Student> & { id: string; fullName: string }): Student {
  return {
    schoolId: 'sdn-3-genteng-wetan',
    nis: '101',
    nisn: '',
    gender: 'L',
    birthPlace: '',
    birthDate: '',
    currentClassId: 'kelas-1',
    currentGrade: 1,
    isActive: true,
    status: 'active',
    createdBy: 'u1',
    updatedBy: 'u1',
    ...overrides,
  };
}

function makeSession(
  overrides: Partial<AttendanceSession> & { id: string; date: string; classId: string }
): AttendanceSession {
  const records = overrides.records || {};
  const hadir = Object.values(records).filter((c) => c === 'H').length;
  const sakit = Object.values(records).filter((c) => c === 'S').length;
  const izin = Object.values(records).filter((c) => c === 'I').length;
  const alpha = Object.values(records).filter((c) => c === 'A').length;
  return {
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ta-2026',
    className: 'Kelas I',
    grade: 1,
    phase: 'A',
    semester: 'ganjil',
    records,
    studentNotes: {},
    summary: { hadir, sakit, izin, alpha, total: hadir + sakit + izin + alpha },
    recordedByName: 'Guru PAI',
    createdBy: 'u1',
    updatedBy: 'u1',
    ...overrides,
  };
}

test('makeAttendanceSessionId creates deterministic safe Firestore ID', () => {
  const id = makeAttendanceSessionId('ta 2026/2027', 'kelas-1', '2026-12-27');
  assert.equal(id, 'att-ta_2026_2027-kelas-1-2026-12-27');
  assert.match(id, /^[a-zA-Z0-9_-]+$/);
  assert.ok(id.length <= 128);
  assert.equal(
    makeAttendanceSessionId('ta 2026/2027', 'kelas-1', '2026-12-27'),
    id
  );
});

test('sanitizeStudentNotes keeps notes only for non-H students and trims length', () => {
  const records = { s1: 'H' as const, s2: 'S' as const, s3: 'A' as const };
  const notes = {
    s1: 'Should be dropped because hadir',
    s2: '  Demam ringan  ',
    s3: 'x'.repeat(150),
    s4: 'Orphan student note',
  };
  const clean = sanitizeStudentNotes(notes, records);
  assert.equal(clean.s1, undefined);
  assert.equal(clean.s2, 'Demam ringan');
  assert.equal(clean.s3?.length, 120);
  assert.equal(clean.s4, undefined);
});

test('validateAttendanceSessionForm checks required fields and record bounds', () => {
  const invalid = validateAttendanceSessionForm({
    date: '27-12-2026',
    classId: '',
    semester: 'ganjil',
    sessionLabel: 'x'.repeat(90),
    records: {},
    studentNotes: {},
    notes: 'x'.repeat(450),
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.date);
  assert.ok(invalid.errors.classId);
  assert.ok(invalid.errors.sessionLabel);
  assert.ok(invalid.errors.records);
  assert.ok(invalid.errors.notes);

  const valid = validateAttendanceSessionForm({
    date: '2026-12-27',
    classId: 'kelas-1',
    semester: 'ganjil',
    sessionLabel: 'Pelajaran PAI',
    records: { s1: 'H', s2: 'S' },
    studentNotes: { s2: 'Flu' },
    notes: '',
  });
  assert.equal(valid.valid, true);
});

test('computeAttendanceRate & overview stats aggregate accurately', () => {
  const s1 = makeSession({
    id: '1',
    date: '2026-12-01',
    classId: 'kelas-1',
    records: { a: 'H', b: 'H', c: 'S', d: 'A' },
  });
  const s2 = makeSession({
    id: '2',
    date: '2026-12-08',
    classId: 'kelas-2',
    records: { a: 'H', b: 'I' },
  });
  assert.equal(computeAttendanceRate(s1.summary), 50);
  const overview = computeAttendanceOverviewStats([s1, s2]);
  assert.equal(overview.totalSessions, 2);
  assert.equal(overview.totalHadir, 3);
  assert.equal(overview.totalSakit, 1);
  assert.equal(overview.totalIzin, 1);
  assert.equal(overview.totalAlpha, 1);
  assert.equal(overview.totalEntries, 6);
  assert.equal(overview.averageAttendancePct, 50);
  assert.equal(overview.classCount, 2);
});

test('buildStudentAttendanceRecap filters by month and assigns attention levels', () => {
  const students = [
    makeStudent({ id: 'b', fullName: 'Budi' }),
    makeStudent({ id: 'a', fullName: 'Aisyah' }),
  ];
  const sessions = [
    makeSession({ id: '1', date: '2026-11-10', classId: 'kelas-1', records: { a: 'H', b: 'A' } }),
    makeSession({ id: '2', date: '2026-12-02', classId: 'kelas-1', records: { a: 'H', b: 'S' } }),
    makeSession({ id: '3', date: '2026-12-09', classId: 'kelas-1', records: { a: 'H', b: 'H' } }),
  ];

  const decRecap = buildStudentAttendanceRecap(students, sessions, { month: '2026-12' });
  assert.equal(decRecap[0].studentName, 'Aisyah');
  assert.equal(decRecap[0].percentage, 100);
  assert.equal(decRecap[0].level, 'baik');

  assert.equal(decRecap[1].studentName, 'Budi');
  assert.equal(decRecap[1].hadir, 1);
  assert.equal(decRecap[1].sakit, 1);
  assert.equal(decRecap[1].alpha, 0);
  assert.equal(decRecap[1].percentage, 50);
  assert.equal(decRecap[1].level, 'perhatian');

  assert.equal(getAttendanceAttentionLevel(85, 5), 'pantau');
  assert.equal(getAttendanceAttentionLevel(0, 0), 'belum_ada');
});

test('extractMonthOptions & formatYearMonthId return Indonesian sorted months', () => {
  const sessions = [
    makeSession({ id: '1', date: '2026-10-05', classId: 'kelas-1' }),
    makeSession({ id: '2', date: '2026-12-01', classId: 'kelas-1' }),
    makeSession({ id: '3', date: '2026-12-15', classId: 'kelas-1' }),
  ];
  assert.deepEqual(extractMonthOptions(sessions), ['2026-12', '2026-10']);
  assert.equal(formatYearMonthId('2026-12'), 'Desember 2026');
  assert.deepEqual(sanitizeAttendanceRecords({ s1: 'H', '': 'A' }), { s1: 'H' });
});
