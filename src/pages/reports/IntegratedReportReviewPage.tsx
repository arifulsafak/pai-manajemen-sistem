import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  History,
  Link2,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useToast } from '../../context/ToastContext';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews';
import { listClasses } from '../../repositories/classRepository';
import { listStudents } from '../../repositories/studentRepository';
import { listLearningObjectives } from '../../repositories/curriculumRepository';
import { listAssessments, listScores } from '../../repositories/assessmentRepository';
import { listGradebookFinalReports } from '../../repositories/finalReportRepository';
import {
  listMutabaahIndicators,
  listMutabaahRecords,
} from '../../repositories/mutabaahRepository';
import { listMutabaahHomeReports } from '../../repositories/mutabaahHomeRepository';
import {
  listMutabaahPortfolioItems,
  listMutabaahReflections,
  listMutabaahSklAssessments,
} from '../../repositories/mutabaahAnalysisRepository';
import { listFamilyLinks } from '../../repositories/familyRepository';
import {
  listIntegratedReports,
  listReportHistory,
  saveIntegratedReportWithAudit,
  syncPublishedReportFamilyLink,
} from '../../repositories/integratedReportRepository';
import {
  ACADEMIC_SOURCE_LABELS,
  INTEGRATED_REPORT_STATUS_META,
  buildAcademicSnapshot,
  buildMutabaahReportSnapshot,
} from '../../utils/integratedReportUtils';
import { DEFAULT_SCHOOL_ID } from '../../utils/constants';
import { formatIndonesianDate } from '../../utils/syncLogic';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import {
  IntegratedReportPrintView,
  type IntegratedReportPrintRow,
} from '../../features/reports/IntegratedReportPrintView';
import type {
  Assessment,
  ClassRoom,
  FamilyLink,
  GradebookFinalReport,
  IntegratedReport,
  IntegratedReportStatus,
  LearningObjective,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahPortfolioItem,
  MutabaahRecord,
  MutabaahReflection,
  MutabaahSklAssessment,
  PersistedIntegratedReportStatus,
  ReportApproval,
  ReportApprovalAction,
  ReportVersion,
  Score,
  SemesterType,
  Student,
} from '../../types';

export function IntegratedReportReviewPage() {
  const { user, profile, school } = useAuth();
  const { academicYears, selectedYear } = useAcademicYears();
  const { showToast } = useToast();

  const schoolId = profile?.schoolId || school?.schoolId || DEFAULT_SCHOOL_ID;
  const [viewYearId, setViewYearId] = useState(selectedYear?.id || '');
  const [semester, setSemester] = useState<SemesterType>(
    selectedYear?.activeSemester || 'ganjil'
  );
  const [classFilter, setClassFilter] = useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');

  useEffect(() => {
    if (selectedYear?.id && !viewYearId) {
      setViewYearId(selectedYear.id);
      setSemester(selectedYear.activeSemester);
    }
  }, [selectedYear, viewYearId]);

  const academicYearId = viewYearId || selectedYear?.id || '';
  const activeYearObj =
    academicYears.find((y) => y.id === academicYearId) || selectedYear;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [tps, setTps] = useState<LearningObjective[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [gbFinalReports, setGbFinalReports] = useState<GradebookFinalReport[]>([]);
  const [indicators, setIndicators] = useState<MutabaahIndicator[]>([]);
  const [mutRecords, setMutRecords] = useState<MutabaahRecord[]>([]);
  const [homeReports, setHomeReports] = useState<MutabaahHomeReport[]>([]);
  const [reflections, setReflections] = useState<MutabaahReflection[]>([]);
  const [sklList, setSklList] = useState<MutabaahSklAssessment[]>([]);
  const [portfolioItems, setPortfolioItems] = useState<MutabaahPortfolioItem[]>([]);
  const [familyLinks, setFamilyLinks] = useState<FamilyLink[]>([]);
  const [savedReports, setSavedReports] = useState<IntegratedReport[]>([]);

  // Editable teacher fields for selected student
  const [academicDesc, setAcademicDesc] = useState('');
  const [academicFollowUp, setAcademicFollowUp] = useState('');
  const [mutabaahDesc, setMutabaahDesc] = useState('');
  const [mutabaahStrengthening, setMutabaahStrengthening] = useState('');
  const [mutabaahCoaching, setMutabaahCoaching] = useState('');
  const [reasonInput, setReasonInput] = useState('');
  const [reasonPromptTarget, setReasonPromptTarget] = useState<{
    status: PersistedIntegratedReportStatus;
    action: ReportApprovalAction;
    title: string;
  } | null>(null);

  const [historyLoading, setHistoryLoading] = useState(false);
  const [versions, setVersions] = useState<ReportVersion[]>([]);
  const [approvals, setApprovals] = useState<ReportApproval[]>([]);
  const [printMode, setPrintMode] = useState<'individual' | 'class_recap' | null>(null);

  const loadData = useCallback(async () => {
    if (!schoolId || !academicYearId) return;
    setLoading(true);
    setError('');
    try {
      const [
        clsData,
        stuData,
        tpData,
        asmData,
        scData,
        gbData,
        indData,
        recData,
        hrData,
        refData,
        sklData,
        pfData,
        linkData,
        repData,
      ] = await Promise.all([
        listClasses(schoolId),
        listStudents(schoolId),
        listLearningObjectives(schoolId, academicYearId),
        listAssessments(schoolId, academicYearId),
        listScores(schoolId, academicYearId),
        listGradebookFinalReports(schoolId, academicYearId),
        listMutabaahIndicators(schoolId),
        listMutabaahRecords(schoolId, academicYearId),
        listMutabaahHomeReports(schoolId, academicYearId),
        listMutabaahReflections(schoolId, academicYearId),
        listMutabaahSklAssessments(schoolId, academicYearId),
        listMutabaahPortfolioItems(schoolId, academicYearId),
        listFamilyLinks(schoolId),
        listIntegratedReports(schoolId, academicYearId, semester),
      ]);
      const activeClasses = clsData.filter((c) => c.isActive);
      setClasses(activeClasses);
      setStudents(stuData.filter((s) => s.isActive));
      setTps(tpData);
      setAssessments(asmData);
      setScores(scData);
      setGbFinalReports(gbData.filter((r) => r.semester === semester));
      setIndicators(indData);
      setMutRecords(recData);
      setHomeReports(hrData);
      setReflections(refData);
      setSklList(sklData);
      setPortfolioItems(pfData);
      setFamilyLinks(linkData.filter((l) => l.isActive));
      setSavedReports(repData);

      setClassFilter((prev) =>
        prev && activeClasses.some((c) => c.id === prev) ? prev : activeClasses[0]?.id || ''
      );
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [schoolId, academicYearId, semester]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const savedReportByStudent = useMemo(
    () => new Map(savedReports.map((r) => [r.studentId, r])),
    [savedReports]
  );
  const gbByStudent = useMemo(
    () => new Map(gbFinalReports.map((r) => [r.studentId, r])),
    [gbFinalReports]
  );
  const sklByStudent = useMemo(() => {
    const map = new Map<string, MutabaahSklAssessment>();
    for (const s of sklList) {
      if (s.semester === semester) map.set(s.studentId, s);
    }
    return map;
  }, [sklList, semester]);
  const activeFamilyByStudent = useMemo(() => {
    const map = new Map<string, FamilyLink>();
    for (const l of familyLinks) {
      if (l.isActive && !map.has(l.studentId)) map.set(l.studentId, l);
    }
    return map;
  }, [familyLinks]);

  const scopedStudents = useMemo(
    () =>
      students
        .filter((s) => !classFilter || s.currentClassId === classFilter)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id')),
    [students, classFilter]
  );

  useEffect(() => {
    setSelectedStudentId((prev) =>
      prev && scopedStudents.some((s) => s.id === prev)
        ? prev
        : scopedStudents[0]?.id || ''
    );
  }, [scopedStudents]);

  const selectedStudent = useMemo(
    () => scopedStudents.find((s) => s.id === selectedStudentId) || null,
    [scopedStudents, selectedStudentId]
  );
  const selectedClass = selectedStudent
    ? classMap.get(selectedStudent.currentClassId) || null
    : null;
  const existingReport = selectedStudent
    ? savedReportByStudent.get(selectedStudent.id) || null
    : null;
  const linkedFamily = selectedStudent
    ? activeFamilyByStudent.get(selectedStudent.id) || null
    : null;

  const computedAcademic = useMemo(() => {
    if (!selectedStudent) return null;
    return buildAcademicSnapshot({
      student: selectedStudent,
      semester,
      gradebookFinalReport: gbByStudent.get(selectedStudent.id) || null,
      learningObjectives: tps,
      assessments,
      scores,
    });
  }, [selectedStudent, semester, gbByStudent, tps, assessments, scores]);

  const computedMutabaah = useMemo(() => {
    if (!selectedStudent) return null;
    return buildMutabaahReportSnapshot({
      student: selectedStudent,
      semester,
      indicators,
      records: mutRecords,
      homeReports,
      reflections,
      portfolioItems,
      sklAssessment: sklByStudent.get(selectedStudent.id) || null,
    });
  }, [
    selectedStudent,
    semester,
    indicators,
    mutRecords,
    homeReports,
    reflections,
    portfolioItems,
    sklByStudent,
  ]);

  // Populate editor fields when switching student / report
  useEffect(() => {
    if (!selectedStudent || !computedAcademic || !computedMutabaah) return;
    if (existingReport) {
      setAcademicDesc(
        existingReport.academicDescriptionFinal || existingReport.academicDescriptionDraft
      );
      setAcademicFollowUp(existingReport.academicFollowUp || computedAcademic.suggestedFollowUp);
      setMutabaahDesc(
        existingReport.mutabaahDescriptionFinal || existingReport.mutabaahDescriptionDraft
      );
      setMutabaahStrengthening(
        existingReport.mutabaahStrengtheningAreas || computedMutabaah.suggestedStrengtheningAreas
      );
      setMutabaahCoaching(
        existingReport.mutabaahCoachingRecommendation ||
          computedMutabaah.suggestedCoachingRecommendation
      );
    } else {
      setAcademicDesc(computedAcademic.suggestedDescription);
      setAcademicFollowUp(computedAcademic.suggestedFollowUp);
      setMutabaahDesc(computedMutabaah.suggestedDescription);
      setMutabaahStrengthening(computedMutabaah.suggestedStrengtheningAreas);
      setMutabaahCoaching(computedMutabaah.suggestedCoachingRecommendation);
    }
    setReasonPromptTarget(null);
    setReasonInput('');
  }, [selectedStudent?.id, existingReport?.id, existingReport?.versionNumber, semester]);

  // Load version & approval history when existing report changes
  useEffect(() => {
    let active = true;
    if (!existingReport) {
      setVersions([]);
      setApprovals([]);
      return;
    }
    setHistoryLoading(true);
    void listReportHistory(schoolId, existingReport.id)
      .then((res) => {
        if (!active) return;
        setVersions(res.versions);
        setApprovals(res.approvals);
      })
      .catch(() => {
        if (active) {
          setVersions([]);
          setApprovals([]);
        }
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [schoolId, existingReport?.id, existingReport?.versionNumber, existingReport?.status]);

  const classRecapRows: IntegratedReportPrintRow[] = useMemo(() => {
    return scopedStudents.map((stu) => {
      const saved = savedReportByStudent.get(stu.id);
      if (saved) {
        return {
          studentId: stu.id,
          studentName: stu.fullName,
          nis: stu.nis,
          nisn: stu.nisn,
          className: saved.className,
          grade: saved.grade,
          phase: saved.phase,
          academicFinalScore: saved.academicFinalScore,
          academicPredicateLabel: saved.academicPredicateLabel,
          mutabaahSklLabel: saved.mutabaahSklLabel,
          mutabaahDataSufficient: saved.mutabaahDataSufficient,
          status: saved.status,
          publishedAtIso: saved.publishedAtIso,
        };
      }
      const ac = buildAcademicSnapshot({
        student: stu,
        semester,
        gradebookFinalReport: gbByStudent.get(stu.id) || null,
        learningObjectives: tps,
        assessments,
        scores,
      });
      const mut = buildMutabaahReportSnapshot({
        student: stu,
        semester,
        indicators,
        records: mutRecords,
        homeReports,
        reflections,
        portfolioItems,
        sklAssessment: sklByStudent.get(stu.id) || null,
      });
      const cls = classMap.get(stu.currentClassId);
      return {
        studentId: stu.id,
        studentName: stu.fullName,
        nis: stu.nis,
        nisn: stu.nisn,
        className: cls?.name || `Kelas ${stu.currentGrade}`,
        grade: stu.currentGrade,
        phase: cls?.phase || 'B',
        academicFinalScore: ac.academicFinalScore,
        academicPredicateLabel: ac.academicPredicateLabel,
        mutabaahSklLabel: mut.mutabaahSklLabel,
        mutabaahDataSufficient: mut.mutabaahDataSufficient,
        status: 'belum_dibuat',
        publishedAtIso: '',
      };
    });
  }, [
    scopedStudents,
    savedReportByStudent,
    semester,
    gbByStudent,
    tps,
    assessments,
    scores,
    indicators,
    mutRecords,
    homeReports,
    reflections,
    portfolioItems,
    sklByStudent,
    classMap,
  ]);

  const statusCounts = useMemo(() => {
    const counts: Record<IntegratedReportStatus, number> = {
      belum_dibuat: 0,
      draf: 0,
      menunggu_pemeriksaan: 0,
      disetujui: 0,
      diterbitkan: 0,
      direvisi: 0,
    };
    for (const r of classRecapRows) counts[r.status] += 1;
    return counts;
  }, [classRecapRows]);

  const currentStatus: IntegratedReportStatus = existingReport?.status || 'belum_dibuat';
  const isPublishedLocked = currentStatus === 'diterbitkan';
  const isApprovedLocked = currentStatus === 'disetujui';
  const fieldsDisabled = saving || isPublishedLocked || isApprovedLocked;

  const actor = useMemo(
    () => ({
      uid: user?.uid || '',
      name: profile?.displayName || user?.displayName || 'Guru PAI',
      role: profile?.role || 'guru',
    }),
    [user, profile]
  );

  async function executeTransition(
    targetStatus: PersistedIntegratedReportStatus,
    action: ReportApprovalAction,
    reason: string
  ) {
    if (!selectedStudent || !selectedClass || !computedAcademic || !computedMutabaah) return;
    setSaving(true);
    try {
      await saveIntegratedReportWithAudit({
        schoolId,
        academicYearId,
        semester,
        classRoom: selectedClass,
        student: selectedStudent,
        existing: existingReport,
        publishedFamilyId: linkedFamily?.familyId || existingReport?.publishedFamilyId || '',
        academic: computedAcademic,
        mutabaah: computedMutabaah,
        academicDescriptionFinal: academicDesc,
        academicFollowUp,
        mutabaahDescriptionFinal: mutabaahDesc,
        mutabaahStrengtheningAreas: mutabaahStrengthening,
        mutabaahCoachingRecommendation: mutabaahCoaching,
        targetStatus,
        action,
        reason,
        actor,
      });
      showToast({
        type: 'success',
        title: `Status rapor: ${INTEGRATED_REPORT_STATUS_META[targetStatus].label}`,
        description: `${selectedStudent.fullName} berhasil disimpan dengan jejak versi & audit.`,
      });
      setReasonPromptTarget(null);
      setReasonInput('');
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan rapor',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncFamily() {
    if (!existingReport || !linkedFamily) return;
    setSaving(true);
    try {
      await syncPublishedReportFamilyLink({
        schoolId,
        report: existingReport,
        publishedFamilyId: linkedFamily.familyId,
        actor,
      });
      showToast({
        type: 'success',
        title: 'Akses keluarga diperbarui',
        description: `Rapor terbit kini ditautkan ke ${linkedFamily.familyCode}.`,
      });
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menautkan akun keluarga',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setSaving(false);
    }
  }

  if (!academicYearId) {
    return (
      <EmptyState
        icon={<ClipboardCheck className="h-5 w-5" />}
        title="Tahun ajaran belum dipilih"
        description="Pilih tahun ajaran aktif terlebih dahulu untuk mengelola rapor terpadu PAI."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Rapor &amp; Laporan Perkembangan PAI
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pemeriksaan, persetujuan, penerbitan, dan arsip rapor dengan pemisahan tegas antara{' '}
            <strong>Akademik</strong> dan <strong>Mutaba&apos;ah</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
          <button
            type="button"
            onClick={() => setPrintMode('class_recap')}
            disabled={classRecapRows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak Rekap Kelas (A4 Landscape)
          </button>
        </div>
      </div>

      {/* Filters */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label htmlFor="ir-year" className="block text-[11px] font-semibold text-slate-600 mb-1">
            Tahun Ajaran
          </label>
          <select
            id="ir-year"
            value={academicYearId}
            onChange={(e) => setViewYearId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
          >
            {academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name} {y.isActive ? '(Aktif)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="ir-sem" className="block text-[11px] font-semibold text-slate-600 mb-1">
            Semester
          </label>
          <select
            id="ir-sem"
            value={semester}
            onChange={(e) => setSemester(e.target.value as SemesterType)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
          >
            <option value="ganjil">Ganjil</option>
            <option value="genap">Genap</option>
          </select>
        </div>
        <div>
          <label htmlFor="ir-class" className="block text-[11px] font-semibold text-slate-600 mb-1">
            Kelas
          </label>
          <select
            id="ir-class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} (Fase {c.phase})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="ir-stu" className="block text-[11px] font-semibold text-slate-600 mb-1">
            Peserta Didik
          </label>
          <select
            id="ir-stu"
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
          >
            {scopedStudents.map((s) => {
              const st = savedReportByStudent.get(s.id)?.status || 'belum_dibuat';
              return (
                <option key={s.id} value={s.id}>
                  {s.fullName} — {INTEGRATED_REPORT_STATUS_META[st].shortLabel}
                </option>
              );
            })}
          </select>
        </div>
      </section>

      {/* Class status strip */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
        {(
          [
            'belum_dibuat',
            'draf',
            'menunggu_pemeriksaan',
            'disetujui',
            'diterbitkan',
            'direvisi',
          ] as IntegratedReportStatus[]
        ).map((st) => (
          <div
            key={st}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-center"
          >
            <p className="text-lg font-bold text-slate-900">{statusCounts[st]}</p>
            <p className="text-[11px] text-slate-500">
              {INTEGRATED_REPORT_STATUS_META[st].shortLabel}
            </p>
          </div>
        ))}
      </div>

      {loading ? (
        <LoadingState message="Memuat data akademik, Mutaba'ah, dan arsip rapor..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : !selectedStudent || !computedAcademic || !computedMutabaah ? (
        <EmptyState
          icon={<FileCheck2 className="h-5 w-5" />}
          title="Belum ada peserta didik di kelas ini"
          description="Tambahkan peserta didik atau pilih kelas lain untuk memeriksa rapor."
        />
      ) : (
        <div className="space-y-5">
          {/* Selected student banner */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  {selectedStudent.fullName}
                </h2>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${INTEGRATED_REPORT_STATUS_META[currentStatus].className}`}
                >
                  {INTEGRATED_REPORT_STATUS_META[currentStatus].label}
                </span>
                {existingReport && (
                  <span className="text-xs text-slate-500">v{existingReport.versionNumber}</span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                {selectedClass?.name} · Fase {selectedClass?.phase} · NIS {selectedStudent.nis || '-'} / NISN{' '}
                {selectedStudent.nisn || '-'} · Akun Keluarga:{' '}
                {linkedFamily ? `${linkedFamily.familyCode} (${linkedFamily.relationshipLabel})` : 'Belum ditautkan'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {existingReport &&
                linkedFamily &&
                existingReport.publishedFamilyId !== linkedFamily.familyId && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSyncFamily()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Tautkan ke {linkedFamily.familyCode}
                  </button>
                )}
              {existingReport && (
                <button
                  type="button"
                  onClick={() => setPrintMode('individual')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Cetak A4 Portrait
                </button>
              )}
            </div>
          </section>

          {/* STRICT SEPARATION: Side-by-side Academic vs Mutaba'ah */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* PANEL A: AKADEMIK PAI */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Bagian A · Laporan Akademik PAI
                  </h3>
                  <p className="text-xs text-slate-500">
                    {ACADEMIC_SOURCE_LABELS[computedAcademic.academicSource]}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-2xl font-bold text-slate-900">
                    {computedAcademic.academicFinalScore !== null
                      ? computedAcademic.academicFinalScore
                      : '-'}
                  </p>
                  <p className="text-[11px] font-semibold text-toska-700">
                    {computedAcademic.academicPredicateLabel}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-600">{computedAcademic.academicEvidenceSummary}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                  <p className="font-semibold text-emerald-900">
                    TP Dikuasai ({computedAcademic.academicMasteredTps.length})
                  </p>
                  {computedAcademic.academicMasteredTps.length > 0 ? (
                    <ul className="mt-1.5 list-disc pl-4 space-y-1 text-[11px] text-emerald-950">
                      {computedAcademic.academicMasteredTps.slice(0, 5).map((tp, i) => (
                        <li key={i}>{tp}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">Belum ada TP tuntas.</p>
                  )}
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                  <p className="font-semibold text-amber-900">
                    Perlu Penguatan ({computedAcademic.academicStrengtheningTps.length})
                  </p>
                  {computedAcademic.academicStrengtheningTps.length > 0 ? (
                    <ul className="mt-1.5 list-disc pl-4 space-y-1 text-[11px] text-amber-950">
                      {computedAcademic.academicStrengtheningTps.slice(0, 5).map((tp, i) => (
                        <li key={i}>{tp}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">Tidak ada TP remedial.</p>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="acad-desc" className="text-xs font-semibold text-slate-800">
                    Deskripsi Capaian Akademik (Dapat Diedit Guru)
                  </label>
                  <button
                    type="button"
                    disabled={fieldsDisabled}
                    onClick={() => {
                      setAcademicDesc(computedAcademic.suggestedDescription);
                      setAcademicFollowUp(computedAcademic.suggestedFollowUp);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-toska-700 hover:underline disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3" />
                    Buat Draf Otomatis
                  </button>
                </div>
                <textarea
                  id="acad-desc"
                  rows={4}
                  maxLength={2000}
                  disabled={fieldsDisabled}
                  value={academicDesc}
                  onChange={(e) => setAcademicDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs leading-relaxed text-slate-900 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="acad-fu" className="block text-xs font-semibold text-slate-800 mb-1">
                  Rekomendasi Tindak Lanjut Pembelajaran
                </label>
                <textarea
                  id="acad-fu"
                  rows={2}
                  maxLength={1000}
                  disabled={fieldsDisabled}
                  value={academicFollowUp}
                  onChange={(e) => setAcademicFollowUp(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                />
              </div>
            </section>

            {/* PANEL B: MUTABA'AH */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Bagian B · Laporan Mutaba&apos;ah (Pembiasaan)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Terpisah dari nilai akademik — tidak dikonversi menjadi angka rapor
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] uppercase text-slate-500">Kategori SKL</p>
                  <p className="text-sm font-bold text-slate-900">
                    {computedMutabaah.mutabaahSklLabel}
                  </p>
                </div>
              </div>

              {!computedMutabaah.mutabaahDataSufficient && computedMutabaah.mutabaahDataWarning && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                  <p>{computedMutabaah.mutabaahDataWarning}</p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 text-[11px]">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <p className="font-semibold text-slate-800">
                    1. Informasi Orang Tua ({computedMutabaah.mutabaahHomeCount} catatan ·{' '}
                    {computedMutabaah.mutabaahVerifiedReportCount} laporan terverifikasi)
                  </p>
                  <p className="mt-0.5 text-slate-600">{computedMutabaah.mutabaahHomeInfoText}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <p className="font-semibold text-slate-800">
                    2. Pengamatan Guru ({computedMutabaah.mutabaahSchoolCount} catatan)
                  </p>
                  <p className="mt-0.5 text-slate-600">{computedMutabaah.mutabaahSchoolObsText}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <p className="font-semibold text-slate-800">
                    3. Refleksi Peserta Didik ({computedMutabaah.mutabaahReflectionCount} catatan ·{' '}
                    {computedMutabaah.mutabaahPortfolioCount} bukti portofolio)
                  </p>
                  <p className="mt-0.5 text-slate-600">{computedMutabaah.mutabaahReflectionText}</p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="mut-desc" className="text-xs font-semibold text-slate-800">
                    Deskripsi Perkembangan Mutaba&apos;ah (Dapat Diedit Guru)
                  </label>
                  <button
                    type="button"
                    disabled={fieldsDisabled}
                    onClick={() => {
                      setMutabaahDesc(computedMutabaah.suggestedDescription);
                      setMutabaahStrengthening(computedMutabaah.suggestedStrengtheningAreas);
                      setMutabaahCoaching(computedMutabaah.suggestedCoachingRecommendation);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-toska-700 hover:underline disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3" />
                    Buat Draf Otomatis
                  </button>
                </div>
                <textarea
                  id="mut-desc"
                  rows={4}
                  maxLength={2000}
                  disabled={fieldsDisabled}
                  value={mutabaahDesc}
                  onChange={(e) => setMutabaahDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs leading-relaxed text-slate-900 disabled:bg-slate-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="mut-str" className="block text-xs font-semibold text-slate-800 mb-1">
                    Hal yang Perlu Diperkuat
                  </label>
                  <textarea
                    id="mut-str"
                    rows={2}
                    maxLength={800}
                    disabled={fieldsDisabled}
                    value={mutabaahStrengthening}
                    onChange={(e) => setMutabaahStrengthening(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label htmlFor="mut-coach" className="block text-xs font-semibold text-slate-800 mb-1">
                    Rekomendasi Pembinaan
                  </label>
                  <textarea
                    id="mut-coach"
                    rows={2}
                    maxLength={1000}
                    disabled={fieldsDisabled}
                    value={mutabaahCoaching}
                    onChange={(e) => setMutabaahCoaching(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Workflow Action Bar */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {(currentStatus === 'belum_dibuat' ||
                currentStatus === 'draf' ||
                currentStatus === 'menunggu_pemeriksaan' ||
                currentStatus === 'direvisi') && (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void executeTransition(
                        'draf',
                        existingReport ? 'simpan_draf' : 'buat_draf',
                        'Menyimpan draf laporan terpadu'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    Simpan Draf
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void executeTransition(
                        'menunggu_pemeriksaan',
                        'kirim_pemeriksaan',
                        'Mengirim laporan untuk pemeriksaan guru'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60"
                  >
                    <ClipboardCheck className="h-4 w-4" />
                    Kirim Pemeriksaan
                  </button>
                  {existingReport && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void executeTransition(
                          'disetujui',
                          'setujui',
                          'Guru memeriksa dan menyetujui rapor'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Setujui Rapor
                    </button>
                  )}
                </>
              )}

              {currentStatus === 'disetujui' && (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void executeTransition(
                        'diterbitkan',
                        'terbitkan',
                        'Menerbitkan rapor ke arsip & Portal Keluarga'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    Terbitkan Rapor
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      setReasonPromptTarget({
                        status: 'direvisi',
                        action: 'batalkan_persetujuan',
                        title: 'Batalkan Persetujuan Rapor',
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Batalkan Persetujuan
                  </button>
                </>
              )}

              {currentStatus === 'diterbitkan' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    setReasonPromptTarget({
                      status: 'direvisi',
                      action: 'minta_revisi',
                      title: 'Buat Revisi Rapor Terbit (Versi Baru)',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <RotateCcw className="h-4 w-4" />
                  Revisi Rapor Terbit (v{(existingReport?.versionNumber || 1) + 1})
                </button>
              )}
            </div>

            {reasonPromptTarget && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                <p className="text-xs font-bold text-amber-950">{reasonPromptTarget.title}</p>
                <p className="text-[11px] text-amber-900">
                  Versi sebelumnya tetap tersimpan permanen di arsip riwayat rapor. Tuliskan alasan perubahan:
                </p>
                <input
                  type="text"
                  maxLength={300}
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder="Contoh: Koreksi redaksi deskripsi capaian TP 4.2"
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving || reasonInput.trim().length < 3}
                    onClick={() =>
                      void executeTransition(
                        reasonPromptTarget.status,
                        reasonPromptTarget.action,
                        reasonInput
                      )
                    }
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    Konfirmasi Perubahan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReasonPromptTarget(null);
                      setReasonInput('');
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Version & Audit History */}
          {existingReport && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-slate-500" />
                <h3 className="text-sm font-bold text-slate-900">
                  Arsip Versi &amp; Riwayat Persetujuan
                </h3>
              </div>
              {historyLoading ? (
                <p className="text-xs text-slate-500">Memuat riwayat versi...</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-2">
                    <p className="font-semibold text-slate-700">Versi Tersimpan ({versions.length})</p>
                    {versions.length === 0 ? (
                      <p className="text-slate-500">Belum ada snapshot versi.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {versions.slice(0, 6).map((v) => (
                          <div key={v.id} className="p-2.5">
                            <div className="flex items-center justify-between font-semibold text-slate-900">
                              <span>
                                v{v.versionNumber} ·{' '}
                                {INTEGRATED_REPORT_STATUS_META[v.statusAtVersion].shortLabel}
                              </span>
                              <span className="text-[11px] font-normal text-slate-500">
                                Akademik: {v.academicFinalScore ?? '-'} · SKL: {v.mutabaahSklCategory}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-600">{v.changeReason}</p>
                            <p className="mt-0.5 text-[10px] text-slate-400">Oleh {v.actorName}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <p className="font-semibold text-slate-700">Log Persetujuan ({approvals.length})</p>
                    {approvals.length === 0 ? (
                      <p className="text-slate-500">Belum ada log persetujuan.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {approvals.slice(0, 8).map((a) => (
                          <div key={a.id} className="p-2.5">
                            <p className="font-semibold text-slate-900">
                              {a.action.replace(/_/g, ' ')} →{' '}
                              {INTEGRATED_REPORT_STATUS_META[a.toStatus].shortLabel} (v{a.versionNumber})
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-600">{a.reason}</p>
                            <p className="mt-0.5 text-[10px] text-slate-400">
                              Oleh {a.actorName} ({a.actorRole})
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
              {existingReport.publishedAtIso && (
                <p className="text-[11px] text-toska-700">
                  Diterbitkan pada {formatIndonesianDate(existingReport.publishedAtIso.slice(0, 10))} oleh{' '}
                  {existingReport.publishedByName}.
                </p>
              )}
            </section>
          )}
        </div>
      )}

      {/* Print Modal */}
      {printMode === 'individual' && existingReport && (
        <IntegratedReportPrintView
          mode="individual"
          school={school}
          academicYearName={activeYearObj?.name || academicYearId}
          report={existingReport}
          onClose={() => setPrintMode(null)}
        />
      )}
      {printMode === 'class_recap' && (
        <IntegratedReportPrintView
          mode="class_recap"
          school={school}
          academicYearName={activeYearObj?.name || academicYearId}
          semester={semester}
          classNameLabel={classes.find((c) => c.id === classFilter)?.name || 'Semua Kelas'}
          rows={classRecapRows}
          onClose={() => setPrintMode(null)}
        />
      )}
    </div>
  );
}
