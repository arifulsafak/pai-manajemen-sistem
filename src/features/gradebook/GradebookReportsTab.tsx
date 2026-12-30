import { useMemo, useState, type ReactElement } from 'react';
import {
  Archive,
  BarChart3,
  CalendarRange,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  LockOpen,
  Printer,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import { useToast } from '../../context/ToastContext';
import { computeStudentSummativeSummary } from '../../utils/summativeGradeUtils';
import { buildIntegratedAttitudeDisciplineRecap } from '../../utils/attitudeDisciplineUtils';
import { buildIntegratedTahfidzHabituationRecap } from '../../utils/tahfidzHabituationUtils';
import {
  buildFinalReportEngineRows,
  formatWeightSummary,
  resolveActiveWeightConfig,
  type FinalReportEngineRow,
} from '../../utils/finalReportUtils';
import {
  buildAnnualRecapRows,
  buildClassComparisonRows,
  buildFivePillarAnalytics,
  buildStudentSourceTraceability,
  generateReportArchiveNumber,
  type DistributionStats,
  type ReportPeriodScope,
} from '../../utils/gradebookReportUtils';
import {
  exportStage6Csv,
  exportStage6PackageToExcel,
} from '../../utils/assessmentExcel';
import { createDocumentArchive } from '../../repositories/documentRepository';
import {
  finalizeStudentReport,
  reopenFinalReport,
} from '../../repositories/finalReportRepository';
import {
  GradebookReportPrintView,
  type GradebookPrintMode,
} from './GradebookReportPrintView';
import type {
  Assessment,
  AttendanceSession,
  AttitudeObservation,
  ClassRoom,
  DisciplineRecord,
  DocumentArchive,
  GradebookExemption,
  GradebookFinalReport,
  GradebookWeightConfig,
  HabituationRecord,
  OfflineQueueItem,
  School,
  Score,
  SemesterType,
  Student,
  TahfidzRecord,
  TahfidzTarget,
  UserRole,
} from '../../types';

type ReportSubTab =
  | 'individual'
  | 'class_semester'
  | 'annual'
  | 'analytics'
  | 'archive_lock';

interface GradebookReportsTabProps {
  school: School | null;
  schoolId: string;
  academicYearId: string;
  academicYearName: string;
  semester: SemesterType;
  onSemesterChange: (sem: SemesterType) => void;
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
  documentArchives: DocumentArchive[];
  canEdit: boolean;
  isBootstrappedAdmin: boolean;
  isOnline: boolean;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  onRefresh: () => Promise<void>;
}

function fmt(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'BTD';
  return String(Math.round(val * 10) / 10);
}

function DistributionCard({ stats }: { stats: DistributionStats }) {
  const total = stats.count + stats.btdCount;
  const segments = [
    { key: 'A', label: 'A (≥90)', count: stats.predicates.A, cls: 'fill-emerald-600' },
    { key: 'B', label: 'B (80–89)', count: stats.predicates.B, cls: 'fill-teal-600' },
    { key: 'C', label: 'C (70–79)', count: stats.predicates.C, cls: 'fill-amber-500' },
    { key: 'D', label: 'D (<70)', count: stats.predicates.D, cls: 'fill-rose-500' },
    { key: '-', label: 'BTD', count: stats.predicates['-'], cls: 'fill-slate-300' },
  ];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-sm font-bold text-slate-900">{stats.label}</h4>
        <span className="text-xs font-semibold text-teal-800">
          Rerata: {fmt(stats.mean)}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-2 text-center text-[11px]">
        <div className="rounded-lg bg-slate-50 p-1.5">
          <div className="text-slate-500">Median</div>
          <div className="font-bold text-slate-800">{fmt(stats.median)}</div>
        </div>
        <div className="rounded-lg bg-slate-50 p-1.5">
          <div className="text-slate-500">Min/Maks</div>
          <div className="font-bold text-slate-800">{fmt(stats.min)}/{fmt(stats.max)}</div>
        </div>
        <div className="rounded-lg bg-slate-50 p-1.5">
          <div className="text-slate-500">Tuntas</div>
          <div className="font-bold text-emerald-700">
            {stats.kktpPassRatePct !== null ? `${stats.kktpPassRatePct}%` : 'BTD'}
          </div>
        </div>
        <div className="rounded-lg bg-slate-50 p-1.5">
          <div className="text-slate-500">BTD</div>
          <div className="font-bold text-slate-700">{stats.btdCount}</div>
        </div>
      </div>

      {/* Stacked SVG Distribution Bar */}
      {total > 0 && (
        <svg
          viewBox="0 0 100 8"
          preserveAspectRatio="none"
          className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
          role="img"
          aria-label={`Distribusi predikat ${stats.label}`}
        >
          {segments.reduce<{ x: number; nodes: ReactElement[] }>(
            (acc, seg) => {
              const w = (seg.count / total) * 100;
              if (w > 0) {
                acc.nodes.push(
                  <rect
                    key={seg.key}
                    x={acc.x}
                    y={0}
                    width={w}
                    height={8}
                    className={seg.cls}
                  />
                );
              }
              return { x: acc.x + w, nodes: acc.nodes };
            },
            { x: 0, nodes: [] }
          ).nodes}
        </svg>
      )}
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-600">
        {segments.map((s) => (
          <span key={s.key}>
            {s.label}: <strong className="text-slate-800">{s.count}</strong>
          </span>
        ))}
      </div>
    </div>
  );
}

export function GradebookReportsTab({
  school,
  schoolId,
  academicYearId,
  academicYearName,
  semester,
  onSemesterChange,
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
  documentArchives,
  canEdit,
  isBootstrappedAdmin,
  isOnline,
  actorUid,
  actorName,
  actorRole,
  onRefresh,
}: GradebookReportsTabProps) {
  const { showToast } = useToast();

  const [subTab, setSubTab] = useState<ReportSubTab>('individual');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [printMode, setPrintMode] = useState<GradebookPrintMode | null>(null);
  const [saving, setSaving] = useState(false);

  // Archive modal state
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [archiveScope, setArchiveScope] = useState<ReportPeriodScope>(semester);
  const [archiveTitle, setArchiveTitle] = useState('');
  const [archiveNotes, setArchiveNotes] = useState('');

  // Reopen modal (Admin only)
  const [reopenTarget, setReopenTarget] = useState<GradebookFinalReport | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  const classMap = useMemo(() => {
    const map = new Map<string, { name: string }>();
    for (const c of classes) map.set(c.id, { name: c.name });
    return map;
  }, [classes]);

  const selectedClassLabel = selectedClassId
    ? classMap.get(selectedClassId)?.name || 'Kelas'
    : 'Semua Kelas (I–VI)';

  // Resolve weights for both semesters so Annual recap stays faithful to saved configs
  const ganjilWeights = useMemo(
    () => resolveActiveWeightConfig(weightConfigs, academicYearId, 'ganjil', selectedClassId),
    [weightConfigs, academicYearId, selectedClassId]
  );
  const genapWeights = useMemo(
    () => resolveActiveWeightConfig(weightConfigs, academicYearId, 'genap', selectedClassId),
    [weightConfigs, academicYearId, selectedClassId]
  );
  const activeResolved = semester === 'ganjil' ? ganjilWeights : genapWeights;

  const buildSemesterRows = useMemo(() => {
    return (targetSem: SemesterType, resolved: ReturnType<typeof resolveActiveWeightConfig>) => {
      const s2 = computeStudentSummativeSummary(students, assessments, scores, {
        classId: selectedClassId || undefined,
        semester: targetSem,
      });
      const s3 = buildIntegratedAttitudeDisciplineRecap({
        students: students.filter(
          (s) => s.isActive && (!selectedClassId || s.currentClassId === selectedClassId)
        ),
        attitudeObservations,
        attendanceSessions,
        disciplineRecords,
        period: targetSem,
        classId: selectedClassId || undefined,
      });
      const s4 = buildIntegratedTahfidzHabituationRecap({
        students,
        classes,
        tahfidzRecords,
        tahfidzTargets,
        habituationRecords,
        syncItems,
        academicYearId,
        periodScope: targetSem,
        classIdFilter: selectedClassId || undefined,
      });
      return buildFinalReportEngineRows({
        students,
        classMap,
        stage2Rows: s2.rows,
        stage3Rows: s3,
        stage4Rows: s4,
        weights: resolved.values,
        configVersion: resolved.version,
        exemptions: exemptions.filter((e) => e.semester === targetSem),
        savedReports: finalReports.filter((r) => r.semester === targetSem),
        classId: selectedClassId || undefined,
      });
    };
  }, [
    students,
    classes,
    classMap,
    assessments,
    scores,
    attitudeObservations,
    attendanceSessions,
    disciplineRecords,
    tahfidzRecords,
    tahfidzTargets,
    habituationRecords,
    syncItems,
    academicYearId,
    exemptions,
    finalReports,
    selectedClassId,
  ]);

  const ganjilRows = useMemo(() => buildSemesterRows('ganjil', ganjilWeights), [buildSemesterRows, ganjilWeights]);
  const genapRows = useMemo(() => buildSemesterRows('genap', genapWeights), [buildSemesterRows, genapWeights]);
  const semesterRows = semester === 'ganjil' ? ganjilRows : genapRows;

  const annualRows = useMemo(
    () =>
      buildAnnualRecapRows({
        students,
        classMap,
        ganjilRows,
        genapRows,
        kktpThreshold: activeResolved.values.kktpThreshold,
        classId: selectedClassId || undefined,
      }),
    [students, classMap, ganjilRows, genapRows, activeResolved.values.kktpThreshold, selectedClassId]
  );

  const classComparison = useMemo(
    () => buildClassComparisonRows(semesterRows, activeResolved.values.kktpThreshold),
    [semesterRows, activeResolved.values.kktpThreshold]
  );

  const analytics = useMemo(
    () => buildFivePillarAnalytics(semesterRows, activeResolved.values.kktpThreshold),
    [semesterRows, activeResolved.values.kktpThreshold]
  );

  const selectedRow: FinalReportEngineRow | null = useMemo(() => {
    if (semesterRows.length === 0) return null;
    return (
      semesterRows.find((r) => r.student.id === selectedStudentId) || semesterRows[0]
    );
  }, [semesterRows, selectedStudentId]);

  const selectedTrace = useMemo(
    () => (selectedRow ? buildStudentSourceTraceability(selectedRow) : null),
    [selectedRow]
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const archiveNumber = generateReportArchiveNumber({
    academicYearName,
    semester: subTab === 'annual' ? 'tahunan' : semester,
    classLabel: selectedClassLabel,
    dateIso: todayIso,
  });

  const gradebookArchives = useMemo(
    () =>
      documentArchives.filter(
        (d) =>
          d.category === 'laporan' &&
          (d.notes?.includes('PAI Integrated Gradebook') || d.documentNumber?.startsWith('LAP-PAI/'))
      ),
    [documentArchives]
  );

  const readyToLockRows = useMemo(
    () => semesterRows.filter((r) => r.isReadyForFinalize && r.savedReport),
    [semesterRows]
  );

  const handleExportExcel = (scope: ReportPeriodScope) => {
    try {
      exportStage6PackageToExcel({
        periodScope: scope,
        semesterRows,
        annualRows,
        classComparison,
        analytics,
        weights: activeResolved.values,
        configVersion: activeResolved.version,
        schoolName: school?.name || 'SDN 3 Genteng Wetan',
        npsn: school?.npsn || '20525366',
        yearName: academicYearName,
        classLabel: selectedClassLabel,
      });
      showToast({
        type: 'success',
        title: 'Ekspor Excel berhasil',
        description: `4 sheet lengkap termasuk JejakSumberNilai (${scope}).`,
      });
    } catch {
      showToast({ type: 'error', title: 'Gagal mengekspor file Excel' });
    }
  };

  const handleExportCsv = (scope: ReportPeriodScope) => {
    try {
      exportStage6Csv({
        periodScope: scope,
        semesterRows,
        annualRows,
        yearName: academicYearName,
        classLabel: selectedClassLabel,
      });
      showToast({
        type: 'success',
        title: 'Ekspor CSV berhasil',
        description: `Format UTF-8 siap dibuka di Microsoft Excel (${scope}).`,
      });
    } catch {
      showToast({ type: 'error', title: 'Gagal mengekspor file CSV' });
    }
  };

  const openArchiveDialog = (scope: ReportPeriodScope) => {
    const scopeText =
      scope === 'ganjil' ? 'Semester Ganjil' : scope === 'genap' ? 'Semester Genap' : 'Tahunan';
    setArchiveScope(scope);
    setArchiveTitle(`Laporan PAI Gradebook ${scopeText} — ${selectedClassLabel} (${academicYearName})`);
    setArchiveNotes(
      `PAI Integrated Gradebook | Bobot: ${formatWeightSummary(activeResolved.values)} (v${activeResolved.version}) | Terhitung: ${analytics.overall.count}/${analytics.totalStudents} | Final: ${analytics.completeness.finalizedCount}/${analytics.totalStudents} | Rerata: ${fmt(analytics.overall.mean)}.`
    );
    setArchiveModalOpen(true);
  };

  const handleSaveArchive = async () => {
    if (!canEdit || !isOnline) return;
    if (archiveTitle.trim().length < 3) {
      showToast({ type: 'error', title: 'Judul arsip minimal 3 karakter' });
      return;
    }
    setSaving(true);
    try {
      const docNum = generateReportArchiveNumber({
        academicYearName,
        semester: archiveScope,
        classLabel: selectedClassLabel,
        dateIso: todayIso,
      });
      await createDocumentArchive(schoolId, academicYearId, actorUid, {
        title: archiveTitle.trim().slice(0, 160),
        category: 'laporan',
        semester: archiveScope,
        gradeScope: selectedClassLabel.slice(0, 40),
        documentNumber: docNum.slice(0, 80),
        documentDate: todayIso,
        storageType: 'physical_archive',
        fileUrl: '',
        fileFormat: 'PDF/XLSX',
        status: 'arsip',
        notes: archiveNotes.trim().slice(0, 500),
      });
      setArchiveModalOpen(false);
      await onRefresh();
      showToast({
        type: 'success',
        title: 'Laporan berhasil diarsipkan',
        description: `Nomor arsip: ${docNum}`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan arsip',
        description: err instanceof Error ? err.message : 'Terjadi kendala saat mengarsipkan.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleBulkLock = async () => {
    if (!canEdit || !isOnline || readyToLockRows.length === 0) return;
    setSaving(true);
    let lockedCount = 0;
    try {
      for (const r of readyToLockRows) {
        if (r.savedReport) {
          await finalizeStudentReport({
            schoolId,
            report: r.savedReport,
            actorUid,
            actorName,
            actorRole,
          });
          lockedCount += 1;
        }
      }
      await onRefresh();
      showToast({
        type: 'success',
        title: `${lockedCount} nilai rapor dikunci`,
        description: 'Seluruh nilai yang telah disetujui guru kini berstatus Final.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Penguncian berhenti sebagian',
        description: err instanceof Error ? err.message : `${lockedCount} nilai selesai.`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReopen = async () => {
    if (!reopenTarget || !isBootstrappedAdmin || !isOnline) return;
    if (reopenReason.trim().length < 3) {
      showToast({ type: 'error', title: 'Alasan pembukaan kembali minimal 3 karakter' });
      return;
    }
    setSaving(true);
    try {
      await reopenFinalReport({
        schoolId,
        report: reopenTarget,
        reopenReason,
        actorUid,
        actorName,
        actorRole,
      });
      setReopenTarget(null);
      setReopenReason('');
      await onRefresh();
      showToast({
        type: 'success',
        title: 'Kunci nilai dibuka kembali',
        description: `${reopenTarget.studentName} dikembalikan ke status Draf.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal membuka kunci',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ id: ReportSubTab; label: string; icon: typeof FileText }> = [
    { id: 'individual', label: 'Individual & Jejak Sumber', icon: UserCheck },
    { id: 'class_semester', label: 'Kelas & Semester', icon: FileText },
    { id: 'annual', label: 'Rekap Tahunan', icon: CalendarRange },
    { id: 'analytics', label: 'Analisis 5 Pilar', icon: BarChart3 },
    { id: 'archive_lock', label: `Arsip & Penguncian (${gradebookArchives.length})`, icon: Archive },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="rounded-2xl border border-toska-200 bg-gradient-to-br from-toska-50 via-white to-slate-50 p-5 print:hidden">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-toska-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                <ShieldCheck className="h-3.5 w-3.5" /> Tahap 6
              </span>
              <span className="text-xs font-semibold text-toska-800">
                {school?.name || 'SDN 3 Genteng Wetan'} • NPSN {school?.npsn || '20525366'}
              </span>
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900">
              Laporan, Ekspor, Arsip &amp; Penguncian Nilai
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Rekap individual, kelas, semester, tahunan, analisis 5 pilar, cetak PDF A4 resmi, ekspor Excel/CSV, arsip laporan, dan penguncian nilai final yang dapat ditelusuri ke sumber aslinya.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Pilih semester laporan"
              value={semester}
              onChange={(e) => onSemesterChange(e.target.value as SemesterType)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
            >
              <option value="ganjil">Semester Ganjil</option>
              <option value="genap">Semester Genap</option>
            </select>
            <select
              aria-label="Filter kelas laporan"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
            >
              <option value="">Semua Kelas (I–VI)</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void onRefresh()}
              aria-label="Muat ulang laporan"
              className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Export / Print Quick Actions */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-toska-200/70 pt-3.5">
          <button
            type="button"
            onClick={() =>
              setPrintMode(
                subTab === 'annual'
                  ? 'annual'
                  : subTab === 'individual' && selectedRow
                    ? 'individual'
                    : 'class_semester'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700"
          >
            <Printer className="h-4 w-4" /> Cetak / PDF A4
          </button>
          <button
            type="button"
            onClick={() => handleExportExcel(subTab === 'annual' ? 'tahunan' : semester)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-4 w-4" /> Ekspor Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => handleExportCsv(subTab === 'annual' ? 'tahunan' : semester)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" /> Ekspor CSV
          </button>
          {canEdit && (
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => openArchiveDialog(subTab === 'annual' ? 'tahunan' : semester)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-toska-600 bg-white px-3.5 py-2 text-xs font-semibold text-toska-800 hover:bg-toska-50 disabled:opacity-50"
            >
              <Archive className="h-4 w-4" /> Arsipkan Laporan
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-1.5 print:hidden">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                active
                  ? 'bg-toska-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ==================== 1. INDIVIDUAL & TRACEABILITY ==================== */}
      {subTab === 'individual' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex-1 sm:max-w-md">
              <label htmlFor="s6-stu-select" className="block text-xs font-semibold text-slate-700">
                Pilih Peserta Didik
              </label>
              <select
                id="s6-stu-select"
                value={selectedRow?.student.id || ''}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900"
              >
                {semesterRows.map((r) => (
                  <option key={r.student.id} value={r.student.id}>
                    {r.student.fullName} — {r.className} ({r.calc.finalScore ?? 'BTD'})
                  </option>
                ))}
              </select>
            </div>
            {selectedRow && (
              <button
                type="button"
                onClick={() => setPrintMode('individual')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700"
              >
                <Printer className="h-4 w-4" /> Cetak Rapor Individual A4
              </button>
            )}
          </div>

          {!selectedRow || !selectedTrace ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Belum ada peserta didik aktif pada filter kelas saat ini.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Nilai Akhir PAI</p>
                  <p className="mt-1 text-2xl font-bold text-toska-700">{fmt(selectedRow.calc.finalScore)}</p>
                  <p className="text-xs text-slate-500">{selectedRow.calc.predicateCode} • {selectedRow.calc.predicateLabel}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Status Penguncian</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {selectedRow.status === 'finalized' ? 'Final & Terkunci' : selectedRow.status === 'approved' ? 'Disetujui Guru' : selectedRow.status === 'draft' ? 'Draf' : 'Belum Disimpan'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {selectedRow.savedReport ? `Revisi #${selectedRow.savedReport.revisionNumber}` : 'Pratinjau langsung'}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Kode Verifikasi Jejak</p>
                  <p className="mt-1 font-mono text-base font-bold text-slate-900">{selectedTrace.traceHashCode}</p>
                  <p className="text-xs text-slate-500">Nomor Arsip: {archiveNumber.slice(-8)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Cakupan Bukti</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {selectedRow.calc.usedComponents.length + selectedRow.calc.exemptComponents.length}/5
                  </p>
                  <p className="text-xs text-slate-500">
                    {selectedRow.calc.wasRenormalized ? 'Normalisasi proporsional' : 'Bobot standar'}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Komponen</th>
                      <th className="px-3 py-3">Modul Sumber &amp; Bukti Faktual</th>
                      <th className="px-3 py-3 text-center">Skor</th>
                      <th className="px-3 py-3 text-center">Bobot</th>
                      <th className="px-3 py-3 text-center">Efektif</th>
                      <th className="px-4 py-3 text-center">Kontribusi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedTrace.items.map((item) => (
                      <tr key={item.component}>
                        <td className="px-4 py-3 font-semibold text-slate-900">{item.label}</td>
                        <td className="px-3 py-3">
                          <div className="text-xs font-semibold text-slate-800">
                            {item.sourceModule} ({item.recordCount} bukti)
                          </div>
                          <div className="text-xs text-slate-500">
                            {item.isExempt ? `Pengecualian disetujui: ${item.exemptionReason}` : item.evidenceSummary}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-center font-bold text-slate-800">
                          {item.isExempt ? '—' : fmt(item.score)}
                        </td>
                        <td className="px-3 py-3 text-center text-xs">{item.configuredWeight}%</td>
                        <td className="px-3 py-3 text-center text-xs">
                          {item.isExempt ? 'Kecuali' : `${Math.round(item.effectiveWeight * 10) / 10}%`}
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-toska-700">
                          {item.isExempt ? '—' : item.contribution !== null ? item.contribution.toFixed(2) : 'BTD'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="border-t border-slate-100 bg-slate-50/80 px-4 py-3 font-mono text-xs text-slate-700">
                  Rumus: {selectedTrace.formulaText}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Deskripsi Rapor Berbasis Bukti Faktual (Tanpa Data Karangan)
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  {selectedRow.savedReport?.descriptionApproved || selectedRow.suggestedDescription}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== 2. CLASS & SEMESTER ==================== */}
      {subTab === 'class_semester' && (
        <div className="space-y-5">
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-4 py-3">
              <h3 className="text-sm font-bold text-slate-900">Perbandingan Antar Kelas — Semester {semester}</h3>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Kelas</th>
                  <th className="px-3 py-3 text-center">Siswa</th>
                  <th className="px-3 py-3 text-center">BTD</th>
                  <th className="px-3 py-3 text-center">Akd</th>
                  <th className="px-3 py-3 text-center">Skp</th>
                  <th className="px-3 py-3 text-center">Dsp</th>
                  <th className="px-3 py-3 text-center">Thf</th>
                  <th className="px-3 py-3 text-center">Pmb</th>
                  <th className="px-3 py-3 text-center">Rerata Akhir</th>
                  <th className="px-3 py-3 text-center">Tuntas KKTP</th>
                  <th className="px-4 py-3 text-center">Kunci</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classComparison.map((cls) => (
                  <tr key={cls.classId}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{cls.className}</td>
                    <td className="px-3 py-3 text-center">{cls.studentCount}</td>
                    <td className="px-3 py-3 text-center text-slate-500">{cls.btdCount}</td>
                    <td className="px-3 py-3 text-center">{fmt(cls.averageAcademic)}</td>
                    <td className="px-3 py-3 text-center">{fmt(cls.averageAttitude)}</td>
                    <td className="px-3 py-3 text-center">{fmt(cls.averageDiscipline)}</td>
                    <td className="px-3 py-3 text-center">{fmt(cls.averageTahfidz)}</td>
                    <td className="px-3 py-3 text-center">{fmt(cls.averageHabituation)}</td>
                    <td className="px-3 py-3 text-center font-bold text-toska-700">{fmt(cls.averageFinal)}</td>
                    <td className="px-3 py-3 text-center">{cls.kktpPassRatePct !== null ? `${cls.kktpPassRatePct}%` : 'BTD'}</td>
                    <td className="px-4 py-3 text-center text-xs font-semibold">
                      {cls.finalizedCount}/{cls.studentCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-4 py-3">
              <h3 className="text-sm font-bold text-slate-900">Rekap Nilai Semester {semester} — {selectedClassLabel}</h3>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Peserta Didik</th>
                  <th className="px-3 py-3 text-center">Akd</th>
                  <th className="px-3 py-3 text-center">Skp</th>
                  <th className="px-3 py-3 text-center">Dsp</th>
                  <th className="px-3 py-3 text-center">Thf</th>
                  <th className="px-3 py-3 text-center">Pmb</th>
                  <th className="px-3 py-3 text-center">Akhir</th>
                  <th className="px-3 py-3 text-center">Pred</th>
                  <th className="px-4 py-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {semesterRows.map((row) => (
                  <tr key={row.student.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{row.student.fullName}</div>
                      <div className="text-xs text-slate-500">{row.className}</div>
                    </td>
                    <td className="px-3 py-2.5 text-center">{fmt(row.components.academic.score)}</td>
                    <td className="px-3 py-2.5 text-center">{fmt(row.components.attitude.score)}</td>
                    <td className="px-3 py-2.5 text-center">{fmt(row.components.discipline.score)}</td>
                    <td className="px-3 py-2.5 text-center">{fmt(row.components.tahfidz.score)}</td>
                    <td className="px-3 py-2.5 text-center">{fmt(row.components.habituation.score)}</td>
                    <td className="px-3 py-2.5 text-center font-bold text-toska-700">{fmt(row.calc.finalScore)}</td>
                    <td className="px-3 py-2.5 text-center font-semibold">{row.calc.predicateCode}</td>
                    <td className="px-4 py-2.5 text-center text-xs font-semibold">
                      {row.status === 'finalized' ? 'Final' : row.status === 'approved' ? 'Disetujui' : row.status === 'draft' ? 'Draf' : 'Belum'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== 3. ANNUAL RECAP ==================== */}
      {subTab === 'annual' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-4 py-3">
            <h3 className="text-sm font-bold text-slate-900">
              Rekap Tahunan Tahun Pelajaran {academicYearName} (Ganjil &amp; Genap)
            </h3>
            <p className="text-xs text-slate-500">
              Rerata tahunan hanya dihitung dari semester yang memiliki data (BTD tidak pernah diubah menjadi nol).
            </p>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Peserta Didik</th>
                <th className="px-3 py-3 text-center">Ganjil</th>
                <th className="px-3 py-3 text-center">Genap</th>
                <th className="px-3 py-3 text-center">Rerata Thn</th>
                <th className="px-3 py-3 text-center">Pred</th>
                <th className="px-3 py-3 text-center">Tren</th>
                <th className="px-4 py-3">Deskripsi Faktual Tahunan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {annualRows.map((r) => (
                <tr key={r.student.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{r.student.fullName}</div>
                    <div className="text-xs text-slate-500">{r.className}</div>
                  </td>
                  <td className="px-3 py-3 text-center">{fmt(r.ganjilScore)}</td>
                  <td className="px-3 py-3 text-center">{fmt(r.genapScore)}</td>
                  <td className="px-3 py-3 text-center font-bold text-toska-700">{fmt(r.annualAverage)}</td>
                  <td className="px-3 py-3 text-center font-semibold">{r.annualPredicateCode}</td>
                  <td className="px-3 py-3 text-center text-xs font-semibold">
                    {r.progressionDelta === null ? '—' : r.progressionDelta > 0 ? (
                      <span className="text-emerald-700">+{r.progressionDelta}</span>
                    ) : r.progressionDelta < 0 ? (
                      <span className="text-rose-700">{r.progressionDelta}</span>
                    ) : '0'}
                  </td>
                  <td className="max-w-md px-4 py-3 text-xs leading-relaxed text-slate-600">
                    {r.annualDescription}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ==================== 4. FIVE-PILLAR ANALYTICS ==================== */}
      {subTab === 'analytics' && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <DistributionCard stats={analytics.overall} />
            <DistributionCard stats={analytics.academic} />
            <DistributionCard stats={analytics.attitude} />
            <DistributionCard stats={analytics.discipline} />
            <DistributionCard stats={analytics.tahfidz} />
            <DistributionCard stats={analytics.habituation} />
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h4 className="text-sm font-bold text-slate-900">Ringkasan Presensi &amp; Disiplin</h4>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div>Hadir: <strong>{analytics.attendanceTotals.hadir}</strong></div>
                <div>Sakit (Sah): <strong>{analytics.attendanceTotals.sakit}</strong></div>
                <div>Izin Sah: <strong>{analytics.attendanceTotals.izinSah}</strong></div>
                <div>Alpa: <strong className="text-rose-700">{analytics.attendanceTotals.alpa}</strong></div>
                <div>Terlambat: <strong className="text-amber-700">{analytics.attendanceTotals.terlambat}</strong></div>
                <div>Siswa Berdata: <strong>{analytics.attendanceTotals.studentsWithAttendance}</strong></div>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h4 className="text-sm font-bold text-slate-900">Ringkasan Tahfidz Digital</h4>
              <div className="mt-3 space-y-1.5 text-xs">
                <div>Total Ayat Unik Lulus: <strong>{analytics.tahfidzTotals.totalUniquePassedVerses}</strong></div>
                <div>Setoran / Murajaah: <strong>{analytics.tahfidzTotals.totalSetoranEntries} / {analytics.tahfidzTotals.totalMurajaahEntries}</strong></div>
                <div>Siswa Memiliki Setoran: <strong>{analytics.tahfidzTotals.studentsWithTahfidz}</strong></div>
                <div>Antrean Belum Sinkron: <strong className={analytics.tahfidzTotals.totalUnsyncedQueue > 0 ? 'text-amber-700' : 'text-emerald-700'}>{analytics.tahfidzTotals.totalUnsyncedQueue}</strong></div>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h4 className="text-sm font-bold text-slate-900">Kegiatan Pembiasaan Terbanyak</h4>
              {analytics.habituationTotals.topActivities.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">Belum ada catatan pembiasaan (BTD).</p>
              ) : (
                <ul className="mt-3 space-y-1.5 text-xs">
                  {analytics.habituationTotals.topActivities.map((act) => (
                    <li key={act.name} className="flex justify-between gap-2">
                      <span className="truncate text-slate-700">{act.name}</span>
                      <strong className="shrink-0 text-toska-700">{act.count}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 5. ARCHIVE & LOCK ==================== */}
      {subTab === 'archive_lock' && (
        <div className="space-y-5">
          {/* Lock Panel */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Penguncian Nilai Final Rapor</h3>
                <p className="text-xs text-slate-500">
                  Finalisasi: <strong>{analytics.completeness.finalizedCount}/{analytics.totalStudents}</strong> terkunci •{' '}
                  <strong>{readyToLockRows.length}</strong> siap dikunci •{' '}
                  <strong>{analytics.completeness.draftCount}</strong> masih draf.
                </p>
              </div>
              {canEdit && readyToLockRows.length > 0 && (
                <button
                  type="button"
                  disabled={!isOnline || saving}
                  onClick={() => void handleBulkLock()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" /> Kunci {readyToLockRows.length} Nilai yang Disetujui
                </button>
              )}
            </div>

            {isBootstrappedAdmin && analytics.completeness.finalizedCount > 0 && (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold text-slate-700">Rapor Terkunci (Admin Utama dapat membuka kembali dengan alasan resmi):</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {semesterRows
                    .filter((r) => r.status === 'finalized' && r.savedReport)
                    .map((r) => (
                      <div key={r.student.id} className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-xs">
                        <div>
                          <div className="font-semibold text-slate-900">{r.student.fullName}</div>
                          <div className="text-emerald-800">Nilai {fmt(r.savedReport?.finalScore)} • Rev #{r.savedReport?.revisionNumber}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setReopenTarget(r.savedReport);
                            setReopenReason('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-50"
                        >
                          <LockOpen className="h-3 w-3" /> Buka
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>

          {/* Archive History */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Arsip Dokumen Laporan PAI Gradebook</h3>
                <p className="text-xs text-slate-500">Tersimpan di koleksi Arsip Dokumen resmi sekolah.</p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={() => openArchiveDialog(semester)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
                >
                  <Archive className="h-3.5 w-3.5" /> Buat Arsip Baru
                </button>
              )}
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Nomor Arsip</th>
                  <th className="px-3 py-3">Judul Dokumen</th>
                  <th className="px-3 py-3 text-center">Periode</th>
                  <th className="px-3 py-3 text-center">Tanggal</th>
                  <th className="px-4 py-3">Catatan Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {gradebookArchives.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                      Belum ada arsip laporan PAI Gradebook yang disimpan pada tahun pelajaran ini.
                    </td>
                  </tr>
                ) : (
                  gradebookArchives.map((docItem) => (
                    <tr key={docItem.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-toska-800">
                        {docItem.documentNumber || '-'}
                      </td>
                      <td className="px-3 py-3 text-xs font-semibold text-slate-900">
                        {docItem.title}
                      </td>
                      <td className="px-3 py-3 text-center text-xs uppercase text-slate-600">
                        {docItem.semester}
                      </td>
                      <td className="px-3 py-3 text-center text-xs text-slate-600">
                        {docItem.documentDate || '-'}
                      </td>
                      <td className="max-w-sm px-4 py-3 text-xs text-slate-600">
                        {docItem.notes || '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== ARCHIVE MODAL ==================== */}
      <Modal
        open={archiveModalOpen}
        onClose={() => setArchiveModalOpen(false)}
        title="Arsipkan Laporan PAI Integrated Gradebook"
        description="Simpan catatan resmi laporan beserta metadata audit ke koleksi Arsip Dokumen sekolah."
        size="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Judul Arsip</label>
            <input
              type="text"
              value={archiveTitle}
              onChange={(e) => setArchiveTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Periode Arsip</label>
            <select
              value={archiveScope}
              onChange={(e) => setArchiveScope(e.target.value as ReportPeriodScope)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ganjil">Semester Ganjil</option>
              <option value="genap">Semester Genap</option>
              <option value="tahunan">Tahunan (Ganjil &amp; Genap)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Ringkasan Audit / Catatan</label>
            <textarea
              rows={3}
              value={archiveNotes}
              onChange={(e) => setArchiveNotes(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setArchiveModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveArchive()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-toska-600 px-4 py-2 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" /> Simpan ke Arsip
            </button>
          </div>
        </div>
      </Modal>

      {/* ==================== ADMIN REOPEN MODAL ==================== */}
      <Modal
        open={Boolean(reopenTarget)}
        onClose={() => setReopenTarget(null)}
        title="Buka Kunci Nilai Final (Admin Utama)"
        description={reopenTarget ? `Membuka kembali status Final milik ${reopenTarget.studentName} untuk revisi.` : ''}
        size="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Alasan Pembukaan Kunci (Wajib)</label>
            <textarea
              rows={3}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Contoh: Koreksi susulan berdasarkan berita acara..."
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
              disabled={saving || reopenReason.trim().length < 3}
              onClick={() => void handleReopen()}
              className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              Buka Kunci
            </button>
          </div>
        </div>
      </Modal>

      {/* ==================== PRINTABLE A4 PREVIEW ==================== */}
      {printMode && (
        <GradebookReportPrintView
          mode={printMode}
          school={school}
          academicYearName={academicYearName}
          periodScope={printMode === 'annual' ? 'tahunan' : semester}
          classLabel={selectedClassLabel}
          teacherFallbackName={actorName}
          weights={activeResolved.values}
          configVersion={activeResolved.version}
          analytics={analytics}
          selectedRow={selectedRow}
          semesterRows={semesterRows}
          annualRows={annualRows}
          archiveNumber={archiveNumber}
          onClose={() => setPrintMode(null)}
        />
      )}
    </div>
  );
}
