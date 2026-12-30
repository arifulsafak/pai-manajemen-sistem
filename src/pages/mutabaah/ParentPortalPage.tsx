import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCheck2,
  Lock,
  LogOut,
  Printer,
  Save,
  Send,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import {
  loadParentChildMutabaahData,
  loadParentChildPublishedReports,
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
import { formatIndonesianDate } from '../../utils/syncLogic';
import { IntegratedReportPrintView } from '../../features/reports/IntegratedReportPrintView';
import { ParentTahfidzSection } from '../../features/mutabaah/ParentTahfidzSection';
import { ParentNextMemorizationCard } from '../../features/mutabaah/ParentNextMemorizationCard';
import { DEFAULT_SCHOOL_ID, DEFAULT_SCHOOL_NAME } from '../../utils/constants';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type {
  AcademicYear,
  FamilyLink,
  IntegratedReport,
  MutabaahAchievementCode,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahRecord,
} from '../../types';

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
    activeClass: 'bg-toska-600 text-white border-toska-600',
  },
  {
    code: 'B',
    short: 'B',
    label: 'Bimbingan',
    activeClass: 'bg-amber-500 text-white border-amber-500',
  },
  {
    code: 'BELUM',
    short: '–',
    label: 'Belum',
    activeClass: 'bg-rose-600 text-white border-rose-600',
  },
  {
    code: null,
    short: '○',
    label: 'Kosong',
    activeClass: 'bg-slate-200 text-slate-800 border-slate-400',
  },
];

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

  const [portalTab, setPortalTab] = useState<'monitoring' | 'tahfidz' | 'rapor'>('monitoring');
  const [publishedReports, setPublishedReports] = useState<IntegratedReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [printingReport, setPrintingReport] = useState<IntegratedReport | null>(null);

  const [childLoading, setChildLoading] = useState(false);
  const [childReports, setChildReports] = useState<MutabaahHomeReport[]>([]);
  const [childRecords, setChildRecords] = useState<MutabaahRecord[]>([]);
  const [matrixValues, setMatrixValues] = useState<Record<string, MutabaahAchievementCode | null>>({});
  const [summaryNotes, setSummaryNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const weekDates = useMemo(() => getWeekDatesFromAnchor(weekAnchor), [weekAnchor]);
  const weekStart = weekDates[0];
  const weekEnd = weekDates[6];

  const loadContext = useCallback(async () => {
    if (!familyAccount) return;
    setLoading(true);
    setError('');
    try {
      const ctx = await loadParentPortalContext(schoolId, familyAccount);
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
  }, [schoolId, familyAccount]);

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

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  const selectedChild = useMemo(
    () => activeLinks.find((l) => l.studentId === selectedStudentId) || null,
    [activeLinks, selectedStudentId]
  );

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

  if (!familyAccount) return null;

  return (
    <div className="min-h-screen bg-[#f4f7f6] pb-16">
      {/* Compact mobile-first header — zero school admin menus */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark className="h-8 w-8 shrink-0" variant="dark" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">
                Portal Keluarga · Mutaba&apos;ah
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {DEFAULT_SCHOOL_NAME} · {familyAccount.familyCode}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
              {isOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-toska-600" />
                  Online
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                  Offline
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-5">
        {/* Greeting card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-toska-700">Assalamu&apos;alaikum,</p>
          <h1 className="mt-0.5 text-lg font-bold text-slate-900">
            {familyAccount.guardianName}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {user?.email} · {activeYear ? `TA ${activeYear.name}` : 'Tahun Ajaran'}
          </p>
        </section>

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
            {/* Multi-child switcher */}
            <section className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Pilih Anak ({activeLinks.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeLinks.map((child) => {
                  const selected = child.studentId === selectedStudentId;
                  return (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => setSelectedStudentId(child.studentId)}
                      className={`rounded-xl border p-3.5 text-left transition-colors ${
                        selected
                          ? 'border-toska-600 bg-toska-50/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {child.studentName}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {child.className} · Fase {child.phase} · {child.relationshipLabel}
                          </p>
                        </div>
                        {selected && (
                          <CheckCircle2 className="h-4 w-4 text-toska-700 shrink-0 mt-0.5" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {selectedChild && (
              <>
                {portalTab === 'monitoring' && familyAccount && user && (
                  <ParentNextMemorizationCard
                    schoolId={schoolId}
                    academicYearId={activeYear.id}
                    familyAccount={familyAccount}
                    selectedChild={selectedChild}
                    actorUid={user.uid}
                    onOpenTahfidzTab={() => setPortalTab('tahfidz')}
                  />
                )}

                <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5">
                  <button
                    type="button"
                    onClick={() => setPortalTab('monitoring')}
                    className={`rounded-lg py-2 px-1 text-[11px] sm:text-xs font-semibold transition-colors ${
                      portalTab === 'monitoring'
                        ? 'bg-toska-600 text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Mutaba&apos;ah
                  </button>
                  <button
                    type="button"
                    onClick={() => setPortalTab('tahfidz')}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 px-1 text-[11px] sm:text-xs font-semibold transition-colors ${
                      portalTab === 'tahfidz'
                        ? 'bg-toska-600 text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <BookMarked className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Tahfidz</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPortalTab('rapor')}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 px-1 text-[11px] sm:text-xs font-semibold transition-colors ${
                      portalTab === 'rapor'
                        ? 'bg-toska-600 text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Rapor ({publishedReports.length})</span>
                  </button>
                </div>

                {portalTab === 'tahfidz' && activeYear && familyAccount && (
                  <ParentTahfidzSection
                    schoolId={schoolId}
                    academicYearId={activeYear.id}
                    academicYearName={activeYear.name}
                    selectedChild={selectedChild}
                    familyAccount={familyAccount}
                    actorUid={user?.uid || ''}
                  />
                )}

                {portalTab === 'rapor' && (
                  <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Rapor Terbit · {selectedChild.studentName}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Menampilkan hanya rapor yang telah disetujui dan diterbitkan oleh Guru PAI (akses baca saja).
                      </p>
                    </div>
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
                            className="rounded-xl border border-slate-200 p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                              <div>
                                <p className="text-sm font-bold text-slate-900">
                                  Semester {rep.semester === 'ganjil' ? 'Ganjil' : 'Genap'} · {rep.className}
                                </p>
                                <p className="text-[11px] text-slate-500">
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
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                              >
                                <Printer className="h-3.5 w-3.5" />
                                Cetak / PDF
                              </button>
                            </div>

                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-bold text-slate-900">
                                  A. Laporan Akademik PAI
                                </p>
                                <span className="text-sm font-bold text-toska-800">
                                  {rep.academicFinalScore !== null ? rep.academicFinalScore : '-'} ({rep.academicPredicateLabel})
                                </span>
                              </div>
                              <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                                {rep.academicDescriptionFinal}
                              </p>
                              {rep.academicFollowUp && (
                                <p className="pt-1 text-[11px] text-slate-600">
                                  <strong>Tindak lanjut:</strong> {rep.academicFollowUp}
                                </p>
                              )}
                            </div>

                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-bold text-slate-900">
                                  B. Laporan Mutaba&apos;ah (Terpisah)
                                </p>
                                <span className="text-xs font-bold text-slate-800">
                                  {rep.mutabaahSklLabel}
                                </span>
                              </div>
                              <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                                {rep.mutabaahDescriptionFinal}
                              </p>
                              {rep.mutabaahCoachingRecommendation && (
                                <p className="pt-1 text-[11px] text-slate-600">
                                  <strong>Rekomendasi pembinaan:</strong> {rep.mutabaahCoachingRecommendation}
                                </p>
                              )}
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </>
            )}

            {selectedChild && portalTab === 'monitoring' && (
              <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                {/* Week picker */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setWeekAnchor((prev) => shiftIsoDate(prev, -7))}
                    aria-label="Pekan sebelumnya"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <div className="text-center">
                    <p className="text-xs font-bold text-slate-900">
                      {formatShortDayMonth(weekStart)} – {formatShortDayMonth(weekEnd)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {selectedChild.studentName} · {filledCount} terisi
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWeekAnchor((prev) => shiftIsoDate(prev, 7))}
                    aria-label="Pekan berikutnya"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Status banner */}
                {currentReport && (
                  <div
                    className={`border-b border-slate-200 px-4 py-3 text-xs leading-relaxed ${
                      currentReport.status === 'terverifikasi'
                        ? 'bg-toska-50 text-toska-900'
                        : currentReport.status === 'perlu_klarifikasi'
                        ? 'bg-amber-50 text-amber-950'
                        : 'bg-blue-50 text-blue-900'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      {currentReport.isLocked || currentReport.status === 'terverifikasi' ? (
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                      ) : currentReport.status === 'perlu_klarifikasi' ? (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>
                        Status: {HOME_REPORT_STATUS_META[currentReport.status].label}
                      </span>
                    </div>
                    {currentReport.channel === 'KARTU_CETAK' && (
                      <p className="mt-1">
                        Pekan ini sudah direkap melalui Kartu Mutaba&apos;ah Cetak oleh Guru PAI.
                      </p>
                    )}
                    {currentReport.status === 'masuk' && (
                      <p className="mt-1">
                        Laporan sudah terkirim dan menunggu pemeriksaan Guru PAI.
                      </p>
                    )}
                    {currentReport.status === 'terverifikasi' && (
                      <p className="mt-1">
                        Laporan telah diverifikasi oleh {currentReport.verifiedByName || 'Guru PAI'} dan terkunci.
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
                  <div className="p-6 text-center text-xs text-slate-500">
                    Belum ada indikator aktif untuk Fase {selectedChild.phase}. Silakan hubungi Guru PAI.
                  </div>
                ) : (
                  <div className="p-4 space-y-4">
                    {/* Legend */}
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-800">Keterangan:</span>
                      <span><strong>M</strong> = Mandiri</span>
                      <span>·</span>
                      <span><strong>B</strong> = Bimbingan</span>
                      <span>·</span>
                      <span><strong>–</strong> = Belum terlaksana</span>
                      <span>·</span>
                      <span><strong>○</strong> = Belum dipantau</span>
                    </div>

                    {/* Day tabs (mobile-friendly input) */}
                    <div className="flex items-center gap-1 overflow-x-auto pb-1">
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
                            className={`min-w-[66px] rounded-lg border px-2 py-2 text-center transition-colors shrink-0 ${
                              active
                                ? 'border-toska-600 bg-toska-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <p className="text-[11px] font-bold">{WEEKDAY_SHORT_LABELS[idx]}</p>
                            <p className={`text-[10px] ${active ? 'text-toska-100' : 'text-slate-400'}`}>
                              {formatShortDayMonth(iso).split(' ')[0]} · {dayFilled}/{childIndicators.length}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {/* Indicator list for selected day */}
                    <div className="space-y-2.5">
                      {childIndicators.map((ind) => {
                        const dateIso = weekDates[selectedDayIdx];
                        const currentVal = matrixValues[`${ind.id}|${dateIso}`] || null;
                        return (
                          <div
                            key={ind.id}
                            className="rounded-xl border border-slate-200 p-3 space-y-2"
                          >
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {ind.label}
                              </p>
                              {ind.description && (
                                <p className="mt-0.5 text-[11px] text-slate-500">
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
                                    className={`rounded-lg border px-2 py-2 text-center text-xs font-semibold transition-colors disabled:opacity-60 ${
                                      chosen
                                        ? opt.activeClass
                                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                    }`}
                                  >
                                    <span className="block text-sm leading-none">{opt.short}</span>
                                    <span className="mt-0.5 block text-[10px] font-medium">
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
                        className="block text-xs font-semibold text-slate-800 mb-1.5"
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
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20 disabled:bg-slate-50"
                      />
                    </div>

                    {/* Action buttons */}
                    {!isReadOnly && (
                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSave('draft')}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                        >
                          <Save className="h-4 w-4" />
                          Simpan Draf
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSave('masuk')}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-toska-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
                        >
                          <Send className="h-4 w-4" />
                          {saving ? 'Mengirim...' : 'Kirim Laporan'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Recent reports history for selected child */}
            {selectedChild && portalTab === 'monitoring' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">
                  Riwayat Laporan · {selectedChild.studentName}
                </h2>
                {childReports.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Belum ada laporan mingguan yang dikirim melalui Portal Orang Tua.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {childReports.slice(0, 8).map((rep) => (
                      <button
                        key={rep.id}
                        type="button"
                        onClick={() => setWeekAnchor(rep.weekStart)}
                        className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:bg-slate-50 rounded-lg px-2"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            {formatShortDayMonth(rep.weekStart)} – {formatShortDayMonth(rep.weekEnd)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {rep.recordCount} catatan ({rep.mCount} M · {rep.bCount} B · {rep.belumCount} –)
                          </p>
                        </div>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                            HOME_REPORT_STATUS_META[rep.status].className
                          }`}
                        >
                          {HOME_REPORT_STATUS_META[rep.status].label}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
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
