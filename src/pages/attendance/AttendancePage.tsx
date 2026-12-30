import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  CheckCheck,
  CloudOff,
  Download,
  History,
  Pencil,
  Printer,
  Save,
  Search,
  Trash2,
  UserCheck,
  Users,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useToast } from '../../context/ToastContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { listClasses } from '../../repositories/classRepository';
import { listStudents } from '../../repositories/studentRepository';
import {
  deleteAttendanceSession,
  listAttendanceSessions,
  saveAttendanceSession,
} from '../../repositories/attendanceRepository';
import { recordAuditLog } from '../../repositories/auditLogRepository';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import { Modal } from '../../components/Modal';
import { AttendancePrintView } from '../../features/attendance/AttendancePrintView';
import {
  ATTENDANCE_LABELS,
  ATTENDANCE_QUICK_NOTES,
  ATTENDANCE_SESSION_LABELS,
  BOOTSTRAP_ADMIN_EMAIL,
} from '../../utils/constants';
import {
  ATTENDANCE_ATTENTION_LABELS,
  buildStudentAttendanceRecap,
  computeAttendanceOverviewStats,
  computeAttendanceRate,
  computeSummaryFromInput,
  extractMonthOptions,
  formatYearMonthId,
  getLocalTodayIso,
  makeAttendanceSessionId,
  validateAttendanceSessionForm,
} from '../../utils/attendanceUtils';
import {
  exportAttendanceRecapToExcel,
  exportAttendanceSessionsToExcel,
} from '../../utils/attendanceExcel';
import {
  formatIndonesianDate,
  generateClientTxId,
  toMillis,
} from '../../utils/syncLogic';
import type {
  AttendanceCode,
  AttendanceSession,
  AttendanceSessionFormInput,
  ClassRoom,
  OfflineQueueItem,
  SemesterType,
  Student,
} from '../../types';

interface AttendancePageProps {
  syncItems?: OfflineQueueItem[];
  onEnqueueSync?: (item: OfflineQueueItem) => Promise<void>;
  isSyncing?: boolean;
  onSyncNow?: () => Promise<{ synced: number; failed: number; conflicts: number }>;
}

type AttendanceTab = 'input' | 'history' | 'recap';
const ATTENDANCE_CODES: AttendanceCode[] = ['H', 'S', 'I', 'A'];

function codeActiveClass(code: AttendanceCode): string {
  switch (code) {
    case 'H':
      return 'bg-toska-600 text-white border-toska-600';
    case 'S':
      return 'bg-amber-500 text-white border-amber-500';
    case 'I':
      return 'bg-blue-600 text-white border-blue-600';
    case 'A':
      return 'bg-[#e16152] text-white border-[#e16152]';
  }
}

function isNetworkFailure(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return (
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('unavailable')
  );
}

export function AttendancePage({
  syncItems = [],
  onEnqueueSync,
}: AttendancePageProps) {
  const { user, profile, school } = useAuth();
  const { selectedYear } = useAcademicYears();
  const { isOnline } = useOnlineStatus();
  const { showToast } = useToast();

  const schoolId = profile?.schoolId || school?.schoolId || '';
  const academicYearId = selectedYear?.id || '';
  const canEditAcademic =
    user?.email === BOOTSTRAP_ADMIN_EMAIL || profile?.role === 'guru';

  const [tab, setTab] = useState<AttendanceTab>('input');
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Input form state
  const [selectedClassId, setSelectedClassId] = useState('');
  const [inputDate, setInputDate] = useState(() => getLocalTodayIso());
  const [inputSemester, setInputSemester] = useState<SemesterType>('ganjil');
  const [sessionLabel, setSessionLabel] = useState<string>('Pelajaran PAI');
  const [records, setRecords] = useState<Record<string, AttendanceCode>>({});
  const [studentNotes, setStudentNotes] = useState<Record<string, string>>({});
  const [sessionNotes, setSessionNotes] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // History filters
  const [histSemester, setHistSemester] = useState<'all' | SemesterType>('all');
  const [histClassId, setHistClassId] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState<AttendanceSession | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Recap filters
  const [recapClassId, setRecapClassId] = useState('');
  const [recapMonth, setRecapMonth] = useState('all');

  // Print preview
  const [printOpen, setPrintOpen] = useState(false);
  const [printMode, setPrintMode] = useState<'recap' | 'session'>('recap');
  const [printSession, setPrintSession] = useState<AttendanceSession | null>(null);

  const loadData = useCallback(async () => {
    if (!schoolId || !academicYearId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [cList, sList, aList] = await Promise.all([
        listClasses(schoolId),
        listStudents(schoolId),
        listAttendanceSessions(schoolId, academicYearId),
      ]);
      const sortedClasses = cList.sort((a, b) => a.grade - b.grade);
      setClasses(sortedClasses);
      setStudents(sList);
      setSessions(aList);
      setSelectedClassId((prev) => prev || sortedClasses[0]?.id || '');
      setRecapClassId((prev) => prev || sortedClasses[0]?.id || '');
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [schoolId, academicYearId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (selectedYear?.activeSemester) {
      setInputSemester(selectedYear.activeSemester);
    }
  }, [selectedYear?.activeSemester]);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || null,
    [classes, selectedClassId]
  );

  // Existing session for current class + date (if already saved on server)
  const existingSession = useMemo(() => {
    if (!selectedClassId || !inputDate) return null;
    const detId = makeAttendanceSessionId(academicYearId, selectedClassId, inputDate);
    return (
      sessions.find(
        (s) =>
          s.id === detId || (s.classId === selectedClassId && s.date === inputDate)
      ) || null
    );
  }, [sessions, academicYearId, selectedClassId, inputDate]);

  // Pending offline queue item for current class + date
  const pendingQueueForSelection = useMemo(() => {
    if (!selectedClassId || !inputDate) return null;
    const detId = makeAttendanceSessionId(academicYearId, selectedClassId, inputDate);
    return (
      syncItems.find(
        (item) =>
          item.entityType === 'attendanceSession' &&
          item.documentId === detId &&
          (item.status === 'pending' || item.status === 'failed' || item.status === 'conflict')
      ) || null
    );
  }, [syncItems, academicYearId, selectedClassId, inputDate]);

  // Sync form when switching class or date
  useEffect(() => {
    setFormErrors({});
    if (existingSession) {
      setInputSemester(existingSession.semester);
      setSessionLabel(existingSession.sessionLabel || 'Pelajaran PAI');
      setRecords({ ...(existingSession.records || {}) });
      setStudentNotes({ ...(existingSession.studentNotes || {}) });
      setSessionNotes(existingSession.notes || '');
    } else if (pendingQueueForSelection) {
      const input = pendingQueueForSelection.payload.input as
        | AttendanceSessionFormInput
        | undefined;
      if (input) {
        setInputSemester(input.semester);
        setSessionLabel(input.sessionLabel || 'Pelajaran PAI');
        setRecords({ ...(input.records || {}) });
        setStudentNotes({ ...(input.studentNotes || {}) });
        setSessionNotes(input.notes || '');
      }
    } else {
      setRecords({});
      setStudentNotes({});
      setSessionNotes('');
    }
  }, [existingSession, pendingQueueForSelection, selectedClassId, inputDate]);

  const classStudents = useMemo(() => {
    if (!selectedClassId) return [];
    return students
      .filter((s) => s.status === 'active' && s.currentClassId === selectedClassId)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [students, selectedClassId]);

  const visibleStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) || (s.nis || '').toLowerCase().includes(q)
    );
  }, [classStudents, studentSearch]);

  const liveSummary = useMemo(() => computeSummaryFromInput(records), [records]);
  const unmarkedCount = useMemo(() => {
    let count = 0;
    for (const stu of classStudents) {
      if (!records[stu.id]) count += 1;
    }
    return count;
  }, [classStudents, records]);

  // History filtered
  const filteredHistory = useMemo(() => {
    return sessions.filter((s) => {
      if (histSemester !== 'all' && s.semester !== histSemester) return false;
      if (histClassId !== 'all' && s.classId !== histClassId) return false;
      return true;
    });
  }, [sessions, histSemester, histClassId]);

  const overviewStats = useMemo(
    () => computeAttendanceOverviewStats(filteredHistory),
    [filteredHistory]
  );

  // Recap data
  const recapClass = useMemo(
    () => classes.find((c) => c.id === recapClassId) || null,
    [classes, recapClassId]
  );
  const recapClassSessions = useMemo(
    () => sessions.filter((s) => s.classId === recapClassId),
    [sessions, recapClassId]
  );
  const monthOptions = useMemo(
    () => extractMonthOptions(recapClassSessions),
    [recapClassSessions]
  );
  const recapStudents = useMemo(
    () => students.filter((s) => s.status === 'active' && s.currentClassId === recapClassId),
    [students, recapClassId]
  );
  const recapRows = useMemo(
    () =>
      buildStudentAttendanceRecap(recapStudents, recapClassSessions, {
        month: recapMonth === 'all' ? undefined : recapMonth,
      }),
    [recapStudents, recapClassSessions, recapMonth]
  );
  const recapAttentionCount = useMemo(
    () => recapRows.filter((r) => r.level === 'perhatian').length,
    [recapRows]
  );

  function setStudentStatus(studentId: string, code: AttendanceCode) {
    setRecords((prev) => ({ ...prev, [studentId]: code }));
    if (code === 'H') {
      setStudentNotes((prev) => {
        if (!prev[studentId]) return prev;
        const next = { ...prev };
        delete next[studentId];
        return next;
      });
    }
    setFormErrors((prev) => {
      if (!prev.records) return prev;
      const next = { ...prev };
      delete next.records;
      return next;
    });
  }

  function handleMarkAllPresent() {
    const next: Record<string, AttendanceCode> = {};
    for (const stu of classStudents) {
      next[stu.id] = 'H';
    }
    setRecords(next);
    setStudentNotes({});
    setFormErrors((prev) => {
      const copy = { ...prev };
      delete copy.records;
      return copy;
    });
  }

  async function queueOffline(
    input: AttendanceSessionFormInput,
    classRoom: ClassRoom
  ) {
    if (!onEnqueueSync || !schoolId || !academicYearId) return false;
    const docId = makeAttendanceSessionId(academicYearId, classRoom.id, input.date);
    const txId = generateClientTxId();
    const item: OfflineQueueItem = {
      clientTxId: txId,
      entityType: 'attendanceSession',
      operation: existingSession ? 'update' : 'create',
      schoolId,
      documentId: docId,
      payload: {
        academicYearId,
        input,
        classId: classRoom.id,
        className: classRoom.name,
        grade: classRoom.grade,
        phase: classRoom.phase,
        recordedByName: profile?.displayName || 'Guru PAI',
      },
      baseUpdatedAtMs: existingSession
        ? toMillis(existingSession.updatedAt) || undefined
        : undefined,
      status: 'pending',
      createdAtIso: new Date().toISOString(),
      retries: 0,
    };
    await onEnqueueSync(item);
    return true;
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canEditAcademic || !user || !profile || !schoolId || !academicYearId) return;

    const input: AttendanceSessionFormInput = {
      date: inputDate.trim(),
      classId: selectedClassId,
      semester: inputSemester,
      sessionLabel: sessionLabel.trim(),
      records,
      studentNotes,
      notes: sessionNotes.trim(),
    };

    const check = validateAttendanceSessionForm(input, classStudents.length);
    if (!check.valid) {
      setFormErrors(check.errors);
      showToast({
        type: 'error',
        title: 'Data belum lengkap',
        description: Object.values(check.errors)[0] || 'Periksa kembali input absensi.',
      });
      return;
    }

    if (!selectedClass) {
      setFormErrors({ classId: 'Kelas tidak ditemukan.' });
      return;
    }

    setSaving(true);
    setFormErrors({});

    if (!isOnline) {
      try {
        const queued = await queueOffline(input, selectedClass);
        if (queued) {
          showToast({
            type: 'warning',
            title: 'Menunggu Sinkronisasi',
            description: `Absensi ${selectedClass.name} (${formatIndonesianDate(input.date)}) disimpan sementara di perangkat dan akan dikirim saat online.`,
          });
        }
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Gagal menyimpan offline',
          description: getFriendlyFirebaseError(err),
        });
      } finally {
        setSaving(false);
      }
      return;
    }

    try {
      const result = await saveAttendanceSession(
        schoolId,
        academicYearId,
        user.uid,
        profile.displayName || 'Guru PAI',
        input,
        selectedClass
      );
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action:
          result.mode === 'updated'
            ? 'UPDATE_ATTENDANCE_SESSION'
            : 'CREATE_ATTENDANCE_SESSION',
        entityType: 'attendanceSession',
        entityId: result.session.id,
        summary: `${result.mode === 'updated' ? 'Memperbarui' : 'Mencatat'} absensi ${selectedClass.name} (${input.date}) — H:${result.session.summary.hadir} S:${result.session.summary.sakit} I:${result.session.summary.izin} A:${result.session.summary.alpha}`,
      });
      showToast({
        type: 'success',
        title:
          result.mode === 'updated' ? 'Absensi diperbarui' : 'Absensi berhasil disimpan',
        description: `${selectedClass.name} · ${formatIndonesianDate(input.date)} (H:${result.session.summary.hadir}, S:${result.session.summary.sakit}, I:${result.session.summary.izin}, A:${result.session.summary.alpha})`,
      });
      await loadData();
    } catch (err) {
      if (isNetworkFailure(err) && onEnqueueSync) {
        await queueOffline(input, selectedClass);
        showToast({
          type: 'warning',
          title: 'Disimpan ke antrean offline',
          description:
            'Koneksi terputus saat menyimpan. Data menunggu sinkronisasi otomatis.',
        });
      } else {
        const msg = getFriendlyFirebaseError(err);
        setFormErrors({ form: msg });
        showToast({
          type: 'error',
          title: 'Gagal menyimpan absensi',
          description: msg,
        });
      }
    } finally {
      setSaving(false);
    }
  }

  function handleEditFromHistory(session: AttendanceSession) {
    setSelectedClassId(session.classId);
    setInputDate(session.date);
    setTab('input');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !user || !profile || !schoolId || !academicYearId) return;
    setDeleting(true);
    try {
      await deleteAttendanceSession(schoolId, deleteTarget.id);
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'DELETE_ATTENDANCE_SESSION',
        entityType: 'attendanceSession',
        entityId: deleteTarget.id,
        summary: `Menghapus absensi ${deleteTarget.className} (${deleteTarget.date})`,
      });
      showToast({
        type: 'info',
        title: 'Sesi absensi dihapus',
        description: `${deleteTarget.className} · ${formatIndonesianDate(deleteTarget.date)}`,
      });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus sesi',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setDeleting(false);
    }
  }

  const pendingAttendanceCount = syncItems.filter(
    (i) =>
      i.entityType === 'attendanceSession' &&
      (i.status === 'pending' || i.status === 'failed' || i.status === 'conflict')
  ).length;

  if (!selectedYear) {
    return (
      <EmptyState
        title="Belum ada tahun ajaran aktif"
        description="Pilih atau tambahkan tahun ajaran terlebih dahulu untuk mengelola absensi peserta didik."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 print:hidden">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Kehadiran Peserta Didik · TA {selectedYear.name}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Absensi Siswa
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pencatatan kehadiran harian yang cepat di HP maupun desktop, terhubung ke data kelas, riwayat sesi, dan rekap bulanan.
          </p>
        </div>

        {pendingAttendanceCount > 0 && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 self-start sm:self-auto">
            <CloudOff className="h-4 w-4 shrink-0 text-amber-600" />
            <span>{pendingAttendanceCount} absensi Menunggu Sinkronisasi</span>
          </div>
        )}
      </section>

      {!canEditAcademic && (
        <div
          role="note"
          className="print:hidden rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          Mode baca saja: akun admin sekunder dapat melihat riwayat dan rekap absensi, tetapi tidak dapat menyimpan atau menghapus data kehadiran.
        </div>
      )}

      {/* Tabs */}
      <nav
        aria-label="Tab modul absensi"
        className="print:hidden grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5"
      >
        {(
          [
            ['input', 'Input Absensi', UserCheck],
            ['history', 'Riwayat Sesi', History],
            ['recap', 'Rekap Siswa', CalendarCheck],
          ] as [AttendanceTab, string, React.ComponentType<{ className?: string }>][]
        ).map(([id, label, Icon]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold transition-colors ${
                active
                  ? 'bg-toska-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <TableSkeleton rows={5} />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <ErrorState message={error} onRetry={() => void loadData()} />
        </div>
      ) : classes.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <EmptyState
            title="Belum ada kelas aktif"
            description="Tambahkan rombongan belajar kelas I–VI terlebih dahulu pada menu Peserta Didik."
          />
        </div>
      ) : tab === 'input' ? (
        /* TAB 1: INPUT ABSENSI (Mobile-First One-Hand Friendly) */
        <form onSubmit={handleSave} noValidate className="space-y-4 pb-24 sm:pb-6">
          {formErrors.form && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#c44536]"
            >
              {formErrors.form}
            </div>
          )}

          {/* Session selector card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label htmlFor="att-class" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kelas
                </label>
                <select
                  id="att-class"
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Fase {c.phase})
                    </option>
                  ))}
                </select>
                {formErrors.classId && (
                  <p className="mt-1 text-xs text-[#c44536]">{formErrors.classId}</p>
                )}
              </div>

              <div>
                <label htmlFor="att-date" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal
                </label>
                <input
                  id="att-date"
                  type="date"
                  value={inputDate}
                  onChange={(e) => setInputDate(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
                />
                {formErrors.date && (
                  <p className="mt-1 text-xs text-[#c44536]">{formErrors.date}</p>
                )}
              </div>

              <div>
                <label htmlFor="att-semester" className="block text-xs font-semibold text-slate-700 mb-1">
                  Semester
                </label>
                <select
                  id="att-semester"
                  value={inputSemester}
                  onChange={(e) => setInputSemester(e.target.value as SemesterType)}
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
                >
                  <option value="ganjil">Ganjil</option>
                  <option value="genap">Genap</option>
                </select>
              </div>

              <div>
                <label htmlFor="att-label" className="block text-xs font-semibold text-slate-700 mb-1">
                  Sesi / Jam Pelajaran
                </label>
                <select
                  id="att-label"
                  value={sessionLabel}
                  onChange={(e) => setSessionLabel(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
                >
                  {ATTENDANCE_SESSION_LABELS.map((lbl) => (
                    <option key={lbl} value={lbl}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {existingSession && (
              <div className="rounded-xl border border-toska-200 bg-toska-50/70 px-3.5 py-2.5 text-xs text-toska-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>
                  Data absensi <strong>{selectedClass?.name}</strong> tanggal{' '}
                  <strong>{formatIndonesianDate(inputDate)}</strong> sudah tersimpan (mode edit otomatis, mencegah duplikasi).
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPrintMode('session');
                    setPrintSession(existingSession);
                    setPrintOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 font-semibold text-toska-800 hover:underline self-start sm:self-auto"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Cetak Sesi
                </button>
              </div>
            )}

            {pendingQueueForSelection && !existingSession && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
                <CloudOff className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Data absensi tanggal ini berada di antrean lokal (Menunggu Sinkronisasi).
                </span>
              </div>
            )}
          </section>

          {/* Summary strip + Search + Mark All Present */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="grid grid-cols-5 gap-2 text-center">
              <div className="rounded-xl bg-toska-50 py-2">
                <p className="text-[11px] font-medium text-toska-800">Hadir</p>
                <p className="text-lg font-bold font-mono tabular-nums text-toska-700">
                  {liveSummary.hadir}
                </p>
              </div>
              <div className="rounded-xl bg-amber-50 py-2">
                <p className="text-[11px] font-medium text-amber-800">Sakit</p>
                <p className="text-lg font-bold font-mono tabular-nums text-amber-700">
                  {liveSummary.sakit}
                </p>
              </div>
              <div className="rounded-xl bg-blue-50 py-2">
                <p className="text-[11px] font-medium text-blue-800">Izin</p>
                <p className="text-lg font-bold font-mono tabular-nums text-blue-700">
                  {liveSummary.izin}
                </p>
              </div>
              <div className="rounded-xl bg-red-50 py-2">
                <p className="text-[11px] font-medium text-[#c44536]">Alpha</p>
                <p className="text-lg font-bold font-mono tabular-nums text-[#c44536]">
                  {liveSummary.alpha}
                </p>
              </div>
              <div className="rounded-xl bg-slate-100 py-2">
                <p className="text-[11px] font-medium text-slate-600">Belum</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-700">
                  {unmarkedCount}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Cari nama atau NIS peserta didik..."
                  aria-label="Cari peserta didik"
                  className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-toska-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-toska-600/20"
                />
              </div>
              {canEditAcademic && classStudents.length > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllPresent}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-toska-200 bg-toska-50 px-4 text-sm font-semibold text-toska-800 hover:bg-toska-100 transition-colors whitespace-nowrap"
                >
                  <CheckCheck className="h-4 w-4" />
                  Tandai Semua Hadir
                </button>
              )}
            </div>

            {formErrors.records && (
              <p className="text-xs font-medium text-[#c44536]" role="alert">
                {formErrors.records}
              </p>
            )}
          </section>

          {/* Student list (single-column cards, large touch targets) */}
          <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            {classStudents.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="Belum ada peserta didik aktif di kelas ini"
                  description="Tambahkan peserta didik ke kelas ini terlebih dahulu melalui menu Peserta Didik."
                />
              </div>
            ) : visibleStudents.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                Tidak ada peserta didik yang cocok dengan pencarian &ldquo;{studentSearch}&rdquo;.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {visibleStudents.map((stu, idx) => {
                  const status = records[stu.id];
                  const showNote = status && status !== 'H';
                  return (
                    <li key={stu.id} className="p-4 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm sm:text-base font-semibold text-slate-900">
                            <span className="font-mono text-xs text-slate-400 mr-2 tabular-nums">
                              {idx + 1}.
                            </span>
                            {stu.fullName}
                          </p>
                          <p className="text-xs text-slate-500 pl-5">
                            {stu.nis ? `NIS ${stu.nis}` : 'Tanpa NIS'}
                            {status ? ` · ${ATTENDANCE_LABELS[status]}` : ' · Belum diisi'}
                          </p>
                        </div>

                        <div
                          className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center shrink-0"
                          role="group"
                          aria-label={`Kehadiran ${stu.fullName}`}
                        >
                          {ATTENDANCE_CODES.map((code) => {
                            const active = status === code;
                            return (
                              <button
                                key={code}
                                type="button"
                                disabled={!canEditAcademic}
                                onClick={() => setStudentStatus(stu.id, code)}
                                className={`h-11 sm:w-14 rounded-xl border text-sm font-bold transition-colors disabled:opacity-60 ${
                                  active
                                    ? codeActiveClass(code)
                                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                {code}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {showNote && (
                        <div className="pl-0 sm:pl-5 space-y-1.5">
                          <input
                            type="text"
                            disabled={!canEditAcademic}
                            maxLength={120}
                            value={studentNotes[stu.id] || ''}
                            onChange={(e) =>
                              setStudentNotes((prev) => ({
                                ...prev,
                                [stu.id]: e.target.value,
                              }))
                            }
                            placeholder={`Keterangan ${ATTENDANCE_LABELS[status].toLowerCase()} (opsional)...`}
                            className="w-full h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-800 focus:border-toska-600 focus:bg-white focus:outline-none"
                          />
                          {canEditAcademic && (
                            <div className="flex flex-wrap gap-1.5">
                              {ATTENDANCE_QUICK_NOTES.slice(0, 4).map((note) => (
                                <button
                                  key={note}
                                  type="button"
                                  onClick={() =>
                                    setStudentNotes((prev) => ({
                                      ...prev,
                                      [stu.id]: note,
                                    }))
                                  }
                                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:border-toska-300 hover:text-toska-700"
                                >
                                  {note}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Session notes */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <label htmlFor="att-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Catatan Umum Sesi (Opsional)
            </label>
            <textarea
              id="att-notes"
              disabled={!canEditAcademic}
              rows={2}
              maxLength={400}
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
              placeholder="Contoh: Beberapa siswa mengikuti lomba keagamaan di kecamatan."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-toska-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-toska-600/20 disabled:opacity-60"
            />
            {formErrors.notes && (
              <p className="mt-1 text-xs text-[#c44536]">{formErrors.notes}</p>
            )}
          </section>

          {/* Sticky bottom save bar on mobile, normal right-aligned on desktop */}
          {canEditAcademic && classStudents.length > 0 && (
            <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur p-3 sm:static sm:border-0 sm:bg-transparent sm:p-0">
              <div className="mx-auto max-w-[1280px] flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-slate-600 tabular-nums">
                  Tercatat: <strong className="text-slate-900">{liveSummary.total}</strong> /{' '}
                  {classStudents.length} siswa
                  {unmarkedCount > 0 ? ` · ${unmarkedCount} belum diisi` : ''}
                </p>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-toska-600 px-6 text-sm font-bold text-white shadow-sm hover:bg-toska-700 disabled:opacity-60 whitespace-nowrap"
                >
                  <Save className="h-4 w-4" />
                  {saving
                    ? 'Menyimpan...'
                    : !isOnline
                    ? 'Simpan Offline'
                    : existingSession
                    ? 'Perbarui Absensi'
                    : 'Simpan Absensi'}
                </button>
              </div>
            </div>
          )}
        </form>
      ) : tab === 'history' ? (
        /* TAB 2: RIWAYAT SESI */
        <div className="space-y-4">
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Total Sesi</p>
                <History className="h-4 w-4 text-toska-600" />
              </div>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {overviewStats.totalSessions}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Rata-rata Hadir</p>
                <CalendarCheck className="h-4 w-4 text-toska-600" />
              </div>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-toska-700">
                {overviewStats.averageAttendancePct}%
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Total Alpha</p>
                <AlertTriangle className="h-4 w-4 text-[#e16152]" />
              </div>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#c44536]">
                {overviewStats.totalAlpha}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Kelas Tercatat</p>
                <Users className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {overviewStats.classCount}
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <select
                value={histSemester}
                onChange={(e) => setHistSemester(e.target.value as 'all' | SemesterType)}
                aria-label="Filter semester riwayat"
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-toska-600 focus:outline-none"
              >
                <option value="all">Semua Semester</option>
                <option value="ganjil">Ganjil</option>
                <option value="genap">Genap</option>
              </select>
              <select
                value={histClassId}
                onChange={(e) => setHistClassId(e.target.value)}
                aria-label="Filter kelas riwayat"
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-toska-600 focus:outline-none"
              >
                <option value="all">Semua Kelas</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={filteredHistory.length === 0}
              onClick={() =>
                exportAttendanceSessionsToExcel({
                  sessions: filteredHistory,
                  academicYearName: selectedYear.name,
                })
              }
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Ekspor Excel
            </button>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            {filteredHistory.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="Belum ada riwayat absensi"
                  description="Gunakan tab Input Absensi untuk mulai mencatat kehadiran peserta didik."
                  actionLabel={canEditAcademic ? 'Mulai Input Absensi' : undefined}
                  onAction={canEditAcademic ? () => setTab('input') : undefined}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">Tanggal</th>
                      <th className="px-4 py-3 whitespace-nowrap">Kelas / Sesi</th>
                      <th className="px-4 py-3 whitespace-nowrap">H / S / I / A</th>
                      <th className="px-4 py-3 whitespace-nowrap">% Hadir</th>
                      <th className="px-4 py-3">Dicatat Oleh</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredHistory.map((s) => {
                      const pct = computeAttendanceRate(s.summary);
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <p className="font-medium text-slate-900 tabular-nums">
                              {formatIndonesianDate(s.date)}
                            </p>
                            <p className="text-xs text-slate-500 capitalize">
                              Semester {s.semester}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <p className="font-semibold text-slate-900">{s.className}</p>
                            <p className="text-xs text-slate-500">
                              {s.sessionLabel || `Fase ${s.phase}`}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs tabular-nums">
                            <span className="text-toska-700 font-semibold">H:{s.summary.hadir}</span>{' '}
                            · <span className="text-amber-700">S:{s.summary.sakit}</span> ·{' '}
                            <span className="text-blue-700">I:{s.summary.izin}</span> ·{' '}
                            <span className="text-[#c44536]">A:{s.summary.alpha}</span>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-mono text-sm font-bold tabular-nums text-slate-900">
                            {pct}%
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600">
                            <p className="font-medium text-slate-800">{s.recordedByName}</p>
                            {s.notes && (
                              <p className="text-slate-500 line-clamp-1 max-w-[200px]">
                                {s.notes}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setPrintMode('session');
                                  setPrintSession(s);
                                  setPrintOpen(true);
                                }}
                                aria-label={`Cetak absensi ${s.className} ${s.date}`}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                              >
                                <Printer className="h-4 w-4" />
                              </button>
                              {canEditAcademic && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleEditFromHistory(s)}
                                    aria-label={`Edit absensi ${s.className} ${s.date}`}
                                    className="rounded-lg p-1.5 text-slate-500 hover:bg-toska-50 hover:text-toska-700"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(s)}
                                    aria-label={`Hapus absensi ${s.className} ${s.date}`}
                                    className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-[#e16152]"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        /* TAB 3: REKAP BULANAN & SISWA */
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <select
                value={recapClassId}
                onChange={(e) => {
                  setRecapClassId(e.target.value);
                  setRecapMonth('all');
                }}
                aria-label="Pilih kelas rekap"
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium focus:border-toska-600 focus:outline-none"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={recapMonth}
                onChange={(e) => setRecapMonth(e.target.value)}
                aria-label="Pilih bulan rekap"
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-toska-600 focus:outline-none"
              >
                <option value="all">Semua Bulan</option>
                {monthOptions.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatYearMonthId(ym)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={recapRows.length === 0}
                onClick={() => {
                  setPrintMode('recap');
                  setPrintSession(null);
                  setPrintOpen(true);
                }}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Printer className="h-4 w-4" />
                Cetak / PDF A4
              </button>
              <button
                type="button"
                disabled={recapRows.length === 0}
                onClick={() =>
                  exportAttendanceRecapToExcel({
                    recap: recapRows,
                    className: recapClass?.name || 'kelas',
                    academicYearName: selectedYear.name,
                    month: recapMonth === 'all' ? undefined : recapMonth,
                  })
                }
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-toska-600 px-3.5 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                Ekspor Excel
              </button>
            </div>
          </section>

          {recapAttentionCount > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#c44536] flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Terdapat <strong>{recapAttentionCount} peserta didik</strong> dengan persentase kehadiran di bawah 80% pada periode ini.
              </span>
            </div>
          )}

          <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            {recapRows.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="Belum ada peserta didik aktif pada kelas ini"
                  description="Pastikan data siswa telah terdaftar pada kelas yang dipilih."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3 w-10 text-center">No</th>
                      <th className="px-4 py-3">Peserta Didik</th>
                      <th className="px-3 py-3 text-center">H</th>
                      <th className="px-3 py-3 text-center">S</th>
                      <th className="px-3 py-3 text-center">I</th>
                      <th className="px-3 py-3 text-center">A</th>
                      <th className="px-3 py-3 text-center">Total</th>
                      <th className="px-4 py-3 text-center">% Hadir</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recapRows.map((row, idx) => (
                      <tr key={row.studentId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 text-center text-xs text-slate-400 font-mono tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{row.studentName}</p>
                          <p className="text-xs text-slate-500 font-mono">{row.nis || '-'}</p>
                        </td>
                        <td className="px-3 py-3 text-center font-mono tabular-nums text-toska-700 font-semibold">
                          {row.hadir}
                        </td>
                        <td className="px-3 py-3 text-center font-mono tabular-nums text-amber-700">
                          {row.sakit}
                        </td>
                        <td className="px-3 py-3 text-center font-mono tabular-nums text-blue-700">
                          {row.izin}
                        </td>
                        <td className="px-3 py-3 text-center font-mono tabular-nums text-[#c44536] font-semibold">
                          {row.alpha}
                        </td>
                        <td className="px-3 py-3 text-center font-mono tabular-nums text-slate-700">
                          {row.total}
                        </td>
                        <td className="px-4 py-3 text-center font-mono font-bold tabular-nums text-slate-900">
                          {row.total > 0 ? `${row.percentage}%` : '—'}
                        </td>
                        <td
                          className={`px-4 py-3 text-xs font-semibold whitespace-nowrap ${
                            row.level === 'baik'
                              ? 'text-toska-700'
                              : row.level === 'pantau'
                              ? 'text-amber-700'
                              : row.level === 'perhatian'
                              ? 'text-[#c44536]'
                              : 'text-slate-400'
                          }`}
                        >
                          {ATTENDANCE_ATTENTION_LABELS[row.level]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Print view */}
      <AttendancePrintView
        open={printOpen}
        mode={printMode}
        school={school}
        academicYear={selectedYear}
        className={recapClass?.name || selectedClass?.name || 'Kelas'}
        month={recapMonth === 'all' ? undefined : recapMonth}
        recap={recapRows}
        session={printSession}
        students={students}
        onClose={() => setPrintOpen(false)}
      />

      {/* Delete confirmation */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Sesi Absensi?"
        description="Tindakan ini akan menghapus catatan kehadiran pada tanggal dan kelas tersebut secara permanen."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            Apakah Anda yakin ingin menghapus absensi{' '}
            <span className="font-semibold">{deleteTarget?.className}</span> pada{' '}
            <span className="font-semibold">
              {deleteTarget ? formatIndonesianDate(deleteTarget.date) : ''}
            </span>
            ?
          </p>
          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="rounded-lg bg-[#e16152] px-4 py-2 text-sm font-medium text-white hover:bg-[#c44536] disabled:opacity-60"
            >
              {deleting ? 'Menghapus...' : 'Hapus Sesi'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
