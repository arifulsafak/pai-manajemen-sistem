import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookMarked,
  CheckCircle2,
  ClipboardCopy,
  CloudOff,
  Download,
  FileSpreadsheet,
  FileText,
  Pencil,
  Printer,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { EmptyState } from '../../components/StateViews';
import { Modal } from '../../components/Modal';
import {
  ROMAN_GRADE,
  TAHFIDZ_ENTRY_LABELS,
  TAHFIDZ_PREDICATE_LABELS,
  TAHFIDZ_STATUS_LABELS,
} from '../../utils/constants';
import { getLocalTodayIso } from '../../utils/attendanceUtils';
import { detectLabelingTerms } from '../../utils/attitudeUtils';
import {
  HABITUATION_ACTIVITY_PRESETS,
  HABITUATION_STATUS_LABELS,
} from '../../utils/gradeImportUtils';
import {
  HABITUATION_QUALITY_LABELS,
  HABITUATION_QUICK_EVIDENCE,
  buildIntegratedTahfidzHabituationRecap,
  computeStage4OverviewStats,
  validateHabituationEntry,
  type IntegratedStudentStage4Row,
  type TahfidzPeriodScope,
} from '../../utils/tahfidzHabituationUtils';
import { exportTahfidzHabituationRecapToExcel } from '../../utils/assessmentExcel';
import {
  deleteHabituationRecord,
  saveHabituationRecord,
} from '../../repositories/gradeImportRepository';
import type {
  AppRoute,
  ClassRoom,
  GradeImportCategory,
  HabituationParticipationStatus,
  HabituationRecord,
  OfflineQueueItem,
  SemesterType,
  Student,
  TahfidzRecord,
  TahfidzTarget,
} from '../../types';

type Stage4SubTab = 'recap' | 'tahfidz' | 'habituation' | 'descriptions';

interface GradebookTahfidzHabituationTabProps {
  schoolId: string;
  academicYearId: string;
  academicYearName: string;
  semester: SemesterType;
  onSemesterChange: (s: SemesterType) => void;
  classes: ClassRoom[];
  students: Student[];
  tahfidzTargets: TahfidzTarget[];
  tahfidzRecords: TahfidzRecord[];
  habituationRecords: HabituationRecord[];
  syncItems?: OfflineQueueItem[];
  isSyncing?: boolean;
  onSyncNow?: () => Promise<{ synced: number; failed: number; conflicts: number }>;
  actorUid: string;
  canEdit: boolean;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onOpenImportPreset: (preset: {
    category: GradeImportCategory;
    classId: string;
    semester: SemesterType;
  }) => void;
  onNavigate: (route: AppRoute) => void;
}

interface BulkHabituationDraft {
  checked: boolean;
  participationStatus: HabituationParticipationStatus;
  frequency: number;
  qualityScore: string;
  notes: string;
}

function getStatusBadgeClass(status: HabituationParticipationStatus): string {
  switch (status) {
    case 'rutin':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'sering':
      return 'bg-toska-50 text-toska-800 border-toska-200';
    case 'mulai':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'perlu_bimbingan':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export function GradebookTahfidzHabituationTab({
  schoolId,
  academicYearId,
  academicYearName,
  semester,
  onSemesterChange,
  classes,
  students,
  tahfidzTargets,
  tahfidzRecords,
  habituationRecords,
  syncItems = [],
  isSyncing = false,
  onSyncNow,
  actorUid,
  canEdit,
  isOnline,
  onRefresh,
  onOpenImportPreset,
  onNavigate,
}: GradebookTahfidzHabituationTabProps) {
  const { showToast } = useToast();

  const sortedClasses = useMemo(
    () =>
      [...classes].sort(
        (a, b) => a.grade - b.grade || a.name.localeCompare(b.name, 'id')
      ),
    [classes]
  );

  const [subTab, setSubTab] = useState<Stage4SubTab>('recap');
  const [periodScope, setPeriodScope] = useState<TahfidzPeriodScope>(semester);
  const [classId, setClassId] = useState<string>(sortedClasses[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'lengkap' | 'sebagian' | 'btd'>('all');
  const [detailRow, setDetailRow] = useState<IntegratedStudentStage4Row | null>(null);

  // Habituation form state (individual & bulk)
  const [habMode, setHabMode] = useState<'individual' | 'bulk'>('individual');
  const [editingHabId, setEditingHabId] = useState<string | null>(null);
  const [habStudentId, setHabStudentId] = useState('');
  const [habActivity, setHabActivity] = useState<string>(HABITUATION_ACTIVITY_PRESETS[0]);
  const [habDate, setHabDate] = useState(getLocalTodayIso());
  const [habStatus, setHabStatus] = useState<HabituationParticipationStatus>('rutin');
  const [habFreq, setHabFreq] = useState<number>(1);
  const [habQuality, setHabQuality] = useState<string>('3');
  const [habNotes, setHabNotes] = useState('');
  const [habSaving, setHabSaving] = useState(false);

  // Bulk habituation drafts
  const [bulkActivity, setBulkActivity] = useState<string>(HABITUATION_ACTIVITY_PRESETS[0]);
  const [bulkDate, setBulkDate] = useState(getLocalTodayIso());
  const [bulkDefaultStatus, setBulkDefaultStatus] =
    useState<HabituationParticipationStatus>('rutin');
  const [bulkDefaultFreq, setBulkDefaultFreq] = useState<number>(1);
  const [bulkDefaultQuality, setBulkDefaultQuality] = useState<string>('3');
  const [bulkDrafts, setBulkDrafts] = useState<Record<string, BulkHabituationDraft>>({});
  const [bulkSaving, setBulkSaving] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<HabituationRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeClass =
    sortedClasses.find((c) => c.id === classId) || sortedClasses[0] || null;
  const activeClassId = activeClass?.id || '';

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.isActive && s.currentClassId === activeClassId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id')),
    [students, activeClassId]
  );

  const activeHabStudent =
    classStudents.find((s) => s.id === habStudentId) || classStudents[0] || null;

  const integratedRows = useMemo(
    () =>
      buildIntegratedTahfidzHabituationRecap({
        students,
        classes: sortedClasses,
        tahfidzTargets,
        tahfidzRecords,
        habituationRecords,
        syncItems,
        academicYearId,
        periodScope,
        classIdFilter: classId || undefined,
      }),
    [
      students,
      sortedClasses,
      tahfidzTargets,
      tahfidzRecords,
      habituationRecords,
      syncItems,
      academicYearId,
      periodScope,
      classId,
    ]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return integratedRows.filter((row) => {
      if (statusFilter !== 'all' && row.dataStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        row.studentName.toLowerCase().includes(q) ||
        row.nis.toLowerCase().includes(q) ||
        row.nisn.toLowerCase().includes(q)
      );
    });
  }, [integratedRows, searchQuery, statusFilter]);

  const stats = useMemo(
    () => computeStage4OverviewStats(integratedRows),
    [integratedRows]
  );

  const habLabelWarnings = useMemo(() => detectLabelingTerms(habNotes), [habNotes]);

  const scopedHabList = useMemo(() => {
    const inPeriod = (sem: SemesterType) =>
      periodScope === 'tahunan' || sem === periodScope;
    return habituationRecords
      .filter(
        (h) =>
          inPeriod(h.semester) &&
          (!classId || h.classId === classId)
      )
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return a.studentName.localeCompare(b.studentName, 'id');
      });
  }, [habituationRecords, periodScope, classId]);

  const periodLabel =
    periodScope === 'tahunan'
      ? 'Satu Tahun Pelajaran'
      : periodScope === 'ganjil'
        ? 'Semester Ganjil'
        : 'Semester Genap';
  const classLabel = activeClass ? activeClass.name : 'Semua Kelas';

  const canWrite = canEdit && isOnline;

  function handlePeriodChange(val: TahfidzPeriodScope) {
    setPeriodScope(val);
    if (val === 'ganjil' || val === 'genap') {
      onSemesterChange(val);
    }
  }

  async function handleTriggerSync() {
    if (!onSyncNow) return;
    if (!isOnline) {
      showToast({
        type: 'warning',
        title: 'Sedang offline',
        description: 'Sambungkan internet terlebih dahulu untuk menyinkronkan antrean Tahfidz.',
      });
      return;
    }
    try {
      const res = await onSyncNow();
      await onRefresh();
      showToast({
        type: res.failed + res.conflicts > 0 ? 'warning' : 'success',
        title: 'Sinkronisasi selesai',
        description: `${res.synced} berhasil, ${res.failed} gagal, ${res.conflicts} konflik.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyinkronkan',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    }
  }

  function handleExportExcel() {
    if (integratedRows.length === 0) {
      showToast({ type: 'warning', title: 'Belum ada data untuk diekspor.' });
      return;
    }
    exportTahfidzHabituationRecapToExcel({
      rows: filteredRows.length > 0 ? filteredRows : integratedRows,
      yearName: academicYearName,
      periodLabel,
      classLabel,
    });
    showToast({
      type: 'success',
      title: 'Excel berhasil diunduh',
      description: 'Berisi 4 sheet: Rekap, Kuantitas & Kualitas, Setoran, dan Bukti Pembiasaan.',
    });
  }

  async function handleCopyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast({
        type: 'success',
        title: 'Tersalin',
        description: `${label} disalin ke papan klip.`,
      });
    } catch {
      showToast({
        type: 'warning',
        title: 'Salin manual diperlukan',
        description: 'Browser membatasi akses papan klip otomatis.',
      });
    }
  }

  function resetHabForm() {
    setEditingHabId(null);
    setHabStatus('rutin');
    setHabFreq(1);
    setHabQuality('3');
    setHabNotes('');
  }

  function startEditHab(record: HabituationRecord) {
    setHabMode('individual');
    setEditingHabId(record.id);
    setClassId(record.classId);
    setHabStudentId(record.studentId);
    setHabActivity(record.activityName);
    setHabDate(record.date);
    setHabStatus(record.participationStatus);
    setHabFreq(record.frequency);
    setHabQuality(record.qualityScore === null ? '' : String(record.qualityScore));
    setHabNotes(record.notes);
    setSubTab('habituation');
  }

  async function handleSaveHabIndividual(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite || !activeClass || !activeHabStudent) return;
    const parsedQuality =
      habStatus === 'btd' || !habQuality ? null : Number(habQuality);
    const validation = validateHabituationEntry({
      activityName: habActivity,
      date: habDate,
      participationStatus: habStatus,
      frequency: Math.round(habFreq),
      qualityScore: parsedQuality,
      notes: habNotes,
    });
    if (!validation.valid) {
      const firstErr = Object.values(validation.errors)[0];
      showToast({ type: 'error', title: 'Data belum valid', description: firstErr });
      return;
    }

    setHabSaving(true);
    try {
      const res = await saveHabituationRecord(
        schoolId,
        academicYearId,
        actorUid,
        {
          semester,
          classRoom: activeClass,
          student: activeHabStudent,
          activityName: habActivity.trim(),
          date: habDate,
          participationStatus: habStatus,
          frequency: habStatus === 'btd' ? 0 : Math.round(habFreq),
          qualityScore: parsedQuality,
          notes: habNotes.trim(),
          source: 'manual',
        },
        editingHabId || undefined
      );
      await onRefresh();
      resetHabForm();
      showToast({
        type: 'success',
        title: res.mode === 'updated' ? 'Pembiasaan diperbarui' : 'Pembiasaan tersimpan',
        description: `${habActivity.trim()} untuk ${activeHabStudent.fullName}.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan pembiasaan',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan server.',
      });
    } finally {
      setHabSaving(false);
    }
  }

  function applyBulkPresetToAll() {
    const next: Record<string, BulkHabituationDraft> = {};
    for (const stu of classStudents) {
      next[stu.id] = {
        checked: true,
        participationStatus: bulkDefaultStatus,
        frequency: bulkDefaultStatus === 'btd' ? 0 : bulkDefaultFreq,
        qualityScore: bulkDefaultStatus === 'btd' ? '' : bulkDefaultQuality,
        notes: bulkDrafts[stu.id]?.notes || '',
      };
    }
    setBulkDrafts(next);
  }

  function getBulkDraft(studentId: string): BulkHabituationDraft {
    return (
      bulkDrafts[studentId] || {
        checked: true,
        participationStatus: bulkDefaultStatus,
        frequency: bulkDefaultStatus === 'btd' ? 0 : bulkDefaultFreq,
        qualityScore: bulkDefaultStatus === 'btd' ? '' : bulkDefaultQuality,
        notes: '',
      }
    );
  }

  function updateBulkDraft(studentId: string, patch: Partial<BulkHabituationDraft>) {
    setBulkDrafts((prev) => {
      const current = getBulkDraft(studentId);
      return {
        ...prev,
        [studentId]: { ...current, ...patch },
      };
    });
  }

  async function handleSaveBulkHabituation() {
    if (!canWrite || !activeClass || classStudents.length === 0) return;
    if (bulkActivity.trim().length < 2) {
      showToast({ type: 'warning', title: 'Nama kegiatan minimal 2 karakter.' });
      return;
    }
    const targets = classStudents.filter((s) => getBulkDraft(s.id).checked);
    if (targets.length === 0) {
      showToast({ type: 'warning', title: 'Pilih minimal satu peserta didik.' });
      return;
    }

    setBulkSaving(true);
    let saved = 0;
    let failed = 0;
    try {
      for (const stu of targets) {
        const d = getBulkDraft(stu.id);
        const parsedQuality =
          d.participationStatus === 'btd' || !d.qualityScore
            ? null
            : Number(d.qualityScore);
        const check = validateHabituationEntry({
          activityName: bulkActivity,
          date: bulkDate,
          participationStatus: d.participationStatus,
          frequency: d.participationStatus === 'btd' ? 0 : Math.round(d.frequency),
          qualityScore: parsedQuality,
          notes: d.notes,
        });
        if (!check.valid) {
          failed += 1;
          continue;
        }
        try {
          await saveHabituationRecord(schoolId, academicYearId, actorUid, {
            semester,
            classRoom: activeClass,
            student: stu,
            activityName: bulkActivity.trim(),
            date: bulkDate,
            participationStatus: d.participationStatus,
            frequency: d.participationStatus === 'btd' ? 0 : Math.round(d.frequency),
            qualityScore: parsedQuality,
            notes: d.notes.trim(),
            source: 'manual',
          });
          saved += 1;
        } catch {
          failed += 1;
        }
      }
      await onRefresh();
      showToast({
        type: failed > 0 ? 'warning' : 'success',
        title: 'Penyimpanan massal selesai',
        description: `${saved} siswa tersimpan${failed > 0 ? `, ${failed} gagal/tidak valid` : ''}.`,
      });
    } finally {
      setBulkSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !canWrite) return;
    setDeleting(true);
    try {
      await deleteHabituationRecord(schoolId, deleteTarget.id);
      await onRefresh();
      setDeleteTarget(null);
      showToast({ type: 'success', title: 'Catatan pembiasaan dihapus.' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus catatan',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan server.',
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Live Integration & Sync Banner */}
      <div className="rounded-2xl border border-toska-200 bg-toska-50/70 p-4 sm:p-5 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-2.5 py-1 text-[11px] font-semibold text-white">
                <BookMarked className="h-3.5 w-3.5" />
                Integrasi Langsung Jurnal Tahfidz Digital
              </span>
              {stats.totalUnsyncedTahfidzQueue > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                  <CloudOff className="h-3.5 w-3.5" />
                  {stats.totalUnsyncedTahfidzQueue} Menunggu Sinkronisasi
                  {stats.failedOrConflictSyncCount > 0 &&
                    ` (${stats.failedOrConflictSyncCount} gagal/konflik)`}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Tersinkronisasi (0 antrean tertunda)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Seluruh setoran &amp; murajaah diambil otomatis dari{' '}
              <strong className="text-slate-800">Jurnal Tahfidz Digital</strong> (
              {tahfidzRecords.length} catatan · {tahfidzTargets.length} target) tanpa input ulang.
              Catatan offline yang belum terkonfirmasi server tidak dicampur ke rata-rata nilai
              hingga sinkronisasi berhasil.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {stats.totalUnsyncedTahfidzQueue > 0 && onSyncNow && (
              <button
                type="button"
                onClick={() => void handleTriggerSync()}
                disabled={isSyncing || !isOnline}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('tahfidz')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-toska-300 bg-white px-3.5 py-2 text-xs font-semibold text-toska-800 hover:bg-toska-50"
            >
              Buka Jurnal Tahfidz
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenImportPreset({
                  category: 'tahfidz',
                  classId: activeClassId,
                  semester,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Impor Tahfidz
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenImportPreset({
                  category: 'pembiasaan',
                  classId: activeClassId,
                  semester,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Impor Pembiasaan
            </button>
          </div>
        </div>
      </div>

      {!canEdit && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
          Mode baca saja: hanya <strong>Guru PAI aktif</strong> pada sekolah ini (atau Admin Utama)
          yang dapat menambah, mengubah, atau menghapus catatan pembiasaan.
        </div>
      )}

      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 print:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label htmlFor="s4-period" className="block text-xs font-medium text-slate-600 mb-1">
              Periode Penilaian
            </label>
            <select
              id="s4-period"
              value={periodScope}
              onChange={(e) => handlePeriodChange(e.target.value as TahfidzPeriodScope)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="ganjil">Semester Ganjil</option>
              <option value="genap">Semester Genap</option>
              <option value="tahunan">Satu Tahun Pelajaran</option>
            </select>
          </div>
          <div>
            <label htmlFor="s4-class" className="block text-xs font-medium text-slate-600 mb-1">
              Kelas
            </label>
            <select
              id="s4-class"
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                setHabStudentId('');
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="">Semua Kelas (I–VI)</option>
              {sortedClasses.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} (Fase {cls.phase})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="s4-search" className="block text-xs font-medium text-slate-600 mb-1">
              Cari Peserta Didik
            </label>
            <div className="relative">
              <Search className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="s4-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nama, NIS, atau NISN..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-sm text-slate-800 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak A4
            </button>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Kuantitas Hafalan</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {stats.totalPassedUniqueVerses}{' '}
            <span className="text-xs font-normal text-slate-500">ayat unik</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {stats.totalSetoranEntries} setoran · {stats.totalMurajaahEntries} murajaah
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Kualitas Rata-rata</p>
          <p className="mt-1.5 text-2xl font-bold text-toska-700 font-mono tabular-nums">
            {stats.averageQuality100 !== null ? stats.averageQuality100 : 'BTD'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {stats.studentsWithTahfidz}/{stats.totalStudents} siswa memiliki setoran
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Capaian Target</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {stats.averageTargetPct !== null ? `${stats.averageTargetPct}%` : 'BTD'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {stats.studentsWithTarget > 0
              ? `${stats.studentsMeetingTarget}/${stats.studentsWithTarget} mencapai target`
              : 'Target kelas belum ditetapkan'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Pembiasaan Keagamaan</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            {stats.averageHabituationQuality4 !== null
              ? `${stats.averageHabituationQuality4}/4`
              : 'BTD'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {stats.studentsWithHabituation}/{stats.totalStudents} siswa ·{' '}
            {stats.totalHabituationRecords} catatan
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 print:hidden">
        {(
          [
            { id: 'recap', label: 'Rekap Terpadu', Icon: Users },
            { id: 'tahfidz', label: 'Kuantitas & Kualitas', Icon: BookMarked },
            { id: 'habituation', label: 'Pencatatan Pembiasaan', Icon: Sparkles },
            { id: 'descriptions', label: 'Deskripsi Perkembangan', Icon: FileText },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Print Header (hidden on screen) */}
      <div className="hidden print:block border-b border-slate-300 pb-3 mb-4">
        <h2 className="text-lg font-bold text-slate-900">
          Rekap Integrasi Tahfidz &amp; Pembiasaan Keagamaan — PAI
        </h2>
        <p className="text-xs text-slate-600">
          SDN 3 Genteng Wetan · {classLabel} · {periodLabel} · TA {academicYearName}
        </p>
      </div>

      {/* SUB-TAB 1: REKAP TERPADU */}
      {subTab === 'recap' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Rekap Tahfidz (Kuantitas &amp; Kualitas) &amp; Pembiasaan
              </h2>
              <p className="text-xs text-slate-500">
                Nilai yang belum tersedia ditampilkan sebagai <strong>BTD</strong> (tidak pernah
                diubah menjadi nol).
              </p>
            </div>
            <select
              aria-label="Filter status kelengkapan data"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'lengkap' | 'sebagian' | 'btd')
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 print:hidden"
            >
              <option value="all">Semua Status ({integratedRows.length})</option>
              <option value="lengkap">Lengkap ({stats.studentsWithBoth})</option>
              <option value="sebagian">Sebagian Data</option>
              <option value="btd">Belum Ada Data / BTD ({stats.studentsBtdAll})</option>
            </select>
          </div>

          {filteredRows.length === 0 ? (
            <EmptyState
              title="Tidak ada peserta didik sesuai filter"
              description="Ubah filter kelas, periode, atau kata kunci pencarian untuk melihat rekap."
            />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full min-w-[780px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-3">Peserta Didik</th>
                      <th className="py-2.5 px-2 text-center">Kuantitas (Ayat / Target)</th>
                      <th className="py-2.5 px-2 text-center">Kualitas (0–100)</th>
                      <th className="py-2.5 px-2 text-center">Pembiasaan</th>
                      <th className="py-2.5 px-2 text-center">Sinkron</th>
                      <th className="py-2.5 pl-2 text-right print:hidden">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.map((row) => (
                      <tr key={row.studentId} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-slate-900">{row.studentName}</p>
                          <p className="text-[11px] text-slate-500">
                            {row.className} · NIS {row.nis || '-'}
                          </p>
                        </td>
                        <td className="py-3 px-2 text-center">
                          {row.quantity.totalEntries === 0 ? (
                            <span className="inline-block rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                              BTD
                            </span>
                          ) : (
                            <div className="text-xs font-mono tabular-nums">
                              <p className="font-semibold text-slate-900">
                                {row.quantity.uniquePassedVerses} ayat unik
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Target:{' '}
                                {row.quantity.targetCompletionPct !== null
                                  ? `${row.quantity.targetCompletionPct}%`
                                  : 'BTD'}
                              </p>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-2 text-center">
                          {row.quality.overallAverage100 === null ? (
                            <span className="inline-block rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                              BTD
                            </span>
                          ) : (
                            <div className="text-xs">
                              <p className="font-mono font-bold text-toska-700">
                                {row.quality.overallAverage100}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {row.quality.predicate
                                  ? TAHFIDZ_PREDICATE_LABELS[row.quality.predicate].split(' ')[0]
                                  : ''}
                              </p>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-2 text-center">
                          {row.habituation.validRecords === 0 ? (
                            <span className="inline-block rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                              BTD
                            </span>
                          ) : (
                            <div className="flex flex-col items-center gap-0.5">
                              <span
                                className={`inline-block rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                                  row.habituation.dominantStatus
                                )}`}
                              >
                                {HABITUATION_STATUS_LABELS[row.habituation.dominantStatus]}
                              </span>
                              <span className="text-[11px] text-slate-500 font-mono">
                                {row.habituation.totalFrequency}× · Q:{' '}
                                {row.habituation.qualityAverage4 ?? 'BTD'}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-2 text-center">
                          {row.sync.totalUnsynced > 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                              <CloudOff className="h-3 w-3" />
                              {row.sync.totalUnsynced}
                            </span>
                          ) : (
                            <span className="text-[11px] text-emerald-700 font-medium">Aman</span>
                          )}
                        </td>
                        <td className="py-3 pl-2 text-right print:hidden">
                          <button
                            type="button"
                            onClick={() => setDetailRow(row)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Detail
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {filteredRows.map((row) => (
                  <div
                    key={row.studentId}
                    className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm text-slate-900">
                          {row.studentName}
                        </p>
                        <p className="text-[11px] text-slate-500">{row.className}</p>
                      </div>
                      {row.sync.totalUnsynced > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          <CloudOff className="h-3 w-3" />
                          {row.sync.totalUnsynced} Antre
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-lg bg-white border border-slate-200 p-2">
                        <p className="text-[10px] text-slate-500">Kuantitas</p>
                        <p className="font-mono font-semibold text-slate-900 mt-0.5">
                          {row.quantity.totalEntries > 0
                            ? `${row.quantity.uniquePassedVerses} ay`
                            : 'BTD'}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white border border-slate-200 p-2">
                        <p className="text-[10px] text-slate-500">Kualitas</p>
                        <p className="font-mono font-semibold text-toska-700 mt-0.5">
                          {row.quality.overallAverage100 ?? 'BTD'}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white border border-slate-200 p-2">
                        <p className="text-[10px] text-slate-500">Pembiasaan</p>
                        <p className="font-mono font-semibold text-slate-900 mt-0.5">
                          {row.habituation.totalFrequency !== null
                            ? `${row.habituation.totalFrequency}×`
                            : 'BTD'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailRow(row)}
                      className="w-full rounded-lg border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Lihat Rincian &amp; Deskripsi
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* SUB-TAB 2: KUANTITAS & KUALITAS TERPISAH */}
      {subTab === 'tahfidz' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Pengolahan Terpisah: Kuantitas Hafalan
              </h2>
              <p className="text-xs text-slate-500">
                Ayat unik lulus dihitung tanpa pengulangan ganda. Murajaah dipisahkan dari
                setoran baru (ziyadah).
              </p>
            </div>
            {filteredRows.length === 0 ? (
              <EmptyState
                title="Tidak ada data siswa"
                description="Pilih kelas atau ubah filter pencarian."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left font-semibold text-slate-500">
                      <th className="py-2.5 pr-3">Peserta Didik</th>
                      <th className="py-2.5 px-2 text-center">Setoran</th>
                      <th className="py-2.5 px-2 text-center">Murajaah</th>
                      <th className="py-2.5 px-2 text-center">Ayat Unik Lulus</th>
                      <th className="py-2.5 px-2 text-center">Total Ayat Setor</th>
                      <th className="py-2.5 px-2">Surah Tuntas</th>
                      <th className="py-2.5 pl-2 text-right">Capaian Target</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.map((r) => (
                      <tr key={`qty-${r.studentId}`} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3 font-semibold text-slate-900">
                          {r.studentName}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums">
                          {r.quantity.setoranCount}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums">
                          {r.quantity.murajaahCount}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-900">
                          {r.quantity.totalEntries > 0 ? r.quantity.uniquePassedVerses : 'BTD'}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono text-slate-600">
                          {r.quantity.totalSubmittedVerses}
                        </td>
                        <td className="py-2.5 px-2 text-slate-700">
                          {r.quantity.completedSurahNames.length > 0
                            ? r.quantity.completedSurahNames.join(', ')
                            : '-'}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono tabular-nums">
                          {r.quantity.targetCompletionPct !== null ? (
                            <span className="font-semibold text-toska-700">
                              {r.quantity.coveredTargetVerses}/{r.quantity.targetVerseCount} (
                              {r.quantity.targetCompletionPct}%)
                            </span>
                          ) : (
                            <span className="text-slate-400">BTD</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Pengolahan Terpisah: Kualitas Hafalan (5 Aspek Rubrik)
              </h2>
              <p className="text-xs text-slate-500">
                Skala 0–100 hasil konversi otomatis dari rubrik 1–4 pada Jurnal Tahfidz Digital.
              </p>
            </div>
            {filteredRows.length === 0 ? (
              <EmptyState
                title="Tidak ada data siswa"
                description="Pilih kelas atau ubah filter pencarian."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left font-semibold text-slate-500">
                      <th className="py-2.5 pr-3">Peserta Didik</th>
                      <th className="py-2.5 px-2 text-center">Lancar</th>
                      <th className="py-2.5 px-2 text-center">Tepat</th>
                      <th className="py-2.5 px-2 text-center">Tajwid</th>
                      <th className="py-2.5 px-2 text-center">Makhraj</th>
                      <th className="py-2.5 px-2 text-center">Adab</th>
                      <th className="py-2.5 px-2 text-center">Setoran / Murajaah</th>
                      <th className="py-2.5 pl-2 text-right">Rata-rata / Predikat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.map((r) => (
                      <tr key={`qual-${r.studentId}`} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3 font-semibold text-slate-900">
                          {r.studentName}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          {r.quality.aspects.fluency.avg100 ?? 'BTD'}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          {r.quality.aspects.accuracy.avg100 ?? 'BTD'}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          {r.quality.aspects.tajwid.avg100 ?? 'BTD'}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          {r.quality.aspects.makhraj.avg100 ?? 'BTD'}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono">
                          {r.quality.aspects.adab.avg100 ?? 'BTD'}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono text-slate-600">
                          {r.quality.setoranAverage100 ?? 'BTD'} /{' '}
                          {r.quality.murajaahAverage100 ?? 'BTD'}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          {r.quality.overallAverage100 !== null ? (
                            <span className="font-mono font-bold text-toska-700">
                              {r.quality.overallAverage100}{' '}
                              <span className="font-sans font-normal text-slate-500">
                                ({r.quality.predicate
                                  ? TAHFIDZ_PREDICATE_LABELS[r.quality.predicate].split(' ')[0]
                                  : ''}
                                )
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-400">BTD</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: PENCATATAN PEMBIASAAN */}
      {subTab === 'habituation' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Pencatatan Pembiasaan Keagamaan
                </h2>
                <p className="text-xs text-slate-500">
                  Catat frekuensi, status partisipasi, kualitas, dan bukti pengamatan faktual.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setHabMode('individual')}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                    habMode === 'individual'
                      ? 'bg-toska-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  Input Individual
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHabMode('bulk');
                    resetHabForm();
                  }}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                    habMode === 'bulk'
                      ? 'bg-toska-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  Input Cepat Per Kelas
                </button>
              </div>
            </div>

            {!activeClass ? (
              <EmptyState
                title="Kelas belum tersedia"
                description="Pilih kelas tertentu di atas untuk mencatat pembiasaan peserta didik."
              />
            ) : habMode === 'individual' ? (
              <form onSubmit={(e) => void handleSaveHabIndividual(e)} className="space-y-4">
                {editingHabId && (
                  <div className="flex items-center justify-between rounded-xl border border-toska-200 bg-toska-50 px-3.5 py-2 text-xs text-toska-800">
                    <span>Sedang mengedit catatan pembiasaan.</span>
                    <button
                      type="button"
                      onClick={resetHabForm}
                      className="font-semibold underline"
                    >
                      Batal Edit
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="s4-hab-stu" className="block text-xs font-medium text-slate-700 mb-1">
                      Peserta Didik ({activeClass.name})
                    </label>
                    <select
                      id="s4-hab-stu"
                      value={activeHabStudent?.id || ''}
                      onChange={(e) => setHabStudentId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900"
                    >
                      {classStudents.length === 0 ? (
                        <option value="">Tidak ada siswa aktif</option>
                      ) : (
                        classStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="s4-hab-act" className="block text-xs font-medium text-slate-700 mb-1">
                      Kegiatan Pembiasaan
                    </label>
                    <input
                      id="s4-hab-act"
                      type="text"
                      list="s4-hab-presets"
                      maxLength={120}
                      value={habActivity}
                      onChange={(e) => setHabActivity(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
                    />
                    <datalist id="s4-hab-presets">
                      {HABITUATION_ACTIVITY_PRESETS.map((p) => (
                        <option key={p} value={p} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label htmlFor="s4-hab-date" className="block text-xs font-medium text-slate-700 mb-1">
                      Tanggal
                    </label>
                    <input
                      id="s4-hab-date"
                      type="date"
                      value={habDate}
                      onChange={(e) => setHabDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="s4-hab-status" className="block text-xs font-medium text-slate-700 mb-1">
                      Status Partisipasi
                    </label>
                    <select
                      id="s4-hab-status"
                      value={habStatus}
                      onChange={(e) =>
                        setHabStatus(e.target.value as HabituationParticipationStatus)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
                    >
                      {(
                        Object.entries(HABITUATION_STATUS_LABELS) as Array<
                          [HabituationParticipationStatus, string]
                        >
                      ).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="s4-hab-freq" className="block text-xs font-medium text-slate-700 mb-1">
                      Frekuensi (Kali)
                    </label>
                    <input
                      id="s4-hab-freq"
                      type="number"
                      min={0}
                      max={366}
                      disabled={habStatus === 'btd'}
                      value={habStatus === 'btd' ? 0 : habFreq}
                      onChange={(e) =>
                        setHabFreq(Math.max(0, Math.min(366, Number(e.target.value) || 0)))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-mono disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="s4-hab-qual" className="block text-xs font-medium text-slate-700 mb-1">
                      Kualitas (1–4 / BTD)
                    </label>
                    <select
                      id="s4-hab-qual"
                      value={habStatus === 'btd' ? '' : habQuality}
                      disabled={habStatus === 'btd'}
                      onChange={(e) => setHabQuality(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm disabled:bg-slate-100"
                    >
                      <option value="">BTD (Belum Ada Data)</option>
                      {([4, 3, 2, 1] as const).map((lvl) => (
                        <option key={lvl} value={String(lvl)}>
                          {lvl} — {HABITUATION_QUALITY_LABELS[lvl]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="s4-hab-notes" className="block text-xs font-medium text-slate-700">
                    Bukti Pengamatan Faktual / Catatan (maks. 400 karakter)
                  </label>
                  <textarea
                    id="s4-hab-notes"
                    rows={2}
                    maxLength={400}
                    value={habNotes}
                    onChange={(e) => setHabNotes(e.target.value)}
                    placeholder="Tuliskan perilaku yang benar-benar diamati tanpa label menghakimi..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {HABITUATION_QUICK_EVIDENCE.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          setHabNotes((prev) =>
                            prev ? `${prev.trim()} ${chip}`.slice(0, 400) : chip
                          )
                        }
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600 hover:border-toska-300 hover:bg-toska-50"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                  {habLabelWarnings.length > 0 && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        Terdeteksi kata pelabelan (<strong>{habLabelWarnings.join(', ')}</strong>).
                        Gunakan deskripsi perilaku faktual yang lebih objektif dan membangun.
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={habSaving || !canWrite || !activeHabStudent}
                    className="inline-flex items-center gap-2 rounded-xl bg-toska-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    {habSaving
                      ? 'Menyimpan...'
                      : editingHabId
                        ? 'Simpan Perubahan'
                        : 'Simpan Pembiasaan'}
                  </button>
                </div>
              </form>
            ) : (
              /* Bulk Class Input */
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                  <div className="lg:col-span-2">
                    <label htmlFor="s4-bulk-act" className="block text-xs font-medium text-slate-700 mb-1">
                      Kegiatan Pembiasaan ({activeClass.name})
                    </label>
                    <input
                      id="s4-bulk-act"
                      type="text"
                      list="s4-hab-presets"
                      maxLength={120}
                      value={bulkActivity}
                      onChange={(e) => setBulkActivity(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="s4-bulk-date" className="block text-xs font-medium text-slate-700 mb-1">
                      Tanggal
                    </label>
                    <input
                      id="s4-bulk-date"
                      type="date"
                      value={bulkDate}
                      onChange={(e) => setBulkDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="s4-bulk-def" className="block text-xs font-medium text-slate-700 mb-1">
                      Status Awal
                    </label>
                    <select
                      id="s4-bulk-def"
                      value={bulkDefaultStatus}
                      onChange={(e) =>
                        setBulkDefaultStatus(e.target.value as HabituationParticipationStatus)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    >
                      {(
                        Object.entries(HABITUATION_STATUS_LABELS) as Array<
                          [HabituationParticipationStatus, string]
                        >
                      ).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <div className="w-20">
                      <label htmlFor="s4-bulk-freq" className="block text-xs font-medium text-slate-700 mb-1">
                        Frek
                      </label>
                      <input
                        id="s4-bulk-freq"
                        type="number"
                        min={0}
                        max={366}
                        value={bulkDefaultFreq}
                        onChange={(e) =>
                          setBulkDefaultFreq(Math.max(0, Math.min(366, Number(e.target.value) || 0)))
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm font-mono"
                      />
                    </div>
                    <div className="flex-1">
                      <label htmlFor="s4-bulk-q" className="block text-xs font-medium text-slate-700 mb-1">
                        Skor
                      </label>
                      <select
                        id="s4-bulk-q"
                        value={bulkDefaultQuality}
                        onChange={(e) => setBulkDefaultQuality(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-sm"
                      >
                        <option value="">BTD</option>
                        <option value="4">4</option>
                        <option value="3">3</option>
                        <option value="2">2</option>
                        <option value="1">1</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={applyBulkPresetToAll}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Terapkan Status Awal ke Semua Siswa
                  </button>
                  <button
                    type="button"
                    disabled={bulkSaving || !canWrite || classStudents.length === 0}
                    onClick={() => void handleSaveBulkHabituation()}
                    className="inline-flex items-center gap-2 rounded-xl bg-toska-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {bulkSaving ? 'Menyimpan...' : 'Simpan Semua Tercentang'}
                  </button>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full min-w-[700px] text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="p-2.5 text-center w-10">Pilih</th>
                        <th className="p-2.5 text-left">Peserta Didik</th>
                        <th className="p-2.5 text-left w-40">Status</th>
                        <th className="p-2.5 text-center w-20">Frek</th>
                        <th className="p-2.5 text-center w-24">Kualitas</th>
                        <th className="p-2.5 text-left">Bukti Faktual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {classStudents.map((stu) => {
                        const d = getBulkDraft(stu.id);
                        return (
                          <tr key={stu.id}>
                            <td className="p-2 text-center">
                              <input
                                type="checkbox"
                                checked={d.checked}
                                aria-label={`Pilih ${stu.fullName}`}
                                onChange={(e) =>
                                  updateBulkDraft(stu.id, { checked: e.target.checked })
                                }
                                className="h-4 w-4 accent-toska-600"
                              />
                            </td>
                            <td className="p-2 font-medium text-slate-900">{stu.fullName}</td>
                            <td className="p-2">
                              <select
                                aria-label={`Status ${stu.fullName}`}
                                value={d.participationStatus}
                                onChange={(e) =>
                                  updateBulkDraft(stu.id, {
                                    participationStatus: e.target
                                      .value as HabituationParticipationStatus,
                                  })
                                }
                                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                              >
                                {(
                                  Object.entries(HABITUATION_STATUS_LABELS) as Array<
                                    [HabituationParticipationStatus, string]
                                  >
                                ).map(([k, label]) => (
                                  <option key={k} value={k}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="p-2 text-center">
                              <input
                                type="number"
                                min={0}
                                max={366}
                                disabled={d.participationStatus === 'btd'}
                                value={d.participationStatus === 'btd' ? 0 : d.frequency}
                                aria-label={`Frekuensi ${stu.fullName}`}
                                onChange={(e) =>
                                  updateBulkDraft(stu.id, {
                                    frequency: Math.max(0, Math.min(366, Number(e.target.value) || 0)),
                                  })
                                }
                                className="w-16 rounded-lg border border-slate-200 px-2 py-1.5 text-center font-mono disabled:bg-slate-100"
                              />
                            </td>
                            <td className="p-2 text-center">
                              <select
                                disabled={d.participationStatus === 'btd'}
                                value={d.participationStatus === 'btd' ? '' : d.qualityScore}
                                aria-label={`Kualitas ${stu.fullName}`}
                                onChange={(e) =>
                                  updateBulkDraft(stu.id, { qualityScore: e.target.value })
                                }
                                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 disabled:bg-slate-100"
                              >
                                <option value="">BTD</option>
                                <option value="4">4</option>
                                <option value="3">3</option>
                                <option value="2">2</option>
                                <option value="1">1</option>
                              </select>
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                maxLength={400}
                                value={d.notes}
                                aria-label={`Bukti ${stu.fullName}`}
                                onChange={(e) =>
                                  updateBulkDraft(stu.id, { notes: e.target.value })
                                }
                                placeholder="Catatan singkat..."
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Saved Habituation History */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Riwayat Pembiasaan Tersimpan ({scopedHabList.length})
            </h3>
            {scopedHabList.length === 0 ? (
              <EmptyState
                title="Belum ada catatan pembiasaan"
                description="Gunakan formulir Input Individual, Input Cepat Per Kelas, atau Impor Excel/CSV untuk menambahkan catatan."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {scopedHabList.slice(0, 60).map((rec) => {
                  const warnings = detectLabelingTerms(rec.notes);
                  return (
                    <div
                      key={rec.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {rec.studentName}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                              rec.participationStatus
                            )}`}
                          >
                            {HABITUATION_STATUS_LABELS[rec.participationStatus]}
                          </span>
                          <span className="text-slate-500 font-mono">
                            {rec.date} · {rec.frequency}× · Kualitas:{' '}
                            {rec.qualityScore ?? 'BTD'}
                          </span>
                        </div>
                        <p className="text-slate-700 font-medium">{rec.activityName}</p>
                        {rec.notes && (
                          <p className="text-slate-500 italic">“{rec.notes}”</p>
                        )}
                        {warnings.length > 0 && (
                          <p className="text-amber-700 text-[11px]">
                            Peringatan bahasa pelabelan: {warnings.join(', ')}
                          </p>
                        )}
                      </div>
                      {canWrite && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditHab(rec)}
                            aria-label={`Edit pembiasaan ${rec.studentName}`}
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            aria-label={`Hapus pembiasaan ${rec.studentName}`}
                            className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: DESKRIPSI PERKEMBANGAN BERBASIS BUKTI */}
      {subTab === 'descriptions' && (
        <div className="space-y-4">
          {filteredRows.length === 0 ? (
            <EmptyState
              title="Tidak ada peserta didik sesuai filter"
              description="Ubah filter kelas atau periode untuk melihat draf deskripsi."
            />
          ) : (
            filteredRows.map((row) => (
              <div
                key={`desc-${row.studentId}`}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {row.studentName}{' '}
                      <span className="font-normal text-slate-500">
                        · {row.className} (Kelas {ROMAN_GRADE[row.grade] || row.grade})
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Status bukti:{' '}
                      {row.dataStatus === 'lengkap'
                        ? 'Lengkap (Tahfidz & Pembiasaan)'
                        : row.dataStatus === 'sebagian'
                          ? 'Sebagian Data'
                          : 'Belum Ada Data (BTD)'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyText(
                        row.description.combinedText,
                        `Deskripsi ${row.studentName}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 self-start sm:self-auto print:hidden"
                  >
                    <ClipboardCopy className="h-3.5 w-3.5" />
                    Salin Narasi
                  </button>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs leading-relaxed">
                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <p className="font-semibold text-slate-800 mb-1">Kuantitas Hafalan</p>
                    <p className="text-slate-600">{row.description.tahfidzQuantityText}</p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <p className="font-semibold text-slate-800 mb-1">Kualitas Hafalan</p>
                    <p className="text-slate-600">{row.description.tahfidzQualityText}</p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <p className="font-semibold text-slate-800 mb-1">Pembiasaan Keagamaan</p>
                    <p className="text-slate-600">{row.description.habituationText}</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailRow)}
        title={detailRow ? `Rincian ${detailRow.studentName}` : ''}
        description={
          detailRow ? `${detailRow.className} · ${periodLabel} · TA ${academicYearName}` : ''
        }
        onClose={() => setDetailRow(null)}
        size="lg"
      >
        {detailRow && (
          <div className="space-y-5 text-xs">
            {detailRow.sync.totalUnsynced > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900 space-y-1.5">
                <p className="font-semibold flex items-center gap-1.5">
                  <CloudOff className="h-4 w-4" />
                  {detailRow.sync.totalUnsynced} catatan Jurnal Tahfidz Digital menunggu sinkronisasi
                </p>
                <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                  {detailRow.sync.items.map((item) => (
                    <li key={item.documentId}>
                      {item.date} · {TAHFIDZ_ENTRY_LABELS[item.entryType]} · {item.surahLabel} (pratinjau {item.scorePreview}) — status: {item.status}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
                <p className="font-bold text-slate-900">Kuantitas Hafalan</p>
                <p className="text-slate-600">
                  Ayat unik lulus: <strong className="font-mono">{detailRow.quantity.uniquePassedVerses}</strong>
                </p>
                <p className="text-slate-600">
                  Setoran / Murajaah: <strong className="font-mono">{detailRow.quantity.setoranCount} / {detailRow.quantity.murajaahCount}</strong>
                </p>
                <p className="text-slate-600">
                  Target: <strong className="font-mono">{detailRow.quantity.targetCompletionPct !== null ? `${detailRow.quantity.coveredTargetVerses}/${detailRow.quantity.targetVerseCount} (${detailRow.quantity.targetCompletionPct}%)` : 'BTD'}</strong>
                </p>
                <p className="text-slate-600">
                  Surah tuntas: {detailRow.quantity.completedSurahNames.join(', ') || '-'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
                <p className="font-bold text-slate-900">Kualitas Hafalan (5 Aspek)</p>
                <p className="text-slate-600">
                  Rata-rata: <strong className="font-mono text-toska-700">{detailRow.quality.overallAverage100 ?? 'BTD'}</strong>
                  {detailRow.quality.predicate
                    ? ` (${TAHFIDZ_PREDICATE_LABELS[detailRow.quality.predicate]})`
                    : ''}
                </p>
                <div className="grid grid-cols-2 gap-1 text-[11px] font-mono text-slate-700">
                  <span>Lancar: {detailRow.quality.aspects.fluency.avg100 ?? 'BTD'}</span>
                  <span>Tepat: {detailRow.quality.aspects.accuracy.avg100 ?? 'BTD'}</span>
                  <span>Tajwid: {detailRow.quality.aspects.tajwid.avg100 ?? 'BTD'}</span>
                  <span>Makhraj: {detailRow.quality.aspects.makhraj.avg100 ?? 'BTD'}</span>
                  <span>Adab: {detailRow.quality.aspects.adab.avg100 ?? 'BTD'}</span>
                </div>
              </div>
            </div>

            <div>
              <p className="font-bold text-slate-900 mb-2">
                Riwayat Setoran Terkonfirmasi ({detailRow.records.length})
              </p>
              {detailRow.records.length === 0 ? (
                <p className="text-slate-500">Belum ada setoran terkonfirmasi.</p>
              ) : (
                <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 px-3">
                  {detailRow.records.map((rec) => (
                    <div key={rec.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-slate-800">
                          {rec.date} · {rec.surahName} : {rec.startVerse}–{rec.endVerse}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {TAHFIDZ_ENTRY_LABELS[rec.entryType]} · {rec.notes || 'Tanpa catatan'}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-slate-800 shrink-0">
                        {rec.averageScore} ({TAHFIDZ_STATUS_LABELS[rec.status]})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="font-bold text-slate-900 mb-2">
                Ringkasan Pembiasaan ({detailRow.habituation.byActivity.length} kegiatan)
              </p>
              {detailRow.habituation.byActivity.length === 0 ? (
                <p className="text-slate-500">Belum ada data pembiasaan (BTD).</p>
              ) : (
                <div className="space-y-1.5">
                  {detailRow.habituation.byActivity.map((act) => (
                    <div
                      key={act.activityName}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
                    >
                      <span className="font-medium text-slate-800">{act.activityName}</span>
                      <span className="text-slate-600 font-mono">
                        {HABITUATION_STATUS_LABELS[act.dominantStatus]} · {act.totalFrequency}× · Q:{' '}
                        {act.qualityAverage4 ?? 'BTD'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-toska-200 bg-toska-50/60 p-3.5 space-y-1">
              <p className="font-bold text-toska-900">Draf Deskripsi Terpadu</p>
              <p className="text-slate-700 leading-relaxed">
                {detailRow.description.combinedText}
              </p>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Hapus Catatan Pembiasaan?"
        description={
          deleteTarget
            ? `Catatan ${deleteTarget.activityName} untuk ${deleteTarget.studentName} pada ${deleteTarget.date} akan dihapus.`
            : ''
        }
        onClose={() => setDeleteTarget(null)}
        size="md"
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void handleConfirmDelete()}
            className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {deleting ? 'Menghapus...' : 'Ya, Hapus'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
