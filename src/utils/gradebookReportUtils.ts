import { getAcademicPredicate, roundTo } from './summativeGradeUtils';
import {
  COMPONENT_LABELS,
  GRADEBOOK_COMPONENTS,
  type FinalReportEngineRow,
} from './finalReportUtils';
import type {
  FinalPredicateCode,
  GradebookComponentKey,
  GradebookFinalReport,
  SemesterType,
  Student,
} from '../types';

export type ReportPeriodScope = SemesterType | 'tahunan';

export interface DistributionStats {
  label: string;
  count: number;
  btdCount: number;
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  belowKktpCount: number;
  kktpPassRatePct: number | null;
  predicates: Record<FinalPredicateCode, number>;
}

export interface FivePillarAnalytics {
  totalStudents: number;
  overall: DistributionStats;
  academic: DistributionStats;
  attitude: DistributionStats;
  discipline: DistributionStats;
  tahfidz: DistributionStats;
  habituation: DistributionStats;
  completeness: {
    allFiveComplete: number;
    partiallyAvailable: number;
    btdAll: number;
    renormalizedCount: number;
    exemptedCount: number;
    finalizedCount: number;
    approvedCount: number;
    draftCount: number;
    unrecordedCount: number;
  };
  attendanceTotals: {
    hadir: number;
    sakit: number;
    izinSah: number;
    alpa: number;
    terlambat: number;
    studentsWithAttendance: number;
  };
  tahfidzTotals: {
    totalUniquePassedVerses: number;
    totalSetoranEntries: number;
    totalMurajaahEntries: number;
    totalUnsyncedQueue: number;
    studentsWithTahfidz: number;
  };
  habituationTotals: {
    totalValidRecords: number;
    totalFrequency: number;
    studentsWithHabituation: number;
    topActivities: Array<{ name: string; count: number }>;
  };
  attitudeTotals: {
    studentsWithKi1: number;
    studentsWithKi2: number;
    totalValidObservations: number;
    labelingWarningCount: number;
  };
}

export function computeMedian(sortedValues: number[]): number | null {
  if (sortedValues.length === 0) return null;
  const mid = Math.floor(sortedValues.length / 2);
  if (sortedValues.length % 2 === 1) {
    return roundTo(sortedValues[mid], 1);
  }
  return roundTo((sortedValues[mid - 1] + sortedValues[mid]) / 2, 1);
}

/**
 * Computes statistical distribution strictly over valid numeric scores (`!== null`).
 * Missing/BTD records are counted in `btdCount` and NEVER converted to 0.
 */
export function computeDistributionStats(
  label: string,
  values: Array<number | null>,
  kktpThreshold: number
): DistributionStats {
  const valid = values
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    .sort((a, b) => a - b);

  const btdCount = values.length - valid.length;
  const predicates: Record<FinalPredicateCode, number> = {
    A: 0,
    B: 0,
    C: 0,
    D: 0,
    '-': btdCount,
  };

  let belowKktpCount = 0;
  for (const score of valid) {
    const pred = getAcademicPredicate(score);
    predicates[pred.code] += 1;
    if (score < kktpThreshold) {
      belowKktpCount += 1;
    }
  }

  const mean =
    valid.length > 0
      ? roundTo(valid.reduce((acc, v) => acc + v, 0) / valid.length, 1)
      : null;

  return {
    label,
    count: valid.length,
    btdCount,
    mean,
    median: computeMedian(valid),
    min: valid.length > 0 ? roundTo(valid[0], 1) : null,
    max: valid.length > 0 ? roundTo(valid[valid.length - 1], 1) : null,
    belowKktpCount,
    kktpPassRatePct:
      valid.length > 0
        ? roundTo(((valid.length - belowKktpCount) / valid.length) * 100, 1)
        : null,
    predicates,
  };
}

export function buildFivePillarAnalytics(
  rows: FinalReportEngineRow[],
  kktpThreshold: number
): FivePillarAnalytics {
  const overall = computeDistributionStats(
    'Nilai Akhir Rapor PAI',
    rows.map((r) => r.calc.finalScore),
    kktpThreshold
  );
  const academic = computeDistributionStats(
    COMPONENT_LABELS.academic,
    rows.map((r) => r.components.academic.score),
    kktpThreshold
  );
  const attitude = computeDistributionStats(
    COMPONENT_LABELS.attitude,
    rows.map((r) => r.components.attitude.score),
    kktpThreshold
  );
  const discipline = computeDistributionStats(
    COMPONENT_LABELS.discipline,
    rows.map((r) => r.components.discipline.score),
    kktpThreshold
  );
  const tahfidz = computeDistributionStats(
    COMPONENT_LABELS.tahfidz,
    rows.map((r) => r.components.tahfidz.score),
    kktpThreshold
  );
  const habituation = computeDistributionStats(
    COMPONENT_LABELS.habituation,
    rows.map((r) => r.components.habituation.score),
    kktpThreshold
  );

  let allFiveComplete = 0;
  let partiallyAvailable = 0;
  let btdAll = 0;
  let renormalizedCount = 0;
  let exemptedCount = 0;
  let finalizedCount = 0;
  let approvedCount = 0;
  let draftCount = 0;
  let unrecordedCount = 0;

  let hadir = 0;
  let sakit = 0;
  let izinSah = 0;
  let alpa = 0;
  let terlambat = 0;
  let studentsWithAttendance = 0;

  let totalUniquePassedVerses = 0;
  let totalSetoranEntries = 0;
  let totalMurajaahEntries = 0;
  let totalUnsyncedQueue = 0;
  let studentsWithTahfidz = 0;

  let totalValidRecords = 0;
  let totalFrequency = 0;
  let studentsWithHabituation = 0;
  const activityCounts = new Map<string, number>();

  let studentsWithKi1 = 0;
  let studentsWithKi2 = 0;
  let totalValidObservations = 0;
  let labelingWarningCount = 0;

  for (const r of rows) {
    const covered = r.calc.usedComponents.length + r.calc.exemptComponents.length;
    if (covered === 5) allFiveComplete += 1;
    else if (covered > 0) partiallyAvailable += 1;
    else btdAll += 1;

    if (r.calc.finalScore !== null && r.calc.wasRenormalized) renormalizedCount += 1;
    if (r.activeExemptions.length > 0) exemptedCount += 1;

    if (r.status === 'finalized') finalizedCount += 1;
    else if (r.status === 'approved') approvedCount += 1;
    else if (r.status === 'draft') draftCount += 1;
    else unrecordedCount += 1;

    if (r.stage3) {
      if (r.stage3.attendance.hasAttendanceData || r.stage3.attendance.hasLateData) {
        studentsWithAttendance += 1;
        hadir += r.stage3.attendance.hadir;
        sakit += r.stage3.attendance.sakit;
        izinSah += r.stage3.attendance.izinSah;
        alpa += r.stage3.attendance.alpa;
        terlambat += r.stage3.attendance.terlambat;
      }
      if (r.stage3.attitude.spiritualAverage !== null) studentsWithKi1 += 1;
      if (r.stage3.attitude.socialAverage !== null) studentsWithKi2 += 1;
      totalValidObservations += r.stage3.attitude.totalValidObservations;
      labelingWarningCount += r.stage3.labelingWarningCount;
    }

    if (r.stage4) {
      if (r.stage4.quantity.totalEntries > 0) studentsWithTahfidz += 1;
      totalUniquePassedVerses += r.stage4.quantity.uniquePassedVerses;
      totalSetoranEntries += r.stage4.quantity.setoranCount;
      totalMurajaahEntries += r.stage4.quantity.murajaahCount;
      totalUnsyncedQueue += r.stage4.sync.totalUnsynced;

      if (r.stage4.habituation.validRecords > 0) {
        studentsWithHabituation += 1;
        totalValidRecords += r.stage4.habituation.validRecords;
        totalFrequency += r.stage4.habituation.totalFrequency ?? 0;
        for (const act of r.stage4.habituation.byActivity) {
          activityCounts.set(
            act.activityName,
            (activityCounts.get(act.activityName) || 0) + act.recordCount
          );
        }
      }
    }
  }

  const topActivities = Array.from(activityCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 6);

  return {
    totalStudents: rows.length,
    overall,
    academic,
    attitude,
    discipline,
    tahfidz,
    habituation,
    completeness: {
      allFiveComplete,
      partiallyAvailable,
      btdAll,
      renormalizedCount,
      exemptedCount,
      finalizedCount,
      approvedCount,
      draftCount,
      unrecordedCount,
    },
    attendanceTotals: {
      hadir,
      sakit,
      izinSah,
      alpa,
      terlambat,
      studentsWithAttendance,
    },
    tahfidzTotals: {
      totalUniquePassedVerses,
      totalSetoranEntries,
      totalMurajaahEntries,
      totalUnsyncedQueue,
      studentsWithTahfidz,
    },
    habituationTotals: {
      totalValidRecords,
      totalFrequency,
      studentsWithHabituation,
      topActivities,
    },
    attitudeTotals: {
      studentsWithKi1,
      studentsWithKi2,
      totalValidObservations,
      labelingWarningCount,
    },
  };
}

export interface AnnualStudentRecapRow {
  student: Student;
  className: string;
  ganjil: FinalReportEngineRow | null;
  genap: FinalReportEngineRow | null;
  ganjilScore: number | null;
  genapScore: number | null;
  annualAverage: number | null;
  annualPredicateCode: FinalPredicateCode;
  annualPredicateLabel: string;
  /** Change from Ganjil to Genap (null if either semester is BTD). */
  progressionDelta: number | null;
  componentAverages: Record<GradebookComponentKey, number | null>;
  ganjilStatus: FinalReportEngineRow['status'] | 'btd';
  genapStatus: FinalReportEngineRow['status'] | 'btd';
  bothFinalized: boolean;
  annualDescription: string;
}

function meanAvailable(values: Array<number | null>): number | null {
  const valid = values.filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v)
  );
  if (valid.length === 0) return null;
  return roundTo(valid.reduce((acc, v) => acc + v, 0) / valid.length, 1);
}

/**
 * Generates strictly evidence-backed annual description without fabricating data.
 */
export function buildAnnualFactualDescription(params: {
  studentName: string;
  ganjilScore: number | null;
  genapScore: number | null;
  annualAverage: number | null;
  annualPredicateLabel: string;
  kktpThreshold: number;
  ganjilExemptCount: number;
  genapExemptCount: number;
}): string {
  const {
    studentName,
    ganjilScore,
    genapScore,
    annualAverage,
    annualPredicateLabel,
    kktpThreshold,
    ganjilExemptCount,
    genapExemptCount,
  } = params;

  if (ganjilScore === null && genapScore === null) {
    return `Belum tersedia data nilai akhir (BTD) pada Semester Ganjil maupun Semester Genap untuk ananda ${studentName}.`;
  }

  const parts: string[] = [];
  const semDetails: string[] = [];
  if (ganjilScore !== null) semDetails.push(`Semester Ganjil ${ganjilScore}`);
  else semDetails.push('Semester Ganjil BTD');
  if (genapScore !== null) semDetails.push(`Semester Genap ${genapScore}`);
  else semDetails.push('Semester Genap BTD');

  parts.push(
    `Rekapitulasi tahunan ananda ${studentName} berdasarkan bukti tersimpan mencatat ${semDetails.join(' dan ')}.`
  );

  if (annualAverage !== null) {
    const kktpNote =
      annualAverage >= kktpThreshold
        ? `memenuhi KKTP (${kktpThreshold})`
        : `masih memerlukan penguatan untuk mencapai KKTP (${kktpThreshold})`;
    parts.push(
      `Rerata tahunan dari semester berdata adalah ${annualAverage} (${annualPredicateLabel}), ${kktpNote}.`
    );
  }

  if (ganjilScore !== null && genapScore !== null) {
    const diff = roundTo(genapScore - ganjilScore, 1);
    if (diff > 0) {
      parts.push(`Terjadi peningkatan capaian sebesar +${diff} poin dari Ganjil ke Genap.`);
    } else if (diff < 0) {
      parts.push(`Terjadi penyesuaian capaian sebesar ${diff} poin dari Ganjil ke Genap.`);
    } else {
      parts.push('Capaian nilai akhir terpantau stabil pada kedua semester.');
    }
  } else {
    parts.push('Semester yang belum memiliki nilai (BTD) tidak dihitung nol dalam rerata tahunan.');
  }

  const totalEx = ganjilExemptCount + genapExemptCount;
  if (totalEx > 0) {
    parts.push(`Terdapat ${totalEx} catatan pengecualian komponen yang disetujui pada tahun pelajaran ini.`);
  }

  return parts.join(' ');
}

export function buildAnnualRecapRows(params: {
  students: Student[];
  classMap: Map<string, { name: string }>;
  ganjilRows: FinalReportEngineRow[];
  genapRows: FinalReportEngineRow[];
  kktpThreshold: number;
  classId?: string;
}): AnnualStudentRecapRow[] {
  const { students, classMap, ganjilRows, genapRows, kktpThreshold, classId } = params;
  const gMap = new Map(ganjilRows.map((r) => [r.student.id, r]));
  const gnMap = new Map(genapRows.map((r) => [r.student.id, r]));

  const scoped = students
    .filter((s) => s.isActive && (!classId || s.currentClassId === classId))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  return scoped.map((student) => {
    const ganjil = gMap.get(student.id) || null;
    const genap = gnMap.get(student.id) || null;
    const gScore = ganjil?.savedReport?.finalScore ?? ganjil?.calc.finalScore ?? null;
    const gnScore = genap?.savedReport?.finalScore ?? genap?.calc.finalScore ?? null;
    const annualAverage = meanAvailable([gScore, gnScore]);
    const pred = getAcademicPredicate(annualAverage);
    const progressionDelta =
      gScore !== null && gnScore !== null ? roundTo(gnScore - gScore, 1) : null;

    const componentAverages: Record<GradebookComponentKey, number | null> = {
      academic: meanAvailable([
        ganjil?.components.academic.score ?? null,
        genap?.components.academic.score ?? null,
      ]),
      attitude: meanAvailable([
        ganjil?.components.attitude.score ?? null,
        genap?.components.attitude.score ?? null,
      ]),
      discipline: meanAvailable([
        ganjil?.components.discipline.score ?? null,
        genap?.components.discipline.score ?? null,
      ]),
      tahfidz: meanAvailable([
        ganjil?.components.tahfidz.score ?? null,
        genap?.components.tahfidz.score ?? null,
      ]),
      habituation: meanAvailable([
        ganjil?.components.habituation.score ?? null,
        genap?.components.habituation.score ?? null,
      ]),
    };

    return {
      student,
      className:
        classMap.get(student.currentClassId)?.name || `Kelas ${student.currentGrade}`,
      ganjil,
      genap,
      ganjilScore: gScore,
      genapScore: gnScore,
      annualAverage,
      annualPredicateCode: pred.code,
      annualPredicateLabel: pred.label,
      progressionDelta,
      componentAverages,
      ganjilStatus: ganjil?.status ?? 'btd',
      genapStatus: genap?.status ?? 'btd',
      bothFinalized:
        ganjil?.status === 'finalized' && genap?.status === 'finalized',
      annualDescription: buildAnnualFactualDescription({
        studentName: student.fullName,
        ganjilScore: gScore,
        genapScore: gnScore,
        annualAverage,
        annualPredicateLabel: pred.label,
        kktpThreshold,
        ganjilExemptCount: ganjil?.activeExemptions.length ?? 0,
        genapExemptCount: genap?.activeExemptions.length ?? 0,
      }),
    };
  });
}

export interface ClassComparisonRow {
  classId: string;
  className: string;
  grade: number;
  studentCount: number;
  computedCount: number;
  btdCount: number;
  finalizedCount: number;
  averageFinal: number | null;
  averageAcademic: number | null;
  averageAttitude: number | null;
  averageDiscipline: number | null;
  averageTahfidz: number | null;
  averageHabituation: number | null;
  kktpPassRatePct: number | null;
  lockStatus: 'locked_all' | 'partial' | 'open';
}

export function buildClassComparisonRows(
  rows: FinalReportEngineRow[],
  kktpThreshold: number
): ClassComparisonRow[] {
  const byClass = new Map<string, FinalReportEngineRow[]>();
  for (const r of rows) {
    const list = byClass.get(r.student.currentClassId) || [];
    list.push(r);
    byClass.set(r.student.currentClassId, list);
  }

  return Array.from(byClass.entries())
    .map(([classId, list]) => {
      const first = list[0];
      const overall = computeDistributionStats(
        first.className,
        list.map((r) => r.calc.finalScore),
        kktpThreshold
      );
      const finalizedCount = list.filter((r) => r.status === 'finalized').length;
      const lockStatus: ClassComparisonRow['lockStatus'] =
        list.length > 0 && finalizedCount === list.length
          ? 'locked_all'
          : finalizedCount > 0
            ? 'partial'
            : 'open';

      return {
        classId,
        className: first.className,
        grade: first.student.currentGrade,
        studentCount: list.length,
        computedCount: overall.count,
        btdCount: overall.btdCount,
        finalizedCount,
        averageFinal: overall.mean,
        averageAcademic: meanAvailable(list.map((r) => r.components.academic.score)),
        averageAttitude: meanAvailable(list.map((r) => r.components.attitude.score)),
        averageDiscipline: meanAvailable(list.map((r) => r.components.discipline.score)),
        averageTahfidz: meanAvailable(list.map((r) => r.components.tahfidz.score)),
        averageHabituation: meanAvailable(list.map((r) => r.components.habituation.score)),
        kktpPassRatePct: overall.kktpPassRatePct,
        lockStatus,
      };
    })
    .sort((a, b) => a.grade - b.grade || a.className.localeCompare(b.className));
}

export interface SourceTraceabilityItem {
  component: GradebookComponentKey;
  label: string;
  score: number | null;
  configuredWeight: number;
  effectiveWeight: number;
  contribution: number | null;
  isExempt: boolean;
  exemptionReason: string;
  sourceModule: string;
  evidenceSummary: string;
  recordCount: number;
}

/**
 * Produces a complete, verifiable audit trail mapping a student's final score
 * back to its exact source records across Stages 2, 3, 4, and 5.
 */
export function buildStudentSourceTraceability(
  row: FinalReportEngineRow
): {
  items: SourceTraceabilityItem[];
  formulaText: string;
  configVersionLabel: string;
  savedSnapshot: GradebookFinalReport | null;
  traceHashCode: string;
} {
  const exemptionMap = new Map(
    row.activeExemptions.map((e) => [e.component, e.reason])
  );

  const items: SourceTraceabilityItem[] = GRADEBOOK_COMPONENTS.map((key) => {
    const comp = row.components[key];
    const isExempt = row.calc.exemptComponents.includes(key);
    let recordCount = 0;
    let sourceModule = comp.sourceLabel;

    if (key === 'academic') {
      recordCount = row.stage2?.completedSummativeCount ?? 0;
      sourceModule = 'Penilaian Akademik Sumatif (Tahap 2)';
    } else if (key === 'attitude') {
      recordCount = row.stage3?.attitude.totalValidObservations ?? 0;
      sourceModule = 'Observasi Sikap Spiritual & Sosial (Tahap 3)';
    } else if (key === 'discipline') {
      recordCount =
        (row.stage3?.attendance.totalRecorded ?? 0) +
        (row.stage3?.discipline.orderlinessCount ?? 0) +
        (row.stage3?.discipline.agreementCount ?? 0);
      sourceModule = 'Absensi & Rubrik Kedisiplinan (Tahap 3)';
    } else if (key === 'tahfidz') {
      recordCount = row.stage4?.quantity.totalEntries ?? 0;
      sourceModule = 'Jurnal Tahfidz Digital (Tahap 4)';
    } else if (key === 'habituation') {
      recordCount = row.stage4?.habituation.validRecords ?? 0;
      sourceModule = 'Catatan Pembiasaan Keagamaan (Tahap 4)';
    }

    return {
      component: key,
      label: COMPONENT_LABELS[key],
      score: comp.score,
      configuredWeight: row.calc.configuredWeights[key],
      effectiveWeight: row.calc.effectiveWeights[key],
      contribution: row.calc.contributions[key],
      isExempt,
      exemptionReason: exemptionMap.get(key) || '',
      sourceModule,
      evidenceSummary: comp.detailNote,
      recordCount,
    };
  });

  // Deterministic lightweight traceability code for printed A4 verification
  const rawSig = [
    row.student.id,
    row.savedReport?.semester || 'sem',
    row.savedReport?.revisionNumber || 0,
    row.calc.finalScore ?? 'BTD',
    ...items.map((i) => `${i.component}:${i.score ?? 'BTD'}:${i.recordCount}`),
  ].join('|');
  let hash = 2166136261;
  for (let i = 0; i < rawSig.length; i += 1) {
    hash ^= rawSig.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const traceHashCode = `PAI-${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;

  return {
    items,
    formulaText: row.calc.formulaText,
    configVersionLabel: row.savedReport
      ? `v${row.savedReport.configVersion} (${row.savedReport.weightSummary})`
      : row.calc.effectiveWeightsSummary,
    savedSnapshot: row.savedReport,
    traceHashCode,
  };
}

/**
 * Generates RFC 4180 UTF-8 CSV with Excel formula-injection neutralization.
 */
export function buildCsvContent(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
  sanitizeCell: (v: string) => string
): string {
  const escapeCsv = (raw: string | number | null | undefined): string => {
    if (raw === null || raw === undefined) return 'BTD';
    const str = typeof raw === 'number' ? String(raw) : sanitizeCell(String(raw));
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map((h) => escapeCsv(h)).join(','),
    ...rows.map((r) => r.map((cell) => escapeCsv(cell)).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

export function generateReportArchiveNumber(params: {
  academicYearName: string;
  semester: ReportPeriodScope;
  classLabel: string;
  dateIso: string;
}): string {
  const yearSlug = (params.academicYearName || 'TA').replace(/[^0-9]/g, '').slice(0, 8) || '0000';
  const semCode =
    params.semester === 'ganjil' ? 'GJL' : params.semester === 'genap' ? 'GNP' : 'THN';
  const clsSlug =
    params.classLabel
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8) || 'ALL';
  const dateCompact = (params.dateIso || '2026-01-01').replace(/-/g, '').slice(0, 8);
  return `LAP-PAI/${yearSlug}/${semCode}/${clsSlug}/${dateCompact}`;
}
