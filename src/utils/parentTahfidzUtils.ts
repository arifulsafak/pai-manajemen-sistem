import {
  countCoveredTargetVerses,
  countUniquePassedVerses,
  countUniqueTargetVerses,
} from './tahfidzUtils';
import { getSurahMeta } from './quranSurahs';
import type { TahfidzRecord, TahfidzTarget } from '../types';

export type ParentTahfidzDisplayStatus =
  | 'menunggu_pemeriksaan'
  | 'terverifikasi'
  | 'perlu_penguatan'
  | 'perlu_setoran_ulang';

export const PARENT_TAHFIDZ_STATUS_META: Record<
  ParentTahfidzDisplayStatus,
  { label: string; shortLabel: string; className: string; description: string }
> = {
  menunggu_pemeriksaan: {
    label: 'Menunggu Pemeriksaan',
    shortLabel: 'Menunggu',
    className: 'bg-slate-100 text-slate-700 border-slate-300',
    description: 'Setoran tercatat dan sedang menunggu pemeriksaan guru.',
  },
  terverifikasi: {
    label: 'Terverifikasi',
    shortLabel: 'Terverifikasi',
    className: 'bg-toska-50 text-toska-800 border-toska-200',
    description: 'Hafalan telah diperiksa dan dinyatakan lulus oleh guru.',
  },
  perlu_penguatan: {
    label: 'Perlu Penguatan',
    shortLabel: 'Penguatan',
    className: 'bg-amber-50 text-amber-900 border-amber-200',
    description: 'Hafalan sudah baik, masih perlu latihan ringan agar semakin lancar.',
  },
  perlu_setoran_ulang: {
    label: 'Perlu Setoran Ulang',
    shortLabel: 'Ulang',
    className: 'bg-rose-50 text-rose-800 border-rose-200',
    description: 'Mari dampingi ananda mengulang perlahan sebelum menyetor kembali.',
  },
};

export function mapRecordToParentStatus(record: TahfidzRecord): ParentTahfidzDisplayStatus {
  if (record.status === 'lulus') return 'terverifikasi';
  if (record.averageScore >= 65) return 'perlu_penguatan';
  return 'perlu_setoran_ulang';
}

export interface ParentTahfidzAnnotatedRecord {
  record: TahfidzRecord;
  displayStatus: ParentTahfidzDisplayStatus;
  kindLabel: 'Hafalan Baru' | 'Pengulangan (Murajaah)' | 'Setoran Ulang (Ayat Pernah Lulus)';
  isRepeatOfPassedVerse: boolean;
  surahLabel: string;
  rangeLabel: string;
}

export interface ParentTahfidzTargetProgress {
  target: TahfidzTarget;
  surahLabel: string;
  rangeLabel: string;
  totalVerses: number;
  coveredVerses: number;
  remainingVerses: number;
  pct: number;
}

export interface ParentTahfidzSummary {
  totalUniqueVerifiedVerses: number;
  totalVerifiedSurahs: number;
  verifiedSurahList: Array<{ surahNumber: number; nameLatin: string }>;
  targetTotalVerses: number;
  targetCoveredVerses: number;
  overallProgressPct: number | null;
  hasTargets: boolean;
  currentMonthNewSetoranCount: number;
  murajaahCount: number;
  waitingReviewCount: number;
  needsStrengtheningCount: number;
  needsRepeatCount: number;
  latestDate: string;
  annotatedRecords: ParentTahfidzAnnotatedRecord[];
  newSetoranRecords: ParentTahfidzAnnotatedRecord[];
  murajaahRecords: ParentTahfidzAnnotatedRecord[];
  targetProgressList: ParentTahfidzTargetProgress[];
  surahOptions: Array<{ surahNumber: number; nameLatin: string }>;
}

/**
 * Computes read-only, parent-friendly Tahfidz summary strictly bound to one student.
 * Reuses official `tahfidzUtils` unique-verse calculation so repeated deposits or
 * murajaah are NEVER double-counted as new memorized verses.
 */
export function buildParentTahfidzSummary(params: {
  studentId: string;
  classId: string;
  records: TahfidzRecord[];
  targets: TahfidzTarget[];
  currentMonthIso?: string; // e.g. '2026-12'
}): ParentTahfidzSummary {
  const { studentId, classId, records, targets } = params;
  const currentMonth = (params.currentMonthIso || new Date().toISOString().slice(0, 7)).slice(0, 7);

  // Strict student isolation inside helper (secondary defense; rules are primary)
  const studentRecords = records
    .filter((r) => r.studentId === studentId)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  const studentTargets = targets
    .filter(
      (t) =>
        (t.scope === 'student' && t.studentId === studentId) ||
        (t.scope === 'class' && t.classId === classId)
    )
    .slice()
    .sort((a, b) => a.surahNumber - b.surahNumber || a.startVerse - b.startVerse);

  // Build chronological set of verses already verified to detect repeated setoran
  const chronological = studentRecords.slice().reverse();
  const previouslyPassedVerses = new Set<string>();
  const repeatRecordIds = new Set<string>();

  for (const r of chronological) {
    if (r.entryType === 'setoran') {
      let overlaps = false;
      for (let v = r.startVerse; v <= r.endVerse; v += 1) {
        if (previouslyPassedVerses.has(`${r.surahNumber}:${v}`)) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) repeatRecordIds.add(r.id);
      if (r.status === 'lulus') {
        for (let v = r.startVerse; v <= r.endVerse; v += 1) {
          previouslyPassedVerses.add(`${r.surahNumber}:${v}`);
        }
      }
    }
  }

  const annotatedRecords: ParentTahfidzAnnotatedRecord[] = studentRecords.map((r) => {
    const meta = getSurahMeta(r.surahNumber);
    const surahLabel = r.surahName || meta?.nameLatin || `Surah ${r.surahNumber}`;
    const rangeLabel =
      r.startVerse === r.endVerse ? `Ayat ${r.startVerse}` : `Ayat ${r.startVerse}–${r.endVerse}`;
    const displayStatus = mapRecordToParentStatus(r);
    const isRepeatOfPassedVerse = r.entryType === 'setoran' && repeatRecordIds.has(r.id);
    const kindLabel: ParentTahfidzAnnotatedRecord['kindLabel'] =
      r.entryType === 'murajaah'
        ? 'Pengulangan (Murajaah)'
        : isRepeatOfPassedVerse
        ? 'Setoran Ulang (Ayat Pernah Lulus)'
        : 'Hafalan Baru';

    return {
      record: r,
      displayStatus,
      kindLabel,
      isRepeatOfPassedVerse,
      surahLabel,
      rangeLabel,
    };
  });

  const totalUniqueVerifiedVerses = countUniquePassedVerses(studentRecords);
  const verifiedSurahNums = Array.from(
    new Set(
      studentRecords
        .filter((r) => r.entryType === 'setoran' && r.status === 'lulus')
        .map((r) => r.surahNumber)
    )
  ).sort((a, b) => a - b);

  const verifiedSurahList = verifiedSurahNums.map((num) => ({
    surahNumber: num,
    nameLatin: getSurahMeta(num)?.nameLatin || `Surah ${num}`,
  }));

  const targetTotalVerses = countUniqueTargetVerses(studentTargets);
  const targetCoveredVerses = countCoveredTargetVerses(studentTargets, studentRecords);
  const hasTargets = studentTargets.length > 0 && targetTotalVerses > 0;
  const overallProgressPct = hasTargets
    ? Math.min(100, Math.round((targetCoveredVerses / targetTotalVerses) * 1000) / 10)
    : null;

  const targetProgressList: ParentTahfidzTargetProgress[] = studentTargets.map((t) => {
    const meta = getSurahMeta(t.surahNumber);
    const total = countUniqueTargetVerses([t]);
    const covered = countCoveredTargetVerses([t], studentRecords);
    const pct = total > 0 ? Math.min(100, Math.round((covered / total) * 1000) / 10) : 0;
    return {
      target: t,
      surahLabel: t.surahName || meta?.nameLatin || `Surah ${t.surahNumber}`,
      rangeLabel:
        t.startVerse === t.endVerse ? `Ayat ${t.startVerse}` : `Ayat ${t.startVerse}–${t.endVerse}`,
      totalVerses: total,
      coveredVerses: covered,
      remainingVerses: Math.max(0, total - covered),
      pct,
    };
  });

  const surahOptionMap = new Map<number, string>();
  for (const r of studentRecords) {
    if (!surahOptionMap.has(r.surahNumber)) {
      surahOptionMap.set(
        r.surahNumber,
        r.surahName || getSurahMeta(r.surahNumber)?.nameLatin || `Surah ${r.surahNumber}`
      );
    }
  }
  const surahOptions = Array.from(surahOptionMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([surahNumber, nameLatin]) => ({ surahNumber, nameLatin }));

  return {
    totalUniqueVerifiedVerses,
    totalVerifiedSurahs: verifiedSurahList.length,
    verifiedSurahList,
    targetTotalVerses,
    targetCoveredVerses,
    overallProgressPct,
    hasTargets,
    currentMonthNewSetoranCount: studentRecords.filter(
      (r) => r.entryType === 'setoran' && r.date.startsWith(currentMonth)
    ).length,
    murajaahCount: studentRecords.filter((r) => r.entryType === 'murajaah').length,
    waitingReviewCount: 0, // Existing tahfidzRecords schema stores only examined teacher entries
    needsStrengtheningCount: annotatedRecords.filter(
      (a) => a.displayStatus === 'perlu_penguatan'
    ).length,
    needsRepeatCount: annotatedRecords.filter(
      (a) => a.displayStatus === 'perlu_setoran_ulang'
    ).length,
    latestDate: studentRecords[0]?.date || '',
    annotatedRecords,
    newSetoranRecords: annotatedRecords.filter((a) => a.record.entryType === 'setoran'),
    murajaahRecords: annotatedRecords.filter((a) => a.record.entryType === 'murajaah'),
    targetProgressList,
    surahOptions,
  };
}

export function filterParentTahfidzRecords(
  items: ParentTahfidzAnnotatedRecord[],
  filters: {
    surahNumber?: number | 'all';
    status?: ParentTahfidzDisplayStatus | 'all';
    dateQuery?: string; // YYYY-MM-DD exact or YYYY-MM prefix
  }
): ParentTahfidzAnnotatedRecord[] {
  const { surahNumber = 'all', status = 'all', dateQuery = '' } = filters;
  const cleanDate = dateQuery.trim();
  return items.filter((item) => {
    if (surahNumber !== 'all' && item.record.surahNumber !== surahNumber) return false;
    if (status !== 'all' && item.displayStatus !== status) return false;
    if (cleanDate && !item.record.date.startsWith(cleanDate)) return false;
    return true;
  });
}
