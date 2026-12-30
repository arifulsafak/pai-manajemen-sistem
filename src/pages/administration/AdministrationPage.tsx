import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  DatabaseBackup,
  Download,
  ExternalLink,
  FolderArchive,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useToast } from '../../context/ToastContext';
import { listClasses } from '../../repositories/classRepository';
import { listStudents } from '../../repositories/studentRepository';
import {
  listCurriculumItems,
  listLearningObjectives,
  listLearningPlans,
} from '../../repositories/curriculumRepository';
import {
  listAcademicEvents,
  listLessonModules,
  listTeachingSchedules,
} from '../../repositories/planningRepository';
import { listTeachingJournals } from '../../repositories/journalRepository';
import { listAssessments, listScores } from '../../repositories/assessmentRepository';
import {
  listTahfidzRecords,
  listTahfidzTargets,
} from '../../repositories/tahfidzRepository';
import {
  createDocumentArchive,
  deleteDocumentArchive,
  listDocumentArchives,
  updateDocumentArchive,
} from '../../repositories/documentRepository';
import { listAdminTasks } from '../../repositories/adminTaskRepository';
import {
  exportSchoolBackup,
  restoreSchoolBackup,
  type RestoreResult,
} from '../../repositories/backupRepository';
import { recordAuditLog } from '../../repositories/auditLogRepository';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import { Modal } from '../../components/Modal';
import { DocumentModal } from '../../features/administration/DocumentModal';
import {
  computeAdminChecklist,
  parseAndValidateBackup,
} from '../../utils/adminReportUtils';
import { isValidOptionalHttpUrl } from '../../utils/curriculumUtils';
import {
  DEFAULT_SCHOOL_NAME,
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_STORAGE_LABELS,
  MAX_BACKUP_BYTES,
} from '../../utils/constants';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type {
  AdminChecklistItem,
  AppRoute,
  BackupValidationResult,
  DocumentArchive,
  DocumentArchiveFormInput,
  DocumentCategory,
} from '../../types';

interface AdministrationPageProps {
  onNavigate: (route: AppRoute) => void;
}

type AdminTab = 'checklist' | 'arsip' | 'backup';

export function AdministrationPage({ onNavigate }: AdministrationPageProps) {
  const { user, profile, school } = useAuth();
  const { selectedYear } = useAcademicYears();
  const { showToast } = useToast();

  const schoolId = profile?.schoolId || school?.schoolId || '';
  const academicYearId = selectedYear?.id || '';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<AdminTab>('checklist');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [checklist, setChecklist] = useState<AdminChecklistItem[]>([]);
  const [documents, setDocuments] = useState<DocumentArchive[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<'all' | DocumentCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentArchive | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentArchive | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Backup & restore states
  const [exportingBackup, setExportingBackup] = useState(false);
  const [restorePreview, setRestorePreview] = useState<BackupValidationResult | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState('');
  const [lastRestoreResult, setLastRestoreResult] = useState<RestoreResult | null>(null);

  const loadData = useCallback(async () => {
    if (!schoolId || !academicYearId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [
        classes,
        students,
        curriculumItems,
        learningObjectives,
        learningPlans,
        academicEvents,
        schedules,
        lessonModules,
        journals,
        assessments,
        scores,
        tahfidzTargets,
        tahfidzRecords,
        docList,
        tasks,
      ] = await Promise.all([
        listClasses(schoolId),
        listStudents(schoolId),
        listCurriculumItems(schoolId, academicYearId),
        listLearningObjectives(schoolId, academicYearId),
        listLearningPlans(schoolId, academicYearId),
        listAcademicEvents(schoolId, academicYearId),
        listTeachingSchedules(schoolId, academicYearId),
        listLessonModules(schoolId, academicYearId),
        listTeachingJournals(schoolId, academicYearId),
        listAssessments(schoolId, academicYearId),
        listScores(schoolId, academicYearId),
        listTahfidzTargets(schoolId, academicYearId),
        listTahfidzRecords(schoolId, academicYearId),
        listDocumentArchives(schoolId, academicYearId),
        listAdminTasks(schoolId, academicYearId),
      ]);

      setDocuments(docList);
      setChecklist(
        computeAdminChecklist({
          classes,
          students,
          curriculumItems,
          learningObjectives,
          learningPlans,
          academicEvents,
          schedules,
          lessonModules,
          journals,
          assessments,
          scores,
          tahfidzTargets,
          tahfidzRecords,
          documents: docList,
          tasks,
        })
      );
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [schoolId, academicYearId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((d) => {
      if (categoryFilter !== 'all' && d.category !== categoryFilter) return false;
      if (q) {
        const hay = `${d.title} ${d.documentNumber || ''} ${d.gradeScope} ${d.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, categoryFilter, searchQuery]);

  async function handleSaveDocument(input: DocumentArchiveFormInput) {
    if (!user || !profile || !schoolId || !academicYearId) return;
    if (editingDoc) {
      await updateDocumentArchive(schoolId, editingDoc.id, user.uid, input);
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'UPDATE_DOCUMENT',
        entityType: 'documentArchive',
        entityId: editingDoc.id,
        summary: `Memperbarui arsip dokumen: ${input.title}`,
      });
      showToast({ type: 'success', title: 'Dokumen diperbarui', description: input.title });
    } else {
      const created = await createDocumentArchive(schoolId, academicYearId, user.uid, input);
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'CREATE_DOCUMENT',
        entityType: 'documentArchive',
        entityId: created.id,
        summary: `Menambahkan arsip dokumen: ${created.title}`,
      });
      showToast({ type: 'success', title: 'Dokumen ditambahkan', description: created.title });
    }
    setEditingDoc(null);
    await loadData();
  }

  async function handleDeleteDocument() {
    if (!deleteTarget || !user || !profile || !schoolId) return;
    setDeleting(true);
    try {
      await deleteDocumentArchive(schoolId, deleteTarget.id);
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'DELETE_DOCUMENT',
        entityType: 'documentArchive',
        entityId: deleteTarget.id,
        summary: `Menghapus arsip dokumen: ${deleteTarget.title}`,
      });
      showToast({ type: 'info', title: 'Dokumen dihapus', description: deleteTarget.title });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus dokumen',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setDeleting(false);
    }
  }

  async function handleExportBackup() {
    if (!user || !profile || !schoolId) return;
    setExportingBackup(true);
    try {
      const payload = await exportSchoolBackup({
        schoolId,
        schoolName: school?.name || DEFAULT_SCHOOL_NAME,
        exportedBy: user.email || profile.displayName,
      });
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `Backup_PAI_${schoolId}_${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      await recordAuditLog({
        schoolId,
        academicYearId: academicYearId || undefined,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'EXPORT_BACKUP',
        entityType: 'backup',
        entityId: schoolId,
        summary: `Mengunduh backup JSON lengkap (${payload.totalRecords} rekaman)`,
      });

      showToast({
        type: 'success',
        title: 'Backup berhasil diunduh',
        description: `${payload.totalRecords} rekaman data sekolah diekspor ke JSON.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal membuat backup',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setExportingBackup(false);
    }
  }

  async function handleSelectBackupFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setRestorePreview({
        valid: false,
        errors: ['Ukuran file melebihi batas 10 MB.'],
        warnings: [],
      });
      return;
    }
    const text = await file.text();
    const validation = parseAndValidateBackup(text, schoolId);
    setRestorePreview(validation);
    setLastRestoreResult(null);
  }

  async function handleConfirmRestore() {
    if (!restorePreview?.valid || !restorePreview.payload || !user || !profile || !schoolId) {
      return;
    }
    setRestoring(true);
    setRestoreProgress('Memulai validasi dan pemulihan...');
    try {
      const res = await restoreSchoolBackup({
        schoolId,
        actorUid: user.uid,
        payload: restorePreview.payload,
        onProgress: (label, cur, total) => {
          setRestoreProgress(`${label} (${cur}/${total})`);
        },
      });
      setLastRestoreResult(res);
      await recordAuditLog({
        schoolId,
        academicYearId: academicYearId || undefined,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'RESTORE_BACKUP',
        entityType: 'backup',
        entityId: schoolId,
        summary: `Restore backup: ${res.restored} dipulihkan, ${res.skippedExisting} dilewati, ${res.failed} gagal`,
      });
      showToast({
        type: res.failed > 0 ? 'warning' : 'success',
        title: 'Pemulihan selesai',
        description: `${res.restored} dipulihkan, ${res.skippedExisting} sudah ada, ${res.failed} gagal.`,
      });
      setRestorePreview(null);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Restore gagal',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setRestoring(false);
      setRestoreProgress('');
    }
  }

  const completedCount = checklist.filter((i) => i.completed).length;

  return (
    <div className="space-y-6">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {school?.name || DEFAULT_SCHOOL_NAME} · TA {selectedYear?.name || '—'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Administrasi, Arsip & Backup
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pantau kelengkapan perangkat ajar, kelola arsip dokumen resmi, serta backup & restore data sekolah.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            Muat Ulang
          </button>
          {tab === 'arsip' && (
            <button
              type="button"
              disabled={!academicYearId}
              onClick={() => {
                setEditingDoc(null);
                setDocModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Tambah Dokumen
            </button>
          )}
        </div>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {(
          [
            { id: 'checklist', label: `Checklist Perangkat (${completedCount}/${checklist.length || 10})`, icon: CheckCircle2 },
            { id: 'arsip', label: `Arsip Dokumen (${documents.length})`, icon: FolderArchive },
            { id: 'backup', label: 'Backup & Restore JSON', icon: DatabaseBackup },
          ] as { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'bg-toska-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading && tab !== 'backup' ? (
        <TableSkeleton rows={5} />
      ) : error && tab !== 'backup' ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : (
        <>
          {tab === 'checklist' && (
            <section className="space-y-4">
              {!academicYearId ? (
                <EmptyState
                  title="Belum ada tahun ajaran aktif"
                  description="Pilih tahun ajaran terlebih dahulu untuk memeriksa kelengkapan perangkat ajar."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {checklist.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 flex items-start justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 ${
                              item.completed ? 'text-toska-600' : 'text-slate-300'
                            }`}
                          />
                          <h2 className="text-sm font-bold text-slate-900">{item.label}</h2>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-600">{item.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate(item.route)}
                        className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-toska-700 hover:bg-toska-50"
                      >
                        Buka
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'arsip' && (
            <section className="space-y-4">
              <div className="rounded-2xl border border-toska-200 bg-toska-50/70 p-4 text-xs text-toska-900 flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 text-toska-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Strategi Hemat Spark Plan (Tanpa Wajib Billing)</p>
                  <p className="mt-0.5 text-toska-800/90">
                    Agar tetap berjalan gratis dalam kuota Firebase Spark Plan, arsip dokumen menyimpan metadata dan tautan aman HTTPS (misalnya Google Drive / Docs / PDF eksternal) atau lokasi arsip fisik. Tautan selain <code>http://</code> dan <code>https://</code> ditolak otomatis oleh sistem dan Security Rules.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari judul, nomor dokumen, kelas..."
                    className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm"
                  />
                </div>
                <select
                  aria-label="Filter kategori dokumen"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as 'all' | DocumentCategory)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="all">Semua Kategori</option>
                  {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              {filteredDocs.length === 0 ? (
                <EmptyState
                  title="Belum ada arsip dokumen"
                  description="Tambahkan tautan perangkat ajar, SK tugas, silabus, atau arsip laporan agar terpusat dan mudah dicari."
                  actionLabel="Tambah Dokumen Pertama"
                  onAction={() => {
                    setEditingDoc(null);
                    setDocModalOpen(true);
                  }}
                />
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                        <tr>
                          <th className="px-4 py-3">Dokumen</th>
                          <th className="px-4 py-3">Kategori</th>
                          <th className="px-4 py-3">Cakupan</th>
                          <th className="px-4 py-3">Penyimpanan</th>
                          <th className="px-4 py-3">Tanggal</th>
                          <th className="px-4 py-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredDocs.map((docItem) => {
                          const safeUrl =
                            docItem.fileUrl && isValidOptionalHttpUrl(docItem.fileUrl)
                              ? docItem.fileUrl
                              : '';
                          return (
                            <tr key={docItem.id} className="hover:bg-slate-50/50">
                              <td className="px-4 py-3">
                                <p className="font-semibold text-slate-900">{docItem.title}</p>
                                <p className="text-xs text-slate-500">
                                  {docItem.documentNumber ? `No: ${docItem.documentNumber} · ` : ''}
                                  {docItem.fileFormat || '—'} ·{' '}
                                  <span
                                    className={
                                      docItem.status === 'aktif'
                                        ? 'text-toska-700 font-medium'
                                        : 'text-slate-500'
                                    }
                                  >
                                    {docItem.status === 'aktif' ? 'Aktif' : 'Arsip'}
                                  </span>
                                </p>
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-700">
                                {DOCUMENT_CATEGORY_LABELS[docItem.category]}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                                {docItem.gradeScope} · {docItem.semester}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-600">
                                {DOCUMENT_STORAGE_LABELS[docItem.storageType]}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                                {docItem.documentDate
                                  ? formatIndonesianDate(docItem.documentDate)
                                  : '—'}
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  {safeUrl && (
                                    <a
                                      href={safeUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={`Buka tautan ${docItem.title}`}
                                      className="rounded-lg p-1.5 text-toska-700 hover:bg-toska-50"
                                    >
                                      <ExternalLink className="h-4 w-4" />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingDoc(docItem);
                                      setDocModalOpen(true);
                                    }}
                                    aria-label={`Edit ${docItem.title}`}
                                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(docItem)}
                                    aria-label={`Hapus ${docItem.title}`}
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#e16152]"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          )}

          {tab === 'backup' && (
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <Download className="h-5 w-5 text-toska-600 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Backup Data Sekolah (JSON)
                    </h2>
                    <p className="mt-1 text-xs text-slate-600">
                      Mengunduh salinan lengkap seluruh 19 koleksi data akademik (tahun ajaran, kelas, siswa, enrollment, kurikulum, perencanaan, jurnal, asesmen, nilai, tahfidz, dan arsip dokumen) dalam format JSON terstruktur.
                    </p>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-4 text-xs text-slate-600 space-y-1">
                  <p>• Password autentikasi dan kunci rahasia tidak pernah disertakan.</p>
                  <p>• Simpan berkas backup di lokasi pribadi yang aman (data siswa bersifat sensitif).</p>
                  <p>• Gunakan backup berkala sebelum pergantian tahun ajaran.</p>
                </div>
                <button
                  type="button"
                  disabled={exportingBackup || !schoolId}
                  onClick={() => void handleExportBackup()}
                  className="inline-flex items-center gap-2 rounded-lg bg-toska-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  {exportingBackup ? 'Menyiapkan Backup...' : 'Unduh Backup Lengkap (.json)'}
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <Upload className="h-5 w-5 text-[#2563eb] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Restore Aman (Non-Destruktif)
                    </h2>
                    <p className="mt-1 text-xs text-slate-600">
                      Memvalidasi struktur file backup terlebih dahulu lalu memulihkan dokumen yang belum ada di Firestore tanpa menimpa atau menghapus riwayat yang sudah tersimpan.
                    </p>
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => void handleSelectBackupFile(e)}
                />
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                >
                  <Archive className="h-4 w-4" />
                  Pilih Berkas Backup (.json)
                </button>

                {restorePreview && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-xs">
                    {!restorePreview.valid ? (
                      <div className="space-y-1 text-[#c44536]">
                        <p className="font-semibold">Berkas backup tidak valid:</p>
                        {restorePreview.errors.slice(0, 6).map((err, i) => (
                          <p key={i}>• {err}</p>
                        ))}
                      </div>
                    ) : (
                      <>
                        <div className="text-slate-800 space-y-1">
                          <p className="font-semibold text-toska-800">
                            Validasi berhasil — siap dipulihkan
                          </p>
                          <p>
                            Sekolah asal: <strong>{restorePreview.payload?.schoolName}</strong> · Total{' '}
                            <strong className="font-mono">{restorePreview.payload?.totalRecords}</strong> rekaman.
                          </p>
                          {restorePreview.warnings.map((w, i) => (
                            <p key={i} className="text-[#d97706]">
                              ⚠ {w}
                            </p>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={restoring}
                            onClick={() => void handleConfirmRestore()}
                            className="rounded-lg bg-toska-600 px-3.5 py-2 font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
                          >
                            {restoring ? restoreProgress || 'Memulihkan...' : 'Mulai Restore Aman'}
                          </button>
                          <button
                            type="button"
                            disabled={restoring}
                            onClick={() => setRestorePreview(null)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Batal
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {lastRestoreResult && (
                  <div className="rounded-xl border border-toska-200 bg-toska-50 p-4 text-xs text-toska-900 space-y-1">
                    <p className="font-semibold">Hasil Restore Terakhir:</p>
                    <p className="tabular-nums">
                      Dipulihkan: <strong>{lastRestoreResult.restored}</strong> · Dilewati (sudah ada):{' '}
                      <strong>{lastRestoreResult.skippedExisting}</strong> · Gagal:{' '}
                      <strong>{lastRestoreResult.failed}</strong>
                    </p>
                    {lastRestoreResult.failedDetails.map((d, i) => (
                      <p key={i} className="text-[#c44536] break-all">
                        • {d}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}

      <DocumentModal
        open={docModalOpen}
        editing={editingDoc}
        onClose={() => {
          setDocModalOpen(false);
          setEditingDoc(null);
        }}
        onSubmit={handleSaveDocument}
      />

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Arsip Dokumen?"
        description="Tindakan ini hanya menghapus catatan metadata di aplikasi (file eksternal Anda di Drive/Docs tetap aman)."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            Hapus dokumen <strong>{deleteTarget?.title}</strong>?
          </p>
          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDeleteDocument()}
              className="rounded-lg bg-[#e16152] px-4 py-2 text-sm font-semibold text-white hover:bg-[#c44536] disabled:opacity-60"
            >
              {deleting ? 'Menghapus...' : 'Hapus'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
