import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIntegratedAttitudeDisciplineRecap,
  canEditGradebookRecords,
  canMutateAttitudeObservation,
  computeAttendanceDisciplineScore,
  computeStage3OverviewStats,
} from './attitudeDisciplineUtils.ts';
import type {
  AttendanceSession,
  AttitudeObservation,
  DisciplineRecord,
  Student,
} from '../types/index.ts';

function makeStudent(id: string, name: string, classId = 'c-4a'): Student {
  return {
    id,
    schoolId: 'sdn-3-genteng-wetan',
    fullName: name,
    nis: `NIS-${id}`,
    nisn: `00000000${id}`,
    gender: 'L',
    birthPlace: 'Banyuwangi',
    birthDate: '2016-01-01',
    currentClassId: classId,
    currentGrade: 4,
    isActive: true,
    status: 'active',
    createdBy: 'u1',
    updatedBy: 'u1',
  };
}

function makeAttObs(
  id: string,
  studentId: string,
  aspectCode: AttitudeObservation['aspectCode'],
  score: AttitudeObservation['score'],
  opts: Partial<AttitudeObservation> = {}
): AttitudeObservation {
  const isSpiritual = [
    'ketaatan_beribadah',
    'berperilaku_syukur',
    'berdoa',
    'toleransi',
  ].includes(aspectCode);
  return {
    id,
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    semester: 'ganjil',
    classId: 'c-4a',
    className: 'Kelas 4A',
    grade: 4,
    studentId,
    studentName: `Siswa ${studentId}`,
    teacherId: 'u1',
    aspectType: isSpiritual ? 'spiritual' : 'social',
    aspectCode,
    indicatorId: 'ind-1',
    indicatorText: 'Indikator observasi',
    observationDate: '2026-09-12',
    observationType: 'observasi_langsung',
    context: 'Kegiatan kelas',
    factualEvidence:
      score === null ? '' : 'Siswa mengikuti kegiatan berdoa dengan tertib bersama teman.',
    score,
    status: score === null ? 'btd' : 'scored',
    observerId: 'u1',
    observerName: 'Guru PAI',
    revisionCount: 1,
    lastChangeReason: '',
    createdBy: 'u1',
    updatedBy: 'u1',
    ...opts,
  };
}

function makeSession(
  id: string,
  date: string,
  records: AttendanceSession['records']
): AttendanceSession {
  return {
    id,
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    date,
    classId: 'c-4a',
    className: 'Kelas 4A',
    grade: 4,
    phase: 'B',
    semester: 'ganjil',
    records,
    studentNotes: {},
    summary: { hadir: 0, sakit: 0, izin: 0, alpha: 0, total: 0 },
    recordedByName: 'Guru PAI',
    createdBy: 'u1',
    updatedBy: 'u1',
  };
}

function makeDisc(
  id: string,
  studentId: string,
  opts: Partial<DisciplineRecord> = {}
): DisciplineRecord {
  return {
    id,
    schoolId: 'sdn-3-genteng-wetan',
    academicYearId: 'ay-1',
    semester: 'ganjil',
    classId: 'c-4a',
    className: 'Kelas 4A',
    studentId,
    studentName: `Siswa ${studentId}`,
    date: '2026-09-15',
    hadirCount: 0,
    sakitCount: 0,
    izinCount: 0,
    alphaCount: 0,
    lateCount: 0,
    orderlinessScore: null,
    agreementScore: null,
    disciplineNotes: '',
    source: 'manual',
    importBatchId: '',
    createdBy: 'u1',
    updatedBy: 'u1',
    ...opts,
  };
}

describe('attitudeDisciplineUtils — Stage 3', () => {
  it('enforces RBAC mirroring firestore.rules isSchoolTeacher and period lock', () => {
    assert.equal(
      canEditGradebookRecords({
        email: 'arifulsafak@gmail.com',
        role: 'admin',
        isActive: true,
        userSchoolId: 'sdn-3-genteng-wetan',
        targetSchoolId: 'sdn-3-genteng-wetan',
      }),
      true
    );
    assert.equal(
      canEditGradebookRecords({
        email: 'guru@sekolah.id',
        role: 'guru',
        isActive: true,
        userSchoolId: 'sdn-3-genteng-wetan',
        targetSchoolId: 'sdn-3-genteng-wetan',
      }),
      true
    );
    assert.equal(
      canEditGradebookRecords({
        email: 'guru@sekolah.id',
        role: 'guru',
        isActive: false,
        userSchoolId: 'sdn-3-genteng-wetan',
        targetSchoolId: 'sdn-3-genteng-wetan',
      }),
      false
    );
    assert.equal(
      canEditGradebookRecords({
        email: 'guru@other.id',
        role: 'guru',
        isActive: true,
        userSchoolId: 'sekolah-lain',
        targetSchoolId: 'sdn-3-genteng-wetan',
      }),
      false
    );
    assert.equal(
      canEditGradebookRecords({
        email: 'admin2@sekolah.id',
        role: 'admin',
        isActive: true,
        userSchoolId: 'sdn-3-genteng-wetan',
        targetSchoolId: 'sdn-3-genteng-wetan',
      }),
      false
    );

    assert.equal(canMutateAttitudeObservation({ canEdit: false, isPeriodLocked: false }).allowed, false);
    assert.equal(canMutateAttitudeObservation({ canEdit: true, isPeriodLocked: true }).allowed, false);
    assert.equal(canMutateAttitudeObservation({ canEdit: true, isPeriodLocked: false }).allowed, true);
  });

  it('NEVER assigns 0 when attitude, attendance, or discipline data are missing', () => {
    const stu = makeStudent('1', 'Alya');
    const rows = buildIntegratedAttitudeDisciplineRecap({
      students: [stu],
      attitudeObservations: [makeAttObs('o1', '1', 'berdoa', null)], // BTD only
      attendanceSessions: [],
      disciplineRecords: [],
      period: 'ganjil',
      classId: 'c-4a',
    });

    assert.equal(rows[0].attitude.spiritualAverage, null);
    assert.equal(rows[0].attitude.socialAverage, null);
    assert.equal(rows[0].attendance.physicalAttendancePct, null);
    assert.equal(rows[0].attendance.excusedSafeAttendancePct, null);
    assert.equal(rows[0].attendance.alpaRatePct, null);
    assert.equal(rows[0].discipline.overallDisciplineScore, null);
    assert.equal(rows[0].discipline.overallDisciplineCategory, 'btd');
    assert.equal(rows[0].availablePillarsCount, 0);
    assert.match(rows[0].descriptionDraft.spiritualText, /Belum tersedia bukti/);
    assert.match(rows[0].descriptionDraft.disciplineText, /Belum tersedia data presensi/);

    const overview = computeStage3OverviewStats(rows);
    assert.equal(overview.classSpiritualAverage, null);
    assert.equal(overview.classSocialAverage, null);
    assert.equal(overview.classDisciplineAverage, null);
    assert.equal(overview.classPhysicalAttendancePct, null);
    assert.equal(overview.btdAllCount, 1);
  });

  it('separates sakit, izin sah, alpa, and keterlambatan — excused absences do NOT penalize discipline', () => {
    const sClean = makeStudent('1', 'Bima'); // 2 H, 2 S, 1 I, 0 A, 0 T
    const sUnexcused = makeStudent('2', 'Caca'); // 2 H, 0 S, 0 I, 2 A, 2 T

    const sessions = [
      makeSession('ses1', '2026-09-01', { '1': 'H', '2': 'H' }),
      makeSession('ses2', '2026-09-02', { '1': 'H', '2': 'H' }),
      makeSession('ses3', '2026-09-03', { '1': 'S', '2': 'A' }),
      makeSession('ses4', '2026-09-04', { '1': 'S', '2': 'A' }),
      makeSession('ses5', '2026-09-05', { '1': 'I' }),
    ];
    const disc = [
      makeDisc('d2', '2', { lateCount: 2, orderlinessScore: 3, agreementScore: 3 }),
    ];

    const rows = buildIntegratedAttitudeDisciplineRecap({
      students: [sClean, sUnexcused],
      attitudeObservations: [],
      attendanceSessions: sessions,
      disciplineRecords: disc,
      period: 'ganjil',
      classId: 'c-4a',
    });

    const bima = rows.find((r) => r.studentId === '1')!;
    const caca = rows.find((r) => r.studentId === '2')!;

    assert.equal(bima.attendance.hadir, 2);
    assert.equal(bima.attendance.sakit, 2);
    assert.equal(bima.attendance.izinSah, 1);
    assert.equal(bima.attendance.alpa, 0);
    assert.equal(bima.attendance.terlambat, 0);
    assert.equal(bima.attendance.physicalAttendancePct, 40); // 2/5
    assert.equal(bima.attendance.excusedSafeAttendancePct, 100); // (2+2+1)/5
    assert.equal(bima.discipline.attendanceDisciplineScore, 4.0); // NO penalty for S/I!
    assert.match(bima.descriptionDraft.disciplineText, /sakit 2, izin sah 1, alpa 0/);

    assert.equal(caca.attendance.alpa, 2);
    assert.equal(caca.attendance.terlambat, 2);
    assert.equal(caca.attendance.excusedSafeAttendancePct, 50); // 2/4
    assert.ok((caca.discipline.attendanceDisciplineScore ?? 0) < 2.0);
    assert.match(caca.descriptionDraft.disciplineText, /keterlambatan 2 kali/);
  });

  it('prevents double counting between attendanceSessions and synced disciplineRecords', () => {
    const stu = makeStudent('1', 'Deni');
    const sessions = [
      makeSession('ses1', '2026-09-01', { '1': 'H' }),
      makeSession('ses2', '2026-09-02', { '1': 'I' }),
    ];
    const disc = [
      // Synced snapshot from attendanceSessions — MUST NOT double count H/I!
      makeDisc('dsync', '1', {
        source: 'attendance_sync',
        hadirCount: 1,
        izinCount: 1,
        lateCount: 1,
        orderlinessScore: 4,
      }),
    ];

    const rows = buildIntegratedAttitudeDisciplineRecap({
      students: [stu],
      attitudeObservations: [],
      attendanceSessions: sessions,
      disciplineRecords: disc,
      period: 'ganjil',
      classId: 'c-4a',
    });

    assert.equal(rows[0].attendance.source, 'attendance_sessions');
    assert.equal(rows[0].attendance.hadir, 1);
    assert.equal(rows[0].attendance.izinSah, 1);
    assert.equal(rows[0].attendance.totalRecorded, 2); // NOT 4!
    assert.equal(rows[0].attendance.terlambat, 1); // Lateness still included!
    assert.equal(rows[0].discipline.orderlinessAverage, 4);
  });

  it('falls back to manual/import disciplineRecords when no attendanceSessions exist', () => {
    const stu = makeStudent('1', 'Eka');
    const disc = [
      makeDisc('dm', '1', {
        source: 'import',
        hadirCount: 18,
        sakitCount: 1,
        izinCount: 1,
        alphaCount: 0,
        lateCount: 0,
        orderlinessScore: 4,
        agreementScore: 3,
      }),
    ];

    const rows = buildIntegratedAttitudeDisciplineRecap({
      students: [stu],
      attitudeObservations: [],
      attendanceSessions: [],
      disciplineRecords: disc,
      period: 'ganjil',
      classId: 'c-4a',
    });

    assert.equal(rows[0].attendance.source, 'discipline_records');
    assert.equal(rows[0].attendance.totalRecorded, 20);
    assert.equal(rows[0].attendance.physicalAttendancePct, 90);
    assert.equal(rows[0].attendance.excusedSafeAttendancePct, 100);
    assert.equal(rows[0].discipline.behaviorAverage, 3.5);
  });

  it('builds factual descriptions with evidence excerpts and flags labeling terms', () => {
    const stu = makeStudent('1', 'Fajar');
    const obs: AttitudeObservation[] = [
      makeAttObs('o1', '1', 'berdoa', 4, {
        factualEvidence: 'Memimpin doa pagi dengan tertib dan khusyuk di depan kelas.',
      }),
      makeAttObs('o2', '1', 'jujur', 2, {
        factualEvidence: 'Sempat dianggap nakal oleh teman saat tidak mengembalikan pensil.',
      }),
      makeAttObs('o3', '1', 'toleransi', null), // BTD excluded
    ];

    const rows = buildIntegratedAttitudeDisciplineRecap({
      students: [stu],
      attitudeObservations: obs,
      attendanceSessions: [],
      disciplineRecords: [],
      period: 'ganjil',
      classId: 'c-4a',
    });

    assert.equal(rows[0].attitude.spiritualAverage, 4);
    assert.equal(rows[0].attitude.socialAverage, 2);
    assert.equal(rows[0].labelingWarningCount, 1); // detects "nakal"
    assert.match(rows[0].descriptionDraft.spiritualText, /Memimpin doa pagi/);
    assert.match(rows[0].descriptionDraft.spiritualText, /toleransi/); // explicitly notes BTD aspect
    assert.equal(computeAttendanceDisciplineScore({ totalRecorded: 0, alpa: 0, terlambat: 0, hasLateData: false }), null);
  });
});
