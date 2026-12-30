import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAcademicSnapshot,
  buildMutabaahReportSnapshot,
  isReportVisibleToParent,
  makeIntegratedReportId,
  validateReportStatusTransition,
} from './integratedReportUtils';
import type {
  Assessment,
  GradebookFinalReport,
  LearningObjective,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahPortfolioItem,
  MutabaahRecord,
  MutabaahReflection,
  MutabaahSklAssessment,
  Score,
  Student,
} from '../types';

const sampleStudent: Student = {
  id: 'stu-1',
  schoolId: 'sdn-3-genteng-wetan',
  nis: '1001',
  nisn: '0011223344',
  fullName: 'Ahmad Fauzi',
  gender: 'L',
  birthPlace: 'Banyuwangi',
  birthDate: '2016-05-10',
  currentClassId: 'cls-4a',
  currentGrade: 4,
  isActive: true,
  status: 'active',
  createdBy: 'u1',
  updatedBy: 'u1',
};

const sampleTp1: LearningObjective = {
  id: 'tp-1',
  schoolId: 'sdn-3-genteng-wetan',
  academicYearId: 'ay-1',
  curriculumItemId: 'cp-1',
  phase: 'B',
  grade: 4,
  semester: 'ganjil',
  element: 'Al-Qur\'an dan Hadis',
  code: 'TP 4.1',
  description: 'Membaca Q.S. Al-Hujurat ayat 13 dengan tartil',
  atpOrder: 1,
  jpAllocation: 4,
  createdBy: 'u1',
  updatedBy: 'u1',
};

const sampleTp2: LearningObjective = {
  id: 'tp-2',
  schoolId: 'sdn-3-genteng-wetan',
  academicYearId: 'ay-1',
  curriculumItemId: 'cp-1',
  phase: 'B',
  grade: 4,
  semester: 'ganjil',
  element: 'Fiqih',
  code: 'TP 4.2',
  description: 'Mempraktikkan tata cara wudu dengan benar',
  atpOrder: 2,
  jpAllocation: 4,
  createdBy: 'u1',
  updatedBy: 'u1',
};

const sampleAssessments: Assessment[] = [
  {
    id: 'asm-sum-1',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    semester: 'ganjil',
    classId: 'cls-4a',
    className: 'Kelas 4A',
    grade: 4,
    phase: 'B',
    learningObjectiveId: 'tp-1',
    title: 'Sumatif Bab 1',
    description: '',
    type: 'sumatif',
    date: '2026-09-10',
    maxScore: 100,
    kktpScore: 75,
    weight: 50,
    rubricCriteria: [],
    questionIds: [],
    createdBy: 'u1',
    updatedBy: 'u1',
  },
  {
    id: 'asm-sum-2',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    semester: 'ganjil',
    classId: 'cls-4a',
    className: 'Kelas 4A',
    grade: 4,
    phase: 'B',
    learningObjectiveId: 'tp-2',
    title: 'Praktik Wudu',
    description: '',
    type: 'praktik',
    date: '2026-09-20',
    maxScore: 100,
    kktpScore: 75,
    weight: 50,
    rubricCriteria: [],
    questionIds: [],
    createdBy: 'u1',
    updatedBy: 'u1',
  },
  {
    id: 'asm-form-1',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    semester: 'ganjil',
    classId: 'cls-4a',
    className: 'Kelas 4A',
    grade: 4,
    phase: 'B',
    learningObjectiveId: 'tp-2',
    title: 'Formatif Latihan',
    description: '',
    type: 'formatif',
    date: '2026-09-15',
    maxScore: 100,
    kktpScore: 75,
    weight: 10,
    rubricCriteria: [],
    questionIds: [],
    createdBy: 'u1',
    updatedBy: 'u1',
  },
];

const sampleScores: Score[] = [
  {
    id: 'sc-1',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    assessmentId: 'asm-sum-1',
    classId: 'cls-4a',
    grade: 4,
    semester: 'ganjil',
    learningObjectiveId: 'tp-1',
    studentId: 'stu-1',
    studentName: 'Ahmad Fauzi',
    rawScore: 90,
    hasRemedial: false,
    remedialScore: 0,
    finalScore: 90,
    status: 'pengayaan',
    revisionCount: 1,
    lastChangeReason: '',
    remedialNote: '',
    enrichmentNote: '',
    feedback: '',
    createdBy: 'u1',
    updatedBy: 'u1',
  },
  {
    id: 'sc-2',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    assessmentId: 'asm-sum-2',
    classId: 'cls-4a',
    grade: 4,
    semester: 'ganjil',
    learningObjectiveId: 'tp-2',
    studentId: 'stu-1',
    studentName: 'Ahmad Fauzi',
    rawScore: 70,
    hasRemedial: false,
    remedialScore: 0,
    finalScore: 70,
    status: 'belum_tuntas',
    revisionCount: 1,
    lastChangeReason: '',
    remedialNote: '',
    enrichmentNote: '',
    feedback: '',
    createdBy: 'u1',
    updatedBy: 'u1',
  },
  {
    id: 'sc-3',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    assessmentId: 'asm-form-1',
    classId: 'cls-4a',
    grade: 4,
    semester: 'ganjil',
    learningObjectiveId: 'tp-2',
    studentId: 'stu-1',
    studentName: 'Ahmad Fauzi',
    rawScore: 10,
    hasRemedial: false,
    remedialScore: 0,
    finalScore: 10,
    status: 'belum_tuntas',
    revisionCount: 1,
    lastChangeReason: '',
    remedialNote: '',
    enrichmentNote: '',
    feedback: '',
    createdBy: 'u1',
    updatedBy: 'u1',
  },
];

const sampleIndicator: MutabaahIndicator = {
  id: 'ind-1',
  schoolId: 'sdn-3-genteng-wetan',
  label: 'Shalat Subuh',
  category: 'ibadah',
  phase: 'B',
  description: '',
  defaultLocation: 'rumah',
  isDefault: true,
  orderIndex: 1,
  isActive: true,
  createdBy: 'u1',
  updatedBy: 'u1',
};

function makeRecord(id: string, source: MutabaahRecord['observationSource'], code: MutabaahRecord['achievementCode']): MutabaahRecord {
  return {
    id,
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    semester: 'ganjil',
    classId: 'cls-4a',
    className: 'Kelas 4A',
    grade: 4,
    phase: 'B',
    studentId: 'stu-1',
    studentName: 'Ahmad Fauzi',
    date: `2026-10-0${id.slice(-1)}`,
    indicatorId: 'ind-1',
    indicatorLabel: 'Shalat Subuh',
    indicatorCategory: 'ibadah',
    location: source === 'guru_pai' || source === 'wali_kelas' ? 'sekolah' : 'rumah',
    achievementCode: code,
    observationSource: source,
    notes: '',
    recordedByName: 'Guru',
    revisionCount: 1,
    lastChangeReason: '',
    isDeleted: false,
    createdBy: 'u1',
    updatedBy: 'u1',
  };
}

test('makeIntegratedReportId builds deterministic scoped ID', () => {
  const id = makeIntegratedReportId('ay-2026', 'ganjil', 'stu-1');
  assert.equal(id, 'ir-ay-2026-ganjil-stu-1');
});

test('buildAcademicSnapshot uses ONLY summative scores and separates TP mastery vs strengthening', () => {
  const snap = buildAcademicSnapshot({
    student: sampleStudent,
    semester: 'ganjil',
    kktpThreshold: 75,
    learningObjectives: [sampleTp1, sampleTp2],
    assessments: sampleAssessments,
    scores: sampleScores,
  });

  // Weighted average of 90 (50%) and 70 (50%) = 80 (formative score 10 MUST be ignored!)
  assert.equal(snap.academicSource, 'sumatif_live');
  assert.equal(snap.academicFinalScore, 80);
  assert.equal(snap.academicMasteredTps.length, 1);
  assert.match(snap.academicMasteredTps[0], /TP 4\.1/);
  assert.equal(snap.academicStrengtheningTps.length, 1);
  assert.match(snap.academicStrengtheningTps[0], /TP 4\.2/);
  assert.match(snap.suggestedDescription, /Ahmad Fauzi/);
  assert.match(snap.suggestedDescription, /80/);
  assert.equal(snap.labelingWarnings.length, 0);
});

test('buildAcademicSnapshot prefers finalized Gradebook final report without changing formula', () => {
  const official: GradebookFinalReport = {
    id: 'gb-1',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    semester: 'ganjil',
    classId: 'cls-4a',
    className: 'Kelas 4A',
    grade: 4,
    studentId: 'stu-1',
    studentName: 'Ahmad Fauzi',
    nis: '1001',
    nisn: '0011223344',
    configVersion: 1,
    weightSummary: 'Akd 70% • Skp 10% • Dsp 5% • Thf 10% • Pmb 5%',
    effectiveWeightsSummary: '',
    academicScore: 80,
    attitudeScore: 90,
    disciplineScore: 90,
    tahfidzScore: 88,
    habituationScore: 92,
    finalScoreRaw: 83.4,
    finalScore: 83,
    predicateCode: 'B',
    predicateLabel: 'Baik',
    exemptComponents: [],
    missingComponents: [],
    descriptionDraft: '',
    descriptionApproved: 'Deskripsi resmi',
    teacherNote: '',
    status: 'finalized',
    teacherApprovedBy: 'u1',
    teacherApprovedByName: 'Guru PAI',
    teacherApprovedAtIso: '2026-12-01T00:00:00Z',
    finalizedBy: 'u1',
    finalizedByName: 'Guru PAI',
    finalizedAtIso: '2026-12-02T00:00:00Z',
    reopenReason: '',
    revisionNumber: 1,
    createdBy: 'u1',
    updatedBy: 'u1',
  };

  const snap = buildAcademicSnapshot({
    student: sampleStudent,
    semester: 'ganjil',
    gradebookFinalReport: official,
    learningObjectives: [sampleTp1, sampleTp2],
    assessments: sampleAssessments,
    scores: sampleScores,
  });

  assert.equal(snap.academicSource, 'gradebook_final');
  assert.equal(snap.academicFinalScore, 83);
  assert.equal(snap.academicPredicateCode, 'B');
});

test('buildMutabaahReportSnapshot strictly warns when data is insufficient and does NOT invent grades', () => {
  const snap = buildMutabaahReportSnapshot({
    student: sampleStudent,
    semester: 'ganjil',
    indicators: [sampleIndicator],
    records: [makeRecord('r1', 'PORTAL_ORANG_TUA', 'M')],
    homeReports: [],
    reflections: [],
    portfolioItems: [],
  });

  assert.equal(snap.mutabaahDataSufficient, false);
  assert.match(snap.mutabaahDataWarning, /terbatas|pengamatan tambahan/i);
  assert.equal(snap.mutabaahSklCategory, 'belum_ditetapkan');
  assert.match(snap.suggestedDescription, /\(1\) Informasi Orang Tua:/);
  assert.match(snap.suggestedDescription, /\(2\) Pengamatan Guru:/);
  assert.match(snap.suggestedDescription, /\(3\) Refleksi Peserta Didik:/);
});

test('buildMutabaahReportSnapshot separates home, school, reflection sources and includes teacher SKL', () => {
  const records: MutabaahRecord[] = [
    makeRecord('r1', 'PORTAL_ORANG_TUA', 'M'),
    makeRecord('r2', 'PORTAL_ORANG_TUA', 'M'),
    makeRecord('r3', 'KARTU_CETAK', 'B'),
    makeRecord('r4', 'guru_pai', 'M'),
    makeRecord('r5', 'guru_pai', 'M'),
    makeRecord('r6', 'guru_pai', 'B'),
  ];
  const reports: MutabaahHomeReport[] = [
    {
      id: 'hr-1',
      schoolId: 'sdn-3-genteng-wetan',
      academicYearId: 'ay-1',
      semester: 'ganjil',
      classId: 'cls-4a',
      className: 'Kelas 4A',
      grade: 4,
      phase: 'B',
      studentId: 'stu-1',
      studentName: 'Ahmad Fauzi',
      weekStart: '2026-10-05',
      weekEnd: '2026-10-11',
      channel: 'PORTAL_ORANG_TUA',
      status: 'terverifikasi',
      receivedDate: '',
      cardReference: '',
      summaryNotes: 'Semangat bangun subuh',
      clarificationNote: '',
      submittedAtIso: '2026-10-11T00:00:00Z',
      inputByUid: 'p1',
      inputByName: 'Wali',
      verifiedByUid: 'u1',
      verifiedByName: 'Guru PAI',
      verifiedAtIso: '2026-10-12T00:00:00Z',
      isLocked: true,
      recordCount: 3,
      mCount: 2,
      bCount: 1,
      belumCount: 0,
      emptyCount: 0,
      revisionCount: 1,
      lastChangeReason: '',
      createdBy: 'p1',
      updatedBy: 'u1',
    },
  ];
  const reflections: MutabaahReflection[] = [
    {
      id: 'ref-1',
      schoolId: 'sdn-3-genteng-wetan',
      academicYearId: 'ay-1',
      semester: 'ganjil',
      classId: 'cls-4a',
      className: 'Kelas 4A',
      grade: 4,
      phase: 'B',
      studentId: 'stu-1',
      studentName: 'Ahmad Fauzi',
      weekStart: '2026-10-05',
      weekEnd: '2026-10-11',
      date: '2026-10-11',
      goodHabit: 'Rajin berdoa sebelum belajar',
      needsImprovement: 'Bangun tepat waktu',
      nextWeekStep: 'Menyalakan alarm bersama ayah',
      source: 'guru_pai',
      status: 'diperiksa',
      teacherNote: '',
      verifiedByUid: 'u1',
      verifiedByName: 'Guru PAI',
      verifiedAtIso: '2026-10-12T00:00:00Z',
      revisionCount: 1,
      createdBy: 'u1',
      updatedBy: 'u1',
    },
  ];
  const skl: MutabaahSklAssessment = {
    id: 'skl-1',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    semester: 'ganjil',
    classId: 'cls-4a',
    className: 'Kelas 4A',
    grade: 4,
    phase: 'B',
    studentId: 'stu-1',
    studentName: 'Ahmad Fauzi',
    recommendedCategory: 'C',
    recommendationReason: 'Cukup konsisten',
    finalCategory: 'C',
    teacherRationale: 'Mulai konsisten mandiri',
    evidenceSummary: '',
    monitoredCount: 6,
    unmonitoredCount: 0,
    homeMonitoredCount: 3,
    schoolMonitoredCount: 3,
    reflectionCount: 1,
    verifiedReportCount: 1,
    status: 'ditetapkan',
    decidedByUid: 'u1',
    decidedByName: 'Guru PAI',
    decidedAtIso: '2026-12-01T00:00:00Z',
    revisionCount: 1,
    lastChangeReason: '',
    createdBy: 'u1',
    updatedBy: 'u1',
  };
  const portfolio: MutabaahPortfolioItem[] = [
    {
      id: 'pf-1',
      schoolId: 'sdn-3-genteng-wetan',
      academicYearId: 'ay-1',
      semester: 'ganjil',
      classId: 'cls-4a',
      className: 'Kelas 4A',
      grade: 4,
      phase: 'B',
      studentId: 'stu-1',
      studentName: 'Ahmad Fauzi',
      indicatorId: 'ind-1',
      indicatorLabel: 'Shalat Subuh',
      date: '2026-10-10',
      evidenceType: 'catatan_orang_tua',
      source: 'Rumah',
      title: 'Laporan Oktober',
      summary: 'Terverifikasi',
      evidenceUrl: '',
      creatorName: 'Guru PAI',
      verificationStatus: 'terverifikasi',
      verifiedByUid: 'u1',
      verifiedByName: 'Guru PAI',
      verifiedAtIso: '2026-10-12T00:00:00Z',
      isArchived: false,
      createdBy: 'u1',
      updatedBy: 'u1',
    },
  ];

  const snap = buildMutabaahReportSnapshot({
    student: sampleStudent,
    semester: 'ganjil',
    indicators: [sampleIndicator],
    records,
    homeReports: reports,
    reflections,
    portfolioItems: portfolio,
    sklAssessment: skl,
  });

  assert.equal(snap.mutabaahDataSufficient, true);
  assert.equal(snap.mutabaahHomeCount, 3);
  assert.equal(snap.mutabaahSchoolCount, 3);
  assert.equal(snap.mutabaahVerifiedReportCount, 1);
  assert.equal(snap.mutabaahReflectionCount, 1);
  assert.equal(snap.mutabaahPortfolioCount, 1);
  assert.equal(snap.mutabaahSklCategory, 'C');
  assert.match(snap.mutabaahHomeInfoText, /Semangat bangun subuh/);
  assert.match(snap.mutabaahReflectionText, /Rajin berdoa sebelum belajar/);
  assert.match(snap.suggestedDescription, /C — Cakap/);
});

test('validateReportStatusTransition blocks auto-publish without approval and requires reasons', () => {
  // Cannot publish from belum_dibuat, draf, or menunggu_pemeriksaan
  assert.equal(
    validateReportStatusTransition({ from: 'belum_dibuat', to: 'diterbitkan' }).allowed,
    false
  );
  assert.equal(
    validateReportStatusTransition({ from: 'draf', to: 'diterbitkan' }).allowed,
    false
  );
  assert.equal(
    validateReportStatusTransition({ from: 'menunggu_pemeriksaan', to: 'diterbitkan' }).allowed,
    false
  );
  // Can publish once approved
  assert.equal(
    validateReportStatusTransition({ from: 'disetujui', to: 'diterbitkan' }).allowed,
    true
  );
  // Approving requires descriptions >= 10 chars
  assert.equal(
    validateReportStatusTransition({
      from: 'draf',
      to: 'disetujui',
      academicDescriptionFinal: 'Pendek',
      mutabaahDescriptionFinal: 'Deskripsi Mutabaah cukup panjang',
    }).allowed,
    false
  );
  // Cancelling approval requires reason
  assert.equal(
    validateReportStatusTransition({ from: 'disetujui', to: 'direvisi', reason: '' }).allowed,
    false
  );
  assert.equal(
    validateReportStatusTransition({ from: 'disetujui', to: 'direvisi', reason: 'Perlu cek ulang TP' }).allowed,
    true
  );
  // Revising published report requires reason
  assert.equal(
    validateReportStatusTransition({ from: 'diterbitkan', to: 'direvisi', reason: 'a' }).allowed,
    false
  );
  assert.equal(
    validateReportStatusTransition({ from: 'diterbitkan', to: 'direvisi', reason: 'Koreksi salah ketik' }).allowed,
    true
  );
});

test('isReportVisibleToParent allows ONLY published reports of actively linked child & family', () => {
  assert.equal(
    isReportVisibleToParent(
      { status: 'diterbitkan', studentId: 'stu-1', publishedFamilyId: 'fam-1' },
      'fam-1',
      ['stu-1']
    ),
    true
  );
  // Draft/approved hidden
  assert.equal(
    isReportVisibleToParent(
      { status: 'disetujui', studentId: 'stu-1', publishedFamilyId: 'fam-1' },
      'fam-1',
      ['stu-1']
    ),
    false
  );
  // Other family blocked
  assert.equal(
    isReportVisibleToParent(
      { status: 'diterbitkan', studentId: 'stu-1', publishedFamilyId: 'fam-2' },
      'fam-1',
      ['stu-1']
    ),
    false
  );
  // Unlinked child blocked
  assert.equal(
    isReportVisibleToParent(
      { status: 'diterbitkan', studentId: 'stu-9', publishedFamilyId: 'fam-1' },
      'fam-1',
      ['stu-1']
    ),
    false
  );
});
