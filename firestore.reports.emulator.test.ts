import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

/**
 * TAHAP 5.1A — Firebase Firestore Rules Emulator Security Tests
 *
 * Strictly isolated against `demo-pai-rules-test` using synthetic identities only.
 * NEVER touches production project, production accounts, or production data.
 *
 * Run locally (requires Java 17+ / 21+ and Firebase CLI):
 *   npx firebase emulators:exec --config firebase.emulator.json --only firestore --project demo-pai-rules-test "npx tsx --test firestore.reports.emulator.test.ts"
 */

const PROJECT_ID = 'demo-pai-rules-test';
const RULES_PATH = path.resolve('firestore.rules');
const RULES_TEXT = fs.readFileSync(RULES_PATH, 'utf8');

// Dynamically read the literal email checked by isBootstrappedAdmin() in firestore.rules
// so the test evaluates the exact deployed branch without hardcoding a personal email.
const bootstrapEmailMatch = RULES_TEXT.match(
  /function\s+isBootstrappedAdmin\(\)\s*\{[\s\S]*?request\.auth\.token\.email\s*==\s*'([^']+)'/
);
if (!bootstrapEmailMatch) {
  throw new Error('Could not locate isBootstrappedAdmin() email condition in firestore.rules');
}
const BOOTSTRAP_ADMIN_EMAIL = bootstrapEmailMatch[1];

const SCHOOL_A = 'school-a-synth';
const SCHOOL_B = 'school-b-synth';
const AY_ID = 'ay-2026-synth';
const FAMILY_A = 'fam-a-synth';
const FAMILY_B = 'fam-b-synth';
const STUDENT_A = 'stu-a-synth';
const STUDENT_A2_UNLINKED = 'stu-a2-unlinked';
const STUDENT_B = 'stu-b-synth';

const UID_TEACHER_A = 'uid-teacher-a';
const UID_ADMIN_SEC_A = 'uid-admin-sec-a';
const UID_ADMIN_BOOT = 'uid-admin-bootstrap';
const UID_PARENT_A = 'uid-parent-a';
const UID_TEACHER_B = 'uid-teacher-b';
const UID_TEACHER_INACTIVE = 'uid-teacher-inactive';

function baseTimestamp() {
  return Timestamp.fromDate(new Date('2026-12-01T08:00:00.000Z'));
}

function makeReportDoc(overrides: Record<string, unknown> = {}) {
  const ts = baseTimestamp();
  return {
    schoolId: SCHOOL_A,
    academicYearId: AY_ID,
    semester: 'ganjil',
    classId: 'cls-4a',
    className: 'Kelas 4A',
    grade: 4,
    phase: 'B',
    studentId: STUDENT_A,
    studentName: 'Peserta Didik Uji A',
    nis: '1001',
    nisn: '0011223344',
    status: 'draf',
    versionNumber: 1,
    publishedFamilyId: FAMILY_A,
    academicSource: 'sumatif_live',
    academicFinalScore: 82,
    academicPredicateCode: 'B',
    academicPredicateLabel: 'Baik',
    academicKktpThreshold: 75,
    academicMasteredTps: ['TP 4.1 — Membaca tartil [skor 88]'],
    academicStrengtheningTps: ['TP 4.2 — Praktik wudu [skor 72]'],
    academicEvidenceSummary: 'Ringkasan bukti asesmen sumatif uji.',
    academicDescriptionDraft: 'Draf capaian akademik peserta didik uji yang valid.',
    academicDescriptionFinal: 'Deskripsi capaian akademik akhir peserta didik uji.',
    academicFollowUp: 'Latihan terarah bersama guru.',
    mutabaahDataSufficient: true,
    mutabaahDataWarning: '',
    mutabaahSklCategory: 'C',
    mutabaahSklLabel: 'C — Cakap',
    mutabaahHomeCount: 4,
    mutabaahSchoolCount: 3,
    mutabaahReflectionCount: 1,
    mutabaahVerifiedReportCount: 1,
    mutabaahPortfolioCount: 1,
    mutabaahAspectsSummary: 'Shalat Subuh: 4 M, 2 B, 0 –',
    mutabaahHomeInfoText: 'Ringkasan laporan rumah uji.',
    mutabaahSchoolObsText: 'Ringkasan pengamatan sekolah uji.',
    mutabaahReflectionText: 'Ringkasan refleksi siswa uji.',
    mutabaahDescriptionDraft: 'Draf perkembangan Mutabaah peserta didik uji.',
    mutabaahDescriptionFinal: 'Deskripsi perkembangan Mutabaah akhir peserta didik uji.',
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
    tahfidzAverageScore: 88.5,
    tahfidzQualitySummary: 'Kualitas bacaan uji baik.',
    tahfidzNotesDraft: 'Draf catatan tahfidz uji.',
    tahfidzNotesFinal: 'Catatan tahfidz akhir uji.',
    tahfidzRecommendation: 'Jaga murajaah rutin di rumah.',
    createdByName: 'Guru PAI Uji',
    approvedBy: '',
    approvedByName: '',
    approvedAtIso: '',
    publishedBy: '',
    publishedByName: '',
    publishedAtIso: '',
    lastChangeReason: 'Pembuatan draf uji',
    createdBy: UID_TEACHER_A,
    updatedBy: UID_TEACHER_A,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeVersionDoc(actorUid: string, overrides: Record<string, unknown> = {}) {
  return {
    schoolId: SCHOOL_A,
    academicYearId: AY_ID,
    semester: 'ganjil',
    classId: 'cls-4a',
    studentId: STUDENT_A,
    studentName: 'Peserta Didik Uji A',
    reportId: 'rep-approved-a',
    versionNumber: 1,
    statusAtVersion: 'draf',
    academicFinalScore: 82,
    academicDescriptionFinal: 'Deskripsi capaian akademik akhir peserta didik uji.',
    academicFollowUp: 'Latihan terarah bersama guru.',
    mutabaahSklCategory: 'C',
    mutabaahDescriptionFinal: 'Deskripsi perkembangan Mutabaah akhir peserta didik uji.',
    mutabaahStrengtheningAreas: 'Konsistensi shalat subuh.',
    mutabaahCoachingRecommendation: 'Apresiasi pembiasaan baik di rumah.',
    tahfidzVerifiedVerseCount: 4,
    tahfidzCompletedSurahCount: 1,
    tahfidzNotesFinal: 'Catatan tahfidz akhir uji.',
    tahfidzRecommendation: 'Jaga murajaah rutin di rumah.',
    changeReason: 'Versi uji',
    actorUid,
    actorName: 'Aktor Uji',
    createdAt: serverTimestamp(),
    ...overrides,
  };
}

function makeApprovalDoc(actorUid: string, actorRole: 'guru' | 'admin', overrides: Record<string, unknown> = {}) {
  return {
    schoolId: SCHOOL_A,
    academicYearId: AY_ID,
    semester: 'ganjil',
    classId: 'cls-4a',
    studentId: STUDENT_A,
    studentName: 'Peserta Didik Uji A',
    reportId: 'rep-approved-a',
    versionNumber: 1,
    action: 'buat_draf',
    fromStatus: 'belum_dibuat',
    toStatus: 'draf',
    reason: 'Log uji',
    actorUid,
    actorName: 'Aktor Uji',
    actorRole,
    createdAt: serverTimestamp(),
    ...overrides,
  };
}

let testEnv: RulesTestEnvironment;

function ctxTeacherA() {
  return testEnv
    .authenticatedContext(UID_TEACHER_A, { email: 'teacher-a@example.test', email_verified: true })
    .firestore();
}
function ctxAdminSecA() {
  return testEnv
    .authenticatedContext(UID_ADMIN_SEC_A, { email: 'admin-sec-a@example.test', email_verified: true })
    .firestore();
}
function ctxAdminBoot() {
  return testEnv
    .authenticatedContext(UID_ADMIN_BOOT, { email: BOOTSTRAP_ADMIN_EMAIL, email_verified: true })
    .firestore();
}
function ctxParentA() {
  return testEnv
    .authenticatedContext(UID_PARENT_A, { email: 'parent-a@example.test', email_verified: true })
    .firestore();
}
function ctxTeacherB() {
  return testEnv
    .authenticatedContext(UID_TEACHER_B, { email: 'teacher-b@example.test', email_verified: true })
    .firestore();
}
function ctxTeacherInactive() {
  return testEnv
    .authenticatedContext(UID_TEACHER_INACTIVE, {
      email: 'teacher-inactive@example.test',
      email_verified: true,
    })
    .firestore();
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: RULES_TEXT,
    },
  });
});

after(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const ts = baseTimestamp();

    // Seed schools
    await setDoc(doc(db, 'schools', SCHOOL_A), { schoolId: SCHOOL_A, name: 'Sekolah Uji A' });
    await setDoc(doc(db, 'schools', SCHOOL_B), { schoolId: SCHOOL_B, name: 'Sekolah Uji B' });

    // Seed synthetic userProfiles
    await setDoc(doc(db, 'userProfiles', UID_TEACHER_A), {
      uid: UID_TEACHER_A,
      email: 'teacher-a@example.test',
      displayName: 'Guru PAI A',
      role: 'guru',
      schoolId: SCHOOL_A,
      isActive: true,
      createdAt: ts,
      updatedAt: ts,
    });
    await setDoc(doc(db, 'userProfiles', UID_ADMIN_SEC_A), {
      uid: UID_ADMIN_SEC_A,
      email: 'admin-sec-a@example.test',
      displayName: 'Admin Sekunder A',
      role: 'admin',
      schoolId: SCHOOL_A,
      isActive: true,
      createdAt: ts,
      updatedAt: ts,
    });
    await setDoc(doc(db, 'userProfiles', UID_TEACHER_B), {
      uid: UID_TEACHER_B,
      email: 'teacher-b@example.test',
      displayName: 'Guru PAI B',
      role: 'guru',
      schoolId: SCHOOL_B,
      isActive: true,
      createdAt: ts,
      updatedAt: ts,
    });
    await setDoc(doc(db, 'userProfiles', UID_TEACHER_INACTIVE), {
      uid: UID_TEACHER_INACTIVE,
      email: 'teacher-inactive@example.test',
      displayName: 'Guru Nonaktif A',
      role: 'guru',
      schoolId: SCHOOL_A,
      isActive: false,
      createdAt: ts,
      updatedAt: ts,
    });

    // Seed synthetic familyAccounts (only FAMILY_A links UID_PARENT_A -> STUDENT_A)
    await setDoc(doc(db, `schools/${SCHOOL_A}/familyAccounts`, FAMILY_A), {
      schoolId: SCHOOL_A,
      familyCode: 'FAM-A',
      guardianName: 'Wali Uji A',
      linkedStudentIds: [STUDENT_A],
      linkedAuthUid: UID_PARENT_A,
      linkedGoogleEmail: 'parent-a@example.test',
      isActive: true,
    });
    await setDoc(doc(db, `schools/${SCHOOL_A}/familyAccounts`, FAMILY_B), {
      schoolId: SCHOOL_A,
      familyCode: 'FAM-B',
      guardianName: 'Wali Uji B',
      linkedStudentIds: [STUDENT_B],
      linkedAuthUid: 'uid-parent-b',
      linkedGoogleEmail: 'parent-b@example.test',
      isActive: true,
    });

    // Seed reports across states
    await setDoc(
      doc(db, `schools/${SCHOOL_A}/reports`, 'rep-draft-a'),
      makeReportDoc({ status: 'draf', versionNumber: 1 })
    );
    await setDoc(
      doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-a'),
      makeReportDoc({
        status: 'disetujui',
        versionNumber: 1,
        approvedBy: UID_TEACHER_A,
        approvedByName: 'Guru PAI A',
        approvedAtIso: '2026-12-02T08:00:00.000Z',
      })
    );
    const legacyReportDoc = Object.fromEntries(
      Object.entries(
        makeReportDoc({
          status: 'disetujui',
          versionNumber: 1,
          approvedBy: UID_TEACHER_A,
          approvedByName: 'Guru PAI A',
          approvedAtIso: '2026-12-02T08:00:00.000Z',
        })
      ).filter(([key]) => !key.startsWith('tahfidz'))
    );
    await setDoc(
      doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-legacy-a'),
      legacyReportDoc
    );
    await setDoc(
      doc(db, `schools/${SCHOOL_A}/reports`, 'rep-published-a'),
      makeReportDoc({
        status: 'diterbitkan',
        versionNumber: 1,
        approvedBy: UID_TEACHER_A,
        approvedByName: 'Guru PAI A',
        approvedAtIso: '2026-12-02T08:00:00.000Z',
        publishedBy: UID_TEACHER_A,
        publishedByName: 'Guru PAI A',
        publishedAtIso: '2026-12-03T08:00:00.000Z',
      })
    );
    await setDoc(
      doc(db, `schools/${SCHOOL_A}/reports`, 'rep-published-fam-b'),
      makeReportDoc({
        studentId: STUDENT_B,
        publishedFamilyId: FAMILY_B,
        status: 'diterbitkan',
        versionNumber: 1,
        approvedBy: UID_TEACHER_A,
        approvedAtIso: '2026-12-02T08:00:00.000Z',
        publishedBy: UID_TEACHER_A,
        publishedAtIso: '2026-12-03T08:00:00.000Z',
      })
    );
    await setDoc(
      doc(db, `schools/${SCHOOL_A}/reports`, 'rep-published-unlinked-stu'),
      makeReportDoc({
        studentId: STUDENT_A2_UNLINKED,
        publishedFamilyId: FAMILY_A,
        status: 'diterbitkan',
        versionNumber: 1,
        approvedBy: UID_TEACHER_A,
        approvedAtIso: '2026-12-02T08:00:00.000Z',
        publishedBy: UID_TEACHER_A,
        publishedAtIso: '2026-12-03T08:00:00.000Z',
      })
    );
    await setDoc(
      doc(db, `schools/${SCHOOL_B}/reports`, 'rep-school-b'),
      makeReportDoc({
        schoolId: SCHOOL_B,
        studentId: 'stu-other-school',
        publishedFamilyId: 'fam-other-school',
        status: 'diterbitkan',
        createdBy: UID_TEACHER_B,
        updatedBy: UID_TEACHER_B,
      })
    );

    // Seed existing immutable version & approval docs
    await setDoc(
      doc(db, `schools/${SCHOOL_A}/reportVersions`, 'rv-seed-1'),
      makeVersionDoc(UID_TEACHER_A, { createdAt: ts })
    );
    await setDoc(
      doc(db, `schools/${SCHOOL_A}/reportApprovals`, 'ra-seed-1'),
      makeApprovalDoc(UID_TEACHER_A, 'guru', { createdAt: ts })
    );
  });
});

describe('1. Hak akses schools/{schoolId}/reports', () => {
  it('Guru PAI aktif sekolah sama: CREATE draft & UPDATE draft->disetujui diizinkan, DELETE ditolak', async () => {
    const db = ctxTeacherA();
    await assertSucceeds(
      setDoc(
        doc(db, `schools/${SCHOOL_A}/reports`, 'rep-new-guru'),
        makeReportDoc({ createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      )
    );
    await assertSucceeds(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-draft-a'), {
        status: 'disetujui',
        approvedBy: UID_TEACHER_A,
        approvedByName: 'Guru PAI A',
        approvedAtIso: '2026-12-04T08:00:00.000Z',
        updatedBy: UID_TEACHER_A,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-draft-a')));
  });

  it('Admin sekunder sekolah sama: READ diizinkan, CREATE/UPDATE/SYNC/DELETE ditolak', async () => {
    const db = ctxAdminSecA();
    await assertSucceeds(getDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-draft-a')));
    await assertFails(
      setDoc(
        doc(db, `schools/${SCHOOL_A}/reports`, 'rep-new-sec-admin'),
        makeReportDoc({
          createdBy: UID_ADMIN_SEC_A,
          updatedBy: UID_ADMIN_SEC_A,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
    );
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-draft-a'), {
        status: 'disetujui',
        approvedBy: UID_ADMIN_SEC_A,
        approvedByName: 'Admin Sekunder A',
        approvedAtIso: '2026-12-04T08:00:00.000Z',
        updatedBy: UID_ADMIN_SEC_A,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-a'), {
        status: 'diterbitkan',
        publishedBy: UID_ADMIN_SEC_A,
        publishedByName: 'Admin Sekunder A',
        publishedAtIso: '2026-12-05T08:00:00.000Z',
        lastChangeReason: 'Coba terbitkan',
        updatedBy: UID_ADMIN_SEC_A,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-published-a'), {
        publishedFamilyId: FAMILY_B,
        lastChangeReason: 'Coba ubah keluarga',
        updatedBy: UID_ADMIN_SEC_A,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-draft-a')));
  });

  it('Admin utama bootstrap: CREATE/UPDATE/PUBLISH metadata-only diizinkan, DELETE ditolak', async () => {
    const db = ctxAdminBoot();
    await assertSucceeds(
      setDoc(
        doc(db, `schools/${SCHOOL_A}/reports`, 'rep-new-boot'),
        makeReportDoc({
          createdBy: UID_ADMIN_BOOT,
          updatedBy: UID_ADMIN_BOOT,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
    );
    await assertSucceeds(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-a'), {
        status: 'diterbitkan',
        publishedBy: UID_ADMIN_BOOT,
        publishedByName: 'Admin Utama',
        publishedAtIso: '2026-12-05T08:00:00.000Z',
        lastChangeReason: 'Terbit oleh admin bootstrap',
        updatedBy: UID_ADMIN_BOOT,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-draft-a')));
  });

  it('Orang tua tertaut: CREATE/UPDATE/DELETE ditolak', async () => {
    const db = ctxParentA();
    await assertFails(
      setDoc(
        doc(db, `schools/${SCHOOL_A}/reports`, 'rep-new-parent'),
        makeReportDoc({
          createdBy: UID_PARENT_A,
          updatedBy: UID_PARENT_A,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
    );
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-published-a'), {
        academicFinalScore: 100,
        updatedBy: UID_PARENT_A,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-published-a')));
  });

  it('Guru sekolah berbeda: CREATE/UPDATE/DELETE ditolak', async () => {
    const db = ctxTeacherB();
    await assertFails(
      setDoc(
        doc(db, `schools/${SCHOOL_A}/reports`, 'rep-cross-school'),
        makeReportDoc({
          createdBy: UID_TEACHER_B,
          updatedBy: UID_TEACHER_B,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
    );
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-draft-a'), {
        academicFinalScore: 50,
        updatedBy: UID_TEACHER_B,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-draft-a')));
  });

  it('Guru nonaktif: CREATE/UPDATE/DELETE ditolak', async () => {
    const db = ctxTeacherInactive();
    await assertFails(
      setDoc(
        doc(db, `schools/${SCHOOL_A}/reports`, 'rep-inactive-guru'),
        makeReportDoc({
          createdBy: UID_TEACHER_INACTIVE,
          updatedBy: UID_TEACHER_INACTIVE,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
    );
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-draft-a'), {
        academicFinalScore: 60,
        updatedBy: UID_TEACHER_INACTIVE,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-draft-a')));
  });
});

describe('2. Hak akses reportVersions & reportApprovals (append-only, teacher/bootstrap only)', () => {
  it('Guru PAI aktif & Admin bootstrap: CREATE diizinkan, UPDATE/DELETE ditolak', async () => {
    const guruDb = ctxTeacherA();
    await assertSucceeds(
      setDoc(doc(guruDb, `schools/${SCHOOL_A}/reportVersions`, 'rv-guru'), makeVersionDoc(UID_TEACHER_A))
    );
    await assertSucceeds(
      setDoc(
        doc(guruDb, `schools/${SCHOOL_A}/reportApprovals`, 'ra-guru'),
        makeApprovalDoc(UID_TEACHER_A, 'guru')
      )
    );
    await assertFails(
      updateDoc(doc(guruDb, `schools/${SCHOOL_A}/reportVersions`, 'rv-seed-1'), { changeReason: 'ubah' })
    );
    await assertFails(deleteDoc(doc(guruDb, `schools/${SCHOOL_A}/reportVersions`, 'rv-seed-1')));
    await assertFails(
      updateDoc(doc(guruDb, `schools/${SCHOOL_A}/reportApprovals`, 'ra-seed-1'), { reason: 'ubah' })
    );
    await assertFails(deleteDoc(doc(guruDb, `schools/${SCHOOL_A}/reportApprovals`, 'ra-seed-1')));

    const bootDb = ctxAdminBoot();
    await assertSucceeds(
      setDoc(doc(bootDb, `schools/${SCHOOL_A}/reportVersions`, 'rv-boot'), makeVersionDoc(UID_ADMIN_BOOT))
    );
    await assertSucceeds(
      setDoc(
        doc(bootDb, `schools/${SCHOOL_A}/reportApprovals`, 'ra-boot'),
        makeApprovalDoc(UID_ADMIN_BOOT, 'admin')
      )
    );
  });

  it('Admin sekunder: READ diizinkan, CREATE/UPDATE/DELETE ditolak pada reportVersions & reportApprovals', async () => {
    const db = ctxAdminSecA();
    await assertSucceeds(getDoc(doc(db, `schools/${SCHOOL_A}/reportVersions`, 'rv-seed-1')));
    await assertSucceeds(getDoc(doc(db, `schools/${SCHOOL_A}/reportApprovals`, 'ra-seed-1')));
    await assertFails(
      setDoc(doc(db, `schools/${SCHOOL_A}/reportVersions`, 'rv-sec'), makeVersionDoc(UID_ADMIN_SEC_A))
    );
    await assertFails(
      setDoc(
        doc(db, `schools/${SCHOOL_A}/reportApprovals`, 'ra-sec'),
        makeApprovalDoc(UID_ADMIN_SEC_A, 'admin')
      )
    );
    await assertFails(deleteDoc(doc(db, `schools/${SCHOOL_A}/reportVersions`, 'rv-seed-1')));
    await assertFails(deleteDoc(doc(db, `schools/${SCHOOL_A}/reportApprovals`, 'ra-seed-1')));
  });

  it('Orang tua, Guru sekolah lain, & Guru nonaktif ditolak pada reportVersions & reportApprovals', async () => {
    for (const [label, getDb, uid] of [
      ['parent', ctxParentA, UID_PARENT_A],
      ['teacherB', ctxTeacherB, UID_TEACHER_B],
      ['inactive', ctxTeacherInactive, UID_TEACHER_INACTIVE],
    ] as const) {
      const db = getDb();
      await assertFails(getDoc(doc(db, `schools/${SCHOOL_A}/reportVersions`, 'rv-seed-1')));
      await assertFails(getDoc(doc(db, `schools/${SCHOOL_A}/reportApprovals`, 'ra-seed-1')));
      await assertFails(
        setDoc(doc(db, `schools/${SCHOOL_A}/reportVersions`, `rv-${label}`), makeVersionDoc(uid))
      );
      await assertFails(
        setDoc(
          doc(db, `schools/${SCHOOL_A}/reportApprovals`, `ra-${label}`),
          makeApprovalDoc(uid, 'guru')
        )
      );
    }
  });
});

describe('3. Penguncian snapshot saat transisi disetujui -> diterbitkan', () => {
  it('Menerima update metadata penerbitan yang sah (affectedKeys hanya 7 field diizinkan)', async () => {
    const db = ctxTeacherA();
    await assertSucceeds(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-a'), {
        status: 'diterbitkan',
        publishedBy: UID_TEACHER_A,
        publishedByName: 'Guru PAI A',
        publishedAtIso: '2026-12-05T10:00:00.000Z',
        lastChangeReason: 'Menerbitkan rapor resmi',
        updatedBy: UID_TEACHER_A,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('Menerima penerbitan rapor lama tanpa field Tahfidz jika hanya metadata yang diubah', async () => {
    const db = ctxTeacherA();
    await assertSucceeds(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-legacy-a'), {
        status: 'diterbitkan',
        publishedBy: UID_TEACHER_A,
        publishedByName: 'Guru PAI A',
        publishedAtIso: '2026-12-05T10:00:00.000Z',
        lastChangeReason: 'Terbit rapor lama',
        updatedBy: UID_TEACHER_A,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('Menolak mutasi academicFinalScore saat diterbitkan', async () => {
    const db = ctxTeacherA();
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-a'), {
        status: 'diterbitkan',
        publishedBy: UID_TEACHER_A,
        publishedByName: 'Guru PAI A',
        publishedAtIso: '2026-12-05T10:00:00.000Z',
        lastChangeReason: 'Mutasi nilai',
        academicFinalScore: 99,
        updatedBy: UID_TEACHER_A,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('Menolak mutasi academicDescriptionFinal saat diterbitkan', async () => {
    const db = ctxTeacherA();
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-a'), {
        status: 'diterbitkan',
        publishedBy: UID_TEACHER_A,
        publishedByName: 'Guru PAI A',
        publishedAtIso: '2026-12-05T10:00:00.000Z',
        lastChangeReason: 'Mutasi deskripsi akademik',
        academicDescriptionFinal: 'Deskripsi akademik yang diubah diam-diam saat terbit.',
        updatedBy: UID_TEACHER_A,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('Menolak mutasi mutabaahDescriptionFinal saat diterbitkan', async () => {
    const db = ctxTeacherA();
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-a'), {
        status: 'diterbitkan',
        publishedBy: UID_TEACHER_A,
        publishedByName: 'Guru PAI A',
        publishedAtIso: '2026-12-05T10:00:00.000Z',
        lastChangeReason: 'Mutasi deskripsi mutabaah',
        mutabaahDescriptionFinal: 'Deskripsi mutabaah yang diubah diam-diam saat terbit.',
        updatedBy: UID_TEACHER_A,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('Menolak mutasi field snapshot Tahfidz saat diterbitkan', async () => {
    const db = ctxTeacherA();
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-a'), {
        status: 'diterbitkan',
        publishedBy: UID_TEACHER_A,
        publishedByName: 'Guru PAI A',
        publishedAtIso: '2026-12-05T10:00:00.000Z',
        lastChangeReason: 'Mutasi tahfidz',
        tahfidzVerifiedVerseCount: 99,
        tahfidzCompletedSurahLabels: ['Al-Ikhlas', 'Al-Falaq'],
        tahfidzNotesFinal: 'Catatan tahfidz diubah diam-diam.',
        updatedBy: UID_TEACHER_A,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('Menolak penambahan field snapshot baru/tidak diperbolehkan saat diterbitkan', async () => {
    const db = ctxTeacherA();
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-a'), {
        status: 'diterbitkan',
        publishedBy: UID_TEACHER_A,
        publishedByName: 'Guru PAI A',
        publishedAtIso: '2026-12-05T10:00:00.000Z',
        lastChangeReason: 'Sisipkan field ilegal',
        extraUnauthorizedSnapshotField: 'tampered',
        updatedBy: UID_TEACHER_A,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('Menolak diterbitkan dengan publishedBy bukan uid aktor atau publishedAtIso terlalu pendek', async () => {
    const db = ctxTeacherA();
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-a'), {
        status: 'diterbitkan',
        publishedBy: UID_ADMIN_SEC_A,
        publishedByName: 'Guru PAI A',
        publishedAtIso: '2026-12-05T10:00:00.000Z',
        lastChangeReason: 'Spoof publishedBy',
        updatedBy: UID_TEACHER_A,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-a'), {
        status: 'diterbitkan',
        publishedBy: UID_TEACHER_A,
        publishedByName: 'Guru PAI A',
        publishedAtIso: 'short',
        lastChangeReason: 'Tanggal tidak valid',
        updatedBy: UID_TEACHER_A,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('Alur revisi diterbitkan -> direvisi wajib alasan >= 3 karakter dan versionNumber naik', async () => {
    const db = ctxTeacherA();
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-published-a'), {
        status: 'direvisi',
        versionNumber: 1,
        lastChangeReason: 'Revisi tanpa naik versi',
        updatedBy: UID_TEACHER_A,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-published-a'), {
        status: 'direvisi',
        versionNumber: 2,
        lastChangeReason: 'ab',
        updatedBy: UID_TEACHER_A,
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-published-a'), {
        status: 'direvisi',
        versionNumber: 2,
        lastChangeReason: 'Koreksi redaksi deskripsi resmi',
        updatedBy: UID_TEACHER_A,
        updatedAt: serverTimestamp(),
      })
    );
  });
});

describe('4. Isolasi sekolah dan keluarga', () => {
  it('Orang tua tertaut hanya bisa membaca rapor diterbitkan milik anaknya sendiri', async () => {
    const db = ctxParentA();
    await assertSucceeds(getDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-published-a')));
    await assertFails(getDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-approved-a')));
    await assertFails(getDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-draft-a')));
    await assertFails(getDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-published-fam-b')));
    await assertFails(getDoc(doc(db, `schools/${SCHOOL_A}/reports`, 'rep-published-unlinked-stu')));

    // List query scoped strictly to published report of linked child & family
    await assertSucceeds(
      getDocs(
        query(
          collection(db, `schools/${SCHOOL_A}/reports`),
          where('schoolId', '==', SCHOOL_A),
          where('status', '==', 'diterbitkan'),
          where('publishedFamilyId', '==', FAMILY_A),
          where('studentId', '==', STUDENT_A)
        )
      )
    );
    // Unscoped list query by parent MUST fail
    await assertFails(getDocs(collection(db, `schools/${SCHOOL_A}/reports`)));
  });

  it('Pengguna sekolah berbeda & guru nonaktif & unauthenticated tidak bisa membaca rapor school-a', async () => {
    await assertFails(getDoc(doc(ctxTeacherB(), `schools/${SCHOOL_A}/reports`, 'rep-published-a')));
    await assertFails(
      getDoc(doc(ctxTeacherInactive(), `schools/${SCHOOL_A}/reports`, 'rep-published-a'))
    );
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anonDb, `schools/${SCHOOL_A}/reports`, 'rep-published-a')));
  });
});
