import {
  TAHFIDZ_PASSING_SCORE,
  TAHFIDZ_PREDICATE_LABELS,
} from './constants';
import { getSurahMeta } from './quranSurahs';
import { detectLabelingTerms } from './attitudeUtils';
import {
  HABITUATION_STATUS_LABELS,
} from './gradeImportUtils';
import {
  countCoveredTargetVerses,
  countUniquePassedVerses,
  countUniqueTargetVerses,
  extractPendingTahfidzItems,
  score100ToLevel4,
} from './tahfidzUtils';
import type {
  ClassRoom,
  HabituationParticipationStatus,
  HabituationRecord,
  OfflineQueueItem,
  SemesterType,
  Student,
  TahfidzPredicate,
  TahfidzRecord,
  TahfidzTarget,
} from '../types';

export type TahfidzPeriodScope = SemesterType | 'tahunan';

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function averageOrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return round1(sum / values.length);
}

function average2OrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return round2(sum / values.length);
}

export function getTahfidzPredicate(score100: number | null): TahfidzPredicate | null {
  if (score100 === null || !Number.isFinite(score100)) return null;
  if (score100 >= 90) return 'mumtaz';
  if (score100 >= 82) return 'jayyid_jiddan';
  if (score100 >= 75) return 'jayyid';
  if (score100 >= 65) return 'maqbul';
  return 'perlu_bimbingan';
}

export const HABITUATION_QUALITY_LABELS: Record<1 | 2 | 3 | 4, string> = {
  4: 'Sangat Baik / Membudaya',
  3: 'Baik / Sering',
  2: 'Mulai Konsisten',
  1: 'Perlu Bimbingan',
};

export const HABITUATION_QUICK_EVIDENCE = [
  'Hadir tepat waktu dan mengikuti kegiatan dengan tertib.',
  'Menunjukkan kemandirian tanpa perlu diingatkan berulang kali.',
  'Aktif memimpin atau mengajak teman mengikuti pembiasaan.',
  'Membawa perlengkapan ibadah/mushaf secara lengkap.',
  'Masih perlu pendampingan dan pengingat secara bertahap.',
  'Mengikuti kegiatan dengan baik setelah diberi arahan guru.',
] as const;

export interface TahfidzQuantityMetrics {
  /** Number of confirmed 'setoran' (ziyadah) entries. */
  setoranCount: number;
  /** Number of confirmed 'murajaah' (review) entries. */
  murajaahCount: number;
  /** Total confirmed entries (setoran + murajaah). */
  totalEntries: number;
  /** Number of passed 'setoran' entries. */
  passedSetoranCount: number;
  /** Number of 'setoran' entries needing repeat ('ulang'). */
  repeatSetoranCount: number;
  /** Unique passed verses across surahs (repeat deposits never double-counted). */
  uniquePassedVerses: number;
  /** Raw sum of verses across all setoran entries (shows practice volume). */
  totalSubmittedVerses: number;
  /** Raw sum of verses across all murajaah entries. */
  totalMurajaahVerses: number;
  /** Unique surah numbers touched with at least one passed setoran. */
  surahsPassed: number[];
  /** Unique surah names touched (ordered by surah number). */
  surahNamesPassed: string[];
  /** Surah numbers where ALL verses 1..totalVerses are passed. */
  completedSurahs: number[];
  /** Surah names fully completed. */
  completedSurahNames: string[];
  /** Unique target verses applicable to this student. */
  targetVerseCount: number;
  /** Target verses covered by unique passed verses. */
  coveredTargetVerses: number;
  /** Percentage of target verses covered (null when NO target exists — NEVER 0 on missing target). */
  targetCompletionPct: number | null;
  /** Latest confirmed deposit date (YYYY-MM-DD) or empty string. */
  latestDate: string;
}

export interface TahfidzQualityAspect {
  key: 'fluency' | 'accuracy' | 'tajwid' | 'makhraj' | 'adab';
  label: string;
  avg100: number | null;
  avg4: number | null;
}

export interface TahfidzQualityMetrics {
  /** Overall average quality score (0..100) across confirmed records — null if BTD. */
  overallAverage100: number | null;
  /** Overall average converted to 1..4 scale — null if BTD. */
  overallAverage4: number | null;
  /** Average quality specifically for setoran (ziyadah) entries — null if none. */
  setoranAverage100: number | null;
  /** Average quality specifically for murajaah entries — null if none. */
  murajaahAverage100: number | null;
  /** Predicate label key — null if BTD. */
  predicate: TahfidzPredicate | null;
  /** Per-component averages (null if no records). */
  aspects: {
    fluency: TahfidzQualityAspect;
    accuracy: TahfidzQualityAspect;
    tajwid: TahfidzQualityAspect;
    makhraj: TahfidzQualityAspect;
    adab: TahfidzQualityAspect;
  };
  /** Pass rate among confirmed setoran entries — null if no setoran entries. */
  passRatePct: number | null;
  /** Strongest aspect label(s) when data exists. */
  strongestAspectLabels: string[];
  /** Aspect label(s) needing gentle reinforcement when avg < passingScore. */
  reinforcementAspectLabels: string[];
  /** Up to 3 factual examiner notes. */
  recentNotes: Array<{ date: string; surah: string; note: string }>;
  /** Flagged labeling words in examiner notes. */
  labelingWarnings: string[];
}

export interface TahfidzPendingSyncInfo {
  pendingCount: number;
  failedCount: number;
  conflictCount: number;
  totalUnsynced: number;
  items: Array<{
    documentId: string;
    operation: string;
    status: string;
    date: string;
    entryType: 'setoran' | 'murajaah';
    surahLabel: string;
    scorePreview: number;
  }>;
}

export interface HabituationSummaryMetrics {
  totalRecords: number;
  validRecords: number;
  btdRecords: number;
  /** Sum of recorded frequencies across valid records — null if no valid records. */
  totalFrequency: number | null;
  /** Count per participation status. */
  statusCounts: Record<HabituationParticipationStatus, number>;
  /** Dominant status among valid records, or 'btd' when no valid records exist. */
  dominantStatus: HabituationParticipationStatus;
  /** Mean quality score (1..4) across scored non-BTD records — null if BTD. */
  qualityAverage4: number | null;
  /** Unique activity names recorded (non-BTD). */
  activitiesCovered: string[];
  /** Latest recorded date (YYYY-MM-DD) or empty string. */
  latestDate: string;
  /** Up to 4 factual evidence excerpts from teacher notes. */
  evidenceExcerpts: Array<{
    date: string;
    activityName: string;
    status: HabituationParticipationStatus;
    frequency: number;
    evidence: string;
  }>;
  /** Breakdown by activity name. */
  byActivity: Array<{
    activityName: string;
    recordCount: number;
    totalFrequency: number;
    dominantStatus: HabituationParticipationStatus;
    qualityAverage4: number | null;
    latestDate: string;
  }>;
  /** Flagged labeling terms inside habituation evidence notes. */
  labelingWarnings: string[];
}

export interface Stage4DescriptionDraft {
  tahfidzQuantityText: string;
  tahfidzQualityText: string;
  habituationText: string;
  combinedText: string;
  hasAnyData: boolean;
  hasSufficientEvidence: boolean;
}

export interface IntegratedStudentStage4Row {
  studentId: string;
  studentName: string;
  nis: string;
  nisn: string;
  classId: string;
  className: string;
  grade: number;
  quantity: TahfidzQuantityMetrics;
  quality: TahfidzQualityMetrics;
  sync: TahfidzPendingSyncInfo;
  habituation: HabituationSummaryMetrics;
  description: Stage4DescriptionDraft;
  records: TahfidzRecord[];
  habituationRecords: HabituationRecord[];
  dataStatus: 'lengkap' | 'sebagian' | 'btd';
}

export interface Stage4OverviewStats {
  totalStudents: number;
  studentsWithTahfidz: number;
  studentsWithTarget: number;
  studentsMeetingTarget: number;
  studentsWithHabituation: number;
  studentsWithBoth: number;
  studentsBtdAll: number;
  totalPassedUniqueVerses: number;
  totalSetoranEntries: number;
  totalMurajaahEntries: number;
  averageQuality100: number | null;
  averageTargetPct: number | null;
  averageHabituationQuality4: number | null;
  totalHabituationRecords: number;
  totalUnsyncedTahfidzQueue: number;
  failedOrConflictSyncCount: number;
}

function getDominantStatus(
  counts: Record<HabituationParticipationStatus, number>
): HabituationParticipationStatus {
  const ordered: HabituationParticipationStatus[] = [
    'rutin',
    'sering',
    'mulai',
    'perlu_bimbingan',
  ];
  let best: HabituationParticipationStatus = 'btd';
  let bestCount = 0;
  for (const status of ordered) {
    if (counts[status] > bestCount) {
      best = status;
      bestCount = counts[status];
    }
  }
  return best;
}

function computeCompletedSurahs(records: TahfidzRecord[]): {
  surahsPassed: number[];
  surahNamesPassed: string[];
  completedSurahs: number[];
  completedSurahNames: string[];
} {
  const versesBySurah = new Map<number, Set<number>>();
  for (const r of records) {
    if (r.entryType === 'setoran' && r.status === 'lulus') {
      const set = versesBySurah.get(r.surahNumber) || new Set<number>();
      for (let v = r.startVerse; v <= r.endVerse; v += 1) {
        set.add(v);
      }
      versesBySurah.set(r.surahNumber, set);
    }
  }

  const surahsPassed = Array.from(versesBySurah.keys()).sort((a, b) => a - b);
  const surahNamesPassed = surahsPassed.map(
    (n) => getSurahMeta(n)?.nameLatin || `Surah ${n}`
  );
  const completedSurahs: number[] = [];
  for (const surahNumber of surahsPassed) {
    const meta = getSurahMeta(surahNumber);
    const covered = versesBySurah.get(surahNumber);
    if (meta && covered && covered.size >= meta.totalVerses) {
      completedSurahs.push(surahNumber);
    }
  }
  const completedSurahNames = completedSurahs.map(
    (n) => getSurahMeta(n)?.nameLatin || `Surah ${n}`
  );

  return {
    surahsPassed,
    surahNamesPassed,
    completedSurahs,
    completedSurahNames,
  };
}

export function computeTahfidzQuantityMetrics(
  records: TahfidzRecord[],
  applicableTargets: TahfidzTarget[]
): TahfidzQuantityMetrics {
  const setoranRecords = records.filter((r) => r.entryType === 'setoran');
  const murajaahRecords = records.filter((r) => r.entryType === 'murajaah');
  const passedSetoran = setoranRecords.filter((r) => r.status === 'lulus');
  const repeatSetoran = setoranRecords.filter((r) => r.status === 'ulang');

  const uniquePassedVerses = countUniquePassedVerses(records);
  const totalSubmittedVerses = setoranRecords.reduce(
    (sum, r) => sum + Math.max(0, r.verseCount || r.endVerse - r.startVerse + 1),
    0
  );
  const totalMurajaahVerses = murajaahRecords.reduce(
    (sum, r) => sum + Math.max(0, r.verseCount || r.endVerse - r.startVerse + 1),
    0
  );

  const surahStats = computeCompletedSurahs(records);
  const targetVerseCount = countUniqueTargetVerses(applicableTargets);
  const coveredTargetVerses = countCoveredTargetVerses(applicableTargets, records);
  const targetCompletionPct =
    targetVerseCount > 0
      ? round1(Math.min(100, (coveredTargetVerses / targetVerseCount) * 100))
      : null;

  let latestDate = '';
  for (const r of records) {
    if (r.date && r.date > latestDate) latestDate = r.date;
  }

  return {
    setoranCount: setoranRecords.length,
    murajaahCount: murajaahRecords.length,
    totalEntries: records.length,
    passedSetoranCount: passedSetoran.length,
    repeatSetoranCount: repeatSetoran.length,
    uniquePassedVerses,
    totalSubmittedVerses,
    totalMurajaahVerses,
    ...surahStats,
    targetVerseCount,
    coveredTargetVerses,
    targetCompletionPct,
    latestDate,
  };
}

export function computeTahfidzQualityMetrics(
  records: TahfidzRecord[],
  passingScore: number = TAHFIDZ_PASSING_SCORE
): TahfidzQualityMetrics {
  const aspectAvg100 = (
    key: 'fluencyScore' | 'accuracyScore' | 'tajwidScore' | 'makhrajScore' | 'adabScore'
  ) => averageOrNull(records.map((r) => r[key]));

  const makeAspect = (
    key: TahfidzQualityAspect['key'],
    label: string,
    scoreKey: 'fluencyScore' | 'accuracyScore' | 'tajwidScore' | 'makhrajScore' | 'adabScore'
  ): TahfidzQualityAspect => {
    const avg100 = aspectAvg100(scoreKey);
    const avg4 = avg100 === null ? null : round2(avg100 / 25);
    return { key, label, avg100, avg4 };
  };

  const aspects = {
    fluency: makeAspect('fluency', 'Kelancaran', 'fluencyScore'),
    accuracy: makeAspect('accuracy', 'Ketepatan Hafalan', 'accuracyScore'),
    tajwid: makeAspect('tajwid', 'Tajwid', 'tajwidScore'),
    makhraj: makeAspect('makhraj', 'Makhraj', 'makhrajScore'),
    adab: makeAspect('adab', 'Adab', 'adabScore'),
  };

  const overallAverage100 = averageOrNull(records.map((r) => r.averageScore));
  const overallAverage4 =
    overallAverage100 === null ? null : round2(overallAverage100 / 25);

  const setoranRecords = records.filter((r) => r.entryType === 'setoran');
  const murajaahRecords = records.filter((r) => r.entryType === 'murajaah');
  const setoranAverage100 = averageOrNull(setoranRecords.map((r) => r.averageScore));
  const murajaahAverage100 = averageOrNull(murajaahRecords.map((r) => r.averageScore));

  const passRatePct =
    setoranRecords.length > 0
      ? round1(
          (setoranRecords.filter((r) => r.status === 'lulus').length /
            setoranRecords.length) *
            100
        )
      : null;

  const aspectList = Object.values(aspects).filter(
    (a): a is TahfidzQualityAspect & { avg100: number } => a.avg100 !== null
  );
  const strongestAspectLabels: string[] = [];
  const reinforcementAspectLabels: string[] = [];
  if (aspectList.length > 0) {
    const maxVal = Math.max(...aspectList.map((a) => a.avg100));
    if (maxVal >= passingScore) {
      for (const a of aspectList) {
        if (a.avg100 === maxVal && strongestAspectLabels.length < 2) {
          strongestAspectLabels.push(a.label);
        }
      }
    }
    for (const a of aspectList) {
      if (a.avg100 < passingScore) {
        reinforcementAspectLabels.push(a.label);
      }
    }
  }

  const recentNotes = records
    .filter((r) => r.notes && r.notes.trim().length > 0)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3)
    .map((r) => ({
      date: r.date,
      surah: `${r.surahName} ${r.startVerse}–${r.endVerse}`,
      note: r.notes.trim(),
    }));

  const warningsSet = new Set<string>();
  for (const r of records) {
    if (!r.notes) continue;
    for (const w of detectLabelingTerms(r.notes)) {
      warningsSet.add(w);
    }
  }

  return {
    overallAverage100,
    overallAverage4,
    setoranAverage100,
    murajaahAverage100,
    predicate: getTahfidzPredicate(overallAverage100),
    aspects,
    passRatePct,
    strongestAspectLabels,
    reinforcementAspectLabels,
    recentNotes,
    labelingWarnings: Array.from(warningsSet),
  };
}

export function computeHabituationMetrics(
  records: HabituationRecord[]
): HabituationSummaryMetrics {
  const statusCounts: Record<HabituationParticipationStatus, number> = {
    rutin: 0,
    sering: 0,
    mulai: 0,
    perlu_bimbingan: 0,
    btd: 0,
  };

  for (const r of records) {
    statusCounts[r.participationStatus] =
      (statusCounts[r.participationStatus] || 0) + 1;
  }

  const validRecords = records.filter((r) => r.participationStatus !== 'btd');
  const btdRecords = records.length - validRecords.length;
  const totalFrequency =
    validRecords.length > 0
      ? validRecords.reduce((sum, r) => sum + Math.max(0, r.frequency || 0), 0)
      : null;

  const qualityValues = validRecords
    .map((r) => r.qualityScore)
    .filter((q): q is number => q !== null && Number.isFinite(q));
  const qualityAverage4 = average2OrNull(qualityValues);

  const activityMap = new Map<string, HabituationRecord[]>();
  let latestDate = '';
  const warningsSet = new Set<string>();

  for (const r of records) {
    if (r.date && r.date > latestDate) latestDate = r.date;
    if (r.notes) {
      for (const w of detectLabelingTerms(r.notes)) {
        warningsSet.add(w);
      }
    }
    if (r.participationStatus === 'btd') continue;
    const key = r.activityName.trim();
    const arr = activityMap.get(key) || [];
    arr.push(r);
    activityMap.set(key, arr);
  }

  const byActivity = Array.from(activityMap.entries())
    .map(([activityName, items]) => {
      const actCounts: Record<HabituationParticipationStatus, number> = {
        rutin: 0,
        sering: 0,
        mulai: 0,
        perlu_bimbingan: 0,
        btd: 0,
      };
      let actFreq = 0;
      let actLatest = '';
      const actScores: number[] = [];
      for (const item of items) {
        actCounts[item.participationStatus] += 1;
        actFreq += Math.max(0, item.frequency || 0);
        if (item.date > actLatest) actLatest = item.date;
        if (item.qualityScore !== null && Number.isFinite(item.qualityScore)) {
          actScores.push(item.qualityScore);
        }
      }
      return {
        activityName,
        recordCount: items.length,
        totalFrequency: actFreq,
        dominantStatus: getDominantStatus(actCounts),
        qualityAverage4: average2OrNull(actScores),
        latestDate: actLatest,
      };
    })
    .sort((a, b) => a.activityName.localeCompare(b.activityName, 'id'));

  const evidenceExcerpts = validRecords
    .filter((r) => r.notes && r.notes.trim().length > 0)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4)
    .map((r) => ({
      date: r.date,
      activityName: r.activityName,
      status: r.participationStatus,
      frequency: r.frequency,
      evidence: r.notes.trim(),
    }));

  return {
    totalRecords: records.length,
    validRecords: validRecords.length,
    btdRecords,
    totalFrequency,
    statusCounts,
    dominantStatus: getDominantStatus(statusCounts),
    qualityAverage4,
    activitiesCovered: byActivity.map((b) => b.activityName),
    latestDate,
    evidenceExcerpts,
    byActivity,
    labelingWarnings: Array.from(warningsSet),
  };
}

export function generateTahfidzHabituationDescription(params: {
  studentName: string;
  quantity: TahfidzQuantityMetrics;
  quality: TahfidzQualityMetrics;
  habituation: HabituationSummaryMetrics;
  sync: TahfidzPendingSyncInfo;
}): Stage4DescriptionDraft {
  const { studentName, quantity, quality, habituation, sync } = params;

  // 1. Kuantitas Hafalan
  let tahfidzQuantityText: string;
  if (quantity.totalEntries === 0) {
    tahfidzQuantityText = sync.totalUnsynced > 0
      ? `Belum ada setoran terkonfirmasi server untuk ${studentName} (terdapat ${sync.totalUnsynced} catatan menunggu sinkronisasi dari Jurnal Tahfidz Digital).`
      : `Belum ada data setoran tahfidz tercatat (BTD) untuk ${studentName} pada periode ini.`;
  } else {
    const parts: string[] = [];
    parts.push(
      `${studentName} telah mengikuti ${quantity.setoranCount} kali setoran baru dan ${quantity.murajaahCount} kali murajaah`
    );
    if (quantity.uniquePassedVerses > 0) {
      parts.push(
        `dengan capaian ${quantity.uniquePassedVerses} ayat unik lulus (${quantity.surahNamesPassed.slice(0, 4).join(', ')}${quantity.surahNamesPassed.length > 4 ? ', dll.' : ''})`
      );
    } else {
      parts.push('dan saat ini masih dalam tahap penguatan sebelum ayat dinyatakan lulus');
    }
    let sentence = parts.join(' ') + '.';
    if (quantity.completedSurahNames.length > 0) {
      sentence += ` Surah yang telah tuntas: ${quantity.completedSurahNames.slice(0, 4).join(', ')}.`;
    }
    if (quantity.targetCompletionPct !== null) {
      sentence += ` Capaian terhadap target hafalan: ${quantity.coveredTargetVerses}/${quantity.targetVerseCount} ayat (${quantity.targetCompletionPct}%).`;
    } else {
      sentence += ' Target hafalan untuk siswa/kelas ini belum ditetapkan.';
    }
    tahfidzQuantityText = sentence;
  }

  // 2. Kualitas Hafalan
  let tahfidzQualityText: string;
  if (quality.overallAverage100 === null || !quality.predicate) {
    tahfidzQualityText = `Kualitas hafalan ${studentName} belum dapat disimpulkan karena belum ada setoran terverifikasi (BTD).`;
  } else {
    const predLabel = TAHFIDZ_PREDICATE_LABELS[quality.predicate];
    let sentence = `Kualitas hafalan rata-rata berada pada nilai ${quality.overallAverage100} (setara level ${score100ToLevel4(quality.overallAverage100)}/4, predikat ${predLabel}).`;
    if (quality.strongestAspectLabels.length > 0) {
      sentence += ` Aspek yang menonjol: ${quality.strongestAspectLabels.join(' dan ')}.`;
    }
    if (quality.reinforcementAspectLabels.length > 0) {
      sentence += ` Aspek yang perlu penguatan bertahap: ${quality.reinforcementAspectLabels.join(', ')}.`;
    }
    if (quality.recentNotes.length > 0) {
      sentence += ` Catatan penyimak terbaru: "${quality.recentNotes[0].note}".`;
    }
    tahfidzQualityText = sentence;
  }

  // 3. Pembiasaan Keagamaan
  let habituationText: string;
  if (habituation.validRecords === 0) {
    habituationText = `Data pembiasaan keagamaan untuk ${studentName} belum tersedia (BTD) pada periode ini.`;
  } else {
    const domLabel = HABITUATION_STATUS_LABELS[habituation.dominantStatus];
    const actList = habituation.activitiesCovered.slice(0, 4).join(', ');
    let sentence = `Dalam pembiasaan keagamaan (${actList}${habituation.activitiesCovered.length > 4 ? ', dll.' : ''}), partisipasi ${studentName} berada pada kategori ${domLabel} dengan total frekuensi ${habituation.totalFrequency ?? 0} kali`;
    if (habituation.qualityAverage4 !== null) {
      sentence += ` dan rata-rata kualitas ${habituation.qualityAverage4}/4`;
    }
    sentence += '.';
    if (habituation.evidenceExcerpts.length > 0) {
      sentence += ` Bukti pengamatan: "${habituation.evidenceExcerpts[0].evidence}".`;
    }
    habituationText = sentence;
  }

  const combinedText = [tahfidzQuantityText, tahfidzQualityText, habituationText].join(' ');
  const hasAnyData = quantity.totalEntries > 0 || habituation.validRecords > 0;
  const hasSufficientEvidence =
    quantity.totalEntries > 0 && habituation.validRecords > 0;

  return {
    tahfidzQuantityText,
    tahfidzQualityText,
    habituationText,
    combinedText,
    hasAnyData,
    hasSufficientEvidence,
  };
}

export function buildIntegratedTahfidzHabituationRecap(params: {
  students: Student[];
  classes: ClassRoom[];
  tahfidzTargets: TahfidzTarget[];
  tahfidzRecords: TahfidzRecord[];
  habituationRecords: HabituationRecord[];
  syncItems?: OfflineQueueItem[];
  academicYearId?: string;
  periodScope: TahfidzPeriodScope;
  classIdFilter?: string;
  passingScore?: number;
}): IntegratedStudentStage4Row[] {
  const {
    students,
    classes,
    tahfidzTargets,
    tahfidzRecords,
    habituationRecords,
    syncItems = [],
    academicYearId,
    periodScope,
    classIdFilter,
    passingScore = TAHFIDZ_PASSING_SCORE,
  } = params;

  const classMap = new Map(classes.map((c) => [c.id, c]));
  const inPeriod = (sem: SemesterType) =>
    periodScope === 'tahunan' || sem === periodScope;

  const scopedRecords = tahfidzRecords.filter((r) => inPeriod(r.semester));
  const scopedTargets = tahfidzTargets.filter(
    (t) => t.semester === 'tahunan' || inPeriod(t.semester)
  );
  const scopedHabituation = habituationRecords.filter((h) => inPeriod(h.semester));

  // Extract unsynced offline Tahfidz Digital queue entries WITHOUT mixing them into confirmed averages
  const pendingQueue = extractPendingTahfidzItems(syncItems, academicYearId).filter(
    (q) => inPeriod(q.data.input.semester)
  );

  const activeStudents = students
    .filter((s) => s.isActive && (!classIdFilter || s.currentClassId === classIdFilter))
    .sort((a, b) => {
      if (a.currentGrade !== b.currentGrade) return a.currentGrade - b.currentGrade;
      return a.fullName.localeCompare(b.fullName, 'id');
    });

  return activeStudents.map((stu) => {
    const stuRecords = scopedRecords
      .filter((r) => r.studentId === stu.id)
      .sort((a, b) => b.date.localeCompare(a.date));

    const stuTargets = scopedTargets.filter(
      (t) =>
        (t.scope === 'class' && t.classId === stu.currentClassId) ||
        (t.scope === 'student' && t.studentId === stu.id)
    );

    const stuHabituation = scopedHabituation
      .filter((h) => h.studentId === stu.id)
      .sort((a, b) => b.date.localeCompare(a.date));

    const stuPending = pendingQueue.filter(
      (q) => q.data.input.studentId === stu.id
    );
    const sync: TahfidzPendingSyncInfo = {
      pendingCount: stuPending.filter((q) => q.status === 'pending').length,
      failedCount: stuPending.filter((q) => q.status === 'failed').length,
      conflictCount: stuPending.filter((q) => q.status === 'conflict').length,
      totalUnsynced: stuPending.length,
      items: stuPending.map((q) => {
        const surahMeta = getSurahMeta(q.data.input.surahNumber);
        const surahName =
          q.data.surahName ||
          surahMeta?.nameLatin ||
          `Surah ${q.data.input.surahNumber}`;
        const rawAvg =
          q.data.averageScore ??
          round1(
            (q.data.input.fluencyScore +
              q.data.input.accuracyScore +
              q.data.input.tajwidScore +
              q.data.input.makhrajScore +
              q.data.input.adabScore) /
              5
          );
        return {
          documentId: q.documentId,
          operation: q.operation,
          status: q.status,
          date: q.data.input.date,
          entryType: q.data.input.entryType,
          surahLabel: `${surahName} : ${q.data.input.startVerse}–${q.data.input.endVerse}`,
          scorePreview: rawAvg,
        };
      }),
    };

    const quantity = computeTahfidzQuantityMetrics(stuRecords, stuTargets);
    const quality = computeTahfidzQualityMetrics(stuRecords, passingScore);
    const habituation = computeHabituationMetrics(stuHabituation);
    const description = generateTahfidzHabituationDescription({
      studentName: stu.fullName,
      quantity,
      quality,
      habituation,
      sync,
    });

    const dataStatus: IntegratedStudentStage4Row['dataStatus'] =
      quantity.totalEntries > 0 && habituation.validRecords > 0
        ? 'lengkap'
        : quantity.totalEntries > 0 || habituation.validRecords > 0
          ? 'sebagian'
          : 'btd';

    return {
      studentId: stu.id,
      studentName: stu.fullName,
      nis: stu.nis,
      nisn: stu.nisn,
      classId: stu.currentClassId,
      className:
        classMap.get(stu.currentClassId)?.name || `Kelas ${stu.currentGrade}`,
      grade: stu.currentGrade,
      quantity,
      quality,
      sync,
      habituation,
      description,
      records: stuRecords,
      habituationRecords: stuHabituation,
      dataStatus,
    };
  });
}

export function computeStage4OverviewStats(
  rows: IntegratedStudentStage4Row[]
): Stage4OverviewStats {
  const withTahfidz = rows.filter((r) => r.quantity.totalEntries > 0);
  const withTarget = rows.filter((r) => r.quantity.targetCompletionPct !== null);
  const withHab = rows.filter((r) => r.habituation.validRecords > 0);
  const qualityValues = withTahfidz
    .map((r) => r.quality.overallAverage100)
    .filter((v): v is number => v !== null);
  const targetValues = withTarget
    .map((r) => r.quantity.targetCompletionPct)
    .filter((v): v is number => v !== null);
  const habQualityValues = withHab
    .map((r) => r.habituation.qualityAverage4)
    .filter((v): v is number => v !== null);

  return {
    totalStudents: rows.length,
    studentsWithTahfidz: withTahfidz.length,
    studentsWithTarget: withTarget.length,
    studentsMeetingTarget: withTarget.filter(
      (r) => (r.quantity.targetCompletionPct ?? 0) >= 100
    ).length,
    studentsWithHabituation: withHab.length,
    studentsWithBoth: rows.filter((r) => r.dataStatus === 'lengkap').length,
    studentsBtdAll: rows.filter((r) => r.dataStatus === 'btd').length,
    totalPassedUniqueVerses: rows.reduce(
      (sum, r) => sum + r.quantity.uniquePassedVerses,
      0
    ),
    totalSetoranEntries: rows.reduce((sum, r) => sum + r.quantity.setoranCount, 0),
    totalMurajaahEntries: rows.reduce(
      (sum, r) => sum + r.quantity.murajaahCount,
      0
    ),
    averageQuality100: averageOrNull(qualityValues),
    averageTargetPct: averageOrNull(targetValues),
    averageHabituationQuality4: average2OrNull(habQualityValues),
    totalHabituationRecords: rows.reduce(
      (sum, r) => sum + r.habituation.validRecords,
      0
    ),
    totalUnsyncedTahfidzQueue: rows.reduce(
      (sum, r) => sum + r.sync.totalUnsynced,
      0
    ),
    failedOrConflictSyncCount: rows.reduce(
      (sum, r) => sum + r.sync.failedCount + r.sync.conflictCount,
      0
    ),
  };
}

export function validateHabituationEntry(input: {
  activityName: string;
  date: string;
  participationStatus: HabituationParticipationStatus;
  frequency: number;
  qualityScore: number | null;
  notes: string;
}): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const actLen = input.activityName.trim().length;
  if (actLen < 2 || actLen > 120) {
    errors.activityName = 'Nama kegiatan pembiasaan wajib 2–120 karakter.';
  }
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.date.trim())) {
    errors.date = 'Tanggal wajib berformat YYYY-MM-DD.';
  }
  if (
    !Number.isInteger(input.frequency) ||
    input.frequency < 0 ||
    input.frequency > 366
  ) {
    errors.frequency = 'Frekuensi harus bilangan bulat antara 0 dan 366.';
  }
  if (input.participationStatus !== 'btd' && input.qualityScore !== null) {
    if (
      !Number.isInteger(input.qualityScore) ||
      input.qualityScore < 1 ||
      input.qualityScore > 4
    ) {
      errors.qualityScore = 'Skor kualitas harus 1–4 atau BTD.';
    }
  }
  if (input.notes.trim().length > 400) {
    errors.notes = 'Bukti / catatan maksimal 400 karakter.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}
