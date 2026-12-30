import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookText,
  ClipboardList,
  HeartHandshake,
  Lock,
  RefreshCw,
  Settings2,
  Table2,
  UserPlus,
  Users,
  BarChart3,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useToast } from '../../context/ToastContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews';
import { listClasses } from '../../repositories/classRepository';
import { listStudents } from '../../repositories/studentRepository';
import {
  createAttitudeObservation,
  deleteAttitudeObservation,
  listAttitudeAssessmentLocks,
  listAttitudeDescriptions,
  listAttitudeIndicators,
  listAttitudeObservations,
  saveAttitudeDescription,
  setAttitudeAssessmentLock,
  updateAttitudeObservation,
  upsertAttitudeIndicator,
} from '../../repositories/attitudeRepository';
import { recordAuditLog } from '../../repositories/auditLogRepository';
import {
  buildStudentAttitudeRecap,
  computeAttitudeDashboardStats,
  filterObservationsByPeriod,
  mergeAttitudeIndicators,
  type StudentAttitudeRecapRow,
} from '../../utils/attitudeUtils';
import {
  exportAttitudeRecapToExcel,
  exportAttitudeStudentExcel,
} from '../../utils/attitudeExcel';
import { generateClientTxId, toMillis } from '../../utils/syncLogic';
import { BOOTSTRAP_ADMIN_EMAIL, DEFAULT_SCHOOL_ID } from '../../utils/constants';
import { AttitudeDashboardTab } from '../../features/attitude/AttitudeDashboardTab';
import { AttitudeIndividualTab } from '../../features/attitude/AttitudeIndividualTab';
import { AttitudeClassQuickTab } from '../../features/attitude/AttitudeClassQuickTab';
import { AttitudeJournalTab } from '../../features/attitude/AttitudeJournalTab';
import { AttitudeRecapTab } from '../../features/attitude/AttitudeRecapTab';
import { AttitudeDescriptionsTab } from '../../features/attitude/AttitudeDescriptionsTab';
import { AttitudeSettingsTab } from '../../features/attitude/AttitudeSettingsTab';
import { AttitudePrintView } from '../../features/attitude/AttitudePrintView';
import type {
  AttitudeAspectCode,
  AttitudeAssessmentLock,
  AttitudeDescription,
  AttitudeDescriptionFormInput,
  AttitudeIndicator,
  AttitudeObservation,
  AttitudeObservationFormInput,
  AttitudePeriodScope,
  ClassRoom,
  OfflineQueueItem,
  Student,
} from '../../types';

type AttitudeTabKey =
  | 'dashboard'
  | 'individual'
  | 'class-quick'
  | 'journal'
  | 'recap'
  | 'descriptions'
  | 'settings';

interface AttitudePageProps {
  syncItems: OfflineQueueItem[];
  onEnqueueSync: (item: OfflineQueueItem) => Promise<void>;
  isSyncing: boolean;
  onSyncNow: () => Promise<{ synced: number; failed: number; conflicts: number }>;
}

const TABS: Array<{
  id: AttitudeTabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Ringkasan', icon: BarChart3 },
  { id: 'individual', label: 'Input Individual', icon: UserPlus },
  { id: 'class-quick', label: 'Input Kelas', icon: Users },
  { id: 'journal', label: 'Jurnal Observasi', icon: ClipboardList },
  { id: 'recap', label: 'Rekap KI-1 & KI-2', icon: Table2 },
  { id: 'descriptions', label: 'Deskripsi', icon: BookText },
  { id: 'settings', label: 'Indikator & Rubrik', icon: Settings2 },
];

export function AttitudePage({
  syncItems,
  onEnqueueSync,
  isSyncing,
  onSyncNow,
}: AttitudePageProps) {
  const { user, profile, school } = useAuth();
  const { selectedYear } = useAcademicYears();
  const { showToast } = useToast();
  const { isOnline } = useOnlineStatus();

  const canEditAcademic =
    user?.email === BOOTSTRAP_ADMIN_EMAIL || profile?.role === 'guru';

  const [tab, setTab] = useState<AttitudeTabKey>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [customIndicators, setCustomIndicators] = useState<AttitudeIndicator[]>([]);
  const [observations, setObservations] = useState<AttitudeObservation[]>([]);
  const [locks, setLocks] = useState<AttitudeAssessmentLock[]>([]);
  const [descriptions, setDescriptions] = useState<AttitudeDescription[]>([]);

  const [selectedClassId, setSelectedClassId] = useState('');
  const [period, setPeriod] = useState<AttitudePeriodScope>(
    selectedYear?.activeSemester || 'ganjil'
  );
  const [editingObservation, setEditingObservation] =
    useState<AttitudeObservation | null>(null);

  const [printState, setPrintState] = useState<{
    open: boolean;
    mode: 'class' | 'student';
    studentRow?: StudentAttitudeRecapRow | null;
    studentDescription?: AttitudeDescription | null;
  }>({ open: false, mode: 'class' });

  const pendingAttitudeCount = useMemo(
    () =>
      syncItems.filter(
        (i) =>
          i.entityType === 'attitudeObservation' &&
          (i.status === 'pending' || i.status === 'failed')
      ).length,
    [syncItems]
  );

  const schoolId = profile?.schoolId || DEFAULT_SCHOOL_ID;
  const academicYearId = selectedYear?.id || '';

  const loadData = useCallback(async () => {
    if (!schoolId || !academicYearId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [cls, stu, inds, obs, lks, descs] = await Promise.all([
        listClasses(schoolId),
        listStudents(schoolId),
        listAttitudeIndicators(schoolId, academicYearId),
        listAttitudeObservations(schoolId, academicYearId),
        listAttitudeAssessmentLocks(schoolId, academicYearId),
        listAttitudeDescriptions(schoolId, academicYearId),
      ]);
      const activeClasses = cls.filter((c) => c.isActive);
      setClasses(activeClasses);
      setStudents(stu);
      setCustomIndicators(inds);
      setObservations(obs);
      setLocks(lks);
      setDescriptions(descs);
      setSelectedClassId((prev) =>
        activeClasses.some((c) => c.id === prev) ? prev : activeClasses[0]?.id || ''
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data penilaian sikap dari server.'
      );
    } finally {
      setLoading(false);
    }
  }, [schoolId, academicYearId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (selectedYear?.activeSemester) {
      setPeriod(selectedYear.activeSemester);
    }
  }, [selectedYear?.id, selectedYear?.activeSemester]);

  const indicators = useMemo(
    () => mergeAttitudeIndicators(schoolId, academicYearId, customIndicators),
    [schoolId, academicYearId, customIndicators]
  );

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || null,
    [classes, selectedClassId]
  );

  const classStudents = useMemo(
    () =>
      students.filter(
        (s) => s.currentClassId === selectedClassId && s.status === 'active'
      ),
    [students, selectedClassId]
  );

  const classObservations = useMemo(
    () => observations.filter((o) => o.classId === selectedClassId),
    [observations, selectedClassId]
  );

  const scopedClassObservations = useMemo(
    () => filterObservationsByPeriod(classObservations, period),
    [classObservations, period]
  );

  const recap = useMemo(
    () => buildStudentAttitudeRecap(classStudents, classObservations, period),
    [classStudents, classObservations, period]
  );

  const dashboardStats = useMemo(
    () => computeAttitudeDashboardStats(classStudents, classObservations, period),
    [classStudents, classObservations, period]
  );

  const isLockedForClass = useCallback(
    (classId: string, sem: 'ganjil' | 'genap') => {
      return locks.some(
        (l) => l.classId === classId && l.semester === sem && l.isLocked
      );
    },
    [locks]
  );

  const activeSemesterForInput =
    selectedYear?.activeSemester || (period === 'genap' ? 'genap' : 'ganjil');
  const currentRecapLock = useMemo(() => {
    if (period === 'tahunan') return null;
    return (
      locks.find((l) => l.classId === selectedClassId && l.semester === period) ||
      null
    );
  }, [locks, selectedClassId, period]);
  const isCurrentInputLocked = isLockedForClass(
    selectedClassId,
    activeSemesterForInput
  );

  const periodLabel =
    period === 'ganjil'
      ? 'Semester Ganjil'
      : period === 'genap'
      ? 'Semester Genap'
      : 'Satu Tahun Pelajaran';

  async function handleSaveObservation(
    input: AttitudeObservationFormInput,
    meta: { student: Student; classRoom: ClassRoom; indicator: AttitudeIndicator },
    editingId?: string
  ): Promise<boolean> {
    if (!user || !profile || !schoolId || !academicYearId || !canEditAcademic) {
      return false;
    }

    const obsMeta = {
      studentName: meta.student.fullName,
      className: meta.classRoom.name,
      grade: meta.classRoom.grade,
      indicatorText: meta.indicator.text,
      observerName: profile.displayName || 'Guru PAI',
    };

    if (!isOnline) {
      const txId = generateClientTxId();
      const docId = editingId || `att-${txId}`;
      const existingObs = editingId
        ? observations.find((o) => o.id === editingId)
        : undefined;
      await onEnqueueSync({
        clientTxId: txId,
        schoolId,
        entityType: 'attitudeObservation',
        operation: editingId ? 'update' : 'create',
        documentId: docId,
        payload: {
          academicYearId,
          input,
          studentName: obsMeta.studentName,
          className: obsMeta.className,
          grade: obsMeta.grade,
          indicatorText: obsMeta.indicatorText,
          observerName: obsMeta.observerName,
        },
        baseUpdatedAtMs: existingObs
          ? toMillis(existingObs.updatedAt) || undefined
          : undefined,
        createdAtIso: new Date().toISOString(),
        retries: 0,
        status: 'pending',
      });

      const localObs: AttitudeObservation = {
        id: docId,
        schoolId,
        academicYearId,
        semester: input.semester,
        classId: input.classId,
        className: obsMeta.className,
        grade: obsMeta.grade,
        studentId: input.studentId,
        studentName: obsMeta.studentName,
        teacherId: user.uid,
        aspectType: input.aspectType,
        aspectCode: input.aspectCode,
        indicatorId: input.indicatorId,
        indicatorText: obsMeta.indicatorText,
        observationDate: input.observationDate,
        observationType: input.observationType,
        context: input.context,
        factualEvidence: input.factualEvidence,
        score: input.status === 'btd' ? null : input.score,
        status: input.status,
        observerId: user.uid,
        observerName: obsMeta.observerName,
        revisionCount: existingObs ? existingObs.revisionCount + 1 : 1,
        lastChangeReason: input.changeReason || '',
        createdAt: existingObs?.createdAt || new Date(),
        updatedAt: new Date(),
        createdBy: existingObs?.createdBy || user.uid,
        updatedBy: user.uid,
      };
      setObservations((prev) =>
        editingId
          ? prev.map((o) => (o.id === editingId ? localObs : o))
          : [localObs, ...prev]
      );
      showToast({
        type: 'info',
        title: 'Disimpan ke antrean offline',
        description:
          'Catatan akan otomatis disinkronkan saat koneksi kembali tersedia.',
      });
      return true;
    }

    try {
      if (editingId) {
        const existingObs = observations.find((o) => o.id === editingId);
        const updated = await updateAttitudeObservation(
          schoolId,
          editingId,
          user.uid,
          input,
          obsMeta,
          existingObs ? toMillis(existingObs.updatedAt) || undefined : undefined
        );
        setObservations((prev) =>
          prev.map((o) => (o.id === editingId ? updated : o))
        );
        await recordAuditLog({
          schoolId,
          academicYearId,
          actorUid: user.uid,
          actorName: profile.displayName,
          actorRole: profile.role,
          action: 'UPDATE_ATTITUDE_OBSERVATION',
          entityType: 'attitudeObservation',
          entityId: editingId,
          summary: `Perbarui observasi sikap ${obsMeta.studentName} (${input.aspectCode})`,
        });
        showToast({
          type: 'success',
          title: 'Catatan diperbarui',
          description: `Perubahan observasi ${obsMeta.studentName} tersimpan.`,
        });
      } else {
        const created = await createAttitudeObservation(
          schoolId,
          academicYearId,
          user.uid,
          input,
          obsMeta
        );
        setObservations((prev) => [created, ...prev]);
        await recordAuditLog({
          schoolId,
          academicYearId,
          actorUid: user.uid,
          actorName: profile.displayName,
          actorRole: profile.role,
          action: 'CREATE_ATTITUDE_OBSERVATION',
          entityType: 'attitudeObservation',
          entityId: created.id,
          summary: `Catat observasi sikap ${obsMeta.studentName} (${input.aspectCode}, ${input.status === 'btd' ? 'BTD' : `skor ${input.score}`})`,
        });
        showToast({
          type: 'success',
          title: 'Observasi tersimpan',
          description: `Catatan untuk ${obsMeta.studentName} berhasil disimpan.`,
        });
      }
      return true;
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan catatan',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan server.',
      });
      return false;
    }
  }

  async function handleBatchSave(
    entries: Array<{
      input: AttitudeObservationFormInput;
      student: Student;
      classRoom: ClassRoom;
      indicator: AttitudeIndicator;
    }>
  ): Promise<number> {
    let saved = 0;
    for (const entry of entries) {
      const ok = await handleSaveObservation(entry.input, {
        student: entry.student,
        classRoom: entry.classRoom,
        indicator: entry.indicator,
      });
      if (ok) saved += 1;
    }
    if (saved > 0) {
      showToast({
        type: 'success',
        title: `${saved} catatan tersimpan`,
        description: isOnline
          ? 'Seluruh bukti observasi berhasil dikirim ke database.'
          : 'Catatan masuk antrean lokal dan menunggu sinkronisasi.',
      });
    }
    return saved;
  }

  async function handleDeleteObservation(obs: AttitudeObservation) {
    if (!user || !profile || !schoolId || !academicYearId || !canEditAcademic) return;
    if (!isOnline) {
      showToast({
        type: 'warning',
        title: 'Perlu koneksi internet',
        description: 'Penghapusan catatan hanya dapat dilakukan saat online.',
      });
      return;
    }
    try {
      await deleteAttitudeObservation(schoolId, obs.id);
      setObservations((prev) => prev.filter((o) => o.id !== obs.id));
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'DELETE_ATTITUDE_OBSERVATION',
        entityType: 'attitudeObservation',
        entityId: obs.id,
        summary: `Hapus observasi sikap ${obs.studentName} (${obs.aspectCode}, ${obs.observationDate})`,
      });
      showToast({
        type: 'success',
        title: 'Catatan dihapus',
        description: `Observasi ${obs.studentName} telah dihapus.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan server.',
      });
    }
  }

  async function handleToggleLock(lock: boolean, reason?: string) {
    if (
      !user ||
      !profile ||
      !schoolId ||
      !academicYearId ||
      !activeClass ||
      !canEditAcademic ||
      period === 'tahunan'
    ) {
      return;
    }
    try {
      const saved = await setAttitudeAssessmentLock(
        schoolId,
        academicYearId,
        user.uid,
        profile.displayName || 'Guru PAI',
        {
          semester: period,
          classId: activeClass.id,
          className: activeClass.name,
          isLocked: lock,
          periodLabel: `${period === 'ganjil' ? 'Semester Ganjil' : 'Semester Genap'} TA ${selectedYear?.name || ''}`,
          unlockReason: reason,
        }
      );
      setLocks((prev) => {
        const exists = prev.some((l) => l.id === saved.id);
        return exists ? prev.map((l) => (l.id === saved.id ? saved : l)) : [...prev, saved];
      });
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: lock ? 'LOCK_ATTITUDE_RECAP' : 'UNLOCK_ATTITUDE_RECAP',
        entityType: 'attitudeAssessment',
        entityId: saved.id,
        summary: lock
          ? `Kunci rekap sikap ${activeClass.name} (${period})`
          : `Buka kunci rekap sikap ${activeClass.name} (${period}): ${reason || ''}`,
      });
      showToast({
        type: 'success',
        title: lock ? 'Rekap dikunci' : 'Kunci dibuka',
        description: lock
          ? `Rekap ${activeClass.name} siap untuk cetak dan pelaporan.`
          : `Rekap ${activeClass.name} dapat diperbarui kembali.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal memperbarui status kunci',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan server.',
      });
    }
  }

  async function handleSaveDescription(
    studentName: string,
    input: AttitudeDescriptionFormInput
  ): Promise<boolean> {
    if (!user || !profile || !schoolId || !academicYearId || !canEditAcademic) {
      return false;
    }
    try {
      const saved = await saveAttitudeDescription(
        schoolId,
        academicYearId,
        user.uid,
        profile.displayName || 'Guru PAI',
        studentName,
        input
      );
      setDescriptions((prev) => {
        const exists = prev.some((d) => d.id === saved.id);
        return exists ? prev.map((d) => (d.id === saved.id ? saved : d)) : [...prev, saved];
      });
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'SAVE_ATTITUDE_DESCRIPTION',
        entityType: 'attitudeDescription',
        entityId: saved.id,
        summary: `Simpan deskripsi sikap ${studentName} (${input.semester}, ${input.isApproved ? 'disetujui' : 'draf'})`,
      });
      showToast({
        type: 'success',
        title: 'Deskripsi tersimpan',
        description: input.isApproved
          ? `Deskripsi ${studentName} ditandai disetujui guru.`
          : `Draf deskripsi ${studentName} berhasil disimpan.`,
      });
      return true;
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan deskripsi',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan server.',
      });
      return false;
    }
  }

  async function handleSaveIndicator(payload: {
    id: string;
    aspectType: AttitudeIndicator['aspectType'];
    aspectCode: AttitudeAspectCode;
    text: string;
    isDefault: boolean;
    isActive: boolean;
    orderIndex: number;
  }): Promise<boolean> {
    if (!user || !profile || !schoolId || !academicYearId || !canEditAcademic) {
      return false;
    }
    try {
      const saved = await upsertAttitudeIndicator(
        schoolId,
        academicYearId,
        user.uid,
        payload
      );
      setCustomIndicators((prev) => {
        const exists = prev.some((i) => i.id === saved.id);
        return exists ? prev.map((i) => (i.id === saved.id ? saved : i)) : [...prev, saved];
      });
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'UPSERT_ATTITUDE_INDICATOR',
        entityType: 'attitudeIndicator',
        entityId: saved.id,
        summary: `Perbarui indikator sikap (${payload.aspectCode}): ${payload.text.slice(0, 80)}`,
      });
      showToast({
        type: 'success',
        title: 'Indikator tersimpan',
        description: 'Perubahan indikator berlaku untuk pengamatan berikutnya.',
      });
      return true;
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan indikator',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan server.',
      });
      return false;
    }
  }

  if (!selectedYear) {
    return (
      <EmptyState
        title="Pilih tahun ajaran terlebih dahulu"
        description="Modul Penilaian Sikap Spiritual dan Sosial mengikuti pengaturan tahun pelajaran aktif."
      />
    );
  }

  if (loading) {
    return <LoadingState message="Memuat data penilaian sikap spiritual dan sosial..." />;
  }

  if (error) {
    return <ErrorState title="Gagal memuat modul sikap" message={error} onRetry={() => void loadData()} />;
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
            <HeartHandshake className="h-6 w-6 text-toska-600 shrink-0" />
            Penilaian Sikap Spiritual dan Sosial
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            KI-1 (Spiritual) &amp; KI-2 (Sosial) · Berbasis bukti faktual, objektif, dan berorientasi pembinaan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            aria-label="Pilih kelas aktif"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as AttitudePeriodScope)}
            aria-label="Pilih periode aktif"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800"
          >
            <option value="ganjil">Ganjil</option>
            <option value="genap">Genap</option>
            <option value="tahunan">Tahunan</option>
          </select>

          {pendingAttitudeCount > 0 && (
            <button
              type="button"
              disabled={!isOnline || isSyncing}
              onClick={() => void onSyncNow()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {pendingAttitudeCount} Menunggu Sinkronisasi
            </button>
          )}
        </div>
      </div>

      {/* Role or Lock alerts */}
      {!canEditAcademic && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
          Akun ini memiliki akses baca saja untuk data penilaian sikap. Perubahan hanya dapat dilakukan oleh Guru PAI atau Admin utama.
        </div>
      )}

      {isCurrentInputLocked && (tab === 'individual' || tab === 'class-quick') && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
          <Lock className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            Rekap sikap <strong>{activeClass?.name}</strong> semester{' '}
            <strong>{activeSemesterForInput}</strong> sedang dikunci. Buka kunci pada tab <strong>Rekap KI-1 &amp; KI-2</strong> jika perlu menambahkan perubahan.
          </span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
        <div className="inline-flex items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1 min-w-max">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-toska-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      {classes.length === 0 ? (
        <EmptyState
          title="Belum ada data kelas"
          description="Tambahkan kelas terlebih dahulu pada menu Peserta Didik sebelum mencatat penilaian sikap."
        />
      ) : tab === 'dashboard' ? (
        <AttitudeDashboardTab
          stats={dashboardStats}
          periodLabel={periodLabel}
          classLabel={activeClass?.name || 'Semua Kelas'}
          onQuickInput={() => setTab('individual')}
          onOpenRecap={() => setTab('recap')}
        />
      ) : tab === 'individual' ? (
        <AttitudeIndividualTab
          schoolId={schoolId}
          academicYearId={academicYearId}
          semester={activeSemesterForInput}
          classes={classes}
          students={students}
          indicators={indicators}
          observations={observations}
          selectedClassId={selectedClassId}
          onChangeClassId={setSelectedClassId}
          canEdit={canEditAcademic}
          isLocked={isCurrentInputLocked}
          editingObservation={editingObservation}
          onCancelEdit={() => setEditingObservation(null)}
          onStartEdit={(obs) => {
            setEditingObservation(obs);
            setTab('individual');
          }}
          onSave={handleSaveObservation}
        />
      ) : tab === 'class-quick' ? (
        <AttitudeClassQuickTab
          semester={activeSemesterForInput}
          classes={classes}
          students={students}
          indicators={indicators}
          selectedClassId={selectedClassId}
          onChangeClassId={setSelectedClassId}
          canEdit={canEditAcademic}
          isLocked={isCurrentInputLocked}
          onBatchSave={handleBatchSave}
        />
      ) : tab === 'journal' ? (
        <AttitudeJournalTab
          observations={filterObservationsByPeriod(observations, period)}
          classes={classes}
          canEdit={canEditAcademic}
          isLockedForClass={isLockedForClass}
          onEdit={(obs) => {
            setEditingObservation(obs);
            setTab('individual');
          }}
          onDelete={handleDeleteObservation}
        />
      ) : tab === 'recap' ? (
        <AttitudeRecapTab
          classes={classes}
          selectedClassId={selectedClassId}
          onChangeClassId={setSelectedClassId}
          period={period}
          onChangePeriod={setPeriod}
          recap={recap}
          currentLock={currentRecapLock}
          canEdit={canEditAcademic}
          onToggleLock={handleToggleLock}
          onPrintClass={() =>
            setPrintState({ open: true, mode: 'class', studentRow: null })
          }
          onExportExcel={() => {
            exportAttitudeRecapToExcel({
              recap,
              observations: scopedClassObservations,
              descriptions: descriptions.filter((d) => d.semester === period),
              className: activeClass?.name || 'kelas',
              academicYearName: selectedYear.name,
              period,
            });
            showToast({
              type: 'success',
              title: 'Excel berhasil diunduh',
              description: `Rekap sikap ${activeClass?.name || ''} (${periodLabel}) telah diekspor.`,
            });
          }}
          onEditObservation={(obs) => {
            setEditingObservation(obs);
            setTab('individual');
          }}
        />
      ) : tab === 'descriptions' ? (
        <AttitudeDescriptionsTab
          classes={classes}
          selectedClassId={selectedClassId}
          onChangeClassId={setSelectedClassId}
          period={period}
          onChangePeriod={setPeriod}
          recap={recap}
          descriptions={descriptions}
          canEdit={canEditAcademic}
          onSaveDescription={handleSaveDescription}
          onPrintStudent={(row, desc) =>
            setPrintState({
              open: true,
              mode: 'student',
              studentRow: row,
              studentDescription: desc,
            })
          }
          onExportStudentExcel={(row, desc) => {
            exportAttitudeStudentExcel({
              row,
              observations: scopedClassObservations.filter(
                (o) => o.studentId === row.studentId
              ),
              description: desc,
              className: activeClass?.name || 'kelas',
              academicYearName: selectedYear.name,
              period,
            });
            showToast({
              type: 'success',
              title: 'Excel siswa diunduh',
              description: `Laporan sikap ${row.studentName} telah diekspor.`,
            });
          }}
        />
      ) : (
        <AttitudeSettingsTab
          indicators={indicators}
          canEdit={canEditAcademic}
          onSaveIndicator={handleSaveIndicator}
        />
      )}

      {/* Print Preview Modal */}
      <AttitudePrintView
        open={printState.open}
        mode={printState.mode}
        school={school}
        academicYear={selectedYear}
        teacherName={profile?.displayName || school?.paiTeacherName || 'Guru PAI'}
        teacherNip={profile?.nip || school?.paiTeacherNip}
        className={activeClass?.name || 'Semua Kelas'}
        period={period}
        recap={recap}
        studentRow={printState.studentRow}
        studentObservations={
          printState.studentRow
            ? scopedClassObservations.filter(
                (o) => o.studentId === printState.studentRow?.studentId
              )
            : []
        }
        studentDescription={printState.studentDescription}
        onClose={() => setPrintState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
