import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudentAttitudeRecap,
  computeAttitudeDashboardStats,
  detectLabelingTerms,
  formatAttitudeScoreId,
  generateFactualDescriptionDraft,
  getAttitudeCategory,
  makeAttitudeDescriptionId,
  makeAttitudeLockId,
  mergeAttitudeIndicators,
  validateAttitudeObservationForm,
} from './attitudeUtils';
import { DEFAULT_ATTITUDE_INDICATORS, SOCIAL_ASPECTS, SPIRITUAL_ASPECTS } from './attitudeConstants';
import type { AttitudeObservation, Student } from '../types';

function makeStudent(id: string, fullName: string): Student {
  return {
    id,
    schoolId: 'sdn-3-genteng-wetan',
    fullName,
    nis: '100',
    nisn: '',
    gender: 'L',
    birthPlace: '',
    birthDate: '',
    currentClassId: 'kelas-1',
    currentGrade: 1,
    isActive: true,
    status: 'active',
    createdBy: 't1',
    updatedBy: 't1',
  };
}

function makeObs(
  overrides: Partial<AttitudeObservation> & { id: string; studentId: string; aspectCode: AttitudeObservation['aspectCode'] }
): AttitudeObservation {
  return {
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ta-2026',
    semester: 'ganjil',
    classId: 'kelas-1',
    className: 'Kelas I',
    grade: 1,
    studentName: 'Aisyah',
    teacherId: 't1',
    aspectType: SPIRITUAL_ASPECTS.some((a) => a.code === overrides.aspectCode)
      ? 'spiritual'
      : 'social',
    indicatorId: 'ind-ibadah-1',
    indicatorText: 'Mengikuti kegiatan ibadah',
    observationDate: '2026-12-10',
    observationType: 'pembiasaan',
    context: 'Salat berjamaah',
    factualEvidence: 'Mengikuti salat berjamaah dengan tertib tanpa diminta.',
    score: 4,
    status: 'scored',
    observerId: 't1',
    observerName: 'Guru PAI',
    revisionCount: 1,
    lastChangeReason: 'Catatan awal',
    createdBy: 't1',
    updatedBy: 't1',
    ...overrides,
  };
}

test('default structure has 4 spiritual + 6 social aspects and 41 indicators', () => {
  assert.equal(SPIRITUAL_ASPECTS.length, 4);
  assert.equal(SOCIAL_ASPECTS.length, 6);
  assert.equal(DEFAULT_ATTITUDE_INDICATORS.length, 41);
});

test('getAttitudeCategory maps exact 2-decimal rubric boundaries & BTD', () => {
  assert.equal(getAttitudeCategory(null), 'btd');
  assert.equal(getAttitudeCategory(4.0), 'membudaya');
  assert.equal(getAttitudeCategory(3.51), 'membudaya');
  assert.equal(getAttitudeCategory(3.5), 'berkembang');
  assert.equal(getAttitudeCategory(2.51), 'berkembang');
  assert.equal(getAttitudeCategory(2.5), 'mulai_berkembang');
  assert.equal(getAttitudeCategory(1.51), 'mulai_berkembang');
  assert.equal(getAttitudeCategory(1.5), 'perlu_bimbingan');
  assert.equal(getAttitudeCategory(1.0), 'perlu_bimbingan');
  assert.equal(formatAttitudeScoreId(3.5), '3,50');
  assert.equal(formatAttitudeScoreId(null), 'BTD');
});

test('buildStudentAttitudeRecap excludes BTD from average and supports annual scope', () => {
  const students = [makeStudent('s1', 'Aisyah'), makeStudent('s2', 'Budi')];
  const obs = [
    makeObs({ id: 'o1', studentId: 's1', aspectCode: 'berdoa', semester: 'ganjil', score: 4, status: 'scored' }),
    makeObs({ id: 'o2', studentId: 's1', aspectCode: 'berdoa', semester: 'ganjil', score: null, status: 'btd' }),
    makeObs({ id: 'o3', studentId: 's1', aspectCode: 'berdoa', semester: 'genap', score: 3, status: 'scored' }),
    makeObs({ id: 'o4', studentId: 's2', aspectCode: 'jujur', semester: 'ganjil', score: null, status: 'btd' }),
  ];

  const ganjil = buildStudentAttitudeRecap(students, obs, 'ganjil');
  assert.equal(ganjil[0].aspects.berdoa.average, 4);
  assert.equal(ganjil[0].aspects.berdoa.validCount, 1);
  assert.equal(ganjil[0].aspects.berdoa.btdCount, 1);
  // s2 only has BTD -> must NOT compute an average!
  assert.equal(ganjil[1].aspects.jujur.average, null);
  assert.equal(ganjil[1].aspects.jujur.category, 'btd');
  assert.equal(ganjil[1].totalValidObservations, 0);

  const tahunan = buildStudentAttitudeRecap(students, obs, 'tahunan');
  assert.equal(tahunan[0].aspects.berdoa.average, 3.5);
  assert.equal(tahunan[0].aspects.berdoa.validCount, 2);
});

test('generateFactualDescriptionDraft never fabricates facts when no data exists', () => {
  const students = [makeStudent('s1', 'Aisyah')];
  const emptyRecap = buildStudentAttitudeRecap(students, [], 'ganjil')[0];
  const draft = generateFactualDescriptionDraft(emptyRecap);
  assert.match(draft.spiritualText, /Belum tersedia bukti pengamatan/);
  assert.match(draft.socialText, /Belum tersedia bukti pengamatan/);

  const populated = buildStudentAttitudeRecap(
    students,
    [
      makeObs({ id: '1', studentId: 's1', aspectCode: 'berdoa', score: 4 }),
      makeObs({ id: '2', studentId: 's1', aspectCode: 'peduli', score: 2 }),
    ],
    'ganjil'
  )[0];
  const popDraft = generateFactualDescriptionDraft(populated);
  assert.match(popDraft.spiritualText, /berdoa/);
  assert.match(popDraft.socialText, /peduli/);
});

test('detectLabelingTerms flags subjective labels without blocking neutral factual notes', () => {
  assert.deepEqual(detectLabelingTerms('Anak ini nakal dan malas.'), ['nakal', 'malas']);
  assert.deepEqual(
    detectLabelingTerms('Pada kegiatan piket kelas, peserta didik membantu menyapu tanpa diminta.'),
    []
  );
});

test('validateAttitudeObservationForm requires evidence for scored notes but allows concise BTD', () => {
  const scoredMissingEvidence = validateAttitudeObservationForm({
    semester: 'ganjil',
    classId: 'kelas-1',
    studentId: 's1',
    aspectType: 'spiritual',
    aspectCode: 'berdoa',
    indicatorId: 'ind-berdoa-1',
    observationDate: '2026-12-27',
    observationType: 'pembiasaan',
    context: 'Doa pagi',
    factualEvidence: 'ok',
    score: 3,
    status: 'scored',
  });
  assert.equal(scoredMissingEvidence.valid, false);
  assert.ok(scoredMissingEvidence.errors.factualEvidence);

  const btdValid = validateAttitudeObservationForm({
    semester: 'ganjil',
    classId: 'kelas-1',
    studentId: 's1',
    aspectType: 'spiritual',
    aspectCode: 'berdoa',
    indicatorId: 'ind-berdoa-1',
    observationDate: '2026-12-27',
    observationType: 'pembiasaan',
    context: 'Doa pagi',
    factualEvidence: 'Belum sempat diamati karena siswa izin.',
    score: null,
    status: 'btd',
  });
  assert.equal(btdValid.valid, true);
});

test('mergeAttitudeIndicators preserves custom overrides and adds new teacher indicators', () => {
  const merged = mergeAttitudeIndicators('s1', 'ta-1', [
    {
      id: 'ind-berdoa-1',
      schoolId: 's1',
      academicYearId: 'ta-1',
      aspectType: 'spiritual',
      aspectCode: 'berdoa',
      text: 'Redaksi indikator kustom guru',
      isDefault: true,
      isActive: false,
      orderIndex: 9,
      createdBy: 't1',
      updatedBy: 't1',
    },
    {
      id: 'ind-custom-1',
      schoolId: 's1',
      academicYearId: 'ta-1',
      aspectType: 'social',
      aspectCode: 'peduli',
      text: 'Merawat tanaman kelas secara bergiliran',
      isDefault: false,
      isActive: true,
      orderIndex: 99,
      createdBy: 't1',
      updatedBy: 't1',
    },
  ]);
  assert.equal(merged.length, 42);
  const overridden = merged.find((i) => i.id === 'ind-berdoa-1');
  assert.equal(overridden?.isActive, false);
  assert.equal(overridden?.text, 'Redaksi indikator kustom guru');
});

test('dashboard stats & deterministic IDs work cleanly', () => {
  const students = [makeStudent('s1', 'Aisyah'), makeStudent('s2', 'Budi')];
  const obs = [
    makeObs({ id: 'o1', studentId: 's1', aspectCode: 'jujur', score: 2 }),
  ];
  const stats = computeAttitudeDashboardStats(students, obs, 'ganjil');
  assert.equal(stats.totalStudents, 2);
  assert.equal(stats.observedStudents, 1);
  assert.equal(stats.insufficientDataStudents, 1);
  assert.deepEqual(stats.followUpAspects, ['jujur']);
  assert.match(makeAttitudeLockId('ta/2026', 'ganjil', 'kelas-1'), /^[a-zA-Z0-9_-]+$/);
  assert.match(makeAttitudeDescriptionId('ta/2026', 'tahunan', 's1'), /^[a-zA-Z0-9_-]+$/);
});
