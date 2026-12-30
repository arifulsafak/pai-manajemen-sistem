import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  Inbox,
  Lock,
  LockOpen,
  Printer,
  Save,
  Search,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { EmptyState } from '../../components/StateViews';
import {
  MutabaahPrintedCardImportPanel,
  type PrintedCardBulkImportOutcome,
} from './MutabaahPrintedCardImportPanel';
import {
  HOME_CHANNEL_LABELS,
  HOME_REPORT_STATUS_META,
  computeHomeDashboardPriorities,
  countDraftMatrixCodes,
  detectExistingHomeReport,
  validatePrintedCardInput,
} from '../../utils/mutabaahHomeUtils';
import {
  WEEKDAY_SHORT_LABELS,
  formatShortDayMonth,
  getTodayLocalIso,
  getWeekDatesFromAnchor,
  shiftIsoDate,
} from '../../utils/mutabaahRecapUtils';
import { MUTABAAH_CODE_META } from '../../utils/mutabaahUtils';
import { getActiveFamilyForStudent } from '../../utils/mutabaahFamilyUtils';
import type { PrintedCardImportStudentPlan } from '../../utils/mutabaahPrintedCardImportUtils';
import type {
  ClassRoom,
  FamilyAccount,
  FamilyLink,
  MutabaahAchievementCode,
  MutabaahHomeChannel,
  MutabaahHomeReport,
  MutabaahHomeReportStatus,
  MutabaahIndicator,
  MutabaahRecord,
  SemesterType,
  Student,
} from '../../types';

type SubView = 'reports' | 'card-input' | 'print-card' | 'portal-status';

interface MutabaahSchoolHomeTabProps {
  schoolName: string;
  schoolNpsn: string;
  academicYearId: string;
  semester: SemesterType;
  actorName: string;
  classes: ClassRoom[];
  students: Student[];
  indicators: MutabaahIndicator[];
  records: MutabaahRecord[];
  homeReports: MutabaahHomeReport[];
  familyAccounts?: FamilyAccount[];
  familyLinks?: FamilyLink[];
  initialSubView?: SubView;
  initialStudentId?: string;
  initialPrintFamilyId?: string;
  isOnline: boolean;
  canWrite: boolean;
  isAdmin: boolean;
  onSavePrintedCard: (params: {
    classRoom: ClassRoom;
    student: Student;
    weekStart: string;
    weekEnd: string;
    receivedDate: string;
    cardReference: string;
    summaryNotes: string;
    targetStatus: 'draft' | 'masuk';
    indicators: MutabaahIndicator[];
    matrixValues: Record<string, MutabaahAchievementCode | null>;
    familyAccountId?: string;
    familyCode?: string;
  }) => Promise<void>;
  onBulkImportPrintedCards: (params: {
    classRoom: ClassRoom;
    plans: PrintedCardImportStudentPlan[];
    targetStatus: 'draft' | 'masuk';
    weekStart: string;
    weekEnd: string;
    indicators: MutabaahIndicator[];
    fileName: string;
    familyLookup: (studentId: string) => { familyAccountId?: string; familyCode?: string };
    onProgress?: (current: number, total: number, studentName: string) => void;
  }) => Promise<PrintedCardBulkImportOutcome>;
  onReviewReport: (params: {
    report: MutabaahHomeReport;
    decision: Extract<MutabaahHomeReportStatus, 'terverifikasi' | 'perlu_klarifikasi'>;
    clarificationNote: string;
  }) => Promise<void>;
  onReopenReport: (params: {
    report: MutabaahHomeReport;
    reason: string;
  }) => Promise<void>;
}

export function MutabaahSchoolHomeTab({
  schoolName,
  schoolNpsn,
  academicYearId,
  semester,
  actorName,
  classes,
  students,
  indicators,
  records,
  homeReports,
  familyAccounts = [],
  familyLinks = [],
  initialSubView,
  initialStudentId,
  initialPrintFamilyId,
  isOnline,
  canWrite,
  isAdmin,
  onSavePrintedCard,
  onBulkImportPrintedCards,
  onReviewReport,
  onReopenReport,
}: MutabaahSchoolHomeTabProps) {
  const [subView, setSubView] = useState<SubView>(initialSubView || 'reports');
  const [cardInputMode, setCardInputMode] = useState<'manual' | 'excel'>('manual');
  const [printMode, setPrintMode] = useState<'single' | 'family'>(
    initialPrintFamilyId ? 'family' : 'single'
  );
  const [printFamilyId, setPrintFamilyId] = useState(
    initialPrintFamilyId || familyAccounts[0]?.id || ''
  );
  const [weekAnchor, setWeekAnchor] = useState(getTodayLocalIso());
  const [classFilter, setClassFilter] = useState<string>(classes[0]?.id || 'all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | MutabaahHomeReportStatus | 'belum_mengirim'
  >('all');
  const [channelFilter, setChannelFilter] = useState<'all' | MutabaahHomeChannel>('all');
  const [search, setSearch] = useState('');

  // Printed card input state
  const [cardClassId, setCardClassId] = useState(classes[0]?.id || '');
  const [cardStudentId, setCardStudentId] = useState('');
  const [receivedDate, setReceivedDate] = useState(getTodayLocalIso());
  const [cardReference, setCardReference] = useState('');
  const [summaryNotes, setSummaryNotes] = useState('');
  const [matrixValues, setMatrixValues] = useState<
    Record<string, MutabaahAchievementCode | null>
  >({});
  const [savingCard, setSavingCard] = useState(false);
  const [cardError, setCardError] = useState('');

  // Inline review / clarify / reopen modal-less state
  const [activeReviewId, setActiveReviewId] = useState<string | null>(null);
  const [clarifyNote, setClarifyNote] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState('');

  const weekDates = useMemo(() => getWeekDatesFromAnchor(weekAnchor), [weekAnchor]);
  const weekStart = weekDates[0];
  const weekEnd = weekDates[6];

  useEffect(() => {
    if (classes.length > 0 && !classes.some((c) => c.id === cardClassId)) {
      setCardClassId(classes[0].id);
    }
  }, [classes, cardClassId]);

  const cardClass = useMemo(
    () => classes.find((c) => c.id === cardClassId) || null,
    [classes, cardClassId]
  );

  const cardStudents = useMemo(
    () =>
      students
        .filter((s) => s.status === 'active' && s.currentClassId === cardClassId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [students, cardClassId]
  );

  useEffect(() => {
    if (initialSubView) setSubView(initialSubView);
  }, [initialSubView]);

  useEffect(() => {
    if (initialPrintFamilyId) {
      setPrintFamilyId(initialPrintFamilyId);
      setPrintMode('family');
      setSubView('print-card');
    }
  }, [initialPrintFamilyId]);

  useEffect(() => {
    if (initialStudentId) {
      const stu = students.find((s) => s.id === initialStudentId);
      if (stu) {
        setCardClassId(stu.currentClassId);
        setCardStudentId(stu.id);
      }
    }
  }, [initialStudentId, students]);

  useEffect(() => {
    if (cardStudents.length > 0 && !cardStudents.some((s) => s.id === cardStudentId)) {
      setCardStudentId(cardStudents[0].id);
    } else if (cardStudents.length === 0) {
      setCardStudentId('');
    }
  }, [cardStudents, cardStudentId]);

  const cardStudent = useMemo(
    () => cardStudents.find((s) => s.id === cardStudentId) || null,
    [cardStudents, cardStudentId]
  );

  const cardIndicators = useMemo(() => {
    if (!cardClass) return [];
    return indicators
      .filter((i) => i.isActive && i.phase === cardClass.phase)
      .sort((a, b) => a.orderIndex - b.orderIndex || a.label.localeCompare(b.label));
  }, [indicators, cardClass]);

  const existingReportForCard = useMemo(() => {
    if (!cardStudent) return undefined;
    return detectExistingHomeReport(homeReports, academicYearId, cardStudent.id, weekStart);
  }, [homeReports, academicYearId, cardStudent, weekStart]);

  // Hydrate printed-card matrix from existing server KARTU_CETAK records when switching student/week
  useEffect(() => {
    if (!cardStudent) {
      setMatrixValues({});
      return;
    }
    const weekSet = new Set(weekDates);
    const nextMap: Record<string, MutabaahAchievementCode | null> = {};
    for (const r of records) {
      if (
        !r.isDeleted &&
        r.studentId === cardStudent.id &&
        r.observationSource === 'KARTU_CETAK' &&
        weekSet.has(r.date)
      ) {
        nextMap[`${r.indicatorId}|${r.date}`] = r.achievementCode;
      }
    }
    setMatrixValues(nextMap);
    if (existingReportForCard && existingReportForCard.channel === 'KARTU_CETAK') {
      setReceivedDate(existingReportForCard.receivedDate || getTodayLocalIso());
      setCardReference(existingReportForCard.cardReference || '');
      setSummaryNotes(existingReportForCard.summaryNotes || '');
    } else {
      setCardReference('');
      setSummaryNotes('');
    }
    setCardError('');
  }, [cardStudent?.id, weekStart, records, existingReportForCard?.id]);

  const priorities = useMemo(
    () =>
      computeHomeDashboardPriorities({
        students,
        classes,
        homeReports,
        records,
        weekStart,
        weekEnd,
        classFilter,
      }),
    [students, classes, homeReports, records, weekStart, weekEnd, classFilter]
  );

  const reportByStudentWeek = useMemo(() => {
    const map = new Map<string, MutabaahHomeReport>();
    for (const rep of homeReports) {
      if (rep.weekStart === weekStart) {
        map.set(rep.studentId, rep);
      }
    }
    return map;
  }, [homeReports, weekStart]);

  const familyRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const classById = new Map(classes.map((c) => [c.id, c]));
    return students
      .filter((s) => {
        if (s.status !== 'active') return false;
        if (classFilter !== 'all' && s.currentClassId !== classFilter) return false;
        const rep = reportByStudentWeek.get(s.id);
        const effStatus = rep ? rep.status : 'belum_mengirim';
        if (statusFilter !== 'all' && effStatus !== statusFilter) return false;
        if (channelFilter !== 'all') {
          if (!rep || rep.channel !== channelFilter) return false;
        }
        if (q) {
          const clsName = classById.get(s.currentClassId)?.name || '';
          const haystack = `${s.fullName} ${s.nis} ${clsName} ${rep?.cardReference || ''}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map((s) => ({
        student: s,
        classRoom: classById.get(s.currentClassId) || null,
        report: reportByStudentWeek.get(s.id) || null,
      }));
  }, [students, classes, classFilter, reportByStudentWeek, statusFilter, channelFilter, search]);

  const cardCounts = useMemo(
    () => countDraftMatrixCodes(matrixValues, cardIndicators.length * 7),
    [matrixValues, cardIndicators.length]
  );

  function setCellValue(indicatorId: string, date: string, code: MutabaahAchievementCode | null) {
    const key = `${indicatorId}|${date}`;
    setMatrixValues((prev) => ({
      ...prev,
      [key]: prev[key] === code ? null : code,
    }));
  }

  function openCardForStudent(student: Student) {
    setCardClassId(student.currentClassId);
    setCardStudentId(student.id);
    setCardInputMode('manual');
    setSubView('card-input');
  }

  async function handleSaveCard(targetStatus: 'draft' | 'masuk') {
    setCardError('');
    if (!canWrite || !isOnline) {
      setCardError('Diperlukan koneksi online dengan akun Guru/Admin untuk menyimpan laporan kartu cetak.');
      return;
    }
    const validation = validatePrintedCardInput({
      academicYearId,
      student: cardStudent,
      classRoom: cardClass,
      weekStart,
      receivedDate,
      cardReference,
      summaryNotes,
      filledCount: cardCounts.recordCount,
      existingReports: homeReports,
      editingReportId:
        existingReportForCard?.channel === 'KARTU_CETAK' && !existingReportForCard.isLocked
          ? existingReportForCard.id
          : undefined,
    });
    if (!validation.valid || !cardStudent || !cardClass) {
      setCardError(Object.values(validation.errors)[0] || 'Data kartu cetak belum lengkap.');
      return;
    }

    setSavingCard(true);
    try {
      const famCtx = getActiveFamilyForStudent(cardStudent.id, familyAccounts, familyLinks);
      await onSavePrintedCard({
        classRoom: cardClass,
        student: cardStudent,
        weekStart,
        weekEnd,
        receivedDate,
        cardReference,
        summaryNotes,
        targetStatus,
        indicators: cardIndicators,
        matrixValues,
        familyAccountId: famCtx?.account.id,
        familyCode: famCtx?.account.familyCode,
      });
      setSubView('reports');
    } catch (err) {
      setCardError(err instanceof Error ? err.message : 'Gagal menyimpan kartu cetak.');
    } finally {
      setSavingCard(false);
    }
  }

  async function handleReview(
    report: MutabaahHomeReport,
    decision: Extract<MutabaahHomeReportStatus, 'terverifikasi' | 'perlu_klarifikasi'>
  ) {
    setReviewError('');
    if (decision === 'perlu_klarifikasi' && clarifyNote.trim().length < 3) {
      setReviewError('Tuliskan alasan/catatan klarifikasi minimal 3 karakter.');
      return;
    }
    setReviewBusy(true);
    try {
      await onReviewReport({
        report,
        decision,
        clarificationNote: clarifyNote,
      });
      setActiveReviewId(null);
      setClarifyNote('');
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Gagal memperbarui status laporan.');
    } finally {
      setReviewBusy(false);
    }
  }

  async function handleReopen(report: MutabaahHomeReport) {
    setReviewError('');
    if (reopenReason.trim().length < 3) {
      setReviewError('Alasan pembukaan kembali wajib minimal 3 karakter.');
      return;
    }
    setReviewBusy(true);
    try {
      await onReopenReport({ report, reason: reopenReason });
      setActiveReviewId(null);
      setReopenReason('');
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Gagal membuka kembali laporan.');
    } finally {
      setReviewBusy(false);
    }
  }

  if (classes.length === 0) {
    return (
      <EmptyState
        icon={<Inbox className="h-5 w-5" />}
        title="Belum ada kelas aktif"
        description="Tambahkan kelas I–VI terlebih dahulu untuk mengelola laporan rumah dan kartu Mutaba'ah cetak."
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Sub-navigation (hidden when printing) */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
          {(
            [
              { id: 'reports', label: 'Laporan Masuk & Verifikasi', icon: Inbox },
              { id: 'card-input', label: 'Input Kartu Cetak', icon: Save },
              { id: 'print-card', label: 'Cetak Kartu A4', icon: Printer },
              { id: 'portal-status', label: 'Status Portal Orang Tua', icon: Smartphone },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = subView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubView(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-toska-700 shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Shared Week Selector */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Pekan sebelumnya"
            onClick={() => setWeekAnchor((prev) => shiftIsoDate(prev, -7))}
            className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Pekan (Sen–Min)
            </p>
            <p className="text-xs font-mono font-semibold text-slate-900 tabular-nums">
              {formatShortDayMonth(weekStart)} – {formatShortDayMonth(weekEnd)}
            </p>
          </div>
          <button
            type="button"
            aria-label="Pekan berikutnya"
            onClick={() => setWeekAnchor((prev) => shiftIsoDate(prev, 7))}
            className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* SUB-VIEW 1: LAPORAN MASUK & VERIFIKASI GURU                       */}
      {/* ================================================================= */}
      {subView === 'reports' && (
        <div className="space-y-4 print:hidden">
          {/* 6 priority counters */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-slate-500">1. Masuk</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
                {priorities.incomingCount}
              </p>
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3">
              <p className="text-blue-800">2. Belum Diperiksa</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-blue-900">
                {priorities.unreviewedCount}
              </p>
            </div>
            <div className="rounded-xl border border-toska-200 bg-toska-50/40 p-3">
              <p className="text-toska-800">3. Terverifikasi</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-toska-800">
                {priorities.verifiedCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-slate-600">4. Belum Mengirim</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-700">
                {priorities.notSubmittedCount}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3">
              <p className="text-amber-800">5. Klarifikasi</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-800">
                {priorities.needsClarificationCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-slate-600">6. Data Sekolah</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-800">
                {priorities.schoolSupportCount}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500">
              Catatan: Keluarga yang berstatus <strong>Belum Mengirim Laporan</strong> tidak pernah diasumsikan tidak melaksanakan pembiasaan.
            </p>
            <button
              type="button"
              onClick={() => {
                if (classFilter !== 'all') setCardClassId(classFilter);
                setCardInputMode('excel');
                setSubView('card-input');
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-toska-300 bg-toska-50 px-3 py-1.5 text-xs font-semibold text-toska-800 hover:bg-toska-100 shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Impor Excel Kartu Cetak (Beberapa Murid)
            </button>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari siswa / NIS / no. kartu..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter kelas laporan rumah"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Semua Kelas</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · Fase {c.phase}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter status laporan rumah"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as 'all' | MutabaahHomeReportStatus | 'belum_mengirim'
                )
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Semua Status</option>
              <option value="masuk">Belum Diperiksa (Masuk)</option>
              <option value="perlu_klarifikasi">Perlu Klarifikasi</option>
              <option value="terverifikasi">Terverifikasi &amp; Terkunci</option>
              <option value="draft">Draf Tersimpan</option>
              <option value="belum_mengirim">Belum Mengirim Laporan</option>
            </select>

            <select
              aria-label="Filter jalur laporan rumah"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as 'all' | MutabaahHomeChannel)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Semua Jalur Pengisian</option>
              <option value="KARTU_CETAK">Kartu Mutaba’ah Cetak</option>
              <option value="PORTAL_ORANG_TUA">Portal Orang Tua (HP)</option>
            </select>
          </div>

          {familyRows.length === 0 ? (
            <EmptyState
              icon={<Inbox className="h-5 w-5" />}
              title="Tidak ada data sesuai filter"
              description="Ubah filter kelas, status, atau kata kunci pencarian untuk melihat daftar keluarga."
            />
          ) : (
            <div className="space-y-2.5">
              {familyRows.map(({ student, classRoom, report }) => {
                const statusKey = report ? report.status : 'belum_mengirim';
                const statusMeta = HOME_REPORT_STATUS_META[statusKey];
                const isExpanded = activeReviewId === (report?.id || student.id);

                return (
                  <div
                    key={student.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {student.fullName}
                          </p>
                          <span className="text-xs text-slate-500">
                            {classRoom ? `${classRoom.name} · Fase ${classRoom.phase}` : '—'}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                          >
                            {report?.isLocked && <Lock className="h-3 w-3" />}
                            {statusMeta.shortLabel}
                          </span>
                        </div>

                        {report ? (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                            <span className="font-medium text-slate-800">
                              {HOME_CHANNEL_LABELS[report.channel]}
                            </span>
                            <span>Diterima: {report.receivedDate || '—'}</span>
                            <span>Petugas: {report.inputByName}</span>
                            {report.cardReference && <span>No. Kartu: {report.cardReference}</span>}
                            <span className="font-mono">
                              M:{report.mCount} B:{report.bCount} –:{report.belumCount} · Kosong:{report.emptyCount}
                            </span>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500">
                            Belum ada laporan rumah masuk untuk pekan {formatShortDayMonth(weekStart)} –{' '}
                            {formatShortDayMonth(weekEnd)}.
                          </p>
                        )}

                        {report?.summaryNotes && (
                          <p className="text-xs text-slate-600 italic">
                            Catatan: &ldquo;{report.summaryNotes}&rdquo;
                          </p>
                        )}
                        {report?.clarificationNote && (
                          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                            Klarifikasi: {report.clarificationNote}
                          </p>
                        )}
                        {report?.isLocked && report.verifiedByName && (
                          <p className="text-[11px] text-toska-700">
                            Diverifikasi oleh {report.verifiedByName} ({report.verifiedAtIso.slice(0, 10)})
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {(!report || (report.channel === 'KARTU_CETAK' && !report.isLocked)) && (
                          <button
                            type="button"
                            onClick={() => openCardForStudent(student)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-toska-300 bg-toska-50 px-3 py-1.5 text-xs font-semibold text-toska-800 hover:bg-toska-100"
                          >
                            <Save className="h-3.5 w-3.5" />
                            {report ? 'Edit Kartu Cetak' : 'Input Kartu Cetak'}
                          </button>
                        )}

                        {report && report.status !== 'draft' && !report.isLocked && canWrite && isOnline && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveReviewId(isExpanded ? null : report.id);
                              setReviewError('');
                              setClarifyNote(report.clarificationNote || '');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-toska-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Periksa / Verifikasi
                          </button>
                        )}

                        {report && report.isLocked && isAdmin && isOnline && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveReviewId(isExpanded ? null : report.id);
                              setReviewError('');
                              setReopenReason('');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <LockOpen className="h-3.5 w-3.5" />
                            Buka Kembali
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Review Panel */}
                    {isExpanded && report && !report.isLocked && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                        <p className="text-xs font-semibold text-slate-800">
                          Pemeriksaan Laporan Mingguan ({HOME_CHANNEL_LABELS[report.channel]})
                        </p>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Catatan Klarifikasi (wajib diisi jika meminta klarifikasi)
                          </label>
                          <textarea
                            rows={2}
                            value={clarifyNote}
                            onChange={(e) => setClarifyNote(e.target.value)}
                            maxLength={400}
                            placeholder="Contoh: Mohon konfirmasi isian hari Kamis pada indikator salat fardu."
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-toska-600 focus:outline-none"
                          />
                        </div>
                        {reviewError && (
                          <p className="text-xs font-medium text-red-700">{reviewError}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={reviewBusy}
                            onClick={() => void handleReview(report, 'terverifikasi')}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Verifikasi &amp; Kunci
                          </button>
                          <button
                            type="button"
                            disabled={reviewBusy}
                            onClick={() => void handleReview(report, 'perlu_klarifikasi')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Minta Klarifikasi
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveReviewId(null)}
                            className="rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Admin-only Reopen Panel */}
                    {isExpanded && report && report.isLocked && isAdmin && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-3">
                        <p className="text-xs font-semibold text-amber-900">
                          Buka Kembali Laporan Terverifikasi (Khusus Admin)
                        </p>
                        <input
                          type="text"
                          value={reopenReason}
                          onChange={(e) => setReopenReason(e.target.value)}
                          maxLength={250}
                          placeholder="Tuliskan alasan pembukaan kembali (min. 3 karakter)..."
                          className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
                        />
                        {reviewError && (
                          <p className="text-xs font-medium text-red-700">{reviewError}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={reviewBusy}
                            onClick={() => void handleReopen(report)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                          >
                            <LockOpen className="h-3.5 w-3.5" />
                            Buka Kunci &amp; Ubah ke Klarifikasi
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveReviewId(null)}
                            className="rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-VIEW 2: INPUT KARTU CETAK (KARTU_CETAK)                       */}
      {/* ================================================================= */}
      {subView === 'card-input' && (
        <div className="space-y-4 print:hidden">
          <div className="rounded-2xl border border-toska-200 bg-toska-50/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5">
              <p className="font-bold text-toska-900">
                Perekapan Kartu Mutaba&apos;ah Cetak (Sumber: KARTU_CETAK)
              </p>
              <p className="text-toska-900/80">
                Salin hasil pengisian kartu cetak dari orang tua untuk pekan{' '}
                <strong>
                  {formatShortDayMonth(weekStart)} – {formatShortDayMonth(weekEnd)}
                </strong>
                . Sel kosong dibiarkan <strong>belum dipantau</strong> (tidak pernah diubah jadi –).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex rounded-lg border border-toska-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setCardInputMode('manual')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    cardInputMode === 'manual'
                      ? 'bg-toska-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Save className="h-3.5 w-3.5" />
                  Input Manual
                </button>
                <button
                  type="button"
                  onClick={() => setCardInputMode('excel')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    cardInputMode === 'excel'
                      ? 'bg-toska-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Impor Excel
                </button>
              </div>
              <span className="text-[11px] font-medium text-toska-800">
                Petugas: <strong>{actorName}</strong>
              </span>
            </div>
          </div>

          {cardInputMode === 'excel' ? (
            <MutabaahPrintedCardImportPanel
              schoolName={schoolName}
              academicYearId={academicYearId}
              classes={classes}
              students={students}
              indicators={indicators}
              homeReports={homeReports}
              familyAccounts={familyAccounts}
              familyLinks={familyLinks}
              weekDates={weekDates}
              weekStart={weekStart}
              weekEnd={weekEnd}
              selectedClassId={cardClassId}
              onChangeClassId={setCardClassId}
              defaultReceivedDate={receivedDate}
              onChangeDefaultReceivedDate={setReceivedDate}
              isOnline={isOnline}
              canWrite={canWrite}
              onBulkImport={onBulkImportPrintedCards}
              onFinishToReports={() => setSubView('reports')}
            />
          ) : (
            <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div>
              <label htmlFor="card-class" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Kelas
              </label>
              <select
                id="card-class"
                value={cardClassId}
                onChange={(e) => setCardClassId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · Fase {c.phase}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="card-student" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Peserta Didik
              </label>
              <select
                id="card-student"
                value={cardStudentId}
                onChange={(e) => setCardStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {cardStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="card-received" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Tanggal Penerimaan Kartu
              </label>
              <input
                id="card-received"
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="card-ref" className="block text-[11px] font-semibold text-slate-600 mb-1">
                No. / Kode Kartu (Opsional)
              </label>
              <input
                id="card-ref"
                type="text"
                maxLength={80}
                value={cardReference}
                onChange={(e) => setCardReference(e.target.value)}
                placeholder="mis. KMC-W12-01"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          {/* Duplicate / Lock Banner */}
          {existingReportForCard?.channel === 'PORTAL_ORANG_TUA' && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                <strong>Cegah Duplikasi:</strong> Laporan rumah siswa ini pada pekan yang sama sudah masuk melalui{' '}
                <strong>Portal Orang Tua (HP)</strong>. Anda tidak dapat mencatat ganda melalui jalur Kartu Cetak.
              </span>
            </div>
          )}

          {existingReportForCard?.isLocked && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2">
              <Lock className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Laporan ini telah <strong>diverifikasi dan dikunci</strong>. Hanya Admin yang dapat membukanya kembali di tab{' '}
                <strong>Laporan Masuk &amp; Verifikasi</strong>.
              </span>
            </div>
          )}

          {cardIndicators.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-5 w-5" />}
              title="Belum ada indikator aktif untuk fase ini"
              description="Aktifkan indikator pada menu Pengaturan Indikator sebelum merekap kartu cetak."
            />
          ) : (
            <>
              <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="text-left p-3 font-semibold text-slate-700 w-[240px]">
                        Indikator Fase {cardClass?.phase}
                      </th>
                      {weekDates.map((d, idx) => (
                        <th key={d} className="p-2 text-center font-semibold text-slate-700">
                          <div>{WEEKDAY_SHORT_LABELS[idx]}</div>
                          <div className="text-[10px] font-mono font-normal text-slate-500">
                            {formatShortDayMonth(d)}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cardIndicators.map((ind) => (
                      <tr key={ind.id}>
                        <td className="p-3 align-top">
                          <p className="font-semibold text-slate-900 leading-snug">{ind.label}</p>
                        </td>
                        {weekDates.map((d) => {
                          const val = matrixValues[`${ind.id}|${d}`] || null;
                          return (
                            <td key={d} className="p-1.5 text-center align-middle">
                              <div className="inline-flex flex-col gap-1">
                                {(['M', 'B', 'BELUM'] as MutabaahAchievementCode[]).map((code) => {
                                  const selected = val === code;
                                  const activeCls =
                                    code === 'M'
                                      ? 'bg-toska-600 text-white border-toska-700'
                                      : code === 'B'
                                        ? 'bg-amber-500 text-white border-amber-600'
                                        : 'bg-slate-700 text-white border-slate-800';
                                  return (
                                    <button
                                      key={code}
                                      type="button"
                                      disabled={
                                        Boolean(existingReportForCard?.isLocked) ||
                                        existingReportForCard?.channel === 'PORTAL_ORANG_TUA'
                                      }
                                      onClick={() => setCellValue(ind.id, d, code)}
                                      className={`min-w-[34px] min-h-[26px] rounded border text-[11px] font-bold transition-colors disabled:opacity-40 ${
                                        selected
                                          ? activeCls
                                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                      }`}
                                      aria-label={`${ind.label} ${d} ${MUTABAAH_CODE_META[code].label}`}
                                      title={MUTABAAH_CODE_META[code].label}
                                    >
                                      {MUTABAAH_CODE_META[code].symbol}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums text-slate-600">
                  <span>
                    Terisi: <strong className="text-slate-900">{cardCounts.recordCount}</strong> (M:
                    {cardCounts.mCount} · B:{cardCounts.bCount} · –:{cardCounts.belumCount}) ·
                    Belum Dipantau: <strong>{cardCounts.emptyCount}</strong>
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Klik ulang tombol aktif untuk mengosongkan (Belum Dipantau).
                  </span>
                </div>

                <div>
                  <label htmlFor="card-notes" className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Catatan Singkat Orang Tua / Petugas (Opsional)
                  </label>
                  <textarea
                    id="card-notes"
                    rows={2}
                    maxLength={500}
                    value={summaryNotes}
                    onChange={(e) => setSummaryNotes(e.target.value)}
                    placeholder="Contoh: Ananda antusias salat berjamaah bersama ayah setiap Magrib."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>

                {cardError && (
                  <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {cardError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      savingCard ||
                      !canWrite ||
                      !isOnline ||
                      Boolean(existingReportForCard?.isLocked) ||
                      existingReportForCard?.channel === 'PORTAL_ORANG_TUA'
                    }
                    onClick={() => void handleSaveCard('masuk')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {savingCard ? 'Menyimpan...' : 'Simpan & Tandai Masuk'}
                  </button>
                  <button
                    type="button"
                    disabled={
                      savingCard ||
                      !canWrite ||
                      !isOnline ||
                      Boolean(existingReportForCard?.isLocked) ||
                      existingReportForCard?.channel === 'PORTAL_ORANG_TUA'
                    }
                    onClick={() => void handleSaveCard('draft')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    Simpan Draf
                  </button>
                  {!isOnline && (
                    <span className="text-[11px] font-medium text-amber-700">
                      Koneksi online diperlukan untuk menyimpan laporan mingguan rumah.
                    </span>
                  )}
                </div>
              </div>
            </>
          )}
            </>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-VIEW 3: CETAK KARTU MUTABA'AH MINGGUAN (A4 LANDSCAPE)         */}
      {/* ================================================================= */}
      {subView === 'print-card' && (() => {
        const activePrintFamily =
          familyAccounts.find((a) => a.id === printFamilyId) || familyAccounts[0] || null;
        const familyPrintItems =
          printMode === 'family' && activePrintFamily
            ? familyLinks
                .filter((l) => l.isActive && l.familyId === activePrintFamily.id)
                .map((l) => {
                  const stu = students.find((s) => s.id === l.studentId);
                  if (!stu) return null;
                  const cls = classes.find((c) => c.id === stu.currentClassId) || null;
                  const inds = cls
                    ? indicators
                        .filter((i) => i.isActive && i.phase === cls.phase)
                        .sort((a, b) => a.orderIndex - b.orderIndex || a.label.localeCompare(b.label))
                    : [];
                  return {
                    student: stu,
                    classRoom: cls,
                    indicators: inds,
                    familyCode: activePrintFamily.familyCode,
                    guardianName: activePrintFamily.guardianName,
                  };
                })
                .filter((item): item is NonNullable<typeof item> => item !== null)
            : [];

        const singleFamCtx = cardStudent
          ? getActiveFamilyForStudent(cardStudent.id, familyAccounts, familyLinks)
          : null;

        const cardsToRender =
          printMode === 'family' && familyPrintItems.length > 0
            ? familyPrintItems
            : [
                {
                  student: cardStudent,
                  classRoom: cardClass,
                  indicators: cardIndicators,
                  familyCode: singleFamCtx?.account.familyCode || '',
                  guardianName: singleFamCtx?.account.guardianName || '',
                },
              ];

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 print:hidden">
              <div className="flex flex-wrap items-end gap-2.5">
                {familyAccounts.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Mode Cetak
                    </label>
                    <select
                      value={printMode}
                      onChange={(e) => setPrintMode(e.target.value as 'single' | 'family')}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                    >
                      <option value="single">1 Peserta Didik</option>
                      <option value="family">Semua Anak dlm 1 Akun Keluarga</option>
                    </select>
                  </div>
                )}

                {printMode === 'family' && familyAccounts.length > 0 ? (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Akun Keluarga
                    </label>
                    <select
                      value={activePrintFamily?.id || ''}
                      onChange={(e) => setPrintFamilyId(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                    >
                      {familyAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.familyCode} — {a.guardianName}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Kelas
                      </label>
                      <select
                        value={cardClassId}
                        onChange={(e) => setCardClassId(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                      >
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} · Fase {c.phase}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Peserta Didik
                      </label>
                      <select
                        value={cardStudentId}
                        onChange={(e) => setCardStudentId(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                      >
                        {cardStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700"
              >
                <Printer className="h-4 w-4" />
                Cetak {cardsToRender.length > 1 ? `${cardsToRender.length} Kartu Terpisah` : 'Kartu'} (A4)
              </button>
            </div>

            {printMode === 'family' && cardsToRender.length > 1 && (
              <p className="text-xs text-slate-600 print:hidden">
                Setiap anak tetap dicetak pada <strong>lembar A4 terpisah</strong> meski berada dalam satu akun keluarga ({activePrintFamily?.familyCode}).
              </p>
            )}

            <div className="space-y-6">
              {cardsToRender.map((item, cardIdx) => (
                <div
                  key={item.student?.id || `single-${cardIdx}`}
                  className={`rounded-xl border border-slate-300 bg-white p-6 text-slate-900 print:border-0 print:p-0 ${
                    cardIdx < cardsToRender.length - 1 ? 'print:break-after-page' : ''
                  }`}
                >
                  <div className="border-b-2 border-slate-900 pb-3 text-center">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                      {schoolName} {schoolNpsn ? `· NPSN ${schoolNpsn}` : ''}
                    </p>
                    <h2 className="mt-0.5 text-lg font-bold tracking-tight">
                      KARTU MUTABA&apos;AH MINGGUAN (MONITORING RUMAH)
                    </h2>
                    <p className="text-[11px] text-slate-600">
                      Semester {semester === 'ganjil' ? 'Ganjil' : 'Genap'} · Pekan{' '}
                      {formatShortDayMonth(weekStart)} – {formatShortDayMonth(weekEnd)} · Kode Jalur: KARTU_CETAK
                      {cardsToRender.length > 1
                        ? ` · Kartu Anak ${cardIdx + 1} dari ${cardsToRender.length}`
                        : ''}
                    </p>
                  </div>

                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500">Nama Anak:</span>{' '}
                      <strong>{item.student?.fullName || '________________'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Kelas / Fase:</span>{' '}
                      <strong>
                        {item.classRoom
                          ? `${item.classRoom.name} / Fase ${item.classRoom.phase}`
                          : '____'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">ID Keluarga:</span>{' '}
                      <strong className="font-mono">{item.familyCode || '________________'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Wali / Tgl Kembali:</span>{' '}
                      <strong>{item.guardianName || '____________'}</strong>
                    </div>
                  </div>

                  <table className="mt-4 w-full border-collapse border border-slate-800 text-[11px]">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-800 p-1.5 text-center w-8">No</th>
                        <th className="border border-slate-800 p-1.5 text-left">
                          Indikator Pembiasaan (Fase {item.classRoom?.phase || '—'})
                        </th>
                        {weekDates.map((d, idx) => (
                          <th key={d} className="border border-slate-800 p-1.5 text-center w-14">
                            <div>{WEEKDAY_SHORT_LABELS[idx]}</div>
                            <div className="text-[9px] font-normal">{formatShortDayMonth(d)}</div>
                          </th>
                        ))}
                        <th className="border border-slate-800 p-1.5 text-left w-36">Catatan Rumah</th>
                      </tr>
                    </thead>
                    <tbody>
                      {item.indicators.map((ind, idx) => (
                        <tr key={ind.id}>
                          <td className="border border-slate-800 p-1.5 text-center">{idx + 1}</td>
                          <td className="border border-slate-800 p-1.5 font-medium">{ind.label}</td>
                          {weekDates.map((d) => (
                            <td key={d} className="border border-slate-800 p-1.5 h-7 text-center" />
                          ))}
                          <td className="border border-slate-800 p-1.5" />
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-700 border border-slate-300 rounded p-2">
                    <span>
                      <strong>Petunjuk Kode:</strong> <strong>M</strong> = Mandiri (tanpa diingatkan) ·{' '}
                      <strong>B</strong> = Dengan Bimbingan · <strong>–</strong> = Belum Terlaksana ·{' '}
                      <strong>Kosong</strong> = Belum Dipantau.
                    </span>
                    <span>
                      ID Siswa: {item.student?.id || '—'} · Bukan nilai angka rapor.
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-8 text-xs text-center">
                    <div>
                      <p>Orang Tua / Wali Peserta Didik,</p>
                      <div className="h-14" />
                      <p className="font-semibold underline underline-offset-4">
                        ( {item.guardianName || '________________________'} )
                      </p>
                    </div>
                    <div>
                      <p>Guru PAI Pemeriksa,</p>
                      <div className="h-14" />
                      <p className="font-semibold underline underline-offset-4">{actorName}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* ================================================================= */}
      {/* SUB-VIEW 4: STATUS PORTAL ORANG TUA (JUJUR & TRANSPARAN)          */}
      {/* ================================================================= */}
      {subView === 'portal-status' && (
        <div className="space-y-4 print:hidden">
          <div className="rounded-2xl border border-toska-300 bg-toska-50 p-5 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="h-5 w-5 text-toska-700 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h3 className="text-sm font-bold text-toska-950">
                  Portal Orang Tua (Login Google Wali Murid) Telah Aktif
                </h3>
                <p className="text-xs text-toska-900 leading-relaxed">
                  Orang tua/wali kini dapat masuk secara mandiri menggunakan akun Google yang telah didaftarkan Admin pada menu{' '}
                  <strong>Akun Keluarga</strong>, langsung dari tab <strong>Portal Orang Tua</strong> di halaman login — tanpa upgrade layanan dan tanpa membuka data siswa lain.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-toska-200 bg-white p-5 space-y-2.5 text-xs">
              <h4 className="font-bold text-toska-900">Jalur yang Sudah Aktif &amp; Aman</h4>
              <ul className="list-disc pl-4 space-y-1.5 text-slate-700 leading-relaxed">
                <li>
                  <strong>Portal Orang Tua (Google Sign-In)</strong>: Akses khusus HP tanpa menu guru/nilai, perpindahan multi-anak tanpa login ulang, simpan draf &amp; kirim laporan mingguan kanal{' '}
                  <code className="text-[11px]">PORTAL_ORANG_TUA</code>, serta penguncian otomatis setelah diverifikasi guru.
                </li>
                <li>
                  <strong>Keamanan Akun</strong>: Hanya email Google yang terdaftar pada akun keluarga aktif yang diizinkan; klaim UID hanya terjadi satu kali saat login pertama dan dibatasi <em>Security Rules</em> per{' '}
                  <code className="text-[11px]">familyAccountId</code> dan <code className="text-[11px]">studentId</code>.
                </li>
                <li>
                  <strong>Jalur Kartu Cetak (<code className="text-[11px]">KARTU_CETAK</code>)</strong>: Tetap tersedia penuh untuk orang tua/wali yang belum memiliki akun Google.
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 space-y-2.5 text-xs">
              <h4 className="font-bold text-amber-950">Status Jalur ID Keluarga + PIN</h4>
              <ul className="list-disc pl-4 space-y-1.5 text-amber-900/90 leading-relaxed">
                <li>
                  Sesuai kebijakan keamanan, sistem <strong>tidak membuat login PIN tiruan di browser</strong> dan tidak menyimpan PIN polos di database.
                </li>
                <li>
                  Autentikasi <strong>ID Akses Keluarga + PIN</strong> tetap membutuhkan backend server (hash kriptografis <em>scrypt/bcrypt</em>, pembatasan percobaan login, dan penerbitan token sesi).
                </li>
                <li>
                  Untuk penggunaan saat ini tanpa upgrade, gunakan kombinasi <strong>Login Google Wali Murid</strong> dan <strong>Kartu Cetak</strong>.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
