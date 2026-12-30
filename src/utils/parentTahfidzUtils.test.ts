import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildParentTahfidzSummary,
  filterParentTahfidzRecords,
} from './parentTahfidzUtils';
import type { TahfidzRecord, TahfidzTarget } from '../types';

function makeRec(overrides: Partial<TahfidzRecord>): TahfidzRecord {
  const start = overrides.startVerse ?? 1;
  const end = overrides.endVerse ?? 5;
  return {
    id: overrides.id || 'thf-1',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    studentId: overrides.studentId || 'stu-1',
    studentName: overrides.studentName || 'Ahmad Fauzi',
    classId: overrides.classId || 'cls-4a',
    className: 'Kelas 4A',
    grade: 4,
    phase: 'B',
    semester: 'ganjil',
    targetId: '',
    date: overrides.date || '2026-12-10',
    entryType: overrides.entryType || 'setoran',
    surahNumber: overrides.surahNumber ?? 112,
    surahName: overrides.surahName || 'Al-Ikhlas',
    startVerse: start,
    endVerse: end,
    verseCount: end - start + 1,
    fluencyScore: overrides.fluencyScore ?? 88,
    accuracyScore: overrides.accuracyScore ?? 86,
    tajwidScore: overrides.tajwidScore ?? 84,
    makhrajScore: overrides.makhrajScore ?? 85,
    adabScore: overrides.adabScore ?? 95,
    averageScore: overrides.averageScore ?? 87.6,
    predicate: overrides.predicate || 'jayyid_jiddan',
    status: overrides.status || 'lulus',
    notes: overrides.notes || '',
    examinerName: overrides.examinerName || 'Ust. Arif',
    createdBy: 'u1',
    updatedBy: 'u1',
  };
}

function makeTarget(overrides: Partial<TahfidzTarget>): TahfidzTarget {
  const start = overrides.startVerse ?? 1;
  const end = overrides.endVerse ?? 4;
  return {
    id: overrides.id || 'tgt-1',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    scope: overrides.scope || 'student',
    classId: overrides.classId || 'cls-4a',
    className: 'Kelas 4A',
    grade: 4,
    phase: 'B',
    studentId: overrides.studentId ?? 'stu-1',
    studentName: 'Ahmad Fauzi',
    semester: 'ganjil',
    surahNumber: overrides.surahNumber ?? 112,
    surahName: overrides.surahName || 'Al-Ikhlas',
    startVerse: start,
    endVerse: end,
    verseCount: end - start + 1,
    dueDate: '2026-12-20',
    notes: 'Murojaah bersama orang tua di rumah',
    createdBy: 'u1',
    updatedBy: 'u1',
  };
}

test('buildParentTahfidzSummary isolates one child strictly and excludes other children', () => {
  const records = [
    makeRec({ id: 'r1', studentId: 'stu-1', surahNumber: 112, startVerse: 1, endVerse: 4, status: 'lulus' }),
    makeRec({ id: 'r2', studentId: 'stu-2', surahNumber: 114, startVerse: 1, endVerse: 6, status: 'lulus' }),
  ];
  const targets = [
    makeTarget({ id: 't1', scope: 'student', studentId: 'stu-1', surahNumber: 112, startVerse: 1, endVerse: 4 }),
    makeTarget({ id: 't2', scope: 'student', studentId: 'stu-2', surahNumber: 114, startVerse: 1, endVerse: 6 }),
  ];

  const sum1 = buildParentTahfidzSummary({
    studentId: 'stu-1',
    classId: 'cls-4a',
    records,
    targets,
    currentMonthIso: '2026-12',
  });

  assert.equal(sum1.totalUniqueVerifiedVerses, 4);
  assert.equal(sum1.totalVerifiedSurahs, 1);
  assert.equal(sum1.annotatedRecords.length, 1);
  assert.equal(sum1.targetProgressList.length, 1);
  assert.equal(sum1.overallProgressPct, 100);
});

test('repeated setoran of same verses and murajaah are NOT double-counted as new memorized verses', () => {
  const records = [
    makeRec({ id: 'r1', date: '2026-12-01', entryType: 'setoran', surahNumber: 112, startVerse: 1, endVerse: 4, status: 'lulus' }),
    makeRec({ id: 'r2', date: '2026-12-05', entryType: 'setoran', surahNumber: 112, startVerse: 1, endVerse: 4, status: 'lulus' }),
    makeRec({ id: 'r3', date: '2026-12-08', entryType: 'murajaah', surahNumber: 112, startVerse: 1, endVerse: 4, status: 'lulus' }),
  ];
  const sum = buildParentTahfidzSummary({
    studentId: 'stu-1',
    classId: 'cls-4a',
    records,
    targets: [makeTarget({ surahNumber: 112, startVerse: 1, endVerse: 4 })],
    currentMonthIso: '2026-12',
  });

  assert.equal(sum.totalUniqueVerifiedVerses, 4);
  assert.equal(sum.totalVerifiedSurahs, 1);
  assert.equal(sum.murajaahCount, 1);
  assert.equal(sum.newSetoranRecords.length, 2);
  assert.equal(sum.murajaahRecords.length, 1);
  const repeatFlag = sum.newSetoranRecords.find((x) => x.record.id === 'r2');
  assert.equal(repeatFlag?.isRepeatOfPassedVerse, true);
  assert.equal(repeatFlag?.kindLabel, 'Setoran Ulang (Ayat Pernah Lulus)');
});

test('maps teacher ulang records accurately into perlu_penguatan vs perlu_setoran_ulang', () => {
  const records = [
    makeRec({ id: 'r1', status: 'lulus', averageScore: 90 }),
    makeRec({ id: 'r2', status: 'ulang', averageScore: 68, predicate: 'maqbul' }),
    makeRec({ id: 'r3', status: 'ulang', averageScore: 55, predicate: 'perlu_bimbingan' }),
  ];
  const sum = buildParentTahfidzSummary({
    studentId: 'stu-1',
    classId: 'cls-4a',
    records,
    targets: [],
    currentMonthIso: '2026-12',
  });

  assert.equal(sum.needsStrengtheningCount, 1);
  assert.equal(sum.needsRepeatCount, 1);
  assert.equal(sum.waitingReviewCount, 0);
  assert.equal(sum.hasTargets, false);
  assert.equal(sum.overallProgressPct, null);
});

test('filterParentTahfidzRecords filters accurately by surah, status, and date prefix', () => {
  const records = [
    makeRec({ id: 'r1', date: '2026-11-12', surahNumber: 112, surahName: 'Al-Ikhlas', status: 'lulus' }),
    makeRec({ id: 'r2', date: '2026-12-03', surahNumber: 113, surahName: 'Al-Falaq', status: 'ulang', averageScore: 68 }),
    makeRec({ id: 'r3', date: '2026-12-10', surahNumber: 113, surahName: 'Al-Falaq', status: 'lulus' }),
  ];
  const sum = buildParentTahfidzSummary({
    studentId: 'stu-1',
    classId: 'cls-4a',
    records,
    targets: [],
    currentMonthIso: '2026-12',
  });

  assert.equal(filterParentTahfidzRecords(sum.annotatedRecords, { surahNumber: 113 }).length, 2);
  assert.equal(filterParentTahfidzRecords(sum.annotatedRecords, { status: 'perlu_penguatan' }).length, 1);
  assert.equal(filterParentTahfidzRecords(sum.annotatedRecords, { dateQuery: '2026-12' }).length, 2);
});
