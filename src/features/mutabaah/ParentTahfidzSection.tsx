import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookMarked,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Info,
  Lock,
  MessageSquareText,
  RefreshCw,
  Repeat,
  Target,
} from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews';
import {
  SectionTabs,
  StatCard,
  StatusLabel,
  SurfaceCard,
  type SectionTabItem,
  type StatusTone,
} from '../../components/ui';
import { loadParentChildTahfidzData } from '../../repositories/parentPortalRepository';
import {
  PARENT_TAHFIDZ_STATUS_META,
  buildParentTahfidzSummary,
  filterParentTahfidzRecords,
  type ParentTahfidzAnnotatedRecord,
  type ParentTahfidzDisplayStatus,
} from '../../utils/parentTahfidzUtils';
import {
  TAHFIDZ_STAGE_STATUS_META,
  computeStudentProgramStages,
  getDefaultTahfidzPrograms,
  resolveStudentTargets,
} from '../../utils/tahfidzProgramUtils';
import { formatTahfidzTargetSemesterLabel } from '../../utils/tahfidzUtils';
import { TAHFIDZ_PREDICATE_LABELS } from '../../utils/constants';
import { formatIndonesianDate } from '../../utils/syncLogic';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import {
  ParentNextMemorizationCard,
  type ParentChildTahfidzSnapshot,
} from './ParentNextMemorizationCard';
import type {
  FamilyAccount,
  FamilyLink,
  TahfidzPracticeNote,
  TahfidzProgram,
  TahfidzRecord,
  TahfidzStageStatus,
  TahfidzStageVerification,
  TahfidzTarget,
} from '../../types';

interface ParentTahfidzSectionProps {
  schoolId: string;
  academicYearId: string;
  academicYearName: string;
  selectedChild: FamilyLink;
  familyAccount: FamilyAccount;
  actorUid: string;
  /** Optional preloaded snapshot from ParentPortalPage to prevent duplicate Firestore queries. */
  sharedData?: ParentChildTahfidzSnapshot | null;
  sharedLoading?: boolean;
  sharedError?: string;
  onRefreshShared?: () => void;
  onPracticeNoteUpdated?: (saved: TahfidzPracticeNote) => void;
}

type TahfidzSubTab = 'ringkasan' | 'setoran' | 'murajaah' | 'catatan';

const RECORD_STATUS_TONE: Record<ParentTahfidzDisplayStatus, StatusTone> = {
  terverifikasi: 'success',
  menunggu_pemeriksaan: 'info',
  perlu_penguatan: 'warning',
  perlu_setoran_ulang: 'danger',
};

const STAGE_STATUS_TONE: Record<TahfidzStageStatus, StatusTone> = {
  sedang_menghafal: 'info',
  menunggu_verifikasi: 'warning',
  terverifikasi: 'success',
  perlu_penguatan: 'danger',
};

export function ParentTahfidzSection({
  schoolId,
  academicYearId,
  academicYearName,
  selectedChild,
  familyAccount,
  actorUid,
  sharedData,
  sharedLoading,
  sharedError,
  onRefreshShared,
  onPracticeNoteUpdated,
}: ParentTahfidzSectionProps) {
  const isControlled = sharedData !== undefined;

  const [subTab, setSubTab] = useState<TahfidzSubTab>('ringkasan');
  const [localLoading, setLocalLoading] = useState(!isControlled);
  const [localError, setLocalError] = useState('');
  const [localRecords, setLocalRecords] = useState<TahfidzRecord[]>([]);
  const [localTargets, setLocalTargets] = useState<TahfidzTarget[]>([]);
  const [localPrograms, setLocalPrograms] = useState<TahfidzProgram[]>(() =>
    getDefaultTahfidzPrograms(schoolId)
  );
  const [localStageVerifications, setLocalStageVerifications] = useState<
    TahfidzStageVerification[]
  >([]);
  const [localPracticeNotes, setLocalPracticeNotes] = useState<TahfidzPracticeNote[]>([]);

  // Filters for Riwayat Setoran & Murajaah
  const [surahFilter, setSurahFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ParentTahfidzDisplayStatus | 'all'>('all');
  const [dateFilter, setDateFilter] = useState('');

  const fetchLocalData = useCallback(async () => {
    setLocalLoading(true);
    setLocalError('');
    try {
      const res = await loadParentChildTahfidzData(
        schoolId,
        academicYearId,
        selectedChild.studentId,
        selectedChild.classId,
        familyAccount.id,
        actorUid
      );
      setLocalRecords(res.records);
      setLocalTargets(res.targets);
      setLocalPrograms(res.programs);
      setLocalStageVerifications(res.stageVerifications);
      setLocalPracticeNotes(res.practiceNotes);
    } catch (err) {
      setLocalError(getFriendlyFirebaseError(err));
    } finally {
      setLocalLoading(false);
    }
  }, [schoolId, academicYearId, selectedChild.studentId, selectedChild.classId, familyAccount.id, actorUid]);

  useEffect(() => {
    setSurahFilter('all');
    setStatusFilter('all');
    setDateFilter('');
    if (!isControlled) {
      void fetchLocalData();
    }
  }, [isControlled, fetchLocalData, selectedChild.studentId, academicYearId]);

  const handleRefresh = () => {
    if (isControlled && onRefreshShared) {
      onRefreshShared();
    } else {
      void fetchLocalData();
    }
  };

  const handlePracticeUpdated = (saved: TahfidzPracticeNote) => {
    if (isControlled && onPracticeNoteUpdated) {
      onPracticeNoteUpdated(saved);
    } else {
      setLocalPracticeNotes((prev) => [...prev.filter((n) => n.targetId !== saved.targetId), saved]);
    }
  };

  const loading = isControlled ? Boolean(sharedLoading) : localLoading;
  const error = isControlled ? sharedError || '' : localError;
  const records = isControlled ? sharedData?.records || [] : localRecords;
  const targets = isControlled ? sharedData?.targets || [] : localTargets;
  const programs = isControlled
    ? sharedData?.programs || getDefaultTahfidzPrograms(schoolId)
    : localPrograms;
  const stageVerifications = isControlled
    ? sharedData?.stageVerifications || []
    : localStageVerifications;
  const practiceNotes = isControlled ? sharedData?.practiceNotes || [] : localPracticeNotes;

  const activeSnapshot: ParentChildTahfidzSnapshot = useMemo(
    () => ({ records, targets, programs, stageVerifications, practiceNotes }),
    [records, targets, programs, stageVerifications, practiceNotes]
  );

  const summary = useMemo(
    () =>
      buildParentTahfidzSummary({
        studentId: selectedChild.studentId,
        classId: selectedChild.classId,
        records,
        targets,
      }),
    [selectedChild.studentId, selectedChild.classId, records, targets]
  );

  const resolvedTargets = useMemo(
    () =>
      resolveStudentTargets({
        studentId: selectedChild.studentId,
        classId: selectedChild.classId,
        allTargets: targets,
        studentRecords: records,
        practiceNotes,
        publishedOnly: true,
      }),
    [selectedChild.studentId, selectedChild.classId, targets, records, practiceNotes]
  );

  const programStages = useMemo(
    () =>
      computeStudentProgramStages({
        programs,
        studentRecords: records,
        verifications: stageVerifications,
      }),
    [programs, records, stageVerifications]
  );

  const filteredSetoran = useMemo(
    () =>
      filterParentTahfidzRecords(summary.newSetoranRecords, {
        surahNumber: surahFilter,
        status: statusFilter,
        dateQuery: dateFilter,
      }),
    [summary.newSetoranRecords, surahFilter, statusFilter, dateFilter]
  );

  const filteredMurajaah = useMemo(
    () =>
      filterParentTahfidzRecords(summary.murajaahRecords, {
        surahNumber: surahFilter,
        status: statusFilter,
        dateQuery: dateFilter,
      }),
    [summary.murajaahRecords, surahFilter, statusFilter, dateFilter]
  );

  const recordsWithNotes = useMemo(
    () => summary.annotatedRecords.filter((item) => item.record.notes.trim().length > 0),
    [summary.annotatedRecords]
  );

  const classTargetItems = useMemo(
    () =>
      summary.targetProgressList
        .filter((tp) => tp.target.scope === 'class')
        .slice()
        .sort((a, b) => b.target.surahNumber - a.target.surahNumber || a.target.startVerse - b.target.startVerse),
    [summary.targetProgressList]
  );

  const studentTargetItems = useMemo(
    () =>
      summary.targetProgressList
        .filter((tp) => tp.target.scope === 'student')
        .slice()
        .sort((a, b) => b.target.surahNumber - a.target.surahNumber || a.target.startVerse - b.target.startVerse),
    [summary.targetProgressList]
  );

  const classTargetCompletedCount = useMemo(
    () => classTargetItems.filter((tp) => tp.pct >= 100).length,
    [classTargetItems]
  );

  const hasAnnualClassTarget = useMemo(
    () => classTargetItems.some((tp) => tp.target.semester === 'tahunan'),
    [classTargetItems]
  );

  const subTabItems: SectionTabItem<TahfidzSubTab>[] = [
    { id: 'ringkasan', label: 'Ringkasan & Target' },
    { id: 'setoran', label: 'Hafalan Baru', count: summary.newSetoranRecords.length },
    { id: 'murajaah', label: 'Murajaah', count: summary.murajaahRecords.length },
    { id: 'catatan', label: 'Catatan & Sertifikat', count: recordsWithNotes.length },
  ];

  if (loading) {
    return (
      <LoadingState
        message={`Memuat perkembangan Tahfidz ${selectedChild.studentName}...`}
      />
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={handleRefresh} />;
  }

  return (
    <div className="space-y-4">
      {/* Calm section intro banner */}
      <SurfaceCard variant="mint" padding="md" className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fig-radius-md)] bg-brand-600 text-white shadow-[var(--fig-shadow-xs)]"
            >
              <BookMarked className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-ink">
                Tahfidz &amp; Hafalan Al-Qur&apos;an · {selectedChild.studentName}
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                {selectedChild.className} · Fase {selectedChild.phase} · TA {academicYearName}{' '}
                (akses baca saja)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            aria-label="Muat ulang data Tahfidz"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-[var(--fig-radius-md)] border border-brand-200 bg-surface text-brand-700 hover:bg-brand-50 transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-start gap-2 rounded-[var(--fig-radius-md)] border border-brand-200/80 bg-surface/90 px-3 py-2 text-xs leading-relaxed text-ink-muted">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-brand-700" aria-hidden="true" />
          <p>
            <strong className="text-ink">Mutaba&apos;ah</strong> mencatat pembiasaan membaca
            Al-Qur&apos;an di rumah, sedangkan <strong className="text-ink">Tahfidz</strong>{' '}
            mencatat hafalan &amp; kualitas setoran yang diuji guru. Setoran yang belum
            diverifikasi tidak dihitung sebagai hafalan terverifikasi.
          </p>
        </div>
      </SurfaceCard>

      {/* Keyboard-accessible Sub-navigation */}
      <SectionTabs
        items={subTabItems}
        activeId={subTab}
        onChange={setSubTab}
        ariaLabel="Sub-halaman Tahfidz & Hafalan"
        className="w-full"
      />

      {/* RINGKASAN & TARGET */}
      {subTab === 'ringkasan' && (
        <div className="space-y-4">
          {/* Reuse the exact consistent Hafalan Berikutnya card */}
          <ParentNextMemorizationCard
            schoolId={schoolId}
            academicYearId={academicYearId}
            familyAccount={familyAccount}
            selectedChild={selectedChild}
            actorUid={actorUid}
            sharedData={activeSnapshot}
            onPracticeNoteUpdated={handlePracticeUpdated}
            hideViewAll
          />

          {/* Separated Progress: Target Kelas vs Program / Juz */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <SurfaceCard padding="md" className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-ink-muted">
                    Progres Target Kelas
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold font-mono tabular-nums text-ink">
                    {resolvedTargets.hasClassTargets
                      ? `${resolvedTargets.classTargetPct}%`
                      : 'Belum ada'}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--fig-radius-sm)] bg-brand-100 text-brand-700"
                >
                  <CheckCircle2 className="h-4 w-4" />
                </span>
              </div>
              {resolvedTargets.hasClassTargets ? (
                <>
                  <svg
                    viewBox="0 0 100 6"
                    preserveAspectRatio="none"
                    className="block h-2.5 w-full overflow-hidden rounded-full bg-brand-100"
                    role="progressbar"
                    aria-valuenow={Math.min(100, Math.max(0, resolvedTargets.classTargetPct))}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Progres target kelas"
                  >
                    {resolvedTargets.classTargetPct > 0 && (
                      <rect
                        x="0"
                        y="0"
                        width={Math.min(100, Math.max(0, resolvedTargets.classTargetPct))}
                        height="6"
                        rx="3"
                        fill="#087F5B"
                      />
                    )}
                  </svg>
                  <p className="text-xs text-ink-muted tabular-nums">
                    <strong className="text-ink">
                      {resolvedTargets.classTargetCoveredVerses}
                    </strong>{' '}
                    / {resolvedTargets.classTargetTotalVerses} ayat unik terverifikasi
                    {resolvedTargets.isClassTargetAchieved ? ' · Target kelas tercapai' : ''}
                  </p>
                </>
              ) : (
                <p className="text-xs text-ink-muted">
                  Guru PAI belum menetapkan target kelas pada tahun ajaran ini.
                </p>
              )}
            </SurfaceCard>

            <SurfaceCard padding="md" className="space-y-3">
              <p className="text-xs font-medium text-ink-muted">Progres Program / Juz</p>
              <div className="space-y-3">
                {programStages.map((st) => {
                  const meta = TAHFIDZ_STAGE_STATUS_META[st.displayStatus];
                  const pct = Math.min(100, Math.max(0, st.progress.pct));
                  return (
                    <div key={st.program.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                          {!st.isUnlocked && (
                            <Lock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                          )}
                          {st.program.shortLabel}
                        </span>
                        <span className="font-mono text-ink-muted tabular-nums">
                          {st.progress.verifiedVerses}/{st.progress.totalVerses} ({pct}%)
                        </span>
                      </div>
                      <svg
                        viewBox="0 0 100 6"
                        preserveAspectRatio="none"
                        className="block h-2 w-full overflow-hidden rounded-full bg-surface-muted"
                        aria-hidden="true"
                      >
                        {pct > 0 && (
                          <rect
                            x="0"
                            y="0"
                            width={pct}
                            height="6"
                            rx="3"
                            fill={st.isUnlocked ? '#087F5B' : '#94A3B8'}
                          />
                        )}
                      </svg>
                      <StatusLabel
                        tone={st.isUnlocked ? STAGE_STATUS_TONE[st.displayStatus] : 'neutral'}
                      >
                        {st.isUnlocked ? meta.label : 'Menunggu verifikasi tahap sebelumnya'}
                      </StatusLabel>
                    </div>
                  );
                })}
              </div>
            </SurfaceCard>
          </div>

          {/* 8 Summary StatCards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard
              compact
              tone="brand"
              icon={<BookOpenCheck className="h-4 w-4" />}
              label="Ayat Terverifikasi"
              value={summary.totalUniqueVerifiedVerses}
            />
            <StatCard
              compact
              tone="brand"
              icon={<BookMarked className="h-4 w-4" />}
              label="Surah Terverifikasi"
              value={summary.totalVerifiedSurahs}
            />
            <StatCard
              compact
              tone="info"
              icon={<CalendarDays className="h-4 w-4" />}
              label="Setoran Bulan Ini"
              value={summary.currentMonthNewSetoranCount}
            />
            <StatCard
              compact
              tone="default"
              icon={<Repeat className="h-4 w-4" />}
              label="Kegiatan Murajaah"
              value={summary.murajaahCount}
            />
            <StatCard
              compact
              tone={summary.waitingReviewCount > 0 ? 'warning' : 'default'}
              icon={<Clock className="h-4 w-4" />}
              label="Menunggu Pemeriksaan"
              value={summary.waitingReviewCount}
              hint={
                summary.waitingReviewCount === 0
                  ? 'Semua catatan telah diperiksa'
                  : 'Belum dihitung terverifikasi'
              }
            />
            <StatCard
              compact
              tone={summary.needsStrengtheningCount > 0 ? 'warning' : 'default'}
              icon={<HeartHandshake className="h-4 w-4" />}
              label="Perlu Penguatan"
              value={summary.needsStrengtheningCount}
            />
            <StatCard
              compact
              tone={summary.needsRepeatCount > 0 ? 'danger' : 'default'}
              icon={<RefreshCw className="h-4 w-4" />}
              label="Perlu Setoran Ulang"
              value={summary.needsRepeatCount}
            />
            <StatCard
              compact
              tone="default"
              icon={<CalendarDays className="h-4 w-4" />}
              label="Setoran Terakhir"
              value={summary.latestDate ? formatIndonesianDate(summary.latestDate) : 'Belum ada'}
            />
          </div>

          {/* Verified surahs list */}
          {summary.verifiedSurahList.length > 0 && (
            <SurfaceCard
              padding="md"
              title="Surah dengan Hafalan Terverifikasi"
              description="Daftar surah yang memiliki minimal satu ayat lulus dan terverifikasi guru."
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {summary.verifiedSurahList.map((s) => (
                  <div
                    key={s.surahNumber}
                    className="flex items-center gap-2 rounded-[var(--fig-radius-md)] border border-brand-200 bg-brand-50/60 px-3 py-2 text-xs font-semibold text-brand-800"
                  >
                    <span className="font-mono text-brand-600 tabular-nums">
                      {s.surahNumber}.
                    </span>
                    <span className="truncate">{s.nameLatin}</span>
                  </div>
                ))}
              </div>
            </SurfaceCard>
          )}

          {/* Published Target List */}
          <SurfaceCard padding="md" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-brand-700" aria-hidden="true" />
                <h3 className="text-sm font-bold text-ink">
                  Daftar Target &amp; Rekomendasi Guru
                </h3>
              </div>
              {classTargetItems.length > 0 && hasAnnualClassTarget && (
                <StatusLabel tone="info">2 Semester (Ganjil &amp; Genap)</StatusLabel>
              )}
            </div>

            {summary.targetProgressList.length === 0 ? (
              <p className="text-xs leading-relaxed text-ink-muted">
                Belum ada target hafalan yang dipublikasikan guru pada tahun ajaran ini.
              </p>
            ) : (
              <div className="space-y-5">
                {classTargetItems.length > 0 && (
                  <div className="space-y-3">
                    <div className="rounded-[var(--fig-radius-lg)] border border-brand-200 bg-brand-50/60 p-3.5 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold uppercase tracking-wide text-brand-800">
                            Target Kelas · {selectedChild.className}
                          </h4>
                          <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                            <strong className="text-ink">
                              {classTargetCompletedCount}/{classTargetItems.length}
                            </strong>{' '}
                            surah tuntas ·{' '}
                            <strong className="text-ink">
                              {resolvedTargets.classTargetCoveredVerses}
                            </strong>
                            /{resolvedTargets.classTargetTotalVerses} ayat terverifikasi
                          </p>
                        </div>
                        <span className="font-mono text-sm font-bold tabular-nums text-brand-700 shrink-0">
                          {resolvedTargets.classTargetPct}%
                        </span>
                      </div>
                      <svg
                        viewBox="0 0 100 6"
                        preserveAspectRatio="none"
                        className="block h-2 w-full overflow-hidden rounded-full bg-surface border border-brand-200/70"
                        role="progressbar"
                        aria-valuenow={Math.min(100, Math.max(0, resolvedTargets.classTargetPct))}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label="Ringkasan progres target kelas"
                      >
                        {resolvedTargets.classTargetPct > 0 && (
                          <rect
                            x="0"
                            y="0"
                            width={Math.min(100, Math.max(0, resolvedTargets.classTargetPct))}
                            height="6"
                            rx="3"
                            fill="#087F5B"
                          />
                        )}
                      </svg>
                    </div>

                    <div className="space-y-2.5">
                      {classTargetItems.map((tp) => {
                        const pct = Math.min(100, Math.max(0, tp.pct));
                        const statusLabel =
                          pct >= 100 ? 'Tuntas' : tp.coveredVerses > 0 ? 'Berjalan' : 'Belum Dimulai';
                        const statusTone: StatusTone =
                          pct >= 100 ? 'success' : tp.coveredVerses > 0 ? 'info' : 'neutral';
                        const semesterLabel = formatTahfidzTargetSemesterLabel(tp.target.semester);
                        const extraPeriod =
                          tp.target.periodLabel && tp.target.periodLabel !== semesterLabel
                            ? ` · ${tp.target.periodLabel}`
                            : '';
                        return (
                          <div
                            key={tp.target.id}
                            className="rounded-[var(--fig-radius-lg)] border border-line bg-islamic-cream/55 p-3.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-bold text-ink">
                                    Q.S. {tp.surahLabel} · {tp.rangeLabel}
                                  </p>
                                  <StatusLabel tone={statusTone}>{statusLabel}</StatusLabel>
                                </div>
                                <p className="text-xs text-ink-muted">
                                  {semesterLabel}
                                  {extraPeriod}
                                  {tp.target.dueDate
                                    ? ` · Tenggat ${formatIndonesianDate(tp.target.dueDate)}`
                                    : ''}
                                </p>
                              </div>
                              <span className="font-mono text-sm font-bold tabular-nums text-brand-700 shrink-0">
                                {pct}%
                              </span>
                            </div>
                            <svg
                              viewBox="0 0 100 6"
                              preserveAspectRatio="none"
                              className="block h-2 w-full overflow-hidden rounded-full bg-surface border border-line"
                              aria-hidden="true"
                            >
                              {pct > 0 && (
                                <rect x="0" y="0" width={pct} height="6" rx="3" fill="#087F5B" />
                              )}
                            </svg>
                            <p className="text-xs text-ink-muted tabular-nums">
                              Tercapai <strong className="text-ink">{tp.coveredVerses}</strong> ayat ·
                              Sisa target <strong className="text-ink">{tp.remainingVerses}</strong> ayat.
                            </p>
                            {tp.target.guidance && (
                              <p className="rounded-[var(--fig-radius-md)] border border-brand-200/70 bg-brand-50/50 px-3 py-2 text-xs leading-relaxed text-ink">
                                <strong className="text-brand-800">Arahan guru:</strong>{' '}
                                {tp.target.guidance}
                              </p>
                            )}
                            {tp.target.notes && (
                              <p className="rounded-[var(--fig-radius-md)] border border-line bg-surface px-3 py-2 text-xs leading-relaxed text-ink">
                                <strong className="text-brand-800">Catatan pendampingan:</strong>{' '}
                                {tp.target.notes}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {studentTargetItems.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                      Target Individual · {selectedChild.studentName}
                    </h4>
                    {studentTargetItems.map((tp) => {
                      const pct = Math.min(100, Math.max(0, tp.pct));
                      const statusLabel =
                        pct >= 100 ? 'Tuntas' : tp.coveredVerses > 0 ? 'Berjalan' : 'Belum Dimulai';
                      const statusTone: StatusTone =
                        pct >= 100 ? 'success' : tp.coveredVerses > 0 ? 'info' : 'neutral';
                      const semesterLabel = formatTahfidzTargetSemesterLabel(tp.target.semester);
                      const extraPeriod =
                        tp.target.periodLabel && tp.target.periodLabel !== semesterLabel
                          ? ` · ${tp.target.periodLabel}`
                          : '';
                      return (
                        <div
                          key={tp.target.id}
                          className="rounded-[var(--fig-radius-lg)] border border-line bg-islamic-cream/55 p-3.5 space-y-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-bold text-ink">
                                  Q.S. {tp.surahLabel} · {tp.rangeLabel}
                                </p>
                                <StatusLabel tone={statusTone}>{statusLabel}</StatusLabel>
                              </div>
                              <p className="text-xs text-ink-muted">
                                {semesterLabel}
                                {extraPeriod}
                                {tp.target.dueDate
                                  ? ` · Tenggat ${formatIndonesianDate(tp.target.dueDate)}`
                                  : ''}
                              </p>
                            </div>
                            <span className="font-mono text-sm font-bold tabular-nums text-brand-700 shrink-0">
                              {pct}%
                            </span>
                          </div>
                          <svg
                            viewBox="0 0 100 6"
                            preserveAspectRatio="none"
                            className="block h-2 w-full overflow-hidden rounded-full bg-surface border border-line"
                            aria-hidden="true"
                          >
                            {pct > 0 && (
                              <rect x="0" y="0" width={pct} height="6" rx="3" fill="#087F5B" />
                            )}
                          </svg>
                          <p className="text-xs text-ink-muted tabular-nums">
                            Tercapai <strong className="text-ink">{tp.coveredVerses}</strong> ayat ·
                            Sisa target <strong className="text-ink">{tp.remainingVerses}</strong> ayat.
                          </p>
                          {tp.target.guidance && (
                            <p className="rounded-[var(--fig-radius-md)] border border-brand-200/70 bg-brand-50/50 px-3 py-2 text-xs leading-relaxed text-ink">
                              <strong className="text-brand-800">Arahan guru:</strong>{' '}
                              {tp.target.guidance}
                            </p>
                          )}
                          {tp.target.notes && (
                            <p className="rounded-[var(--fig-radius-md)] border border-line bg-surface px-3 py-2 text-xs leading-relaxed text-ink">
                              <strong className="text-brand-800">Catatan pendampingan:</strong>{' '}
                              {tp.target.notes}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}

      {/* RIWAYAT SETORAN (HAFALAN BARU) & MURAJAAH */}
      {(subTab === 'setoran' || subTab === 'murajaah') && (
        <SurfaceCard padding="md" className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-ink">
              {subTab === 'setoran'
                ? 'Riwayat Setoran Hafalan Baru'
                : 'Riwayat Kegiatan Murajaah'}
            </h3>
            <p className="text-xs text-ink-muted">
              {subTab === 'setoran'
                ? 'Menampilkan setoran hafalan baru yang telah diperiksa guru (terpisah dari murajaah).'
                : 'Menampilkan pengulangan hafalan (murajaah) agar tidak dihitung ganda dengan hafalan baru.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              aria-label="Filter surah"
              value={surahFilter}
              onChange={(e) =>
                setSurahFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="min-h-[44px] w-full rounded-[var(--fig-radius-md)] border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            >
              <option value="all">Semua Surah</option>
              {summary.surahOptions.map((s) => (
                <option key={s.surahNumber} value={s.surahNumber}>
                  {s.surahNumber}. {s.nameLatin}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as ParentTahfidzDisplayStatus | 'all')
              }
              className="min-h-[44px] w-full rounded-[var(--fig-radius-md)] border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            >
              <option value="all">Semua Status</option>
              <option value="terverifikasi">Terverifikasi</option>
              <option value="menunggu_pemeriksaan">Menunggu Pemeriksaan</option>
              <option value="perlu_penguatan">Perlu Penguatan</option>
              <option value="perlu_setoran_ulang">Perlu Setoran Ulang</option>
            </select>
            <input
              type="month"
              aria-label="Filter bulan"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="min-h-[44px] w-full rounded-[var(--fig-radius-md)] border border-line bg-surface px-3 py-2 text-sm tabular-nums text-ink focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            />
          </div>

          {subTab === 'setoran' ? (
            filteredSetoran.length === 0 ? (
              <EmptyState
                icon={<BookMarked className="h-5 w-5" />}
                title="Belum ada riwayat setoran hafalan baru"
                description="Setoran yang telah diperiksa guru untuk anak ini akan tampil di sini."
              />
            ) : (
              <div className="space-y-3">
                {filteredSetoran.map((item) => (
                  <TahfidzRecordCard key={item.record.id} item={item} />
                ))}
              </div>
            )
          ) : filteredMurajaah.length === 0 ? (
            <EmptyState
              icon={<Repeat className="h-5 w-5" />}
              title="Belum ada riwayat murajaah"
              description="Kegiatan pengulangan hafalan (murajaah) yang dicatat guru akan tampil terpisah di sini."
            />
          ) : (
            <div className="space-y-3">
              {filteredMurajaah.map((item) => (
                <TahfidzRecordCard key={item.record.id} item={item} />
              ))}
            </div>
          )}
        </SurfaceCard>
      )}

      {/* CATATAN GURU & SERTIFIKAT */}
      {subTab === 'catatan' && (
        <div className="space-y-4">
          <SurfaceCard padding="md" className="space-y-3">
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-brand-700" aria-hidden="true" />
              <h3 className="text-sm font-bold text-ink">
                Catatan Apresiasi &amp; Pembinaan Guru
              </h3>
            </div>
            {recordsWithNotes.length === 0 ? (
              <p className="text-xs leading-relaxed text-ink-muted">
                Belum ada catatan khusus dari guru pada riwayat setoran tahun ajaran ini.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {recordsWithNotes.slice(0, 15).map((item) => (
                  <article key={item.record.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink">
                        Q.S. {item.surahLabel} ({item.rangeLabel}) · {item.kindLabel}
                      </span>
                      <span className="text-ink-muted tabular-nums">
                        {formatIndonesianDate(item.record.date)}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-ink">
                      &ldquo;{item.record.notes}&rdquo;
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      Penguji: {item.record.examinerName || 'Guru PAI'}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard variant="cream" padding="md" className="space-y-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-brand-700" aria-hidden="true" />
              <h3 className="text-sm font-bold text-ink">Sertifikat Tahfidz Resmi</h3>
            </div>
            <p className="text-xs leading-relaxed text-ink-muted">
              Belum ada sertifikat Tahfidz yang diterbitkan secara resmi untuk{' '}
              <strong className="text-ink">{selectedChild.studentName}</strong>. Sistem hanya
              menampilkan sertifikat yang telah disahkan dan diterbitkan oleh sekolah agar draf
              internal tidak tampil ke orang tua.
            </p>
          </SurfaceCard>
        </div>
      )}
    </div>
  );
}

function TahfidzRecordCard({ item }: { item: ParentTahfidzAnnotatedRecord }) {
  const { record, displayStatus, kindLabel, surahLabel, rangeLabel } = item;
  const meta = PARENT_TAHFIDZ_STATUS_META[displayStatus];

  return (
    <article className="rounded-[var(--fig-radius-lg)] border border-line bg-surface-muted/55 p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink">
            Q.S. {surahLabel} · {rangeLabel}{' '}
            <span className="font-normal text-ink-muted tabular-nums">
              ({record.verseCount} ayat)
            </span>
          </p>
          <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
            {formatIndonesianDate(record.date)} · {kindLabel}
            {record.examinerName ? ` · Penguji: ${record.examinerName}` : ''}
          </p>
        </div>
        <StatusLabel tone={RECORD_STATUS_TONE[displayStatus]}>{meta.label}</StatusLabel>
      </div>

      {/* 5 official teacher-assigned rubric scores (never recomputed or altered) */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center">
        {[
          { label: 'Kelancaran', val: record.fluencyScore },
          { label: 'Ketepatan', val: record.accuracyScore },
          { label: 'Tajwid', val: record.tajwidScore },
          { label: 'Makhraj', val: record.makhrajScore },
          { label: 'Adab', val: record.adabScore },
          { label: 'Rata-rata', val: record.averageScore, highlight: true },
        ].map((sc) => (
          <div
            key={sc.label}
            className={`rounded-[var(--fig-radius-md)] border px-1.5 py-2 ${
              sc.highlight
                ? 'border-brand-200 bg-brand-100/70 text-brand-800'
                : 'border-line bg-surface text-ink'
            }`}
          >
            <p className="text-[10px] font-medium opacity-75">{sc.label}</p>
            <p className="mt-0.5 font-mono text-sm font-bold tabular-nums">{sc.val}</p>
          </div>
        ))}
      </div>

      <p className="text-xs text-ink-muted">
        <strong className="text-ink">Predikat:</strong> {TAHFIDZ_PREDICATE_LABELS[record.predicate]}
      </p>

      {record.notes && (
        <p className="rounded-[var(--fig-radius-md)] border border-line bg-surface px-3 py-2 text-xs leading-relaxed text-ink">
          <strong className="text-brand-800">Catatan guru:</strong> {record.notes}
        </p>
      )}
    </article>
  );
}
