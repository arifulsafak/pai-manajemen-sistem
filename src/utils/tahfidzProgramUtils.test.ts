import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  JUZ_30_STANDARD_ORDER,
  computeProgramProgress,
  computeSingleTargetProgress,
  computeStudentProgramStages,
  computeTeacherTahfidzOverview,
  getDefaultTahfidzPrograms,
  inferProgramIdForRange,
  resolveStudentTargets,
  suggestNextMemorizationTarget,
} from './tahfidzProgramUtils';
import type { Student, TahfidzRecord, TahfidzStageVerification, TahfidzTarget } from '../types';

function makeRecord(overrides: Partial<TahfidzRecord>): TahfidzRecord {
  return {
    id: overrides.id || 'rec-1',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    studentId: overrides.studentId || 'stu-1',
    studentName: overrides.studentName || 'Ahmad',
    classId: overrides.classId || 'cls-1',
    className: overrides.className || 'Kelas 1A',
    grade: 1,
    phase: 'A',
    semester: 'ganjil',
    date: overrides.date || '2026-12-01',
    entryType: overrides.entryType || 'setoran',
    surahNumber: overrides.surahNumber ?? 114,
    surahName: overrides.surahName || 'An-Nas',
    startVerse: overrides.startVerse ?? 1,
    endVerse: overrides.endVerse ?? 6,
    verseCount: (overrides.endVerse ?? 6) - (overrides.startVerse ?? 1) + 1,
    fluencyScore: 90,
    accuracyScore: 90,
    tajwidScore: 90,
    makhrajScore: 90,
    adabScore: 90,
    averageScore: overrides.averageScore ?? 90,
    predicate: overrides.predicate || 'mumtaz',
    status: overrides.status || 'lulus',
    notes: '',
    examinerName: 'Ustadz Arif',
    createdBy: 't-1',
    updatedBy: 't-1',
  };
}

function makeTarget(overrides: Partial<TahfidzTarget>): TahfidzTarget {
  const startVerse = overrides.startVerse ?? 1;
  const endVerse = overrides.endVerse ?? 6;
  return {
    id: overrides.id || 'tgt-1',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    scope: overrides.scope || 'class',
    classId: overrides.classId || 'cls-1',
    className: overrides.className || 'Kelas 1A',
    grade: 1,
    phase: 'A',
    studentId: overrides.studentId ?? '',
    studentName: overrides.studentName ?? '',
    semester: 'ganjil',
    surahNumber: overrides.surahNumber ?? 114,
    surahName: overrides.surahName || 'An-Nas',
    startVerse,
    endVerse,
    verseCount: endVerse - startVerse + 1,
    dueDate: overrides.dueDate || '',
    notes: overrides.notes || '',
    programId: overrides.programId,
    targetKind: overrides.targetKind,
    isActive: overrides.isActive,
    isPublished: overrides.isPublished,
    isNextMemorization: overrides.isNextMemorization,
    replacesTargetId: overrides.replacesTargetId,
    createdBy: 't-1',
    updatedBy: 't-1',
  };
}

function makeVerification(
  overrides: Partial<TahfidzStageVerification>
): TahfidzStageVerification {
  return {
    id: overrides.id || 'ver-1',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    studentId: overrides.studentId || 'stu-1',
    studentName: 'Ahmad',
    classId: 'cls-1',
    className: 'Kelas 1A',
    programId: overrides.programId || 'juz-30',
    programName: 'Juz 30 (Juz Amma)',
    juzNumber: overrides.juzNumber ?? 30,
    status: overrides.status || 'terverifikasi',
    completenessOk: true,
    qualityNote: 'Baik',
    fluencyNote: 'Lancar',
    accuracyNote: 'Tepat',
    tajwidMakhrajNote: 'Sesuai',
    murajaahNote: 'Stabil',
    decisionNotes: 'Disahkan',
    verifiedDate: '2026-12-20',
    verifiedByUid: 't-1',
    verifiedByName: 'Ustadz Arif',
    verifiedAtIso: '2026-12-20T09:00:00Z',
    revisionCount: 1,
    createdBy: 't-1',
    updatedBy: 't-1',
  };
}

describe('tahfidzProgramUtils', () => {
  it('defines exact Juz 30 (564), Juz 29 (431), Juz 1 (148) programs from master QURAN_SURAHS', () => {
    const progs = getDefaultTahfidzPrograms('sdn-3-genteng-wetan');
    assert.equal(progs.length, 3);
    assert.equal(progs[0].totalVerses, 564);
    assert.equal(progs[1].totalVerses, 431);
    assert.equal(progs[2].totalVerses, 148);
    assert.equal(JUZ_30_STANDARD_ORDER.length, 37);
    assert.equal(JUZ_30_STANDARD_ORDER[0], 114);
    assert.equal(JUZ_30_STANDARD_ORDER[36], 78);
    assert.equal(inferProgramIdForRange(112, 1, 4), 'juz-30');
    assert.equal(inferProgramIdForRange(67, 1, 30), 'juz-29');
    assert.equal(inferProgramIdForRange(2, 1, 141), 'juz-1');
    assert.equal(inferProgramIdForRange(18, 1, 10), 'custom');
  });

  it('never double-counts repeated deposits or murajaah in program & target progress', () => {
    const [juz30] = getDefaultTahfidzPrograms('sdn-3-genteng-wetan');
    const records = [
      makeRecord({ id: 'r1', surahNumber: 114, startVerse: 1, endVerse: 6, status: 'lulus' }),
      makeRecord({ id: 'r2', surahNumber: 114, startVerse: 1, endVerse: 6, status: 'lulus' }), // repeat
      makeRecord({ id: 'r3', surahNumber: 113, startVerse: 1, endVerse: 5, entryType: 'murajaah', status: 'lulus' }),
      makeRecord({ id: 'r4', surahNumber: 112, startVerse: 1, endVerse: 4, status: 'ulang', averageScore: 55 }),
    ];
    const prog = computeProgramProgress(juz30, records);
    assert.equal(prog.verifiedVerses, 6);
    assert.equal(prog.remainingVerses, 558);

    const tgtIkhlas = makeTarget({ id: 't112', surahNumber: 112, startVerse: 1, endVerse: 4 });
    const detail = computeSingleTargetProgress(tgtIkhlas, records);
    assert.equal(detail.coveredVerses, 0);
    assert.equal(detail.derivedStatus, 'perlu_penguatan');
  });

  it('handles class target override, additional targets, and exceeding class target without double counting', () => {
    const targets = [
      makeTarget({ id: 'cls-114', scope: 'class', classId: 'cls-1', surahNumber: 114, startVerse: 1, endVerse: 6 }),
      makeTarget({ id: 'cls-113', scope: 'class', classId: 'cls-1', surahNumber: 113, startVerse: 1, endVerse: 5 }),
      makeTarget({
        id: 'stu-113-adj',
        scope: 'student',
        studentId: 'stu-1',
        surahNumber: 113,
        startVerse: 1,
        endVerse: 3,
        targetKind: 'penyesuaian',
        replacesTargetId: 'cls-113',
      }),
      makeTarget({
        id: 'stu-112-add',
        scope: 'student',
        studentId: 'stu-1',
        surahNumber: 112,
        startVerse: 1,
        endVerse: 4,
        targetKind: 'tambahan',
        isNextMemorization: true,
      }),
      // Draft target hidden from parents
      makeTarget({
        id: 'stu-111-draft',
        scope: 'student',
        studentId: 'stu-1',
        surahNumber: 111,
        startVerse: 1,
        endVerse: 5,
        targetKind: 'tambahan',
        isPublished: false,
      }),
    ];
    const records = [
      makeRecord({ id: 'r1', studentId: 'stu-1', surahNumber: 114, startVerse: 1, endVerse: 6, status: 'lulus' }),
      makeRecord({ id: 'r2', studentId: 'stu-1', surahNumber: 113, startVerse: 1, endVerse: 3, status: 'lulus' }),
    ];

    const resolvedParent = resolveStudentTargets({
      studentId: 'stu-1',
      classId: 'cls-1',
      allTargets: targets,
      studentRecords: records,
      publishedOnly: true,
    });
    assert.equal(resolvedParent.overriddenClassTargets.length, 1);
    assert.equal(resolvedParent.effectiveClassTargets.length, 1);
    assert.equal(resolvedParent.isClassTargetAchieved, true);
    assert.equal(resolvedParent.hasAdditionalOrExtendedTarget, true);
    assert.equal(resolvedParent.isExceedingClassTarget, true);
    // Draft target MUST be excluded for parents
    assert.equal(
      resolvedParent.studentTargets.some((d) => d.target.id === 'stu-111-draft'),
      false
    );
    // Flagged next memorization card points to Al-Ikhlas (tambahan)
    assert.equal(resolvedParent.nextMemorizationCard?.target.id, 'stu-112-add');

    // Sibling isolation check: stu-2 sees only class targets, never stu-1 targets
    const resolvedSibling = resolveStudentTargets({
      studentId: 'stu-2',
      classId: 'cls-1',
      allTargets: targets,
      studentRecords: [],
      publishedOnly: true,
    });
    assert.equal(resolvedSibling.effectiveClassTargets.length, 2);
    assert.equal(resolvedSibling.studentTargets.length, 0);
    assert.equal(resolvedSibling.isClassTargetAchieved, false);
    assert.equal(resolvedSibling.nextMemorizationCard?.target.surahNumber, 114);
  });

  it('keeps pending offline setoran unverified and never completes target automatically', () => {
    const tgt = makeTarget({ id: 't-pend', surahNumber: 114, startVerse: 1, endVerse: 6 });
    const detail = computeSingleTargetProgress(tgt, [], {
      pendingQueueTargetIds: new Set(['t-pend']),
    });
    assert.equal(detail.coveredVerses, 0);
    assert.equal(detail.derivedStatus, 'menunggu_pemeriksaan');
  });

  it('suggests next standard Juz 30 surah/range skipping verified and active targets', () => {
    const [juz30] = getDefaultTahfidzPrograms('sdn-3-genteng-wetan');
    const suggestion = suggestNextMemorizationTarget({
      program: juz30,
      studentRecords: [
        makeRecord({ id: 'r1', surahNumber: 114, startVerse: 1, endVerse: 6, status: 'lulus' }),
      ],
      activeTargets: [
        makeTarget({ id: 't113', surahNumber: 113, startVerse: 1, endVerse: 5 }),
      ],
    });
    assert.ok(suggestion);
    assert.equal(suggestion.surahNumber, 112); // Al-Ikhlas follows An-Nas -> Al-Falaq
    assert.equal(suggestion.startVerse, 1);
    assert.equal(suggestion.endVerse, 4);
  });

  it('locks Juz 29 & Juz 1 until prerequisite stage is explicitly verified by teacher', () => {
    const programs = getDefaultTahfidzPrograms('sdn-3-genteng-wetan');
    // Even if all 564 verses of Juz 30 are memorized, Juz 29 MUST stay locked until verified
    const allJuz30Recs = programs[0].segments.map((seg, idx) =>
      makeRecord({
        id: `j30-${idx}`,
        surahNumber: seg.surahNumber,
        startVerse: seg.startVerse,
        endVerse: seg.endVerse,
        status: 'lulus',
      })
    );

    const beforeVerify = computeStudentProgramStages({
      programs,
      studentRecords: allJuz30Recs,
      verifications: [],
    });
    assert.equal(beforeVerify[0].displayStatus, 'menunggu_verifikasi');
    assert.equal(beforeVerify[1].isUnlocked, false);
    assert.equal(beforeVerify[2].isUnlocked, false);

    // After teacher verifies Juz 30 -> Juz 29 unlocks, Juz 1 still locked
    const afterVerify30 = computeStudentProgramStages({
      programs,
      studentRecords: allJuz30Recs,
      verifications: [makeVerification({ programId: 'juz-30', status: 'terverifikasi' })],
    });
    assert.equal(afterVerify30[0].displayStatus, 'terverifikasi');
    assert.equal(afterVerify30[1].isUnlocked, true);
    assert.equal(afterVerify30[2].isUnlocked, false);

    // Dashboard overview counts students waiting for juz verification
    const student: Student = {
      id: 'stu-1',
      schoolId: 'sdn-3-genteng-wetan',
      fullName: 'Ahmad',
      nis: '001',
      nisn: '',
      gender: 'L',
      birthPlace: '',
      birthDate: '',
      currentClassId: 'cls-1',
      currentGrade: 1,
      isActive: true,
      status: 'active',
      createdBy: 't-1',
      updatedBy: 't-1',
    };
    const stats = computeTeacherTahfidzOverview({
      students: [student],
      targets: [],
      records: allJuz30Recs,
      programs,
      verifications: [],
      pendingQueueCount: 2,
    });
    assert.equal(stats.awaitingStageVerificationCount, 1);
    assert.equal(stats.pendingReviewCount, 2);
  });
});
