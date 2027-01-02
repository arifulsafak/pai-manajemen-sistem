import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookMarked,
  Download,
  Eye,
  EyeOff,
  FileText,
  History,
  Pencil,
  Plus,
  Power,
  Printer,
  RotateCcw,
  Search,
  Target,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useToast } from '../../context/ToastContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { listClasses } from '../../repositories/classRepository';
import { listStudents } from '../../repositories/studentRepository';
import {
  createTahfidzRecord,
  createTahfidzTarget,
  createTahfidzTargetsBatch,
  deleteTahfidzTarget,
  listTahfidzPracticeNotes,
  listTahfidzPrograms,
  listTahfidzRecords,
  listTahfidzStageVerifications,
  listTahfidzTargets,
  makeTahfidzRecordId,
  markTahfidzTargetAsNext,
  saveTahfidzStageVerification,
  setTahfidzTargetActive,
  setTahfidzTargetPublished,
  updateTahfidzRecord,
  updateTahfidzTarget,
  type TahfidzBatchTargetItem,
} from '../../repositories/tahfidzRepository';
import { recordAuditLog } from '../../repositories/auditLogRepository';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import { Modal } from '../../components/Modal';
import { TahfidzTargetModal, type TahfidzTargetPrefill } from '../../features/tahfidz/TahfidzTargetModal';
import { TahfidzRecordModal } from '../../features/tahfidz/TahfidzRecordModal';
import { TahfidzNextTargetPanel } from '../../features/tahfidz/TahfidzNextTargetPanel';
import { TahfidzStageVerificationModal } from '../../features/tahfidz/TahfidzStageVerificationModal';
import { TahfidzTargetHistoryModal } from '../../features/tahfidz/TahfidzTargetHistoryModal';
import {
  TahfidzQuickInput,
  type SaveQuickRecordResult,
} from '../../features/tahfidz/TahfidzQuickInput';
import {
  AspectScoresChart,
  ClassTahfidzChart,
} from '../../features/tahfidz/TahfidzCharts';
import { TahfidzCertificateView } from '../../features/tahfidz/TahfidzCertificateView';
import { TahfidzStudentReportView } from '../../features/tahfidz/TahfidzStudentReportView';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  TAHFIDZ_PREDICATE_LABELS,
  TAHFIDZ_STATUS_LABELS,
} from '../../utils/constants';
import {
  QURAN_SURAHS,
  QURAN_TOTAL_SURAHS,
  QURAN_TOTAL_VERSES,
  formatSurahRange,
  getSurahMeta,
} from '../../utils/quranSurahs';
import {
  computeClassTahfidzSummary,
  computeStudentTahfidzProgress,
  computeTahfidzEvaluation,
  extractPendingTahfidzItems,
  formatTahfidzTargetSemesterLabel,
  type StudentTahfidzProgress,
} from '../../utils/tahfidzUtils';
import { exportTahfidzToExcel } from '../../utils/tahfidzExcel';
import {
  formatIndonesianDate,
  generateClientTxId,
  toMillis,
} from '../../utils/syncLogic';
import {
  TAHFIDZ_TARGET_KIND_LABELS,
  getDefaultTahfidzPrograms,
  isTargetActive,
} from '../../utils/tahfidzProgramUtils';
import type {
  ClassRoom,
  OfflineQueueItem,
  SemesterType,
  Student,
  TahfidzEntryType,
  TahfidzPracticeNote,
  TahfidzProgram,
  TahfidzRecord,
  TahfidzRecordFormInput,
  TahfidzStageStatus,
  TahfidzStageVerification,
  TahfidzTarget,
  TahfidzTargetFormInput,
} from '../../types';

type TahfidzTab =
  | 'catat'
  | 'hafalan-berikutnya'
  | 'progress'
  | 'riwayat'
  | 'target'
  | 'master-surah';

interface TahfidzPageProps {
  syncItems?: OfflineQueueItem[];
  onEnqueueSync?: (item: OfflineQueueItem) => Promise<void>;
  isSyncing?: boolean;
  onSyncNow?: () => Promise<{ synced: number; failed: number; conflicts: number }>;
}

function isNetworkUnavailableError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('failed to fetch') ||
    msg.includes('network')
  );
}

export function TahfidzPage({
  syncItems = [],
  onEnqueueSync,
  isSyncing = false,
  onSyncNow,
}: TahfidzPageProps = {}) {
  const { user, profile, school } = useAuth();
  const { selectedYear } = useAcademicYears();
  const { showToast } = useToast();
  const { isOnline } = useOnlineStatus();

  const schoolId = profile?.schoolId || school?.schoolId || '';
  const academicYearId = selectedYear?.id || '';
  const canEditAcademic =
    user?.email === BOOTSTRAP_ADMIN_EMAIL || profile?.role === 'guru';

  const [tab, setTab] = useState<TahfidzTab>('catat');
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [targets, setTargets] = useState<TahfidzTarget[]>([]);
  const [records, setRecords] = useState<TahfidzRecord[]>([]);
  const [programs, setPrograms] = useState<TahfidzProgram[]>(() => getDefaultTahfidzPrograms(''));
  const [verifications, setVerifications] = useState<TahfidzStageVerification[]>([]);
  const [practiceNotes, setPracticeNotes] = useState<TahfidzPracticeNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [semesterFilter, setSemesterFilter] = useState<'all' | SemesterType>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [entryFilter, setEntryFilter] = useState<'all' | TahfidzEntryType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<TahfidzTarget | null>(null);
  const [targetPrefill, setTargetPrefill] = useState<TahfidzTargetPrefill | null>(null);
  const [historyTarget, setHistoryTarget] = useState<TahfidzTarget | null>(null);
  const [deleteTargetItem, setDeleteTargetItem] = useState<TahfidzTarget | null>(null);
  const [deletingTarget, setDeletingTarget] = useState(false);

  const [stageVerifyState, setStageVerifyState] = useState<{
    student: Student;
    classRoom: ClassRoom;
    program: TahfidzProgram;
    verifiedVerses: number;
    existing: TahfidzStageVerification | null;
  } | null>(null);

  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<TahfidzRecord | null>(null);

  const [certProgress, setCertProgress] = useState<StudentTahfidzProgress | null>(null);
  const [reportProgress, setReportProgress] = useState<StudentTahfidzProgress | null>(null);

  const loadData = useCallback(async (options?: { silent?: boolean }) => {
    const silent = Boolean(options?.silent);
    if (!schoolId || !academicYearId) {
      if (!silent) setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [cList, sList, tList, rList, pList, vList, nList] = await Promise.all([
        listClasses(schoolId),
        listStudents(schoolId),
        listTahfidzTargets(schoolId, academicYearId),
        listTahfidzRecords(schoolId, academicYearId),
        listTahfidzPrograms(schoolId),
        listTahfidzStageVerifications(schoolId),
        listTahfidzPracticeNotes(schoolId, academicYearId),
      ]);
      setClasses(cList.sort((a, b) => a.grade - b.grade));
      setStudents(sList.filter((s) => s.status === 'active'));
      setTargets(tList);
      setRecords(rList);
      setPrograms(pList);
      setVerifications(vList);
      setPracticeNotes(nList);
    } catch (err) {
      if (!silent) setError(getFriendlyFirebaseError(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [schoolId, academicYearId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Reload server list once background sync clears pending tahfidz items
  const pendingTahfidzItems = useMemo(
    () => extractPendingTahfidzItems(syncItems, academicYearId),
    [syncItems, academicYearId]
  );
  const prevPendingCountRef = React.useRef(pendingTahfidzItems.length);
  useEffect(() => {
    if (prevPendingCountRef.current > 0 && pendingTahfidzItems.length < prevPendingCountRef.current && isOnline) {
      void loadData({ silent: true });
    }
    prevPendingCountRef.current = pendingTahfidzItems.length;
  }, [pendingTahfidzItems.length, isOnline, loadData]);

  const filteredTargets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return targets.filter((t) => {
      if (semesterFilter !== 'all' && t.semester !== semesterFilter && t.semester !== 'tahunan') {
        return false;
      }
      if (classFilter !== 'all' && t.classId !== classFilter) return false;
      if (q) {
        const text = `${t.surahName} ${t.className} ${t.studentName || ''} ${t.notes || ''} ${t.periodLabel || ''}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [targets, semesterFilter, classFilter, searchQuery]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (semesterFilter !== 'all' && r.semester !== semesterFilter) return false;
      if (classFilter !== 'all' && r.classId !== classFilter) return false;
      if (entryFilter !== 'all' && r.entryType !== entryFilter) return false;
      if (q) {
        const text = `${r.studentName} ${r.className} ${r.surahName} ${r.notes} ${r.examinerName}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [records, semesterFilter, classFilter, entryFilter, searchQuery]);

  const semesterTargets = useMemo(
    () =>
      (semesterFilter === 'all'
        ? targets
        : targets.filter((t) => t.semester === semesterFilter || t.semester === 'tahunan')
      ).filter((t) => isTargetActive(t)),
    [targets, semesterFilter]
  );

  const semesterRecords = useMemo(
    () =>
      semesterFilter === 'all'
        ? records
        : records.filter((r) => r.semester === semesterFilter),
    [records, semesterFilter]
  );

  const allStudentProgress = useMemo(
    () =>
      computeStudentTahfidzProgress(
        students,
        classes,
        semesterTargets,
        semesterRecords
      ),
    [students, classes, semesterTargets, semesterRecords]
  );

  const filteredStudentProgress = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allStudentProgress.filter((p) => {
      if (classFilter !== 'all' && p.classId !== classFilter) return false;
      if (q) {
        if (!`${p.studentName} ${p.nis} ${p.className}`.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [allStudentProgress, classFilter, searchQuery]);

  const classSummary = useMemo(
    () => computeClassTahfidzSummary(classes, allStudentProgress),
    [classes, allStudentProgress]
  );

  const overallAspects = useMemo(() => {
    const list = filteredRecords;
    const count = list.length;
    if (count === 0) {
      return { fluency: 0, accuracy: 0, tajwid: 0, makhraj: 0, adab: 0 };
    }
    const avg = (k: 'fluencyScore' | 'accuracyScore' | 'tajwidScore' | 'makhrajScore' | 'adabScore') =>
      Math.round((list.reduce((a, r) => a + r[k], 0) / count) * 10) / 10;
    return {
      fluency: avg('fluencyScore'),
      accuracy: avg('accuracyScore'),
      tajwid: avg('tajwidScore'),
      makhraj: avg('makhrajScore'),
      adab: avg('adabScore'),
    };
  }, [filteredRecords]);

  const filteredSurahs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return QURAN_SURAHS;
    return QURAN_SURAHS.filter((s) =>
      `${s.surahNumber} ${s.nameLatin} ${s.revelationPlace} juz ${s.juzHint}`
        .toLowerCase()
        .includes(q)
    );
  }, [searchQuery]);

  const kpis = useMemo(() => {
    const setoran = filteredRecords.filter((r) => r.entryType === 'setoran').length;
    const murajaah = filteredRecords.filter((r) => r.entryType === 'murajaah').length;
    const activeStudents = filteredStudentProgress.filter(
      (p) => p.setoranCount + p.murajaahCount > 0
    ).length;
    return {
      setoran,
      murajaah,
      activeStudents,
      targetCount: filteredTargets.length,
    };
  }, [filteredRecords, filteredStudentProgress, filteredTargets]);

  async function handleSaveTarget(
    input: TahfidzTargetFormInput,
    classRoom: ClassRoom,
    student: Student | null
  ) {
    if (!user || !profile || !schoolId || !academicYearId) return;
    const actorName = profile.displayName || school?.paiTeacherName || 'Guru PAI';
    if (editingTarget) {
      await updateTahfidzTarget(
        schoolId,
        editingTarget.id,
        user.uid,
        input,
        classRoom,
        student,
        editingTarget,
        actorName
      );
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName,
        actorRole: profile.role,
        action: 'UPDATE_TAHFIDZ_TARGET',
        entityType: 'tahfidzTarget',
        entityId: editingTarget.id,
        summary: `Memperbarui target tahfidz ${student ? student.fullName : classRoom.name} (Surah ${input.surahNumber}: ${input.startVerse}-${input.endVerse}) · Alasan: ${input.changeReason || '-'}`,
      });
      showToast({ type: 'success', title: 'Target tahfidz diperbarui & histori dicatat' });
    } else {
      const created = await createTahfidzTarget(
        schoolId,
        academicYearId,
        user.uid,
        input,
        classRoom,
        student,
        actorName
      );
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName,
        actorRole: profile.role,
        action: 'CREATE_TAHFIDZ_TARGET',
        entityType: 'tahfidzTarget',
        entityId: created.id,
        summary: `Menambah target tahfidz ${student ? student.fullName : classRoom.name} (${created.surahName}: ${created.startVerse}-${created.endVerse})`,
      });
      showToast({ type: 'success', title: 'Target tahfidz ditambahkan' });
    }
    setTargetPrefill(null);
    await loadData();
  }

  async function handleSaveTargetsBatch(
    baseInput: Omit<TahfidzTargetFormInput, 'surahNumber' | 'startVerse' | 'endVerse'>,
    items: TahfidzBatchTargetItem[],
    classRoom: ClassRoom,
    student: Student | null
  ) {
    if (!user || !profile || !schoolId || !academicYearId) return;
    const actorName = profile.displayName || school?.paiTeacherName || 'Guru PAI';
    const { created, skippedCount } = await createTahfidzTargetsBatch(
      schoolId,
      academicYearId,
      user.uid,
      baseInput,
      items,
      classRoom,
      student,
      targets,
      actorName
    );
    if (created.length > 0) {
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName,
        actorRole: profile.role,
        action: 'CREATE_TAHFIDZ_TARGET',
        entityType: 'tahfidzTarget',
        entityId: created[0].id,
        summary: `Menambah ${created.length} target surah untuk ${student ? student.fullName : classRoom.name} (${formatTahfidzTargetSemesterLabel(baseInput.semester)})${skippedCount > 0 ? `, ${skippedCount} duplikat dilewati` : ''}`,
      });
    }
    showToast({
      type: created.length > 0 ? 'success' : 'info',
      title:
        created.length > 0
          ? `${created.length} target surah berhasil ditambahkan`
          : 'Tidak ada target baru yang ditambahkan',
      description:
        skippedCount > 0
          ? `${skippedCount} surah dilewati karena sudah aktif dengan rentang ayat yang sama.`
          : baseInput.isPublished !== false
            ? 'Target langsung tampil di Portal Orang Tua.'
            : 'Target disimpan sebagai draf internal guru.',
    });
    setTargetPrefill(null);
    await loadData();
  }

  async function handleToggleTargetPublish(t: TahfidzTarget) {
    if (!user || !profile || !schoolId || !academicYearId) return;
    const nextPub = t.isPublished === false;
    const actorName = profile.displayName || 'Guru PAI';
    try {
      await setTahfidzTargetPublished(schoolId, t, nextPub, user.uid, actorName);
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName,
        actorRole: profile.role,
        action: nextPub ? 'PUBLISH_TAHFIDZ_TARGET' : 'UNPUBLISH_TAHFIDZ_TARGET',
        entityType: 'tahfidzTarget',
        entityId: t.id,
        summary: `${nextPub ? 'Mempublikasikan' : 'Menjadikan draf'} target ${t.surahName} (${t.studentName || t.className})`,
      });
      showToast({
        type: 'success',
        title: nextPub ? 'Target dipublikasikan ke Portal Orang Tua' : 'Target dijadikan draf internal',
      });
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal mengubah status publikasi',
        description: getFriendlyFirebaseError(err),
      });
    }
  }

  async function handleToggleTargetActive(t: TahfidzTarget) {
    if (!user || !profile || !schoolId || !academicYearId) return;
    const nextActive = t.isActive === false;
    const actorName = profile.displayName || 'Guru PAI';
    const reason = nextActive
      ? 'Diaktifkan kembali oleh guru'
      : 'Dinonaktifkan oleh guru (histori tetap tersimpan)';
    try {
      await setTahfidzTargetActive(schoolId, t, nextActive, reason, user.uid, actorName);
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName,
        actorRole: profile.role,
        action: nextActive ? 'REACTIVATE_TAHFIDZ_TARGET' : 'DEACTIVATE_TAHFIDZ_TARGET',
        entityType: 'tahfidzTarget',
        entityId: t.id,
        summary: `${nextActive ? 'Mengaktifkan kembali' : 'Menonaktifkan'} target ${t.surahName} (${t.studentName || t.className})`,
      });
      showToast({
        type: 'info',
        title: nextActive ? 'Target diaktifkan kembali' : 'Target dinonaktifkan (histori aman)',
      });
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal mengubah status aktif target',
        description: getFriendlyFirebaseError(err),
      });
    }
  }

  async function handleMarkTargetNext(t: TahfidzTarget, allTargets: TahfidzTarget[]) {
    if (!user || !profile || !schoolId || !academicYearId) return;
    const actorName = profile.displayName || 'Guru PAI';
    try {
      await markTahfidzTargetAsNext(schoolId, t, allTargets, user.uid, actorName);
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName,
        actorRole: profile.role,
        action: 'SET_NEXT_TAHFIDZ_TARGET',
        entityType: 'tahfidzTarget',
        entityId: t.id,
        summary: `Menetapkan ${t.surahName} (${t.startVerse}-${t.endVerse}) sebagai Hafalan Berikutnya untuk ${t.studentName || t.className}`,
      });
      showToast({ type: 'success', title: 'Ditetapkan sebagai Hafalan Berikutnya' });
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menetapkan Hafalan Berikutnya',
        description: getFriendlyFirebaseError(err),
      });
    }
  }

  async function handleSaveStageVerification(payload: {
    status: TahfidzStageStatus;
    completenessOk: boolean;
    qualityNote: string;
    fluencyNote: string;
    accuracyNote: string;
    tajwidMakhrajNote: string;
    murajaahNote: string;
    decisionNotes: string;
    verifiedDate: string;
  }) {
    if (!stageVerifyState || !user || !profile || !schoolId || !academicYearId) return;
    const actorName = profile.displayName || school?.paiTeacherName || 'Guru PAI';
    const saved = await saveTahfidzStageVerification({
      schoolId,
      academicYearId,
      student: stageVerifyState.student,
      classRoom: stageVerifyState.classRoom,
      program: stageVerifyState.program,
      ...payload,
      actorUid: user.uid,
      actorName,
    });
    await recordAuditLog({
      schoolId,
      academicYearId,
      actorUid: user.uid,
      actorName,
      actorRole: profile.role,
      action: 'VERIFY_TAHFIDZ_STAGE',
      entityType: 'tahfidzStageVerification',
      entityId: saved.id,
      summary: `Verifikasi ${stageVerifyState.program.shortLabel} untuk ${stageVerifyState.student.fullName}: ${payload.status}`,
    });
    showToast({
      type: 'success',
      title: `Verifikasi ${stageVerifyState.program.shortLabel} tersimpan`,
      description:
        payload.status === 'terverifikasi'
          ? 'Tahap berikutnya kini telah terbuka untuk penetapan target.'
          : undefined,
    });
    await loadData();
  }

  async function handleConfirmDeleteTarget() {
    if (!deleteTargetItem || !user || !profile || !schoolId || !academicYearId) return;
    setDeletingTarget(true);
    try {
      await deleteTahfidzTarget(schoolId, deleteTargetItem.id);
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'DELETE_TAHFIDZ_TARGET',
        entityType: 'tahfidzTarget',
        entityId: deleteTargetItem.id,
        summary: `Menghapus target tahfidz ${deleteTargetItem.surahName} (${deleteTargetItem.className})`,
      });
      showToast({ type: 'info', title: 'Target dihapus' });
      setDeleteTargetItem(null);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus target',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setDeletingTarget(false);
    }
  }

  async function handleQuickSaveRecord(
    input: TahfidzRecordFormInput,
    student: Student,
    classRoom: ClassRoom
  ): Promise<SaveQuickRecordResult> {
    if (!user || !profile || !schoolId || !academicYearId) {
      throw new Error('Sesi pengguna atau tahun ajaran belum siap.');
    }

    const docId = makeTahfidzRecordId();
    const surahMeta = getSurahMeta(input.surahNumber);
    const evalSummary = computeTahfidzEvaluation(
      input.fluencyScore,
      input.accuracyScore,
      input.tajwidScore,
      input.makhrajScore,
      input.adabScore
    );

    const queueOffline = async (): Promise<SaveQuickRecordResult> => {
      if (!onEnqueueSync) {
        throw new Error('Koneksi terputus dan antrean offline belum tersedia.');
      }
      await onEnqueueSync({
        clientTxId: generateClientTxId(),
        entityType: 'tahfidzRecord',
        operation: 'create',
        schoolId,
        documentId: docId,
        payload: {
          academicYearId,
          input,
          studentName: student.fullName,
          classId: classRoom.id,
          className: classRoom.name,
          grade: classRoom.grade,
          phase: classRoom.phase,
          surahName: surahMeta?.nameLatin || `Surah ${input.surahNumber}`,
          averageScore: evalSummary.averageScore,
          status: evalSummary.status,
        },
        status: 'pending',
        createdAtIso: new Date().toISOString(),
        retries: 0,
      });
      showToast({
        type: 'warning',
        title: 'Menunggu Sinkronisasi',
        description: `${student.fullName} disimpan lokal (offline) dan akan dikirim saat koneksi kembali.`,
      });
      return { status: 'queued' };
    };

    if (!isOnline) {
      return await queueOffline();
    }

    try {
      const created = await createTahfidzRecord(
        schoolId,
        academicYearId,
        user.uid,
        input,
        student,
        classRoom,
        { customId: docId, skipIfExists: false }
      );
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'CREATE_TAHFIDZ_RECORD',
        entityType: 'tahfidzRecord',
        entityId: created.id,
        summary: `Mencatat ${input.entryType} ${student.fullName} (${created.surahName}: ${created.startVerse}-${created.endVerse}, skor ${created.averageScore})`,
      });
      showToast({
        type: 'success',
        title:
          input.entryType === 'setoran'
            ? 'Setoran berhasil tersimpan'
            : 'Murajaah berhasil tersimpan',
        description: `${student.fullName} · ${created.surahName} (${created.startVerse}–${created.endVerse}) · Nilai ${created.averageScore}`,
      });
      setRecords((prev) =>
        [created, ...prev.filter((r) => r.id !== created.id)].sort((a, b) =>
          a.date !== b.date
            ? b.date.localeCompare(a.date)
            : a.studentName.localeCompare(b.studentName)
        )
      );
      void loadData({ silent: true });
      return { status: 'synced' };
    } catch (err) {
      if (isNetworkUnavailableError(err) && onEnqueueSync) {
        return await queueOffline();
      }
      throw err;
    }
  }

  async function handleSaveRecord(
    input: TahfidzRecordFormInput,
    student: Student,
    classRoom: ClassRoom
  ) {
    if (!user || !profile || !schoolId || !academicYearId) return;
    if (editingRecord) {
      const baseUpdatedAtMs = toMillis(editingRecord.updatedAt) || undefined;
      const surahMeta = getSurahMeta(input.surahNumber);
      const nextEval = computeTahfidzEvaluation(
        input.fluencyScore,
        input.accuracyScore,
        input.tajwidScore,
        input.makhrajScore,
        input.adabScore
      );

      if (!isOnline && onEnqueueSync) {
        await onEnqueueSync({
          clientTxId: generateClientTxId(),
          entityType: 'tahfidzRecord',
          operation: 'update',
          schoolId,
          documentId: editingRecord.id,
          baseUpdatedAtMs,
          payload: {
            academicYearId,
            input,
            studentName: student.fullName,
            classId: classRoom.id,
            className: classRoom.name,
            grade: classRoom.grade,
            phase: classRoom.phase,
            surahName: surahMeta?.nameLatin || `Surah ${input.surahNumber}`,
            averageScore: nextEval.averageScore,
            status: nextEval.status,
          },
          status: 'pending',
          createdAtIso: new Date().toISOString(),
          retries: 0,
        });
        showToast({
          type: 'warning',
          title: 'Perubahan menunggu sinkronisasi',
          description: `Edit setoran ${student.fullName} disimpan sementara di perangkat.`,
        });
        return;
      }

      await updateTahfidzRecord(
        schoolId,
        editingRecord.id,
        user.uid,
        input,
        student,
        classRoom,
        baseUpdatedAtMs
      );
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'UPDATE_TAHFIDZ_RECORD',
        entityType: 'tahfidzRecord',
        entityId: editingRecord.id,
        summary: `Memperbarui ${input.entryType} ${student.fullName} (Surah ${input.surahNumber}: ${input.startVerse}-${input.endVerse}, skor ${editingRecord.averageScore} → ${nextEval.averageScore})`,
      });
      showToast({ type: 'success', title: 'Catatan setoran diperbarui' });
      await loadData({ silent: true });
    } else {
      await handleQuickSaveRecord(input, student, classRoom);
    }
  }

  if (!selectedYear) {
    return (
      <EmptyState
        title="Belum ada tahun ajaran aktif"
        description="Pilih atau tambahkan tahun ajaran terlebih dahulu untuk mengelola jurnal tahfidz."
      />
    );
  }

  const hasPrintModalOpen = Boolean(certProgress || reportProgress);

  return (
    <>
      <div className={`space-y-6 ${hasPrintModalOpen ? 'print:hidden' : ''}`}>
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Tahap 7 · Integrasi Tahfidz Al-Qur&apos;an · TA {selectedYear.name}
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Jurnal Tahfidz Digital
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Target hafalan, setoran &amp; murajaah rentang ayat tervalidasi (114 surah / 6.236 ayat), penilaian 5 aspek, grafik progress, sertifikat, dan laporan cetak.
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
              disabled={records.length === 0 && filteredStudentProgress.length === 0}
              onClick={() =>
                exportTahfidzToExcel(
                  filteredRecords,
                  filteredStudentProgress,
                  selectedYear.name
                )
              }
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Ekspor Excel
            </button>
            {canEditAcademic && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTarget(null);
                    setTargetPrefill(null);
                    setTargetModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-toska-200 bg-toska-50 px-3.5 py-2 text-sm font-medium text-toska-800 hover:bg-toska-100"
                >
                  <Target className="h-4 w-4" />
                  Target
                </button>
                <button
                  type="button"
                  onClick={() => setTab('catat')}
                  className="inline-flex items-center gap-2 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700"
                >
                  <Plus className="h-4 w-4" />
                  Catat Setoran
                </button>
              </>
            )}
          </div>
        </section>

        {!canEditAcademic && tab !== 'catat' && (
          <div
            role="note"
            className="print:hidden rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            Mode baca saja: akun admin sekunder dapat memantau jurnal, grafik, dan laporan tahfidz tetapi tidak dapat mengubah nilai setoran atau target guru.
          </div>
        )}

        {/* KPI Strip (hidden on mobile-first Catat Setoran tab to keep focus clean) */}
        {tab !== 'catat' && (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Setoran Baru (Ziyadah)</p>
              <BookMarked className="h-4 w-4 text-toska-600" />
            </div>
            <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {kpis.setoran}
            </p>
            <p className="mt-1 text-xs text-slate-500">Total catatan setoran</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Sesi Murajaah</p>
              <RotateCcw className="h-4 w-4 text-[#2563eb]" />
            </div>
            <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {kpis.murajaah}
            </p>
            <p className="mt-1 text-xs text-slate-500">Pengulangan hafalan</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Siswa Aktif Menyetor</p>
              <Users className="h-4 w-4 text-toska-600" />
            </div>
            <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {kpis.activeStudents}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Dari {filteredStudentProgress.length} siswa aktif
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Target Hafalan</p>
              <Target className="h-4 w-4 text-[#d97706]" />
            </div>
            <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {kpis.targetCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">Kelas &amp; perorangan</p>
          </div>
        </section>
        )}

        {/* Tabs */}
        <div className="print:hidden border-b border-slate-200 flex gap-5 overflow-x-auto">
          {[
            {
              id: 'catat' as const,
              label:
                pendingTahfidzItems.length > 0
                  ? `Catat Setoran (${pendingTahfidzItems.length})`
                  : 'Catat Setoran',
            },
            { id: 'hafalan-berikutnya' as const, label: 'Hafalan Berikutnya & Juz' },
            { id: 'progress' as const, label: 'Progress & Grafik' },
            { id: 'riwayat' as const, label: 'Setoran & Murajaah' },
            { id: 'target' as const, label: 'Target Hafalan' },
            { id: 'master-surah' as const, label: `Master Surah (${QURAN_TOTAL_SURAHS})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'border-toska-600 text-toska-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Filters */}
        {tab !== 'catat' && (
        <section className="print:hidden rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                tab === 'master-surah'
                  ? 'Cari nomor surah, nama Latin, Makkiyah/Madaniyah, atau juz...'
                  : 'Cari nama siswa, kelas, surah, atau catatan...'
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:border-toska-600 focus:bg-white focus:outline-none"
            />
          </div>

          {tab !== 'master-surah' && (
            <>
              <select
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value as 'all' | SemesterType)}
                aria-label="Filter semester tahfidz"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
              >
                <option value="all">Semua Semester</option>
                <option value="ganjil">Ganjil</option>
                <option value="genap">Genap</option>
              </select>

              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                aria-label="Filter kelas tahfidz"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
              >
                <option value="all">Semua Kelas</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </>
          )}

          {tab === 'riwayat' && (
            <select
              value={entryFilter}
              onChange={(e) =>
                setEntryFilter(e.target.value as 'all' | TahfidzEntryType)
              }
              aria-label="Filter jenis setoran"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Semua Jenis</option>
              <option value="setoran">Setoran Baru</option>
              <option value="murajaah">Murajaah</option>
            </select>
          )}
        </section>
        )}

        {/* Tab Body */}
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <TableSkeleton rows={5} />
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <ErrorState message={error} onRetry={() => void loadData()} />
          </div>
        ) : tab === 'catat' ? (
          <TahfidzQuickInput
            academicYearId={academicYearId}
            defaultSemester={selectedYear.activeSemester}
            defaultExaminerName={school?.paiTeacherName || profile?.displayName || ''}
            classes={classes}
            students={students}
            targets={targets}
            records={records}
            syncItems={syncItems}
            isOnline={isOnline}
            isSyncing={isSyncing}
            canEditAcademic={canEditAcademic}
            onSyncNow={
              onSyncNow ||
              (async () => ({ synced: 0, failed: 0, conflicts: 0 }))
            }
            onSaveRecord={handleQuickSaveRecord}
            onEditExistingRecord={(rec) => {
              setEditingRecord(rec);
              setRecordModalOpen(true);
            }}
            onOpenHistory={() => setTab('riwayat')}
          />
        ) : tab === 'hafalan-berikutnya' ? (
          <TahfidzNextTargetPanel
            students={students}
            classes={classes}
            programs={programs}
            targets={semesterTargets}
            records={semesterRecords}
            verifications={verifications}
            practiceNotes={practiceNotes}
            pendingQueueCount={pendingTahfidzItems.length}
            classFilter={classFilter}
            searchQuery={searchQuery}
            defaultSemester={selectedYear.activeSemester}
            canEditAcademic={canEditAcademic}
            onOpenNewTarget={(prefill) => {
              setEditingTarget(null);
              setTargetPrefill(prefill);
              setTargetModalOpen(true);
            }}
            onEditTarget={(t) => {
              setEditingTarget(t);
              setTargetPrefill(null);
              setTargetModalOpen(true);
            }}
            onTogglePublish={handleToggleTargetPublish}
            onMarkNext={handleMarkTargetNext}
            onOpenStageVerify={(student, classRoom, program, verifiedVerses, existing) =>
              setStageVerifyState({ student, classRoom, program, verifiedVerses, existing })
            }
            onOpenHistory={(t) => setHistoryTarget(t)}
          />
        ) : tab === 'progress' ? (
          <div className="space-y-6">
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="text-base font-bold text-slate-900">
                  Grafik Capaian Target per Kelas
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 mb-4">
                  Rata-rata persentase ayat unik target yang telah disetorkan lulus.
                </p>
                <ClassTahfidzChart rows={classSummary} />
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="text-base font-bold text-slate-900">
                  Rata-rata 5 Aspek Penilaian
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 mb-4">
                  Berdasarkan {filteredRecords.length} catatan setoran dan murajaah.
                </p>
                <AspectScoresChart {...overallAspects} />
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 px-6 py-4">
                <h2 className="text-base font-bold text-slate-900">
                  Progress Hafalan per Peserta Didik
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ayat unik lulus dihitung tanpa duplikasi jika siswa mengulang rentang ayat yang sama.
                </p>
              </div>
              {filteredStudentProgress.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="Belum ada data peserta didik"
                    description="Tambahkan peserta didik pada menu Peserta Didik untuk melacak hafalan."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Siswa</th>
                        <th className="px-3 py-3 whitespace-nowrap">Kelas</th>
                        <th className="px-3 py-3 text-center whitespace-nowrap">Setoran</th>
                        <th className="px-3 py-3 text-center whitespace-nowrap">Murajaah</th>
                        <th className="px-3 py-3 text-center whitespace-nowrap">Ayat Lulus</th>
                        <th className="px-3 py-3 text-center whitespace-nowrap">Capaian Target</th>
                        <th className="px-3 py-3 text-center whitespace-nowrap">Rata-rata</th>
                        <th className="px-4 py-3 text-right print:hidden">Cetak</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredStudentProgress.map((p) => (
                        <tr key={p.studentId} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="font-semibold text-slate-900">{p.studentName}</p>
                            {p.nis && (
                              <p className="text-[11px] font-mono text-slate-400">{p.nis}</p>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                            {p.className}
                          </td>
                          <td className="px-3 py-3 text-center font-mono tabular-nums">
                            {p.setoranCount}
                          </td>
                          <td className="px-3 py-3 text-center font-mono tabular-nums">
                            {p.murajaahCount}
                          </td>
                          <td className="px-3 py-3 text-center font-mono font-semibold tabular-nums text-toska-700">
                            {p.passedVerseCount}
                          </td>
                          <td className="px-3 py-3 text-center font-mono tabular-nums">
                            {p.targetVerseCount > 0
                              ? `${p.targetPct}% (${p.coveredTargetVerses}/${p.targetVerseCount})`
                              : '-'}
                          </td>
                          <td className="px-3 py-3 text-center font-mono font-bold tabular-nums text-slate-900">
                            {p.setoranCount + p.murajaahCount > 0 ? p.averageScore : '-'}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setReportProgress(p)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                Laporan
                              </button>
                              <button
                                type="button"
                                onClick={() => setCertProgress(p)}
                                className="inline-flex items-center gap-1 rounded-lg bg-toska-50 px-2.5 py-1 text-xs font-semibold text-toska-700 hover:bg-toska-100"
                              >
                                <Award className="h-3.5 w-3.5" />
                                Sertifikat
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        ) : tab === 'riwayat' ? (
          <section className="space-y-4">
            {pendingTahfidzItems.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-amber-900">
                    {pendingTahfidzItems.length} Catatan Menunggu Sinkronisasi (Offline)
                  </p>
                  {isOnline && onSyncNow && (
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => void onSyncNow()}
                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                    >
                      {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan'}
                    </button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {pendingTahfidzItems.map((q) => (
                    <div
                      key={q.documentId}
                      className="rounded-xl bg-white border border-amber-200/80 px-3 py-2 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {q.data.studentName || 'Peserta didik'} ·{' '}
                          {q.data.surahName || `Surah ${q.data.input.surahNumber}`} :{' '}
                          {q.data.input.startVerse}–{q.data.input.endVerse}
                        </p>
                        <p className="text-slate-500 tabular-nums">
                          {formatIndonesianDate(q.data.input.date)} ·{' '}
                          {q.data.input.entryType === 'setoran' ? 'Setoran' : 'Murajaah'} · Nilai{' '}
                          {q.data.averageScore ?? '-'}
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-amber-800 whitespace-nowrap">
                        {q.status === 'conflict'
                          ? 'Konflik Versi'
                          : q.status === 'failed'
                          ? 'Gagal Kirim'
                          : 'Menunggu'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              {filteredRecords.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="Belum ada catatan setoran atau murajaah"
                    description="Catat setoran hafalan baru atau sesi murajaah pertama lengkap dengan penilaian 5 aspek."
                    actionLabel={canEditAcademic ? 'Catat Setoran' : undefined}
                    onAction={canEditAcademic ? () => setTab('catat') : undefined}
                  />
                </div>
              ) : (
                <>
                  {/* Mobile stacked cards for easy Android reading & editing */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {filteredRecords.map((r) => (
                      <div key={r.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {r.studentName}
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              {r.className} · {formatIndonesianDate(r.date)} ·{' '}
                              {r.entryType === 'setoran' ? 'Setoran' : 'Murajaah'}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-base font-bold font-mono tabular-nums text-slate-900">
                              {r.averageScore}
                            </p>
                            <p
                              className={`text-[11px] font-semibold ${
                                r.status === 'lulus' ? 'text-toska-700' : 'text-[#c44536]'
                              }`}
                            >
                              {TAHFIDZ_STATUS_LABELS[r.status]}
                            </p>
                          </div>
                        </div>

                        <p className="text-xs font-semibold text-slate-800">
                          {formatSurahRange(
                            r.surahNumber,
                            r.surahName,
                            r.startVerse,
                            r.endVerse
                          )}{' '}
                          <span className="font-normal text-slate-500">({r.verseCount} ayat)</span>
                        </p>

                        {r.notes && (
                          <p className="text-xs text-slate-600">{r.notes}</p>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                            K:{r.fluencyScore} Kt:{r.accuracyScore} Tj:{r.tajwidScore} Mk:{r.makhrajScore} Ad:{r.adabScore}
                          </p>
                          {canEditAcademic && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRecord(r);
                                setRecordModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 min-h-[38px] rounded-lg border border-slate-200 px-3 text-xs font-semibold text-toska-700 hover:bg-toska-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                        <tr>
                          <th className="px-4 py-3 whitespace-nowrap">Tanggal</th>
                          <th className="px-3 py-3">Siswa &amp; Kelas</th>
                          <th className="px-3 py-3 whitespace-nowrap">Jenis</th>
                          <th className="px-3 py-3 whitespace-nowrap">Surah &amp; Rentang Ayat</th>
                          <th className="px-3 py-3 text-center whitespace-nowrap">5 Aspek (K/T/Tj/M/A)</th>
                          <th className="px-3 py-3 text-center whitespace-nowrap">Nilai / Status</th>
                          <th className="px-3 py-3">Catatan &amp; Penyimak</th>
                          {canEditAcademic && (
                            <th className="px-4 py-3 text-right print:hidden">Aksi</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRecords.map((r) => (
                          <tr key={r.id} className="align-top hover:bg-slate-50/70">
                            <td className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-700">
                              {formatIndonesianDate(r.date)}
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              <p className="font-semibold text-slate-900">{r.studentName}</p>
                              <p className="text-slate-500">{r.className}</p>
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap font-medium text-slate-700">
                              {r.entryType === 'setoran' ? 'Setoran Baru' : 'Murajaah'}
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              <p className="font-semibold text-slate-900">
                                {formatSurahRange(
                                  r.surahNumber,
                                  r.surahName,
                                  r.startVerse,
                                  r.endVerse
                                )}
                              </p>
                              <p className="text-slate-500 tabular-nums">{r.verseCount} ayat</p>
                            </td>
                            <td className="px-3 py-3 text-center font-mono tabular-nums text-slate-700 whitespace-nowrap">
                              {r.fluencyScore}/{r.accuracyScore}/{r.tajwidScore}/{r.makhrajScore}/{r.adabScore}
                            </td>
                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              <p className="font-mono font-bold tabular-nums text-slate-900">
                                {r.averageScore}
                              </p>
                              <p
                                className={`text-[11px] font-semibold ${
                                  r.status === 'lulus' ? 'text-toska-700' : 'text-[#c44536]'
                                }`}
                              >
                                {TAHFIDZ_STATUS_LABELS[r.status]} · {TAHFIDZ_PREDICATE_LABELS[r.predicate].split(' ')[0]}
                              </p>
                            </td>
                            <td className="px-3 py-3 max-w-[240px] text-slate-600">
                              <p>{r.notes || '-'}</p>
                              <p className="text-[11px] text-slate-400">Penyimak: {r.examinerName}</p>
                            </td>
                            {canEditAcademic && (
                              <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingRecord(r);
                                    setRecordModalOpen(true);
                                  }}
                                  aria-label={`Edit setoran ${r.studentName}`}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-toska-50 hover:text-toska-700"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </section>
        ) : tab === 'target' ? (
          <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            {filteredTargets.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="Belum ada target hafalan"
                  description="Tetapkan target surah dan rentang ayat per kelas atau perorangan agar grafik ketercapaian terhitung otomatis."
                  actionLabel={canEditAcademic ? 'Tambah Target' : undefined}
                  onAction={
                    canEditAcademic
                      ? () => {
                          setEditingTarget(null);
                          setTargetModalOpen(true);
                        }
                      : undefined
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">Cakupan / Jenis</th>
                      <th className="px-3 py-3 whitespace-nowrap">Kelas / Siswa</th>
                      <th className="px-3 py-3 whitespace-nowrap">Surah &amp; Rentang Ayat</th>
                      <th className="px-3 py-3 text-center whitespace-nowrap">Ayat</th>
                      <th className="px-3 py-3 whitespace-nowrap">Status &amp; Portal</th>
                      <th className="px-3 py-3 whitespace-nowrap">Semester / Tenggat</th>
                      <th className="px-3 py-3">Catatan / Petunjuk</th>
                      {canEditAcademic && (
                        <th className="px-4 py-3 text-right print:hidden">Aksi</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTargets.map((t) => {
                      const active = isTargetActive(t);
                      const pub = t.isPublished !== false;
                      return (
                      <tr
                        key={t.id}
                        className={`align-top hover:bg-slate-50/70 ${!active ? 'opacity-60 bg-slate-50/60' : ''}`}
                      >
                        <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-700">
                          <p>{t.scope === 'class' ? 'Kelas' : 'Individual'}</p>
                          <p className="text-[11px] text-toska-700 font-semibold">
                            {TAHFIDZ_TARGET_KIND_LABELS[t.targetKind || 'reguler']}
                          </p>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <p className="font-semibold text-slate-900">
                            {t.scope === 'student' ? t.studentName : t.className}
                          </p>
                          <p className="text-slate-500">
                            {t.className} · Fase {t.phase}
                          </p>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap font-semibold text-slate-900">
                          <p>
                            {formatSurahRange(
                              t.surahNumber,
                              t.surahName,
                              t.startVerse,
                              t.endVerse
                            )}
                          </p>
                          {t.isNextMemorization && (
                            <span className="inline-block mt-0.5 rounded bg-toska-100 px-1.5 py-0.5 text-[10px] font-bold text-toska-800">
                              Hafalan Berikutnya
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-center font-mono tabular-nums">
                          {t.verseCount}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap space-y-1">
                          <span
                            className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              active
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-slate-300 bg-slate-100 text-slate-600'
                            }`}
                          >
                            {active ? 'Aktif' : 'Nonaktif'}
                          </span>
                          <span
                            className={`ml-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              pub
                                ? 'border-sky-200 bg-sky-50 text-sky-800'
                                : 'border-amber-200 bg-amber-50 text-amber-800'
                            }`}
                          >
                            {pub ? 'Publik' : 'Draf'}
                          </span>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                          <p className="font-medium text-slate-800">
                            {formatTahfidzTargetSemesterLabel(t.semester)}
                          </p>
                          <p className="tabular-nums text-slate-400">
                            {t.dueDate ? formatIndonesianDate(t.dueDate) : t.periodLabel || 'Tanpa tenggat'}
                          </p>
                        </td>
                        <td className="px-3 py-3 max-w-[220px] text-slate-600">
                          <p>{t.guidance || t.notes || '-'}</p>
                        </td>
                        {canEditAcademic && (
                          <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => setHistoryTarget(t)}
                                aria-label="Riwayat perubahan target"
                                title="Riwayat perubahan"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                              >
                                <History className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleTargetPublish(t)}
                                aria-label={pub ? 'Jadikan draf' : 'Publikasikan ke orang tua'}
                                title={pub ? 'Jadikan draf internal' : 'Publikasikan ke Portal Orang Tua'}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-sky-50 hover:text-sky-700"
                              >
                                {pub ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleTargetActive(t)}
                                aria-label={active ? 'Nonaktifkan target' : 'Aktifkan target'}
                                title={active ? 'Nonaktifkan (simpan histori)' : 'Aktifkan kembali'}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                              >
                                <Power className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTarget(t);
                                  setTargetPrefill(null);
                                  setTargetModalOpen(true);
                                }}
                                aria-label="Edit target tahfidz"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-toska-50 hover:text-toska-700"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTargetItem(t)}
                                aria-label="Hapus target tahfidz"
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
        ) : (
          <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-4 bg-toska-50/40">
              <h2 className="text-sm font-bold text-toska-900">
                Master Surah &amp; Jumlah Ayat Resmi ({QURAN_TOTAL_SURAHS} Surah ·{' '}
                {QURAN_TOTAL_VERSES.toLocaleString('id-ID')} Ayat)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Mengacu pada penomoran Mushaf Standar Utsmani / Kemenag RI untuk memvalidasi rentang ayat setoran. Aplikasi ini sengaja tidak menyertakan teks ayat Arab atau terjemahan buatan agar tidak terjadi kekeliruan teks suci.
              </p>
            </div>
            <div className="overflow-x-auto max-h-[540px]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 w-16">No.</th>
                    <th className="px-4 py-2.5">Nama Surah (Latin)</th>
                    <th className="px-4 py-2.5">Golongan</th>
                    <th className="px-4 py-2.5 text-center">Jumlah Ayat</th>
                    <th className="px-4 py-2.5 text-center">Juz</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSurahs.map((s) => (
                    <tr key={s.surahNumber} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2 font-mono font-semibold tabular-nums text-slate-500">
                        {s.surahNumber}
                      </td>
                      <td className="px-4 py-2 font-semibold text-slate-900">
                        {s.nameLatin}
                      </td>
                      <td className="px-4 py-2 text-slate-600">{s.revelationPlace}</td>
                      <td className="px-4 py-2 text-center font-mono tabular-nums text-toska-700 font-semibold">
                        {s.totalVerses}
                      </td>
                      <td className="px-4 py-2 text-center font-mono tabular-nums text-slate-600">
                        {s.juzHint}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <TahfidzTargetModal
          open={targetModalOpen}
          editing={editingTarget}
          prefill={targetPrefill}
          defaultSemester={selectedYear.activeSemester}
          classes={classes}
          students={students}
          programs={programs}
          allTargets={targets}
          onClose={() => {
            setTargetModalOpen(false);
            setTargetPrefill(null);
          }}
          onSubmit={handleSaveTarget}
          onSubmitBatch={handleSaveTargetsBatch}
        />

        <TahfidzStageVerificationModal
          open={Boolean(stageVerifyState)}
          student={stageVerifyState?.student || null}
          classRoom={stageVerifyState?.classRoom || null}
          program={stageVerifyState?.program || null}
          verifiedVerses={stageVerifyState?.verifiedVerses || 0}
          existing={stageVerifyState?.existing || null}
          onClose={() => setStageVerifyState(null)}
          onSubmit={handleSaveStageVerification}
        />

        <TahfidzTargetHistoryModal
          open={Boolean(historyTarget)}
          schoolId={schoolId}
          target={historyTarget}
          onClose={() => setHistoryTarget(null)}
        />

        <TahfidzRecordModal
          open={recordModalOpen}
          editing={editingRecord}
          defaultSemester={selectedYear.activeSemester}
          defaultExaminerName={school?.paiTeacherName || profile?.displayName || ''}
          classes={classes}
          students={students}
          targets={targets}
          onClose={() => setRecordModalOpen(false)}
          onSubmit={handleSaveRecord}
        />

        <Modal
          open={Boolean(deleteTargetItem)}
          onClose={() => setDeleteTargetItem(null)}
          title="Hapus Target Hafalan?"
          description="Menghapus target tidak menghapus riwayat setoran siswa yang sudah tercatat."
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-700">
              Apakah Anda yakin ingin menghapus target{' '}
              <span className="font-semibold">
                {deleteTargetItem
                  ? formatSurahRange(
                      deleteTargetItem.surahNumber,
                      deleteTargetItem.surahName,
                      deleteTargetItem.startVerse,
                      deleteTargetItem.endVerse
                    )
                  : ''}
              </span>{' '}
              untuk{' '}
              {deleteTargetItem?.scope === 'student'
                ? deleteTargetItem.studentName
                : deleteTargetItem?.className}
              ?
            </p>
            <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setDeleteTargetItem(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingTarget}
                onClick={() => void handleConfirmDeleteTarget()}
                className="rounded-lg bg-[#e16152] px-4 py-2 text-sm font-medium text-white hover:bg-[#c44536] disabled:opacity-60"
              >
                {deletingTarget ? 'Menghapus...' : 'Hapus Target'}
              </button>
            </div>
          </div>
        </Modal>
      </div>

      <TahfidzCertificateView
        open={Boolean(certProgress)}
        progress={certProgress}
        school={school}
        academicYear={selectedYear}
        onClose={() => setCertProgress(null)}
      />

      <TahfidzStudentReportView
        open={Boolean(reportProgress)}
        progress={reportProgress}
        records={records}
        school={school}
        academicYear={selectedYear}
        onClose={() => setReportProgress(null)}
      />
    </>
  );
}
