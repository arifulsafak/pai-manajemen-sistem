import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookMarked,
  BookOpen,
  CalendarRange,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock,
  FileText,
  Home,
  Inbox,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useToast } from '../../context/ToastContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import {
  createAdminTask,
  deleteAdminTask,
  listAdminTasks,
  toggleAdminTaskStatus,
} from '../../repositories/adminTaskRepository';
import { listAuditLogs, recordAuditLog } from '../../repositories/auditLogRepository';
import { listStudents } from '../../repositories/studentRepository';
import {
  listTahfidzPracticeNotes,
  listTahfidzRecords,
  listTahfidzTargets,
} from '../../repositories/tahfidzRepository';
import { listMutabaahHomeReports } from '../../repositories/mutabaahHomeRepository';
import { listAssessments } from '../../repositories/assessmentRepository';
import { enqueueOfflineTransaction } from '../../services/offlineQueue';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { Modal } from '../../components/Modal';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import { PageHeader, StatCard, StatusLabel, SurfaceCard } from '../../components/ui';
import { AcademicYearModal } from '../../features/academicYears/AcademicYearModal';
import { TASK_CATEGORY_LABELS } from '../../utils/constants';
import { isTargetActive } from '../../utils/tahfidzProgramUtils';
import { validateAdminTaskForm } from '../../utils/validators';
import { formatIndonesianDate, generateClientTxId } from '../../utils/syncLogic';
import type {
  AdminTask,
  AdminTaskCategory,
  AdminTaskFormInput,
  AppRoute,
  Assessment,
  AssessmentType,
  AuditLog,
  MutabaahHomeReport,
  TahfidzPracticeNote,
  TahfidzRecord,
  TahfidzTarget,
} from '../../types';

interface DashboardPageProps {
  onNavigate: (route: AppRoute) => void;
  onPendingTaskCountChange: (count: number) => void;
  pendingSyncCount: number;
}

type ModuleLoadState = 'loading' | 'ready' | 'unavailable' | 'error';

interface ModuleBoxState<T> {
  status: ModuleLoadState;
  data: T;
  error: string | null;
}

const KELAS_LIST = ['Kelas I', 'Kelas II', 'Kelas III', 'Kelas IV', 'Kelas V', 'Kelas VI'];

const ASSESSMENT_TYPE_SHORT: Record<AssessmentType, string> = {
  diagnostik: 'Diagnostik',
  formatif: 'Formatif',
  sumatif: 'Sumatif',
  praktik: 'Praktik',
  proyek: 'Proyek',
  observasi: 'Observasi',
  portofolio: 'Portofolio',
};

const QUICK_MODULES: Array<{
  route: AppRoute;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    route: 'curriculum',
    label: 'Kurikulum, CP, TP & Prota/Prosem',
    desc: 'Tujuan pembelajaran & pemetaan materi',
    icon: BookOpen,
  },
  {
    route: 'planning',
    label: 'Perencanaan, Jadwal & Modul Ajar',
    desc: 'Kalender akademik & perangkat ajar',
    icon: FileText,
  },
  {
    route: 'journals',
    label: 'Jurnal Mengajar & Presensi',
    desc: 'Catatan harian pertemuan & kehadiran',
    icon: CalendarRange,
  },
  {
    route: 'assessments',
    label: 'Asesmen, Bank Soal & Nilai',
    desc: 'Formatif, sumatif, praktik & skor',
    icon: ClipboardCheck,
  },
  {
    route: 'analysis',
    label: 'Analisis TP & Rekap Kelas',
    desc: 'Ketercapaian tujuan pembelajaran',
    icon: BookOpen,
  },
  {
    route: 'tahfidz',
    label: 'Jurnal Tahfidz Digital',
    desc: 'Target, setoran, murajaah & verifikasi',
    icon: BookMarked,
  },
  {
    route: 'mutabaah',
    label: 'Mutaba’ah & Verifikasi Rumah',
    desc: 'Portal keluarga & kartu cetak mingguan',
    icon: Home,
  },
  {
    route: 'administration',
    label: 'Administrasi, Arsip & Backup',
    desc: 'Dokumen sekolah & pencadangan data',
    icon: FileText,
  },
  {
    route: 'reports',
    label: 'Laporan Terpadu & Cetak A4',
    desc: 'Rekap siap cetak & arsip pelaporan',
    icon: ClipboardCheck,
  },
];

interface TahfidzDashboardData {
  records: TahfidzRecord[];
  targets: TahfidzTarget[];
  practiceNotes: TahfidzPracticeNote[];
  partialWarning: string | null;
}

export function DashboardPage({
  onNavigate,
  onPendingTaskCountChange,
  pendingSyncCount,
}: DashboardPageProps) {
  const { user, profile, school } = useAuth();
  const { academicYears, selectedYear, addAcademicYear } = useAcademicYears();
  const { isOnline } = useOnlineStatus();
  const { showToast } = useToast();

  const schoolId = profile?.schoolId || school?.schoolId || '';
  const isAdmin = profile?.role === 'admin';
  const activeYearId = selectedYear?.id || '';

  // Core dashboard states (isolated via Promise.allSettled)
  const [tasksState, setTasksState] = useState<ModuleBoxState<AdminTask[]>>({
    status: 'loading',
    data: [],
    error: null,
  });
  const [logsState, setLogsState] = useState<ModuleBoxState<AuditLog[]>>({
    status: 'loading',
    data: [],
    error: null,
  });
  const [studentsState, setStudentsState] = useState<
    ModuleBoxState<{ activeCount: number; gradeCounts: Record<number, number> }>
  >({
    status: 'loading',
    data: { activeCount: 0, gradeCounts: {} },
    error: null,
  });

  // Read-only cross-module summaries (OPSI B)
  const [tahfidzState, setTahfidzState] = useState<ModuleBoxState<TahfidzDashboardData>>({
    status: 'loading',
    data: { records: [], targets: [], practiceNotes: [], partialWarning: null },
    error: null,
  });
  const [mutabaahState, setMutabaahState] = useState<ModuleBoxState<MutabaahHomeReport[]>>({
    status: 'loading',
    data: [],
    error: null,
  });
  const [assessmentState, setAssessmentState] = useState<ModuleBoxState<Assessment[]>>({
    status: 'loading',
    data: [],
    error: null,
  });

  const [refreshing, setRefreshing] = useState(false);

  const [yearModalOpen, setYearModalOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskForm, setTaskForm] = useState<AdminTaskFormInput>({
    title: '',
    category: 'administrasi',
    dueDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });
  const [taskErrors, setTaskErrors] = useState<Record<string, string>>({});
  const [savingTask, setSavingTask] = useState(false);

  const loadCoreData = useCallback(async () => {
    if (!schoolId || !profile?.isActive) {
      setTasksState({ status: 'unavailable', data: [], error: null });
      setLogsState({ status: 'unavailable', data: [], error: null });
      setStudentsState({
        status: 'unavailable',
        data: { activeCount: 0, gradeCounts: {} },
        error: null,
      });
      return;
    }

    setTasksState((prev) => ({ ...prev, status: 'loading', error: null }));
    setLogsState((prev) => ({ ...prev, status: 'loading', error: null }));
    setStudentsState((prev) => ({ ...prev, status: 'loading', error: null }));

    const [tasksRes, logsRes, studentsRes] = await Promise.allSettled([
      listAdminTasks(schoolId, activeYearId || undefined),
      listAuditLogs(schoolId, 8),
      listStudents(schoolId),
    ]);

    if (tasksRes.status === 'fulfilled') {
      setTasksState({ status: 'ready', data: tasksRes.value, error: null });
      onPendingTaskCountChange(tasksRes.value.filter((t) => t.status === 'pending').length);
    } else {
      setTasksState({
        status: 'error',
        data: [],
        error: getFriendlyFirebaseError(tasksRes.reason),
      });
    }

    if (logsRes.status === 'fulfilled') {
      setLogsState({ status: 'ready', data: logsRes.value, error: null });
    } else {
      setLogsState({
        status: 'error',
        data: [],
        error: getFriendlyFirebaseError(logsRes.reason),
      });
    }

    if (studentsRes.status === 'fulfilled') {
      const activeList = studentsRes.value.filter((s) => s.status === 'active');
      const gradeCounts: Record<number, number> = {};
      for (const s of activeList) {
        gradeCounts[s.currentGrade] = (gradeCounts[s.currentGrade] || 0) + 1;
      }
      setStudentsState({
        status: 'ready',
        data: { activeCount: activeList.length, gradeCounts },
        error: null,
      });
    } else {
      setStudentsState({
        status: 'error',
        data: { activeCount: 0, gradeCounts: {} },
        error: getFriendlyFirebaseError(studentsRes.reason),
      });
    }
  }, [schoolId, profile?.isActive, activeYearId, onPendingTaskCountChange]);

  const loadModuleSummaries = useCallback(async () => {
    if (!schoolId || !profile?.isActive || !activeYearId) {
      setTahfidzState({
        status: 'unavailable',
        data: { records: [], targets: [], practiceNotes: [], partialWarning: null },
        error: null,
      });
      setMutabaahState({ status: 'unavailable', data: [], error: null });
      setAssessmentState({ status: 'unavailable', data: [], error: null });
      return;
    }

    setTahfidzState((prev) => ({ ...prev, status: 'loading', error: null }));
    setMutabaahState((prev) => ({ ...prev, status: 'loading', error: null }));
    setAssessmentState((prev) => ({ ...prev, status: 'loading', error: null }));

    const [thfRecRes, thfTgtRes, thfNoteRes, mutRepRes, assmtRes] = await Promise.allSettled([
      listTahfidzRecords(schoolId, activeYearId),
      listTahfidzTargets(schoolId, activeYearId),
      listTahfidzPracticeNotes(schoolId, activeYearId),
      listMutabaahHomeReports(schoolId, activeYearId, 300),
      listAssessments(schoolId, activeYearId),
    ]);

    // Tahfidz summary (resilient even if one sub-collection fails)
    if (thfRecRes.status === 'rejected' && thfTgtRes.status === 'rejected') {
      setTahfidzState({
        status: 'error',
        data: { records: [], targets: [], practiceNotes: [], partialWarning: null },
        error: getFriendlyFirebaseError(thfRecRes.reason),
      });
    } else {
      const partialWarning =
        thfRecRes.status === 'rejected'
          ? 'Riwayat setoran belum berhasil dimuat.'
          : thfTgtRes.status === 'rejected'
            ? 'Daftar target belum berhasil dimuat.'
            : null;
      setTahfidzState({
        status: 'ready',
        data: {
          records: thfRecRes.status === 'fulfilled' ? thfRecRes.value : [],
          targets: thfTgtRes.status === 'fulfilled' ? thfTgtRes.value : [],
          practiceNotes: thfNoteRes.status === 'fulfilled' ? thfNoteRes.value : [],
          partialWarning,
        },
        error: null,
      });
    }

    // Mutaba'ah home reports summary
    if (mutRepRes.status === 'fulfilled') {
      setMutabaahState({ status: 'ready', data: mutRepRes.value, error: null });
    } else {
      setMutabaahState({
        status: 'error',
        data: [],
        error: getFriendlyFirebaseError(mutRepRes.reason),
      });
    }

    // Assessments summary
    if (assmtRes.status === 'fulfilled') {
      setAssessmentState({ status: 'ready', data: assmtRes.value, error: null });
    } else {
      setAssessmentState({
        status: 'error',
        data: [],
        error: getFriendlyFirebaseError(assmtRes.reason),
      });
    }
  }, [schoolId, profile?.isActive, activeYearId]);

  const loadAll = useCallback(async () => {
    setRefreshing(true);
    await Promise.allSettled([loadCoreData(), loadModuleSummaries()]);
    setRefreshing(false);
  }, [loadCoreData, loadModuleSummaries]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Derived real metrics — zero fabricated values
  const tasks = tasksState.data;
  const pendingTasks = useMemo(() => tasks.filter((t) => t.status === 'pending'), [tasks]);
  const completedTaskCount = tasks.length - pendingTasks.length;

  const tahfidzSummary = useMemo(() => {
    const { records, targets, practiceNotes } = tahfidzState.data;
    const setoranRecords = records.filter((r) => r.entryType === 'setoran');
    const murajaahRecords = records.filter((r) => r.entryType === 'murajaah');
    const repeatNeededCount = records.filter((r) => r.status === 'ulang').length;
    const activeTargets = targets.filter((t) => isTargetActive(t));
    const readyPracticeCount = practiceNotes.filter(
      (n) => n.practiceStatus === 'siap_disetorkan'
    ).length;
    const latestDate = records[0]?.date || '';
    const uniqueStudentsCount = new Set(records.map((r) => r.studentId)).size;
    return {
      totalRecords: records.length,
      setoranCount: setoranRecords.length,
      murajaahCount: murajaahRecords.length,
      repeatNeededCount,
      activeTargetCount: activeTargets.length,
      readyPracticeCount,
      latestDate,
      uniqueStudentsCount,
    };
  }, [tahfidzState.data]);

  const mutabaahSummary = useMemo(() => {
    const reports = mutabaahState.data;
    const waitingReports = reports.filter((r) => r.status === 'masuk');
    const needsClarificationCount = reports.filter(
      (r) => r.status === 'perlu_klarifikasi'
    ).length;
    const verifiedCount = reports.filter((r) => r.status === 'terverifikasi').length;
    const draftCount = reports.filter((r) => r.status === 'draft').length;
    const portalCount = reports.filter((r) => r.channel === 'PORTAL_ORANG_TUA').length;
    const printedCardCount = reports.filter((r) => r.channel === 'KARTU_CETAK').length;
    return {
      totalReports: reports.length,
      waitingCount: waitingReports.length,
      waitingPreview: waitingReports.slice(0, 3),
      needsClarificationCount,
      verifiedCount,
      draftCount,
      portalCount,
      printedCardCount,
    };
  }, [mutabaahState.data]);

  const assessmentSummary = useMemo(() => {
    const list = assessmentState.data;
    const countsByType: Partial<Record<AssessmentType, number>> = {};
    for (const item of list) {
      countsByType[item.type] = (countsByType[item.type] || 0) + 1;
    }
    const typeRows = (Object.entries(countsByType) as Array<[AssessmentType, number]>).sort(
      (a, b) => b[1] - a[1]
    );
    return {
      total: list.length,
      typeRows,
      recent: list.slice(0, 3),
    };
  }, [assessmentState.data]);

  const maxGradeCount = useMemo(() => {
    const vals = Object.values(studentsState.data.gradeCounts);
    return Math.max(1, ...vals);
  }, [studentsState.data.gradeCounts]);

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    const check = validateAdminTaskForm(taskForm);
    if (!check.valid) {
      setTaskErrors(check.errors);
      return;
    }
    if (!user || !profile || !schoolId) return;

    const ayId = selectedYear?.id || 'umum';
    const clientTxId = generateClientTxId();
    setSavingTask(true);
    setTaskErrors({});

    try {
      if (!isOnline) {
        await enqueueOfflineTransaction({
          clientTxId,
          entityType: 'adminTask',
          operation: 'create',
          schoolId,
          documentId: `task-${clientTxId.slice(0, 12)}`,
          payload: { academicYearId: ayId, input: { ...taskForm } },
          status: 'pending',
          createdAtIso: new Date().toISOString(),
          retries: 0,
        });
        showToast({
          type: 'warning',
          title: 'Tugas masuk antrean offline',
          description: 'Akan disinkronkan saat koneksi kembali.',
        });
      } else {
        const created = await createAdminTask(schoolId, ayId, user.uid, taskForm, clientTxId);
        await recordAuditLog({
          schoolId,
          academicYearId: ayId,
          actorUid: user.uid,
          actorName: profile.displayName,
          actorRole: profile.role,
          action: 'CREATE_TASK',
          entityType: 'adminTask',
          entityId: created.id,
          summary: `Menambahkan tugas administrasi: ${created.title}`,
        });
        showToast({
          type: 'success',
          title: 'Tugas ditambahkan',
          description: created.title,
        });
        await loadCoreData();
      }
      setTaskModalOpen(false);
      setTaskForm({
        title: '',
        category: 'administrasi',
        dueDate: new Date().toISOString().slice(0, 10),
        notes: '',
      });
    } catch (err) {
      setTaskErrors({ form: getFriendlyFirebaseError(err) });
    } finally {
      setSavingTask(false);
    }
  }

  async function handleToggleTask(task: AdminTask) {
    if (!user || !schoolId) return;
    const nextStatus = task.status === 'pending' ? 'completed' : 'pending';
    try {
      await toggleAdminTaskStatus(schoolId, task.id, user.uid, nextStatus);
      await loadCoreData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal memperbarui tugas',
        description: getFriendlyFirebaseError(err),
      });
    }
  }

  async function handleDeleteTask(task: AdminTask) {
    if (!schoolId) return;
    try {
      await deleteAdminTask(schoolId, task.id);
      showToast({ type: 'info', title: 'Tugas dihapus', description: task.title });
      await loadCoreData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus tugas',
        description: getFriendlyFirebaseError(err),
      });
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        breadcrumb={[
          { label: school?.name || 'SDN 3 Genteng Wetan' },
          { label: `NPSN ${school?.npsn || '20525366'}` },
          { label: 'Beranda' },
        ]}
        title="Dashboard Akademik PAI"
        description={
          selectedYear
            ? `Periode ${selectedYear.name} · Semester ${
                selectedYear.activeSemester === 'ganjil' ? 'Ganjil' : 'Genap'
              } · ${selectedYear.curriculumType}`
            : 'Belum ada tahun ajaran aktif. Tambahkan tahun ajaran pertama untuk memulai.'
        }
        action={
          <>
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={refreshing}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-muted transition-colors disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-brand-600"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setYearModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-700 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-brand-600"
              >
                <Plus className="h-4 w-4" />
                Tahun Ajaran
              </button>
            )}
            <button
              type="button"
              onClick={() => setTaskModalOpen(true)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--fig-radius-md)] px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-brand-600 ${
                isAdmin
                  ? 'border border-line-strong bg-surface text-ink hover:bg-surface-muted'
                  : 'bg-brand-600 text-white hover:bg-brand-700'
              }`}
            >
              <Plus className="h-4 w-4" />
              Tugas Administrasi
            </button>
          </>
        }
      />

      {/* Primary KPI row — strictly real values */}
      <section aria-label="Ringkasan utama sekolah" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Peserta Didik Aktif (I–VI)"
          value={
            studentsState.status === 'loading'
              ? '…'
              : studentsState.status === 'error' || studentsState.status === 'unavailable'
                ? '—'
                : studentsState.data.activeCount
          }
          tone="brand"
          icon={<Users className="h-4 w-4" />}
          onClick={() => onNavigate('students')}
          hint={
            studentsState.status === 'error' ? (
              <span className="text-[var(--fig-status-danger-fg)]">Gagal memuat data siswa</span>
            ) : studentsState.status === 'ready' && studentsState.data.activeCount === 0 ? (
              'Belum ada siswa aktif tercatat'
            ) : (
              <span className="font-semibold text-brand-700">Kelola data siswa →</span>
            )
          }
        />

        <StatCard
          label="Tahun Ajaran Tersimpan"
          value={academicYears.length}
          tone="info"
          icon={<CalendarRange className="h-4 w-4" />}
          onClick={() => onNavigate('academic-years')}
          hint={
            selectedYear ? `Aktif: ${selectedYear.name}` : 'Belum ada tahun ajaran aktif'
          }
        />

        <StatCard
          label="Tugas Administrasi Aktif"
          value={
            tasksState.status === 'loading'
              ? '…'
              : tasksState.status === 'error' || tasksState.status === 'unavailable'
                ? '—'
                : pendingTasks.length
          }
          tone="warning"
          icon={<FileText className="h-4 w-4" />}
          hint={
            tasksState.status === 'error' ? (
              <span className="text-[var(--fig-status-danger-fg)]">Gagal memuat tugas</span>
            ) : (
              <span className="tabular-nums">
                {completedTaskCount} selesai dari {tasks.length} tercatat
              </span>
            )
          }
        />

        <StatCard
          label="Antrean Sinkronisasi"
          value={pendingSyncCount}
          tone={pendingSyncCount > 0 ? 'danger' : 'default'}
          icon={<ClipboardCheck className="h-4 w-4" />}
          onClick={() => onNavigate('sync-queue')}
          hint={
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
              {isOnline ? 'Koneksi aktif' : 'Mode offline'}
            </StatusLabel>
          }
        />
      </section>

      {/* Cross-module read-only summaries (OPSI B) */}
      <section aria-label="Ringkasan modul utama" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-ink">
              Ringkasan Lintas Modul
            </h2>
            <p className="text-xs text-ink-muted">
              Ringkasan baca-saja dari data aktual tahun ajaran terpilih tanpa mengubah nilai atau status resmi.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* 1. MUTABA'AH & LAPORAN RUMAH */}
          <SurfaceCard padding="md" className="flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--fig-radius-md)] bg-brand-100 text-brand-700">
                    <Inbox className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-ink">Mutaba&apos;ah Rumah</h3>
                    <p className="text-xs text-ink-muted">Pemeriksaan laporan mingguan</p>
                  </div>
                </div>
                {mutabaahState.status === 'ready' && mutabaahSummary.waitingCount > 0 && (
                  <StatusLabel tone="info" icon={<Clock className="h-3.5 w-3.5" />}>
                    {mutabaahSummary.waitingCount} menunggu
                  </StatusLabel>
                )}
              </div>

              {mutabaahState.status === 'loading' ? (
                <TableSkeleton rows={2} />
              ) : mutabaahState.status === 'unavailable' ? (
                <ModuleNotice
                  tone="neutral"
                  title="Data belum tersedia"
                  description="Tetapkan tahun ajaran aktif untuk memantau laporan Mutaba'ah rumah."
                />
              ) : mutabaahState.status === 'error' ? (
                <ModuleNotice
                  tone="danger"
                  title="Gagal memuat Mutaba'ah"
                  description={mutabaahState.error || 'Terjadi kendala saat membaca Firestore.'}
                  onRetry={() => void loadModuleSummaries()}
                />
              ) : mutabaahSummary.totalReports === 0 ? (
                <ModuleNotice
                  tone="empty"
                  title="Belum ada laporan rumah"
                  description="Laporan dari Portal Orang Tua maupun Kartu Cetak pada tahun ajaran ini akan tampil di sini."
                />
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <MiniMetric
                      label="Menunggu"
                      value={mutabaahSummary.waitingCount}
                      tone={mutabaahSummary.waitingCount > 0 ? 'info' : 'default'}
                    />
                    <MiniMetric
                      label="Klarifikasi"
                      value={mutabaahSummary.needsClarificationCount}
                      tone={mutabaahSummary.needsClarificationCount > 0 ? 'warning' : 'default'}
                    />
                    <MiniMetric
                      label="Terverifikasi"
                      value={mutabaahSummary.verifiedCount}
                      tone="brand"
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-[var(--fig-radius-md)] border border-line bg-surface-muted px-3 py-2 text-xs text-ink-muted tabular-nums">
                    <span>Portal HP: <strong className="text-ink">{mutabaahSummary.portalCount}</strong></span>
                    <span>Kartu Cetak: <strong className="text-ink">{mutabaahSummary.printedCardCount}</strong></span>
                    <span>Draf: <strong className="text-ink">{mutabaahSummary.draftCount}</strong></span>
                  </div>

                  {mutabaahSummary.waitingPreview.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                        Perlu diperiksa
                      </p>
                      <ul className="divide-y divide-line rounded-[var(--fig-radius-md)] border border-line bg-surface">
                        {mutabaahSummary.waitingPreview.map((rep) => (
                          <li key={rep.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-ink">{rep.studentName}</p>
                              <p className="truncate text-[11px] text-ink-muted tabular-nums">
                                {rep.className} · Pekan {formatIndonesianDate(rep.weekStart)}
                              </p>
                            </div>
                            <span className="shrink-0 text-[11px] font-medium text-[var(--fig-status-info-fg)]">
                              {rep.channel === 'PORTAL_ORANG_TUA' ? 'Portal' : 'Kartu'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('mutabaah')}
              className="inline-flex min-h-[38px] w-full items-center justify-between rounded-[var(--fig-radius-md)] border border-line bg-surface-muted px-3.5 py-2 text-xs font-semibold text-brand-700 hover:border-brand-200 hover:bg-brand-50 transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
            >
              <span>Buka Mutaba&apos;ah &amp; Verifikasi</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </SurfaceCard>

          {/* 2. TAHFIDZ & HAFALAN */}
          <SurfaceCard padding="md" className="flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--fig-radius-md)] bg-brand-100 text-brand-700">
                    <BookMarked className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-ink">Tahfidz &amp; Hafalan</h3>
                    <p className="text-xs text-ink-muted">Setoran, murajaah &amp; target aktif</p>
                  </div>
                </div>
                {tahfidzState.status === 'ready' && tahfidzSummary.readyPracticeCount > 0 && (
                  <StatusLabel tone="success" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                    {tahfidzSummary.readyPracticeCount} siap setor
                  </StatusLabel>
                )}
              </div>

              {tahfidzState.status === 'loading' ? (
                <TableSkeleton rows={2} />
              ) : tahfidzState.status === 'unavailable' ? (
                <ModuleNotice
                  tone="neutral"
                  title="Data belum tersedia"
                  description="Tetapkan tahun ajaran aktif untuk memantau capaian Tahfidz."
                />
              ) : tahfidzState.status === 'error' ? (
                <ModuleNotice
                  tone="danger"
                  title="Gagal memuat Tahfidz"
                  description={tahfidzState.error || 'Terjadi kendala saat membaca Firestore.'}
                  onRetry={() => void loadModuleSummaries()}
                />
              ) : tahfidzSummary.totalRecords === 0 && tahfidzSummary.activeTargetCount === 0 ? (
                <ModuleNotice
                  tone="empty"
                  title="Belum ada data Tahfidz"
                  description="Belum ada target aktif maupun riwayat setoran pada tahun ajaran ini."
                />
              ) : (
                <div className="space-y-3">
                  {tahfidzState.data.partialWarning && (
                    <p className="rounded-[var(--fig-radius-md)] border border-amber-200 bg-islamic-cream px-2.5 py-1.5 text-[11px] text-[var(--fig-status-warning-fg)]">
                      {tahfidzState.data.partialWarning}
                    </p>
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    <MiniMetric
                      label="Setoran"
                      value={tahfidzSummary.setoranCount}
                      tone="brand"
                    />
                    <MiniMetric
                      label="Murajaah"
                      value={tahfidzSummary.murajaahCount}
                      tone="default"
                    />
                    <MiniMetric
                      label="Target Aktif"
                      value={tahfidzSummary.activeTargetCount}
                      tone="info"
                    />
                  </div>

                  <div className="space-y-1.5 rounded-[var(--fig-radius-md)] border border-line bg-surface-muted px-3 py-2.5 text-xs text-ink-muted">
                    <div className="flex items-center justify-between gap-2 tabular-nums">
                      <span>Siswa memiliki catatan</span>
                      <strong className="font-mono text-ink">
                        {tahfidzSummary.uniqueStudentsCount}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-2 tabular-nums">
                      <span>Perlu setoran ulang</span>
                      <strong
                        className={`font-mono ${
                          tahfidzSummary.repeatNeededCount > 0
                            ? 'text-[var(--fig-status-warning-fg)]'
                            : 'text-ink'
                        }`}
                      >
                        {tahfidzSummary.repeatNeededCount}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-2 tabular-nums">
                      <span>Info rumah siap disetorkan</span>
                      <strong className="font-mono text-brand-700">
                        {tahfidzSummary.readyPracticeCount}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-2 tabular-nums border-t border-line pt-1.5">
                      <span>Catatan terakhir</span>
                      <strong className="text-ink">
                        {tahfidzSummary.latestDate
                          ? formatIndonesianDate(tahfidzSummary.latestDate)
                          : 'Belum ada'}
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('tahfidz')}
              className="inline-flex min-h-[38px] w-full items-center justify-between rounded-[var(--fig-radius-md)] border border-line bg-surface-muted px-3.5 py-2 text-xs font-semibold text-brand-700 hover:border-brand-200 hover:bg-brand-50 transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
            >
              <span>Buka Jurnal Tahfidz Digital</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </SurfaceCard>

          {/* 3. ASESMEN & PENILAIAN */}
          <SurfaceCard padding="md" className="flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--fig-radius-md)] bg-islamic-blue text-[var(--fig-status-info-fg)]">
                    <ClipboardCheck className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-ink">Asesmen &amp; Penilaian</h3>
                    <p className="text-xs text-ink-muted">Instrumen evaluasi tahun ajaran</p>
                  </div>
                </div>
                {assessmentState.status === 'ready' && assessmentSummary.total > 0 && (
                  <span className="font-mono text-sm font-bold tabular-nums text-ink">
                    {assessmentSummary.total}
                  </span>
                )}
              </div>

              {assessmentState.status === 'loading' ? (
                <TableSkeleton rows={2} />
              ) : assessmentState.status === 'unavailable' ? (
                <ModuleNotice
                  tone="neutral"
                  title="Data belum tersedia"
                  description="Tetapkan tahun ajaran aktif untuk memantau daftar asesmen PAI."
                />
              ) : assessmentState.status === 'error' ? (
                <ModuleNotice
                  tone="danger"
                  title="Gagal memuat Asesmen"
                  description={assessmentState.error || 'Terjadi kendala saat membaca Firestore.'}
                  onRetry={() => void loadModuleSummaries()}
                />
              ) : assessmentSummary.total === 0 ? (
                <ModuleNotice
                  tone="empty"
                  title="Belum ada asesmen"
                  description="Tambahkan asesmen diagnostik, formatif, sumatif, atau praktik untuk mulai mencatat nilai."
                />
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    {assessmentSummary.typeRows.slice(0, 4).map(([type, count]) => (
                      <div
                        key={type}
                        className="flex items-center justify-between rounded-[var(--fig-radius-md)] border border-line bg-surface-muted px-3 py-2 text-xs"
                      >
                        <span className="text-ink-muted">{ASSESSMENT_TYPE_SHORT[type]}</span>
                        <span className="font-mono font-bold tabular-nums text-ink">{count}</span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      Asesmen terbaru
                    </p>
                    <ul className="divide-y divide-line rounded-[var(--fig-radius-md)] border border-line bg-surface">
                      {assessmentSummary.recent.map((assmt) => (
                        <li key={assmt.id} className="px-3 py-2 text-xs">
                          <p className="truncate font-semibold text-ink">{assmt.title}</p>
                          <p className="mt-0.5 truncate text-[11px] text-ink-muted tabular-nums">
                            {assmt.className} · {ASSESSMENT_TYPE_SHORT[assmt.type]} ·{' '}
                            {formatIndonesianDate(assmt.date)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('assessments')}
              className="inline-flex min-h-[38px] w-full items-center justify-between rounded-[var(--fig-radius-md)] border border-line bg-surface-muted px-3.5 py-2 text-xs font-semibold text-brand-700 hover:border-brand-200 hover:bg-brand-50 transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
            >
              <span>Buka Asesmen &amp; Penilaian</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </SurfaceCard>
        </div>
      </section>

      {/* Main 2-column grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Distribusi Kelas I-VI chart + Tugas Administrasi */}
        <div className="lg:col-span-7 space-y-6">
          <SurfaceCard padding="lg">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
              <div>
                <h2 className="font-display text-base font-bold text-ink">
                  Distribusi Peserta Didik Kelas I–VI
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Jumlah dan proporsi peserta didik aktif per tingkat kelas dari data Firestore.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800 whitespace-nowrap"
              >
                Kelola siswa
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {studentsState.status === 'loading' ? (
              <TableSkeleton rows={4} />
            ) : studentsState.status === 'error' ? (
              <ErrorState
                message={studentsState.error || 'Gagal memuat distribusi peserta didik.'}
                onRetry={() => void loadCoreData()}
              />
            ) : studentsState.status === 'unavailable' ? (
              <ModuleNotice
                tone="neutral"
                title="Data belum tersedia"
                description="Profil sekolah belum aktif untuk memuat peserta didik."
              />
            ) : studentsState.data.activeCount === 0 ? (
              <EmptyState
                title="Belum ada peserta didik aktif"
                description="Tambahkan atau impor data peserta didik Kelas I–VI untuk menampilkan grafik distribusi."
                actionLabel="Buka Data Peserta Didik"
                onAction={() => onNavigate('students')}
              />
            ) : (
              <div
                className="space-y-3"
                role="list"
                aria-label="Grafik distribusi peserta didik aktif kelas I sampai VI"
              >
                {KELAS_LIST.map((kelas, idx) => {
                  const gradeNum = idx + 1;
                  const fase = idx < 2 ? 'Fase A' : idx < 4 ? 'Fase B' : 'Fase C';
                  const count = studentsState.data.gradeCounts[gradeNum] || 0;
                  const barPct = count > 0 ? Math.max(4, Math.round((count / maxGradeCount) * 100)) : 0;
                  const sharePct =
                    studentsState.data.activeCount > 0
                      ? Math.round((count / studentsState.data.activeCount) * 100)
                      : 0;
                  const fillColor =
                    count === 0 ? '#E5EEE9' : idx < 2 ? '#20BFA9' : idx < 4 ? '#087F5B' : '#065F46';

                  return (
                    <button
                      key={kelas}
                      type="button"
                      role="listitem"
                      onClick={() => onNavigate('students')}
                      className="block w-full rounded-[var(--fig-radius-md)] px-2.5 py-2 text-left transition-colors hover:bg-brand-50/50 focus-visible:outline-2 focus-visible:outline-brand-600"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                        <span className="font-semibold text-ink">
                          {kelas}{' '}
                          <span className="font-normal text-ink-muted">· {fase}</span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-ink">
                          {count} siswa{' '}
                          <span className="font-normal text-ink-muted">({sharePct}%)</span>
                        </span>
                      </div>
                      <svg
                        viewBox="0 0 100 6"
                        preserveAspectRatio="none"
                        className="block h-2.5 w-full overflow-hidden rounded-full bg-surface-muted"
                        aria-hidden="true"
                      >
                        {barPct > 0 && (
                          <rect x="0" y="0" width={barPct} height="6" rx="3" fill={fillColor} />
                        )}
                      </svg>
                    </button>
                  );
                })}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-ink-muted tabular-nums">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-brand-500" aria-hidden="true" />
                      Fase A (I–II)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-brand-600" aria-hidden="true" />
                      Fase B (III–IV)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-brand-800" aria-hidden="true" />
                      Fase C (V–VI)
                    </span>
                  </div>
                  <span className="font-semibold text-ink">
                    Total aktif: {studentsState.data.activeCount} siswa
                  </span>
                </div>
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard padding="lg">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-base font-bold text-ink">
                  Pengingat Tugas Administrasi
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Tersimpan langsung ke Firestore untuk periode yang dipilih.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTaskModalOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah
              </button>
            </div>

            {tasksState.status === 'loading' ? (
              <TableSkeleton rows={3} />
            ) : tasksState.status === 'error' ? (
              <ErrorState
                message={tasksState.error || 'Gagal memuat tugas administrasi.'}
                onRetry={() => void loadCoreData()}
              />
            ) : tasks.length === 0 ? (
              <EmptyState
                title="Belum ada tugas administrasi"
                description="Catat pengingat penyusunan Modul Ajar, Prota/Promes, jurnal, atau rekap nilai agar tidak terlewat."
                actionLabel="Catat Tugas Pertama"
                onAction={() => setTaskModalOpen(true)}
              />
            ) : (
              <ul className="divide-y divide-line">
                {tasks.map((task) => {
                  const done = task.status === 'completed';
                  return (
                    <li
                      key={task.id}
                      className="flex items-start justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleTask(task)}
                          aria-label={
                            done
                              ? `Tandai belum selesai: ${task.title}`
                              : `Tandai selesai: ${task.title}`
                          }
                          className="mt-0.5 shrink-0 text-ink-muted hover:text-brand-600 transition-colors focus-visible:outline-2 focus-visible:outline-brand-600 rounded-full"
                        >
                          {done ? (
                            <CheckCircle2 className="h-5 w-5 text-brand-600" />
                          ) : (
                            <Circle className="h-5 w-5" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium ${
                              done ? 'line-through text-ink-muted/70' : 'text-ink'
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                            {TASK_CATEGORY_LABELS[task.category]} · Jatuh tempo{' '}
                            {formatIndonesianDate(task.dueDate)}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleDeleteTask(task)}
                        aria-label={`Hapus tugas ${task.title}`}
                        className="shrink-0 rounded-[var(--fig-radius-md)] p-1.5 text-ink-muted hover:bg-[var(--fig-status-danger-bg)] hover:text-[var(--fig-status-danger-fg)] transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </SurfaceCard>
        </div>

        {/* Right: Quick access modules & recent activity */}
        <div className="lg:col-span-5 space-y-6">
          <SurfaceCard padding="lg">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-bold text-ink">Akses Cepat Modul</h2>
              <BookMarked className="h-4 w-4 text-brand-600" aria-hidden="true" />
            </div>
            <div className="divide-y divide-line">
              {QUICK_MODULES.map((mod) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.route}
                    type="button"
                    onClick={() => onNavigate(mod.route)}
                    className="group flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-brand-50/45 rounded-[var(--fig-radius-md)] px-2 -mx-2 focus-visible:outline-2 focus-visible:outline-brand-600"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink group-hover:text-brand-800">
                          {mod.label}
                        </p>
                        <p className="truncate text-[11px] text-ink-muted">{mod.desc}</p>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-muted group-hover:text-brand-700" />
                  </button>
                );
              })}
            </div>
          </SurfaceCard>

          <SurfaceCard padding="lg">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-bold text-ink">Aktivitas Terakhir</h2>
              <button
                type="button"
                onClick={() => onNavigate('audit-logs')}
                className="text-xs font-semibold text-brand-700 hover:text-brand-800"
              >
                Semua log
              </button>
            </div>

            {logsState.status === 'loading' ? (
              <TableSkeleton rows={3} />
            ) : logsState.status === 'error' ? (
              <ErrorState
                message={logsState.error || 'Gagal memuat riwayat aktivitas.'}
                onRetry={() => void loadCoreData()}
              />
            ) : logsState.data.length === 0 ? (
              <p className="py-4 text-xs leading-relaxed text-ink-muted">
                Belum ada aktivitas tercatat. Setiap perubahan tahun ajaran, identitas sekolah,
                dan tugas administrasi akan tampil di sini.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {logsState.data.map((log) => (
                  <li key={log.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm text-ink leading-snug">{log.summary}</p>
                    <p className="mt-1 text-xs text-ink-muted tabular-nums">
                      {log.actorName} · {log.actorRole === 'admin' ? 'Admin' : 'Guru'} ·{' '}
                      {formatIndonesianDate(log.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </SurfaceCard>
        </div>
      </section>

      <AcademicYearModal
        open={yearModalOpen}
        editingYear={null}
        existingYears={academicYears}
        onClose={() => setYearModalOpen(false)}
        onSubmit={addAcademicYear}
      />

      <Modal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title="Tambah Tugas Administrasi"
        description="Simpan pengingat pekerjaan guru PAI untuk periode aktif."
      >
        <form onSubmit={handleCreateTask} noValidate className="space-y-4">
          {taskErrors.form && (
            <div
              className="rounded-[var(--fig-radius-md)] border border-red-200 bg-[var(--fig-status-danger-bg)] px-3.5 py-2.5 text-sm text-[var(--fig-status-danger-fg)]"
              role="alert"
            >
              {taskErrors.form}
            </div>
          )}

          <div>
            <label htmlFor="task-title" className="block text-sm font-medium text-ink mb-1.5">
              Judul Tugas
            </label>
            <input
              id="task-title"
              type="text"
              value={taskForm.title}
              onChange={(e) => setTaskForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Contoh: Finalisasi ATP Kelas IV Semester Ganjil"
              className="min-h-[44px] w-full rounded-[var(--fig-radius-md)] border border-line bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            />
            {taskErrors.title && (
              <p className="mt-1 text-xs text-[var(--fig-status-danger-fg)]">
                {taskErrors.title}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-category" className="block text-sm font-medium text-ink mb-1.5">
                Kategori
              </label>
              <select
                id="task-category"
                value={taskForm.category}
                onChange={(e) =>
                  setTaskForm((f) => ({
                    ...f,
                    category: e.target.value as AdminTaskCategory,
                  }))
                }
                className="min-h-[44px] w-full rounded-[var(--fig-radius-md)] border border-line bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
              >
                {Object.entries(TASK_CATEGORY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-due" className="block text-sm font-medium text-ink mb-1.5">
                Batas Waktu
              </label>
              <input
                id="task-due"
                type="date"
                value={taskForm.dueDate}
                onChange={(e) => setTaskForm((f) => ({ ...f, dueDate: e.target.value }))}
                className="min-h-[44px] w-full rounded-[var(--fig-radius-md)] border border-line bg-surface px-3.5 py-2.5 text-sm tabular-nums text-ink focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
              />
              {taskErrors.dueDate && (
                <p className="mt-1 text-xs text-[var(--fig-status-danger-fg)]">
                  {taskErrors.dueDate}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="task-notes" className="block text-sm font-medium text-ink mb-1.5">
              Catatan (Opsional)
            </label>
            <textarea
              id="task-notes"
              rows={2}
              value={taskForm.notes}
              onChange={(e) => setTaskForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Detail atau referensi dokumen."
              className="w-full rounded-[var(--fig-radius-md)] border border-line bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => setTaskModalOpen(false)}
              className="min-h-[40px] rounded-[var(--fig-radius-md)] border border-line-strong bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingTask}
              className="min-h-[40px] rounded-[var(--fig-radius-md)] bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {savingTask ? 'Menyimpan...' : 'Simpan Tugas'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function MiniMetric({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: number;
  tone?: 'default' | 'brand' | 'info' | 'warning';
}) {
  const toneClass =
    tone === 'brand'
      ? 'border-brand-200 bg-brand-50/70 text-brand-800'
      : tone === 'info'
        ? 'border-blue-200/80 bg-islamic-blue/70 text-[var(--fig-status-info-fg)]'
        : tone === 'warning'
          ? 'border-amber-200/80 bg-islamic-cream text-[var(--fig-status-warning-fg)]'
          : 'border-line bg-surface-muted text-ink';

  return (
    <div className={`rounded-[var(--fig-radius-md)] border px-2.5 py-2 ${toneClass}`}>
      <p className="truncate text-[11px] font-medium opacity-85">{label}</p>
      <p className="mt-0.5 font-mono text-lg font-bold tabular-nums leading-tight">{value}</p>
    </div>
  );
}

function ModuleNotice({
  tone,
  title,
  description,
  onRetry,
}: {
  tone: 'empty' | 'neutral' | 'danger';
  title: string;
  description: string;
  onRetry?: () => void;
}) {
  const boxClass =
    tone === 'danger'
      ? 'border-red-200/80 bg-[var(--fig-status-danger-bg)] text-[var(--fig-status-danger-fg)]'
      : 'border-line bg-surface-muted text-ink-muted';

  return (
    <div className={`rounded-[var(--fig-radius-md)] border p-3.5 text-xs space-y-1.5 ${boxClass}`}>
      <div className="flex items-center gap-1.5 font-semibold">
        {tone === 'danger' ? (
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <Clock className="h-3.5 w-3.5 shrink-0 opacity-75" />
        )}
        <span className={tone === 'danger' ? '' : 'text-ink'}>{title}</span>
      </div>
      <p className="leading-relaxed opacity-90">{description}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex items-center gap-1 font-semibold underline underline-offset-2 hover:opacity-80"
        >
          <RefreshCw className="h-3 w-3" />
          Coba lagi
        </button>
      )}
    </div>
  );
}
