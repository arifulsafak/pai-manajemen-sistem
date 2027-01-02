import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookCheck,
  CalendarDays,
  ClipboardEdit,
  FolderKanban,
  History,
  Home,
  LayoutDashboard,
  MessageSquareHeart,
  Printer,
  RefreshCw,
  Settings2,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useToast } from '../../context/ToastContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews';
import { listClasses } from '../../repositories/classRepository';
import { listStudents } from '../../repositories/studentRepository';
import {
  updateStudentPhotoAndSyncLinks,
  uploadStudentPhoto,
} from '../../repositories/studentPhotoRepository';
import {
  correctMutabaahRecordWithKeyMove,
  createMutabaahIndicator,
  listMutabaahChangeLogs,
  listMutabaahIndicators,
  listMutabaahRecords,
  restoreMutabaahRecord,
  saveMutabaahRecord,
  seedStarterMutabaahIndicators,
  softDeleteMutabaahRecord,
  updateMutabaahIndicator,
} from '../../repositories/mutabaahRepository';
import {
  listMutabaahHomeReports,
  reopenMutabaahHomeReport,
  reviewMutabaahHomeReport,
  savePrintedCardHomeReport,
} from '../../repositories/mutabaahHomeRepository';
import {
  createFamilyAccountWithChildren,
  linkChildToFamily,
  listFamilyAccounts,
  listFamilyLinkLogs,
  listFamilyLinks,
  requestFamilyPinReset,
  setFamilyAccountActiveState,
  transferChildBetweenFamilies,
  unlinkChildFromFamily,
  updateFamilyGoogleEmail,
} from '../../repositories/familyRepository';
import {
  createMutabaahPortfolioItem,
  listMutabaahFollowUps,
  listMutabaahPortfolioItems,
  listMutabaahReflections,
  listMutabaahSklAssessments,
  reopenMutabaahSklAssessment,
  saveMutabaahFollowUp,
  saveMutabaahReflection,
  saveMutabaahSklAssessment,
  updateMutabaahPortfolioVerification,
} from '../../repositories/mutabaahAnalysisRepository';
import { recordAuditLog } from '../../repositories/auditLogRepository';
import {
  computeMutabaahDashboardStats,
  makeMutabaahRecordId,
} from '../../utils/mutabaahUtils';
import { computeHomeDashboardPriorities } from '../../utils/mutabaahHomeUtils';
import {
  getWeekDatesFromAnchor,
  type MutabaahHistoryEntry,
} from '../../utils/mutabaahRecapUtils';
import { generateClientTxId, toMillis } from '../../utils/syncLogic';
import type { PrintedCardImportStudentPlan } from '../../utils/mutabaahPrintedCardImportUtils';
import type { PrintedCardBulkImportOutcome } from '../../features/mutabaah/MutabaahPrintedCardImportPanel';
import { BOOTSTRAP_ADMIN_EMAIL, DEFAULT_SCHOOL_ID } from '../../utils/constants';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { MutabaahDashboardTab } from '../../features/mutabaah/MutabaahDashboardTab';
import { MutabaahIndicatorsTab } from '../../features/mutabaah/MutabaahIndicatorsTab';
import { MutabaahDailyInputTab } from '../../features/mutabaah/MutabaahDailyInputTab';
import { MutabaahWeeklyRecapTab } from '../../features/mutabaah/MutabaahWeeklyRecapTab';
import { MutabaahHistoryTab } from '../../features/mutabaah/MutabaahHistoryTab';
import { MutabaahSchoolHomeTab } from '../../features/mutabaah/MutabaahSchoolHomeTab';
import { MutabaahFamiliesTab } from '../../features/mutabaah/MutabaahFamiliesTab';
import { MutabaahReflectionsTab } from '../../features/mutabaah/MutabaahReflectionsTab';
import { MutabaahAnalysisTab } from '../../features/mutabaah/MutabaahAnalysisTab';
import { MutabaahPortfolioTab } from '../../features/mutabaah/MutabaahPortfolioTab';
import { MutabaahReportsTab } from '../../features/mutabaah/MutabaahReportsTab';
import { MutabaahRecordModal } from '../../features/mutabaah/MutabaahRecordModal';
import type {
  ClassRoom,
  CurriculumPhase,
  FamilyAccount,
  FamilyLink,
  FamilyLinkLog,
  MutabaahAchievementCode,
  MutabaahChangeLog,
  MutabaahFollowUp,
  MutabaahFollowUpNeedType,
  MutabaahFollowUpStatus,
  MutabaahHomeReport,
  MutabaahHomeReportStatus,
  MutabaahIndicator,
  MutabaahIndicatorFormInput,
  MutabaahPortfolioEvidenceType,
  MutabaahPortfolioItem,
  MutabaahPortfolioVerificationStatus,
  MutabaahRecord,
  MutabaahRecordFormInput,
  MutabaahReflection,
  MutabaahReflectionSource,
  MutabaahReflectionStatus,
  MutabaahReportType,
  MutabaahSklAssessment,
  MutabaahSklCategory,
  MutabaahSklRecommendation,
  MutabaahSklStatus,
  OfflineQueueItem,
  SemesterType,
  Student,
} from '../../types';

type MutabaahTabKey =
  | 'dashboard'
  | 'indicators'
  | 'daily-input'
  | 'weekly-recap'
  | 'history'
  | 'school-home'
  | 'families'
  | 'reflection'
  | 'skl-analysis'
  | 'portfolio'
  | 'print-reports';

interface MutabaahPageProps {
  syncItems: OfflineQueueItem[];
  onEnqueueSync: (item: OfflineQueueItem) => Promise<void>;
  isSyncing: boolean;
  onSyncNow: () => Promise<{ synced: number; failed: number; conflicts: number }>;
}

const TABS: Array<{
  id: MutabaahTabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: "Dashboard Mutaba'ah", icon: LayoutDashboard },
  { id: 'indicators', label: 'Pengaturan Indikator', icon: Settings2 },
  { id: 'daily-input', label: 'Input Harian', icon: ClipboardEdit },
  { id: 'weekly-recap', label: 'Rekap Mingguan', icon: CalendarDays },
  { id: 'history', label: 'Riwayat & Koreksi', icon: History },
  { id: 'school-home', label: 'Sekolah & Rumah', icon: Home },
  { id: 'families', label: 'Akun Keluarga', icon: Users },
  { id: 'reflection', label: 'Refleksi Siswa', icon: MessageSquareHeart },
  { id: 'skl-analysis', label: 'Analisis & SKL', icon: BarChart3 },
  { id: 'portfolio', label: 'Portofolio', icon: FolderKanban },
  { id: 'print-reports', label: 'Cetak & Laporan', icon: Printer },
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isNetworkFailure(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return (
    msg.includes('unavailable') ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch')
  );
}

export function MutabaahPage({
  syncItems,
  onEnqueueSync,
  isSyncing,
  onSyncNow,
}: MutabaahPageProps) {
  const { user, profile, school } = useAuth();
  const { academicYears, selectedYear } = useAcademicYears();
  const { showToast } = useToast();
  const { isOnline } = useOnlineStatus();

  const schoolId = profile?.schoolId || school?.schoolId || DEFAULT_SCHOOL_ID;
  const [viewYearId, setViewYearId] = useState(selectedYear?.id || '');
  useEffect(() => {
    if (selectedYear?.id && (!viewYearId || !academicYears.some((y) => y.id === viewYearId))) {
      setViewYearId(selectedYear.id);
    }
  }, [selectedYear?.id, academicYears, viewYearId]);

  const academicYearId = viewYearId || selectedYear?.id || '';
  const activeYearObj =
    academicYears.find((y) => y.id === academicYearId) || selectedYear;

  const canManageIndicators =
    user?.email === BOOTSTRAP_ADMIN_EMAIL ||
    profile?.role === 'guru' ||
    profile?.role === 'admin';
  const canWriteRecords = canManageIndicators;
  const isAdminUser =
    user?.email === BOOTSTRAP_ADMIN_EMAIL || profile?.role === 'admin';

  const [tab, setTab] = useState<MutabaahTabKey>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [indicators, setIndicators] = useState<MutabaahIndicator[]>([]);
  const [records, setRecords] = useState<MutabaahRecord[]>([]);
  const [homeReports, setHomeReports] = useState<MutabaahHomeReport[]>([]);
  const [familyAccounts, setFamilyAccounts] = useState<FamilyAccount[]>([]);
  const [familyLinks, setFamilyLinks] = useState<FamilyLink[]>([]);
  const [familyLinkLogs, setFamilyLinkLogs] = useState<FamilyLinkLog[]>([]);
  const [reflections, setReflections] = useState<MutabaahReflection[]>([]);
  const [sklAssessments, setSklAssessments] = useState<MutabaahSklAssessment[]>([]);
  const [followUps, setFollowUps] = useState<MutabaahFollowUp[]>([]);
  const [portfolioItems, setPortfolioItems] = useState<MutabaahPortfolioItem[]>([]);
  const [changeLogs, setChangeLogs] = useState<MutabaahChangeLog[]>([]);
  const [seeding, setSeeding] = useState(false);
  const [recordsTruncated, setRecordsTruncated] = useState(false);

  const [phaseFilter, setPhaseFilter] = useState<'all' | CurriculumPhase>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [historyStudentFilter, setHistoryStudentFilter] = useState<string>('all');
  const [portfolioStudentId, setPortfolioStudentId] = useState<string>('');
  const [reportJump, setReportJump] = useState<{
    type?: MutabaahReportType;
    studentId?: string;
    nonce: number;
  }>({ nonce: 0 });
  const [schoolHomeJump, setSchoolHomeJump] = useState<{
    subView?: 'reports' | 'card-input' | 'print-card' | 'portal-status';
    studentId?: string;
    printFamilyId?: string;
    nonce: number;
  }>({ nonce: 0 });

  const isHistoricalYear = activeYearObj?.status === 'archived';

  const [selectedModalEntry, setSelectedModalEntry] = useState<{
    record: MutabaahRecord;
    queuedItem?: OfflineQueueItem;
    isLocalOnly?: boolean;
  } | null>(null);

  const pendingOfflineCount = useMemo(
    () =>
      syncItems.filter(
        (i) =>
          i.entityType === 'mutabaahRecord' &&
          (i.status === 'pending' || i.status === 'failed' || i.status === 'conflict')
      ).length,
    [syncItems]
  );

  const loadData = useCallback(async () => {
    if (!schoolId || !academicYearId || !profile?.isActive) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [
        clsList,
        stuList,
        indList,
        recList,
        logList,
        repList,
        famList,
        flinkList,
        flogList,
        refList,
        sklList,
        fuList,
        pfList,
      ] = await Promise.all([
        listClasses(schoolId),
        listStudents(schoolId),
        listMutabaahIndicators(schoolId),
        listMutabaahRecords(schoolId, academicYearId, 1500),
        listMutabaahChangeLogs(schoolId, academicYearId, 250),
        listMutabaahHomeReports(schoolId, academicYearId, 1000),
        listFamilyAccounts(schoolId),
        listFamilyLinks(schoolId),
        listFamilyLinkLogs(schoolId, 300),
        listMutabaahReflections(schoolId, academicYearId, 500),
        listMutabaahSklAssessments(schoolId, academicYearId, 500),
        listMutabaahFollowUps(schoolId, academicYearId, 500),
        listMutabaahPortfolioItems(schoolId, academicYearId, 600),
      ]);
      setClasses(clsList.filter((c) => c.isActive));
      setStudents(stuList);
      setIndicators(indList);
      setRecords(recList);
      setRecordsTruncated(recList.length >= 1500);
      setChangeLogs(logList);
      setHomeReports(repList);
      setFamilyAccounts(famList);
      setFamilyLinks(flinkList);
      setFamilyLinkLogs(flogList);
      setReflections(refList);
      setSklAssessments(sklList);
      setFollowUps(fuList);
      setPortfolioItems(pfList);
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [schoolId, academicYearId, profile?.isActive]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const currentWeekDates = useMemo(() => getWeekDatesFromAnchor(getTodayIso()), []);

  const homePriorities = useMemo(
    () =>
      computeHomeDashboardPriorities({
        students,
        classes,
        homeReports,
        records,
        weekStart: currentWeekDates[0],
        weekEnd: currentWeekDates[6],
        phaseFilter,
        classFilter,
      }),
    [students, classes, homeReports, records, currentWeekDates, phaseFilter, classFilter]
  );

  const dashboardStats = useMemo(
    () =>
      computeMutabaahDashboardStats(records, indicators, students, classes, {
        todayIso: getTodayIso(),
        phaseFilter,
        classFilter,
      }),
    [records, indicators, students, classes, phaseFilter, classFilter]
  );

  async function logAudit(action: string, entityType: string, entityId: string, summary: string) {
    if (!user || !profile || !schoolId) return;
    await recordAuditLog({
      schoolId,
      academicYearId,
      actorUid: user.uid,
      actorName: profile.displayName,
      actorRole: profile.role,
      action,
      entityType,
      entityId,
      summary,
    });
  }

  async function handleSeedStarters() {
    if (!user || !canManageIndicators || seeding) return;
    setSeeding(true);
    try {
      const res = await seedStarterMutabaahIndicators(schoolId, user.uid, indicators);
      await logAudit(
        'SEED_MUTABAAH_INDICATORS',
        'mutabaahIndicator',
        schoolId,
        `Memuat ${res.created} indikator standar Mutaba'ah Fase A–C (${res.skipped} sudah ada).`
      );
      await loadData();
      showToast({
        type: 'success',
        title: 'Indikator standar siap digunakan',
        description: `${res.created} ditambahkan, ${res.skipped} sudah tersedia.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal memuat indikator standar',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setSeeding(false);
    }
  }

  async function handleCreateIndicator(input: MutabaahIndicatorFormInput) {
    if (!user) return;
    const created = await createMutabaahIndicator(schoolId, user.uid, input);
    await logAudit(
      'CREATE_MUTABAAH_INDICATOR',
      'mutabaahIndicator',
      created.id,
      `Menambah indikator Mutaba'ah Fase ${input.phase}: ${created.label}`
    );
    await loadData();
    showToast({ type: 'success', title: 'Indikator ditambahkan', description: created.label });
  }

  async function handleUpdateIndicator(
    indicatorId: string,
    input: MutabaahIndicatorFormInput
  ) {
    if (!user) return;
    await updateMutabaahIndicator(schoolId, indicatorId, user.uid, input);
    await logAudit(
      'UPDATE_MUTABAAH_INDICATOR',
      'mutabaahIndicator',
      indicatorId,
      `Memperbarui indikator Mutaba'ah Fase ${input.phase}: ${input.label} (${input.isActive ? 'aktif' : 'nonaktif'})`
    );
    await loadData();
    showToast({ type: 'success', title: 'Indikator diperbarui', description: input.label });
  }

  async function handleSaveEntries(
    entries: Array<{
      input: MutabaahRecordFormInput;
      student: Student;
      classRoom: ClassRoom;
      indicator: MutabaahIndicator;
      existingRecord?: MutabaahRecord;
    }>
  ): Promise<{ savedServer: number; queuedOffline: number; failed: number }> {
    if (!user || !profile) return { savedServer: 0, queuedOffline: 0, failed: entries.length };

    let savedServer = 0;
    let queuedOffline = 0;
    let failed = 0;
    let firstError = '';

    for (const entry of entries) {
      const docId = makeMutabaahRecordId(
        academicYearId,
        entry.student.id,
        entry.indicator.id,
        entry.input.date,
        entry.input.observationSource
      );

      const meta = {
        studentName: entry.student.fullName,
        className: entry.classRoom.name,
        grade: entry.classRoom.grade,
        phase: entry.classRoom.phase,
        indicatorLabel: entry.indicator.label,
        indicatorCategory: entry.indicator.category,
        recordedByName: profile.displayName || 'Guru PAI',
      };

      const enqueueLocal = async () => {
        await onEnqueueSync({
          clientTxId: generateClientTxId(),
          entityType: 'mutabaahRecord',
          operation: 'create',
          schoolId,
          documentId: docId,
          payload: {
            academicYearId,
            input: entry.input,
            ...meta,
          },
          baseUpdatedAtMs: entry.existingRecord
            ? toMillis(entry.existingRecord.updatedAt) ?? undefined
            : undefined,
          status: 'pending',
          createdAtIso: new Date().toISOString(),
          retries: 0,
        });
        queuedOffline += 1;
      };

      if (!isOnline) {
        try {
          await enqueueLocal();
        } catch (err) {
          failed += 1;
          if (!firstError) firstError = getFriendlyFirebaseError(err);
        }
        continue;
      }

      try {
        await saveMutabaahRecord(
          schoolId,
          academicYearId,
          user.uid,
          entry.input,
          meta,
          {
            customId: docId,
            baseUpdatedAtMs: entry.existingRecord
              ? toMillis(entry.existingRecord.updatedAt) ?? undefined
              : undefined,
            actorRole: profile.role,
          }
        );
        savedServer += 1;
      } catch (err) {
        if (isNetworkFailure(err)) {
          await enqueueLocal();
        } else {
          failed += 1;
          if (!firstError) firstError = getFriendlyFirebaseError(err);
        }
      }
    }

    if (savedServer > 0) {
      await logAudit(
        'SAVE_MUTABAAH_RECORDS',
        'mutabaahRecord',
        academicYearId,
        `Menyimpan ${savedServer} catatan Mutaba'ah harian ke server.`
      );
      await loadData();
    }

    if (failed > 0) {
      showToast({
        type: 'error',
        title: 'Sebagian catatan gagal disimpan',
        description: `${savedServer} di server, ${queuedOffline} antre lokal, ${failed} gagal. ${firstError}`,
      });
    } else if (queuedOffline > 0 && savedServer === 0) {
      showToast({
        type: 'warning',
        title: 'Tersimpan di antrean lokal',
        description: `${queuedOffline} catatan belum tersinkron ke server. Akan disinkronkan otomatis saat online.`,
      });
    } else if (queuedOffline > 0) {
      showToast({
        type: 'warning',
        title: 'Tersimpan sebagian ke server',
        description: `${savedServer} tersimpan di server, ${queuedOffline} masuk antrean lokal.`,
      });
    } else if (savedServer > 0) {
      showToast({
        type: 'success',
        title: 'Tersimpan ke server',
        description: `${savedServer} catatan Mutaba'ah harian berhasil dikonfirmasi server.`,
      });
    }

    return { savedServer, queuedOffline, failed };
  }

  async function handleSaveCorrection(params: {
    oldRecord: MutabaahRecord;
    input: MutabaahRecordFormInput;
    student: Student;
    classRoom: ClassRoom;
    indicator: MutabaahIndicator;
    keyChanged: boolean;
    reason: string;
  }) {
    if (!user || !profile) return;
    const actor = {
      actorUid: user.uid,
      actorName: profile.displayName || 'Guru PAI',
      actorRole: profile.role,
    };
    const meta = {
      studentName: params.student.fullName,
      className: params.classRoom.name,
      grade: params.classRoom.grade,
      phase: params.classRoom.phase,
      indicatorLabel: params.indicator.label,
      indicatorCategory: params.indicator.category,
      recordedByName: actor.actorName,
    };

    if (params.keyChanged) {
      await correctMutabaahRecordWithKeyMove({
        schoolId,
        academicYearId,
        oldRecord: params.oldRecord,
        input: params.input,
        meta,
        actor,
        reason: params.reason,
        baseUpdatedAtMs: toMillis(params.oldRecord.updatedAt) ?? undefined,
      });
      await logAudit(
        'MOVE_CORRECT_MUTABAAH_RECORD',
        'mutabaahRecord',
        params.oldRecord.id,
        `Koreksi pindah kunci catatan ${params.student.fullName} (${params.reason})`
      );
    } else {
      await saveMutabaahRecord(
        schoolId,
        academicYearId,
        user.uid,
        { ...params.input, changeReason: params.reason },
        meta,
        {
          customId: params.oldRecord.id,
          baseUpdatedAtMs: toMillis(params.oldRecord.updatedAt) ?? undefined,
          actorRole: profile.role,
        }
      );
      await logAudit(
        'EDIT_MUTABAAH_RECORD',
        'mutabaahRecord',
        params.oldRecord.id,
        `Koreksi catatan ${params.student.fullName}: ${params.indicator.label} (${params.reason})`
      );
    }
    await loadData();
    showToast({
      type: 'success',
      title: 'Koreksi tersimpan & rekap diperbarui',
      description: 'Perubahan telah dicatat pada riwayat audit.',
    });
  }

  async function handleSoftDelete(record: MutabaahRecord, reason: string) {
    if (!user || !profile) return;
    await softDeleteMutabaahRecord({
      schoolId,
      record,
      reason,
      actor: {
        actorUid: user.uid,
        actorName: profile.displayName || 'Guru PAI',
        actorRole: profile.role,
      },
    });
    await logAudit(
      'SOFT_DELETE_MUTABAAH_RECORD',
      'mutabaahRecord',
      record.id,
      `Membatalkan lunak catatan ${record.studentName} (${record.indicatorLabel}): ${reason}`
    );
    await loadData();
    showToast({
      type: 'info',
      title: 'Catatan dibatalkan (soft delete)',
      description: 'Rekap otomatis diperbarui dan riwayat audit tetap utuh.',
    });
  }

  async function handleRestore(record: MutabaahRecord, reason: string) {
    if (!user || !profile) return;
    await restoreMutabaahRecord({
      schoolId,
      record,
      reason,
      actor: {
        actorUid: user.uid,
        actorName: profile.displayName || 'Guru PAI',
        actorRole: profile.role,
      },
    });
    await logAudit(
      'RESTORE_MUTABAAH_RECORD',
      'mutabaahRecord',
      record.id,
      `Memulihkan catatan ${record.studentName} (${record.indicatorLabel}): ${reason}`
    );
    await loadData();
    showToast({
      type: 'success',
      title: 'Catatan dipulihkan',
      description: 'Catatan kembali dihitung pada rekap aktif.',
    });
  }

  async function handleSavePrintedCard(params: {
    classRoom: ClassRoom;
    student: Student;
    weekStart: string;
    weekEnd: string;
    receivedDate: string;
    cardReference: string;
    summaryNotes: string;
    targetStatus: 'draft' | 'masuk';
    indicators: MutabaahIndicator[];
    matrixValues: Record<string, MutabaahAchievementCode | null>;
    familyAccountId?: string;
    familyCode?: string;
  }) {
    if (!user || !profile) return;
    const res = await savePrintedCardHomeReport({
      schoolId,
      academicYearId,
      semester: activeYearObj?.activeSemester || selectedYear?.activeSemester || 'ganjil',
      ...params,
      existingRecords: records,
      actor: {
        actorUid: user.uid,
        actorName: profile.displayName || 'Guru PAI',
        actorRole: profile.role,
      },
    });
    await logAudit(
      'SAVE_MUTABAAH_PRINTED_CARD',
      'mutabaahHomeReport',
      res.reportId,
      `Merekap kartu cetak ${params.student.fullName} (${params.weekStart} s.d. ${params.weekEnd}, status ${params.targetStatus}).`
    );
    await loadData();
    showToast({
      type: 'success',
      title:
        params.targetStatus === 'masuk'
          ? 'Kartu cetak disimpan & ditandai masuk'
          : 'Draf kartu cetak tersimpan',
      description: `${res.savedRecords} catatan harian diperbarui (sumber: KARTU_CETAK).`,
    });
  }

  async function handleBulkImportPrintedCards(params: {
    classRoom: ClassRoom;
    plans: PrintedCardImportStudentPlan[];
    targetStatus: 'draft' | 'masuk';
    weekStart: string;
    weekEnd: string;
    indicators: MutabaahIndicator[];
    fileName: string;
    familyLookup: (studentId: string) => { familyAccountId?: string; familyCode?: string };
    onProgress?: (current: number, total: number, studentName: string) => void;
  }): Promise<PrintedCardBulkImportOutcome> {
    if (!user || !profile) {
      return { importedStudents: 0, savedRecords: 0, failed: [] };
    }
    const semesterValue = activeYearObj?.activeSemester || selectedYear?.activeSemester || 'ganjil';
    const actor = {
      actorUid: user.uid,
      actorName: profile.displayName || 'Guru PAI',
      actorRole: profile.role,
    };
    let importedStudents = 0;
    let savedRecords = 0;
    const failed: Array<{ studentName: string; message: string }> = [];

    for (let i = 0; i < params.plans.length; i += 1) {
      const plan = params.plans[i];
      params.onProgress?.(i + 1, params.plans.length, plan.student.fullName);
      try {
        const fam = params.familyLookup(plan.student.id);
        const res = await savePrintedCardHomeReport({
          schoolId,
          academicYearId,
          semester: semesterValue,
          classRoom: params.classRoom,
          student: plan.student,
          weekStart: params.weekStart,
          weekEnd: params.weekEnd,
          receivedDate: plan.receivedDate,
          cardReference: plan.cardReference,
          summaryNotes: plan.summaryNotes,
          targetStatus: params.targetStatus,
          indicators: params.indicators,
          matrixValues: plan.matrixValues,
          existingRecords: records,
          actor,
          familyAccountId: fam.familyAccountId,
          familyCode: fam.familyCode,
          changeReason: `Impor Excel kartu cetak (${params.fileName})`.slice(0, 250),
        });
        importedStudents += 1;
        savedRecords += res.savedRecords;
      } catch (err) {
        failed.push({
          studentName: plan.student.fullName,
          message: err instanceof Error ? err.message : 'Gagal menyimpan laporan.',
        });
      }
    }

    await logAudit(
      'IMPORT_MUTABAAH_PRINTED_CARDS_EXCEL',
      'mutabaahHomeReport',
      `${params.classRoom.id}-${params.weekStart}`,
      `Impor Excel kartu cetak ${params.classRoom.name} (${params.weekStart} s.d. ${params.weekEnd}): ${importedStudents} siswa berhasil, ${failed.length} gagal, berkas ${params.fileName}.`
    );
    await loadData();
    showToast({
      type: failed.length > 0 ? 'warning' : 'success',
      title: `Impor Excel selesai (${importedStudents} siswa)`,
      description: `${savedRecords} catatan harian disimpan${failed.length > 0 ? `, ${failed.length} gagal` : ''}.`,
    });
    return { importedStudents, savedRecords, failed };
  }

  async function handleReviewHomeReport(params: {
    report: MutabaahHomeReport;
    decision: Extract<MutabaahHomeReportStatus, 'terverifikasi' | 'perlu_klarifikasi'>;
    clarificationNote: string;
  }) {
    if (!user || !profile) return;
    await reviewMutabaahHomeReport({
      schoolId,
      ...params,
      actor: {
        actorUid: user.uid,
        actorName: profile.displayName || 'Guru PAI',
        actorRole: profile.role,
      },
    });
    await logAudit(
      params.decision === 'terverifikasi'
        ? 'VERIFY_MUTABAAH_HOME_REPORT'
        : 'CLARIFY_MUTABAAH_HOME_REPORT',
      'mutabaahHomeReport',
      params.report.id,
      `Memperbarui status laporan rumah ${params.report.studentName} menjadi ${params.decision}.`
    );
    await loadData();
    showToast({
      type: params.decision === 'terverifikasi' ? 'success' : 'warning',
      title:
        params.decision === 'terverifikasi'
          ? 'Laporan rumah terverifikasi & terkunci'
          : 'Permintaan klarifikasi tersimpan',
      description: params.report.studentName,
    });
  }

  async function handleReopenHomeReport(params: {
    report: MutabaahHomeReport;
    reason: string;
  }) {
    if (!user || !profile) return;
    await reopenMutabaahHomeReport({
      schoolId,
      ...params,
      actor: {
        actorUid: user.uid,
        actorName: profile.displayName || 'Admin',
        actorRole: profile.role,
      },
    });
    await logAudit(
      'REOPEN_MUTABAAH_HOME_REPORT',
      'mutabaahHomeReport',
      params.report.id,
      `Admin membuka kembali laporan ${params.report.studentName}: ${params.reason}`
    );
    await loadData();
    showToast({
      type: 'info',
      title: 'Kunci laporan dibuka kembali',
      description: 'Status diubah ke Perlu Klarifikasi untuk perbaikan.',
    });
  }

  function familyActor() {
    return {
      actorUid: user?.uid || '',
      actorName: profile?.displayName || 'Admin',
      actorRole: profile?.role || 'admin',
    };
  }

  async function handleCreateFamilyAccount(params: {
    familyCode: string;
    guardianName: string;
    contactPhone: string;
    linkedGoogleEmail?: string;
    notes: string;
    relationshipLabel: string;
    selectedStudents: Student[];
  }) {
    if (!user || !profile) return;
    const res = await createFamilyAccountWithChildren({
      schoolId,
      ...params,
      classes,
      actor: familyActor(),
    });
    await logAudit(
      'CREATE_FAMILY_ACCOUNT',
      'familyAccount',
      res.familyId,
      `Membuat akun keluarga ${res.familyCode} (${params.guardianName}) dengan ${params.selectedStudents.length} anak.`
    );
    await loadData();
    showToast({
      type: 'success',
      title: `Akun keluarga ${res.familyCode} dibuat`,
      description: `${params.selectedStudents.length} peserta didik berhasil dihubungkan.`,
    });
  }

  async function handleLinkChild(params: {
    family: FamilyAccount;
    student: Student;
    relationshipLabel: string;
    reason: string;
  }) {
    if (!user || !profile) return;
    const classRoom = classes.find((c) => c.id === params.student.currentClassId) || null;
    await linkChildToFamily({
      schoolId,
      ...params,
      classRoom,
      actor: familyActor(),
    });
    await logAudit(
      'LINK_FAMILY_CHILD',
      'familyLink',
      params.family.id,
      `Menghubungkan ${params.student.fullName} ke akun ${params.family.familyCode}.`
    );
    await loadData();
    showToast({ type: 'success', title: 'Anak dihubungkan', description: params.student.fullName });
  }

  async function handleUnlinkChild(params: {
    family: FamilyAccount;
    link: FamilyLink;
    reason: string;
  }) {
    if (!user || !profile) return;
    await unlinkChildFromFamily({ schoolId, ...params, actor: familyActor() });
    await logAudit(
      'UNLINK_FAMILY_CHILD',
      'familyLink',
      params.link.id,
      `Melepaskan ${params.link.studentName} dari ${params.family.familyCode}: ${params.reason}`
    );
    await loadData();
    showToast({
      type: 'info',
      title: 'Hubungan anak dilepas',
      description: 'Riwayat Mutaba\'ah tetap tersimpan utuh.',
    });
  }

  async function handleTransferChild(params: {
    sourceFamily: FamilyAccount;
    targetFamily: FamilyAccount;
    sourceLink: FamilyLink;
    relationshipLabel: string;
    reason: string;
  }) {
    if (!user || !profile) return;
    await transferChildBetweenFamilies({ schoolId, ...params, actor: familyActor() });
    await logAudit(
      'TRANSFER_FAMILY_CHILD',
      'familyLink',
      params.sourceLink.id,
      `Memindahkan ${params.sourceLink.studentName} dari ${params.sourceFamily.familyCode} ke ${params.targetFamily.familyCode}: ${params.reason}`
    );
    await loadData();
    showToast({
      type: 'success',
      title: 'Hubungan wali dipindahkan',
      description: `${params.sourceLink.studentName} → ${params.targetFamily.familyCode}`,
    });
  }

  async function handleSetFamilyActiveState(params: {
    family: FamilyAccount;
    isActive: boolean;
    reason: string;
  }) {
    if (!user || !profile) return;
    await setFamilyAccountActiveState({ schoolId, ...params, actor: familyActor() });
    await logAudit(
      params.isActive ? 'REACTIVATE_FAMILY_ACCOUNT' : 'DEACTIVATE_FAMILY_ACCOUNT',
      'familyAccount',
      params.family.id,
      `${params.isActive ? 'Mengaktifkan' : 'Menonaktifkan'} akun ${params.family.familyCode}: ${params.reason}`
    );
    await loadData();
    showToast({
      type: params.isActive ? 'success' : 'warning',
      title: params.isActive ? 'Akun diaktifkan kembali' : 'Akun dinonaktifkan',
      description: params.family.familyCode,
    });
  }

  async function handleRequestFamilyPinReset(params: {
    family: FamilyAccount;
    reason: string;
  }) {
    if (!user || !profile) return;
    await requestFamilyPinReset({ schoolId, ...params, actor: familyActor() });
    await logAudit(
      'REQUEST_FAMILY_PIN_RESET',
      'familyAccount',
      params.family.id,
      `Mencatat permintaan reset PIN aman untuk ${params.family.familyCode}.`
    );
    await loadData();
    showToast({
      type: 'info',
      title: 'Permintaan reset PIN tercatat',
      description: 'Menunggu backend server untuk penerbitan PIN ter-hash baru.',
    });
  }

  async function handleUpdateFamilyGoogleEmail(params: {
    family: FamilyAccount;
    linkedGoogleEmail: string;
    reason: string;
  }) {
    if (!user || !profile) return;
    const prevEmail = (params.family.linkedGoogleEmail || '').trim().toLowerCase();
    const nextEmail = params.linkedGoogleEmail.trim().toLowerCase();
    const isReplace = Boolean(prevEmail && nextEmail && prevEmail !== nextEmail);

    await updateFamilyGoogleEmail({ schoolId, ...params, actor: familyActor() });
    await logAudit(
      'LINK_FAMILY_GOOGLE_EMAIL',
      'familyAccount',
      params.family.id,
      !nextEmail
        ? `Melepas tautan email Google ${prevEmail || ''} dari ${params.family.familyCode}.`
        : isReplace
          ? `Mengganti email Google ${params.family.familyCode} dari ${prevEmail} ke ${nextEmail}.`
          : `Menautkan email Google ${nextEmail} ke ${params.family.familyCode}.`
    );
    await loadData();
    showToast({
      type: 'success',
      title: !nextEmail
        ? 'Tautan email Google dilepas'
        : isReplace
          ? 'Email Google wali diganti'
          : 'Email Google wali ditautkan',
      description: isReplace
        ? `${prevEmail} → ${nextEmail}`
        : nextEmail || params.family.familyCode,
    });
  }

  async function handleUpdateStudentPhoto(params: {
    studentId: string;
    studentName: string;
    file?: File | null;
    remove?: boolean;
  }) {
    if (!user || !profile) return;
    let nextUrl = '';
    if (!params.remove && params.file) {
      nextUrl = await uploadStudentPhoto({
        schoolId,
        studentId: params.studentId,
        file: params.file,
      });
    }
    const { syncedLinks } = await updateStudentPhotoAndSyncLinks({
      schoolId,
      studentId: params.studentId,
      photoURL: nextUrl,
      actorUid: user.uid,
      isAdmin: isAdminUser,
    });
    await logAudit(
      params.remove ? 'REMOVE_STUDENT_PHOTO' : 'UPDATE_STUDENT_PHOTO',
      'student',
      params.studentId,
      params.remove
        ? `Menghapus foto siswa ${params.studentName} (${syncedLinks} tautan wali disinkronkan).`
        : `Memperbarui foto siswa ${params.studentName} (${syncedLinks} tautan wali disinkronkan).`
    );
    await loadData();
    showToast({
      type: 'success',
      title: params.remove ? 'Foto siswa dihapus' : 'Foto siswa diperbarui',
      description: `${params.studentName} · Siap tampil di Dashboard Wali.`,
    });
  }

  function mutabaahActor() {
    return {
      actorUid: user?.uid || '',
      actorName: profile?.displayName || 'Guru PAI',
      actorRole: profile?.role || 'guru',
    };
  }

  async function handleSaveReflection(params: {
    classRoom: ClassRoom;
    student: Student;
    weekStart: string;
    weekEnd: string;
    date: string;
    goodHabit: string;
    needsImprovement: string;
    nextWeekStep: string;
    source: MutabaahReflectionSource;
    status: MutabaahReflectionStatus;
    teacherNote: string;
  }) {
    if (!user || !profile) return;
    const res = await saveMutabaahReflection({
      schoolId,
      academicYearId,
      semester: activeYearObj?.activeSemester || selectedYear?.activeSemester || 'ganjil',
      ...params,
      actor: mutabaahActor(),
    });
    await logAudit(
      params.status === 'diperiksa' ? 'VERIFY_MUTABAAH_REFLECTION' : 'SAVE_MUTABAAH_REFLECTION',
      'mutabaahReflection',
      res.id,
      `Menyimpan refleksi mingguan ${params.student.fullName} (${params.weekStart} s.d. ${params.weekEnd}, status ${params.status}).`
    );
    await loadData();
    showToast({
      type: 'success',
      title:
        params.status === 'diperiksa' ? 'Refleksi diperiksa guru' : 'Refleksi mingguan tersimpan',
      description: params.student.fullName,
    });
  }

  async function handleSaveSkl(params: {
    semester: SemesterType;
    classRoom: ClassRoom;
    student: Student;
    recommendedCategory: MutabaahSklRecommendation;
    recommendationReason: string;
    finalCategory: MutabaahSklCategory;
    teacherRationale: string;
    evidenceSummary: string;
    monitoredCount: number;
    unmonitoredCount: number;
    homeMonitoredCount: number;
    schoolMonitoredCount: number;
    reflectionCount: number;
    verifiedReportCount: number;
    status: MutabaahSklStatus;
    changeReason: string;
  }) {
    if (!user || !profile) return;
    const res = await saveMutabaahSklAssessment({
      schoolId,
      academicYearId,
      ...params,
      actor: mutabaahActor(),
    });
    await logAudit(
      params.status === 'dikunci' ? 'LOCK_MUTABAAH_SKL' : 'SAVE_MUTABAAH_SKL',
      'mutabaahSklAssessment',
      res.id,
      `Menetapkan capaian SKL ${params.student.fullName} (${params.finalCategory}, status ${params.status}).`
    );
    await loadData();
    showToast({
      type: 'success',
      title:
        params.status === 'dikunci'
          ? 'Capaian SKL ditetapkan & dikunci'
          : 'Penetapan SKL tersimpan',
      description: `${params.student.fullName} — ${params.finalCategory}`,
    });
  }

  async function handleReopenSkl(params: {
    assessment: MutabaahSklAssessment;
    reason: string;
  }) {
    if (!user || !profile) return;
    await reopenMutabaahSklAssessment({
      schoolId,
      ...params,
      actor: mutabaahActor(),
    });
    await logAudit(
      'REOPEN_MUTABAAH_SKL',
      'mutabaahSklAssessment',
      params.assessment.id,
      `Admin membuka kembali penetapan SKL ${params.assessment.studentName}: ${params.reason}`
    );
    await loadData();
    showToast({
      type: 'info',
      title: 'Kunci capaian SKL dibuka',
      description: params.assessment.studentName,
    });
  }

  async function handleSaveFollowUp(params: {
    semester: SemesterType;
    existing?: MutabaahFollowUp;
    classRoom: ClassRoom;
    student: Student;
    indicatorId: string;
    indicatorLabel: string;
    needType: MutabaahFollowUpNeedType;
    finding: string;
    coachingPlan: string;
    involvedParties: string;
    targetDate: string;
    evaluationDate: string;
    outcome: string;
    status: MutabaahFollowUpStatus;
  }) {
    if (!user || !profile) return;
    const res = await saveMutabaahFollowUp({
      schoolId,
      academicYearId,
      ...params,
      actor: mutabaahActor(),
    });
    await logAudit(
      params.existing ? 'UPDATE_MUTABAAH_FOLLOW_UP' : 'CREATE_MUTABAAH_FOLLOW_UP',
      'mutabaahFollowUp',
      res.id,
      `Menyimpan rencana pendampingan ${params.student.fullName} (${params.status}).`
    );
    await loadData();
    showToast({
      type: 'success',
      title: params.existing ? 'Tindak lanjut diperbarui' : 'Tindak lanjut ditambahkan',
      description: params.student.fullName,
    });
  }

  async function handleCreatePortfolioItem(params: {
    semester: SemesterType;
    classRoom: ClassRoom;
    student: Student;
    indicatorId: string;
    indicatorLabel: string;
    date: string;
    evidenceType: MutabaahPortfolioEvidenceType;
    source: string;
    title: string;
    summary: string;
    evidenceUrl: string;
    verificationStatus: MutabaahPortfolioVerificationStatus;
  }) {
    if (!user || !profile) return;
    const res = await createMutabaahPortfolioItem({
      schoolId,
      academicYearId,
      ...params,
      actor: mutabaahActor(),
    });
    await logAudit(
      'CREATE_MUTABAAH_PORTFOLIO_ITEM',
      'mutabaahPortfolioItem',
      res.id,
      `Menambah bukti portofolio ${params.student.fullName}: ${params.title}`
    );
    await loadData();
    showToast({
      type: 'success',
      title: 'Bukti portofolio ditambahkan',
      description: params.title,
    });
  }

  async function handleUpdatePortfolioVerification(params: {
    item: MutabaahPortfolioItem;
    verificationStatus: MutabaahPortfolioVerificationStatus;
  }) {
    if (!user || !profile) return;
    await updateMutabaahPortfolioVerification({
      schoolId,
      ...params,
      actor: mutabaahActor(),
    });
    await logAudit(
      'VERIFY_MUTABAAH_PORTFOLIO_ITEM',
      'mutabaahPortfolioItem',
      params.item.id,
      `Memperbarui status bukti portofolio ${params.item.studentName} menjadi ${params.verificationStatus}.`
    );
    await loadData();
    showToast({
      type: 'success',
      title: 'Status bukti portofolio diperbarui',
      description: params.item.title,
    });
  }

  async function handleManualSync() {
    const res = await onSyncNow();
    if (res.synced > 0) {
      await loadData();
      showToast({
        type: 'success',
        title: 'Sinkronisasi selesai',
        description: `${res.synced} catatan berhasil tersimpan ke server.`,
      });
    } else if (res.conflicts > 0 || res.failed > 0) {
      showToast({
        type: 'warning',
        title: 'Perlu pemeriksaan antrean',
        description: `${res.failed} gagal, ${res.conflicts} konflik.`,
      });
    }
  }

  if (!selectedYear) {
    return (
      <div className="space-y-6">
        <header>
          <p className="text-xs font-medium text-slate-500">Mutaba&apos;ah Digital · SDN 3 Genteng Wetan</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Mutaba&apos;ah Digital PAI
          </h1>
        </header>
        <EmptyState
          icon={<BookCheck className="h-5 w-5" />}
          title="Belum ada tahun ajaran aktif"
          description="Pilih atau buat tahun ajaran terlebih dahulu pada menu Tahun Ajaran untuk mulai menggunakan Mutaba'ah Digital."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            TA {selectedYear.name} · Semester{' '}
            {selectedYear.activeSemester === 'ganjil' ? 'Ganjil' : 'Genap'} ·{' '}
            {school?.name || 'SDN 3 Genteng Wetan'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Mutaba&apos;ah Digital PAI
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pemantauan pembiasaan ibadah, Al-Qur&apos;an, doa, akhlak, sosial, dan lingkungan untuk Fase A, B, dan C.
          </p>
        </div>

        {pendingOfflineCount > 0 && (
          <button
            type="button"
            disabled={!isOnline || isSyncing}
            onClick={() => void handleManualSync()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60 self-start sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {pendingOfflineCount} antre lokal · Sinkronkan
          </button>
        )}
      </section>

      {/* 9-Tab Navigation matching requested structure */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-3 sm:px-5 overflow-x-auto">
          <div
            role="tablist"
            aria-label="Menu Mutaba'ah Digital"
            className="flex items-center gap-1 min-w-max"
          >
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.id)}
                  className={`relative inline-flex items-center gap-1.5 px-3 py-3.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                    active ? 'text-toska-700' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{t.label}</span>
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-t bg-toska-600" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 sm:p-6">
          {loading ? (
            <LoadingState message="Memuat data Mutaba'ah Digital..." />
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadData()} />
          ) : tab === 'dashboard' ? (
            <MutabaahDashboardTab
              stats={dashboardStats}
              homePriorities={homePriorities}
              classes={classes}
              phaseFilter={phaseFilter}
              classFilter={classFilter}
              pendingOfflineCount={pendingOfflineCount}
              onPhaseFilterChange={setPhaseFilter}
              onClassFilterChange={setClassFilter}
              onGoToIndicators={() => setTab('indicators')}
              onGoToDailyInput={() => setTab('daily-input')}
              onGoToSchoolHome={() => setTab('school-home')}
              onSeedStarters={canManageIndicators ? () => void handleSeedStarters() : undefined}
              seeding={seeding}
              totalIndicatorsInDb={indicators.length}
            />
          ) : tab === 'indicators' ? (
            <MutabaahIndicatorsTab
              indicators={indicators}
              canManage={canManageIndicators}
              seeding={seeding}
              onSeedStarters={handleSeedStarters}
              onCreate={handleCreateIndicator}
              onUpdate={handleUpdateIndicator}
            />
          ) : tab === 'daily-input' ? (
            <MutabaahDailyInputTab
              academicYearId={academicYearId}
              semester={activeYearObj?.activeSemester || selectedYear.activeSemester}
              classes={classes}
              students={students}
              indicators={indicators}
              records={records}
              syncItems={syncItems}
              isOnline={isOnline}
              canWrite={canWriteRecords}
              onSaveEntries={handleSaveEntries}
              onGoToIndicators={() => setTab('indicators')}
            />
          ) : tab === 'weekly-recap' ? (
            <MutabaahWeeklyRecapTab
              academicYears={academicYears}
              selectedYearId={academicYearId}
              onSelectYearId={setViewYearId}
              classes={classes}
              students={students}
              indicators={indicators}
              records={records}
              pendingOfflineCount={pendingOfflineCount}
              recordsTruncated={recordsTruncated}
              onOpenRecord={(rec) => setSelectedModalEntry({ record: rec })}
              onOpenHistoryForStudent={(studentId) => {
                setHistoryStudentFilter(studentId);
                setTab('history');
              }}
              onGoToDailyInput={() => setTab('daily-input')}
            />
          ) : tab === 'history' ? (
            <MutabaahHistoryTab
              key={historyStudentFilter}
              academicYearId={academicYearId}
              classes={classes}
              students={students}
              records={records}
              changeLogs={changeLogs}
              syncItems={syncItems}
              initialStudentFilter={historyStudentFilter}
              onSelectEntry={(entry: MutabaahHistoryEntry) =>
                setSelectedModalEntry({
                  record: entry.record,
                  queuedItem: entry.queuedItem,
                  isLocalOnly: entry.isLocalOnly,
                })
              }
            />
          ) : tab === 'school-home' ? (
            <MutabaahSchoolHomeTab
              key={schoolHomeJump.nonce}
              schoolName={school?.name || 'SDN 3 Genteng Wetan'}
              schoolNpsn={school?.npsn || '20525366'}
              academicYearId={academicYearId}
              semester={activeYearObj?.activeSemester || selectedYear.activeSemester}
              actorName={profile?.displayName || 'Guru PAI'}
              classes={classes}
              students={students}
              indicators={indicators}
              records={records}
              homeReports={homeReports}
              familyAccounts={familyAccounts}
              familyLinks={familyLinks}
              initialSubView={schoolHomeJump.subView}
              initialStudentId={schoolHomeJump.studentId}
              initialPrintFamilyId={schoolHomeJump.printFamilyId}
              isOnline={isOnline}
              canWrite={canWriteRecords}
              isAdmin={isAdminUser}
              onSavePrintedCard={handleSavePrintedCard}
              onBulkImportPrintedCards={handleBulkImportPrintedCards}
              onReviewReport={handleReviewHomeReport}
              onReopenReport={handleReopenHomeReport}
            />
          ) : tab === 'families' ? (
            <MutabaahFamiliesTab
              isAdmin={isAdminUser}
              isOnline={isOnline}
              classes={classes}
              students={students}
              indicators={indicators}
              records={records}
              homeReports={homeReports}
              familyAccounts={familyAccounts}
              familyLinks={familyLinks}
              familyLinkLogs={familyLinkLogs}
              onCreateAccount={handleCreateFamilyAccount}
              onLinkChild={handleLinkChild}
              onUnlinkChild={handleUnlinkChild}
              onTransferChild={handleTransferChild}
              onSetActiveState={handleSetFamilyActiveState}
              onRequestPinReset={handleRequestFamilyPinReset}
              onUpdateGoogleEmail={handleUpdateFamilyGoogleEmail}
              onUpdateStudentPhoto={handleUpdateStudentPhoto}
              onOpenPrintFamilyCards={(famId) => {
                setSchoolHomeJump({
                  subView: 'print-card',
                  printFamilyId: famId,
                  nonce: Date.now(),
                });
                setTab('school-home');
              }}
              onOpenStudentCardInput={(stu) => {
                setSchoolHomeJump({
                  subView: 'card-input',
                  studentId: stu.id,
                  nonce: Date.now(),
                });
                setTab('school-home');
              }}
            />
          ) : tab === 'reflection' ? (
            <MutabaahReflectionsTab
              academicYearId={academicYearId}
              semester={activeYearObj?.activeSemester || selectedYear.activeSemester}
              isHistoricalYear={isHistoricalYear}
              isAdmin={isAdminUser}
              canWrite={canWriteRecords}
              isOnline={isOnline}
              classes={classes}
              students={students}
              reflections={reflections}
              onSaveReflection={handleSaveReflection}
            />
          ) : tab === 'skl-analysis' ? (
            <MutabaahAnalysisTab
              academicYears={academicYears}
              selectedYearId={academicYearId}
              onSelectYearId={setViewYearId}
              defaultSemester={activeYearObj?.activeSemester || selectedYear.activeSemester}
              isHistoricalYear={isHistoricalYear}
              isAdmin={isAdminUser}
              canWrite={canWriteRecords}
              isOnline={isOnline}
              classes={classes}
              students={students}
              indicators={indicators}
              records={records}
              homeReports={homeReports}
              reflections={reflections}
              sklAssessments={sklAssessments}
              followUps={followUps}
              portfolioItems={portfolioItems}
              onSaveSkl={handleSaveSkl}
              onReopenSkl={handleReopenSkl}
              onSaveFollowUp={handleSaveFollowUp}
              onOpenStudentPortfolio={(sid) => {
                setPortfolioStudentId(sid);
                setTab('portfolio');
              }}
            />
          ) : tab === 'portfolio' ? (
            <MutabaahPortfolioTab
              schoolId={schoolId}
              academicYears={academicYears}
              currentAcademicYearId={academicYearId}
              defaultSemester={activeYearObj?.activeSemester || selectedYear.activeSemester}
              isHistoricalYear={isHistoricalYear}
              isAdmin={isAdminUser}
              canWrite={canWriteRecords}
              isOnline={isOnline}
              classes={classes}
              students={students}
              indicators={indicators}
              records={records}
              homeReports={homeReports}
              reflections={reflections}
              sklAssessments={sklAssessments}
              followUps={followUps}
              portfolioItems={portfolioItems}
              initialStudentId={portfolioStudentId}
              onCreatePortfolioItem={handleCreatePortfolioItem}
              onUpdateVerification={handleUpdatePortfolioVerification}
              onJumpToPrint={(sid, reportType) => {
                setReportJump({ type: reportType, studentId: sid, nonce: Date.now() });
                setTab('print-reports');
              }}
            />
          ) : (
            <MutabaahReportsTab
              key={reportJump.nonce}
              school={school}
              academicYear={activeYearObj || selectedYear}
              defaultSemester={activeYearObj?.activeSemester || selectedYear.activeSemester}
              classes={classes}
              students={students}
              indicators={indicators}
              records={records}
              homeReports={homeReports}
              reflections={reflections}
              sklAssessments={sklAssessments}
              followUps={followUps}
              portfolioItems={portfolioItems}
              initialReportType={reportJump.type}
              initialStudentId={reportJump.studentId}
            />
          )}
        </div>
      </section>

      <MutabaahRecordModal
        open={Boolean(selectedModalEntry)}
        record={selectedModalEntry?.record || null}
        queuedItem={selectedModalEntry?.queuedItem}
        isLocalOnly={selectedModalEntry?.isLocalOnly}
        academicYearId={academicYearId}
        classes={classes}
        students={students}
        indicators={indicators}
        allRecords={records}
        changeLogs={changeLogs}
        canWrite={canWriteRecords && isOnline}
        onClose={() => setSelectedModalEntry(null)}
        onOpenRecord={(rec) => setSelectedModalEntry({ record: rec })}
        onSaveCorrection={handleSaveCorrection}
        onSoftDelete={handleSoftDelete}
        onRestore={handleRestore}
      />
    </div>
  );
}
