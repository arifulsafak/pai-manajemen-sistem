import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PUBLISH_ALLOWED_METADATA_KEYS,
  buildAcademicSnapshot,
  buildMutabaahReportSnapshot,
  buildPublishMetadataPatch,
  buildTahfidzReportSnapshot,
  extractLockedReportSnapshots,
  getReportCompletenessWarnings,
  isReportVisibleToParent,
  makeIntegratedReportId,
  validateApprovedSnapshotForPublish,
  validateReportStatusTransition,
} from './integratedReportUtils';
import { canEditGradebookRecords } from './attitudeDisciplineUtils';
import { BOOTSTRAP_ADMIN_EMAIL } from './constants';
import type {
  Assessment,
  GradebookFinalReport,
  IntegratedReport,
  LearningObjective,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahPortfolioItem,
  MutabaahRecord,
  MutabaahReflection,
  MutabaahSklAssessment,
  Score,
  Student,
  TahfidzRecord,
  TahfidzTarget,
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
  // Multi-child family: both linked children allowed when publishedFamilyId matches
  assert.equal(
    isReportVisibleToParent(
      { status: 'diterbitkan', studentId: 'stu-2', publishedFamilyId: 'fam-1' },
      'fam-1',
      ['stu-1', 'stu-2']
    ),
    true
  );
  // Unlinked sibling inside same family blocked
  assert.equal(
    isReportVisibleToParent(
      { status: 'diterbitkan', studentId: 'stu-3', publishedFamilyId: 'fam-1' },
      'fam-1',
      ['stu-1', 'stu-2']
    ),
    false
  );
});

function makeTahfidzRecord(overrides: Partial<TahfidzRecord>): TahfidzRecord {
  return {
    id: overrides.id || 'thf-1',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    studentId: 'stu-1',
    studentName: 'Ahmad Fauzi',
    classId: 'cls-4a',
    className: 'Kelas 4A',
    grade: 4,
    phase: 'B',
    semester: 'ganjil',
    date: '2026-10-10',
    entryType: 'setoran',
    surahNumber: 112,
    surahName: 'Al-Ikhlas',
    startVerse: 1,
    endVerse: 4,
    verseCount: 4,
    fluencyScore: 90,
    accuracyScore: 88,
    tajwidScore: 86,
    makhrajScore: 88,
    adabScore: 92,
    averageScore: 88.8,
    predicate: 'jayyid_jiddan',
    status: 'lulus',
    notes: 'Bacaan tenang dan jelas',
    examinerName: 'Guru PAI',
    createdBy: 'u1',
    updatedBy: 'u1',
    ...overrides,
  };
}

const sampleTahfidzTarget: TahfidzTarget = {
  id: 'tgt-1',
  schoolId: 'sdn-3-genteng-wetan',
  academicYearId: 'ay-1',
  scope: 'class',
  classId: 'cls-4a',
  className: 'Kelas 4A',
  grade: 4,
  phase: 'B',
  semester: 'ganjil',
  surahNumber: 112,
  surahName: 'Al-Ikhlas',
  startVerse: 1,
  endVerse: 4,
  verseCount: 4,
  isActive: true,
  createdBy: 'u1',
  updatedBy: 'u1',
};

test('buildTahfidzReportSnapshot handles missing records honestly without fabricating praise', () => {
  const snap = buildTahfidzReportSnapshot({
    student: sampleStudent,
    semester: 'ganjil',
    records: [],
    targets: [sampleTahfidzTarget],
  });

  assert.equal(snap.tahfidzDataAvailable, false);
  assert.equal(snap.tahfidzVerifiedVerseCount, 0);
  assert.equal(snap.tahfidzCompletedSurahCount, 0);
  assert.equal(snap.tahfidzAverageScore, null);
  assert.match(snap.suggestedNotes, /Belum tersedia data/i);
  assert.equal(snap.labelingWarnings.length, 0);
});

test('buildTahfidzReportSnapshot strictly separates verified verses, completed surah vs partial, setoran vs murajaah, and repeat attempts', () => {
  const records: TahfidzRecord[] = [
    // Al-Ikhlas 1-4 lulus -> 4 verified unique verses, 1 completed surah
    makeTahfidzRecord({ id: 't1', surahNumber: 112, startVerse: 1, endVerse: 4, verseCount: 4, status: 'lulus', entryType: 'setoran' }),
    // Repeated lulus setoran of Al-Ikhlas 1-4 -> MUST NOT double count verses
    makeTahfidzRecord({ id: 't2', surahNumber: 112, startVerse: 1, endVerse: 4, verseCount: 4, status: 'lulus', entryType: 'setoran', date: '2026-10-12' }),
    // Partial Al-Fatihah 1-3 lulus -> 3 verified verses, NOT a completed surah (needs 1-7)
    makeTahfidzRecord({ id: 't3', surahNumber: 1, surahName: 'Al-Fatihah', startVerse: 1, endVerse: 3, verseCount: 3, status: 'lulus', entryType: 'setoran', date: '2026-10-15' }),
    // Unverified (ulang) An-Nas 1-6 -> MUST NOT count as verified verse or completed surah
    makeTahfidzRecord({ id: 't4', surahNumber: 114, surahName: 'An-Nas', startVerse: 1, endVerse: 6, verseCount: 6, status: 'ulang', averageScore: 60, entryType: 'setoran', date: '2026-10-18' }),
    // Murajaah of Al-Falaq 1-5 -> MUST NOT count as new verified verses or completed surah
    makeTahfidzRecord({ id: 't5', surahNumber: 113, surahName: 'Al-Falaq', startVerse: 1, endVerse: 5, verseCount: 5, status: 'lulus', entryType: 'murajaah', date: '2026-10-20' }),
    // Other student record -> MUST be excluded
    makeTahfidzRecord({ id: 't6', studentId: 'stu-other', surahNumber: 114, startVerse: 1, endVerse: 6, verseCount: 6, status: 'lulus', entryType: 'setoran' }),
    // Other semester record -> MUST be excluded
    makeTahfidzRecord({ id: 't7', semester: 'genap', surahNumber: 113, startVerse: 1, endVerse: 5, verseCount: 5, status: 'lulus', entryType: 'setoran' }),
  ];

  const snap = buildTahfidzReportSnapshot({
    student: sampleStudent,
    semester: 'ganjil',
    records,
    targets: [sampleTahfidzTarget],
  });

  assert.equal(snap.tahfidzDataAvailable, true);
  assert.equal(snap.tahfidzVerifiedVerseCount, 7); // 4 (Al-Ikhlas) + 3 (Al-Fatihah 1-3)
  assert.equal(snap.tahfidzCompletedSurahCount, 1);
  assert.deepEqual(snap.tahfidzCompletedSurahLabels, ['Al-Ikhlas']);
  assert.equal(snap.tahfidzNewSetoranCount, 4); // t1, t2, t3, t4
  assert.equal(snap.tahfidzMurajaahCount, 1); // t5
  assert.equal(snap.tahfidzRepeatCount, 1); // t4
  assert.equal(snap.tahfidzTargetVerseCount, 4);
  assert.equal(snap.tahfidzTargetCoveredCount, 4);
  assert.equal(snap.labelingWarnings.length, 0);
  assert.match(snap.suggestedNotes, /7 ayat/);
  assert.match(snap.suggestedNotes, /Al-Ikhlas/);
  assert.match(snap.suggestedNotes, /1 catatan yang belum lulus/);
  assert.match(snap.suggestedRecommendation, /mengulang perlahan/i);
});

test('getReportCompletenessWarnings flags missing Academic, Mutabaah, Tahfidz, and load errors', () => {
  const academic = buildAcademicSnapshot({
    student: sampleStudent,
    semester: 'ganjil',
    learningObjectives: [],
    assessments: [],
    scores: [],
  });
  const mutabaah = buildMutabaahReportSnapshot({
    student: sampleStudent,
    semester: 'ganjil',
    indicators: [],
    records: [],
    homeReports: [],
    reflections: [],
    portfolioItems: [],
  });
  const tahfidz = buildTahfidzReportSnapshot({
    student: sampleStudent,
    semester: 'ganjil',
    records: [],
    targets: [],
  });

  const missingWarnings = getReportCompletenessWarnings({ academic, mutabaah, tahfidz });
  assert.equal(missingWarnings.length, 3);
  assert.match(missingWarnings[0], /Akademik/i);
  assert.match(missingWarnings[1], /Mutaba'ah/i);
  assert.match(missingWarnings[2], /Tahfidz.*belum ada/i);

  const loadErrWarnings = getReportCompletenessWarnings({
    academic,
    mutabaah,
    tahfidz,
    tahfidzLoadError: true,
  });
  assert.match(loadErrWarnings[2], /gagal dimuat/i);
});

// ------------------------------------------------------------------
// Stage 5.1 Tests: Snapshot Locking, Publish Metadata-Only, & RBAC
// ------------------------------------------------------------------
function makeApprovedReport(overrides: Partial<IntegratedReport> = {}): IntegratedReport {
  return {
    id: 'ir-ay-1-ganjil-stu-1',
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    semester: 'ganjil',
    classId: 'cls-4a',
    className: 'Kelas 4A',
    grade: 4,
    phase: 'B',
    studentId: 'stu-1',
    studentName: 'Ahmad Fauzi',
    nis: '1001',
    nisn: '0011223344',
    status: 'disetujui',
    versionNumber: 1,
    publishedFamilyId: 'fam-1',
    academicSource: 'sumatif_live',
    academicFinalScore: 80,
    academicPredicateCode: 'B',
    academicPredicateLabel: 'Baik',
    academicKktpThreshold: 75,
    academicMasteredTps: ['TP 4.1 (Al-Qur\'an) — Membaca Q.S. Al-Hujurat [skor 90]'],
    academicStrengtheningTps: ['TP 4.2 (Fiqih) — Praktik wudu [skor 70]'],
    academicEvidenceSummary: 'Snapshot A: 2 asesmen sumatif.',
    academicDescriptionDraft: 'Draf akademik snapshot A yang valid dan cukup panjang.',
    academicDescriptionFinal: 'Deskripsi akademik final snapshot A yang telah disetujui guru.',
    academicFollowUp: 'Latihan terarah wudu.',
    mutabaahDataSufficient: true,
    mutabaahDataWarning: '',
    mutabaahSklCategory: 'C',
    mutabaahSklLabel: 'C — Cakap',
    mutabaahHomeCount: 3,
    mutabaahSchoolCount: 3,
    mutabaahReflectionCount: 1,
    mutabaahVerifiedReportCount: 1,
    mutabaahPortfolioCount: 1,
    mutabaahAspectsSummary: 'Shalat Subuh: 4 M, 2 B, 0 –',
    mutabaahHomeInfoText: 'Snapshot A informasi rumah.',
    mutabaahSchoolObsText: 'Snapshot A pengamatan guru.',
    mutabaahReflectionText: 'Snapshot A refleksi siswa.',
    mutabaahDescriptionDraft: 'Draf mutabaah snapshot A yang valid.',
    mutabaahDescriptionFinal: 'Deskripsi mutabaah final snapshot A yang telah disetujui guru.',
    mutabaahStrengtheningAreas: 'Konsistensi shalat subuh.',
    mutabaahCoachingRecommendation: 'Apresiasi pembiasaan baik di rumah.',
    tahfidzDataAvailable: true,
    tahfidzVerifiedVerseCount: 4,
    tahfidzCompletedSurahCount: 1,
    tahfidzCompletedSurahLabels: ['Al-Ikhlas'],
    tahfidzNewSetoranCount: 1,
    tahfidzMurajaahCount: 1,
    tahfidzRepeatCount: 0,
    tahfidzTargetVerseCount: 4,
    tahfidzTargetCoveredCount: 4,
    tahfidzAverageScore: 88.8,
    tahfidzQualitySummary: 'Snapshot A kualitas bacaan tahfidz.',
    tahfidzNotesDraft: 'Draf catatan tahfidz snapshot A.',
    tahfidzNotesFinal: 'Catatan tahfidz final snapshot A yang telah disetujui.',
    tahfidzRecommendation: 'Pertahankan murajaah rutin.',
    createdByName: 'Guru PAI',
    approvedBy: 'guru-uid-1',
    approvedByName: 'Guru PAI',
    approvedAtIso: '2026-12-01T08:00:00.000Z',
    publishedBy: '',
    publishedByName: '',
    publishedAtIso: '',
    lastChangeReason: 'Disetujui guru',
    createdBy: 'guru-uid-1',
    updatedBy: 'guru-uid-1',
    ...overrides,
  };
}

test('Stage 5.1: publish metadata patch touches ONLY allowed metadata keys and preserves approved snapshot A despite source mutations B', () => {
  const approvedSnapshotA = makeApprovedReport();
  const validation = validateApprovedSnapshotForPublish(approvedSnapshotA);
  assert.equal(validation.valid, true);

  // Simulate source data mutating to B after approval (never passed into publish!)
  const patch = buildPublishMetadataPatch({
    publishedBy: 'guru-uid-1',
    publishedByName: 'Guru PAI',
    publishedAtIso: '2026-12-05T10:00:00.000Z',
    lastChangeReason: 'Menerbitkan rapor resmi',
    updatedBy: 'guru-uid-1',
  });

  const allowedNonTimestamp = PUBLISH_ALLOWED_METADATA_KEYS.filter((k) => k !== 'updatedAt');
  assert.deepEqual(Object.keys(patch).sort(), [...allowedNonTimestamp].sort());

  // Apply metadata-only patch over approved snapshot A
  const published: IntegratedReport = { ...approvedSnapshotA, ...patch };
  assert.equal(published.status, 'diterbitkan');
  assert.equal(published.publishedBy, 'guru-uid-1');
  assert.equal(published.publishedAtIso, '2026-12-05T10:00:00.000Z');

  // Verify ALL Academic, Mutaba'ah, and Tahfidz snapshot fields remain byte-for-byte identical
  assert.equal(published.academicFinalScore, approvedSnapshotA.academicFinalScore);
  assert.equal(published.academicDescriptionFinal, approvedSnapshotA.academicDescriptionFinal);
  assert.deepEqual(published.academicMasteredTps, approvedSnapshotA.academicMasteredTps);
  assert.deepEqual(published.academicStrengtheningTps, approvedSnapshotA.academicStrengtheningTps);
  assert.equal(published.mutabaahSklCategory, approvedSnapshotA.mutabaahSklCategory);
  assert.equal(published.mutabaahHomeCount, approvedSnapshotA.mutabaahHomeCount);
  assert.equal(published.mutabaahDescriptionFinal, approvedSnapshotA.mutabaahDescriptionFinal);
  assert.equal(published.tahfidzVerifiedVerseCount, approvedSnapshotA.tahfidzVerifiedVerseCount);
  assert.deepEqual(
    published.tahfidzCompletedSurahLabels,
    approvedSnapshotA.tahfidzCompletedSurahLabels
  );
  assert.equal(published.tahfidzNotesFinal, approvedSnapshotA.tahfidzNotesFinal);
  assert.equal(published.versionNumber, 1);
  assert.equal(published.approvedBy, 'guru-uid-1');
  assert.equal(published.approvedAtIso, '2026-12-01T08:00:00.000Z');
});

test('Stage 5.1: validateApprovedSnapshotForPublish blocks invalid approved snapshots and accepts valid legacy reports', () => {
  assert.equal(validateApprovedSnapshotForPublish(null).valid, false);
  assert.equal(validateApprovedSnapshotForPublish(makeApprovedReport({ status: 'draf' })).valid, false);
  assert.equal(
    validateApprovedSnapshotForPublish(makeApprovedReport({ academicFinalScore: 105 })).valid,
    false
  );
  assert.equal(
    validateApprovedSnapshotForPublish(makeApprovedReport({ academicDescriptionFinal: 'Pendek' }))
      .valid,
    false
  );
  assert.equal(
    validateApprovedSnapshotForPublish(makeApprovedReport({ mutabaahDescriptionFinal: 'Pendek' }))
      .valid,
    false
  );
  assert.equal(
    validateApprovedSnapshotForPublish(makeApprovedReport({ mutabaahHomeCount: -1 })).valid,
    false
  );
  assert.equal(
    validateApprovedSnapshotForPublish(makeApprovedReport({ tahfidzVerifiedVerseCount: -3 })).valid,
    false
  );
  assert.equal(
    validateApprovedSnapshotForPublish(makeApprovedReport({ tahfidzAverageScore: 150 })).valid,
    false
  );

  // Legacy report WITHOUT Tahfidz fields MUST remain valid for publishing
  const legacyReport = makeApprovedReport({
    tahfidzDataAvailable: undefined,
    tahfidzVerifiedVerseCount: undefined,
    tahfidzCompletedSurahCount: undefined,
    tahfidzCompletedSurahLabels: undefined,
    tahfidzNewSetoranCount: undefined,
    tahfidzMurajaahCount: undefined,
    tahfidzRepeatCount: undefined,
    tahfidzTargetVerseCount: undefined,
    tahfidzTargetCoveredCount: undefined,
    tahfidzAverageScore: undefined,
    tahfidzQualitySummary: undefined,
    tahfidzNotesDraft: undefined,
    tahfidzNotesFinal: undefined,
    tahfidzRecommendation: undefined,
  });
  assert.equal(validateApprovedSnapshotForPublish(legacyReport).valid, true);
});

test('Stage 5.1: extractLockedReportSnapshots freezes Bagian A, B, and C and preserves legacy compatibility', () => {
  const approved = makeApprovedReport();
  const locked = extractLockedReportSnapshots(approved);
  assert.equal(locked.academic.isFrozen, true);
  assert.equal(locked.mutabaah.isFrozen, true);
  assert.equal(locked.tahfidz.isFrozen, true);
  assert.equal(locked.academic.academicFinalScore, 80);
  assert.equal(locked.mutabaah.mutabaahHomeCount, 3);
  assert.equal(locked.tahfidz.hasSnapshot, true);
  assert.equal(locked.tahfidz.verifiedVerses, 4);

  // Mutating returned arrays must not mutate source snapshot
  locked.academic.academicMasteredTps.push('MUTATED');
  assert.equal(approved.academicMasteredTps.length, 1);

  const legacy = makeApprovedReport({
    tahfidzDataAvailable: undefined,
    tahfidzVerifiedVerseCount: undefined,
    tahfidzCompletedSurahCount: undefined,
    tahfidzCompletedSurahLabels: undefined,
  });
  const legacyLocked = extractLockedReportSnapshots(legacy);
  assert.equal(legacyLocked.tahfidz.hasSnapshot, false);
  assert.equal(legacyLocked.tahfidz.available, false);
  assert.equal(legacyLocked.tahfidz.verifiedVerses, 0);
  assert.deepEqual(legacyLocked.tahfidz.completedSurahLabels, []);
});

test('Stage 5.1: RBAC matrix matches isSchoolTeacher — secondary admin denied, teacher and bootstrapped admin allowed', () => {
  const schoolId = 'sdn-3-genteng-wetan';

  // Active teacher same school -> ALLOWED
  assert.equal(
    canEditGradebookRecords({
      email: 'guru@sdn3.sch.id',
      role: 'guru',
      isActive: true,
      userSchoolId: schoolId,
      targetSchoolId: schoolId,
    }),
    true
  );

  // Secondary non-bootstrapped admin same school -> DENIED
  assert.equal(
    canEditGradebookRecords({
      email: 'admin.sekunder@sdn3.sch.id',
      role: 'admin',
      isActive: true,
      userSchoolId: schoolId,
      targetSchoolId: schoolId,
    }),
    false
  );

  // Bootstrapped primary admin -> ALLOWED
  assert.equal(
    canEditGradebookRecords({
      email: BOOTSTRAP_ADMIN_EMAIL,
      role: 'admin',
      isActive: true,
      userSchoolId: schoolId,
      targetSchoolId: schoolId,
    }),
    true
  );

  // Inactive teacher -> DENIED
  assert.equal(
    canEditGradebookRecords({
      email: 'guru@sdn3.sch.id',
      role: 'guru',
      isActive: false,
      userSchoolId: schoolId,
      targetSchoolId: schoolId,
    }),
    false
  );

  // Teacher from another school -> DENIED
  assert.equal(
    canEditGradebookRecords({
      email: 'guru@lain.sch.id',
      role: 'guru',
      isActive: true,
      userSchoolId: 'sekolah-lain',
      targetSchoolId: schoolId,
    }),
    false
  );

  // Parent / non-staff account (no staff role) -> DENIED
  assert.equal(
    canEditGradebookRecords({
      email: 'wali@example.com',
      role: null,
      isActive: true,
      userSchoolId: schoolId,
      targetSchoolId: schoolId,
    }),
    false
  );
});

