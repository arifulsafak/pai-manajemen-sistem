import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Compass,
  FolderOpen,
  HeartHandshake,
  Lock,
  LockOpen,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { EmptyState } from '../../components/StateViews';
import {
  DATA_STATE_META,
  FOLLOW_UP_NEED_META,
  FOLLOW_UP_STATUS_META,
  SKL_CATEGORY_META,
  SKL_STATUS_META,
  analyzeIndicators,
  computeAnalysisDashboard,
  computeClassSummaries,
  computeSklRecommendation,
  validateFollowUpInput,
  validateSklDecisionInput,
  type MutabaahAnalysisFilter,
} from '../../utils/mutabaahAnalysisUtils';
import { MUTABAAH_CATEGORY_LABELS } from '../../utils/mutabaahUtils';
import { getTodayLocalIso } from '../../utils/mutabaahRecapUtils';
import type {
  AcademicYear,
  ClassRoom,
  CurriculumPhase,
  MutabaahFollowUp,
  MutabaahFollowUpNeedType,
  MutabaahFollowUpStatus,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahIndicatorCategory,
  MutabaahPortfolioItem,
  MutabaahRecord,
  MutabaahReflection,
  MutabaahSklAssessment,
  MutabaahSklCategory,
  MutabaahSklRecommendation,
  MutabaahSklStatus,
  SemesterType,
  Student,
} from '../../types';

type AnalysisSubView = 'dashboard' | 'indicators' | 'skl' | 'follow-up' | 'classes';

interface MutabaahAnalysisTabProps {
  academicYears: AcademicYear[];
  selectedYearId: string;
  onSelectYearId: (yearId: string) => void;
  defaultSemester: SemesterType;
  isHistoricalYear: boolean;
  isAdmin: boolean;
  canWrite: boolean;
  isOnline: boolean;
  classes: ClassRoom[];
  students: Student[];
  indicators: MutabaahIndicator[];
  records: MutabaahRecord[];
  homeReports: MutabaahHomeReport[];
  reflections: MutabaahReflection[];
  sklAssessments: MutabaahSklAssessment[];
  followUps: MutabaahFollowUp[];
  portfolioItems: MutabaahPortfolioItem[];
  onSaveSkl: (params: {
    semester: SemesterType;
    classRoom: ClassRoom;
    student: Student;
    recommendedCategory: MutabaahSklRecommendation;
    recommendationReason: string;
    finalCategory: MutabaahSklCategory;
    teacherRationale: string;
    evidenceSummary: string;
    monitoredCount: number;
    unmonitoredCount: number;
    homeMonitoredCount: number;
    schoolMonitoredCount: number;
    reflectionCount: number;
    verifiedReportCount: number;
    status: MutabaahSklStatus;
    changeReason: string;
  }) => Promise<void>;
  onReopenSkl: (params: { assessment: MutabaahSklAssessment; reason: string }) => Promise<void>;
  onSaveFollowUp: (params: {
    semester: SemesterType;
    existing?: MutabaahFollowUp;
    classRoom: ClassRoom;
    student: Student;
    indicatorId: string;
    indicatorLabel: string;
    needType: MutabaahFollowUpNeedType;
    finding: string;
    coachingPlan: string;
    involvedParties: string;
    targetDate: string;
    evaluationDate: string;
    outcome: string;
    status: MutabaahFollowUpStatus;
  }) => Promise<void>;
  onOpenStudentPortfolio: (studentId: string) => void;
}

export function MutabaahAnalysisTab({
  academicYears,
  selectedYearId,
  onSelectYearId,
  defaultSemester,
  isHistoricalYear,
  isAdmin,
  canWrite,
  isOnline,
  classes,
  students,
  indicators,
  records,
  homeReports,
  reflections,
  sklAssessments,
  followUps,
  portfolioItems,
  onSaveSkl,
  onReopenSkl,
  onSaveFollowUp,
  onOpenStudentPortfolio,
}: MutabaahAnalysisTabProps) {
  const [subView, setSubView] = useState<AnalysisSubView>('dashboard');
  const [filter, setFilter] = useState<MutabaahAnalysisFilter>({
    semester: 'all',
    phase: 'all',
    classId: 'all',
    studentQuery: '',
    studentId: 'all',
    category: 'all',
    verificationStatus: 'all',
    dateFrom: '',
    dateTo: '',
  });
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  const [expandedIndId, setExpandedIndId] = useState<string | null>(null);

  // SKL review editor state
  const [sklStudentId, setSklStudentId] = useState<string>('');
  const [sklSemester, setSklSemester] = useState<SemesterType>(defaultSemester);
  const [sklFinalCategory, setSklFinalCategory] = useState<MutabaahSklCategory>('B');
  const [sklRationale, setSklRationale] = useState('');
  const [sklStatus, setSklStatus] = useState<MutabaahSklStatus>('ditetapkan');
  const [sklReason, setSklReason] = useState('');
  const [sklSaving, setSklSaving] = useState(false);
  const [sklError, setSklError] = useState('');
  const [reopenReason, setReopenReason] = useState('');

  // Follow-up editor state
  const [fuOpen, setFuOpen] = useState(false);
  const [fuEditing, setFuEditing] = useState<MutabaahFollowUp | undefined>(undefined);
  const [fuStudentId, setFuStudentId] = useState('');
  const [fuIndicatorId, setFuIndicatorId] = useState('');
  const [fuNeedType, setFuNeedType] = useState<MutabaahFollowUpNeedType>('penguatan');
  const [fuFinding, setFuFinding] = useState('');
  const [fuPlan, setFuPlan] = useState('');
  const [fuParties, setFuParties] = useState('Guru PAI, Wali Kelas, Orang Tua');
  const [fuTargetDate, setFuTargetDate] = useState(getTodayLocalIso());
  const [fuEvalDate, setFuEvalDate] = useState('');
  const [fuOutcome, setFuOutcome] = useState('');
  const [fuStatus, setFuStatus] = useState<MutabaahFollowUpStatus>('direncanakan');
  const [fuSaving, setFuSaving] = useState(false);
  const [fuError, setFuError] = useState('');

  const editable = canWrite && isOnline && (!isHistoricalYear || isAdmin);

  const dashboard = useMemo(
    () =>
      computeAnalysisDashboard({
        students,
        classes,
        records,
        homeReports,
        reflections,
        portfolioItems,
        followUps,
        sklAssessments,
        filter,
      }),
    [students, classes, records, homeReports, reflections, portfolioItems, followUps, sklAssessments, filter]
  );

  const pagedStudents = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return dashboard.studentSummaries.slice(start, start + PAGE_SIZE);
  }, [dashboard.studentSummaries, page]);
  const totalPages = Math.max(1, Math.ceil(dashboard.studentSummaries.length / PAGE_SIZE));

  const indicatorRows = useMemo(
    () =>
      analyzeIndicators({
        indicators,
        records,
        homeReports,
        reflections,
        expectedStudentsCount: dashboard.totalStudents,
        expectedWeeksCount: 1,
        filter,
      }),
    [indicators, records, homeReports, reflections, dashboard.totalStudents, filter]
  );

  const classSummaries = useMemo(
    () =>
      computeClassSummaries({
        classes,
        students,
        indicators,
        records,
        homeReports,
        filter,
      }),
    [classes, students, indicators, records, homeReports, filter]
  );

  // Active student for SKL review
  const activeSklStudent = useMemo(
    () =>
      students.find((s) => s.id === sklStudentId) ||
      dashboard.studentSummaries[0]?.student ||
      null,
    [students, sklStudentId, dashboard.studentSummaries]
  );
  const activeSklClass = useMemo(
    () =>
      activeSklStudent
        ? classes.find((c) => c.id === activeSklStudent.currentClassId) || null
        : null,
    [activeSklStudent, classes]
  );
  const existingSkl = useMemo(
    () =>
      activeSklStudent
        ? sklAssessments.find(
            (s) => s.studentId === activeSklStudent.id && s.semester === sklSemester
          ) || null
        : null,
    [sklAssessments, activeSklStudent, sklSemester]
  );
  const sklRecommendation = useMemo(() => {
    if (!activeSklStudent || !activeSklClass) return null;
    const sRecs = records.filter(
      (r) => !r.isDeleted && r.studentId === activeSklStudent.id && r.semester === sklSemester
    );
    const sReps = homeReports.filter(
      (r) => r.studentId === activeSklStudent.id && r.semester === sklSemester
    );
    const sRefs = reflections.filter(
      (r) => r.studentId === activeSklStudent.id && r.semester === sklSemester
    );
    const phaseIndCount = indicators.filter(
      (i) => i.isActive && i.phase === activeSklClass.phase
    ).length;
    return computeSklRecommendation({
      studentRecords: sRecs,
      studentReports: sReps,
      studentReflections: sRefs,
      activePhaseIndicatorsCount: phaseIndCount,
    });
  }, [activeSklStudent, activeSklClass, records, homeReports, reflections, indicators, sklSemester]);

  function selectStudentForSkl(stuId: string) {
    setSklStudentId(stuId);
    setSklError('');
    setReopenReason('');
    const found = sklAssessments.find(
      (s) => s.studentId === stuId && s.semester === sklSemester
    );
    if (found) {
      setSklFinalCategory(found.finalCategory);
      setSklRationale(found.teacherRationale);
      setSklStatus(found.status);
      setSklReason('');
    } else {
      setSklFinalCategory('B');
      setSklRationale('');
      setSklStatus('ditetapkan');
      setSklReason('');
    }
  }

  async function handleSaveSklSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSklStudent || !activeSklClass || !sklRecommendation || !editable) return;
    setSklError('');

    const check = validateSklDecisionInput({
      studentId: activeSklStudent.id,
      finalCategory: sklFinalCategory,
      teacherRationale: sklRationale,
    });
    if (!check.valid) {
      setSklError(Object.values(check.errors)[0]);
      return;
    }

    setSklSaving(true);
    try {
      await onSaveSkl({
        semester: sklSemester,
        classRoom: activeSklClass,
        student: activeSklStudent,
        recommendedCategory: sklRecommendation.recommendedCategory,
        recommendationReason: sklRecommendation.reason,
        finalCategory: sklFinalCategory,
        teacherRationale: sklRationale,
        evidenceSummary: sklRecommendation.evidenceSummary,
        monitoredCount: sklRecommendation.monitoredCount,
        unmonitoredCount: sklRecommendation.unmonitoredCount,
        homeMonitoredCount: sklRecommendation.homeMonitoredCount,
        schoolMonitoredCount: sklRecommendation.schoolMonitoredCount,
        reflectionCount: sklRecommendation.reflectionCount,
        verifiedReportCount: sklRecommendation.verifiedReportCount,
        status: sklStatus,
        changeReason: sklReason || 'Penetapan capaian SKL berdasarkan pertimbangan guru',
      });
      setSklReason('');
    } catch (err) {
      setSklError(err instanceof Error ? err.message : 'Gagal menyimpan penetapan SKL.');
    } finally {
      setSklSaving(false);
    }
  }

  async function handleReopenSklClick() {
    if (!existingSkl || !isAdmin) return;
    setSklError('');
    try {
      await onReopenSkl({ assessment: existingSkl, reason: reopenReason });
      setReopenReason('');
    } catch (err) {
      setSklError(err instanceof Error ? err.message : 'Gagal membuka kunci SKL.');
    }
  }

  function openNewFollowUp(studentId?: string) {
    setFuEditing(undefined);
    setFuStudentId(studentId || dashboard.studentSummaries[0]?.student.id || '');
    setFuIndicatorId('');
    setFuNeedType('penguatan');
    setFuFinding('');
    setFuPlan('');
    setFuParties('Guru PAI, Wali Kelas, Orang Tua');
    setFuTargetDate(getTodayLocalIso());
    setFuEvalDate('');
    setFuOutcome('');
    setFuStatus('direncanakan');
    setFuError('');
    setFuOpen(true);
  }

  function openEditFollowUp(item: MutabaahFollowUp) {
    setFuEditing(item);
    setFuStudentId(item.studentId);
    setFuIndicatorId(item.indicatorId);
    setFuNeedType(item.needType);
    setFuFinding(item.finding);
    setFuPlan(item.coachingPlan);
    setFuParties(item.involvedParties);
    setFuTargetDate(item.targetDate);
    setFuEvalDate(item.evaluationDate);
    setFuOutcome(item.outcome);
    setFuStatus(item.status);
    setFuError('');
    setFuOpen(true);
  }

  async function handleSaveFollowUpSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editable) return;
    setFuError('');
    const stu = students.find((s) => s.id === fuStudentId);
    const cls = stu ? classes.find((c) => c.id === stu.currentClassId) : undefined;
    const ind = indicators.find((i) => i.id === fuIndicatorId);
    const check = validateFollowUpInput({
      studentId: fuStudentId,
      finding: fuFinding,
      coachingPlan: fuPlan,
      targetDate: fuTargetDate,
      evaluationDate: fuEvalDate,
    });
    if (!check.valid || !stu || !cls) {
      setFuError(Object.values(check.errors)[0] || 'Pilih peserta didik aktif.');
      return;
    }

    setFuSaving(true);
    try {
      await onSaveFollowUp({
        semester: filter.semester === 'all' ? defaultSemester : filter.semester,
        existing: fuEditing,
        classRoom: cls,
        student: stu,
        indicatorId: ind?.id || '',
        indicatorLabel: ind?.label || '',
        needType: fuNeedType,
        finding: fuFinding,
        coachingPlan: fuPlan,
        involvedParties: fuParties,
        targetDate: fuTargetDate,
        evaluationDate: fuEvalDate,
        outcome: fuOutcome,
        status: fuStatus,
      });
      setFuOpen(false);
    } catch (err) {
      setFuError(err instanceof Error ? err.message : 'Gagal menyimpan tindak lanjut.');
    } finally {
      setFuSaving(false);
    }
  }

  const filteredFollowUps = useMemo(
    () =>
      followUps.filter((f) => {
        if (filter.semester !== 'all' && f.semester !== filter.semester) return false;
        if (filter.phase !== 'all' && f.phase !== filter.phase) return false;
        if (filter.classId !== 'all' && f.classId !== filter.classId) return false;
        if (
          filter.studentQuery.trim() &&
          !f.studentName.toLowerCase().includes(filter.studentQuery.trim().toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [followUps, filter]
  );

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3">
        {[
          { id: 'dashboard' as const, label: 'Dashboard Analisis', icon: BarChart3 },
          { id: 'indicators' as const, label: 'Analisis Indikator', icon: Compass },
          { id: 'skl' as const, label: 'Capaian SKL PAI', icon: CheckCircle2 },
          { id: 'follow-up' as const, label: 'Tindak Lanjut', icon: HeartHandshake },
          { id: 'classes' as const, label: 'Ringkasan Kelas', icon: Users },
        ].map((item) => {
          const Icon = item.icon;
          const active = subView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubView(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-toska-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Honest Qualitative Guardrail Banner */}
      <div className="rounded-xl border border-toska-200 bg-toska-50/50 px-4 py-3 text-xs text-toska-900 flex items-start gap-2.5">
        <AlertCircle className="h-4 w-4 text-toska-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Analisis ini berfokus pada <strong>ringkasan perkembangan dan pendampingan</strong>, bukan peringkat karakter peserta didik. Peserta didik tanpa laporan <strong>tidak dianggap belum melakukan pembiasaan</strong>, dan kode M/B/– tidak pernah dikonversi menjadi nilai angka.
        </p>
      </div>

      {isHistoricalYear && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Menampilkan tahun ajaran <strong>historis</strong>. Data bersifat arsip dan tidak dapat diubah sembarangan.
        </div>
      )}

      {/* Full Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
        <select
          aria-label="Pilih tahun ajaran analisis"
          value={selectedYearId}
          onChange={(e) => {
            onSelectYearId(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
        >
          {academicYears.map((y) => (
            <option key={y.id} value={y.id}>
              TA {y.name} {y.status === 'archived' ? '(Arsip)' : ''}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter semester"
          value={filter.semester}
          onChange={(e) => {
            setFilter((f) => ({ ...f, semester: e.target.value as 'all' | SemesterType }));
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
        >
          <option value="all">Semua Semester</option>
          <option value="ganjil">Semester Ganjil</option>
          <option value="genap">Semester Genap</option>
        </select>

        <select
          aria-label="Filter fase"
          value={filter.phase}
          onChange={(e) => {
            setFilter((f) => ({ ...f, phase: e.target.value as 'all' | CurriculumPhase }));
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
        >
          <option value="all">Semua Fase (A, B, C)</option>
          <option value="A">Fase A (Kelas I–II)</option>
          <option value="B">Fase B (Kelas III–IV)</option>
          <option value="C">Fase C (Kelas V–VI)</option>
        </select>

        <select
          aria-label="Filter kelas"
          value={filter.classId}
          onChange={(e) => {
            setFilter((f) => ({ ...f, classId: e.target.value }));
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
        >
          <option value="all">Semua Kelas (1–6)</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} (Fase {c.phase})
            </option>
          ))}
        </select>

        <div className="relative">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filter.studentQuery}
            onChange={(e) => {
              setFilter((f) => ({ ...f, studentQuery: e.target.value }));
              setPage(1);
            }}
            placeholder="Cari nama atau NIS..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>

        <select
          aria-label="Filter kelompok indikator"
          value={filter.category}
          onChange={(e) =>
            setFilter((f) => ({
              ...f,
              category: e.target.value as 'all' | MutabaahIndicatorCategory,
            }))
          }
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
        >
          <option value="all">Semua Kelompok Indikator</option>
          {Object.entries(MUTABAAH_CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter status verifikasi"
          value={filter.verificationStatus}
          onChange={(e) => {
            setFilter((f) => ({
              ...f,
              verificationStatus: e.target.value as MutabaahAnalysisFilter['verificationStatus'],
            }));
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
        >
          <option value="all">Semua Status Verifikasi</option>
          <option value="terverifikasi">Sudah Diverifikasi</option>
          <option value="belum_diperiksa">Menunggu Diperiksa</option>
          <option value="perlu_klarifikasi">Perlu Klarifikasi</option>
          <option value="belum_ada">Data Belum Tersedia</option>
        </select>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            aria-label="Tanggal mulai"
            value={filter.dateFrom}
            onChange={(e) => setFilter((f) => ({ ...f, dateFrom: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs"
          />
          <span className="text-slate-400 text-xs">–</span>
          <input
            type="date"
            aria-label="Tanggal akhir"
            value={filter.dateTo}
            onChange={(e) => setFilter((f) => ({ ...f, dateTo: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs"
          />
        </div>
      </div>

      {/* ---------------- SUB-VIEW 1: DASHBOARD ANALISIS ---------------- */}
      {subView === 'dashboard' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { label: 'Jumlah Peserta Didik', value: dashboard.totalStudents, sub: 'Aktif sesuai filter', tone: 'slate' },
              { label: 'Memiliki Catatan Mutaba’ah', value: dashboard.studentsWithRecords, sub: `${dashboard.studentsWithoutRecords} belum tersedia laporan`, tone: 'blue' },
              { label: 'Data Pemantauan Memadai', value: dashboard.studentsWithAdequateData, sub: 'Min. 4 catatan di 2 hari berbeda', tone: 'toska' },
              { label: 'Membutuhkan Pendampingan', value: dashboard.studentsNeedingMentoring, sub: 'Berdasarkan bukti & tindak lanjut', tone: 'amber' },
              { label: 'Portofolio Sudah Diperiksa', value: dashboard.portfoliosReviewedCount, sub: 'Item bukti terverifikasi/diperiksa', tone: 'indigo' },
              { label: 'Laporan Belum Diverifikasi', value: dashboard.unverifiedReportsCount, sub: `${dashboard.clarificationReportsCount} perlu klarifikasi`, tone: 'rose' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col justify-between"
              >
                <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{kpi.value}</p>
                <p className="mt-1 text-[11px] text-slate-500">{kpi.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
              <span className="text-slate-500">Pengamatan Rumah (Utama):</span>{' '}
              <strong className="text-slate-900 tabular-nums">{dashboard.totalHomeRecords} catatan</strong>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
              <span className="text-slate-500">Pengamatan Sekolah (Pendukung):</span>{' '}
              <strong className="text-slate-900 tabular-nums">{dashboard.totalSchoolRecords} catatan</strong>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
              <span className="text-slate-500">Refleksi Peserta Didik:</span>{' '}
              <strong className="text-slate-900 tabular-nums">{dashboard.totalReflections} entri</strong>
            </div>
          </div>

          {/* Student Overview Table (alphabetical by class & name — NO ranking!) */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Ringkasan Perkembangan Peserta Didik (Urut Kelas &amp; Nama)
              </h3>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {dashboard.studentSummaries.length} siswa
              </span>
            </div>

            {pagedStudents.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<ClipboardList className="h-5 w-5" />}
                  title="Tidak ada peserta didik sesuai filter"
                  description="Ubah filter kelas, fase, atau pencarian untuk menampilkan ringkasan."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="text-left font-semibold px-3 py-2.5">Peserta Didik</th>
                      <th className="text-left font-semibold px-3 py-2.5">Kelas / Fase</th>
                      <th className="text-left font-semibold px-3 py-2.5">Status Data</th>
                      <th className="text-center font-semibold px-2 py-2.5">Rumah</th>
                      <th className="text-center font-semibold px-2 py-2.5">Sekolah</th>
                      <th className="text-center font-semibold px-2 py-2.5">M / B / –</th>
                      <th className="text-center font-semibold px-2 py-2.5">Refleksi</th>
                      <th className="text-center font-semibold px-2 py-2.5">SKL</th>
                      <th className="text-right font-semibold px-3 py-2.5">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedStudents.map((row) => {
                      const stMeta = DATA_STATE_META[row.dataState];
                      return (
                        <tr key={row.student.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-slate-900">{row.student.fullName}</p>
                            {row.needsMentoring && (
                              <span className="text-[11px] text-amber-800">
                                Perlu pendampingan suportif
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                            {row.classRoom?.name || `Kelas ${row.student.currentGrade}`} · Fase {row.phase}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${stMeta.className}`}>
                              {stMeta.shortLabel}
                            </span>
                          </td>
                          <td className="px-2 py-2.5 text-center tabular-nums text-slate-700">
                            {row.homeCount}
                          </td>
                          <td className="px-2 py-2.5 text-center tabular-nums text-slate-700">
                            {row.schoolCount}
                          </td>
                          <td className="px-2 py-2.5 text-center tabular-nums whitespace-nowrap text-slate-700">
                            {row.totalMonitored > 0
                              ? `${row.mandiriCount} / ${row.bimbinganCount} / ${row.belumCount}`
                              : '–'}
                          </td>
                          <td className="px-2 py-2.5 text-center tabular-nums text-slate-700">
                            {row.reflectionCount}
                          </td>
                          <td className="px-2 py-2.5 text-center">
                            {row.sklAssessment ? (
                              <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold ${SKL_CATEGORY_META[row.sklAssessment.finalCategory].className}`}>
                                {row.sklAssessment.finalCategory}
                              </span>
                            ) : (
                              <span className="text-slate-400">Belum ditetapkan</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-2">
                            <button
                              type="button"
                              onClick={() => onOpenStudentPortfolio(row.student.id)}
                              className="inline-flex items-center gap-1 font-semibold text-toska-700 hover:text-toska-900"
                            >
                              <FolderOpen className="h-3.5 w-3.5" />
                              Profil
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                selectStudentForSkl(row.student.id);
                                setSubView('skl');
                              }}
                              className="font-semibold text-blue-700 hover:text-blue-900"
                            >
                              SKL
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-xs text-slate-600">
                <span>
                  Halaman {page} dari {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-50"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-50"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- SUB-VIEW 2: ANALISIS INDIKATOR ---------------- */}
      {subView === 'indicators' && (
        <div className="space-y-3">
          {indicatorRows.length === 0 ? (
            <EmptyState
              icon={<Compass className="h-5 w-5" />}
              title="Belum ada indikator aktif sesuai filter"
              description="Sesuaikan filter fase atau kelompok indikator, atau tambahkan indikator pada tab Pengaturan Indikator."
            />
          ) : (
            indicatorRows.map((row) => {
              const stMeta = DATA_STATE_META[row.dataState];
              const expanded = expandedIndId === row.indicator.id;
              return (
                <div
                  key={row.indicator.id}
                  className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedIndId(expanded ? null : row.indicator.id)}
                    className="w-full text-left p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-slate-500">
                          Fase {row.indicator.phase} · {row.categoryLabel}
                        </span>
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${stMeta.className}`}>
                          {stMeta.label}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">{row.indicator.label}</h3>
                    </div>

                    <div className="grid grid-cols-5 gap-2 text-center text-[11px] shrink-0">
                      <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                        <p className="text-slate-500">Pantau</p>
                        <p className="font-bold text-slate-900 tabular-nums">{row.observationCount}</p>
                      </div>
                      <div className="rounded-lg bg-toska-50 px-2.5 py-1.5">
                        <p className="text-toska-700">M</p>
                        <p className="font-bold text-toska-900 tabular-nums">{row.mandiriCount}</p>
                      </div>
                      <div className="rounded-lg bg-blue-50 px-2.5 py-1.5">
                        <p className="text-blue-700">B</p>
                        <p className="font-bold text-blue-900 tabular-nums">{row.bimbinganCount}</p>
                      </div>
                      <div className="rounded-lg bg-amber-50 px-2.5 py-1.5">
                        <p className="text-amber-700">–</p>
                        <p className="font-bold text-amber-900 tabular-nums">{row.belumCount}</p>
                      </div>
                      <div className="rounded-lg bg-slate-100 px-2.5 py-1.5">
                        <p className="text-slate-600">Kosong</p>
                        <p className="font-bold text-slate-800 tabular-nums">{row.unmonitoredCount}</p>
                      </div>
                    </div>
                  </button>

                  {expanded && (
                    <div className="border-t border-slate-100 p-4 space-y-4 bg-slate-50/40 text-xs">
                      <div className="flex flex-wrap gap-3 text-slate-600">
                        <span>Sumber Rumah: <strong>{row.homeCount}</strong></span>
                        <span>Sumber Sekolah: <strong>{row.schoolCount}</strong></span>
                        <span>Terkait Laporan Terverifikasi: <strong>{row.verifiedLinkedCount}</strong></span>
                      </div>

                      {row.progression.length > 0 && (
                        <div>
                          <p className="font-semibold text-slate-800 mb-2">Perkembangan Catatan dari Waktu ke Waktu</p>
                          <div className="space-y-1.5">
                            {row.progression.map((pt) => (
                              <div key={pt.period} className="flex items-center gap-3">
                                <span className="w-16 font-mono text-[11px] text-slate-600">{pt.period}</span>
                                <div className="flex-1 flex h-3 rounded-full overflow-hidden bg-slate-200">
                                  {pt.mandiri > 0 && (
                                    <div
                                      className="bg-toska-600"
                                      style={{ width: `${(pt.mandiri / pt.total) * 100}%` }}
                                      title={`M: ${pt.mandiri}`}
                                    />
                                  )}
                                  {pt.bimbingan > 0 && (
                                    <div
                                      className="bg-blue-500"
                                      style={{ width: `${(pt.bimbingan / pt.total) * 100}%` }}
                                      title={`B: ${pt.bimbingan}`}
                                    />
                                  )}
                                  {pt.belum > 0 && (
                                    <div
                                      className="bg-amber-500"
                                      style={{ width: `${(pt.belum / pt.total) * 100}%` }}
                                      title={`–: ${pt.belum}`}
                                    />
                                  )}
                                </div>
                                <span className="text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                                  M:{pt.mandiri} B:{pt.bimbingan} –:{pt.belum}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5">
                          <p className="font-semibold text-slate-900">Catatan Orang Tua (Rumah)</p>
                          {row.parentNotes.length === 0 ? (
                            <p className="text-slate-500">Belum ada catatan orang tua.</p>
                          ) : (
                            row.parentNotes.slice(0, 5).map((n, idx) => (
                              <p key={idx} className="text-slate-700">
                                <span className="font-medium">{n.studentName}</span> ({n.date}): {n.note}
                              </p>
                            ))
                          )}
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5">
                          <p className="font-semibold text-slate-900">Catatan Guru (Sekolah)</p>
                          {row.teacherNotes.length === 0 ? (
                            <p className="text-slate-500">Belum ada catatan guru.</p>
                          ) : (
                            row.teacherNotes.slice(0, 5).map((n, idx) => (
                              <p key={idx} className="text-slate-700">
                                <span className="font-medium">{n.studentName}</span> ({n.date}): {n.note}
                              </p>
                            ))
                          )}
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5">
                          <p className="font-semibold text-slate-900">Refleksi Peserta Didik (Fase {row.indicator.phase})</p>
                          {row.relatedReflections.length === 0 ? (
                            <p className="text-slate-500">Belum ada refleksi pada fase ini.</p>
                          ) : (
                            row.relatedReflections.slice(0, 4).map((ref) => (
                              <p key={ref.id} className="text-slate-700">
                                <span className="font-medium">{ref.studentName}:</span> {ref.goodHabit || ref.nextWeekStep}
                              </p>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ---------------- SUB-VIEW 3: CAPAIAN SKL PAI ---------------- */}
      {subView === 'skl' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Student picker */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2 max-h-[600px] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 px-1">
              <p className="text-xs font-bold text-slate-800">Pilih Peserta Didik</p>
              <select
                value={sklSemester}
                onChange={(e) => setSklSemester(e.target.value as SemesterType)}
                className="rounded border border-slate-200 px-2 py-1 text-[11px]"
              >
                <option value="ganjil">Sem. Ganjil</option>
                <option value="genap">Sem. Genap</option>
              </select>
            </div>
            {dashboard.studentSummaries.map((s) => {
              const saved = sklAssessments.find(
                (a) => a.studentId === s.student.id && a.semester === sklSemester
              );
              const selected = activeSklStudent?.id === s.student.id;
              return (
                <button
                  key={s.student.id}
                  type="button"
                  onClick={() => selectStudentForSkl(s.student.id)}
                  className={`w-full text-left rounded-xl border px-3 py-2.5 text-xs transition-colors flex items-center justify-between gap-2 ${
                    selected
                      ? 'border-toska-500 bg-toska-50 text-toska-900'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div>
                    <p className="font-semibold">{s.student.fullName}</p>
                    <p className="text-[11px] text-slate-500">
                      {s.classRoom?.name || `Kelas ${s.student.currentGrade}`} · {s.totalMonitored} catatan
                    </p>
                  </div>
                  {saved ? (
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${SKL_CATEGORY_META[saved.finalCategory].className}`}>
                      {saved.finalCategory}
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-400">Belum</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Decision panel */}
          <div className="lg:col-span-2 space-y-4">
            {!activeSklStudent || !activeSklClass || !sklRecommendation ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title="Pilih peserta didik"
                description="Pilih peserta didik di sisi kiri untuk meninjau bukti perkembangan dan menetapkan kategori SKL."
              />
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {activeSklStudent.fullName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {activeSklClass.name} · Fase {activeSklClass.phase} · Semester {sklSemester === 'ganjil' ? 'Ganjil' : 'Genap'}
                    </p>
                  </div>
                  {existingSkl && (
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${SKL_STATUS_META[existingSkl.status].className}`}>
                      {existingSkl.status === 'dikunci' && <Lock className="h-3 w-3 inline mr-1" />}
                      {SKL_STATUS_META[existingSkl.status].label} · {existingSkl.finalCategory}
                    </span>
                  )}
                </div>

                {/* Evidence Box */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      Rekomendasi Awal Sistem (Bukan Keputusan Akhir)
                    </span>
                    <span className={`rounded-full border px-2.5 py-0.5 font-bold ${
                      sklRecommendation.recommendedCategory === 'belum_memadai'
                        ? 'bg-slate-200 text-slate-700 border-slate-300'
                        : SKL_CATEGORY_META[sklRecommendation.recommendedCategory].className
                    }`}>
                      {sklRecommendation.recommendedCategory === 'belum_memadai'
                        ? 'Data Belum Memadai'
                        : `${sklRecommendation.recommendedCategory} · ${SKL_CATEGORY_META[sklRecommendation.recommendedCategory].label}`}
                    </span>
                  </div>
                  <p className="text-slate-700 leading-relaxed">{sklRecommendation.reason}</p>
                  <p className="text-slate-600">{sklRecommendation.evidenceSummary}</p>
                  <p className="text-slate-600 italic">{sklRecommendation.trendNote}</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    <div className="rounded-lg bg-white border border-slate-200 p-2 text-center">
                      <p className="text-[11px] text-slate-500">Rumah</p>
                      <p className="font-bold text-slate-900 tabular-nums">{sklRecommendation.homeMonitoredCount}</p>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-2 text-center">
                      <p className="text-[11px] text-slate-500">Sekolah</p>
                      <p className="font-bold text-slate-900 tabular-nums">{sklRecommendation.schoolMonitoredCount}</p>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-2 text-center">
                      <p className="text-[11px] text-slate-500">Refleksi</p>
                      <p className="font-bold text-slate-900 tabular-nums">{sklRecommendation.reflectionCount}</p>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-2 text-center">
                      <p className="text-[11px] text-slate-500">Belum Dipantau</p>
                      <p className="font-bold text-slate-900 tabular-nums">{sklRecommendation.unmonitoredCount}</p>
                    </div>
                  </div>
                </div>

                {sklError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    {sklError}
                  </div>
                )}

                {existingSkl?.status === 'dikunci' ? (
                  <div className="space-y-3 rounded-xl border border-toska-200 bg-toska-50/40 p-4 text-xs">
                    <p className="font-bold text-toska-900">
                      Kategori Akhir: {existingSkl.finalCategory} — {SKL_CATEGORY_META[existingSkl.finalCategory].label}
                    </p>
                    <p className="text-slate-700">
                      <strong>Pertimbangan guru:</strong> {existingSkl.teacherRationale}
                    </p>
                    <p className="text-slate-500">
                      Ditetapkan oleh {existingSkl.decidedByName} ({existingSkl.decidedAtIso.slice(0, 10)}).
                    </p>
                    {isAdmin && isOnline && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-toska-200">
                        <input
                          type="text"
                          value={reopenReason}
                          onChange={(e) => setReopenReason(e.target.value)}
                          placeholder="Alasan pembukaan kunci (khusus Admin)..."
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => void handleReopenSklClick()}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          <LockOpen className="h-3.5 w-3.5" />
                          Buka Kunci
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleSaveSklSubmit} className="space-y-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-800 mb-2">
                        Penetapan Kategori Akhir oleh Guru
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(['SB', 'C', 'B', 'BM'] as MutabaahSklCategory[]).map((cat) => {
                          const meta = SKL_CATEGORY_META[cat];
                          const active = sklFinalCategory === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              disabled={!editable}
                              onClick={() => setSklFinalCategory(cat)}
                              className={`rounded-xl border p-2.5 text-left text-xs transition-colors ${
                                active
                                  ? 'border-toska-600 bg-toska-50 text-toska-900 ring-1 ring-toska-500'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <p className="font-bold">{meta.code}</p>
                              <p className="text-[11px]">{meta.label}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Pertimbangan Profesional Guru (Wajib, tidak menyimpulkan keimanan/ketulusan)
                      </label>
                      <textarea
                        rows={3}
                        maxLength={800}
                        disabled={!editable}
                        value={sklRationale}
                        onChange={(e) => setSklRationale(e.target.value)}
                        placeholder="Jelaskan alasan pemilihan kategori berdasarkan konsistensi, kemandirian, dukungan rumah-sekolah, dan refleksi peserta didik..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Status Penetapan
                        </label>
                        <select
                          disabled={!editable}
                          value={sklStatus}
                          onChange={(e) => setSklStatus(e.target.value as MutabaahSklStatus)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="draft">Simpan sebagai Draf</option>
                          <option value="ditetapkan">Ditetapkan Guru</option>
                          <option value="dikunci">Ditetapkan &amp; Dikunci</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Catatan Perubahan (Opsional)
                        </label>
                        <input
                          type="text"
                          disabled={!editable}
                          maxLength={250}
                          value={sklReason}
                          onChange={(e) => setSklReason(e.target.value)}
                          placeholder="Contoh: Penetapan akhir semester"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    {editable && (
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={sklSaving}
                          className="rounded-lg bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
                        >
                          {sklSaving ? 'Menyimpan...' : 'Simpan Penetapan SKL'}
                        </button>
                      </div>
                    )}
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- SUB-VIEW 4: TINDAK LANJUT ---------------- */}
      {subView === 'follow-up' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Rencana Pembinaan &amp; Tindak Lanjut
              </h3>
              <p className="text-xs text-slate-500">
                Catat kebutuhan pendampingan dengan bahasa suportif tanpa memberi label negatif kepada peserta didik.
              </p>
            </div>
            {editable && (
              <button
                type="button"
                onClick={() => openNewFollowUp()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700"
              >
                <Plus className="h-4 w-4" />
                Tambah Tindak Lanjut
              </button>
            )}
          </div>

          {fuOpen && (
            <form
              onSubmit={handleSaveFollowUpSubmit}
              className="rounded-2xl border border-toska-200 bg-toska-50/40 p-4 space-y-3"
            >
              <h4 className="text-sm font-bold text-slate-900">
                {fuEditing ? 'Perbarui Tindak Lanjut' : 'Catat Rencana Tindak Lanjut Baru'}
              </h4>
              {fuError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {fuError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Peserta Didik</label>
                  <select
                    disabled={Boolean(fuEditing)}
                    value={fuStudentId}
                    onChange={(e) => setFuStudentId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                  >
                    <option value="">Pilih peserta didik</option>
                    {students
                      .filter((s) => s.status === 'active')
                      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'))
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kebutuhan Pendampingan</label>
                  <select
                    value={fuNeedType}
                    onChange={(e) => setFuNeedType(e.target.value as MutabaahFollowUpNeedType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {Object.entries(FOLLOW_UP_NEED_META).map(([k, meta]) => (
                      <option key={k} value={k}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Indikator Terkait (Opsional)</label>
                  <select
                    value={fuIndicatorId}
                    onChange={(e) => setFuIndicatorId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Umum / Lintas Indikator</option>
                    {indicators.filter((i) => i.isActive).map((i) => (
                      <option key={i.id} value={i.id}>
                        Fase {i.phase} · {i.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Temuan / Kebutuhan</label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={fuFinding}
                    onChange={(e) => setFuFinding(e.target.value)}
                    placeholder="Contoh: Perlu dukungan pengingat saat waktu salat Zuhur di rumah."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Rencana Pembinaan</label>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={fuPlan}
                    onChange={(e) => setFuPlan(e.target.value)}
                    placeholder="Contoh: Beri apresiasi saat wudu tertib dan sepakati pengingat lembut dengan wali."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Pihak Terlibat</label>
                  <input
                    type="text"
                    maxLength={200}
                    value={fuParties}
                    onChange={(e) => setFuParties(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Target Tindak Lanjut</label>
                  <input
                    type="date"
                    value={fuTargetDate}
                    onChange={(e) => setFuTargetDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Evaluasi</label>
                  <input
                    type="date"
                    value={fuEvalDate}
                    onChange={(e) => setFuEvalDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Hasil Tindak Lanjut (Opsional)</label>
                  <input
                    type="text"
                    maxLength={500}
                    value={fuOutcome}
                    onChange={(e) => setFuOutcome(e.target.value)}
                    placeholder="Isi setelah dilakukan evaluasi..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={fuStatus}
                    onChange={(e) => setFuStatus(e.target.value as MutabaahFollowUpStatus)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {Object.entries(FOLLOW_UP_STATUS_META).map(([k, meta]) => (
                      <option key={k} value={k}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFuOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={fuSaving}
                  className="rounded-lg bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
                >
                  {fuSaving ? 'Menyimpan...' : 'Simpan Tindak Lanjut'}
                </button>
              </div>
            </form>
          )}

          {filteredFollowUps.length === 0 ? (
            <EmptyState
              icon={<HeartHandshake className="h-5 w-5" />}
              title="Belum ada catatan tindak lanjut"
              description="Tambahkan rencana pembinaan dan komunikasi orang tua agar pendampingan peserta didik lebih terarah."
            />
          ) : (
            <div className="space-y-3">
              {filteredFollowUps.map((f) => {
                const needMeta = FOLLOW_UP_NEED_META[f.needType];
                const statusMeta = FOLLOW_UP_STATUS_META[f.status];
                return (
                  <div
                    key={f.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{f.studentName}</p>
                        <p className="text-slate-500">
                          {f.className} · Fase {f.phase} {f.indicatorLabel ? `· ${f.indicatorLabel}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <span className={`rounded-full border px-2 py-0.5 font-semibold ${needMeta.className}`}>
                          {needMeta.label}
                        </span>
                        <span className={`rounded-full border px-2 py-0.5 font-semibold ${statusMeta.className}`}>
                          {statusMeta.label}
                        </span>
                      </div>
                    </div>
                    <p className="text-slate-700"><strong>Kebutuhan:</strong> {f.finding}</p>
                    <p className="text-slate-700"><strong>Rencana Pembinaan:</strong> {f.coachingPlan}</p>
                    {f.outcome && (
                      <p className="text-toska-800"><strong>Hasil Evaluasi:</strong> {f.outcome}</p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                      <span>
                        Pihak: {f.involvedParties || '-'} · Target: {f.targetDate || '-'}
                        {f.evaluationDate ? ` · Evaluasi: ${f.evaluationDate}` : ''}
                      </span>
                      {editable && (
                        <button
                          type="button"
                          onClick={() => openEditFollowUp(f)}
                          className="font-semibold text-toska-700 hover:text-toska-900"
                        >
                          Perbarui
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ---------------- SUB-VIEW 5: RINGKASAN KELAS (NO RANKING) ---------------- */}
      {subView === 'classes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {classSummaries.map((cs) => (
            <article
              key={cs.classRoom.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{cs.classRoom.name}</h3>
                  <p className="text-slate-500">
                    Fase {cs.classRoom.phase} · {cs.studentCount} peserta didik aktif
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                  {cs.verifiedReportsCount} terverifikasi
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-slate-50 p-2">
                  <p className="text-[11px] text-slate-500">Ada Rumah</p>
                  <p className="font-bold text-slate-900 tabular-nums">{cs.studentsWithHomeReports}</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-2">
                  <p className="text-[11px] text-slate-500">Ada Sekolah</p>
                  <p className="font-bold text-slate-900 tabular-nums">{cs.studentsWithSchoolRecords}</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-2">
                  <p className="text-[11px] text-slate-500">Belum Ada Data</p>
                  <p className="font-bold text-slate-900 tabular-nums">{cs.studentsWithoutAnyData}</p>
                </div>
              </div>

              <div>
                <p className="font-semibold text-toska-900">Indikator Relatif Berkembang</p>
                {cs.developingIndicators.length === 0 ? (
                  <p className="text-slate-500 mt-0.5">Menunggu kelengkapan data pengamatan.</p>
                ) : (
                  <ul className="mt-1 list-disc pl-4 space-y-0.5 text-slate-700">
                    {cs.developingIndicators.map((i) => (
                      <li key={i.indicatorId}>{i.label}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="font-semibold text-amber-900">Indikator Memerlukan Penguatan</p>
                {cs.needsReinforcementIndicators.length === 0 ? (
                  <p className="text-slate-500 mt-0.5">Belum teridentifikasi kebutuhan penguatan khusus.</p>
                ) : (
                  <ul className="mt-1 list-disc pl-4 space-y-0.5 text-slate-700">
                    {cs.needsReinforcementIndicators.map((i) => (
                      <li key={i.indicatorId}>{i.label}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl bg-slate-50 p-3 space-y-1 text-slate-700">
                <p><strong>Pembinaan Bersama:</strong> {cs.sharedCoachingNeed}</p>
                <p><strong>Komunikasi Orang Tua:</strong> {cs.parentCommunicationNeed}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
