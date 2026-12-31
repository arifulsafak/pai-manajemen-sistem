import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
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
import {
  PageHeader,
  StatusLabel,
  SurfaceCard,
  type StatusTone,
} from '../../components/ui';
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
import {
  listTahfidzRecords,
  listTahfidzTargets,
} from '../../repositories/tahfidzRepository';
import { listFamilyLinks } from '../../repositories/familyRepository';
import { recordAuditLog } from '../../repositories/auditLogRepository';
import {
  listIntegratedReports,
  listReportHistory,
  publishApprovedIntegratedReport,
  saveIntegratedReportWithAudit,
  syncPublishedReportFamilyLink,
} from '../../repositories/integratedReportRepository';
import {
  ACADEMIC_SOURCE_LABELS,
  INTEGRATED_REPORT_STATUS_META,
  buildAcademicSnapshot,
  buildMutabaahReportSnapshot,
  buildTahfidzReportSnapshot,
  extractLockedReportSnapshots,
  getReportCompletenessWarnings,
} from '../../utils/integratedReportUtils';
import { canEditGradebookRecords } from '../../utils/attitudeDisciplineUtils';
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
  TahfidzRecord,
  TahfidzTarget,
} from '../../types';

const STATUS_TONE_MAP: Record<IntegratedReportStatus, StatusTone> = {
  belum_dibuat: 'neutral',
  draf: 'neutral',
  menunggu_pemeriksaan: 'info',
  disetujui: 'success',
  diterbitkan: 'success',
  direvisi: 'warning',
};

const AUDIT_WORTHY_ACTIONS: ReportApprovalAction[] = [
  'setujui',
  'terbitkan',
  'batalkan_persetujuan',
  'minta_revisi',
];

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
  const [tahfidzLoadError, setTahfidzLoadError] = useState(false);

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
  const [tahfidzRecords, setTahfidzRecords] = useState<TahfidzRecord[]>([]);
  const [tahfidzTargets, setTahfidzTargets] = useState<TahfidzTarget[]>([]);
  const [familyLinks, setFamilyLinks] = useState<FamilyLink[]>([]);
  const [savedReports, setSavedReports] = useState<IntegratedReport[]>([]);

  // Editable teacher fields for selected student
  const [academicDesc, setAcademicDesc] = useState('');
  const [academicFollowUp, setAcademicFollowUp] = useState('');
  const [mutabaahDesc, setMutabaahDesc] = useState('');
  const [mutabaahStrengthening, setMutabaahStrengthening] = useState('');
  const [mutabaahCoaching, setMutabaahCoaching] = useState('');
  const [tahfidzNotes, setTahfidzNotes] = useState('');
  const [tahfidzRec, setTahfidzRec] = useState('');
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
    setTahfidzLoadError(false);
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

      // Resilient Tahfidz loading so report review still opens if Tahfidz query fails temporarily
      const [thfRecRes, thfTargetRes] = await Promise.allSettled([
        listTahfidzRecords(schoolId, academicYearId),
        listTahfidzTargets(schoolId, academicYearId),
      ]);

      if (thfRecRes.status === 'fulfilled') {
        setTahfidzRecords(thfRecRes.value);
      } else {
        setTahfidzRecords([]);
        setTahfidzLoadError(true);
      }
      if (thfTargetRes.status === 'fulfilled') {
        setTahfidzTargets(thfTargetRes.value);
      } else {
        setTahfidzTargets([]);
        setTahfidzLoadError(true);
      }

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

  const computedTahfidz = useMemo(() => {
    if (!selectedStudent) return null;
    return buildTahfidzReportSnapshot({
      student: selectedStudent,
      semester,
      records: tahfidzRecords,
      targets: tahfidzTargets,
    });
  }, [selectedStudent, semester, tahfidzRecords, tahfidzTargets]);

  const completenessWarnings = useMemo(() => {
    if (!computedAcademic || !computedMutabaah || !computedTahfidz) return [];
    return getReportCompletenessWarnings({
      academic: computedAcademic,
      mutabaah: computedMutabaah,
      tahfidz: computedTahfidz,
      tahfidzLoadError,
    });
  }, [computedAcademic, computedMutabaah, computedTahfidz, tahfidzLoadError]);

  // Populate editor fields when switching student / report
  useEffect(() => {
    if (!selectedStudent || !computedAcademic || !computedMutabaah || !computedTahfidz) return;
    if (existingReport) {
      const locked =
        existingReport.status === 'disetujui' || existingReport.status === 'diterbitkan';
      setAcademicDesc(
        existingReport.academicDescriptionFinal || existingReport.academicDescriptionDraft
      );
      setAcademicFollowUp(
        locked ? existingReport.academicFollowUp || '' : existingReport.academicFollowUp || computedAcademic.suggestedFollowUp
      );
      setMutabaahDesc(
        existingReport.mutabaahDescriptionFinal || existingReport.mutabaahDescriptionDraft
      );
      setMutabaahStrengthening(
        locked
          ? existingReport.mutabaahStrengtheningAreas || ''
          : existingReport.mutabaahStrengtheningAreas || computedMutabaah.suggestedStrengtheningAreas
      );
      setMutabaahCoaching(
        locked
          ? existingReport.mutabaahCoachingRecommendation || ''
          : existingReport.mutabaahCoachingRecommendation ||
              computedMutabaah.suggestedCoachingRecommendation
      );
      setTahfidzNotes(
        locked
          ? existingReport.tahfidzNotesFinal ?? existingReport.tahfidzNotesDraft ?? ''
          : existingReport.tahfidzNotesFinal ??
              existingReport.tahfidzNotesDraft ??
              computedTahfidz.suggestedNotes
      );
      setTahfidzRec(
        locked
          ? existingReport.tahfidzRecommendation ?? ''
          : existingReport.tahfidzRecommendation ?? computedTahfidz.suggestedRecommendation
      );
    } else {
      setAcademicDesc(computedAcademic.suggestedDescription);
      setAcademicFollowUp(computedAcademic.suggestedFollowUp);
      setMutabaahDesc(computedMutabaah.suggestedDescription);
      setMutabaahStrengthening(computedMutabaah.suggestedStrengtheningAreas);
      setMutabaahCoaching(computedMutabaah.suggestedCoachingRecommendation);
      setTahfidzNotes(computedTahfidz.suggestedNotes);
      setTahfidzRec(computedTahfidz.suggestedRecommendation);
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
          tahfidzVerifiedVerseCount: saved.tahfidzVerifiedVerseCount,
          tahfidzCompletedSurahCount: saved.tahfidzCompletedSurahCount,
          tahfidzDataAvailable: saved.tahfidzDataAvailable,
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
      const thf = buildTahfidzReportSnapshot({
        student: stu,
        semester,
        records: tahfidzRecords,
        targets: tahfidzTargets,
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
        tahfidzVerifiedVerseCount: thf.tahfidzVerifiedVerseCount,
        tahfidzCompletedSurahCount: thf.tahfidzCompletedSurahCount,
        tahfidzDataAvailable: thf.tahfidzDataAvailable,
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
    tahfidzRecords,
    tahfidzTargets,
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

  const canManageReports = useMemo(
    () =>
      canEditGradebookRecords({
        email: user?.email,
        role: profile?.role,
        isActive: profile?.isActive,
        userSchoolId: profile?.schoolId,
        targetSchoolId: schoolId,
      }),
    [user?.email, profile?.role, profile?.isActive, profile?.schoolId, schoolId]
  );

  const currentStatus: IntegratedReportStatus = existingReport?.status || 'belum_dibuat';
  const isPublishedLocked = currentStatus === 'diterbitkan';
  const isApprovedLocked = currentStatus === 'disetujui';
  const isSnapshotLocked = isPublishedLocked || isApprovedLocked;
  const fieldsDisabled = saving || isSnapshotLocked || !canManageReports;

  // Stage 5.1: When locked (disetujui/diterbitkan), ALL THREE sections (A, B, C) display
  // strictly the frozen snapshot from existingReport so UI never drifts with live sources.
  const lockedSnapshots = useMemo(() => {
    if (!isSnapshotLocked || !existingReport) return null;
    return extractLockedReportSnapshots(existingReport);
  }, [isSnapshotLocked, existingReport]);

  const displayAcademicData = useMemo(() => {
    if (lockedSnapshots) return lockedSnapshots.academic;
    if (!computedAcademic) return null;
    return {
      academicSource: computedAcademic.academicSource,
      academicFinalScore: computedAcademic.academicFinalScore,
      academicPredicateCode: computedAcademic.academicPredicateCode,
      academicPredicateLabel: computedAcademic.academicPredicateLabel,
      academicKktpThreshold: computedAcademic.academicKktpThreshold,
      academicMasteredTps: computedAcademic.academicMasteredTps,
      academicStrengtheningTps: computedAcademic.academicStrengtheningTps,
      academicEvidenceSummary: computedAcademic.academicEvidenceSummary,
      isFrozen: false,
    };
  }, [lockedSnapshots, computedAcademic]);

  const displayMutabaahData = useMemo(() => {
    if (lockedSnapshots) return lockedSnapshots.mutabaah;
    if (!computedMutabaah) return null;
    return {
      mutabaahDataSufficient: computedMutabaah.mutabaahDataSufficient,
      mutabaahDataWarning: computedMutabaah.mutabaahDataWarning,
      mutabaahSklCategory: computedMutabaah.mutabaahSklCategory,
      mutabaahSklLabel: computedMutabaah.mutabaahSklLabel,
      mutabaahHomeCount: computedMutabaah.mutabaahHomeCount,
      mutabaahSchoolCount: computedMutabaah.mutabaahSchoolCount,
      mutabaahReflectionCount: computedMutabaah.mutabaahReflectionCount,
      mutabaahVerifiedReportCount: computedMutabaah.mutabaahVerifiedReportCount,
      mutabaahPortfolioCount: computedMutabaah.mutabaahPortfolioCount,
      mutabaahHomeInfoText: computedMutabaah.mutabaahHomeInfoText,
      mutabaahSchoolObsText: computedMutabaah.mutabaahSchoolObsText,
      mutabaahReflectionText: computedMutabaah.mutabaahReflectionText,
      isFrozen: false,
    };
  }, [lockedSnapshots, computedMutabaah]);

  const displayTahfidzData = useMemo(() => {
    if (lockedSnapshots) return lockedSnapshots.tahfidz;
    if (!computedTahfidz) return null;
    return {
      hasSnapshot: true,
      available: computedTahfidz.tahfidzDataAvailable,
      verifiedVerses: computedTahfidz.tahfidzVerifiedVerseCount,
      completedSurahCount: computedTahfidz.tahfidzCompletedSurahCount,
      completedSurahLabels: computedTahfidz.tahfidzCompletedSurahLabels,
      newSetoranCount: computedTahfidz.tahfidzNewSetoranCount,
      murajaahCount: computedTahfidz.tahfidzMurajaahCount,
      repeatCount: computedTahfidz.tahfidzRepeatCount,
      targetVerseCount: computedTahfidz.tahfidzTargetVerseCount,
      targetCoveredCount: computedTahfidz.tahfidzTargetCoveredCount,
      averageScore: computedTahfidz.tahfidzAverageScore,
      qualitySummary: computedTahfidz.tahfidzQualitySummary,
      isFrozen: false,
    };
  }, [lockedSnapshots, computedTahfidz]);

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
    if (!canManageReports) {
      showToast({
        type: 'error',
        title: 'Akses ditolak',
        description:
          'Hanya Guru PAI aktif pada sekolah ini (atau Admin Utama) yang dapat mengubah atau menerbitkan rapor.',
      });
      return;
    }
    if (!selectedStudent || !selectedClass || !computedAcademic || !computedMutabaah || !computedTahfidz) {
      return;
    }
    setSaving(true);
    try {
      // Stage 5.1: Publishing an approved report strictly preserves its frozen snapshot
      // and updates ONLY publishing metadata (never passing live computed snapshots).
      const result =
        currentStatus === 'disetujui' && targetStatus === 'diterbitkan'
          ? await publishApprovedIntegratedReport({
              schoolId,
              report: existingReport,
              reason,
              actor,
            })
          : await saveIntegratedReportWithAudit({
              schoolId,
              academicYearId,
              semester,
              classRoom: selectedClass,
              student: selectedStudent,
              existing: existingReport,
              publishedFamilyId: linkedFamily?.familyId || existingReport?.publishedFamilyId || '',
              academic: computedAcademic,
              mutabaah: computedMutabaah,
              tahfidz: tahfidzLoadError ? undefined : computedTahfidz,
              academicDescriptionFinal: academicDesc,
              academicFollowUp,
              mutabaahDescriptionFinal: mutabaahDesc,
              mutabaahStrengtheningAreas: mutabaahStrengthening,
              mutabaahCoachingRecommendation: mutabaahCoaching,
              tahfidzNotesFinal: tahfidzLoadError ? undefined : tahfidzNotes,
              tahfidzRecommendation: tahfidzLoadError ? undefined : tahfidzRec,
              targetStatus,
              action,
              reason,
              actor,
            });

      if (AUDIT_WORTHY_ACTIONS.includes(action)) {
        await recordAuditLog({
          schoolId,
          academicYearId,
          actorUid: actor.uid,
          actorName: actor.name,
          actorRole: actor.role,
          action: `report_${action}`,
          entityType: 'integratedReport',
          entityId: result.reportId,
          summary: `${selectedStudent.fullName} (${semester}): ${INTEGRATED_REPORT_STATUS_META[targetStatus].label} v${result.versionNumber}. ${reason}`.slice(0, 300),
        });
      }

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
    if (!canManageReports) {
      showToast({
        type: 'error',
        title: 'Akses ditolak',
        description:
          'Hanya Guru PAI aktif pada sekolah ini (atau Admin Utama) yang dapat menautkan akses keluarga pada rapor.',
      });
      return;
    }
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
      <PageHeader
        breadcrumb={[{ label: 'Laporan' }, { label: 'Rapor Terpadu PAI' }]}
        title="Rapor & Laporan Perkembangan Peserta Didik"
        description="Pemeriksaan, persetujuan, penerbitan, dan arsip rapor dengan pemisahan tegas antara Akademik PAI, Mutaba'ah, dan Tahfidz."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-brand-50 hover:border-brand-300 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={() => setPrintMode('class_recap')}
              disabled={classRecapRows.length === 0}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700 transition-colors disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Rekap Kelas (A4 Landscape)
            </button>
          </div>
        }
      />

      {/* Filters */}
      <SurfaceCard padding="md">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="ir-year" className="block text-xs font-semibold text-ink-muted mb-1">
              Tahun Ajaran
            </label>
            <select
              id="ir-year"
              value={academicYearId}
              onChange={(e) => setViewYearId(e.target.value)}
              className="w-full rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            >
              {academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name} {y.isActive ? '(Aktif)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ir-sem" className="block text-xs font-semibold text-ink-muted mb-1">
              Semester
            </label>
            <select
              id="ir-sem"
              value={semester}
              onChange={(e) => setSemester(e.target.value as SemesterType)}
              className="w-full rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            >
              <option value="ganjil">Ganjil</option>
              <option value="genap">Genap</option>
            </select>
          </div>
          <div>
            <label htmlFor="ir-class" className="block text-xs font-semibold text-ink-muted mb-1">
              Kelas
            </label>
            <select
              id="ir-class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Fase {c.phase})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ir-stu" className="block text-xs font-semibold text-ink-muted mb-1">
              Peserta Didik
            </label>
            <select
              id="ir-stu"
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="w-full rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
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
        </div>
      </SurfaceCard>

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
            className="rounded-[var(--fig-radius-lg)] border border-line bg-surface px-3 py-2.5 text-center shadow-[var(--fig-shadow-xs)]"
          >
            <p className="font-mono text-lg font-bold tabular-nums text-ink">
              {statusCounts[st]}
            </p>
            <p className="text-[11px] font-medium text-ink-muted">
              {INTEGRATED_REPORT_STATUS_META[st].shortLabel}
            </p>
          </div>
        ))}
      </div>

      {loading ? (
        <LoadingState message="Memuat data akademik, Mutaba'ah, Tahfidz, dan arsip rapor..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : !selectedStudent || !computedAcademic || !computedMutabaah || !computedTahfidz || !displayAcademicData || !displayMutabaahData || !displayTahfidzData ? (
        <EmptyState
          icon={<FileCheck2 className="h-5 w-5" />}
          title="Belum ada peserta didik di kelas ini"
          description="Tambahkan peserta didik atau pilih kelas lain untuk memeriksa rapor."
        />
      ) : (
        <div className="space-y-5">
          {!canManageReports && (
            <div className="flex items-start gap-2.5 rounded-[var(--fig-radius-lg)] border border-sky-200 bg-islamic-blue p-3.5 text-xs text-sky-950">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-sky-700" aria-hidden="true" />
              <p>
                <strong className="font-semibold">Mode Baca Saja:</strong> Akun ini dapat meninjau dan mencetak rapor, namun hanya Guru PAI aktif pada sekolah ini (atau Admin Utama) yang berwenang membuat, mengubah, menyetujui, menerbitkan, atau merevisi rapor.
              </p>
            </div>
          )}

          {/* Selected student banner */}
          <SurfaceCard padding="md">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-bold text-ink">
                    {selectedStudent.fullName}
                  </h2>
                  <StatusLabel tone={STATUS_TONE_MAP[currentStatus]}>
                    {INTEGRATED_REPORT_STATUS_META[currentStatus].label}
                  </StatusLabel>
                  {existingReport && (
                    <span className="font-mono text-xs font-semibold tabular-nums text-ink-muted">
                      v{existingReport.versionNumber}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-ink-muted tabular-nums">
                  {selectedClass?.name} · Fase {selectedClass?.phase} · NIS {selectedStudent.nis || '-'} / NISN{' '}
                  {selectedStudent.nisn || '-'} · Akun Keluarga:{' '}
                  {linkedFamily
                    ? `${linkedFamily.familyCode} (${linkedFamily.relationshipLabel})`
                    : 'Belum ditautkan'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canManageReports &&
                  existingReport &&
                  linkedFamily &&
                  existingReport.publishedFamilyId !== linkedFamily.familyId && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSyncFamily()}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] border border-sky-200 bg-islamic-blue px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 transition-colors"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      Tautkan ke {linkedFamily.familyCode}
                    </button>
                  )}
                {existingReport && (
                  <button
                    type="button"
                    onClick={() => setPrintMode('individual')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-brand-50 hover:border-brand-300 transition-colors"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Pratinjau / Cetak A4
                  </button>
                )}
              </div>
            </div>

            {/* Completeness warnings (only shown while editable draft/review) */}
            {completenessWarnings.length > 0 && !isSnapshotLocked && (
              <div className="mt-3 rounded-[var(--fig-radius-md)] border border-amber-200 bg-islamic-cream p-3 space-y-1">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                  Catatan Kelengkapan Data Semester Ini
                </p>
                <ul className="list-disc pl-5 space-y-0.5 text-xs text-amber-950">
                  {completenessWarnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </SurfaceCard>

          {/* THREE STRICTLY SEPARATED REPORT PILLARS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* BAGIAN A: AKADEMIK PAI */}
            <SurfaceCard padding="md" className="space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm font-bold text-ink">
                      Bagian A · Laporan Akademik PAI
                    </h3>
                    {displayAcademicData.isFrozen && (
                      <StatusLabel tone="info">Snapshot Terkunci</StatusLabel>
                    )}
                  </div>
                  <p className="text-xs text-ink-muted">
                    {ACADEMIC_SOURCE_LABELS[displayAcademicData.academicSource]}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-2xl font-bold tabular-nums text-ink">
                    {displayAcademicData.academicFinalScore !== null
                      ? displayAcademicData.academicFinalScore
                      : '-'}
                  </p>
                  <p className="text-[11px] font-semibold text-brand-700">
                    {displayAcademicData.academicPredicateLabel}
                  </p>
                </div>
              </div>

              <p className="text-xs text-ink-muted">{displayAcademicData.academicEvidenceSummary}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-[var(--fig-radius-md)] border border-brand-200 bg-brand-50/55 p-3">
                  <p className="font-semibold text-brand-900">
                    TP Dikuasai ({displayAcademicData.academicMasteredTps.length})
                  </p>
                  {displayAcademicData.academicMasteredTps.length > 0 ? (
                    <ul className="mt-1.5 list-disc pl-4 space-y-1 text-[11px] text-ink">
                      {displayAcademicData.academicMasteredTps.slice(0, 5).map((tp, i) => (
                        <li key={i}>{tp}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[11px] text-ink-muted">Belum ada TP tuntas.</p>
                  )}
                </div>
                <div className="rounded-[var(--fig-radius-md)] border border-amber-200 bg-islamic-cream p-3">
                  <p className="font-semibold text-amber-900">
                    Perlu Penguatan ({displayAcademicData.academicStrengtheningTps.length})
                  </p>
                  {displayAcademicData.academicStrengtheningTps.length > 0 ? (
                    <ul className="mt-1.5 list-disc pl-4 space-y-1 text-[11px] text-amber-950">
                      {displayAcademicData.academicStrengtheningTps.slice(0, 5).map((tp, i) => (
                        <li key={i}>{tp}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[11px] text-ink-muted">Tidak ada TP remedial.</p>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="acad-desc" className="text-xs font-semibold text-ink">
                    Deskripsi Capaian Akademik (Dapat Diedit Guru)
                  </label>
                  <button
                    type="button"
                    disabled={fieldsDisabled}
                    onClick={() => {
                      setAcademicDesc(computedAcademic.suggestedDescription);
                      setAcademicFollowUp(computedAcademic.suggestedFollowUp);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline disabled:opacity-50"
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
                  className="w-full rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-2 text-xs leading-relaxed text-ink disabled:bg-surface-muted focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>

              <div>
                <label htmlFor="acad-fu" className="block text-xs font-semibold text-ink mb-1">
                  Rekomendasi Tindak Lanjut Pembelajaran
                </label>
                <textarea
                  id="acad-fu"
                  rows={2}
                  maxLength={1000}
                  disabled={fieldsDisabled}
                  value={academicFollowUp}
                  onChange={(e) => setAcademicFollowUp(e.target.value)}
                  className="w-full rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-2 text-xs text-ink disabled:bg-surface-muted focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
            </SurfaceCard>

            {/* BAGIAN B: MUTABA'AH */}
            <SurfaceCard padding="md" className="space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm font-bold text-ink">
                      Bagian B · Laporan Mutaba&apos;ah (Pembiasaan)
                    </h3>
                    {displayMutabaahData.isFrozen && (
                      <StatusLabel tone="info">Snapshot Terkunci</StatusLabel>
                    )}
                  </div>
                  <p className="text-xs text-ink-muted">
                    Terpisah dari nilai akademik — tidak dikonversi menjadi angka rapor
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                    Kategori SKL
                  </p>
                  <p className="text-sm font-bold text-ink">
                    {displayMutabaahData.mutabaahSklLabel}
                  </p>
                </div>
              </div>

              {!displayMutabaahData.mutabaahDataSufficient && displayMutabaahData.mutabaahDataWarning && (
                <div className="flex items-start gap-2 rounded-[var(--fig-radius-md)] border border-amber-200 bg-islamic-cream p-3 text-xs text-amber-950">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                  <p>{displayMutabaahData.mutabaahDataWarning}</p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 text-[11px]">
                <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted p-2.5">
                  <p className="font-semibold text-ink">
                    1. Informasi Orang Tua ({displayMutabaahData.mutabaahHomeCount} catatan ·{' '}
                    {displayMutabaahData.mutabaahVerifiedReportCount} laporan terverifikasi)
                  </p>
                  <p className="mt-0.5 text-ink-muted">{displayMutabaahData.mutabaahHomeInfoText}</p>
                </div>
                <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted p-2.5">
                  <p className="font-semibold text-ink">
                    2. Pengamatan Guru ({displayMutabaahData.mutabaahSchoolCount} catatan)
                  </p>
                  <p className="mt-0.5 text-ink-muted">{displayMutabaahData.mutabaahSchoolObsText}</p>
                </div>
                <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted p-2.5">
                  <p className="font-semibold text-ink">
                    3. Refleksi Peserta Didik ({displayMutabaahData.mutabaahReflectionCount} catatan ·{' '}
                    {displayMutabaahData.mutabaahPortfolioCount} bukti portofolio)
                  </p>
                  <p className="mt-0.5 text-ink-muted">{displayMutabaahData.mutabaahReflectionText}</p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="mut-desc" className="text-xs font-semibold text-ink">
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
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline disabled:opacity-50"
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
                  className="w-full rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-2 text-xs leading-relaxed text-ink disabled:bg-surface-muted focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="mut-str" className="block text-xs font-semibold text-ink mb-1">
                    Hal yang Perlu Diperkuat
                  </label>
                  <textarea
                    id="mut-str"
                    rows={2}
                    maxLength={800}
                    disabled={fieldsDisabled}
                    value={mutabaahStrengthening}
                    onChange={(e) => setMutabaahStrengthening(e.target.value)}
                    className="w-full rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-2 text-xs text-ink disabled:bg-surface-muted focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  />
                </div>
                <div>
                  <label htmlFor="mut-coach" className="block text-xs font-semibold text-ink mb-1">
                    Rekomendasi Pembinaan Rumah
                  </label>
                  <textarea
                    id="mut-coach"
                    rows={2}
                    maxLength={1000}
                    disabled={fieldsDisabled}
                    value={mutabaahCoaching}
                    onChange={(e) => setMutabaahCoaching(e.target.value)}
                    className="w-full rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-2 text-xs text-ink disabled:bg-surface-muted focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  />
                </div>
              </div>
            </SurfaceCard>
          </div>

          {/* BAGIAN C: LAPORAN TAHFIDZ */}
          <SurfaceCard padding="md" className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
              <div className="flex items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--fig-radius-md)] bg-brand-100 text-brand-700">
                  <BookOpen className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-ink">
                    Bagian C · Laporan Tahfidz (Hafalan Al-Qur&apos;an)
                  </h3>
                  <p className="text-xs text-ink-muted">
                    Hanya menghitung ayat terverifikasi lulus — setoran hafalan baru dipisahkan dari murajaah &amp; nilai akademik
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {displayTahfidzData.isFrozen ? (
                  displayTahfidzData.hasSnapshot ? (
                    <StatusLabel tone="info">Snapshot Terkunci</StatusLabel>
                  ) : (
                    <StatusLabel tone="neutral">Belum Termasuk Snapshot Lama</StatusLabel>
                  )
                ) : (
                  <StatusLabel tone={displayTahfidzData.available ? 'success' : 'neutral'}>
                    {displayTahfidzData.available ? 'Data Tersedia' : 'Belum Ada Setoran'}
                  </StatusLabel>
                )}
              </div>
            </div>

            {tahfidzLoadError && !displayTahfidzData.isFrozen && (
              <div className="flex items-start gap-2 rounded-[var(--fig-radius-md)] border border-amber-200 bg-islamic-cream p-3 text-xs text-amber-950">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                <p>
                  Data setoran Tahfidz gagal dimuat sementara. Bagian A dan B tetap dapat diperiksa, namun snapshot Tahfidz tidak akan ditimpa sebelum data berhasil dimuat ulang.
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <div className="rounded-[var(--fig-radius-md)] border border-brand-200 bg-brand-50/55 p-3">
                <p className="text-[11px] font-medium text-ink-muted">Ayat Terverifikasi</p>
                <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-brand-800">
                  {displayTahfidzData.verifiedVerses}
                </p>
              </div>
              <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted p-3">
                <p className="text-[11px] font-medium text-ink-muted">Surah Tuntas</p>
                <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-ink">
                  {displayTahfidzData.completedSurahCount}
                </p>
              </div>
              <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted p-3">
                <p className="text-[11px] font-medium text-ink-muted">Setoran Baru</p>
                <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-ink">
                  {displayTahfidzData.newSetoranCount}
                </p>
              </div>
              <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted p-3">
                <p className="text-[11px] font-medium text-ink-muted">Murajaah</p>
                <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-ink">
                  {displayTahfidzData.murajaahCount}
                </p>
              </div>
              <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted p-3">
                <p className="text-[11px] font-medium text-ink-muted">Perlu Ulang</p>
                <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-amber-800">
                  {displayTahfidzData.repeatCount}
                </p>
              </div>
              <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted p-3">
                <p className="text-[11px] font-medium text-ink-muted">Capaian Target</p>
                <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-ink">
                  {displayTahfidzData.targetVerseCount > 0
                    ? `${displayTahfidzData.targetCoveredCount}/${displayTahfidzData.targetVerseCount}`
                    : '-'}
                </p>
              </div>
            </div>

            {displayTahfidzData.completedSurahLabels.length > 0 && (
              <p className="text-xs text-ink">
                <strong className="font-semibold">Surah Tuntas Terverifikasi:</strong>{' '}
                {displayTahfidzData.completedSurahLabels.join(', ')}
              </p>
            )}

            <div className="rounded-[var(--fig-radius-md)] border border-line bg-surface-muted p-3 text-xs text-ink-muted">
              <strong className="text-ink">Ringkasan Kualitas Bacaan:</strong>{' '}
              {displayTahfidzData.qualitySummary || 'Belum tersedia catatan kualitas bacaan.'}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="thf-notes" className="text-xs font-semibold text-ink">
                    Catatan Perkembangan Tahfidz (Dapat Diedit Guru)
                  </label>
                  <button
                    type="button"
                    disabled={fieldsDisabled || tahfidzLoadError}
                    onClick={() => {
                      setTahfidzNotes(computedTahfidz.suggestedNotes);
                      setTahfidzRec(computedTahfidz.suggestedRecommendation);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3" />
                    Buat Draf Otomatis
                  </button>
                </div>
                <textarea
                  id="thf-notes"
                  rows={3}
                  maxLength={1500}
                  disabled={fieldsDisabled || tahfidzLoadError}
                  value={tahfidzNotes}
                  onChange={(e) => setTahfidzNotes(e.target.value)}
                  className="w-full rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-2 text-xs leading-relaxed text-ink disabled:bg-surface-muted focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
              <div>
                <label htmlFor="thf-rec" className="block text-xs font-semibold text-ink mb-1.5">
                  Rekomendasi Pendampingan Tahfidz Berikutnya
                </label>
                <textarea
                  id="thf-rec"
                  rows={3}
                  maxLength={1000}
                  disabled={fieldsDisabled || tahfidzLoadError}
                  value={tahfidzRec}
                  onChange={(e) => setTahfidzRec(e.target.value)}
                  className="w-full rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-2 text-xs leading-relaxed text-ink disabled:bg-surface-muted focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
            </div>
          </SurfaceCard>

          {/* Workflow Action Bar (hidden for read-only secondary admin) */}
          {canManageReports && (
          <SurfaceCard padding="md" className="space-y-3">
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
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-brand-50 hover:border-brand-300 transition-colors disabled:opacity-60"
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
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] border border-sky-200 bg-islamic-blue px-3.5 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100 transition-colors disabled:opacity-60"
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
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700 transition-colors disabled:opacity-60"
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
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 transition-colors disabled:opacity-60"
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
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] border border-amber-300 bg-islamic-cream px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors"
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
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] border border-amber-300 bg-islamic-cream px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors"
                >
                  <RotateCcw className="h-4 w-4" />
                  Revisi Rapor Terbit (v{(existingReport?.versionNumber || 1) + 1})
                </button>
              )}
            </div>

            {reasonPromptTarget && (
              <div className="rounded-[var(--fig-radius-md)] border border-amber-200 bg-islamic-cream p-3.5 space-y-2.5">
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
                  className="w-full rounded-[var(--fig-radius-md)] border border-amber-300 bg-surface px-3 py-2 text-xs text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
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
                    className="rounded-[var(--fig-radius-md)] bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    Konfirmasi Perubahan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReasonPromptTarget(null);
                      setReasonInput('');
                    }}
                    className="rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-muted"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </SurfaceCard>
          )}

          {/* Version & Audit History */}
          {existingReport && (
            <SurfaceCard padding="md" className="space-y-3">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-brand-700" aria-hidden="true" />
                <h3 className="font-display text-sm font-bold text-ink">
                  Arsip Versi &amp; Riwayat Persetujuan
                </h3>
              </div>
              {historyLoading ? (
                <p className="text-xs text-ink-muted">Memuat riwayat versi...</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-2">
                    <p className="font-semibold text-ink">Versi Tersimpan ({versions.length})</p>
                    {versions.length === 0 ? (
                      <p className="text-ink-muted">Belum ada snapshot versi.</p>
                    ) : (
                      <div className="divide-y divide-line rounded-[var(--fig-radius-md)] border border-line bg-surface">
                        {versions.slice(0, 6).map((v) => (
                          <div key={v.id} className="p-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-1 font-semibold text-ink">
                              <span>
                                v{v.versionNumber} ·{' '}
                                {INTEGRATED_REPORT_STATUS_META[v.statusAtVersion].shortLabel}
                              </span>
                              <span className="font-mono text-[11px] font-normal tabular-nums text-ink-muted">
                                Akd: {v.academicFinalScore ?? '-'} · SKL: {v.mutabaahSklCategory}
                                {typeof v.tahfidzVerifiedVerseCount === 'number'
                                  ? ` · Thf: ${v.tahfidzVerifiedVerseCount} ay`
                                  : ''}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-ink-muted">{v.changeReason}</p>
                            <p className="mt-0.5 text-[10px] text-ink-muted">Oleh {v.actorName}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <p className="font-semibold text-ink">Log Persetujuan ({approvals.length})</p>
                    {approvals.length === 0 ? (
                      <p className="text-ink-muted">Belum ada log persetujuan.</p>
                    ) : (
                      <div className="divide-y divide-line rounded-[var(--fig-radius-md)] border border-line bg-surface">
                        {approvals.slice(0, 8).map((a) => (
                          <div key={a.id} className="p-2.5">
                            <p className="font-semibold text-ink">
                              {a.action.replace(/_/g, ' ')} →{' '}
                              {INTEGRATED_REPORT_STATUS_META[a.toStatus].shortLabel} (v{a.versionNumber})
                            </p>
                            <p className="mt-0.5 text-[11px] text-ink-muted">{a.reason}</p>
                            <p className="mt-0.5 text-[10px] text-ink-muted">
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
                <p className="text-[11px] font-medium text-brand-700">
                  Diterbitkan pada {formatIndonesianDate(existingReport.publishedAtIso.slice(0, 10))} oleh{' '}
                  {existingReport.publishedByName}.
                </p>
              )}
            </SurfaceCard>
          )}
        </div>
      )}

      {/* Print Modals */}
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
