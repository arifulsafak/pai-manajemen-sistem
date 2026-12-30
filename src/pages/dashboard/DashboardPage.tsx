import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  Users,
  BookOpen,
  ClipboardCheck,
  BookMarked,
  FileText,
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
import { enqueueOfflineTransaction } from '../../services/offlineQueue';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { Modal } from '../../components/Modal';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import { AcademicYearModal } from '../../features/academicYears/AcademicYearModal';
import { TASK_CATEGORY_LABELS } from '../../utils/constants';
import { validateAdminTaskForm } from '../../utils/validators';
import { formatIndonesianDate, generateClientTxId } from '../../utils/syncLogic';
import type {
  AdminTask,
  AdminTaskCategory,
  AdminTaskFormInput,
  AppRoute,
  AuditLog,
} from '../../types';

interface DashboardPageProps {
  onNavigate: (route: AppRoute) => void;
  onPendingTaskCountChange: (count: number) => void;
  pendingSyncCount: number;
}

const KELAS_LIST = ['Kelas I', 'Kelas II', 'Kelas III', 'Kelas IV', 'Kelas V', 'Kelas VI'];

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

  const [tasks, setTasks] = useState<AdminTask[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [activeStudentCount, setActiveStudentCount] = useState(0);
  const [gradeCounts, setGradeCounts] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const loadDashboardData = useCallback(async () => {
    if (!schoolId || !profile?.isActive) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [taskList, logList, stuList] = await Promise.all([
        listAdminTasks(schoolId, selectedYear?.id || undefined),
        listAuditLogs(schoolId, 8),
        listStudents(schoolId),
      ]);
      setTasks(taskList);
      setLogs(logList);
      const activeList = stuList.filter((s) => s.status === 'active');
      setActiveStudentCount(activeList.length);
      const counts: Record<number, number> = {};
      for (const s of activeList) {
        counts[s.currentGrade] = (counts[s.currentGrade] || 0) + 1;
      }
      setGradeCounts(counts);
      onPendingTaskCountChange(taskList.filter((t) => t.status === 'pending').length);
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [schoolId, profile?.isActive, selectedYear?.id, onPendingTaskCountChange]);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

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
        await loadDashboardData();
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
      await loadDashboardData();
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
      await loadDashboardData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus tugas',
        description: getFriendlyFirebaseError(err),
      });
    }
  }

  const pendingTasks = tasks.filter((t) => t.status === 'pending');

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {school?.name || 'SDN 3 Genteng Wetan'} · NPSN{' '}
            <span className="font-mono tabular-nums">{school?.npsn || '20525366'}</span>
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Dashboard Akademik PAI
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {selectedYear
              ? `Periode ${selectedYear.name} · Semester ${
                  selectedYear.activeSemester === 'ganjil' ? 'Ganjil' : 'Genap'
                } · ${selectedYear.curriculumType}`
              : 'Belum ada tahun ajaran aktif. Tambahkan tahun ajaran pertama untuk memulai.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setYearModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700 transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Tahun Ajaran
            </button>
          )}
          <button
            type="button"
            onClick={() => setTaskModalOpen(true)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              isAdmin
                ? 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                : 'bg-toska-600 text-white hover:bg-toska-700'
            }`}
          >
            <Plus className="h-4 w-4" />
            Tugas Administrasi
          </button>
        </div>
      </section>

      {/* Primary KPI row — strictly real values */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Tahun Ajaran Tersimpan</p>
            <CalendarRange className="h-4 w-4 text-toska-600" />
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {academicYears.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {selectedYear ? `Aktif: ${selectedYear.name}` : 'Belum ditetapkan'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Peserta Didik (I–VI)</p>
            <Users className="h-4 w-4 text-[#2563eb]" />
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {activeStudentCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="text-toska-700 hover:underline font-medium"
            >
              Kelola data siswa
            </button>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Tugas Administrasi</p>
            <FileText className="h-4 w-4 text-[#d97706]" />
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {pendingTasks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {tasks.length - pendingTasks.length} selesai dari {tasks.length} tercatat
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Antrean Sinkronisasi</p>
            <ClipboardCheck className="h-4 w-4 text-[#e16152]" />
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {pendingSyncCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {isOnline ? 'Koneksi aktif' : 'Mode offline'}
          </p>
        </div>
      </section>

      {/* Main 2-column grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Administrative tasks & Kelas I-VI overview */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Pengingat Tugas Administrasi
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tersimpan langsung ke Firestore untuk periode yang dipilih.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTaskModalOpen(true)}
                className="text-xs font-semibold text-toska-700 hover:text-toska-800 whitespace-nowrap"
              >
                + Tambah
              </button>
            </div>

            {loading ? (
              <TableSkeleton rows={3} />
            ) : error ? (
              <ErrorState message={error} onRetry={() => void loadDashboardData()} />
            ) : tasks.length === 0 ? (
              <EmptyState
                title="Belum ada tugas administrasi"
                description="Catat pengingat penyusunan Modul Ajar, Prota/Promes, jurnal, atau rekap nilai agar tidak terlewat."
                actionLabel="Catat Tugas Pertama"
                onAction={() => setTaskModalOpen(true)}
              />
            ) : (
              <ul className="divide-y divide-slate-100">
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
                          className="mt-0.5 text-slate-400 hover:text-toska-600 transition-colors shrink-0"
                        >
                          {done ? (
                            <CheckCircle2 className="h-5 w-5 text-toska-600" />
                          ) : (
                            <Circle className="h-5 w-5" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium ${
                              done ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            {TASK_CATEGORY_LABELS[task.category]} · Jatuh tempo{' '}
                            {formatIndonesianDate(task.dueDate)}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleDeleteTask(task)}
                        aria-label={`Hapus tugas ${task.title}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#e16152] transition-colors shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Struktur Kelas I–VI
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Jumlah peserta didik aktif per tingkat kelas dari Firestore.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-toska-700 hover:text-toska-800 whitespace-nowrap"
              >
                Kelola siswa
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {KELAS_LIST.map((kelas, idx) => {
                const gradeNum = idx + 1;
                const fase = idx < 2 ? 'Fase A' : idx < 4 ? 'Fase B' : 'Fase C';
                const count = gradeCounts[gradeNum] || 0;
                return (
                  <button
                    key={kelas}
                    type="button"
                    onClick={() => onNavigate('students')}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-left hover:border-toska-200 hover:bg-toska-50/40 transition-colors"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{kelas}</p>
                      <p className="text-xs text-slate-500">{fase}</p>
                    </div>
                    <span
                      className={`font-mono text-sm font-semibold tabular-nums ${
                        count > 0 ? 'text-toska-700' : 'text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Academic calendar summary & recent activity */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">Ringkasan Modul</h2>
              <BookMarked className="h-4 w-4 text-toska-600" />
            </div>
            <div className="space-y-3 text-sm">
              <button
                type="button"
                onClick={() => onNavigate('curriculum')}
                className="flex w-full items-center justify-between py-1.5 border-b border-slate-100 text-left hover:text-toska-700 transition-colors"
              >
                <span className="text-slate-800 font-medium flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-toska-600" />
                  Kurikulum, CP, TP & Prota/Prosem
                </span>
                <span className="text-xs font-semibold text-toska-700">Buka</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('planning')}
                className="flex w-full items-center justify-between py-1.5 border-b border-slate-100 text-left hover:text-toska-700 transition-colors"
              >
                <span className="text-slate-800 font-medium flex items-center gap-2">
                  <FileText className="h-4 w-4 text-toska-600" />
                  Perencanaan, Jadwal & Modul Ajar
                </span>
                <span className="text-xs font-semibold text-toska-700">Buka</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('journals')}
                className="flex w-full items-center justify-between py-1.5 border-b border-slate-100 text-left hover:text-toska-700 transition-colors"
              >
                <span className="text-slate-800 font-medium flex items-center gap-2">
                  <CalendarRange className="h-4 w-4 text-toska-600" />
                  Jurnal Mengajar & Presensi
                </span>
                <span className="text-xs font-semibold text-toska-700">Buka</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('assessments')}
                className="flex w-full items-center justify-between py-1.5 border-b border-slate-100 text-left hover:text-toska-700 transition-colors"
              >
                <span className="text-slate-800 font-medium flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-toska-600" />
                  Asesmen, Bank Soal & Nilai
                </span>
                <span className="text-xs font-semibold text-toska-700">Buka</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('analysis')}
                className="flex w-full items-center justify-between py-1.5 border-b border-slate-100 text-left hover:text-toska-700 transition-colors"
              >
                <span className="text-slate-800 font-medium flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-toska-600" />
                  Analisis TP & Rekap Kelas
                </span>
                <span className="text-xs font-semibold text-toska-700">Buka</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tahfidz')}
                className="flex w-full items-center justify-between py-1.5 border-b border-slate-100 text-left hover:text-toska-700 transition-colors"
              >
                <span className="text-slate-800 font-medium flex items-center gap-2">
                  <BookMarked className="h-4 w-4 text-toska-600" />
                  Jurnal Tahfidz Digital
                </span>
                <span className="text-xs font-semibold text-toska-700">Buka</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('administration')}
                className="flex w-full items-center justify-between py-1.5 border-b border-slate-100 text-left hover:text-toska-700 transition-colors"
              >
                <span className="text-slate-800 font-medium flex items-center gap-2">
                  <FileText className="h-4 w-4 text-toska-600" />
                  Administrasi, Arsip & Backup
                </span>
                <span className="text-xs font-semibold text-toska-700">Buka</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="flex w-full items-center justify-between py-1.5 text-left hover:text-toska-700 transition-colors"
              >
                <span className="text-slate-800 font-medium flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-toska-600" />
                  Laporan Terpadu & Cetak A4
                </span>
                <span className="text-xs font-semibold text-toska-700">Buka</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">Aktivitas Terakhir</h2>
              <button
                type="button"
                onClick={() => onNavigate('audit-logs')}
                className="text-xs font-semibold text-toska-700 hover:text-toska-800"
              >
                Semua log
              </button>
            </div>

            {loading ? (
              <TableSkeleton rows={3} />
            ) : logs.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                Belum ada aktivitas tercatat. Setiap perubahan tahun ajaran, identitas sekolah,
                dan tugas administrasi akan tampil di sini.
              </p>
            ) : (
              <ul className="space-y-3">
                {logs.map((log) => (
                  <li key={log.id} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                    <p className="text-sm text-slate-800 leading-snug">{log.summary}</p>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      {log.actorName} · {log.actorRole === 'admin' ? 'Admin' : 'Guru'} ·{' '}
                      {formatIndonesianDate(log.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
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
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]" role="alert">
              {taskErrors.form}
            </div>
          )}

          <div>
            <label htmlFor="task-title" className="block text-sm font-medium text-slate-700 mb-1.5">
              Judul Tugas
            </label>
            <input
              id="task-title"
              type="text"
              value={taskForm.title}
              onChange={(e) => setTaskForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Contoh: Finalisasi ATP Kelas IV Semester Ganjil"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {taskErrors.title && (
              <p className="mt-1 text-xs text-[#c44536]">{taskErrors.title}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-category" className="block text-sm font-medium text-slate-700 mb-1.5">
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
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
              >
                {Object.entries(TASK_CATEGORY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-due" className="block text-sm font-medium text-slate-700 mb-1.5">
                Batas Waktu
              </label>
              <input
                id="task-due"
                type="date"
                value={taskForm.dueDate}
                onChange={(e) => setTaskForm((f) => ({ ...f, dueDate: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
              />
              {taskErrors.dueDate && (
                <p className="mt-1 text-xs text-[#c44536]">{taskErrors.dueDate}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="task-notes" className="block text-sm font-medium text-slate-700 mb-1.5">
              Catatan (Opsional)
            </label>
            <textarea
              id="task-notes"
              rows={2}
              value={taskForm.notes}
              onChange={(e) => setTaskForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Detail atau referensi dokumen."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setTaskModalOpen(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingTask}
              className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60"
            >
              {savingTask ? 'Menyimpan...' : 'Simpan Tugas'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
