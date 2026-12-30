import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  Clock,
  Download,
  FileText,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useToast } from '../../context/ToastContext';
import { listClasses } from '../../repositories/classRepository';
import { listStudents } from '../../repositories/studentRepository';
import { listLearningObjectives } from '../../repositories/curriculumRepository';
import { listLessonModules } from '../../repositories/planningRepository';
import {
  createTeachingJournal,
  deleteTeachingJournal,
  listTeachingJournals,
  updateTeachingJournal,
} from '../../repositories/journalRepository';
import { recordAuditLog } from '../../repositories/auditLogRepository';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import { Modal } from '../../components/Modal';
import { TeachingJournalModal } from '../../features/journals/TeachingJournalModal';
import { BOOTSTRAP_ADMIN_EMAIL } from '../../utils/constants';
import { computeJournalStats } from '../../utils/assessmentUtils';
import { exportJournalsToExcel } from '../../utils/assessmentExcel';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type {
  ClassRoom,
  LearningObjective,
  LessonModule,
  SemesterType,
  Student,
  TeachingJournal,
  TeachingJournalFormInput,
} from '../../types';

export function JournalsPage() {
  const { user, profile, school } = useAuth();
  const { selectedYear } = useAcademicYears();
  const { showToast } = useToast();

  const schoolId = profile?.schoolId || school?.schoolId || '';
  const academicYearId = selectedYear?.id || '';
  const canEditAcademic =
    user?.email === BOOTSTRAP_ADMIN_EMAIL || profile?.role === 'guru';

  const [journals, setJournals] = useState<TeachingJournal[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [tps, setTps] = useState<LearningObjective[]>([]);
  const [modules, setModules] = useState<LessonModule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [semesterFilter, setSemesterFilter] = useState<'all' | SemesterType>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TeachingJournal | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TeachingJournal | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!schoolId || !academicYearId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [jList, cList, sList, tpList, mList] = await Promise.all([
        listTeachingJournals(schoolId, academicYearId),
        listClasses(schoolId),
        listStudents(schoolId),
        listLearningObjectives(schoolId, academicYearId),
        listLessonModules(schoolId, academicYearId),
      ]);
      setJournals(jList);
      setClasses(cList.sort((a, b) => a.grade - b.grade));
      setStudents(sList);
      setTps(tpList);
      setModules(mList);
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [schoolId, academicYearId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const tpMap = useMemo(() => new Map(tps.map((t) => [t.id, t])), [tps]);
  const moduleMap = useMemo(() => new Map(modules.map((m) => [m.id, m])), [modules]);

  const filteredJournals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return journals.filter((j) => {
      if (semesterFilter !== 'all' && j.semester !== semesterFilter) return false;
      if (classFilter !== 'all' && j.classId !== classFilter) return false;
      if (q) {
        const tpCode = tpMap.get(j.learningObjectiveId)?.code || '';
        const haystack =
          `${j.materialTitle} ${j.method} ${j.activities} ${j.className} ${tpCode}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [journals, semesterFilter, classFilter, searchQuery, tpMap]);

  const stats = useMemo(
    () => computeJournalStats(filteredJournals),
    [filteredJournals]
  );

  async function handleSaveJournal(
    input: TeachingJournalFormInput,
    classRoom: ClassRoom
  ) {
    if (!user || !profile || !schoolId || !academicYearId) return;
    if (editing) {
      await updateTeachingJournal(schoolId, editing.id, user.uid, input, classRoom);
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'UPDATE_JOURNAL',
        entityType: 'teachingJournal',
        entityId: editing.id,
        summary: `Memperbarui jurnal ${classRoom.name} (${input.date}): ${input.materialTitle}`,
      });
      showToast({ type: 'success', title: 'Jurnal diperbarui', description: input.materialTitle });
    } else {
      const created = await createTeachingJournal(
        schoolId,
        academicYearId,
        user.uid,
        input,
        classRoom
      );
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'CREATE_JOURNAL',
        entityType: 'teachingJournal',
        entityId: created.id,
        summary: `Mencatat jurnal ${classRoom.name} (${input.date}): ${input.materialTitle}`,
      });
      showToast({ type: 'success', title: 'Jurnal tersimpan', description: input.materialTitle });
    }
    await loadData();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !user || !profile || !schoolId || !academicYearId) return;
    setDeleting(true);
    try {
      await deleteTeachingJournal(schoolId, deleteTarget.id);
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'DELETE_JOURNAL',
        entityType: 'teachingJournal',
        entityId: deleteTarget.id,
        summary: `Menghapus jurnal ${deleteTarget.className} (${deleteTarget.date}): ${deleteTarget.materialTitle}`,
      });
      showToast({ type: 'info', title: 'Jurnal dihapus', description: deleteTarget.materialTitle });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus jurnal',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setDeleting(false);
    }
  }

  if (!selectedYear) {
    return (
      <EmptyState
        title="Belum ada tahun ajaran aktif"
        description="Pilih atau tambahkan tahun ajaran terlebih dahulu untuk mengelola jurnal mengajar."
      />
    );
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 print:mb-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Tahap 5 · Pelaksanaan Pembelajaran PAI · TA {selectedYear.name}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Jurnal Mengajar & Presensi
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Catatan pelaksanaan pembelajaran harian per kelas, kehadiran peserta didik, refleksi, dan tindak lanjut.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            Cetak
          </button>
          <button
            type="button"
            disabled={filteredJournals.length === 0}
            onClick={() => exportJournalsToExcel(filteredJournals, tps, selectedYear.name)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Ekspor Excel
          </button>
          {canEditAcademic && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700"
            >
              <Plus className="h-4 w-4" />
              Tambah Jurnal
            </button>
          )}
        </div>
      </section>

      {!canEditAcademic && (
        <div
          role="note"
          className="print:hidden rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          Mode baca saja: akun admin sekunder dapat meninjau jurnal pembelajaran tetapi tidak dapat menambah atau mengubah data akademik guru.
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Total Pertemuan</p>
            <FileText className="h-4 w-4 text-toska-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {stats.totalSessions}
          </p>
          <p className="mt-1 text-xs text-slate-500">Jurnal tercatat</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Total JP Terlaksana</p>
            <Clock className="h-4 w-4 text-[#2563eb]" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {stats.totalJp}
          </p>
          <p className="mt-1 text-xs text-slate-500">Jam pelajaran</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Rata-rata Kehadiran</p>
            <CalendarCheck className="h-4 w-4 text-toska-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {stats.averageAttendancePct}%
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            H:{stats.totalHadir} · S:{stats.totalSakit} · I:{stats.totalIzin} · A:{stats.totalAlpha}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Kelas Tercatat</p>
            <Users className="h-4 w-4 text-[#d97706]" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {stats.classCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Dari {classes.length} kelas aktif</p>
        </div>
      </section>

      {/* Filters */}
      <section className="print:hidden rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari materi, metode, aktivitas, atau kode TP..."
            aria-label="Cari jurnal mengajar"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:border-toska-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
        </div>

        <select
          value={semesterFilter}
          onChange={(e) => setSemesterFilter(e.target.value as 'all' | SemesterType)}
          aria-label="Filter semester"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
        >
          <option value="all">Semua Semester</option>
          <option value="ganjil">Ganjil</option>
          <option value="genap">Genap</option>
        </select>

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          aria-label="Filter kelas"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
        >
          <option value="all">Semua Kelas</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </section>

      {/* List */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-6">
            <TableSkeleton rows={4} />
          </div>
        ) : error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={() => void loadData()} />
          </div>
        ) : filteredJournals.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Belum ada jurnal mengajar"
              description="Catat jurnal pertemuan pertama Anda lengkap dengan TP, aktivitas, presensi siswa, refleksi, dan tindak lanjut."
              actionLabel={canEditAcademic ? 'Tambah Jurnal' : undefined}
              onAction={
                canEditAcademic
                  ? () => {
                      setEditing(null);
                      setModalOpen(true);
                    }
                  : undefined
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Tanggal</th>
                  <th className="px-4 py-3 whitespace-nowrap">Kelas / JP</th>
                  <th className="px-4 py-3">Materi & TP</th>
                  <th className="px-4 py-3">Metode & Aktivitas</th>
                  <th className="px-4 py-3 whitespace-nowrap">Presensi</th>
                  <th className="px-4 py-3">Refleksi / Tindak Lanjut</th>
                  {canEditAcademic && (
                    <th className="px-4 py-3 text-right print:hidden">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredJournals.map((j) => {
                  const tp = tpMap.get(j.learningObjectiveId);
                  const mod = j.lessonModuleId ? moduleMap.get(j.lessonModuleId) : undefined;
                  const s = j.attendanceSummary;
                  return (
                    <tr key={j.id} className="align-top hover:bg-slate-50/70 print-avoid-break">
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="font-medium text-slate-900 tabular-nums">
                          {formatIndonesianDate(j.date)}
                        </p>
                        <p className="text-xs text-slate-500 capitalize">
                          Semester {j.semester}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{j.className}</p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          Fase {j.phase} · {j.jpCount} JP
                        </p>
                      </td>
                      <td className="px-4 py-3.5 min-w-[200px]">
                        <p className="font-semibold text-slate-900">{j.materialTitle}</p>
                        {tp && (
                          <p className="mt-0.5 text-xs text-toska-700 font-medium">
                            {tp.code}
                          </p>
                        )}
                        {mod && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            Modul: {mod.code}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 min-w-[220px] max-w-[300px]">
                        <p className="text-xs font-semibold text-slate-700">{j.method}</p>
                        <p className="mt-1 text-xs text-slate-600 line-clamp-3">
                          {j.activities}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap tabular-nums text-xs">
                        <p className="font-semibold text-toska-700">H: {s?.hadir ?? 0}</p>
                        <p className="text-slate-600">
                          S:{s?.sakit ?? 0} · I:{s?.izin ?? 0} · A:{s?.alpha ?? 0}
                        </p>
                        <p className="text-slate-400">Total: {s?.total ?? 0}</p>
                      </td>
                      <td className="px-4 py-3.5 min-w-[180px] max-w-[260px] text-xs text-slate-600 space-y-1">
                        {j.reflection && (
                          <p>
                            <span className="font-semibold text-slate-700">Refleksi:</span>{' '}
                            {j.reflection}
                          </p>
                        )}
                        {j.followUp && (
                          <p>
                            <span className="font-semibold text-slate-700">Tindak lanjut:</span>{' '}
                            {j.followUp}
                          </p>
                        )}
                        {!j.reflection && !j.followUp && (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      {canEditAcademic && (
                        <td className="px-4 py-3.5 text-right whitespace-nowrap print:hidden">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditing(j);
                                setModalOpen(true);
                              }}
                              aria-label={`Edit jurnal ${j.materialTitle}`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-toska-50 hover:text-toska-700"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(j)}
                              aria-label={`Hapus jurnal ${j.materialTitle}`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-[#e16152]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <TeachingJournalModal
        open={modalOpen}
        editing={editing}
        defaultSemester={selectedYear.activeSemester}
        classes={classes}
        students={students}
        tps={tps}
        modules={modules}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSaveJournal}
      />

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Jurnal Mengajar?"
        description="Tindakan ini akan menghapus catatan pertemuan dan presensi terkait secara permanen."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            Apakah Anda yakin ingin menghapus jurnal{' '}
            <span className="font-semibold">{deleteTarget?.materialTitle}</span> (
            {deleteTarget?.className} · {deleteTarget ? formatIndonesianDate(deleteTarget.date) : ''})?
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
              {deleting ? 'Menghapus...' : 'Hapus Jurnal'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
