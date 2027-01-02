import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  BookOpenCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FileCheck2,
  Home,
  Lock,
  LogOut,
  MessageSquareText,
  Printer,
  Save,
  Send,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { StudentAvatar } from '../../components/StudentAvatar';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews';
import {
  SectionTabs,
  StatCard,
  StatusLabel,
  SurfaceCard,
  type SectionTabItem,
  type StatusTone,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import {
  loadParentChildMutabaahData,
  loadParentChildPublishedReports,
  loadParentChildTahfidzData,
  loadParentPortalContext,
  saveParentWeeklyReport,
} from '../../repositories/parentPortalRepository';
import {
  HOME_REPORT_STATUS_META,
  makeMutabaahHomeReportId,
} from '../../utils/mutabaahHomeUtils';
import {
  WEEKDAY_SHORT_LABELS,
  formatShortDayMonth,
  getTodayLocalIso,
  getWeekDatesFromAnchor,
  shiftIsoDate,
} from '../../utils/mutabaahRecapUtils';
import { buildParentTahfidzSummary } from '../../utils/parentTahfidzUtils';
import { resolveStudentTargets } from '../../utils/tahfidzProgramUtils';
import { formatIndonesianDate } from '../../utils/syncLogic';
import { IntegratedReportPrintView } from '../../features/reports/IntegratedReportPrintView';
import { ParentTahfidzSection } from '../../features/mutabaah/ParentTahfidzSection';
import {
  ParentNextMemorizationCard,
  type ParentChildTahfidzSnapshot,
} from '../../features/mutabaah/ParentNextMemorizationCard';
import { DEFAULT_SCHOOL_ID, DEFAULT_SCHOOL_NAME } from '../../utils/constants';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type {
  AcademicYear,
  FamilyLink,
  IntegratedReport,
  MutabaahAchievementCode,
  MutabaahHomeReport,
  MutabaahHomeReportStatus,
  MutabaahIndicator,
  MutabaahRecord,
  TahfidzPracticeNote,
} from '../../types';

type PortalTab = 'beranda' | 'monitoring' | 'tahfidz' | 'rapor';

const CODE_OPTIONS: Array<{
  code: MutabaahAchievementCode | null;
  short: string;
  label: string;
  activeClass: string;
}> = [
  {
    code: 'M',
    short: 'M',
    label: 'Mandiri',
    activeClass: 'bg-brand-600 text-white border-brand-600',
  },
  {
    code: 'B',
    short: 'B',
    label: 'Bimbingan',
    activeClass: 'bg-amber-600 text-white border-amber-600',
  },
  {
    code: 'BELUM',
    short: '–',
    label: 'Belum',
    activeClass: 'bg-[var(--fig-status-danger-fg)] text-white border-[var(--fig-status-danger-fg)]',
  },
  {
    code: null,
    short: '○',
    label: 'Kosong',
    activeClass: 'bg-surface-muted text-ink border-ink-muted',
  },
];

const HOME_REPORT_TONE: Record<MutabaahHomeReportStatus, StatusTone> = {
  draft: 'neutral',
  masuk: 'info',
  perlu_klarifikasi: 'warning',
  terverifikasi: 'success',
};

export function ParentPortalPage() {
  const { user, familyAccount, logout } = useAuth();
  const { showToast } = useToast();
  const { isOnline } = useOnlineStatus();

  const schoolId = familyAccount?.schoolId || DEFAULT_SCHOOL_ID;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeLinks, setActiveLinks] = useState<FamilyLink[]>([]);
  const [activeYear, setActiveYear] = useState<AcademicYear | null>(null);
  const [indicators, setIndicators] = useState<MutabaahIndicator[]>([]);

  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [weekAnchor, setWeekAnchor] = useState(() => getTodayLocalIso());
  const [selectedDayIdx, setSelectedDayIdx] = useState(() => {
    const jsDay = new Date().getDay();
    return jsDay === 0 ? 6 : jsDay - 1;
  });

  const [portalTab, setPortalTab] = useState<PortalTab>('beranda');
  const [publishedReports, setPublishedReports] = useState<IntegratedReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [printingReport, setPrintingReport] = useState<IntegratedReport | null>(null);

  const [childLoading, setChildLoading] = useState(false);
  const [childReports, setChildReports] = useState<MutabaahHomeReport[]>([]);
  const [childRecords, setChildRecords] = useState<MutabaahRecord[]>([]);
  const [matrixValues, setMatrixValues] = useState<
    Record<string, MutabaahAchievementCode | null>
  >({});
  const [summaryNotes, setSummaryNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Single shared Tahfidz snapshot per selected child (prevents duplicate queries)
  const [tahfidzSnapshot, setTahfidzSnapshot] = useState<ParentChildTahfidzSnapshot | null>(null);
  const [tahfidzLoading, setTahfidzLoading] = useState(false);
  const [tahfidzError, setTahfidzError] = useState('');

  const weekDates = useMemo(() => getWeekDatesFromAnchor(weekAnchor), [weekAnchor]);
  const weekStart = weekDates[0];
  const weekEnd = weekDates[6];

  const loadContext = useCallback(async () => {
    if (!familyAccount) return;
    setLoading(true);
    setError('');
    try {
      const ctx = await loadParentPortalContext(schoolId, familyAccount, user?.uid);
      setActiveLinks(ctx.activeLinks);
      setActiveYear(ctx.activeYear);
      setIndicators(ctx.indicators);
      setSelectedStudentId((prev) =>
        prev && ctx.activeLinks.some((l) => l.studentId === prev)
          ? prev
          : ctx.activeLinks[0]?.studentId || ''
      );
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [schoolId, familyAccount, user?.uid]);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  const selectedChild = useMemo(
    () => activeLinks.find((l) => l.studentId === selectedStudentId) || null,
    [activeLinks, selectedStudentId]
  );

  // Load published reports strictly bound to (familyAccount.id, selectedStudentId)
  useEffect(() => {
    let active = true;
    if (!familyAccount || !selectedStudentId) {
      setPublishedReports([]);
      return;
    }
    setReportsLoading(true);
    void loadParentChildPublishedReports(schoolId, familyAccount.id, selectedStudentId)
      .then((list) => {
        if (active) setPublishedReports(list);
      })
      .finally(() => {
        if (active) setReportsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [schoolId, familyAccount, selectedStudentId]);

  // Load Mutaba'ah data strictly bound to (familyAccount.id, selectedChild.studentId)
  const loadChildData = useCallback(async () => {
    if (!familyAccount || !activeYear || !selectedChild) {
      setChildReports([]);
      setChildRecords([]);
      return;
    }
    setChildLoading(true);
    try {
      const res = await loadParentChildMutabaahData(
        schoolId,
        activeYear.id,
        familyAccount.id,
        selectedChild.studentId
      );
      setChildReports(res.reports);
      setChildRecords(res.records);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal memuat data anak',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setChildLoading(false);
    }
  }, [schoolId, familyAccount, activeYear, selectedChild, showToast]);

  useEffect(() => {
    void loadChildData();
  }, [loadChildData]);

  // Load Tahfidz snapshot once per selected child & academic year
  const loadChildTahfidz = useCallback(async () => {
    if (!familyAccount || !activeYear || !selectedChild) {
      setTahfidzSnapshot(null);
      setTahfidzError('');
      return;
    }
    setTahfidzLoading(true);
    setTahfidzError('');
    try {
      const res = await loadParentChildTahfidzData(
        schoolId,
        activeYear.id,
        selectedChild.studentId,
        selectedChild.classId,
        familyAccount.id,
        user?.uid
      );
      setTahfidzSnapshot(res);
    } catch (err) {
      setTahfidzSnapshot(null);
      setTahfidzError(getFriendlyFirebaseError(err));
    } finally {
      setTahfidzLoading(false);
    }
  }, [schoolId, familyAccount, activeYear, selectedChild, user?.uid]);

  useEffect(() => {
    void loadChildTahfidz();
  }, [loadChildTahfidz]);

  const handlePracticeNoteUpdated = useCallback((saved: TahfidzPracticeNote) => {
    setTahfidzSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        practiceNotes: [
          ...prev.practiceNotes.filter((n) => n.targetId !== saved.targetId),
          saved,
        ],
      };
    });
  }, []);

  const childIndicators = useMemo(() => {
    if (!selectedChild) return [];
    return indicators.filter((i) => i.phase === selectedChild.phase);
  }, [indicators, selectedChild]);

  const currentReport = useMemo(() => {
    if (!activeYear || !selectedChild) return null;
    const expectedId = makeMutabaahHomeReportId(
      activeYear.id,
      selectedChild.studentId,
      weekStart
    );
    return (
      childReports.find((r) => r.id === expectedId) ||
      childReports.find((r) => r.weekStart === weekStart) ||
      null
    );
  }, [activeYear, selectedChild, childReports, weekStart]);

  useEffect(() => {
    const nextMatrix: Record<string, MutabaahAchievementCode | null> = {};
    for (const rec of childRecords) {
      if (rec.date >= weekStart && rec.date <= weekEnd) {
        nextMatrix[`${rec.indicatorId}|${rec.date}`] = rec.achievementCode;
      }
    }
    setMatrixValues(nextMatrix);
    setSummaryNotes(currentReport?.summaryNotes || '');
  }, [childRecords, currentReport, weekStart, weekEnd]);

  const tahfidzSummary = useMemo(() => {
    if (!selectedChild || !tahfidzSnapshot) return null;
    return buildParentTahfidzSummary({
      studentId: selectedChild.studentId,
      classId: selectedChild.classId,
      records: tahfidzSnapshot.records,
      targets: tahfidzSnapshot.targets,
    });
  }, [selectedChild, tahfidzSnapshot]);

  const latestTeacherNotes = useMemo(() => {
    if (!tahfidzSummary) return [];
    return tahfidzSummary.annotatedRecords
      .filter((item) => item.record.notes.trim().length > 0)
      .slice(0, 3);
  }, [tahfidzSummary]);

  const classTargetOverview = useMemo(() => {
    if (!selectedChild || !tahfidzSnapshot || !tahfidzSummary) return null;
    const classItems = tahfidzSummary.targetProgressList.filter(
      (tp) => tp.target.scope === 'class'
    );
    if (classItems.length === 0) return null;
    const resolved = resolveStudentTargets({
      studentId: selectedChild.studentId,
      classId: selectedChild.classId,
      allTargets: tahfidzSnapshot.targets,
      studentRecords: tahfidzSnapshot.records,
      practiceNotes: tahfidzSnapshot.practiceNotes,
      publishedOnly: true,
    });
    return {
      totalSurahs: classItems.length,
      completedSurahs: classItems.filter((tp) => tp.pct >= 100).length,
      pct: Math.min(100, Math.max(0, resolved.classTargetPct)),
      hasAnnual: classItems.some((tp) => tp.target.semester === 'tahunan'),
    };
  }, [selectedChild, tahfidzSnapshot, tahfidzSummary]);

  const isReadOnly = Boolean(
    !isOnline ||
      (currentReport &&
        (currentReport.isLocked ||
          currentReport.channel === 'KARTU_CETAK' ||
          currentReport.status === 'terverifikasi' ||
          currentReport.status === 'masuk'))
  );

  const filledCount = useMemo(
    () => Object.values(matrixValues).filter(Boolean).length,
    [matrixValues]
  );

  function setCell(indicatorId: string, isoDate: string, code: MutabaahAchievementCode | null) {
    if (isReadOnly) return;
    setMatrixValues((prev) => ({
      ...prev,
      [`${indicatorId}|${isoDate}`]: code,
    }));
  }

  async function handleSave(targetStatus: 'draft' | 'masuk') {
    if (!user || !familyAccount || !activeYear || !selectedChild || saving) return;
    setSaving(true);
    try {
      await saveParentWeeklyReport({
        schoolId,
        academicYearId: activeYear.id,
        semester: activeYear.activeSemester,
        family: familyAccount,
        childLink: selectedChild,
        actorUid: user.uid,
        weekStart,
        weekEnd,
        summaryNotes,
        targetStatus,
        indicators: childIndicators,
        matrixValues,
        existingRecords: childRecords,
      });
      await loadChildData();
      showToast({
        type: 'success',
        title:
          targetStatus === 'masuk'
            ? 'Laporan mingguan terkirim'
            : 'Draf tersimpan sementara',
        description: `${selectedChild.studentName} (${formatShortDayMonth(weekStart)} – ${formatShortDayMonth(weekEnd)})`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan laporan',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setSaving(false);
    }
  }

  const portalTabItems: SectionTabItem<PortalTab>[] = [
    { id: 'beranda', label: 'Beranda', icon: Home },
    { id: 'monitoring', label: "Mutaba'ah", icon: ClipboardList },
    { id: 'tahfidz', label: 'Tahfidz', icon: BookMarked },
    { id: 'rapor', label: 'Rapor', icon: FileCheck2, count: publishedReports.length },
  ];

  if (!familyAccount) return null;

  return (
    <div className="relative min-h-screen bg-canvas pb-16 overflow-x-clip">
      {/* Decorative Islamic geometric background (hidden when printing) */}
      <div className="print:hidden pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <img
          src="/assets/aistudio/_Pngtree_islamic_geometric_patterns_and_moon_20523091_79c2a158.jpg"
          alt=""
          className="h-full w-full object-cover object-right-top"
        />
        <div className="absolute inset-0 bg-canvas/25" />
      </div>

      {/* Compact mobile-first header — zero school admin menus */}
      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2.5 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark className="h-9 w-9 shrink-0 object-contain" variant="dark" />
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-ink">
                Portal Orang Tua
              </p>
              <p className="truncate text-[11px] text-ink-muted">
                {DEFAULT_SCHOOL_NAME} ·{' '}
                <span className="font-mono">{familyAccount.familyCode}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <span className="hidden sm:inline-flex">
              <StatusLabel
                tone={isOnline ? 'success' : 'warning'}
                icon={
                  isOnline ? (
                    <Wifi className="h-3.5 w-3.5" />
                  ) : (
                    <WifiOff className="h-3.5 w-3.5" />
                  )
                }
              >
                {isOnline ? 'Online' : 'Offline'}
              </StatusLabel>
            </span>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-muted transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-3xl space-y-5 px-4 pt-5">
        {/* 1. Family identity card */}
        <SurfaceCard variant="mint" padding="md" className="space-y-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-brand-700">Assalamu&apos;alaikum,</p>
              <h1 className="mt-0.5 font-display text-lg sm:text-xl font-bold tracking-tight text-ink">
                {familyAccount.guardianName}
              </h1>
              <p className="mt-0.5 truncate text-xs text-ink-muted">
                {user?.email}
                {activeYear ? ` · TA ${activeYear.name}` : ''}
              </p>
            </div>
            <span className="inline-flex sm:hidden">
              <StatusLabel
                tone={isOnline ? 'success' : 'warning'}
                icon={
                  isOnline ? (
                    <Wifi className="h-3.5 w-3.5" />
                  ) : (
                    <WifiOff className="h-3.5 w-3.5" />
                  )
                }
              >
                {isOnline ? 'Online' : 'Offline'}
              </StatusLabel>
            </span>
          </div>
        </SurfaceCard>

        {loading ? (
          <LoadingState message="Memuat daftar anak & indikator Mutaba'ah..." />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadContext()} />
        ) : activeLinks.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="Belum ada anak yang terhubung"
            description="Hubungi Admin SDN 3 Genteng Wetan untuk menautkan peserta didik ke akun keluarga ini."
          />
        ) : !activeYear ? (
          <EmptyState
            icon={<Clock className="h-5 w-5" />}
            title="Tahun ajaran aktif belum tersedia"
            description="Sekolah belum menetapkan tahun ajaran aktif. Silakan hubungi Guru PAI."
          />
        ) : (
          <>
            {/* 2. Multi-child switcher */}
            <section aria-label="Pemilih anak" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Pilih Anak ({activeLinks.length})
                </p>
                {selectedChild && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 truncate">
                    <StudentAvatar
                      name={selectedChild.studentName}
                      photoURL={selectedChild.studentPhotoURL}
                      size="xs"
                    />
                    <span className="truncate">Aktif: {selectedChild.studentName}</span>
                  </p>
                )}
              </div>
              <div
                className={`grid gap-2.5 ${
                  activeLinks.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {activeLinks.map((child) => {
                  const selected = child.studentId === selectedStudentId;
                  return (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => setSelectedStudentId(child.studentId)}
                      aria-pressed={selected}
                      className={`min-h-[68px] rounded-[var(--fig-radius-lg)] border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand-600 ${
                        selected
                          ? 'border-brand-600 bg-brand-100/60 shadow-[var(--fig-shadow-xs)]'
                          : 'border-line bg-surface hover:border-brand-200 hover:bg-brand-50/35'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <StudentAvatar
                            name={child.studentName}
                            photoURL={child.studentPhotoURL}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-display text-sm font-bold text-ink">
                              {child.studentName}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-ink-muted">
                              {child.className} · Fase {child.phase} · {child.relationshipLabel}
                            </p>
                          </div>
                        </div>
                        {selected && (
                          <CheckCircle2
                            className="h-5 w-5 shrink-0 text-brand-700"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {selectedChild && (
              <>
                {/* 3. Main keyboard-accessible navigation tabs */}
                <SectionTabs
                  items={portalTabItems}
                  activeId={portalTab}
                  onChange={setPortalTab}
                  ariaLabel="Navigasi Portal Orang Tua"
                  className="w-full"
                />

                {/* ========== BERANDA (CALM PARENT OVERVIEW) ========== */}
                {portalTab === 'beranda' && (
                  <div className="space-y-4">
                    {/* Compact child development summary */}
                    <section aria-label="Ringkasan perkembangan anak" className="grid grid-cols-3 gap-2.5">
                      <StatCard
                        compact
                        tone="brand"
                        label="Ayat Hafalan"
                        value={
                          tahfidzLoading
                            ? '…'
                            : tahfidzError
                              ? '—'
                              : tahfidzSummary?.totalUniqueVerifiedVerses ?? 0
                        }
                        hint="Terverifikasi"
                        onClick={() => setPortalTab('tahfidz')}
                      />
                      <StatCard
                        compact
                        tone="info"
                        label="Surah"
                        value={
                          tahfidzLoading
                            ? '…'
                            : tahfidzError
                              ? '—'
                              : tahfidzSummary?.totalVerifiedSurahs ?? 0
                        }
                        hint="Terverifikasi"
                        onClick={() => setPortalTab('tahfidz')}
                      />
                      <StatCard
                        compact
                        tone="default"
                        label="Rapor Terbit"
                        value={reportsLoading ? '…' : publishedReports.length}
                        hint="Siap dibaca"
                        onClick={() => setPortalTab('rapor')}
                      />
                    </section>

                    {/* Hero: Hafalan Berikutnya */}
                    {user && (
                      <ParentNextMemorizationCard
                        schoolId={schoolId}
                        academicYearId={activeYear.id}
                        familyAccount={familyAccount}
                        selectedChild={selectedChild}
                        actorUid={user.uid}
                        sharedData={tahfidzSnapshot}
                        sharedLoading={tahfidzLoading}
                        onPracticeNoteUpdated={handlePracticeNoteUpdated}
                        onOpenTahfidzTab={() => setPortalTab('tahfidz')}
                      />
                    )}

                    {/* Mutaba'ah weekly summary */}
                    <SurfaceCard padding="md" className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            aria-hidden="true"
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--fig-radius-md)] bg-brand-100 text-brand-700"
                          >
                            <ClipboardList className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <h2 className="text-sm font-bold text-ink">
                              Ringkasan Mutaba&apos;ah Pekan Ini
                            </h2>
                            <p className="text-xs text-ink-muted tabular-nums">
                              {formatShortDayMonth(weekStart)} – {formatShortDayMonth(weekEnd)} ·{' '}
                              {filledCount} catatan terisi
                            </p>
                          </div>
                        </div>
                        {currentReport ? (
                          <StatusLabel tone={HOME_REPORT_TONE[currentReport.status]}>
                            {HOME_REPORT_STATUS_META[currentReport.status].label}
                          </StatusLabel>
                        ) : (
                          <StatusLabel tone="neutral">Belum dikirim</StatusLabel>
                        )}
                      </div>

                      <p className="text-xs leading-relaxed text-ink-muted">
                        {currentReport?.status === 'terverifikasi'
                          ? `Laporan pekan ini telah diverifikasi oleh ${currentReport.verifiedByName || 'Guru PAI'}.`
                          : currentReport?.status === 'perlu_klarifikasi' &&
                              currentReport.clarificationNote
                            ? `Catatan guru: ${currentReport.clarificationNote}`
                            : currentReport?.status === 'masuk'
                              ? 'Laporan sudah diterima dan menunggu pemeriksaan Guru PAI.'
                              : 'Anda dapat mengisi pembiasaan ibadah harian ananda secara bertahap dan mengirimnya saat siap.'}
                      </p>

                      <button
                        type="button"
                        onClick={() => setPortalTab('monitoring')}
                        className="inline-flex min-h-[42px] w-full items-center justify-between rounded-[var(--fig-radius-md)] border border-brand-200 bg-brand-50/70 px-3.5 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-100 transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
                      >
                        <span>
                          {currentReport && isReadOnly
                            ? "Lihat Catatan Mutaba'ah"
                            : "Isi / Kirim Mutaba'ah Pekan Ini"}
                        </span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </SurfaceCard>

                    {/* Tahfidz summary snapshot */}
                    <SurfaceCard padding="md" className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            aria-hidden="true"
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--fig-radius-md)] bg-brand-100 text-brand-700"
                          >
                            <BookOpenCheck className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <h2 className="text-sm font-bold text-ink">Ringkasan Tahfidz</h2>
                            <p className="text-xs text-ink-muted">
                              Hafalan baru dan murajaah tercatat terpisah
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPortalTab('tahfidz')}
                          className="text-xs font-semibold text-brand-700 hover:underline shrink-0"
                        >
                          Detail
                        </button>
                      </div>

                      {tahfidzLoading ? (
                        <p className="text-xs text-ink-muted">Memuat ringkasan Tahfidz...</p>
                      ) : tahfidzError ? (
                        <p className="text-xs text-[var(--fig-status-danger-fg)]">
                          Ringkasan Tahfidz belum berhasil dimuat. {tahfidzError}
                        </p>
                      ) : tahfidzSummary ? (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted px-3 py-2">
                              <p className="text-ink-muted">Hafalan Baru</p>
                              <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-ink">
                                {tahfidzSummary.newSetoranRecords.length}
                              </p>
                            </div>
                            <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted px-3 py-2">
                              <p className="text-ink-muted">Murajaah</p>
                              <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-ink">
                                {tahfidzSummary.murajaahRecords.length}
                              </p>
                            </div>
                            <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted px-3 py-2">
                              <p className="text-ink-muted">Perlu Penguatan</p>
                              <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-ink">
                                {tahfidzSummary.needsStrengtheningCount}
                              </p>
                            </div>
                            <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted px-3 py-2">
                              <p className="text-ink-muted">Menunggu Cek</p>
                              <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-ink">
                                {tahfidzSummary.waitingReviewCount}
                              </p>
                            </div>
                          </div>

                          {classTargetOverview && (
                            <button
                              type="button"
                              onClick={() => setPortalTab('tahfidz')}
                              className="w-full rounded-[var(--fig-radius-md)] border border-brand-200 bg-brand-50/70 px-3 py-2.5 text-left transition-colors hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-brand-600 space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-brand-800">
                                  Target Kelas · {classTargetOverview.completedSurahs}/
                                  {classTargetOverview.totalSurahs} surah tuntas
                                  {classTargetOverview.hasAnnual
                                    ? ' · 2 Semester (Ganjil & Genap)'
                                    : ''}
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono font-bold tabular-nums text-brand-700">
                                  {classTargetOverview.pct}%
                                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                </span>
                              </div>
                              <svg
                                viewBox="0 0 100 6"
                                preserveAspectRatio="none"
                                className="block h-1.5 w-full overflow-hidden rounded-full bg-surface border border-brand-200/70"
                                aria-hidden="true"
                              >
                                {classTargetOverview.pct > 0 && (
                                  <rect
                                    x="0"
                                    y="0"
                                    width={classTargetOverview.pct}
                                    height="6"
                                    rx="3"
                                    fill="#087F5B"
                                  />
                                )}
                              </svg>
                            </button>
                          )}
                        </div>
                      ) : null}
                    </SurfaceCard>

                    {/* Published Rapor PAI preview */}
                    <SurfaceCard padding="md" className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            aria-hidden="true"
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--fig-radius-md)] bg-islamic-blue text-[var(--fig-status-info-fg)]"
                          >
                            <FileCheck2 className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <h2 className="text-sm font-bold text-ink">Rapor PAI Terbit</h2>
                            <p className="text-xs text-ink-muted">
                              Hanya rapor yang telah disetujui dan diterbitkan Guru PAI
                            </p>
                          </div>
                        </div>
                        {publishedReports.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPortalTab('rapor')}
                            className="text-xs font-semibold text-brand-700 hover:underline shrink-0"
                          >
                            Lihat semua
                          </button>
                        )}
                      </div>

                      {reportsLoading ? (
                        <p className="text-xs text-ink-muted">Memuat rapor terbit...</p>
                      ) : publishedReports.length === 0 ? (
                        <p className="text-xs leading-relaxed text-ink-muted">
                          Belum ada rapor PAI yang diterbitkan untuk {selectedChild.studentName}.
                        </p>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--fig-radius-md)] border border-line bg-surface-muted p-3">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-ink">
                              Semester{' '}
                              {publishedReports[0].semester === 'ganjil' ? 'Ganjil' : 'Genap'} ·{' '}
                              {publishedReports[0].className}
                            </p>
                            <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                              Nilai Akademik:{' '}
                              <strong className="font-mono text-brand-700">
                                {publishedReports[0].academicFinalScore ?? '-'}
                              </strong>{' '}
                              ({publishedReports[0].academicPredicateLabel})
                              {typeof publishedReports[0].tahfidzDataAvailable === 'boolean' && (
                                <>
                                  {' · '}Tahfidz:{' '}
                                  <strong className="font-mono text-ink">
                                    {publishedReports[0].tahfidzVerifiedVerseCount ?? 0} ayat
                                  </strong>
                                </>
                              )}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPrintingReport(publishedReports[0])}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-brand-50 hover:border-brand-300 transition-colors"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Cetak / PDF
                          </button>
                        </div>
                      )}
                    </SurfaceCard>

                    {/* Recent teacher notes & appreciation */}
                    {latestTeacherNotes.length > 0 && (
                      <SurfaceCard padding="md" className="space-y-3">
                        <div className="flex items-center gap-2">
                          <MessageSquareText
                            className="h-4 w-4 text-brand-700"
                            aria-hidden="true"
                          />
                          <h2 className="text-sm font-bold text-ink">
                            Catatan &amp; Apresiasi Guru Terbaru
                          </h2>
                        </div>
                        <div className="divide-y divide-line">
                          {latestTeacherNotes.map((item) => (
                            <article key={item.record.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-ink">
                                  Q.S. {item.surahLabel} ({item.rangeLabel})
                                </span>
                                <span className="text-ink-muted tabular-nums">
                                  {formatIndonesianDate(item.record.date)}
                                </span>
                              </div>
                              <p className="text-xs leading-relaxed text-ink">
                                &ldquo;{item.record.notes}&rdquo;
                              </p>
                            </article>
                          ))}
                        </div>
                      </SurfaceCard>
                    )}
                  </div>
                )}

                {/* ========== TAHFIDZ TAB ========== */}
                {portalTab === 'tahfidz' && activeYear && familyAccount && (
                  <ParentTahfidzSection
                    schoolId={schoolId}
                    academicYearId={activeYear.id}
                    academicYearName={activeYear.name}
                    selectedChild={selectedChild}
                    familyAccount={familyAccount}
                    actorUid={user?.uid || ''}
                    sharedData={tahfidzSnapshot}
                    sharedLoading={tahfidzLoading}
                    sharedError={tahfidzError}
                    onRefreshShared={() => void loadChildTahfidz()}
                    onPracticeNoteUpdated={handlePracticeNoteUpdated}
                  />
                )}

                {/* ========== RAPOR TAB (PUBLISHED ONLY) ========== */}
                {portalTab === 'rapor' && (
                  <SurfaceCard
                    padding="md"
                    title={`Rapor Terbit · ${selectedChild.studentName}`}
                    description="Menampilkan hanya rapor yang telah disetujui dan diterbitkan oleh Guru PAI (akses baca saja)."
                    className="space-y-4"
                  >
                    {reportsLoading ? (
                      <LoadingState message="Memuat rapor terbit..." />
                    ) : publishedReports.length === 0 ? (
                      <EmptyState
                        icon={<FileCheck2 className="h-5 w-5" />}
                        title="Belum ada rapor yang diterbitkan"
                        description="Rapor akan tampil otomatis di sini setelah diperiksa, disetujui, dan diterbitkan oleh Guru PAI."
                      />
                    ) : (
                      <div className="space-y-4">
                        {publishedReports.map((rep) => (
                          <article
                            key={rep.id}
                            className="rounded-[var(--fig-radius-lg)] border border-line bg-surface p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
                              <div>
                                <p className="font-display text-sm font-bold text-ink">
                                  Semester {rep.semester === 'ganjil' ? 'Ganjil' : 'Genap'} ·{' '}
                                  {rep.className}
                                </p>
                                <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                                  Terbit{' '}
                                  {rep.publishedAtIso
                                    ? formatIndonesianDate(rep.publishedAtIso.slice(0, 10))
                                    : '-'}{' '}
                                  · Versi {rep.versionNumber}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setPrintingReport(rep)}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-brand-50 hover:border-brand-300 transition-colors"
                              >
                                <Printer className="h-4 w-4" />
                                Cetak / PDF
                              </button>
                            </div>

                            <div className="rounded-[var(--fig-radius-md)] border border-brand-200 bg-brand-50/45 p-3.5 space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-bold text-ink">
                                  A. Laporan Akademik PAI
                                </p>
                                <span className="font-mono text-sm font-bold tabular-nums text-brand-800">
                                  {rep.academicFinalScore !== null ? rep.academicFinalScore : '-'}{' '}
                                  ({rep.academicPredicateLabel})
                                </span>
                              </div>
                              <p className="text-xs leading-relaxed text-ink whitespace-pre-line">
                                {rep.academicDescriptionFinal}
                              </p>
                              {rep.academicFollowUp && (
                                <p className="pt-1 text-xs leading-relaxed text-ink-muted">
                                  <strong className="text-ink">Tindak lanjut:</strong>{' '}
                                  {rep.academicFollowUp}
                                </p>
                              )}
                            </div>

                            <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted p-3.5 space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-bold text-ink">
                                  B. Laporan Mutaba&apos;ah (Terpisah)
                                </p>
                                <span className="text-xs font-bold text-ink">
                                  {rep.mutabaahSklLabel}
                                </span>
                              </div>
                              <p className="text-xs leading-relaxed text-ink whitespace-pre-line">
                                {rep.mutabaahDescriptionFinal}
                              </p>
                              {rep.mutabaahCoachingRecommendation && (
                                <p className="pt-1 text-xs leading-relaxed text-ink-muted">
                                  <strong className="text-ink">Rekomendasi pembinaan:</strong>{' '}
                                  {rep.mutabaahCoachingRecommendation}
                                </p>
                              )}
                            </div>

                            <div className="rounded-[var(--fig-radius-md)] border border-line bg-islamic-blue/45 p-3.5 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-bold text-ink">
                                  C. Laporan Tahfidz (Terpisah)
                                </p>
                                {typeof rep.tahfidzDataAvailable === 'boolean' && (
                                  <span className="font-mono text-xs font-bold tabular-nums text-ink">
                                    {rep.tahfidzVerifiedVerseCount ?? 0} ayat ·{' '}
                                    {rep.tahfidzCompletedSurahCount ?? 0} surah tuntas
                                  </span>
                                )}
                              </div>
                              {typeof rep.tahfidzDataAvailable !== 'boolean' ? (
                                <p className="text-xs italic text-ink-muted">
                                  Rapor ini diterbitkan sebelum integrasi ringkasan Tahfidz pada arsip rapor. Silakan buka tab Tahfidz untuk melihat riwayat setoran ananda.
                                </p>
                              ) : (
                                <>
                                  <p className="text-xs text-ink-muted tabular-nums">
                                    Setoran baru: <strong className="text-ink">{rep.tahfidzNewSetoranCount ?? 0}</strong>
                                    {' · '}Murajaah: <strong className="text-ink">{rep.tahfidzMurajaahCount ?? 0}</strong>
                                    {(rep.tahfidzRepeatCount ?? 0) > 0 && (
                                      <>
                                        {' · '}Perlu ulang: <strong className="text-amber-800">{rep.tahfidzRepeatCount}</strong>
                                      </>
                                    )}
                                  </p>
                                  {(rep.tahfidzCompletedSurahLabels?.length ?? 0) > 0 && (
                                    <p className="text-xs text-ink">
                                      <strong>Surah tuntas:</strong>{' '}
                                      {rep.tahfidzCompletedSurahLabels!.join(', ')}
                                    </p>
                                  )}
                                  <p className="text-xs leading-relaxed text-ink whitespace-pre-line">
                                    {rep.tahfidzNotesFinal || rep.tahfidzNotesDraft || '-'}
                                  </p>
                                  {rep.tahfidzRecommendation && (
                                    <p className="pt-0.5 text-xs leading-relaxed text-ink-muted">
                                      <strong className="text-ink">Rekomendasi pendampingan:</strong>{' '}
                                      {rep.tahfidzRecommendation}
                                    </p>
                                  )}
                                </>
                              )}
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </SurfaceCard>
                )}

                {/* ========== MUTABA'AH TAB ========== */}
                {portalTab === 'monitoring' && (
                  <div className="space-y-4">
                    <SurfaceCard padding="none" className="overflow-hidden">
                      {/* Week picker */}
                      <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-muted px-3.5 py-3">
                        <button
                          type="button"
                          onClick={() => setWeekAnchor((prev) => shiftIsoDate(prev, -7))}
                          aria-label="Pekan sebelumnya"
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--fig-radius-md)] border border-line bg-surface text-ink hover:bg-brand-50 transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
                        >
                          <ChevronLeft className="h-5 w-5" />
                        </button>
                        <div className="text-center min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-ink tabular-nums">
                            {formatShortDayMonth(weekStart)} – {formatShortDayMonth(weekEnd)}
                          </p>
                          <p className="text-xs text-ink-muted truncate tabular-nums">
                            {selectedChild.studentName} · {filledCount} terisi
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setWeekAnchor((prev) => shiftIsoDate(prev, 7))}
                          aria-label="Pekan berikutnya"
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--fig-radius-md)] border border-line bg-surface text-ink hover:bg-brand-50 transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
                        >
                          <ChevronRight className="h-5 w-5" />
                        </button>
                      </div>

                      {/* Status banner */}
                      {currentReport && (
                        <div
                          className={`border-b border-line px-4 py-3 text-xs leading-relaxed ${
                            currentReport.status === 'terverifikasi'
                              ? 'bg-brand-100/70 text-brand-800'
                              : currentReport.status === 'perlu_klarifikasi'
                                ? 'bg-islamic-cream text-[var(--fig-status-warning-fg)]'
                                : 'bg-islamic-blue/80 text-[var(--fig-status-info-fg)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-semibold">
                            {currentReport.isLocked || currentReport.status === 'terverifikasi' ? (
                              <Lock className="h-4 w-4 shrink-0" />
                            ) : currentReport.status === 'perlu_klarifikasi' ? (
                              <AlertTriangle className="h-4 w-4 shrink-0" />
                            ) : (
                              <Clock className="h-4 w-4 shrink-0" />
                            )}
                            <span>
                              Status: {HOME_REPORT_STATUS_META[currentReport.status].label}
                            </span>
                          </div>
                          {currentReport.channel === 'KARTU_CETAK' && (
                            <p className="mt-1">
                              Pekan ini sudah direkap melalui Kartu Mutaba&apos;ah Cetak oleh Guru
                              PAI.
                            </p>
                          )}
                          {currentReport.status === 'masuk' && (
                            <p className="mt-1">
                              Laporan sudah terkirim dan menunggu pemeriksaan Guru PAI.
                            </p>
                          )}
                          {currentReport.status === 'terverifikasi' && (
                            <p className="mt-1">
                              Laporan telah diverifikasi oleh{' '}
                              {currentReport.verifiedByName || 'Guru PAI'} dan terkunci.
                            </p>
                          )}
                          {currentReport.status === 'perlu_klarifikasi' &&
                            currentReport.clarificationNote && (
                              <p className="mt-1">
                                <strong>Catatan guru:</strong> {currentReport.clarificationNote}
                              </p>
                            )}
                        </div>
                      )}

                      {childLoading ? (
                        <div className="p-6">
                          <LoadingState message="Memuat catatan pekan ini..." />
                        </div>
                      ) : childIndicators.length === 0 ? (
                        <div className="p-6 text-center text-xs text-ink-muted">
                          Belum ada indikator aktif untuk Fase {selectedChild.phase}. Silakan
                          hubungi Guru PAI.
                        </div>
                      ) : (
                        <div className="p-4 space-y-4">
                          {/* Legend */}
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-[var(--fig-radius-md)] border border-line bg-surface-muted px-3 py-2 text-xs text-ink-muted">
                            <span className="font-semibold text-ink">Keterangan:</span>
                            <span>
                              <strong className="text-ink">M</strong> = Mandiri
                            </span>
                            <span>·</span>
                            <span>
                              <strong className="text-ink">B</strong> = Bimbingan
                            </span>
                            <span>·</span>
                            <span>
                              <strong className="text-ink">–</strong> = Belum terlaksana
                            </span>
                            <span>·</span>
                            <span>
                              <strong className="text-ink">○</strong> = Belum dipantau
                            </span>
                          </div>

                          {/* Day tabs (touch-friendly horizontal scroll) */}
                          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                            {weekDates.map((iso, idx) => {
                              const active = idx === selectedDayIdx;
                              const dayFilled = childIndicators.filter(
                                (ind) => matrixValues[`${ind.id}|${iso}`]
                              ).length;
                              return (
                                <button
                                  key={iso}
                                  type="button"
                                  onClick={() => setSelectedDayIdx(idx)}
                                  className={`min-h-[48px] min-w-[68px] shrink-0 rounded-[var(--fig-radius-md)] border px-2 py-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-brand-600 ${
                                    active
                                      ? 'border-brand-600 bg-brand-600 text-white'
                                      : 'border-line bg-surface text-ink hover:bg-brand-50/50'
                                  }`}
                                >
                                  <p className="text-xs font-bold leading-tight">
                                    {WEEKDAY_SHORT_LABELS[idx]}
                                  </p>
                                  <p
                                    className={`mt-0.5 text-[11px] font-mono tabular-nums ${
                                      active ? 'text-brand-100' : 'text-ink-muted'
                                    }`}
                                  >
                                    {formatShortDayMonth(iso).split(' ')[0]} · {dayFilled}/
                                    {childIndicators.length}
                                  </p>
                                </button>
                              );
                            })}
                          </div>

                          {/* Indicator list for selected day — min-h-[48px] touch targets */}
                          <div className="space-y-3">
                            {childIndicators.map((ind) => {
                              const dateIso = weekDates[selectedDayIdx];
                              const currentVal = matrixValues[`${ind.id}|${dateIso}`] || null;
                              return (
                                <div
                                  key={ind.id}
                                  className="rounded-[var(--fig-radius-lg)] border border-line bg-surface p-3.5 space-y-2.5"
                                >
                                  <div>
                                    <p className="text-sm font-semibold text-ink">{ind.label}</p>
                                    {ind.description && (
                                      <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                                        {ind.description}
                                      </p>
                                    )}
                                  </div>
                                  <div className="grid grid-cols-4 gap-1.5">
                                    {CODE_OPTIONS.map((opt) => {
                                      const chosen = currentVal === opt.code;
                                      return (
                                        <button
                                          key={opt.label}
                                          type="button"
                                          disabled={isReadOnly}
                                          onClick={() => setCell(ind.id, dateIso, opt.code)}
                                          className={`min-h-[48px] rounded-[var(--fig-radius-md)] border px-1.5 py-2 text-center transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-brand-600 ${
                                            chosen
                                              ? opt.activeClass
                                              : 'border-line bg-surface text-ink-muted hover:bg-surface-muted'
                                          }`}
                                        >
                                          <span className="block text-sm font-bold leading-none">
                                            {opt.short}
                                          </span>
                                          <span className="mt-1 block text-[11px] font-medium leading-none">
                                            {opt.label}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Parent note */}
                          <div>
                            <label
                              htmlFor="parent-notes"
                              className="mb-1.5 block text-xs font-semibold text-ink"
                            >
                              Catatan Orang Tua / Wali (Opsional)
                            </label>
                            <textarea
                              id="parent-notes"
                              rows={3}
                              maxLength={500}
                              disabled={isReadOnly}
                              value={summaryNotes}
                              onChange={(e) => setSummaryNotes(e.target.value)}
                              placeholder="Contoh: Ananda bersemangat shalat berjamaah minggu ini, sempat kurang enak badan hari Kamis."
                              className="w-full rounded-[var(--fig-radius-md)] border border-line bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 disabled:bg-surface-muted"
                            />
                          </div>

                          {/* Action buttons */}
                          {!isReadOnly && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleSave('draft')}
                                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-surface-muted disabled:opacity-60 transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
                              >
                                <Save className="h-4 w-4" />
                                Simpan Draf
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleSave('masuk')}
                                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--fig-radius-md)] bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60 transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
                              >
                                <Send className="h-4 w-4" />
                                {saving ? 'Mengirim...' : 'Kirim Laporan'}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </SurfaceCard>

                    {/* Recent reports history */}
                    <SurfaceCard
                      padding="md"
                      title={`Riwayat Laporan · ${selectedChild.studentName}`}
                    >
                      {childReports.length === 0 ? (
                        <p className="text-xs leading-relaxed text-ink-muted">
                          Belum ada laporan mingguan yang dikirim melalui Portal Orang Tua.
                        </p>
                      ) : (
                        <div className="divide-y divide-line">
                          {childReports.slice(0, 8).map((rep) => (
                            <button
                              key={rep.id}
                              type="button"
                              onClick={() => setWeekAnchor(rep.weekStart)}
                              className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[var(--fig-radius-md)] px-2 py-2.5 text-left transition-colors hover:bg-brand-50/45 focus-visible:outline-2 focus-visible:outline-brand-600"
                            >
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-semibold text-ink tabular-nums">
                                  {formatShortDayMonth(rep.weekStart)} –{' '}
                                  {formatShortDayMonth(rep.weekEnd)}
                                </p>
                                <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                                  {rep.recordCount} catatan ({rep.mCount} M · {rep.bCount} B ·{' '}
                                  {rep.belumCount} –)
                                </p>
                              </div>
                              <StatusLabel tone={HOME_REPORT_TONE[rep.status]}>
                                {HOME_REPORT_STATUS_META[rep.status].label}
                              </StatusLabel>
                            </button>
                          ))}
                        </div>
                      )}
                    </SurfaceCard>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>

      {printingReport && (
        <IntegratedReportPrintView
          mode="individual"
          academicYearName={activeYear?.name || printingReport.academicYearId}
          report={printingReport}
          onClose={() => setPrintingReport(null)}
        />
      )}
    </div>
  );
}
