import { QURAN_SURAHS, formatSurahRange, getSurahMeta } from './quranSurahs';
import type {
  Student,
  TahfidzPracticeNote,
  TahfidzProgram,
  TahfidzProgramSegment,
  TahfidzRecord,
  TahfidzStageStatus,
  TahfidzStageVerification,
  TahfidzTarget,
  TahfidzTargetKind,
  TahfidzTargetStatus,
} from '../types';

/**
 * Urutan standar hafalan Juz 30 SDN 3 Genteng Wetan (surah pendek -> panjang).
 * Menggunakan nomor surah resmi dari master `QURAN_SURAHS` (tanpa duplikasi data master).
 * Catatan: Surah 94 pada master database bernama resmi Kemenag RI "Asy-Syarh" (dikenal juga Al-Insyirah).
 */
export const JUZ_30_STANDARD_ORDER: readonly number[] = [
  114, 113, 112, 111, 110, 109, 108, 107, 106, 105,
  104, 103, 102, 101, 100, 99, 98, 97, 96, 95,
  94, 93, 92, 91, 90, 89, 88, 87, 86, 85,
  84, 83, 82, 81, 80, 79, 78,
];

export const JUZ_29_STANDARD_ORDER: readonly number[] = [
  67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77,
];

export const TAHFIDZ_TARGET_KIND_LABELS: Record<TahfidzTargetKind, string> = {
  reguler: 'Target Reguler',
  penyesuaian: 'Penyesuaian Target Kelas',
  tambahan: 'Target Tambahan',
  lanjutan: 'Target Lanjutan',
  penguatan: 'Penguatan Hafalan',
  murajaah: 'Target Murajaah',
};

export const TAHFIDZ_TARGET_STATUS_META: Record<
  TahfidzTargetStatus,
  { label: string; badgeClass: string; description: string }
> = {
  belum_dimulai: {
    label: 'Belum Dimulai',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    description: 'Target aktif dan siap dimulai latihannya di rumah.',
  },
  sedang_dipelajari: {
    label: 'Sedang Dipelajari',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    description: 'Ananda sedang berlatih menghafal target ini.',
  },
  siap_disetorkan: {
    label: 'Siap Disetorkan (Info Rumah)',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    description: 'Laporan latihan orang tua bahwa ananda siap menyetor. Belum dinilai resmi guru.',
  },
  menunggu_pemeriksaan: {
    label: 'Menunggu Pemeriksaan Guru',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    description: 'Menunggu pemeriksaan/verifikasi resmi dari Guru PAI.',
  },
  terverifikasi: {
    label: 'Terverifikasi',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    description: 'Seluruh ayat target telah lulus dan terverifikasi oleh Guru PAI.',
  },
  perlu_penguatan: {
    label: 'Perlu Penguatan',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    description: 'Sebagian ayat masih perlu diulang agar lebih lancar sebelum tuntas.',
  },
};

export const TAHFIDZ_STAGE_STATUS_META: Record<
  TahfidzStageStatus,
  { label: string; badgeClass: string }
> = {
  sedang_menghafal: {
    label: 'Sedang Menghafal',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  menunggu_verifikasi: {
    label: 'Menunggu Verifikasi Guru',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  terverifikasi: {
    label: 'Terverifikasi Selesai',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  perlu_penguatan: {
    label: 'Perlu Penguatan',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
};

function segmentsFromSurahNumbers(surahNumbers: readonly number[]): TahfidzProgramSegment[] {
  const segments: TahfidzProgramSegment[] = [];
  for (const num of surahNumbers) {
    const meta = getSurahMeta(num);
    if (!meta) continue;
    segments.push({ surahNumber: num, startVerse: 1, endVerse: meta.totalVerses });
  }
  return segments;
}

export function countUniqueSegmentVerses(segments: TahfidzProgramSegment[]): number {
  const set = new Set<string>();
  for (const seg of segments) {
    const meta = getSurahMeta(seg.surahNumber);
    if (!meta) continue;
    const start = Math.max(1, seg.startVerse);
    const end = Math.min(meta.totalVerses, seg.endVerse);
    for (let v = start; v <= end; v += 1) {
      set.add(`${seg.surahNumber}:${v}`);
    }
  }
  return set.size;
}

/**
 * Default Tahfidz program ladder for SDN 3 Genteng Wetan.
 * 114 surah remain available in master `QURAN_SURAHS`; NOT all 114 are mandatory targets.
 */
export function getDefaultTahfidzPrograms(schoolId = ''): TahfidzProgram[] {
  const juz30Segs = segmentsFromSurahNumbers(JUZ_30_STANDARD_ORDER);
  const juz29Segs = segmentsFromSurahNumbers(JUZ_29_STANDARD_ORDER);
  const juz1Segs: TahfidzProgramSegment[] = [
    { surahNumber: 1, startVerse: 1, endVerse: 7 },
    { surahNumber: 2, startVerse: 1, endVerse: 141 },
  ];

  return [
    {
      id: 'juz-30',
      schoolId,
      name: 'Juz 30 (Juz Amma)',
      shortLabel: 'Juz 30',
      juzNumber: 30,
      orderIndex: 1,
      stageLabel: 'Program Utama',
      prerequisiteProgramId: null,
      description: 'Program utama hafalan seluruh peserta didik kelas 1–6 (37 surah, dimulai dari surah pendek).',
      isDefault: true,
      isActive: true,
      segments: juz30Segs,
      totalVerses: countUniqueSegmentVerses(juz30Segs),
    },
    {
      id: 'juz-29',
      schoolId,
      name: 'Juz 29 (Tabarak)',
      shortLabel: 'Juz 29',
      juzNumber: 29,
      orderIndex: 2,
      stageLabel: 'Lanjutan Pertama',
      prerequisiteProgramId: 'juz-30',
      description: 'Program lanjutan pertama setelah Juz 30 terverifikasi selesai oleh Guru PAI.',
      isDefault: true,
      isActive: true,
      segments: juz29Segs,
      totalVerses: countUniqueSegmentVerses(juz29Segs),
    },
    {
      id: 'juz-1',
      schoolId,
      name: 'Juz 1 (Al-Fatihah & Al-Baqarah 1–141)',
      shortLabel: 'Juz 1',
      juzNumber: 1,
      orderIndex: 3,
      stageLabel: 'Lanjutan Kedua',
      prerequisiteProgramId: 'juz-29',
      description: 'Program lanjutan kedua setelah Juz 29 terverifikasi selesai oleh Guru PAI.',
      isDefault: true,
      isActive: true,
      segments: juz1Segs,
      totalVerses: countUniqueSegmentVerses(juz1Segs),
    },
  ];
}

export function mergeProgramsWithDefaults(
  schoolId: string,
  customPrograms: TahfidzProgram[]
): TahfidzProgram[] {
  const defaults = getDefaultTahfidzPrograms(schoolId);
  const byId = new Map<string, TahfidzProgram>();
  for (const d of defaults) byId.set(d.id, d);
  for (const c of customPrograms) {
    byId.set(c.id, {
      ...c,
      totalVerses: c.totalVerses || countUniqueSegmentVerses(c.segments),
    });
  }
  return Array.from(byId.values()).sort((a, b) => a.orderIndex - b.orderIndex);
}

/**
 * Infers programId for legacy targets/records that predate explicit `programId`.
 */
export function inferProgramIdForRange(
  surahNumber: number,
  startVerse = 1,
  endVerse = startVerse
): string {
  if (surahNumber >= 78 && surahNumber <= 114) return 'juz-30';
  if (surahNumber >= 67 && surahNumber <= 77) return 'juz-29';
  if (surahNumber === 1 || (surahNumber === 2 && startVerse <= 141 && endVerse <= 141)) {
    return 'juz-1';
  }
  return 'custom';
}

export function getTargetEffectiveKind(target: TahfidzTarget): TahfidzTargetKind {
  return target.targetKind || 'reguler';
}

export function isTargetActive(target: TahfidzTarget): boolean {
  return target.isActive !== false;
}

export function isTargetPublished(target: TahfidzTarget): boolean {
  // Legacy targets created before publication control default to published
  return target.isPublished !== false;
}

export function formatTargetSummary(target: {
  scope: 'class' | 'student';
  className?: string;
  studentName?: string;
  surahNumber: number;
  surahName?: string;
  startVerse: number;
  endVerse: number;
  targetKind?: TahfidzTargetKind;
  isActive?: boolean;
  isPublished?: boolean;
}): string {
  const surahName = target.surahName || getSurahMeta(target.surahNumber)?.nameLatin || `Surah ${target.surahNumber}`;
  const range = formatSurahRange(target.surahNumber, surahName, target.startVerse, target.endVerse);
  const who = target.scope === 'student' ? target.studentName || 'Siswa' : target.className || 'Kelas';
  const kind = TAHFIDZ_TARGET_KIND_LABELS[target.targetKind || 'reguler'];
  const activeTxt = target.isActive === false ? 'Nonaktif' : 'Aktif';
  const pubTxt = target.isPublished === false ? 'Draf' : 'Publik';
  return `${who} · ${range} (${kind}, ${activeTxt}, ${pubTxt})`;
}

/**
 * Returns unique verified (entryType='setoran', status='lulus') verse keys (`surah:verse`).
 * Murajaah and failed/repeat attempts are NEVER counted as new memorized verses.
 */
export function getUniqueVerifiedVerseKeys(records: TahfidzRecord[]): Set<string> {
  const keys = new Set<string>();
  for (const r of records) {
    if (r.entryType === 'setoran' && r.status === 'lulus') {
      for (let v = r.startVerse; v <= r.endVerse; v += 1) {
        keys.add(`${r.surahNumber}:${v}`);
      }
    }
  }
  return keys;
}

export interface ProgramProgressResult {
  program: TahfidzProgram;
  totalVerses: number;
  verifiedVerses: number;
  remainingVerses: number;
  pct: number;
  isAllVersesVerified: boolean;
  latestDate: string;
}

export function computeProgramProgress(
  program: TahfidzProgram,
  studentRecords: TahfidzRecord[]
): ProgramProgressResult {
  const verified = getUniqueVerifiedVerseKeys(studentRecords);
  const programKeys = new Set<string>();
  for (const seg of program.segments) {
    const meta = getSurahMeta(seg.surahNumber);
    if (!meta) continue;
    const start = Math.max(1, seg.startVerse);
    const end = Math.min(meta.totalVerses, seg.endVerse);
    for (let v = start; v <= end; v += 1) {
      programKeys.add(`${seg.surahNumber}:${v}`);
    }
  }
  let matched = 0;
  for (const k of programKeys) {
    if (verified.has(k)) matched += 1;
  }
  const total = programKeys.size;
  const pct = total > 0 ? Math.min(100, Math.round((matched / total) * 1000) / 10) : 0;

  let latestDate = '';
  for (const r of studentRecords) {
    if (r.entryType === 'setoran' && r.status === 'lulus') {
      const inProg = program.segments.some(
        (s) =>
          s.surahNumber === r.surahNumber &&
          r.startVerse <= s.endVerse &&
          r.endVerse >= s.startVerse
      );
      if (inProg && r.date > latestDate) latestDate = r.date;
    }
  }

  return {
    program,
    totalVerses: total,
    verifiedVerses: matched,
    remainingVerses: Math.max(0, total - matched),
    pct,
    isAllVersesVerified: total > 0 && matched >= total,
    latestDate,
  };
}

export interface TargetProgressDetail {
  target: TahfidzTarget;
  surahLabel: string;
  rangeLabel: string;
  totalVerses: number;
  coveredVerses: number;
  remainingVerses: number;
  pct: number;
  kind: TahfidzTargetKind;
  programId: string;
  derivedStatus: TahfidzTargetStatus;
  hasNeedsStrengtheningRecord: boolean;
  isOverriddenByStudentTarget: boolean;
  practiceNote: TahfidzPracticeNote | null;
}

export function computeSingleTargetProgress(
  target: TahfidzTarget,
  studentRecords: TahfidzRecord[],
  options?: {
    practiceNote?: TahfidzPracticeNote | null;
    pendingQueueTargetIds?: Set<string>;
    isOverriddenByStudentTarget?: boolean;
  }
): TargetProgressDetail {
  const kind = getTargetEffectiveKind(target);
  const programId =
    target.programId || inferProgramIdForRange(target.surahNumber, target.startVerse, target.endVerse);
  const meta = getSurahMeta(target.surahNumber);
  const surahLabel = target.surahName || meta?.nameLatin || `Surah ${target.surahNumber}`;
  const rangeLabel =
    target.startVerse === target.endVerse
      ? `Ayat ${target.startVerse}`
      : `Ayat ${target.startVerse}–${target.endVerse}`;

  const targetKeys = new Set<string>();
  for (let v = target.startVerse; v <= target.endVerse; v += 1) {
    targetKeys.add(`${target.surahNumber}:${v}`);
  }
  const verified = getUniqueVerifiedVerseKeys(studentRecords);
  let covered = 0;
  for (const k of targetKeys) {
    if (verified.has(k)) covered += 1;
  }
  const total = targetKeys.size;
  const pct = total > 0 ? Math.min(100, Math.round((covered / total) * 1000) / 10) : 0;

  // Check overlapping records for murajaah or setoran that needs strengthening
  const overlapping = studentRecords.filter(
    (r) =>
      r.surahNumber === target.surahNumber &&
      r.startVerse <= target.endVerse &&
      r.endVerse >= target.startVerse &&
      (kind === 'murajaah' ? r.entryType === 'murajaah' : r.entryType === 'setoran')
  );
  const hasPassedMurajaah =
    kind === 'murajaah' && overlapping.some((r) => r.status === 'lulus');
  const latestOverlap = overlapping
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const hasNeedsStrengtheningRecord =
    Boolean(latestOverlap && latestOverlap.status === 'ulang');

  const isPendingSync = Boolean(options?.pendingQueueTargetIds?.has(target.id));
  const practiceNote = options?.practiceNote || null;

  let derivedStatus: TahfidzTargetStatus;
  if (kind === 'murajaah') {
    if (hasPassedMurajaah || target.targetStatus === 'terverifikasi') {
      derivedStatus = 'terverifikasi';
    } else if (hasNeedsStrengtheningRecord) {
      derivedStatus = 'perlu_penguatan';
    } else if (isPendingSync) {
      derivedStatus = 'menunggu_pemeriksaan';
    } else if (practiceNote?.practiceStatus === 'siap_disetorkan') {
      derivedStatus = 'siap_disetorkan';
    } else if (practiceNote?.practiceStatus === 'sedang_dipelajari') {
      derivedStatus = 'sedang_dipelajari';
    } else {
      derivedStatus = 'belum_dimulai';
    }
  } else {
    // Hafalan baru / penyesuaian / tambahan / lanjutan / penguatan:
    // ONLY verified setoran records (`status === 'lulus'`) count toward target completion.
    if (covered >= total && total > 0) {
      derivedStatus = 'terverifikasi';
    } else if (target.targetStatus === 'terverifikasi' && covered >= total) {
      derivedStatus = 'terverifikasi';
    } else if (isPendingSync) {
      derivedStatus = 'menunggu_pemeriksaan';
    } else if (hasNeedsStrengtheningRecord) {
      derivedStatus = 'perlu_penguatan';
    } else if (covered > 0) {
      derivedStatus =
        practiceNote?.practiceStatus === 'siap_disetorkan'
          ? 'siap_disetorkan'
          : 'sedang_dipelajari';
    } else if (practiceNote?.practiceStatus === 'siap_disetorkan') {
      derivedStatus = 'siap_disetorkan';
    } else if (practiceNote?.practiceStatus === 'sedang_dipelajari') {
      derivedStatus = 'sedang_dipelajari';
    } else {
      derivedStatus = 'belum_dimulai';
    }
  }

  return {
    target,
    surahLabel,
    rangeLabel,
    totalVerses: total,
    coveredVerses: kind === 'murajaah' ? (hasPassedMurajaah ? total : 0) : covered,
    remainingVerses:
      kind === 'murajaah'
        ? hasPassedMurajaah
          ? 0
          : total
        : Math.max(0, total - covered),
    pct: kind === 'murajaah' ? (hasPassedMurajaah ? 100 : 0) : pct,
    kind,
    programId,
    derivedStatus,
    hasNeedsStrengtheningRecord,
    isOverriddenByStudentTarget: Boolean(options?.isOverriddenByStudentTarget),
    practiceNote,
  };
}

export interface StudentResolvedTargets {
  effectiveClassTargets: TargetProgressDetail[];
  overriddenClassTargets: TargetProgressDetail[];
  studentTargets: TargetProgressDetail[];
  additionalTargets: TargetProgressDetail[];
  classTargetTotalVerses: number;
  classTargetCoveredVerses: number;
  classTargetPct: number;
  hasClassTargets: boolean;
  isClassTargetAchieved: boolean;
  studentTargetTotalVerses: number;
  studentTargetCoveredVerses: number;
  studentTargetPct: number;
  hasAdditionalOrExtendedTarget: boolean;
  isExceedingClassTarget: boolean;
  nextMemorizationCard: TargetProgressDetail | null;
}

/**
 * Resolves class targets + individual targets with clear priority rules and
 * NO double-counting when target ranges overlap.
 */
export function resolveStudentTargets(params: {
  studentId: string;
  classId: string;
  allTargets: TahfidzTarget[];
  studentRecords: TahfidzRecord[];
  practiceNotes?: TahfidzPracticeNote[];
  pendingQueueTargetIds?: Set<string>;
  publishedOnly?: boolean;
}): StudentResolvedTargets {
  const {
    studentId,
    classId,
    allTargets,
    studentRecords,
    practiceNotes = [],
    pendingQueueTargetIds,
    publishedOnly = false,
  } = params;

  const noteByTargetId = new Map<string, TahfidzPracticeNote>();
  for (const n of practiceNotes) {
    if (n.studentId === studentId) noteByTargetId.set(n.targetId, n);
  }

  const applicable = allTargets.filter((t) => {
    if (!isTargetActive(t)) return false;
    if (publishedOnly && !isTargetPublished(t)) return false;
    if (t.scope === 'student') return t.studentId === studentId;
    return t.scope === 'class' && t.classId === classId;
  });

  const rawStudentTargets = applicable.filter((t) => t.scope === 'student');
  const rawClassTargets = applicable.filter((t) => t.scope === 'class');

  // Identify class targets explicitly replaced by a student `penyesuaian` target
  const replacedClassIds = new Set(
    rawStudentTargets
      .filter((t) => getTargetEffectiveKind(t) === 'penyesuaian' && t.replacesTargetId)
      .map((t) => t.replacesTargetId as string)
  );

  const studentTargets = rawStudentTargets
    .map((t) =>
      computeSingleTargetProgress(t, studentRecords, {
        practiceNote: noteByTargetId.get(t.id) || null,
        pendingQueueTargetIds,
      })
    )
    .sort((a, b) => {
      if (Boolean(a.target.isNextMemorization) !== Boolean(b.target.isNextMemorization)) {
        return a.target.isNextMemorization ? -1 : 1;
      }
      return b.target.surahNumber - a.target.surahNumber || a.target.startVerse - b.target.startVerse;
    });

  const effectiveClassTargets: TargetProgressDetail[] = [];
  const overriddenClassTargets: TargetProgressDetail[] = [];
  for (const t of rawClassTargets) {
    const isOverridden = replacedClassIds.has(t.id);
    const detail = computeSingleTargetProgress(t, studentRecords, {
      practiceNote: noteByTargetId.get(t.id) || null,
      pendingQueueTargetIds,
      isOverriddenByStudentTarget: isOverridden,
    });
    if (isOverridden) overriddenClassTargets.push(detail);
    else effectiveClassTargets.push(detail);
  }

  // Unique-verse aggregation (no double-counting overlapping ranges; exclude murajaah from new-verse target %)
  const verified = getUniqueVerifiedVerseKeys(studentRecords);
  const classNewTargets = effectiveClassTargets.filter((d) => d.kind !== 'murajaah');
  const classVerseKeys = new Set<string>();
  for (const d of classNewTargets) {
    for (let v = d.target.startVerse; v <= d.target.endVerse; v += 1) {
      classVerseKeys.add(`${d.target.surahNumber}:${v}`);
    }
  }
  let classCovered = 0;
  for (const k of classVerseKeys) if (verified.has(k)) classCovered += 1;
  const classTotal = classVerseKeys.size;
  const classTargetPct =
    classTotal > 0 ? Math.min(100, Math.round((classCovered / classTotal) * 1000) / 10) : 0;

  const studentNewTargets = studentTargets.filter((d) => d.kind !== 'murajaah');
  const stuVerseKeys = new Set<string>();
  for (const d of studentNewTargets) {
    for (let v = d.target.startVerse; v <= d.target.endVerse; v += 1) {
      stuVerseKeys.add(`${d.target.surahNumber}:${v}`);
    }
  }
  let stuCovered = 0;
  for (const k of stuVerseKeys) if (verified.has(k)) stuCovered += 1;
  const stuTotal = stuVerseKeys.size;
  const studentTargetPct =
    stuTotal > 0 ? Math.min(100, Math.round((stuCovered / stuTotal) * 1000) / 10) : 0;

  const hasClassTargets = classNewTargets.length > 0 && classTotal > 0;
  const isClassTargetAchieved = hasClassTargets && classCovered >= classTotal;

  const additionalTargets = studentTargets.filter(
    (d) => d.kind === 'tambahan' || d.kind === 'lanjutan'
  );
  const hasAdditionalOrExtendedTarget = additionalTargets.length > 0;

  // Determine whether student has verified verses outside class targets
  let verifiedOutsideClass = false;
  if (hasClassTargets) {
    for (const k of verified) {
      if (!classVerseKeys.has(k)) {
        verifiedOutsideClass = true;
        break;
      }
    }
  }
  const isExceedingClassTarget =
    isClassTargetAchieved && (hasAdditionalOrExtendedTarget || verifiedOutsideClass);

  // Select single clearest "HAFALAN BERIKUTNYA" card for Parent Portal & Teacher preview
  const allActive = [...studentTargets, ...effectiveClassTargets];
  const flaggedNext = allActive.find(
    (d) => d.target.isNextMemorization && d.derivedStatus !== 'terverifikasi'
  );
  const uncompletedStudent = studentTargets.find((d) => d.derivedStatus !== 'terverifikasi');
  const uncompletedClass = effectiveClassTargets.find((d) => d.derivedStatus !== 'terverifikasi');
  const nextMemorizationCard =
    flaggedNext ||
    uncompletedStudent ||
    uncompletedClass ||
    allActive.find((d) => d.target.isNextMemorization) ||
    null;

  return {
    effectiveClassTargets,
    overriddenClassTargets,
    studentTargets,
    additionalTargets,
    classTargetTotalVerses: classTotal,
    classTargetCoveredVerses: classCovered,
    classTargetPct,
    hasClassTargets,
    isClassTargetAchieved,
    studentTargetTotalVerses: stuTotal,
    studentTargetCoveredVerses: stuCovered,
    studentTargetPct,
    hasAdditionalOrExtendedTarget,
    isExceedingClassTarget,
    nextMemorizationCard,
  };
}

export interface NextTargetSuggestion {
  programId: string;
  programName: string;
  surahNumber: number;
  surahName: string;
  startVerse: number;
  endVerse: number;
  verseCount: number;
  reason: string;
  isAfterProgramCompletion: boolean;
}

/**
 * Automatic recommendation ONLY — never activates or saves a target without teacher approval.
 * Follows the school's standard order within the student's current unlocked program.
 */
export function suggestNextMemorizationTarget(params: {
  program: TahfidzProgram;
  studentRecords: TahfidzRecord[];
  activeTargets?: TahfidzTarget[];
}): NextTargetSuggestion | null {
  const { program, studentRecords, activeTargets = [] } = params;
  const verified = getUniqueVerifiedVerseKeys(studentRecords);

  // Avoid recommending verses already covered by an active uncompleted target
  const activeCovered = new Set<string>();
  for (const t of activeTargets) {
    if (!isTargetActive(t) || getTargetEffectiveKind(t) === 'murajaah') continue;
    for (let v = t.startVerse; v <= t.endVerse; v += 1) {
      activeCovered.add(`${t.surahNumber}:${v}`);
    }
  }

  for (const seg of program.segments) {
    const meta = getSurahMeta(seg.surahNumber);
    if (!meta) continue;
    const start = Math.max(1, seg.startVerse);
    const end = Math.min(meta.totalVerses, seg.endVerse);

    let firstRemaining: number | null = null;
    for (let v = start; v <= end; v += 1) {
      const key = `${seg.surahNumber}:${v}`;
      if (!verified.has(key) && !activeCovered.has(key)) {
        firstRemaining = v;
        break;
      }
    }
    if (firstRemaining !== null) {
      let lastRemaining = firstRemaining;
      for (let v = firstRemaining + 1; v <= end; v += 1) {
        const key = `${seg.surahNumber}:${v}`;
        if (!verified.has(key) && !activeCovered.has(key)) {
          lastRemaining = v;
        } else {
          break;
        }
      }
      // For long surahs (> 15 verses remaining), suggest manageable chunk of up to 10 verses
      const cappedEnd =
        lastRemaining - firstRemaining + 1 > 15 ? firstRemaining + 9 : lastRemaining;
      return {
        programId: program.id,
        programName: program.name,
        surahNumber: seg.surahNumber,
        surahName: meta.nameLatin,
        startVerse: firstRemaining,
        endVerse: cappedEnd,
        verseCount: cappedEnd - firstRemaining + 1,
        reason: `Usulan urutan standar ${program.shortLabel} setelah hafalan terverifikasi sebelumnya.`,
        isAfterProgramCompletion: false,
      };
    }
  }

  return null;
}

export interface ProgramStageState {
  program: TahfidzProgram;
  progress: ProgramProgressResult;
  verification: TahfidzStageVerification | null;
  isUnlocked: boolean;
  displayStatus: TahfidzStageStatus;
  lockedReason: string;
}

/**
 * Computes each program's stage status and unlock gate.
 * Juz 29 & Juz 1 are strictly unlocked ONLY after teacher verification of the prerequisite stage.
 */
export function computeStudentProgramStages(params: {
  programs: TahfidzProgram[];
  studentRecords: TahfidzRecord[];
  verifications: TahfidzStageVerification[];
}): ProgramStageState[] {
  const { programs, studentRecords, verifications } = params;
  const sorted = programs.slice().sort((a, b) => a.orderIndex - b.orderIndex);
  const verByProgram = new Map<string, TahfidzStageVerification>();
  for (const v of verifications) {
    verByProgram.set(v.programId, v);
  }

  const verifiedIds = new Set<string>();
  const states: ProgramStageState[] = [];

  for (const prog of sorted) {
    const progress = computeProgramProgress(prog, studentRecords);
    const verification = verByProgram.get(prog.id) || null;
    const prereqId = prog.prerequisiteProgramId;
    const isUnlocked = !prereqId || verifiedIds.has(prereqId);

    let displayStatus: TahfidzStageStatus;
    if (verification?.status === 'terverifikasi') {
      displayStatus = 'terverifikasi';
      verifiedIds.add(prog.id);
    } else if (verification?.status === 'perlu_penguatan') {
      displayStatus = 'perlu_penguatan';
    } else if (verification?.status === 'menunggu_verifikasi' || progress.isAllVersesVerified) {
      displayStatus = 'menunggu_verifikasi';
    } else {
      displayStatus = 'sedang_menghafal';
    }

    const prereqProg = prereqId ? sorted.find((p) => p.id === prereqId) : null;
    const lockedReason =
      !isUnlocked && prereqProg
        ? `Menunggu verifikasi penyelesaian ${prereqProg.shortLabel} oleh Guru PAI.`
        : '';

    states.push({
      program: prog,
      progress,
      verification,
      isUnlocked,
      displayStatus,
      lockedReason,
    });
  }

  return states;
}

export interface TeacherTahfidzOverviewStats {
  totalStudents: number;
  withActiveTargetCount: number;
  classTargetAchievedCount: number;
  additionalTargetCount: number;
  pendingReviewCount: number;
  needsStrengtheningCount: number;
  awaitingStageVerificationCount: number;
}

export function computeTeacherTahfidzOverview(params: {
  students: Student[];
  targets: TahfidzTarget[];
  records: TahfidzRecord[];
  programs: TahfidzProgram[];
  verifications: TahfidzStageVerification[];
  pendingQueueCount: number;
}): TeacherTahfidzOverviewStats {
  const { students, targets, records, programs, verifications, pendingQueueCount } = params;
  const recsByStu = new Map<string, TahfidzRecord[]>();
  for (const r of records) {
    const arr = recsByStu.get(r.studentId) || [];
    arr.push(r);
    recsByStu.set(r.studentId, arr);
  }
  const versByStu = new Map<string, TahfidzStageVerification[]>();
  for (const v of verifications) {
    const arr = versByStu.get(v.studentId) || [];
    arr.push(v);
    versByStu.set(v.studentId, arr);
  }

  let withActiveTargetCount = 0;
  let classTargetAchievedCount = 0;
  let additionalTargetCount = 0;
  let needsStrengtheningCount = 0;
  let awaitingStageVerificationCount = 0;

  for (const stu of students) {
    const stuRecs = recsByStu.get(stu.id) || [];
    const stuVers = versByStu.get(stu.id) || [];
    const resolved = resolveStudentTargets({
      studentId: stu.id,
      classId: stu.currentClassId,
      allTargets: targets,
      studentRecords: stuRecs,
    });
    if (resolved.effectiveClassTargets.length + resolved.studentTargets.length > 0) {
      withActiveTargetCount += 1;
    }
    if (resolved.isClassTargetAchieved) {
      classTargetAchievedCount += 1;
    }
    if (resolved.hasAdditionalOrExtendedTarget) {
      additionalTargetCount += 1;
    }
    const anyNeedsStrengthen =
      resolved.effectiveClassTargets.some((d) => d.derivedStatus === 'perlu_penguatan') ||
      resolved.studentTargets.some((d) => d.derivedStatus === 'perlu_penguatan') ||
      stuRecs.some((r) => r.status === 'ulang');
    if (anyNeedsStrengthen) {
      needsStrengtheningCount += 1;
    }
    const stages = computeStudentProgramStages({
      programs,
      studentRecords: stuRecs,
      verifications: stuVers,
    });
    if (stages.some((st) => st.displayStatus === 'menunggu_verifikasi')) {
      awaitingStageVerificationCount += 1;
    }
  }

  return {
    totalStudents: students.length,
    withActiveTargetCount,
    classTargetAchievedCount,
    additionalTargetCount,
    pendingReviewCount: pendingQueueCount,
    needsStrengtheningCount,
    awaitingStageVerificationCount,
  };
}

export function getSurahListForProgram(program: TahfidzProgram): Array<{
  surahNumber: number;
  nameLatin: string;
  startVerse: number;
  endVerse: number;
  totalVerses: number;
}> {
  return program.segments
    .map((seg) => {
      const meta = getSurahMeta(seg.surahNumber);
      if (!meta) return null;
      return {
        surahNumber: seg.surahNumber,
        nameLatin: meta.nameLatin,
        startVerse: seg.startVerse,
        endVerse: seg.endVerse,
        totalVerses: seg.endVerse - seg.startVerse + 1,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
}

export function getAllMasterSurahs() {
  return QURAN_SURAHS;
}
