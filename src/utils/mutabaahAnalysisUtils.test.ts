import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeIndicators,
  buildLongitudinalStudentHistory,
  computeAnalysisDashboard,
  computeClassSummaries,
  computeSklRecommendation,
  makeReflectionId,
  makeSklAssessmentId,
  validateFollowUpInput,
  validatePortfolioItemInput,
  validateReflectionInput,
  validateSklDecisionInput,
} from './mutabaahAnalysisUtils';
import type {
  AcademicYear,
  ClassRoom,
  Enrollment,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahPortfolioItem,
  MutabaahRecord,
  MutabaahReflection,
  MutabaahSklAssessment,
  Student,
} from '../types';

const cls1A: ClassRoom = {
  id: 'cls-1a',
  schoolId: 'sdn-3-genteng-wetan',
  grade: 1,
  name: 'Kelas 1A',
  phase: 'A',
  homeroomTeacher: 'Bu Siti',
  capacity: 28,
  isActive: true,
  createdBy: 'u1',
  updatedBy: 'u1',
};

const cls3A: ClassRoom = {
  id: 'cls-3a',
  schoolId: 'sdn-3-genteng-wetan',
  grade: 3,
  name: 'Kelas 3A',
  phase: 'B',
  homeroomTeacher: 'Pak Budi',
  capacity: 28,
  isActive: true,
  createdBy: 'u1',
  updatedBy: 'u1',
};

const stuA: Student = {
  id: 'stu-a',
  schoolId: 'sdn-3-genteng-wetan',
  fullName: 'Ahmad Fauzan',
  nis: '101',
  nisn: '0000000101',
  gender: 'L',
  birthPlace: 'Banyuwangi',
  birthDate: '2018-05-01',
  currentClassId: 'cls-1a',
  currentGrade: 1,
  isActive: true,
  status: 'active',
  guardianName: 'Bapak Fauzan',
  notes: '',
  createdBy: 'u1',
  updatedBy: 'u1',
};

const stuB: Student = {
  id: 'stu-b',
  schoolId: 'sdn-3-genteng-wetan',
  fullName: 'Bunga Citra',
  nis: '102',
  nisn: '0000000102',
  gender: 'P',
  birthPlace: 'Banyuwangi',
  birthDate: '2018-06-02',
  currentClassId: 'cls-1a',
  currentGrade: 1,
  isActive: true,
  status: 'active',
  guardianName: 'Ibu Citra',
  notes: '',
  createdBy: 'u1',
  updatedBy: 'u1',
};

const ind1: MutabaahIndicator = {
  id: 'ind-a-01',
  schoolId: 'sdn-3-genteng-wetan',
  phase: 'A',
  category: 'ibadah',
  label: 'Salat fardu bersama keluarga',
  description: 'Pembiasaan salat',
  defaultLocation: 'rumah',
  isDefault: true,
  isActive: true,
  orderIndex: 10,
  createdBy: 'u1',
  updatedBy: 'u1',
};

function makeRec(overrides: Partial<MutabaahRecord>): MutabaahRecord {
  return {
    id: `rec-${Math.random().toString(36).slice(2, 8)}`,
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-2026',
    semester: 'ganjil',
    classId: 'cls-1a',
    className: 'Kelas 1A',
    grade: 1,
    phase: 'A',
    studentId: 'stu-a',
    studentName: 'Ahmad Fauzan',
    date: '2026-08-10',
    indicatorId: 'ind-a-01',
    indicatorLabel: 'Salat fardu bersama keluarga',
    indicatorCategory: 'ibadah',
    location: 'rumah',
    achievementCode: 'M',
    observationSource: 'KARTU_CETAK',
    notes: '',
    recordedByName: 'Guru PAI',
    revisionCount: 1,
    lastChangeReason: '',
    createdBy: 'u1',
    updatedBy: 'u1',
    ...overrides,
  };
}

function makeRep(overrides: Partial<MutabaahHomeReport>): MutabaahHomeReport {
  return {
    id: `rep-${Math.random().toString(36).slice(2, 8)}`,
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-2026',
    semester: 'ganjil',
    classId: 'cls-1a',
    className: 'Kelas 1A',
    grade: 1,
    phase: 'A',
    studentId: 'stu-a',
    studentName: 'Ahmad Fauzan',
    weekStart: '2026-08-10',
    weekEnd: '2026-08-16',
    channel: 'KARTU_CETAK',
    status: 'terverifikasi',
    receivedDate: '2026-08-17',
    cardReference: 'KC-01',
    summaryNotes: 'Rajin mengingatkan waktu salat.',
    clarificationNote: '',
    submittedAtIso: '2026-08-17T08:00:00Z',
    inputByUid: 'u1',
    inputByName: 'Guru PAI',
    verifiedByUid: 'u1',
    verifiedByName: 'Guru PAI',
    verifiedAtIso: '2026-08-17T09:00:00Z',
    isLocked: true,
    recordCount: 4,
    mCount: 3,
    bCount: 1,
    belumCount: 0,
    emptyCount: 3,
    revisionCount: 1,
    lastChangeReason: '',
    createdBy: 'u1',
    updatedBy: 'u1',
    ...overrides,
  };
}

describe('mutabaahAnalysisUtils', () => {
  it('dashboard filters properly and never equates students without reports to unpracticed', () => {
    const records = [
      makeRec({ id: 'r1', date: '2026-08-10', observationSource: 'KARTU_CETAK', location: 'rumah' }),
      makeRec({ id: 'r2', date: '2026-08-11', observationSource: 'KARTU_CETAK', location: 'rumah' }),
      makeRec({ id: 'r3', date: '2026-08-12', observationSource: 'guru_pai', location: 'sekolah' }),
      makeRec({ id: 'r4', date: '2026-08-13', observationSource: 'guru_pai', location: 'sekolah' }),
    ];
    const reports = [makeRep({ status: 'masuk', isLocked: false })];
    const summary = computeAnalysisDashboard({
      students: [stuA, stuB],
      classes: [cls1A, cls3A],
      records,
      homeReports: reports,
      reflections: [],
      portfolioItems: [],
      followUps: [],
      sklAssessments: [],
      filter: {
        semester: 'ganjil',
        phase: 'A',
        classId: 'cls-1a',
        studentQuery: '',
        studentId: 'all',
        category: 'all',
        verificationStatus: 'all',
        dateFrom: '',
        dateTo: '',
      },
    });

    assert.equal(summary.totalStudents, 2);
    assert.equal(summary.studentsWithRecords, 1);
    assert.equal(summary.studentsWithoutRecords, 1);
    assert.equal(summary.studentsWithAdequateData, 1);
    assert.equal(summary.unverifiedReportsCount, 1);
    assert.equal(summary.totalHomeRecords, 2);
    assert.equal(summary.totalSchoolRecords, 2);

    const stuBSummary = summary.studentSummaries.find((s) => s.student.id === 'stu-b');
    assert.equal(stuBSummary?.dataState, 'belum_tersedia');
    assert.equal(stuBSummary?.belumCount, 0);
    assert.equal(stuBSummary?.needsMentoring, false);
  });

  it('distinguishes unmonitored slots from belum terlaksana and separates home vs school notes', () => {
    const records = [
      makeRec({
        id: 'r1',
        date: '2026-08-10',
        observationSource: 'KARTU_CETAK',
        location: 'rumah',
        notes: 'Salat Magrib bersama ayah.',
        achievementCode: 'M',
      }),
      makeRec({
        id: 'r2',
        date: '2026-08-11',
        observationSource: 'guru_pai',
        location: 'sekolah',
        notes: 'Perlu diingatkan saat Zuhur.',
        achievementCode: 'B',
      }),
    ];
    const rows = analyzeIndicators({
      indicators: [ind1],
      records,
      homeReports: [makeRep({ studentId: 'stu-a', status: 'terverifikasi' })],
      reflections: [],
      expectedStudentsCount: 5,
      expectedWeeksCount: 1,
      filter: { semester: 'ganjil', phase: 'A' },
    });

    assert.equal(rows.length, 1);
    assert.equal(rows[0].observationCount, 2);
    assert.equal(rows[0].mandiriCount, 1);
    assert.equal(rows[0].bimbinganCount, 1);
    assert.equal(rows[0].belumCount, 0);
    assert.equal(rows[0].unmonitoredCount, 3);
    assert.equal(rows[0].homeCount, 1);
    assert.equal(rows[0].schoolCount, 1);
    assert.equal(rows[0].parentNotes.length, 1);
    assert.equal(rows[0].teacherNotes.length, 1);
    assert.equal(rows[0].dataState, 'sudah_diverifikasi');
  });

  it('returns belum_memadai when evidence is insufficient for SKL recommendation', () => {
    const rec = computeSklRecommendation({
      studentRecords: [makeRec({ id: 'r1' })],
      studentReports: [],
      studentReflections: [],
      activePhaseIndicatorsCount: 8,
    });
    assert.equal(rec.recommendedCategory, 'belum_memadai');
    assert.ok(rec.evidenceSummary.includes('bukan belum terlaksana'));
    assert.ok(!/nilai angka|skor 4|persentase/i.test(rec.reason));
  });

  it('recommends qualitative SKL draft (SB/C/B/BM) without converting codes to numbers', () => {
    const recs = [
      makeRec({ id: 'r1', date: '2026-08-10', achievementCode: 'M', observationSource: 'KARTU_CETAK', location: 'rumah' }),
      makeRec({ id: 'r2', date: '2026-08-11', achievementCode: 'M', observationSource: 'KARTU_CETAK', location: 'rumah' }),
      makeRec({ id: 'r3', date: '2026-08-12', achievementCode: 'M', observationSource: 'guru_pai', location: 'sekolah' }),
      makeRec({ id: 'r4', date: '2026-08-13', achievementCode: 'M', observationSource: 'guru_pai', location: 'sekolah' }),
    ];
    const sbRec = computeSklRecommendation({
      studentRecords: recs,
      studentReports: [makeRep({ status: 'terverifikasi' })],
      studentReflections: [],
      activePhaseIndicatorsCount: 8,
    });
    assert.equal(sbRec.recommendedCategory, 'SB');

    const bmRec = computeSklRecommendation({
      studentRecords: recs.map((r) => ({ ...r, achievementCode: 'BELUM' })),
      studentReports: [],
      studentReflections: [],
      activePhaseIndicatorsCount: 8,
    });
    assert.equal(bmRec.recommendedCategory, 'BM');
  });

  it('preserves historical portfolios across academic years and warns when phase changes', () => {
    const years: AcademicYear[] = [
      {
        id: 'ay-2024',
        schoolId: 'sdn-3-genteng-wetan',
        name: '2024/2025',
        startDate: '2024-07-15',
        endDate: '2025-06-20',
        activeSemester: 'genap',
        curriculumType: 'Kurikulum Merdeka',
        status: 'archived',
        isActive: false,
        createdBy: 'u1',
        updatedBy: 'u1',
      },
      {
        id: 'ay-2026',
        schoolId: 'sdn-3-genteng-wetan',
        name: '2026/2027',
        startDate: '2026-07-15',
        endDate: '2027-06-20',
        activeSemester: 'ganjil',
        curriculumType: 'Kurikulum Merdeka',
        status: 'active',
        isActive: true,
        createdBy: 'u1',
        updatedBy: 'u1',
      },
    ];
    const enrollments: Enrollment[] = [
      {
        id: 'e1',
        schoolId: 'sdn-3-genteng-wetan',
        studentId: 'stu-a',
        academicYearId: 'ay-2024',
        academicYearName: '2024/2025',
        classId: 'cls-2a',
        className: 'Kelas 2A',
        grade: 2,
        status: 'promoted',
        enrolledAt: '2024-07-15',
        createdBy: 'u1',
        updatedBy: 'u1',
      },
      {
        id: 'e2',
        schoolId: 'sdn-3-genteng-wetan',
        studentId: 'stu-a',
        academicYearId: 'ay-2026',
        academicYearName: '2026/2027',
        classId: 'cls-3a',
        className: 'Kelas 3A',
        grade: 3,
        status: 'active',
        enrolledAt: '2026-07-15',
        createdBy: 'u1',
        updatedBy: 'u1',
      },
    ];
    const portOld: MutabaahPortfolioItem = {
      id: 'p1',
      schoolId: 'sdn-3-genteng-wetan',
      academicYearId: 'ay-2024',
      semester: 'genap',
      classId: 'cls-2a',
      className: 'Kelas 2A',
      grade: 2,
      phase: 'A',
      studentId: 'stu-a',
      studentName: 'Ahmad Fauzan',
      indicatorId: 'ind-a-01',
      indicatorLabel: 'Salat fardu bersama keluarga',
      date: '2025-05-10',
      evidenceType: 'bukti_pendukung',
      source: 'Guru PAI',
      title: 'Arsip Kelas 2A',
      summary: 'Bukti pembiasaan kelas 2.',
      evidenceUrl: '',
      creatorName: 'Guru PAI',
      verificationStatus: 'terverifikasi',
      verifiedByUid: 'u1',
      verifiedByName: 'Guru PAI',
      verifiedAtIso: '2025-05-11T00:00:00Z',
      isArchived: false,
      createdBy: 'u1',
      updatedBy: 'u1',
    };
    const oldRec = makeRec({ id: 'rold', academicYearId: 'ay-2024', phase: 'A', grade: 2, className: 'Kelas 2A' });
    const newRec = makeRec({ id: 'rnew', academicYearId: 'ay-2026', phase: 'B', grade: 3, className: 'Kelas 3A' });
    const skl: MutabaahSklAssessment = {
      id: makeSklAssessmentId('ay-2026', 'ganjil', 'stu-a'),
      schoolId: 'sdn-3-genteng-wetan',
      academicYearId: 'ay-2026',
      semester: 'ganjil',
      classId: 'cls-3a',
      className: 'Kelas 3A',
      grade: 3,
      phase: 'B',
      studentId: 'stu-a',
      studentName: 'Ahmad Fauzan',
      recommendedCategory: 'C',
      recommendationReason: 'Cakap',
      finalCategory: 'C',
      teacherRationale: 'Konsisten dengan sedikit pengingat.',
      evidenceSummary: 'Ringkasan bukti',
      monitoredCount: 4,
      unmonitoredCount: 2,
      homeMonitoredCount: 2,
      schoolMonitoredCount: 2,
      reflectionCount: 1,
      verifiedReportCount: 1,
      status: 'ditetapkan',
      decidedByUid: 'u1',
      decidedByName: 'Guru PAI',
      decidedAtIso: '2026-12-01T00:00:00Z',
      revisionCount: 1,
      lastChangeReason: 'Penetapan awal',
      createdBy: 'u1',
      updatedBy: 'u1',
    };
    const ref: MutabaahReflection = {
      id: makeReflectionId('ay-2026', 'stu-a', '2026-08-10'),
      schoolId: 'sdn-3-genteng-wetan',
      academicYearId: 'ay-2026',
      semester: 'ganjil',
      classId: 'cls-3a',
      className: 'Kelas 3A',
      grade: 3,
      phase: 'B',
      studentId: 'stu-a',
      studentName: 'Ahmad Fauzan',
      weekStart: '2026-08-10',
      weekEnd: '2026-08-16',
      date: '2026-08-16',
      goodHabit: 'Rajin wudu.',
      needsImprovement: 'Merapikan sandal.',
      nextWeekStep: 'Datang lebih awal.',
      source: 'siswa_pendampingan',
      status: 'diperiksa',
      teacherNote: 'Bagus sekali!',
      verifiedByUid: 'u1',
      verifiedByName: 'Guru PAI',
      verifiedAtIso: '2026-08-17T00:00:00Z',
      revisionCount: 1,
      createdBy: 'u1',
      updatedBy: 'u1',
    };

    const res = buildLongitudinalStudentHistory({
      studentId: 'stu-a',
      currentAcademicYearId: 'ay-2026',
      academicYears: years,
      enrollments,
      records: [oldRec, newRec],
      homeReports: [],
      reflections: [ref],
      sklAssessments: [skl],
      followUps: [],
      portfolioItems: [portOld],
    });

    assert.equal(res.entries.length, 2);
    assert.equal(res.phaseChangedWarning, true);
    assert.equal(res.entries[0].isHistorical, true);
    assert.equal(res.entries[0].portfolioCount, 1);
    assert.equal(res.entries[1].isHistorical, false);
    assert.equal(res.entries[1].sklBySemester.ganjil?.finalCategory, 'C');
  });

  it('computes class summaries without ranking and validates Stage 4 forms safely', () => {
    const classSums = computeClassSummaries({
      classes: [cls1A],
      students: [stuA, stuB],
      indicators: [ind1],
      records: [
        makeRec({ id: 'r1', achievementCode: 'B' }),
        makeRec({ id: 'r2', achievementCode: 'BELUM', date: '2026-08-11' }),
      ],
      homeReports: [],
    });
    assert.equal(classSums.length, 1);
    assert.equal(classSums[0].needsReinforcementIndicators.length, 1);
    assert.ok(classSums[0].parentCommunicationNeed.includes('1 peserta didik'));

    assert.equal(
      validateReflectionInput({
        studentId: 'stu-a',
        weekStart: '2026-08-10',
        goodHabit: '',
        needsImprovement: '',
        nextWeekStep: '',
        teacherNote: '',
      }).valid,
      false
    );
    assert.equal(
      validateSklDecisionInput({
        studentId: 'stu-a',
        finalCategory: 'C',
        teacherRationale: 'ok',
      }).valid,
      false
    );
    assert.equal(
      validateFollowUpInput({
        studentId: 'stu-a',
        finding: 'Perlu pengingat salat',
        coachingPlan: 'Pendampingan rutin dengan orang tua',
        targetDate: '2026-09-01',
        evaluationDate: '',
      }).valid,
      true
    );
    assert.equal(
      validatePortfolioItemInput({
        studentId: 'stu-a',
        title: 'Foto kegiatan',
        date: '2026-08-10',
        source: 'Guru PAI',
        summary: 'Lampiran kegiatan',
        evidenceUrl: 'javascript:alert(1)',
      }).valid,
      false
    );
  });
});
