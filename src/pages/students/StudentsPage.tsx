import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Upload,
  UserX,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useToast } from '../../context/ToastContext';
import {
  createClassRoom,
  listClasses,
  seedDefaultClasses,
  updateClassRoom,
} from '../../repositories/classRepository';
import {
  bulkImportStudents,
  createStudentWithEnrollment,
  listStudents,
  promoteStudentsBatch,
  setStudentStatus,
  updateStudent,
} from '../../repositories/studentRepository';
import {
  syncStudentPhotoToFamilyLinks,
  updateStudentPhotoAndSyncLinks,
  uploadStudentPhoto,
} from '../../repositories/studentPhotoRepository';
import { recordAuditLog } from '../../repositories/auditLogRepository';
import { exportStudentsToExcel } from '../../utils/excelService';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { BOOTSTRAP_ADMIN_EMAIL, STUDENT_STATUS_LABELS } from '../../utils/constants';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import { StudentAvatar } from '../../components/StudentAvatar';
import { StudentFormModal } from '../../features/students/StudentFormModal';
import { ClassModal } from '../../features/students/ClassModal';
import { ExcelImportModal } from '../../features/students/ExcelImportModal';
import { PromoteStudentsModal } from '../../features/students/PromoteStudentsModal';
import { StudentProfileModal } from '../../features/students/StudentProfileModal';
import type {
  AcademicYear,
  ClassFormInput,
  ClassRoom,
  ImportPreviewRow,
  Student,
  StudentFormInput,
  StudentGender,
  StudentStatus,
} from '../../types';

const PAGE_SIZE = 10;

export function StudentsPage() {
  const { user, profile, school } = useAuth();
  const { academicYears, selectedYear } = useAcademicYears();
  const { showToast } = useToast();

  const schoolId = profile?.schoolId || school?.schoolId || '';

  const [tab, setTab] = useState<'students' | 'classes'>('students');
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & pagination
  const [searchText, setSearchText] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [genderFilter, setGenderFilter] = useState<'all' | StudentGender>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | StudentStatus>('active');
  const [page, setPage] = useState(1);

  // Multi-select for promotion
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Modals
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [profileStudent, setProfileStudent] = useState<Student | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [promoteModalOpen, setPromoteModalOpen] = useState(false);
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRoom | null>(null);
  const [seedingClasses, setSeedingClasses] = useState(false);

  const loadData = useCallback(async () => {
    if (!schoolId || !profile?.isActive) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [clsList, stuList] = await Promise.all([
        listClasses(schoolId),
        listStudents(schoolId),
      ]);
      setClasses(clsList);
      setStudents(stuList);
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [schoolId, profile?.isActive]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c])),
    [classes]
  );

  const studentCountsByClass = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      if (s.status === 'active') {
        map.set(s.currentClassId, (map.get(s.currentClassId) || 0) + 1);
      }
    }
    return map;
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'all' && s.currentClassId !== classFilter) return false;
      if (genderFilter !== 'all' && s.gender !== genderFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (q) {
        const hit =
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.nisn.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [students, searchText, classFilter, genderFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedStudents = filteredStudents.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const activeTotal = students.filter((s) => s.status === 'active').length;
  const maleCount = students.filter((s) => s.status === 'active' && s.gender === 'L').length;
  const femaleCount = students.filter((s) => s.status === 'active' && s.gender === 'P').length;

  const selectedStudents = useMemo(
    () => students.filter((s) => selectedIds.has(s.id)),
    [students, selectedIds]
  );

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectPage() {
    const pageIds = paginatedStudents.map((s) => s.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        for (const id of pageIds) next.delete(id);
      } else {
        for (const id of pageIds) next.add(id);
      }
      return next;
    });
  }

  async function handleSeedDefaultClasses() {
    if (!user || !profile || !schoolId) return;
    setSeedingClasses(true);
    try {
      const list = await seedDefaultClasses(schoolId, user.uid);
      setClasses(list);
      await recordAuditLog({
        schoolId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'SEED_CLASSES',
        entityType: 'classRoom',
        entityId: 'kelas-1-6',
        summary: 'Membuat master kelas standar I sampai VI',
      });
      showToast({
        type: 'success',
        title: 'Kelas I–VI dibuat',
        description: `${list.length} rombongan belajar siap digunakan.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal membuat kelas',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setSeedingClasses(false);
    }
  }

  async function handleSaveClass(input: ClassFormInput) {
    if (!user || !profile || !schoolId) return;
    if (editingClass) {
      await updateClassRoom(schoolId, editingClass.id, user.uid, input);
      await recordAuditLog({
        schoolId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'UPDATE_CLASS',
        entityType: 'classRoom',
        entityId: editingClass.id,
        summary: `Memperbarui kelas ${input.name}`,
      });
      showToast({ type: 'success', title: 'Kelas diperbarui', description: input.name });
    } else {
      const created = await createClassRoom(schoolId, user.uid, input);
      await recordAuditLog({
        schoolId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'CREATE_CLASS',
        entityType: 'classRoom',
        entityId: created.id,
        summary: `Menambahkan kelas baru ${created.name}`,
      });
      showToast({ type: 'success', title: 'Kelas ditambahkan', description: created.name });
    }
    await loadData();
  }

  async function handleSaveStudent(
    input: StudentFormInput,
    targetClass: ClassRoom,
    pendingPhotoFile?: File | null
  ) {
    if (!user || !profile || !schoolId) return;
    const isAdminUser =
      profile.role === 'admin' || user.email === BOOTSTRAP_ADMIN_EMAIL;

    if (editingStudent) {
      let nextPhotoURL = input.photoURL ?? editingStudent.photoURL ?? '';
      if (pendingPhotoFile) {
        nextPhotoURL = await uploadStudentPhoto({
          schoolId,
          studentId: editingStudent.id,
          file: pendingPhotoFile,
        });
      }

      await updateStudent({
        schoolId,
        actorUid: user.uid,
        studentId: editingStudent.id,
        input: { ...input, photoURL: nextPhotoURL },
        targetClass,
      });

      if (isAdminUser && nextPhotoURL !== (editingStudent.photoURL || '')) {
        try {
          await syncStudentPhotoToFamilyLinks({
            schoolId,
            studentId: editingStudent.id,
            photoURL: nextPhotoURL,
            actorUid: user.uid,
          });
        } catch {
          // Sinkronisasi foto ke akun keluarga bersifat best-effort agar simpan data siswa tetap berhasil
        }
      }

      await recordAuditLog({
        schoolId,
        academicYearId: selectedYear?.id,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'UPDATE_STUDENT',
        entityType: 'student',
        entityId: editingStudent.id,
        summary: `Memperbarui data siswa ${input.fullName}${pendingPhotoFile ? ' (termasuk foto)' : ''}`,
      });
      showToast({
        type: 'success',
        title: 'Data siswa diperbarui',
        description: pendingPhotoFile
          ? `${input.fullName} · Foto diperbarui`
          : input.fullName,
      });
    } else {
      const created = await createStudentWithEnrollment({
        schoolId,
        actorUid: user.uid,
        input,
        targetClass,
        academicYear: selectedYear,
      });

      let photoUploadWarning = '';
      if (pendingPhotoFile) {
        try {
          const uploadedUrl = await uploadStudentPhoto({
            schoolId,
            studentId: created.id,
            file: pendingPhotoFile,
          });
          await updateStudentPhotoAndSyncLinks({
            schoolId,
            studentId: created.id,
            photoURL: uploadedUrl,
            actorUid: user.uid,
            isAdmin: isAdminUser,
          });
        } catch (photoErr) {
          photoUploadWarning =
            photoErr instanceof Error
              ? photoErr.message
              : 'Data siswa tersimpan, tetapi unggah foto gagal.';
        }
      }

      await recordAuditLog({
        schoolId,
        academicYearId: selectedYear?.id,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'CREATE_STUDENT',
        entityType: 'student',
        entityId: created.id,
        summary: `Menambahkan peserta didik ${created.fullName} (${targetClass.name})`,
      });
      showToast({
        type: photoUploadWarning ? 'warning' : 'success',
        title: photoUploadWarning ? 'Siswa ditambahkan (foto gagal diunggah)' : 'Siswa ditambahkan',
        description: photoUploadWarning || `${created.fullName} · ${targetClass.name}`,
      });
    }
    await loadData();
  }

  async function handleToggleStudentActive(stu: Student) {
    if (!user || !profile || !schoolId) return;
    const next: StudentStatus = stu.status === 'active' ? 'inactive' : 'active';
    try {
      await setStudentStatus(schoolId, stu.id, user.uid, next);
      await recordAuditLog({
        schoolId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'UPDATE_STUDENT_STATUS',
        entityType: 'student',
        entityId: stu.id,
        summary: `Mengubah status ${stu.fullName} menjadi ${STUDENT_STATUS_LABELS[next]}`,
      });
      showToast({
        type: 'info',
        title: 'Status siswa diperbarui',
        description: `${stu.fullName} · ${STUDENT_STATUS_LABELS[next]}`,
      });
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal mengubah status',
        description: getFriendlyFirebaseError(err),
      });
    }
  }

  async function handleConfirmImport(validRows: ImportPreviewRow[]) {
    if (!user || !profile || !schoolId) return;
    const res = await bulkImportStudents({
      schoolId,
      actorUid: user.uid,
      rows: validRows,
      academicYear: selectedYear,
    });
    await recordAuditLog({
      schoolId,
      academicYearId: selectedYear?.id,
      actorUid: user.uid,
      actorName: profile.displayName,
      actorRole: profile.role,
      action: 'BULK_IMPORT_STUDENTS',
      entityType: 'student',
      entityId: 'excel-import',
      summary: `Mengimpor ${res.imported} peserta didik dari berkas Excel`,
    });
    showToast({
      type: 'success',
      title: 'Impor Excel berhasil',
      description: `${res.imported} peserta didik telah disimpan ke Firestore.`,
    });
    await loadData();
  }

  async function handleConfirmPromote(params: {
    action: 'promote' | 'retain' | 'graduate';
    targetAcademicYear: AcademicYear;
    targetClass: ClassRoom | null;
    notes: string;
  }) {
    if (!user || !profile || !schoolId) return;
    const res = await promoteStudentsBatch({
      schoolId,
      actorUid: user.uid,
      students: selectedStudents,
      targetAcademicYear: params.targetAcademicYear,
      targetClass: params.targetClass,
      action: params.action,
      notes: params.notes,
    });
    await recordAuditLog({
      schoolId,
      academicYearId: params.targetAcademicYear.id,
      actorUid: user.uid,
      actorName: profile.displayName,
      actorRole: profile.role,
      action: `BATCH_${params.action.toUpperCase()}`,
      entityType: 'enrollment',
      entityId: params.targetAcademicYear.id,
      summary: `Memproses ${params.action} untuk ${res.processed} siswa ke TA ${params.targetAcademicYear.name}${
        params.targetClass ? ` (${params.targetClass.name})` : ''
      }`,
    });
    showToast({
      type: 'success',
      title: 'Riwayat enrollment diperbarui',
      description: `${res.processed} peserta didik berhasil diproses tanpa menghapus riwayat lama.`,
    });
    setSelectedIds(new Set());
    await loadData();
  }

  function handleExport() {
    if (filteredStudents.length === 0) {
      showToast({
        type: 'warning',
        title: 'Tidak ada data diekspor',
        description: 'Ubah filter atau tambahkan peserta didik terlebih dahulu.',
      });
      return;
    }
    const suffix =
      classFilter === 'all' ? 'semua' : classMap.get(classFilter)?.name.replace(/\s+/g, '-') || 'filter';
    exportStudentsToExcel(filteredStudents, classes, suffix.toLowerCase());
    showToast({
      type: 'success',
      title: 'Ekspor Excel berhasil',
      description: `${filteredStudents.length} baris diunduh ke format .xlsx.`,
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Manajemen Peserta Didik
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            {activeTotal} siswa aktif ({maleCount} L · {femaleCount} P) · {classes.length} rombel terdaftar
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Ekspor Excel
          </button>
          <button
            type="button"
            disabled={classes.length === 0}
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            Impor Excel
          </button>
          {tab === 'students' ? (
            <button
              type="button"
              disabled={classes.length === 0}
              onClick={() => {
                setEditingStudent(null);
                setStudentModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Tambah Siswa
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditingClass(null);
                setClassModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Tambah Kelas
            </button>
          )}
        </div>
      </div>

      {/* Prompt to seed default classes I–VI if empty */}
      {!loading && classes.length === 0 && (
        <div className="rounded-2xl border border-toska-200 bg-toska-50/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Master Kelas I–VI Belum Tersedia
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Buat rombongan belajar standar Kelas I sampai VI terlebih dahulu agar siswa dapat ditempatkan dan diimpor dari Excel.
            </p>
          </div>
          <button
            type="button"
            disabled={seedingClasses}
            onClick={() => void handleSeedDefaultClasses()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-4 w-4" />
            {seedingClasses ? 'Membuat...' : 'Buat Kelas I–VI Standar'}
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('students')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === 'students'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Peserta Didik ({students.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('classes')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === 'classes'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kelas I–VI ({classes.length})
          </button>
        </div>

        {tab === 'students' && selectedIds.size > 0 && (
          <div className="flex items-center gap-3 text-xs">
            <span className="font-semibold text-toska-800 tabular-nums">
              {selectedIds.size} siswa dipilih
            </span>
            <button
              type="button"
              onClick={() => setPromoteModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-toska-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-toska-800"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
              Naik Kelas / Enrollment
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-slate-500 hover:text-slate-800"
            >
              Batal pilih
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : tab === 'classes' ? (
        classes.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="Belum ada kelas terdaftar"
            description="Gunakan tombol Buat Kelas I–VI Standar di atas atau tambahkan rombongan belajar secara manual."
            actionLabel="Tambah Kelas"
            onAction={() => {
              setEditingClass(null);
              setClassModalOpen(true);
            }}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {classes.map((cls) => {
              const count = studentCountsByClass.get(cls.id) || 0;
              return (
                <div
                  key={cls.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        Tingkat {cls.grade} · Fase {cls.phase}
                      </p>
                      <h3 className="mt-1 text-lg font-bold text-slate-900">{cls.name}</h3>
                      <p className="mt-1 text-xs text-slate-600">
                        Wali Kelas: {cls.homeroomTeacher || 'Belum diatur'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingClass(cls);
                        setClassModalOpen(true);
                      }}
                      aria-label={`Edit ${cls.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                    <span className="font-mono font-semibold tabular-nums text-toska-700">
                      {count} / {cls.capacity || 32} siswa
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setClassFilter(cls.id);
                        setStatusFilter('active');
                        setPage(1);
                        setTab('students');
                      }}
                      className="font-semibold text-toska-700 hover:text-toska-800"
                    >
                      Lihat siswa →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {/* Search & filter bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative lg:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama, NIS, NISN..."
                aria-label="Cari peserta didik"
                className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
              />
            </div>

            <select
              aria-label="Filter kelas"
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="all">Semua Kelas (I–VI)</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter jenis kelamin"
              value={genderFilter}
              onChange={(e) => {
                setGenderFilter(e.target.value as 'all' | StudentGender);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="all">Semua Gender (L/P)</option>
              <option value="L">Laki-laki (L)</option>
              <option value="P">Perempuan (P)</option>
            </select>

            <select
              aria-label="Filter status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | StudentStatus);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="all">Semua Status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
              <option value="graduated">Lulus</option>
              <option value="transferred">Pindah</option>
            </select>
          </div>

          {filteredStudents.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="Belum ada peserta didik ditemukan"
              description={
                students.length === 0
                  ? 'Tambahkan siswa secara manual atau impor massal dari berkas Excel menggunakan template yang tersedia.'
                  : 'Coba ubah kata kunci pencarian atau filter kelas/status.'
              }
              actionLabel={
                students.length === 0 && classes.length > 0 ? 'Impor dari Excel' : undefined
              }
              onAction={
                students.length === 0 && classes.length > 0
                  ? () => setImportModalOpen(true)
                  : undefined
              }
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                    <tr>
                      <th className="w-10 px-4 py-3.5">
                        <input
                          type="checkbox"
                          aria-label="Pilih semua siswa di halaman ini"
                          checked={
                            paginatedStudents.length > 0 &&
                            paginatedStudents.every((s) => selectedIds.has(s.id))
                          }
                          onChange={toggleSelectPage}
                          className="h-4 w-4 rounded border-slate-300 text-toska-600 focus:ring-toska-600"
                        />
                      </th>
                      <th className="px-4 py-3.5">Nama Lengkap</th>
                      <th className="px-4 py-3.5">NIS / NISN</th>
                      <th className="px-4 py-3.5">JK</th>
                      <th className="px-4 py-3.5">Kelas</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedStudents.map((stu) => {
                      const cls = classMap.get(stu.currentClassId);
                      return (
                        <tr key={stu.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="px-4 py-3.5">
                            <input
                              type="checkbox"
                              aria-label={`Pilih ${stu.fullName}`}
                              checked={selectedIds.has(stu.id)}
                              onChange={() => toggleSelect(stu.id)}
                              className="h-4 w-4 rounded border-slate-300 text-toska-600 focus:ring-toska-600"
                            />
                          </td>
                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() => setProfileStudent(stu)}
                              className="inline-flex items-center gap-2.5 font-semibold text-slate-900 hover:text-toska-700 text-left"
                            >
                              <StudentAvatar
                                name={stu.fullName}
                                photoURL={stu.photoURL}
                                size="sm"
                              />
                              <span>{stu.fullName}</span>
                            </button>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                            {stu.nis || '—'} / {stu.nisn || '—'}
                          </td>
                          <td className="px-4 py-3.5 text-slate-700">{stu.gender}</td>
                          <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                            {cls?.name || `Kelas ${stu.currentGrade}`}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`text-xs font-semibold ${
                                stu.status === 'active'
                                  ? 'text-toska-700'
                                  : stu.status === 'graduated'
                                  ? 'text-[#2563eb]'
                                  : 'text-slate-500'
                              }`}
                            >
                              {STUDENT_STATUS_LABELS[stu.status]}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setProfileStudent(stu)}
                                aria-label={`Profil ${stu.fullName}`}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-toska-700"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStudent(stu);
                                  setStudentModalOpen(true);
                                }}
                                aria-label={`Edit ${stu.fullName}`}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleStudentActive(stu)}
                                aria-label={
                                  stu.status === 'active'
                                    ? `Nonaktifkan ${stu.fullName}`
                                    : `Aktifkan ${stu.fullName}`
                                }
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-[#d97706]"
                              >
                                {stu.status === 'active' ? (
                                  <UserX className="h-4 w-4" />
                                ) : (
                                  <UserCheck className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
                  <span className="tabular-nums">
                    Halaman {safePage} dari {totalPages} · {filteredStudents.length} peserta didik
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="rounded-md border border-slate-200 px-2.5 py-1 disabled:opacity-50 hover:bg-slate-50"
                    >
                      Sebelumnya
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="rounded-md border border-slate-200 px-2.5 py-1 disabled:opacity-50 hover:bg-slate-50"
                    >
                      Berikutnya
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <StudentFormModal
        open={studentModalOpen}
        editingStudent={editingStudent}
        classes={classes}
        existingStudents={students}
        onClose={() => setStudentModalOpen(false)}
        onSubmit={handleSaveStudent}
      />

      <ClassModal
        open={classModalOpen}
        editingClass={editingClass}
        existingClasses={classes}
        onClose={() => setClassModalOpen(false)}
        onSubmit={handleSaveClass}
      />

      <ExcelImportModal
        open={importModalOpen}
        classes={classes}
        existingStudents={students}
        academicYear={selectedYear}
        onClose={() => setImportModalOpen(false)}
        onConfirmImport={handleConfirmImport}
      />

      <PromoteStudentsModal
        open={promoteModalOpen}
        selectedStudents={selectedStudents}
        academicYears={academicYears}
        classes={classes}
        currentAcademicYearId={selectedYear?.id || ''}
        onClose={() => setPromoteModalOpen(false)}
        onConfirm={handleConfirmPromote}
      />

      <StudentProfileModal
        open={Boolean(profileStudent)}
        schoolId={schoolId}
        student={profileStudent}
        classes={classes}
        onClose={() => setProfileStudent(null)}
        onEdit={(stu) => {
          setEditingStudent(stu);
          setStudentModalOpen(true);
        }}
      />
    </div>
  );
}
