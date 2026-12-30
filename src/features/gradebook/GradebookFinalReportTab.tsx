import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calculator,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  History,
  Lock,
  LockOpen,
  Plus,
  RefreshCw,
  Scale,
  ShieldAlert,
  Sliders,
  Trash2,
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import { useToast } from '../../context/ToastContext';
import { computeStudentSummativeSummary } from '../../utils/summativeGradeUtils';
import { buildIntegratedAttitudeDisciplineRecap } from '../../utils/attitudeDisciplineUtils';
import { buildIntegratedTahfidzHabituationRecap } from '../../utils/tahfidzHabituationUtils';
import {
  COMPONENT_LABELS,
  COMPONENT_SHORT_LABELS,
  DEFAULT_WEIGHT_PRESET,
  GRADEBOOK_COMPONENTS,
  WEIGHT_PRESETS,
  buildFinalReportEngineRows,
  computeStage5OverviewStats,
  extractWeightValues,
  formatWeightSummary,
  resolveActiveWeightConfig,
  simulateWeightComparison,
  validateWeightConfig,
  type FinalReportEngineRow,
  type WeightConfigValues,
} from '../../utils/finalReportUtils';
import { exportFinalReportsToExcel } from '../../utils/assessmentExcel';
import {
  deleteGradebookExemption,
  finalizeStudentReport,
  reopenFinalReport,
  saveFinalReportDraftOrApproval,
  saveGradebookExemption,
  saveGradebookWeightConfig,
} from '../../repositories/finalReportRepository';
import type {
  Assessment,
  AttendanceSession,
  AttitudeObservation,
  ClassRoom,
  DisciplineRecord,
  ExemptionStatus,
  GradebookChangeLog,
  GradebookComponentKey,
  GradebookExemption,
  GradebookFinalReport,
  GradebookWeightConfig,
  HabituationRecord,
  OfflineQueueItem,
  Score,
  SemesterType,
  Student,
  TahfidzRecord,
  TahfidzTarget,
  UserRole,
} from '../../types';

type SubTab =
  | 'recap'
  | 'weights'
  | 'simulate'
  | 'exemptions'
  | 'approval'
  | 'history';

interface GradebookFinalReportTabProps {
  schoolId: string;
  academicYearId: string;
  academicYearName: string;
  semester: SemesterType;
  classes: ClassRoom[];
  students: Student[];
  assessments: Assessment[];
  scores: Score[];
  attitudeObservations: AttitudeObservation[];
  attendanceSessions: AttendanceSession[];
  disciplineRecords: DisciplineRecord[];
  tahfidzRecords: TahfidzRecord[];
  tahfidzTargets: TahfidzTarget[];
  habituationRecords: HabituationRecord[];
  syncItems: OfflineQueueItem[];
  weightConfigs: GradebookWeightConfig[];
  exemptions: GradebookExemption[];
  finalReports: GradebookFinalReport[];
  changeLogs: GradebookChangeLog[];
  canEdit: boolean;
  isBootstrappedAdmin: boolean;
  isOnline: boolean;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  onRefresh: () => Promise<void>;
}

function formatDateTimeId(val: unknown): string {
  if (!val) return '-';
  let date: Date | null = null;
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    if (!Number.isNaN(ms)) date = new Date(ms);
  } else if (val instanceof Date) {
    date = val;
  } else if (typeof val === 'object' && val !== null && 'toDate' in val) {
    const fn = (val as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') date = fn();
  } else if (typeof val === 'object' && val !== null && 'seconds' in val) {
    const sec = (val as { seconds?: number }).seconds;
    if (typeof sec === 'number') date = new Date(sec * 1000);
  }
  if (!date) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function statusBadge(status: FinalReportEngineRow['status']) {
  switch (status) {
    case 'finalized':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
          <Lock className="h-3 w-3" /> Final
        </span>
      );
    case 'approved':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
          <CheckCircle2 className="h-3 w-3" /> Disetujui Guru
        </span>
      );
    case 'draft':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
          Draf Tersimpan
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
          Belum Disimpan
        </span>
      );
  }
}

function ScoreCell({ value }: { value: number | null }) {
  if (value === null) {
    return (
      <span
        className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500"
        title="Belum Tersedia Data (tidak dihitung nol)"
      >
        BTD
      </span>
    );
  }
  return <span className="font-medium text-slate-800">{Math.round(value * 10) / 10}</span>;
}

export function GradebookFinalReportTab({
  schoolId,
  academicYearId,
  academicYearName,
  semester,
  classes,
  students,
  assessments,
  scores,
  attitudeObservations,
  attendanceSessions,
  disciplineRecords,
  tahfidzRecords,
  tahfidzTargets,
  habituationRecords,
  syncItems,
  weightConfigs,
  exemptions,
  finalReports,
  changeLogs,
  canEdit,
  isBootstrappedAdmin,
  isOnline,
  actorUid,
  actorName,
  actorRole,
  onRefresh,
}: GradebookFinalReportTabProps) {
  const { showToast } = useToast();

  const [subTab, setSubTab] = useState<SubTab>('recap');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);

  // Active configuration resolution
  const activeResolved = useMemo(
    () => resolveActiveWeightConfig(weightConfigs, academicYearId, semester, selectedClassId),
    [weightConfigs, academicYearId, semester, selectedClassId]
  );

  // Weight config form state
  const [weightForm, setWeightForm] = useState<WeightConfigValues>(() =>
    extractWeightValues(activeResolved.values)
  );
  const [weightScope, setWeightScope] = useState<'semester' | 'class'>('semester');
  const [weightReason, setWeightReason] = useState('');

  // Keep simulation draft independent (never mutates Firestore directly)
  const [simWeights, setSimWeights] = useState<WeightConfigValues>(() => ({
    ...extractWeightValues(DEFAULT_WEIGHT_PRESET),
    presetLabel: 'Simulasi Alternatif',
  }));

  // Detail modal
  const [detailRow, setDetailRow] = useState<FinalReportEngineRow | null>(null);

  // Exemption form modal
  const [exemptionModalOpen, setExemptionModalOpen] = useState(false);
  const [exStudentId, setExStudentId] = useState('');
  const [exComponent, setExComponent] = useState<GradebookComponentKey>('tahfidz');
  const [exReason, setExReason] = useState('');
  const [exStatus, setExStatus] = useState<ExemptionStatus>('approved');

  // Approval modal state
  const [approvalRow, setApprovalRow] = useState<FinalReportEngineRow | null>(null);
  const [approvalDesc, setApprovalDesc] = useState('');
  const [approvalNote, setApprovalNote] = useState('');
  const [approvalReason, setApprovalReason] = useState('');
  const [approvalChecked, setApprovalChecked] = useState(false);

  // Reopen modal (Bootstrapped Admin only)
  const [reopenTarget, setReopenTarget] = useState<GradebookFinalReport | null>(null);
  const [reopenReasonText, setReopenReasonText] = useState('');

  // Sync form when user switches class/semester tab explicitly
  const loadActiveIntoForm = () => {
    setWeightForm(extractWeightValues(activeResolved.values));
    setWeightScope(selectedClassId && activeResolved.scope === 'class' ? 'class' : 'semester');
    setWeightReason('');
  };

  // Class map
  const classMap = useMemo(() => {
    const map = new Map<string, { name: string }>();
    for (const c of classes) {
      map.set(c.id, { name: c.name });
    }
    return map;
  }, [classes]);

  // Scoped Stage 2/3/4 computations reusing existing pure engines (NO duplication)
  const stage2Result = useMemo(
    () =>
      computeStudentSummativeSummary(students, assessments, scores, {
        classId: selectedClassId || undefined,
        semester,
      }),
    [students, assessments, scores, selectedClassId, semester]
  );

  const stage3Rows = useMemo(
    () =>
      buildIntegratedAttitudeDisciplineRecap({
        students: students.filter((s) => s.isActive && (!selectedClassId || s.currentClassId === selectedClassId)),
        attitudeObservations,
        attendanceSessions,
        disciplineRecords,
        period: semester,
        classId: selectedClassId || undefined,
      }),
    [students, attitudeObservations, attendanceSessions, disciplineRecords, selectedClassId, semester]
  );

  const stage4Rows = useMemo(
    () =>
      buildIntegratedTahfidzHabituationRecap({
        students,
        classes,
        tahfidzRecords,
        tahfidzTargets,
        habituationRecords,
        syncItems,
        academicYearId,
        periodScope: semester,
        classIdFilter: selectedClassId || undefined,
      }),
    [students, classes, tahfidzRecords, tahfidzTargets, habituationRecords, syncItems, academicYearId, semester, selectedClassId]
  );

  const semesterExemptions = useMemo(
    () => exemptions.filter((e) => e.semester === semester),
    [exemptions, semester]
  );

  const semesterFinalReports = useMemo(
    () => finalReports.filter((r) => r.semester === semester),
    [finalReports, semester]
  );

  const semesterLogs = useMemo(
    () =>
      changeLogs.filter(
        (l) =>
          l.semester === semester &&
          (!selectedClassId || !l.classId || l.classId === selectedClassId)
      ),
    [changeLogs, semester, selectedClassId]
  );

  // Build integrated Stage 5 engine rows
  const engineRows = useMemo(
    () =>
      buildFinalReportEngineRows({
        students,
        classMap,
        stage2Rows: stage2Result.rows,
        stage3Rows,
        stage4Rows,
        weights: activeResolved.values,
        configVersion: activeResolved.version,
        exemptions: semesterExemptions,
        savedReports: semesterFinalReports,
        classId: selectedClassId || undefined,
      }),
    [
      students,
      classMap,
      stage2Result.rows,
      stage3Rows,
      stage4Rows,
      activeResolved,
      semesterExemptions,
      semesterFinalReports,
      selectedClassId,
    ]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return engineRows;
    return engineRows.filter(
      (r) =>
        r.student.fullName.toLowerCase().includes(q) ||
        (r.student.nis || '').toLowerCase().includes(q) ||
        (r.student.nisn || '').toLowerCase().includes(q) ||
        r.className.toLowerCase().includes(q)
    );
  }, [engineRows, searchQuery]);

  const stats = useMemo(
    () => computeStage5OverviewStats(engineRows, activeResolved.values.kktpThreshold),
    [engineRows, activeResolved.values.kktpThreshold]
  );

  const weightValidation = useMemo(() => validateWeightConfig(weightForm), [weightForm]);
  const simValidation = useMemo(() => validateWeightConfig(simWeights), [simWeights]);

  const simulation = useMemo(
    () =>
      simulateWeightComparison({
        rows: engineRows,
        simulatedWeights: simWeights,
      }),
    [engineRows, simWeights]
  );

  const selectedClassName = selectedClassId
    ? classMap.get(selectedClassId)?.name || 'Kelas'
    : 'Semua Kelas';

  const scopedActiveStudents = useMemo(
    () =>
      students
        .filter((s) => s.isActive && (!selectedClassId || s.currentClassId === selectedClassId))
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [students, selectedClassId]
  );

  const openApprovalModal = (row: FinalReportEngineRow) => {
    setApprovalRow(row);
    setApprovalDesc(
      row.savedReport?.descriptionApproved?.trim()
        ? row.savedReport.descriptionApproved
        : row.suggestedDescription
    );
    setApprovalNote(row.savedReport?.teacherNote || '');
    setApprovalReason('');
    setApprovalChecked(false);
  };

  const handleSaveWeightConfig = async () => {
    if (!canEdit || !isOnline || !weightValidation.valid) return;
    setSaving(true);
    try {
      const targetClassId = weightScope === 'class' ? selectedClassId : '';
      await saveGradebookWeightConfig({
        schoolId,
        academicYearId,
        semester,
        classId: targetClassId,
        values: weightForm,
        changeReason: weightReason || 'Pembaruan bobot nilai akhir rapor PAI',
        actorUid,
        actorName,
        actorRole,
      });
      setWeightReason('');
      await onRefresh();
      showToast({
        type: 'success',
        title: 'Konfigurasi bobot tersimpan',
        description: `${weightForm.presetLabel} berhasil diterapkan untuk ${targetClassId ? selectedClassName : 'semua kelas (default semester)'}.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan konfigurasi',
        description: err instanceof Error ? err.message : 'Terjadi kendala saat menyimpan bobot.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateExemption = async () => {
    if (!canEdit || !isOnline) return;
    const targetStu = students.find((s) => s.id === exStudentId);
    if (!targetStu) {
      showToast({ type: 'error', title: 'Pilih peserta didik terlebih dahulu' });
      return;
    }
    if (exReason.trim().length < 3) {
      showToast({ type: 'error', title: 'Alasan pengecualian minimal 3 karakter' });
      return;
    }
    setSaving(true);
    try {
      await saveGradebookExemption({
        schoolId,
        academicYearId,
        semester,
        classId: targetStu.currentClassId,
        studentId: targetStu.id,
        studentName: targetStu.fullName,
        component: exComponent,
        reason: exReason,
        status: exStatus,
        isActive: exStatus === 'approved',
        actorUid,
        actorName,
        actorRole,
      });
      setExemptionModalOpen(false);
      setExReason('');
      await onRefresh();
      showToast({
        type: 'success',
        title: 'Pengecualian tersimpan',
        description: `${COMPONENT_LABELS[exComponent]} untuk ${targetStu.fullName} telah dicatat.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan pengecualian',
        description: err instanceof Error ? err.message : 'Terjadi kendala saat menyimpan.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleExemption = async (ex: GradebookExemption) => {
    if (!canEdit || !isOnline) return;
    setSaving(true);
    try {
      await saveGradebookExemption({
        schoolId,
        academicYearId,
        semester,
        classId: ex.classId,
        studentId: ex.studentId,
        studentName: ex.studentName,
        component: ex.component,
        reason: ex.reason,
        status: ex.isActive ? ex.status : 'approved',
        isActive: !ex.isActive,
        actorUid,
        actorName,
        actorRole,
      });
      await onRefresh();
      showToast({
        type: 'success',
        title: ex.isActive ? 'Pengecualian dinonaktifkan' : 'Pengecualian diaktifkan',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal memperbarui pengecualian',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExemption = async (ex: GradebookExemption) => {
    if (!canEdit || !isOnline) return;
    setSaving(true);
    try {
      await deleteGradebookExemption({
        schoolId,
        exemption: ex,
        actorUid,
        actorName,
        actorRole,
      });
      await onRefresh();
      showToast({ type: 'success', title: 'Pengecualian dihapus' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus pengecualian',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReport = async (targetStatus: 'draft' | 'approved') => {
    if (!approvalRow || !canEdit || !isOnline) return;
    if (targetStatus === 'approved' && !approvalChecked) {
      showToast({
        type: 'error',
        title: 'Centang konfirmasi guru terlebih dahulu',
        description: 'Pastikan angka akhir dan deskripsi rinci sudah diperiksa.',
      });
      return;
    }
    if (targetStatus === 'approved' && approvalDesc.trim().length < 10) {
      showToast({
        type: 'error',
        title: 'Deskripsi terlalu singkat',
        description: 'Deskripsi rapor wajib minimal 10 karakter sebelum disetujui.',
      });
      return;
    }
    setSaving(true);
    try {
      await saveFinalReportDraftOrApproval({
        schoolId,
        academicYearId,
        semester,
        row: approvalRow,
        configVersion: activeResolved.version,
        weightSummary: formatWeightSummary(activeResolved.values),
        descriptionText: approvalDesc,
        teacherNote: approvalNote,
        targetStatus,
        reason: approvalReason,
        actorUid,
        actorName,
        actorRole,
      });
      setApprovalRow(null);
      await onRefresh();
      showToast({
        type: 'success',
        title: targetStatus === 'approved' ? 'Nilai & deskripsi disetujui' : 'Draf rapor tersimpan',
        description: approvalRow.student.fullName,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan rapor',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleFinalizeSingle = async (row: FinalReportEngineRow) => {
    if (!row.savedReport || !canEdit || !isOnline) return;
    setSaving(true);
    try {
      await finalizeStudentReport({
        schoolId,
        report: row.savedReport,
        actorUid,
        actorName,
        actorRole,
      });
      await onRefresh();
      showToast({
        type: 'success',
        title: 'Rapor difinalisasi & dikunci',
        description: `${row.student.fullName} — nilai akhir ${row.savedReport.finalScore}.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal memfinalisasi',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleBulkFinalizeReady = async () => {
    const readyRows = engineRows.filter((r) => r.isReadyForFinalize && r.savedReport);
    if (readyRows.length === 0 || !canEdit || !isOnline) return;
    setSaving(true);
    let done = 0;
    try {
      for (const r of readyRows) {
        if (r.savedReport) {
          await finalizeStudentReport({
            schoolId,
            report: r.savedReport,
            actorUid,
            actorName,
            actorRole,
          });
          done += 1;
        }
      }
      await onRefresh();
      showToast({
        type: 'success',
        title: `${done} rapor berhasil difinalisasi`,
        description: 'Semua rapor yang sudah disetujui guru kini terkunci.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Finalisasi massal berhenti sebagian',
        description: err instanceof Error ? err.message : `${done} rapor selesai.`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReopenFinal = async () => {
    if (!reopenTarget || !isBootstrappedAdmin || !isOnline) return;
    if (reopenReasonText.trim().length < 3) {
      showToast({
        type: 'error',
        title: 'Alasan pembukaan kembali minimal 3 karakter',
      });
      return;
    }
    setSaving(true);
    try {
      await reopenFinalReport({
        schoolId,
        report: reopenTarget,
        reopenReason: reopenReasonText,
        actorUid,
        actorName,
        actorRole,
      });
      setReopenTarget(null);
      setReopenReasonText('');
      await onRefresh();
      showToast({
        type: 'success',
        title: 'Rapor final dibuka kembali',
        description: `${reopenTarget.studentName} dikembalikan ke status Draf untuk revisi.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal membuka kembali rapor',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    try {
      exportFinalReportsToExcel({
        rows: engineRows,
        weights: activeResolved.values,
        configVersion: activeResolved.version,
        exemptions: semesterExemptions,
        changeLogs: semesterLogs,
        yearName: academicYearName,
        semester,
        classLabel: selectedClassName,
      });
      showToast({
        type: 'success',
        title: 'Ekspor Excel berhasil',
        description: '3 sheet: NilaiAkhirRapor, RincianPembobotan, PengecualianDanRiwayat.',
      });
    } catch {
      showToast({ type: 'error', title: 'Gagal mengekspor Excel' });
    }
  };

  const subTabs: Array<{ id: SubTab; label: string; icon: typeof Calculator }> = [
    { id: 'recap', label: 'Rekap & Rumus', icon: Calculator },
    { id: 'weights', label: 'Konfigurasi Bobot', icon: Sliders },
    { id: 'simulate', label: 'Simulasi Bobot', icon: Scale },
    { id: 'exemptions', label: `Pengecualian (${semesterExemptions.length})`, icon: ShieldAlert },
    { id: 'approval', label: `Persetujuan & Final (${stats.finalizedCount}/${stats.totalStudents})`, icon: FileCheck2 },
    { id: 'history', label: `Riwayat (${semesterLogs.length})`, icon: History },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50 via-white to-emerald-50/70 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                <Award className="h-3.5 w-3.5" /> Tahap 5
              </span>
              <span className="text-xs font-semibold text-teal-800">
                {activeResolved.values.presetLabel} • v{activeResolved.version}
              </span>
              <span className="text-xs text-slate-500">
                ({activeResolved.scope === 'class' ? 'Khusus Kelas' : activeResolved.scope === 'semester_default' ? 'Default Semester' : 'Preset Bawaan'})
              </span>
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900">
              Mesin Pengolahan Nilai Rapor PAI
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Integrasi Akademik Sumatif, Sikap, Kedisiplinan, Tahfidz, dan Pembiasaan.
              Bobot aktif: <span className="font-semibold text-slate-800">{formatWeightSummary(activeResolved.values)}</span>.
              Data belum tersedia (BTD) tidak pernah diubah menjadi nol.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter kelas"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            >
              <option value="">Semua Kelas</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 bg-white px-3.5 py-2 text-sm font-semibold text-teal-800 transition hover:bg-teal-50"
            >
              <Download className="h-4 w-4" /> Ekspor Excel
            </button>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              aria-label="Muat ulang data tahap 5"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Offline / RBAC Alerts */}
      {!isOnline && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>Mode offline: perhitungan dan simulasi tetap berjalan lokal, namun penyimpanan bobot, pengecualian, persetujuan, dan finalisasi memerlukan koneksi internet.</span>
        </div>
      )}
      {!canEdit && (
        <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <span>Mode hanya baca. Hanya Guru PAI aktif sekolah ini (atau Admin Utama) yang dapat mengubah bobot, pengecualian, dan menyetujui/memfinalisasi rapor.</span>
        </div>
      )}
      {stats.unsyncedTahfidzStudentsCount > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Perhatian: terdapat <strong>{stats.unsyncedTahfidzStudentsCount}</strong> peserta didik yang masih memiliki setoran tahfidz dalam antrean sinkronisasi lokal. Sinkronkan terlebih dahulu sebelum finalisasi rapor agar data tahfidz lengkap.
          </span>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Rata-rata Nilai Akhir</p>
          <p className="mt-1 text-2xl font-bold text-teal-800">
            {stats.averageFinalScore !== null ? stats.averageFinalScore : 'BTD'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            KKTP {activeResolved.values.kktpThreshold} • {stats.belowKktpCount} di bawah KKTP
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Terhitung / Total</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {stats.computedCount} / {stats.totalStudents}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.btdAllCount} BTD penuh • {stats.blockedIncompleteCount} tertahan wajib
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Normalisasi Aktif</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{stats.renormalizedCount}</p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.completeFiveCount} lengkap 5/5 komponen
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Pengecualian Aktif</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{stats.exemptedStudentsCount}</p>
          <p className="mt-1 text-xs text-slate-500">Siswa dengan pengecualian disetujui</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Status Finalisasi</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{stats.finalizedCount}</p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.approvedCount} disetujui • {stats.draftCount} draf
          </p>
        </div>
      </div>

      {/* Sub-tab Navigation */}
      <div className="flex gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-1.5">
        {subTabs.map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSubTab(item.id);
                if (item.id === 'weights') {
                  loadActiveIntoForm();
                }
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                active
                  ? 'bg-teal-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ==================== SUB-TAB: RECAP ==================== */}
      {subTab === 'recap' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, NIS, atau NISN peserta didik..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-800 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20 sm:max-w-sm"
            />
            <p className="text-xs text-slate-500">
              Kebijakan:{' '}
              <span className="font-semibold text-slate-700">
                {activeResolved.values.normalizationPolicy === 'renormalize_available'
                  ? 'Normalisasi proporsional komponen tersedia'
                  : 'Wajib lengkap (tertahan bila ada BTD non-pengecualian)'}
              </span>
              {' • '}
              Pembulatan:{' '}
              <span className="font-semibold text-slate-700">
                {activeResolved.values.roundingMode === 'nearest_int'
                  ? 'Bilangan bulat'
                  : '1 desimal'}
              </span>
            </p>
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Peserta Didik</th>
                  <th className="px-3 py-3 text-center">Akd ({activeResolved.values.academicWeight}%)</th>
                  <th className="px-3 py-3 text-center">Skp ({activeResolved.values.attitudeWeight}%)</th>
                  <th className="px-3 py-3 text-center">Dsp ({activeResolved.values.disciplineWeight}%)</th>
                  <th className="px-3 py-3 text-center">Thf ({activeResolved.values.tahfidzWeight}%)</th>
                  <th className="px-3 py-3 text-center">Pmb ({activeResolved.values.habituationWeight}%)</th>
                  <th className="px-3 py-3 text-center">Nilai Akhir</th>
                  <th className="px-3 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                      Tidak ada peserta didik yang sesuai filter saat ini.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => (
                    <tr key={row.student.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{row.student.fullName}</div>
                        <div className="text-xs text-slate-500">
                          {row.className} • NIS {row.student.nis || '-'}
                          {row.activeExemptions.length > 0 && (
                            <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              {row.activeExemptions.length} Pengecualian
                            </span>
                          )}
                          {row.hasUnsyncedTahfidz && (
                            <span className="ml-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                              Tahfidz Offline
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center"><ScoreCell value={row.components.academic.score} /></td>
                      <td className="px-3 py-3 text-center"><ScoreCell value={row.components.attitude.score} /></td>
                      <td className="px-3 py-3 text-center"><ScoreCell value={row.components.discipline.score} /></td>
                      <td className="px-3 py-3 text-center"><ScoreCell value={row.components.tahfidz.score} /></td>
                      <td className="px-3 py-3 text-center"><ScoreCell value={row.components.habituation.score} /></td>
                      <td className="px-3 py-3 text-center">
                        {row.calc.finalScore !== null ? (
                          <div>
                            <span className="text-base font-bold text-teal-800">
                              {row.calc.finalScore}
                            </span>
                            <span className="ml-1.5 rounded bg-teal-50 px-1.5 py-0.5 text-xs font-bold text-teal-700">
                              {row.calc.predicateCode}
                            </span>
                            {row.calc.wasRenormalized && (
                              <div className="text-[10px] font-medium text-amber-700">
                                Normalisasi {row.calc.totalWeightUsed}%→100%
                              </div>
                            )}
                          </div>
                        ) : row.calc.blockedIncomplete ? (
                          <span className="rounded bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
                            Tertahan (Kurang Data)
                          </span>
                        ) : (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                            BTD
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">{statusBadge(row.status)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailRow(row)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" /> Rumus
                          </button>
                          {canEdit && row.status !== 'finalized' && (
                            <button
                              type="button"
                              onClick={() => openApprovalModal(row)}
                              className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                            >
                              Tinjau
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 lg:hidden">
            {filteredRows.map((row) => (
              <div key={row.student.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">{row.student.fullName}</p>
                    <p className="text-xs text-slate-500">{row.className} • NIS {row.student.nis || '-'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-bold text-teal-800">
                      {row.calc.finalScore !== null ? row.calc.finalScore : 'BTD'}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-500">
                      {row.calc.predicateLabel}
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-5 gap-1.5 rounded-xl bg-slate-50 p-2 text-center text-[11px]">
                  {GRADEBOOK_COMPONENTS.map((key) => (
                    <div key={key}>
                      <div className="text-slate-500">{COMPONENT_SHORT_LABELS[key].slice(0, 3)}</div>
                      <div className="mt-0.5"><ScoreCell value={row.components[key].score} /></div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  {statusBadge(row.status)}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailRow(row)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      Lihat Rumus
                    </button>
                    {canEdit && row.status !== 'finalized' && (
                      <button
                        type="button"
                        onClick={() => openApprovalModal(row)}
                        className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Tinjau
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB: WEIGHTS CONFIG ==================== */}
      {subTab === 'weights' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-base font-bold text-slate-900">Preset Cepat</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {WEIGHT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setWeightForm({
                        presetLabel: preset.label,
                        academicWeight: preset.academicWeight,
                        attitudeWeight: preset.attitudeWeight,
                        disciplineWeight: preset.disciplineWeight,
                        tahfidzWeight: preset.tahfidzWeight,
                        habituationWeight: preset.habituationWeight,
                        tahfidzQualityShare: preset.tahfidzQualityShare,
                        attitudeSpiritualShare: preset.attitudeSpiritualShare,
                        normalizationPolicy: preset.normalizationPolicy,
                        roundingMode: preset.roundingMode,
                        kktpThreshold: preset.kktpThreshold,
                      })
                    }
                    className="rounded-xl border border-slate-200 p-3 text-left transition hover:border-teal-500 hover:bg-teal-50/40"
                  >
                    <p className="text-xs font-bold text-teal-800">{preset.label}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                      {preset.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">Atur Bobot 5 Komponen</h3>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    weightValidation.total === 100
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  Total: {weightValidation.total}% / 100%
                </span>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Nama Konfigurasi Bobot
                  </label>
                  <input
                    type="text"
                    value={weightForm.presetLabel}
                    onChange={(e) => setWeightForm({ ...weightForm, presetLabel: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>

                {(
                  [
                    ['academicWeight', 'Akademik Sumatif (%)'],
                    ['attitudeWeight', 'Sikap KI-1 & KI-2 (%)'],
                    ['disciplineWeight', 'Kedisiplinan (%)'],
                    ['tahfidzWeight', 'Tahfidz Al-Qur\'an (%)'],
                    ['habituationWeight', 'Pembiasaan (%)'],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field}>
                    <label className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>{label}</span>
                      <span className="font-bold text-teal-800">{weightForm[field]}%</span>
                    </label>
                    <div className="mt-1.5 flex items-center gap-3">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={weightForm[field]}
                        onChange={(e) =>
                          setWeightForm({ ...weightForm, [field]: Number(e.target.value) })
                        }
                        className="w-full accent-teal-700"
                        aria-label={label}
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={weightForm[field]}
                        onChange={(e) =>
                          setWeightForm({
                            ...weightForm,
                            [field]: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))),
                          })
                        }
                        className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-center text-sm font-semibold"
                        aria-label={`Nilai ${label}`}
                      />
                    </div>
                  </div>
                ))}

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Batas KKTP (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={weightForm.kktpThreshold}
                    onChange={(e) =>
                      setWeightForm({
                        ...weightForm,
                        kktpThreshold: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))),
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Sub-bobot Tahfidz: Kualitas {weightForm.tahfidzQualityShare}% / Target {100 - weightForm.tahfidzQualityShare}%
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={weightForm.tahfidzQualityShare}
                    onChange={(e) =>
                      setWeightForm({ ...weightForm, tahfidzQualityShare: Number(e.target.value) })
                    }
                    className="mt-2 w-full accent-teal-700"
                    aria-label="Sub-bobot kualitas tahfidz"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Sub-bobot Sikap: KI-1 {weightForm.attitudeSpiritualShare}% / KI-2 {100 - weightForm.attitudeSpiritualShare}%
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={weightForm.attitudeSpiritualShare}
                    onChange={(e) =>
                      setWeightForm({ ...weightForm, attitudeSpiritualShare: Number(e.target.value) })
                    }
                    className="mt-2 w-full accent-teal-700"
                    aria-label="Sub-bobot KI-1 sikap spiritual"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Kebijakan Data Belum Tersedia (BTD)
                  </label>
                  <select
                    value={weightForm.normalizationPolicy}
                    onChange={(e) =>
                      setWeightForm({
                        ...weightForm,
                        normalizationPolicy: e.target.value as WeightConfigValues['normalizationPolicy'],
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="renormalize_available">
                      Normalisasi proporsional dari komponen tersedia
                    </option>
                    <option value="require_complete">
                      Wajib lengkap (tahan nilai akhir bila ada BTD)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Mode Pembulatan Nilai Akhir
                  </label>
                  <select
                    value={weightForm.roundingMode}
                    onChange={(e) =>
                      setWeightForm({
                        ...weightForm,
                        roundingMode: e.target.value as WeightConfigValues['roundingMode'],
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="nearest_int">Bilangan bulat terdekat (contoh: 85)</option>
                    <option value="one_decimal">Satu angka desimal (contoh: 84,6)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Berlaku Untuk
                  </label>
                  <select
                    value={weightScope}
                    onChange={(e) => setWeightScope(e.target.value as 'semester' | 'class')}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="semester">Default Semester {semester} (Semua Kelas)</option>
                    <option value="class" disabled={!selectedClassId}>
                      {selectedClassId ? `Khusus ${selectedClassName}` : 'Pilih kelas di atas dulu'}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Alasan Perubahan (Tercatat di Riwayat)
                  </label>
                  <input
                    type="text"
                    value={weightReason}
                    onChange={(e) => setWeightReason(e.target.value)}
                    placeholder="Contoh: Penyesuaian kesepakatan KKG semester ini"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {weightValidation.errors.length > 0 && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  <ul className="list-disc space-y-1 pl-4">
                    {weightValidation.errors.map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={loadActiveIntoForm}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Reset ke Aktif
                </button>
                <button
                  type="button"
                  disabled={!canEdit || !isOnline || !weightValidation.valid || saving}
                  onClick={() => void handleSaveWeightConfig()}
                  className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Konfigurasi Bobot'}
                </button>
              </div>
            </div>
          </div>

          {/* Right Explainer */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-5">
              <h3 className="text-sm font-bold text-teal-900">Transparansi Rumus Perhitungan</h3>
              <p className="mt-2 text-xs leading-relaxed text-teal-900/80">
                Nilai akhir dihitung dari 5 komponen berskala 0–100:
              </p>
              <div className="mt-3 rounded-xl bg-white p-3 font-mono text-xs text-slate-800">
                NA = (Akd × {weightForm.academicWeight}%) + (Skp × {weightForm.attitudeWeight}%) + (Dsp × {weightForm.disciplineWeight}%) + (Thf × {weightForm.tahfidzWeight}%) + (Pmb × {weightForm.habituationWeight}%)
              </div>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-teal-900/85">
                <li>• Komponen BTD (belum ada data) tidak pernah diberi nilai nol.</li>
                <li>• Komponen dengan pengecualian disetujui dikeluarkan dari pembilang dan penyebut.</li>
                <li>• Jika mode normalisasi aktif, bobot komponen tersedia diskalakan otomatis menjadi 100%.</li>
                <li>• Rapor berstatus Final dikunci otomatis oleh sistem keamanan database.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB: SIMULATE ==================== */}
      {subTab === 'simulate' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Simulasi Perubahan Bobot (Tidak Mengubah Database)</h3>
                <p className="text-xs text-slate-500">
                  Bandingkan hasil bobot aktif ({formatWeightSummary(activeResolved.values)}) dengan skenario uji coba secara langsung.
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  simValidation.total === 100
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                Total Simulasi: {simValidation.total}%
              </span>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-5">
              {(
                [
                  ['academicWeight', 'Akademik'],
                  ['attitudeWeight', 'Sikap'],
                  ['disciplineWeight', 'Disiplin'],
                  ['tahfidzWeight', 'Tahfidz'],
                  ['habituationWeight', 'Pembiasaan'],
                ] as const
              ).map(([field, label]) => (
                <div key={field} className="rounded-xl bg-slate-50 p-3">
                  <label className="text-xs font-semibold text-slate-700">{label}</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={simWeights[field]}
                    onChange={(e) =>
                      setSimWeights({
                        ...simWeights,
                        [field]: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-center text-sm font-bold text-teal-800"
                    aria-label={`Bobot simulasi ${label}`}
                  />
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap gap-4 text-xs">
                <span>Rata-rata Aktif: <strong>{simulation.avgBaseline ?? 'BTD'}</strong></span>
                <span>Rata-rata Simulasi: <strong>{simulation.avgSimulated ?? 'BTD'}</strong></span>
                <span>
                  Selisih:{' '}
                  <strong className={simulation.avgDelta && simulation.avgDelta > 0 ? 'text-emerald-700' : simulation.avgDelta && simulation.avgDelta < 0 ? 'text-rose-700' : 'text-slate-700'}>
                    {simulation.avgDelta !== null ? `${simulation.avgDelta > 0 ? '+' : ''}${simulation.avgDelta}` : '-'}
                  </strong>
                </span>
                <span>Naik: <strong>{simulation.increasedCount}</strong></span>
                <span>Turun: <strong>{simulation.decreasedCount}</strong></span>
                <span>Ganti Predikat: <strong>{simulation.predicateShiftCount}</strong></span>
              </div>
              <button
                type="button"
                disabled={!simValidation.valid}
                onClick={() => {
                  setWeightForm({ ...simWeights, presetLabel: 'Konfigurasi dari Simulasi' });
                  setSubTab('weights');
                }}
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                Salin ke Form Konfigurasi
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Peserta Didik</th>
                  <th className="px-3 py-3 text-center">Nilai Aktif</th>
                  <th className="px-3 py-3 text-center">Predikat Aktif</th>
                  <th className="px-3 py-3 text-center">Simulasi</th>
                  <th className="px-3 py-3 text-center">Predikat Baru</th>
                  <th className="px-3 py-3 text-center">Selisih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {simulation.comparisons.map((c) => (
                  <tr key={c.studentId}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{c.studentName}</div>
                      <div className="text-xs text-slate-500">{c.className}</div>
                    </td>
                    <td className="px-3 py-3 text-center font-medium">{c.baselineScore ?? 'BTD'}</td>
                    <td className="px-3 py-3 text-center font-semibold">{c.baselinePredicate}</td>
                    <td className="px-3 py-3 text-center font-bold text-teal-800">{c.simulatedScore ?? 'BTD'}</td>
                    <td className="px-3 py-3 text-center">
                      <span className={`rounded px-2 py-0.5 text-xs font-bold ${c.predicateChanged ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
                        {c.simulatedPredicate}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center font-semibold">
                      {c.delta === null ? (
                        '-'
                      ) : (
                        <span className={c.delta > 0 ? 'text-emerald-700' : c.delta < 0 ? 'text-rose-700' : 'text-slate-500'}>
                          {c.delta > 0 ? `+${c.delta}` : c.delta}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB: EXEMPTIONS ==================== */}
      {subTab === 'exemptions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Pengecualian Komponen yang Disetujui</h3>
              <p className="text-xs text-slate-500">
                Komponen dengan pengecualian aktif &amp; disetujui dikeluarkan dari pembobotan tanpa menurunkan nilai siswa (misal kondisi medis atau pindahan).
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => {
                  setExStudentId(scopedActiveStudents[0]?.id || '');
                  setExemptionModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" /> Tambah Pengecualian
              </button>
            )}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Peserta Didik</th>
                  <th className="px-3 py-3">Komponen</th>
                  <th className="px-3 py-3">Alasan</th>
                  <th className="px-3 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {semesterExemptions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                      Belum ada pengecualian komponen untuk semester {semester}.
                    </td>
                  </tr>
                ) : (
                  semesterExemptions.map((ex) => (
                    <tr key={ex.id}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{ex.studentName}</td>
                      <td className="px-3 py-3 text-slate-700">{COMPONENT_LABELS[ex.component]}</td>
                      <td className="px-3 py-3 text-xs text-slate-600">{ex.reason}</td>
                      <td className="px-3 py-3 text-center">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ex.isActive && ex.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                          {ex.status === 'approved' ? (ex.isActive ? 'Disetujui & Aktif' : 'Nonaktif') : ex.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canEdit && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!isOnline || saving}
                              onClick={() => void handleToggleExemption(ex)}
                              className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {ex.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            <button
                              type="button"
                              disabled={!isOnline || saving}
                              onClick={() => void handleDeleteExemption(ex)}
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                              aria-label={`Hapus pengecualian ${ex.studentName}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB: APPROVAL & FINALIZATION ==================== */}
      {subTab === 'approval' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Persetujuan Guru &amp; Finalisasi Rapor</h3>
              <p className="text-xs text-slate-500">
                Setiap nilai akhir dan deskripsi rinci wajib disetujui guru sebelum difinalisasi dan dikunci.
              </p>
            </div>
            {canEdit && stats.readyToFinalizeCount > 0 && (
              <button
                type="button"
                disabled={!isOnline || saving}
                onClick={() => void handleBulkFinalizeReady()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Lock className="h-4 w-4" /> Finalisasi Semua yang Siap ({stats.readyToFinalizeCount})
              </button>
            )}
          </div>

          <div className="space-y-3">
            {filteredRows.map((row) => (
              <div key={row.student.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1.5 lg:max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-bold text-slate-900">{row.student.fullName}</h4>
                      <span className="text-xs text-slate-500">{row.className}</span>
                      {statusBadge(row.status)}
                      {row.isStaleComparedToSaved && (
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          Data/Bobot Berubah — Tinjau Ulang
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">
                      <strong className="text-slate-800">Nilai Akhir:</strong>{' '}
                      {row.calc.finalScore !== null
                        ? `${row.calc.finalScore} (${row.calc.predicateCode} - ${row.calc.predicateLabel})`
                        : row.calc.blockedIncomplete
                          ? 'Tertahan — menunggu kelengkapan data wajib'
                          : 'BTD'}
                    </p>
                    <p className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                      {row.savedReport?.descriptionApproved || row.suggestedDescription}
                    </p>
                    {row.savedReport?.teacherApprovedByName && (
                      <p className="text-[11px] text-teal-800">
                        Disetujui oleh {row.savedReport.teacherApprovedByName} • Rev #{row.savedReport.revisionNumber}
                      </p>
                    )}
                    {row.savedReport?.finalizedByName && (
                      <p className="text-[11px] font-semibold text-emerald-800">
                        Difinalisasi &amp; dikunci oleh {row.savedReport.finalizedByName}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    {row.status !== 'finalized' && canEdit && (
                      <button
                        type="button"
                        disabled={!isOnline || saving}
                        onClick={() => openApprovalModal(row)}
                        className="rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                      >
                        Edit &amp; Setujui
                      </button>
                    )}
                    {row.isReadyForFinalize && canEdit && (
                      <button
                        type="button"
                        disabled={!isOnline || saving}
                        onClick={() => void handleFinalizeSingle(row)}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <Lock className="h-3.5 w-3.5" /> Finalisasi
                      </button>
                    )}
                    {row.status === 'finalized' && isBootstrappedAdmin && row.savedReport && (
                      <button
                        type="button"
                        disabled={!isOnline || saving}
                        onClick={() => {
                          setReopenTarget(row.savedReport);
                          setReopenReasonText('');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-400 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        <LockOpen className="h-3.5 w-3.5" /> Buka Kembali
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB: HISTORY ==================== */}
      {subTab === 'history' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-3 py-3">Pengguna</th>
                <th className="px-3 py-3">Entitas</th>
                <th className="px-3 py-3">Ringkasan Perubahan</th>
                <th className="px-3 py-3">Alasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {semesterLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                    Belum ada riwayat perubahan pada semester ini.
                  </td>
                </tr>
              ) : (
                semesterLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-3 text-xs text-slate-600">{formatDateTimeId(log.createdAt)}</td>
                    <td className="px-3 py-3">
                      <div className="text-xs font-semibold text-slate-900">{log.actorName}</div>
                      <div className="text-[11px] uppercase text-slate-500">{log.actorRole}</div>
                    </td>
                    <td className="px-3 py-3">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {log.entityType}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-xs font-medium text-slate-900">{log.summary}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {log.previousValue} → <span className="font-semibold text-teal-800">{log.newValue}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600">{log.reason || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ==================== MODAL: FORMULA DETAIL ==================== */}
      <Modal
        open={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title={detailRow ? `Rincian Rumus — ${detailRow.student.fullName}` : ''}
        description={detailRow ? `${detailRow.className} • Semester ${semester} • ${activeResolved.values.presetLabel}` : ''}
        size="lg"
      >
        {detailRow && (
          <div className="space-y-4">
            <div className="rounded-xl bg-teal-50 p-4">
              <div className="text-xs font-semibold text-teal-800">Rumus Perhitungan Aktif</div>
              <p className="mt-1 font-mono text-xs leading-relaxed text-teal-950">
                {detailRow.calc.formulaText}
              </p>
            </div>
            <div className="space-y-2">
              {GRADEBOOK_COMPONENTS.map((key) => {
                const isExempt = detailRow.calc.exemptComponents.includes(key);
                const comp = detailRow.components[key];
                const effW = detailRow.calc.effectiveWeights[key];
                const contrib = detailRow.calc.contributions[key];
                return (
                  <div key={key} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-900">{COMPONENT_LABELS[key]}</span>
                        <span className="ml-2 text-xs text-slate-500">
                          (Bobot awal {detailRow.calc.configuredWeights[key]}%
                          {isExempt ? ' • Pengecualian' : effW > 0 ? ` → efektif ${Math.round(effW * 10) / 10}%` : ''})
                        </span>
                      </div>
                      <div className="text-right text-sm font-bold text-teal-800">
                        {isExempt ? 'Dikecualikan' : comp.score !== null ? `${Math.round(comp.score * 10) / 10} (+${contrib?.toFixed(2) ?? 0})` : 'BTD'}
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{comp.detailNote}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Modal>

      {/* ==================== MODAL: ADD EXEMPTION ==================== */}
      <Modal
        open={exemptionModalOpen}
        onClose={() => setExemptionModalOpen(false)}
        title="Tambah Pengecualian Komponen"
        description="Pengecualian yang disetujui mengeluarkan komponen dari perhitungan secara adil tanpa memberi nilai nol."
        size="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Peserta Didik</label>
            <select
              value={exStudentId}
              onChange={(e) => setExStudentId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {scopedActiveStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({classMap.get(s.currentClassId)?.name || s.currentGrade})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Komponen Dikecualikan</label>
            <select
              value={exComponent}
              onChange={(e) => setExComponent(e.target.value as GradebookComponentKey)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {GRADEBOOK_COMPONENTS.map((key) => (
                <option key={key} value={key}>{COMPONENT_LABELS[key]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Status Persetujuan</label>
            <select
              value={exStatus}
              onChange={(e) => setExStatus(e.target.value as ExemptionStatus)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="approved">Disetujui &amp; Langsung Aktif</option>
              <option value="pending">Menunggu Tinjauan (Belum Aktif)</option>
              <option value="rejected">Ditolak</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Alasan Pengecualian (Wajib)</label>
            <textarea
              rows={3}
              value={exReason}
              onChange={(e) => setExReason(e.target.value)}
              placeholder="Contoh: Siswa pindahan pertengahan semester / surat keterangan medis..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setExemptionModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleCreateExemption()}
              className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              Simpan Pengecualian
            </button>
          </div>
        </div>
      </Modal>

      {/* ==================== MODAL: TEACHER APPROVAL ==================== */}
      <Modal
        open={Boolean(approvalRow)}
        onClose={() => setApprovalRow(null)}
        title={approvalRow ? `Persetujuan Nilai & Deskripsi — ${approvalRow.student.fullName}` : ''}
        description="Periksa angka akhir, rincian normalisasi, dan narasi deskriptif sebelum menyetujui."
        size="lg"
      >
        {approvalRow && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">Nilai Akhir Terhitung:</span>
                <span className="text-lg font-bold text-teal-800">
                  {approvalRow.calc.finalScore !== null
                    ? `${approvalRow.calc.finalScore} (${approvalRow.calc.predicateCode} • ${approvalRow.calc.predicateLabel})`
                    : 'BTD / Tertahan'}
                </span>
              </div>
              <p className="mt-1 font-mono text-[11px] text-slate-600">{approvalRow.calc.formulaText}</p>
            </div>

            {approvalRow.labelingWarnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                Peringatan bahasa ramah anak: ditemukan kata ({approvalRow.labelingWarnings.join(', ')}). Pertimbangkan mengganti dengan bukti perilaku faktual.
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Deskripsi Rapor (Dapat diedit guru sebelum disetujui)
              </label>
              <textarea
                rows={5}
                value={approvalDesc}
                onChange={(e) => setApprovalDesc(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm leading-relaxed"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Catatan Internal Guru</label>
                <input
                  type="text"
                  value={approvalNote}
                  onChange={(e) => setApprovalNote(e.target.value)}
                  placeholder="Opsional..."
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Alasan Simpan/Revisi</label>
                <input
                  type="text"
                  value={approvalReason}
                  onChange={(e) => setApprovalReason(e.target.value)}
                  placeholder="Contoh: Verifikasi akhir semester"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/70 p-3 text-xs text-teal-950">
              <input
                type="checkbox"
                checked={approvalChecked}
                onChange={(e) => setApprovalChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-teal-700"
              />
              <span>
                Saya telah memeriksa angka akhir, penanganan data BTD/pengecualian, serta deskripsi rinci peserta didik ini dan menyetujuinya untuk siap difinalisasi.
              </span>
            </label>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveReport('draft')}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Simpan Draf
              </button>
              <button
                type="button"
                disabled={saving || !approvalRow.isReadyForApproval || !approvalChecked}
                onClick={() => void handleSaveReport('approved')}
                className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Setujui Nilai &amp; Deskripsi
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ==================== MODAL: ADMIN REOPEN ==================== */}
      <Modal
        open={Boolean(reopenTarget)}
        onClose={() => setReopenTarget(null)}
        title="Buka Kembali Rapor Final (Khusus Admin Utama)"
        description={reopenTarget ? `Tindakan ini akan mengubah status ${reopenTarget.studentName} dari Final kembali menjadi Draf dan dicatat di riwayat.` : ''}
        size="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Alasan Pembukaan Kembali (Wajib)</label>
            <textarea
              rows={3}
              value={reopenReasonText}
              onChange={(e) => setReopenReasonText(e.target.value)}
              placeholder="Contoh: Koreksi nilai susulan berdasarkan berita acara..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReopenTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={saving || reopenReasonText.trim().length < 3}
              onClick={() => void handleReopenFinal()}
              className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              Buka Kembali
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
