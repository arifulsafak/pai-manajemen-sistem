import { BOOTSTRAP_ADMIN_EMAIL } from './constants';
import {
  ATTITUDE_ASPECT_MAP,
  ATTITUDE_CATEGORY_LABELS,
} from './attitudeConstants';
import {
  buildStudentAttitudeRecap,
  detectLabelingTerms,
  getAttitudeCategory,
  type StudentAttitudeRecapRow,
} from './attitudeUtils';
import type {
  AttendanceSession,
  AttitudeAspectCode,
  AttitudeCategoryKey,
  AttitudeObservation,
  AttitudePeriodScope,
  DisciplineRecord,
  SemesterType,
  Student,
  UserRole,
} from '../types';

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Mirrors firestore.rules `isSchoolTeacher(schoolId)` verbatim:
 *   isBootstrappedAdmin() || (isActiveUser() && profileData().role == 'guru' && profileData().schoolId == schoolId)
 * Ensures UI write controls stay synchronized with Firestore security rules.
 */
export function canEditGradebookRecords(params: {
  email?: string | null;
  role?: UserRole | null;
  isActive?: boolean | null;
  userSchoolId?: string | null;
  targetSchoolId: string;
}): boolean {
  const email = (params.email || '').trim().toLowerCase();
  if (email && email === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  return Boolean(
    params.isActive &&
      params.role === 'guru' &&
      params.userSchoolId &&
      params.userSchoolId === params.targetSchoolId
  );
}

/**
 * Checks whether an attitude observation can be mutated right now, honoring
 * both teacher RBAC and semester lock status (`attitudeAssessments.isLocked`).
 */
export function canMutateAttitudeObservation(params: {
  canEdit: boolean;
  isPeriodLocked: boolean;
}): { allowed: boolean; reason?: string } {
  if (!params.canEdit) {
    return {
      allowed: false,
      reason: 'Hanya Guru PAI aktif pada sekolah ini (atau Admin Utama) yang dapat mengubah observasi sikap.',
    };
  }
  if (params.isPeriodLocked) {
    return {
      allowed: false,
      reason: 'Periode penilaian sikap untuk kelas dan semester ini sedang dikunci.',
    };
  }
  return { allowed: true };
}

export interface SeparatedAttendanceMetrics {
  /** Primary source used for H/S/I/A counts to avoid double counting. */
  source: 'attendance_sessions' | 'discipline_records' | 'none';
  sessionCount: number;
  hadir: number;
  sakit: number;
  izinSah: number;
  alpa: number;
  /** Tracked separately from disciplineRecords because attendanceSessions has no late code. */
  terlambat: number;
  totalRecorded: number;
  /** Physical attendance (H / total) — null when no data (NEVER 0 on missing data). */
  physicalAttendancePct: number | null;
  /** Excused-protected attendance ((H + S + I) / total) — does NOT penalize Sakit or Izin Sah. */
  excusedSafeAttendancePct: number | null;
  /** Unexcused absence rate (A / total) — null when no data. */
  alpaRatePct: number | null;
  /** Late rate against hadir days (terlambat / max(H, total)) — null when no data. */
  hasAttendanceData: boolean;
  hasLateData: boolean;
}

export interface DisciplineRubricMetrics {
  orderlinessAverage: number | null;
  orderlinessCount: number;
  agreementAverage: number | null;
  agreementCount: number;
  /** Discipline behavior average combining orderliness, agreement, and KI-2 'disiplin' attitude obs when present. */
  behaviorAverage: number | null;
  /** Attendance discipline score (1..4) computed strictly from Alpa and Terlambat — NEVER penalizing Sakit or Izin Sah. */
  attendanceDisciplineScore: number | null;
  /** Overall discipline score (1..4) averaging available evidence components only — null if BTD. */
  overallDisciplineScore: number | null;
  overallDisciplineCategory: AttitudeCategoryKey;
  evidenceSources: string[];
  notes: string[];
}

export interface IntegratedStudentStage3Row {
  studentId: string;
  studentName: string;
  nis: string;
  nisn: string;
  classId: string;
  grade: number;
  attitude: StudentAttitudeRecapRow;
  attendance: SeparatedAttendanceMetrics;
  discipline: DisciplineRubricMetrics;
  /** Overall evidence coverage indicator (how many of 3 pillars have valid data: KI-1, KI-2, Presensi/Disiplin). */
  availablePillarsCount: number;
  /** Count of observations containing potentially judgmental labeling terms for gentle teacher review. */
  labelingWarningCount: number;
  /** Short factual excerpts (max 3) from recent scored observations. */
  recentEvidenceExcerpts: Array<{
    id: string;
    date: string;
    aspectCode: AttitudeAspectCode;
    aspectLabel: string;
    score: number;
    evidence: string;
  }>;
  descriptionDraft: {
    spiritualText: string;
    socialText: string;
    disciplineText: string;
    combinedText: string;
  };
}

/**
 * Computes an attendance-based discipline indicator on a 1..4 scale strictly
 * from unexcused absences (`alpa`) and tardiness (`terlambat`).
 * Legitimate `sakit` and `izinSah` do NOT lower the discipline score.
 * Returns `null` when no attendance session or lateness evidence exists.
 */
export function computeAttendanceDisciplineScore(
  att: Pick<
    SeparatedAttendanceMetrics,
    'totalRecorded' | 'alpa' | 'terlambat' | 'hasLateData'
  >
): number | null {
  if (att.totalRecorded <= 0 && !att.hasLateData) {
    return null;
  }

  let score = 4.0;
  if (att.totalRecorded > 0) {
    const alpaRatio = att.alpa / att.totalRecorded;
    // Penalize unexcused absences strictly: e.g. 1 alpa in 10 sessions (10%) -> -0.6
    score -= Math.min(2.4, alpaRatio * 6 + (att.alpa > 0 ? 0.2 : 0));
  }
  if (att.terlambat > 0) {
    // Graduated tardiness penalty capped at -1.2 so single occasional lateness stays reasonable
    score -= Math.min(1.2, att.terlambat * 0.25);
  }
  return round2(Math.max(1.0, Math.min(4.0, score)));
}

function buildDomainNarrative(
  domainLabel: string,
  row: StudentAttitudeRecapRow,
  codes: AttitudeAspectCode[],
  recentEvidence: Array<{ aspectCode: AttitudeAspectCode; evidence: string }>
): string {
  const strong: string[] = [];
  const developing: string[] = [];
  const guidance: string[] = [];
  const noData: string[] = [];

  for (const code of codes) {
    const cell = row.aspects[code];
    const name = ATTITUDE_ASPECT_MAP[code].label.toLowerCase();
    if (cell.average === null) {
      noData.push(name);
    } else if (cell.category === 'membudaya' || cell.category === 'berkembang') {
      strong.push(`${name} (${ATTITUDE_CATEGORY_LABELS[cell.category]})`);
    } else if (cell.category === 'mulai_berkembang') {
      developing.push(name);
    } else {
      guidance.push(name);
    }
  }

  const sentences: string[] = [];
  if (strong.length > 0) {
    sentences.push(
      `Berdasarkan bukti pengamatan faktual, ananda menunjukkan capaian positif pada aspek ${strong.join(', ')}.`
    );
  }
  if (developing.length > 0) {
    sentences.push(
      `Pada aspek ${developing.join(', ')}, perilaku positif mulai berkembang dan perlu penguatan berkelanjutan.`
    );
  }
  if (guidance.length > 0) {
    sentences.push(
      `Ananda memerlukan pendampingan bertahap dan keteladanan positif pada aspek ${guidance.join(', ')}.`
    );
  }

  const domainEvidence = recentEvidence.find((e) => codes.includes(e.aspectCode));
  if (domainEvidence && domainEvidence.evidence.trim().length >= 10) {
    const clean = domainEvidence.evidence.trim().replace(/[.]+$/, '');
    const short = clean.length > 140 ? `${clean.slice(0, 137)}...` : clean;
    sentences.push(`Contoh bukti teramati: "${short}".`);
  }

  if (sentences.length === 0) {
    return `Belum tersedia bukti pengamatan yang memadai (BTD) untuk menyusun deskripsi ${domainLabel} pada periode ini.`;
  }
  if (noData.length > 0) {
    sentences.push(
      `Aspek belum memiliki data pengamatan cukup (BTD): ${noData.join(', ')}.`
    );
  }
  return sentences.join(' ');
}

export function generateDisciplineNarrative(
  attendance: SeparatedAttendanceMetrics,
  discipline: DisciplineRubricMetrics
): string {
  const parts: string[] = [];

  if (attendance.totalRecorded > 0) {
    parts.push(
      `Rekap presensi mencatat hadir ${attendance.hadir} sesi, sakit ${attendance.sakit}, izin sah ${attendance.izinSah}, alpa ${attendance.alpa}${attendance.terlambat > 0 ? `, dan keterlambatan ${attendance.terlambat} kali` : ', tanpa catatan keterlambatan'}.`
    );
    if (attendance.sakit > 0 || attendance.izinSah > 0) {
      parts.push(
        'Ketidakhadiran karena sakit dan izin sah diperlakukan terpisah dan tidak mengurangi penilaian kedisiplinan.'
      );
    }
    if (attendance.alpa === 0 && attendance.terlambat === 0) {
      parts.push('Ananda tidak memiliki ketidakhadiran tanpa keterangan (alpa).');
    } else {
      parts.push(
        'Perlu komunikasi dan pendampingan bersama orang tua terkait kedisiplinan kehadiran tepat waktu dan konfirmasi ketidakhadiran.'
      );
    }
  } else if (attendance.hasLateData) {
    parts.push(
      `Data presensi sesi belum tersedia (BTD), namun tercatat keterlambatan sebanyak ${attendance.terlambat} kali.`
    );
  } else {
    parts.push('Belum tersedia data presensi maupun catatan keterlambatan (BTD) pada periode ini.');
  }

  if (discipline.orderlinessAverage !== null || discipline.agreementAverage !== null) {
    const rubricBits: string[] = [];
    if (discipline.orderlinessAverage !== null) {
      rubricBits.push(
        `ketertiban (${discipline.orderlinessAverage.toFixed(2).replace('.', ',')}/4)`
      );
    }
    if (discipline.agreementAverage !== null) {
      rubricBits.push(
        `kepatuhan kesepakatan kelas (${discipline.agreementAverage.toFixed(2).replace('.', ',')}/4)`
      );
    }
    parts.push(`Penilaian rubrik kedisiplinan menunjukkan capaian ${rubricBits.join(' dan ')}.`);
  }

  if (discipline.overallDisciplineScore !== null) {
    parts.push(
      `Status kedisiplinan berbasis bukti: ${ATTITUDE_CATEGORY_LABELS[discipline.overallDisciplineCategory]}.`
    );
  }

  return parts.join(' ');
}

function matchesPeriod(
  itemSemester: SemesterType,
  period: AttitudePeriodScope
): boolean {
  return period === 'tahunan' || itemSemester === period;
}

/**
 * Integrates KI-1/KI-2 attitude observations, attendance sessions, and
 * discipline records without double-counting or assigning 0 to missing data.
 */
export function buildIntegratedAttitudeDisciplineRecap(params: {
  students: Student[];
  attitudeObservations: AttitudeObservation[];
  attendanceSessions: AttendanceSession[];
  disciplineRecords: DisciplineRecord[];
  period: AttitudePeriodScope;
  classId?: string;
}): IntegratedStudentStage3Row[] {
  const {
    students,
    attitudeObservations,
    attendanceSessions,
    disciplineRecords,
    period,
    classId,
  } = params;

  const scopedStudents = students
    .filter((s) => {
      if (!s.isActive) return false;
      if (classId && s.currentClassId !== classId) return false;
      return true;
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));

  const scopedAttitudeObs = attitudeObservations.filter(
    (o) => matchesPeriod(o.semester, period) && (!classId || o.classId === classId)
  );
  const attitudeRecapRows = buildStudentAttitudeRecap(
    scopedStudents,
    scopedAttitudeObs,
    period
  );
  const attitudeByStudent = new Map(attitudeRecapRows.map((r) => [r.studentId, r]));

  const scopedSessions = attendanceSessions.filter(
    (s) => matchesPeriod(s.semester, period) && (!classId || s.classId === classId)
  );
  const scopedDiscipline = disciplineRecords.filter(
    (d) => matchesPeriod(d.semester, period) && (!classId || d.classId === classId)
  );

  // Index discipline records by studentId
  const disciplineByStudent = new Map<string, DisciplineRecord[]>();
  for (const d of scopedDiscipline) {
    const list = disciplineByStudent.get(d.studentId) || [];
    list.push(d);
    disciplineByStudent.set(d.studentId, list);
  }

  // Index attendance sessions per studentId
  const attByStudent = new Map<
    string,
    { sessions: number; h: number; s: number; i: number; a: number }
  >();
  for (const ses of scopedSessions) {
    const recs = ses.records || {};
    for (const [stuId, code] of Object.entries(recs)) {
      const cur = attByStudent.get(stuId) || { sessions: 0, h: 0, s: 0, i: 0, a: 0 };
      if (code === 'H') cur.h += 1;
      else if (code === 'S') cur.s += 1;
      else if (code === 'I') cur.i += 1;
      else if (code === 'A') cur.a += 1;
      else continue;
      cur.sessions += 1;
      attByStudent.set(stuId, cur);
    }
  }

  const spiritualCodes: AttitudeAspectCode[] = [
    'ketaatan_beribadah',
    'berperilaku_syukur',
    'berdoa',
    'toleransi',
  ];
  const socialCodes: AttitudeAspectCode[] = [
    'jujur',
    'disiplin',
    'tanggung_jawab',
    'santun',
    'peduli',
    'percaya_diri',
  ];

  return scopedStudents.map((stu) => {
    const attRow = attitudeByStudent.get(stu.id)!;
    const discRecords = disciplineByStudent.get(stu.id) || [];
    const sesAgg = attByStudent.get(stu.id);

    // 1. Attendance aggregation (NEVER double-count synced disciplineRecords)
    let source: SeparatedAttendanceMetrics['source'] = 'none';
    let sessionCount = 0;
    let hadir = 0;
    let sakit = 0;
    let izinSah = 0;
    let alpa = 0;

    if (sesAgg && sesAgg.sessions > 0) {
      source = 'attendance_sessions';
      sessionCount = sesAgg.sessions;
      hadir = sesAgg.h;
      sakit = sesAgg.s;
      izinSah = sesAgg.i;
      alpa = sesAgg.a;
    } else {
      const manualOrImported = discRecords.filter((d) => d.source !== 'attendance_sync');
      const sumH = manualOrImported.reduce((acc, d) => acc + (d.hadirCount || 0), 0);
      const sumS = manualOrImported.reduce((acc, d) => acc + (d.sakitCount || 0), 0);
      const sumI = manualOrImported.reduce((acc, d) => acc + (d.izinCount || 0), 0);
      const sumA = manualOrImported.reduce((acc, d) => acc + (d.alphaCount || 0), 0);
      if (sumH + sumS + sumI + sumA > 0) {
        source = 'discipline_records';
        sessionCount = manualOrImported.length;
        hadir = sumH;
        sakit = sumS;
        izinSah = sumI;
        alpa = sumA;
      }
    }

    // Lateness is tracked separately from disciplineRecords (attendanceSessions has no late code)
    const lateRecords = discRecords.filter((d) => d.lateCount > 0 || d.source !== 'attendance_sync');
    const terlambat = discRecords.reduce((acc, d) => acc + Math.max(0, d.lateCount || 0), 0);
    const hasLateData = terlambat > 0 || lateRecords.some((d) => d.lateCount === 0 && d.source !== 'attendance_sync');

    const totalRecorded = hadir + sakit + izinSah + alpa;
    const attendance: SeparatedAttendanceMetrics = {
      source,
      sessionCount,
      hadir,
      sakit,
      izinSah,
      alpa,
      terlambat,
      totalRecorded,
      physicalAttendancePct: totalRecorded > 0 ? round1((hadir / totalRecorded) * 100) : null,
      excusedSafeAttendancePct:
        totalRecorded > 0 ? round1(((hadir + sakit + izinSah) / totalRecorded) * 100) : null,
      alpaRatePct: totalRecorded > 0 ? round1((alpa / totalRecorded) * 100) : null,
      hasAttendanceData: totalRecorded > 0,
      hasLateData,
    };

    // 2. Discipline rubric aggregation (strictly excludes null/BTD)
    const orderScores = discRecords
      .map((d) => d.orderlinessScore)
      .filter((v): v is number => typeof v === 'number' && v >= 1 && v <= 4);
    const agreeScores = discRecords
      .map((d) => d.agreementScore)
      .filter((v): v is number => typeof v === 'number' && v >= 1 && v <= 4);

    const orderlinessAverage =
      orderScores.length > 0
        ? round2(orderScores.reduce((a, b) => a + b, 0) / orderScores.length)
        : null;
    const agreementAverage =
      agreeScores.length > 0
        ? round2(agreeScores.reduce((a, b) => a + b, 0) / agreeScores.length)
        : null;

    const disiplinObsAvg = attRow.aspects.disiplin.average;
    const behaviorComponents: number[] = [];
    const evidenceSources: string[] = [];

    if (orderlinessAverage !== null) {
      behaviorComponents.push(orderlinessAverage);
      evidenceSources.push('Rubrik Ketertiban');
    }
    if (agreementAverage !== null) {
      behaviorComponents.push(agreementAverage);
      evidenceSources.push('Rubrik Kesepakatan Kelas');
    }
    if (disiplinObsAvg !== null) {
      behaviorComponents.push(disiplinObsAvg);
      evidenceSources.push('Observasi Sikap Disiplin (KI-2)');
    }

    const behaviorAverage =
      behaviorComponents.length > 0
        ? round2(behaviorComponents.reduce((a, b) => a + b, 0) / behaviorComponents.length)
        : null;

    const attendanceDisciplineScore = computeAttendanceDisciplineScore(attendance);
    if (attendanceDisciplineScore !== null) {
      evidenceSources.push(
        source === 'attendance_sessions' ? 'Presensi Harian' : 'Catatan Presensi/Terlambat'
      );
    }

    // Overall discipline score averages ONLY available non-null evidence sources (NEVER 0)
    const overallParts: number[] = [];
    if (attendanceDisciplineScore !== null) overallParts.push(attendanceDisciplineScore);
    if (behaviorAverage !== null) overallParts.push(behaviorAverage);

    const overallDisciplineScore =
      overallParts.length > 0
        ? round2(overallParts.reduce((a, b) => a + b, 0) / overallParts.length)
        : null;

    const notes = discRecords
      .map((d) => d.disciplineNotes.trim())
      .filter(Boolean)
      .slice(0, 5);

    const discipline: DisciplineRubricMetrics = {
      orderlinessAverage,
      orderlinessCount: orderScores.length,
      agreementAverage,
      agreementCount: agreeScores.length,
      behaviorAverage,
      attendanceDisciplineScore,
      overallDisciplineScore,
      overallDisciplineCategory: getAttitudeCategory(overallDisciplineScore),
      evidenceSources,
      notes,
    };

    // 3. Collect factual evidence excerpts and check non-labeling hygiene
    const allScoredStudentObs = Object.values(attRow.aspects)
      .flatMap((c) => c.observations)
      .filter((o) => o.status === 'scored' && o.score !== null)
      .sort((a, b) => b.observationDate.localeCompare(a.observationDate));

    const labelingWarningCount = allScoredStudentObs.filter(
      (o) => detectLabelingTerms(o.factualEvidence).length > 0
    ).length;

    const recentEvidenceExcerpts = allScoredStudentObs
      .filter((o) => o.factualEvidence.trim().length > 0)
      .slice(0, 3)
      .map((o) => ({
        id: o.id,
        date: o.observationDate,
        aspectCode: o.aspectCode,
        aspectLabel: ATTITUDE_ASPECT_MAP[o.aspectCode].label,
        score: o.score as number,
        evidence: o.factualEvidence.trim(),
      }));

    // 4. Evidence-based descriptions (never fabricates unrecorded data)
    const spiritualText = buildDomainNarrative(
      'sikap spiritual (KI-1)',
      attRow,
      spiritualCodes,
      recentEvidenceExcerpts
    );
    const socialText = buildDomainNarrative(
      'sikap sosial (KI-2)',
      attRow,
      socialCodes,
      recentEvidenceExcerpts
    );
    const disciplineText = generateDisciplineNarrative(attendance, discipline);
    const combinedText = `${spiritualText} ${socialText} ${disciplineText}`.trim();

    let availablePillarsCount = 0;
    if (attRow.spiritualAverage !== null) availablePillarsCount += 1;
    if (attRow.socialAverage !== null) availablePillarsCount += 1;
    if (discipline.overallDisciplineScore !== null || attendance.hasAttendanceData) {
      availablePillarsCount += 1;
    }

    return {
      studentId: stu.id,
      studentName: stu.fullName,
      nis: stu.nis || '',
      nisn: stu.nisn || '',
      classId: stu.currentClassId,
      grade: stu.currentGrade,
      attitude: attRow,
      attendance,
      discipline,
      availablePillarsCount,
      labelingWarningCount,
      recentEvidenceExcerpts,
      descriptionDraft: {
        spiritualText,
        socialText,
        disciplineText,
        combinedText,
      },
    };
  });
}

export interface Stage3OverviewStats {
  totalStudents: number;
  withSpiritualCount: number;
  withSocialCount: number;
  withAttendanceCount: number;
  withDisciplineRubricCount: number;
  btdAllCount: number;
  totalHadir: number;
  totalSakit: number;
  totalIzinSah: number;
  totalAlpa: number;
  totalTerlambat: number;
  classSpiritualAverage: number | null;
  classSocialAverage: number | null;
  classDisciplineAverage: number | null;
  classPhysicalAttendancePct: number | null;
  classExcusedSafeAttendancePct: number | null;
  labelingWarningTotal: number;
}

export function computeStage3OverviewStats(
  rows: IntegratedStudentStage3Row[]
): Stage3OverviewStats {
  const meanOrNull = (vals: Array<number | null>): number | null => {
    const valid = vals.filter((v): v is number => v !== null && Number.isFinite(v));
    if (valid.length === 0) return null;
    return round2(valid.reduce((a, b) => a + b, 0) / valid.length);
  };

  const totalHadir = rows.reduce((s, r) => s + r.attendance.hadir, 0);
  const totalSakit = rows.reduce((s, r) => s + r.attendance.sakit, 0);
  const totalIzinSah = rows.reduce((s, r) => s + r.attendance.izinSah, 0);
  const totalAlpa = rows.reduce((s, r) => s + r.attendance.alpa, 0);
  const totalTerlambat = rows.reduce((s, r) => s + r.attendance.terlambat, 0);
  const totalEntries = totalHadir + totalSakit + totalIzinSah + totalAlpa;

  return {
    totalStudents: rows.length,
    withSpiritualCount: rows.filter((r) => r.attitude.spiritualAverage !== null).length,
    withSocialCount: rows.filter((r) => r.attitude.socialAverage !== null).length,
    withAttendanceCount: rows.filter((r) => r.attendance.hasAttendanceData).length,
    withDisciplineRubricCount: rows.filter(
      (r) => r.discipline.orderlinessAverage !== null || r.discipline.agreementAverage !== null
    ).length,
    btdAllCount: rows.filter((r) => r.availablePillarsCount === 0).length,
    totalHadir,
    totalSakit,
    totalIzinSah,
    totalAlpa,
    totalTerlambat,
    classSpiritualAverage: meanOrNull(rows.map((r) => r.attitude.spiritualAverage)),
    classSocialAverage: meanOrNull(rows.map((r) => r.attitude.socialAverage)),
    classDisciplineAverage: meanOrNull(
      rows.map((r) => r.discipline.overallDisciplineScore)
    ),
    classPhysicalAttendancePct:
      totalEntries > 0 ? round1((totalHadir / totalEntries) * 100) : null,
    classExcusedSafeAttendancePct:
      totalEntries > 0
        ? round1(((totalHadir + totalSakit + totalIzinSah) / totalEntries) * 100)
        : null,
    labelingWarningTotal: rows.reduce((s, r) => s + r.labelingWarningCount, 0),
  };
}
