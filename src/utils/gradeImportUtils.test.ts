import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGradebookCompletenessStats,
  computeSimpleSourceHash,
  detectColumnMapping,
  normalizeDateString,
  parseFlexibleInteger,
  parseFlexibleNumber,
  resolveAspectCode,
  resolveSurahNumber,
  validateGradeImportRows,
} from './gradeImportUtils';
import type {
  ClassRoom,
  Score,
  Student,
  TahfidzRecord,
} from '../types';

const CLASS_4A: ClassRoom = {
  id: 'kls-4a',
  schoolId: 'sdn-3-genteng-wetan',
  grade: 4,
  name: 'Kelas 4A',
  phase: 'B',
  isActive: true,
  createdBy: 'u1',
  updatedBy: 'u1',
};

const STUDENTS: Student[] = [
  {
    id: 'stu-1',
    schoolId: 'sdn-3-genteng-wetan',
    fullName: 'Ahmad Fauzi',
    nis: '1001',
    nisn: '0012345671',
    gender: 'L',
    birthPlace: 'Banyuwangi',
    birthDate: '2015-04-10',
    currentClassId: 'kls-4a',
    currentGrade: 4,
    isActive: true,
    status: 'active',
    createdBy: 'u1',
    updatedBy: 'u1',
  },
  {
    id: 'stu-2',
    schoolId: 'sdn-3-genteng-wetan',
    fullName: 'Siti Aisyah',
    nis: '1002',
    nisn: '0012345672',
    gender: 'P',
    birthPlace: 'Banyuwangi',
    birthDate: '2015-06-12',
    currentClassId: 'kls-4a',
    currentGrade: 4,
    isActive: true,
    status: 'active',
    createdBy: 'u1',
    updatedBy: 'u1',
  },
  {
    id: 'stu-3',
    schoolId: 'sdn-3-genteng-wetan',
    fullName: 'Budi Santoso',
    nis: '1003',
    nisn: '0012345673',
    gender: 'L',
    birthPlace: 'Banyuwangi',
    birthDate: '2014-01-05',
    currentClassId: 'kls-5a',
    currentGrade: 5,
    isActive: true,
    status: 'active',
    createdBy: 'u1',
    updatedBy: 'u1',
  },
];

describe('gradeImportUtils — parsing', () => {
  it('parses Indonesian comma decimal numbers and detects BTD/empty/invalid', () => {
    assert.deepEqual(parseFlexibleNumber('85,5'), {
      ok: true,
      value: 85.5,
      isEmpty: false,
      isBtd: false,
    });
    assert.deepEqual(parseFlexibleNumber('92.25'), {
      ok: true,
      value: 92.25,
      isEmpty: false,
      isBtd: false,
    });
    assert.equal(parseFlexibleNumber('BTD').isBtd, true);
    assert.equal(parseFlexibleNumber('-').isBtd, true);
    assert.equal(parseFlexibleNumber('').isEmpty, true);
    assert.equal(parseFlexibleNumber('85,5,1').ok, false);
    assert.equal(parseFlexibleNumber('bagus').ok, false);
  });

  it('validates integer bounds cleanly', () => {
    assert.equal(parseFlexibleInteger('4', 1, 4).value, 4);
    assert.equal(parseFlexibleInteger('5', 1, 4).ok, false);
    assert.equal(parseFlexibleInteger('3,5', 1, 4).ok, false);
    assert.equal(parseFlexibleInteger('BTD', 1, 4).isBtd, true);
  });

  it('normalizes ISO, DD/MM/YYYY, and Excel serial dates', () => {
    assert.equal(normalizeDateString('2026-10-05', '2026-01-01').value, '2026-10-05');
    assert.equal(normalizeDateString('5/10/2026', '2026-01-01').value, '2026-10-05');
    assert.equal(normalizeDateString('', '2026-09-01').value, '2026-09-01');
    assert.equal(normalizeDateString('bukan-tanggal', '2026-09-01').ok, false);
  });

  it('resolves surah numbers & attitude aspects', () => {
    assert.equal(resolveSurahNumber('112'), 112);
    assert.equal(resolveSurahNumber('Al-Ikhlas'), 112);
    assert.equal(resolveSurahNumber('Q.S. al ikhlas'), 112);
    assert.equal(resolveSurahNumber('999'), null);
    assert.equal(resolveAspectCode('Tanggung Jawab'), 'tanggung_jawab');
    assert.equal(resolveAspectCode('berdoa'), 'berdoa');
    assert.equal(resolveAspectCode('tidak dikenal'), null);
  });

  it('generates deterministic source hash', () => {
    const h1 = computeSimpleSourceHash('nilai.xlsx', [{ a: '1', b: '2' }]);
    const h2 = computeSimpleSourceHash('nilai.xlsx', [{ a: '1', b: '2' }]);
    assert.equal(h1, h2);
    assert.ok(h1.length <= 120);
  });
});

describe('gradeImportUtils — column mapping & validation', () => {
  it('auto-detects standard Indonesian headers', () => {
    const mapping = detectColumnMapping(
      ['studentId', 'NISN', 'Nama Peserta Didik', 'Kelas', 'Nilai Akhir', 'Catatan'],
      'sumatif'
    );
    assert.equal(mapping.studentId, 'studentId');
    assert.equal(mapping.nisn, 'NISN');
    assert.equal(mapping.studentName, 'Nama Peserta Didik');
    assert.equal(mapping.className, 'Kelas');
    assert.equal(mapping.score, 'Nilai Akhir');
    assert.equal(mapping.notes, 'Catatan');
  });

  it('validates matching priority, blank skipping, wrong class, duplicates, and out-of-range', () => {
    const existingScores: Score[] = [
      {
        id: 'asm-1_stu-2',
        schoolId: 'sdn-3-genteng-wetan',
        academicYearId: 'ta-2026',
        assessmentId: 'asm-1',
        studentId: 'stu-2',
        studentName: 'Siti Aisyah',
        classId: 'kls-4a',
        grade: 4,
        semester: 'ganjil',
        learningObjectiveId: 'umum',
        rawScore: 80,
        hasRemedial: false,
        remedialScore: 0,
        finalScore: 80,
        status: 'tuntas',
        remedialNote: '',
        enrichmentNote: '',
        feedback: '',
        revisionCount: 1,
        lastChangeReason: 'awal',
        createdBy: 'u1',
        updatedBy: 'u1',
      },
    ];

    const res = validateGradeImportRows({
      category: 'sumatif',
      rows: [
        // 1. Valid by studentId with comma decimal
        { studentId: 'stu-1', NISN: '', Nama: 'Ahmad', Nilai: '88,5' },
        // 2. Duplicate in DB
        { studentId: '', NISN: '0012345672', Nama: 'Siti', Nilai: '90' },
        // 3. Duplicate in file
        { studentId: 'stu-1', NISN: '', Nama: 'Ahmad', Nilai: '91' },
        // 4. Wrong class
        { studentId: 'stu-3', NISN: '', Nama: 'Budi', Nilai: '75' },
        // 5. Out of range
        { studentId: 'stu-1', NISN: '', Nama: 'Ahmad', Nilai: '120' },
        // 6. Blank row (skipped)
        { studentId: '', NISN: '', Nama: '', Nilai: '' },
      ],
      mapping: { studentId: 'studentId', nisn: 'NISN', studentName: 'Nama', score: 'Nilai' },
      targetClass: CLASS_4A,
      academicYearId: 'ta-2026',
      academicYearName: '2026/2027',
      semester: 'ganjil',
      maxScore: 100,
      defaultDate: '2026-10-01',
      students: STUDENTS,
      existingScores,
      targetAssessmentId: 'asm-1',
    });

    assert.equal(res.skippedBlankCount, 1);
    assert.equal(res.totalRows, 5);
    assert.equal(res.validCount, 1);
    assert.equal(res.previewRows[0].parsedScore, 88.5);
    assert.equal(res.previewRows[1].severity, 'duplicate');
    assert.equal(res.previewRows[2].severity, 'duplicate');
    assert.equal(res.previewRows[3].severity, 'error');
    assert.equal(res.previewRows[4].severity, 'error');
  });

  it('validates tahfidz surah and verse bounds strictly', () => {
    const existingTahfidz: TahfidzRecord[] = [];
    const res = validateGradeImportRows({
      category: 'tahfidz',
      rows: [
        {
          studentId: 'stu-1',
          Surah: 'Al-Ikhlas',
          Awal: '1',
          Akhir: '4',
          K: '4',
          T: '3',
          Tj: '4',
          M: '3',
          A: '4',
        },
        {
          studentId: 'stu-2',
          Surah: 'Al-Ikhlas',
          Awal: '1',
          Akhir: '9', // invalid: Al-Ikhlas only has 4 verses
          K: '4',
          T: '4',
          Tj: '4',
          M: '4',
          A: '4',
        },
      ],
      mapping: {
        studentId: 'studentId',
        surah: 'Surah',
        startVerse: 'Awal',
        endVerse: 'Akhir',
        fluencyScore: 'K',
        accuracyScore: 'T',
        tajwidScore: 'Tj',
        makhrajScore: 'M',
        adabScore: 'A',
      },
      targetClass: CLASS_4A,
      academicYearId: 'ta-2026',
      academicYearName: '2026/2027',
      semester: 'ganjil',
      maxScore: 100,
      defaultDate: '2026-10-01',
      students: STUDENTS,
      existingTahfidzRecords: existingTahfidz,
    });

    assert.equal(res.validCount, 1);
    assert.equal(res.errorCount, 1);
    assert.equal(res.previewRows[0].parsedScore, 90); // 18 / 20 * 100 = 90
  });

  it('computes attitude BTD cleanly without requiring evidence', () => {
    const res = validateGradeImportRows({
      category: 'sikap',
      rows: [
        { studentId: 'stu-1', Aspek: 'Jujur', Skor: 'BTD', Bukti: '' },
        { studentId: 'stu-2', Aspek: 'Jujur', Skor: '3', Bukti: 'terlalu' }, // < 10 chars
      ],
      mapping: {
        studentId: 'studentId',
        aspect: 'Aspek',
        score: 'Skor',
        evidence: 'Bukti',
      },
      targetClass: CLASS_4A,
      academicYearId: 'ta-2026',
      academicYearName: '2026/2027',
      semester: 'ganjil',
      maxScore: 4,
      defaultDate: '2026-10-01',
      students: STUDENTS,
    });

    assert.equal(res.validCount, 1);
    assert.equal(res.previewRows[0].isBtd, true);
    assert.equal(res.errorCount, 1);
  });

  it('handles zero-division safely in dashboard completeness stats', () => {
    const stats = computeGradebookCompletenessStats({
      classes: [],
      students: [],
      assessments: [],
      scores: [],
      attitudeObservations: [],
      attendanceSessions: [],
      tahfidzRecords: [],
      disciplineRecords: [],
      habituationRecords: [],
      semester: 'ganjil',
    });
    assert.equal(stats.totalStudents, 0);
    assert.equal(stats.academicPct, 0);
    assert.equal(stats.readyPct, 0);
  });
});
