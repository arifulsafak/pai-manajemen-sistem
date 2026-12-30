import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookMarked,
  FileBarChart2,
  FileSpreadsheet,
  GraduationCap,
  HeartHandshake,
  History,
  LayoutGrid,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews';
import { BOOTSTRAP_ADMIN_EMAIL, DEFAULT_SCHOOL_ID } from '../../utils/constants';
import { canEditGradebookRecords } from '../../utils/attitudeDisciplineUtils';
import { listClasses } from '../../repositories/classRepository';
import { listStudents } from '../../repositories/studentRepository';
import { listLearningObjectives } from '../../repositories/curriculumRepository';
import {
  listAssessments,
  listQuestionBank,
  listScoreHistory,
  listScores,
} from '../../repositories/assessmentRepository';
import {
  listAttitudeAssessmentLocks,
  listAttitudeDescriptions,
  listAttitudeIndicators,
  listAttitudeObservations,
} from '../../repositories/attitudeRepository';
import { listAttendanceSessions } from '../../repositories/attendanceRepository';
import {
  listTahfidzRecords,
  listTahfidzTargets,
} from '../../repositories/tahfidzRepository';
import {
  listDisciplineRecords,
  listGradeImportBatches,
  listHabituationRecords,
} from '../../repositories/gradeImportRepository';
import {
  listGradebookChangeLogs,
  listGradebookExemptions,
  listGradebookFinalReports,
  listGradebookWeightConfigs,
} from '../../repositories/finalReportRepository';
import { listDocumentArchives } from '../../repositories/documentRepository';
import { GradebookDashboardTab } from '../../features/gradebook/GradebookDashboardTab';
import { GradebookSummativeTab } from '../../features/gradebook/GradebookSummativeTab';
import { GradebookAttitudeDisciplineTab } from '../../features/gradebook/GradebookAttitudeDisciplineTab';
import { GradebookTahfidzHabituationTab } from '../../features/gradebook/GradebookTahfidzHabituationTab';
import { GradebookFinalReportTab } from '../../features/gradebook/GradebookFinalReportTab';
import { GradebookReportsTab } from '../../features/gradebook/GradebookReportsTab';
import {
  GradeImportWizardTab,
  type GradeImportWizardPreset,
} from '../../features/gradebook/GradeImportWizardTab';
import { GradebookManualTab } from '../../features/gradebook/GradebookManualTab';
import { GradeImportHistoryTab } from '../../features/gradebook/GradeImportHistoryTab';
import type {
  AppRoute,
  Assessment,
  AttitudeAssessmentLock,
  AttitudeDescription,
  AttitudeIndicator,
  AttitudeObservation,
  AttendanceSession,
  ClassRoom,
  DisciplineRecord,
  DocumentArchive,
  GradebookChangeLog,
  GradebookExemption,
  GradebookFinalReport,
  GradebookWeightConfig,
  GradeImportBatch,
  GradeImportCategory,
  HabituationRecord,
  LearningObjective,
  OfflineQueueItem,
  QuestionBankItem,
  Score,
  ScoreHistory,
  SemesterType,
  Student,
  TahfidzRecord,
  TahfidzTarget,
} from '../../types';

type GradebookTab =
  | 'dashboard'
  | 'summative'
  | 'attitude'
  | 'tahfidz'
  | 'final'
  | 'reports'
  | 'import'
  | 'manual'
  | 'history';

interface GradebookPageProps {
  onNavigate: (route: AppRoute) => void;
  syncItems?: OfflineQueueItem[];
  isSyncing?: boolean;
  onSyncNow?: () => Promise<{ synced: number; failed: number; conflicts: number }>;
}

export function GradebookPage({
  onNavigate,
  syncItems = [],
  isSyncing = false,
  onSyncNow,
}: GradebookPageProps) {
  const { user, profile, school } = useAuth();
  const { selectedYear } = useAcademicYears();
  const { isOnline } = useOnlineStatus();

  const schoolId = profile?.schoolId || DEFAULT_SCHOOL_ID;
  const academicYearId = selectedYear?.id || '';
  const academicYearName = selectedYear?.name || '';
  const canEdit = canEditGradebookRecords({
    email: user?.email,
    role: profile?.role,
    isActive: profile?.isActive,
    userSchoolId: profile?.schoolId,
    targetSchoolId: schoolId,
  });
  const isBootstrappedAdmin = Boolean(
    user?.email && user.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  );

  const [tab, setTab] = useState<GradebookTab>('dashboard');
  const [semester, setSemester] = useState<SemesterType>(
    selectedYear?.activeSemester || 'ganjil'
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [attitudeObservations, setAttitudeObservations] = useState<AttitudeObservation[]>([]);
  const [attendanceSessions, setAttendanceSessions] = useState<AttendanceSession[]>([]);
  const [tahfidzRecords, setTahfidzRecords] = useState<TahfidzRecord[]>([]);
  const [tahfidzTargets, setTahfidzTargets] = useState<TahfidzTarget[]>([]);
  const [batches, setBatches] = useState<GradeImportBatch[]>([]);
  const [disciplineRecords, setDisciplineRecords] = useState<DisciplineRecord[]>([]);
  const [habituationRecords, setHabituationRecords] = useState<HabituationRecord[]>([]);
  const [learningObjectives, setLearningObjectives] = useState<LearningObjective[]>([]);
  const [attitudeIndicators, setAttitudeIndicators] = useState<AttitudeIndicator[]>([]);
  const [attitudeLocks, setAttitudeLocks] = useState<AttitudeAssessmentLock[]>([]);
  const [attitudeDescriptions, setAttitudeDescriptions] = useState<AttitudeDescription[]>([]);
  const [scoreHistory, setScoreHistory] = useState<ScoreHistory[]>([]);
  const [questions, setQuestions] = useState<QuestionBankItem[]>([]);
  const [weightConfigs, setWeightConfigs] = useState<GradebookWeightConfig[]>([]);
  const [exemptions, setExemptions] = useState<GradebookExemption[]>([]);
  const [finalReports, setFinalReports] = useState<GradebookFinalReport[]>([]);
  const [changeLogs, setChangeLogs] = useState<GradebookChangeLog[]>([]);
  const [documentArchives, setDocumentArchives] = useState<DocumentArchive[]>([]);
  const [importPreset, setImportPreset] = useState<GradeImportWizardPreset | null>(null);

  useEffect(() => {
    if (selectedYear?.activeSemester) {
      setSemester(selectedYear.activeSemester);
    }
  }, [selectedYear?.id, selectedYear?.activeSemester]);

  const loadData = useCallback(async () => {
    if (!academicYearId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [
        clsList,
        stuList,
        asmList,
        scrList,
        attObsList,
        sesList,
        thfList,
        batchList,
        dscList,
        habList,
        tpList,
        histList,
        qList,
        attIndList,
        attLockList,
        attDescList,
        thfTargetList,
        weightCfgList,
        exemptionList,
        finalRepList,
        changeLogList,
        docArchiveList,
      ] = await Promise.all([
        listClasses(schoolId),
        listStudents(schoolId),
        listAssessments(schoolId, academicYearId),
        listScores(schoolId, academicYearId),
        listAttitudeObservations(schoolId, academicYearId),
        listAttendanceSessions(schoolId, academicYearId),
        listTahfidzRecords(schoolId, academicYearId),
        listGradeImportBatches(schoolId, academicYearId),
        listDisciplineRecords(schoolId, academicYearId),
        listHabituationRecords(schoolId, academicYearId),
        listLearningObjectives(schoolId, academicYearId),
        listScoreHistory(schoolId, academicYearId),
        listQuestionBank(schoolId, academicYearId),
        listAttitudeIndicators(schoolId, academicYearId),
        listAttitudeAssessmentLocks(schoolId, academicYearId),
        listAttitudeDescriptions(schoolId, academicYearId),
        listTahfidzTargets(schoolId, academicYearId),
        listGradebookWeightConfigs(schoolId, academicYearId),
        listGradebookExemptions(schoolId, academicYearId),
        listGradebookFinalReports(schoolId, academicYearId),
        listGradebookChangeLogs(schoolId, academicYearId),
        listDocumentArchives(schoolId, academicYearId),
      ]);
      setClasses(clsList);
      setStudents(stuList);
      setAssessments(asmList);
      setScores(scrList);
      setAttitudeObservations(attObsList);
      setAttendanceSessions(sesList);
      setTahfidzRecords(thfList);
      setTahfidzTargets(thfTargetList);
      setBatches(batchList);
      setDisciplineRecords(dscList);
      setHabituationRecords(habList);
      setLearningObjectives(tpList);
      setScoreHistory(histList);
      setQuestions(qList);
      setAttitudeIndicators(attIndList);
      setAttitudeLocks(attLockList);
      setAttitudeDescriptions(attDescList);
      setWeightConfigs(weightCfgList);
      setExemptions(exemptionList);
      setFinalReports(finalRepList);
      setChangeLogs(changeLogList);
      setDocumentArchives(docArchiveList);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat data Gradebook & Pusat Impor.'
      );
    } finally {
      setLoading(false);
    }
  }, [schoolId, academicYearId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!selectedYear) {
    return (
      <EmptyState
        title="Tahun pelajaran belum dipilih"
        description="Pilih atau tambahkan tahun pelajaran aktif terlebih dahulu untuk membuka PAI Integrated Gradebook."
        actionLabel="Buka Tahun Ajaran"
        onAction={() => onNavigate('academic-years')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            PAI Integrated Gradebook
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Tahap 1–6 Lengkap: Impor · Sumatif · Sikap &amp; Disiplin · Tahfidz · Nilai Akhir ·
            Laporan &amp; Arsip · TA {selectedYear.name}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat Ulang
        </button>
      </div>

      {/* Tabs */}
      <div className="print:hidden flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'dashboard', label: 'Dashboard Kelengkapan', Icon: LayoutGrid },
            { id: 'summative', label: 'Penilaian Sumatif', Icon: GraduationCap },
            { id: 'attitude', label: 'Sikap & Kedisiplinan', Icon: HeartHandshake },
            { id: 'tahfidz', label: 'Tahfidz & Pembiasaan', Icon: BookMarked },
            { id: 'final', label: 'Nilai Akhir & Rapor', Icon: Award },
            { id: 'reports', label: 'Laporan, Ekspor & Arsip', Icon: FileBarChart2 },
            { id: 'import', label: 'Impor Nilai (Excel/CSV)', Icon: FileSpreadsheet },
            { id: 'manual', label: 'Input Disiplin & Pembiasaan', Icon: PlusCircle },
            { id: 'history', label: `Riwayat Impor (${batches.length})`, Icon: History },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-toska-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <LoadingState message="Memuat data Gradebook dan kelengkapan lintas modul..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : (
        <>
          {tab === 'dashboard' && (
            <GradebookDashboardTab
              classes={classes}
              students={students}
              assessments={assessments}
              scores={scores}
              attitudeObservations={attitudeObservations}
              attendanceSessions={attendanceSessions}
              tahfidzRecords={tahfidzRecords}
              disciplineRecords={disciplineRecords}
              habituationRecords={habituationRecords}
              batches={batches}
              semester={semester}
              onSemesterChange={setSemester}
              onStartImport={() => {
                setImportPreset(null);
                setTab('import');
              }}
              onOpenSummative={() => setTab('summative')}
              onOpenHistory={() => setTab('history')}
              onNavigate={onNavigate}
            />
          )}

          {tab === 'summative' && (
            <GradebookSummativeTab
              schoolId={schoolId}
              academicYearId={academicYearId}
              academicYearName={academicYearName}
              semester={semester}
              onSemesterChange={setSemester}
              classes={classes}
              students={students}
              assessments={assessments}
              scores={scores}
              scoreHistory={scoreHistory}
              learningObjectives={learningObjectives}
              questions={questions}
              actorUid={user?.uid || ''}
              actorName={profile?.displayName || user?.displayName || 'Guru PAI'}
              canEdit={canEdit}
              isOnline={isOnline}
              onRefresh={loadData}
              onOpenImportPreset={(preset: {
                category: GradeImportCategory;
                classId: string;
                semester: SemesterType;
                assessmentId?: string;
              }) => {
                setImportPreset({ ...preset, token: Date.now() });
                setTab('import');
              }}
            />
          )}

          {tab === 'attitude' && (
            <GradebookAttitudeDisciplineTab
              schoolId={schoolId}
              academicYearId={academicYearId}
              academicYearName={academicYearName}
              semester={semester}
              onSemesterChange={setSemester}
              classes={classes}
              students={students}
              attitudeIndicators={attitudeIndicators}
              attitudeObservations={attitudeObservations}
              attitudeLocks={attitudeLocks}
              attitudeDescriptions={attitudeDescriptions}
              attendanceSessions={attendanceSessions}
              disciplineRecords={disciplineRecords}
              actorUid={user?.uid || ''}
              actorName={profile?.displayName || user?.displayName || 'Guru PAI'}
              canEdit={canEdit}
              isOnline={isOnline}
              onRefresh={loadData}
              onNavigate={onNavigate}
            />
          )}

          {tab === 'tahfidz' && (
            <GradebookTahfidzHabituationTab
              schoolId={schoolId}
              academicYearId={academicYearId}
              academicYearName={academicYearName}
              semester={semester}
              onSemesterChange={setSemester}
              classes={classes}
              students={students}
              tahfidzTargets={tahfidzTargets}
              tahfidzRecords={tahfidzRecords}
              habituationRecords={habituationRecords}
              syncItems={syncItems}
              isSyncing={isSyncing}
              onSyncNow={onSyncNow}
              actorUid={user?.uid || ''}
              canEdit={canEdit}
              isOnline={isOnline}
              onRefresh={loadData}
              onOpenImportPreset={(preset: {
                category: GradeImportCategory;
                classId: string;
                semester: SemesterType;
              }) => {
                setImportPreset({ ...preset, token: Date.now() });
                setTab('import');
              }}
              onNavigate={onNavigate}
            />
          )}

          {tab === 'final' && (
            <GradebookFinalReportTab
              schoolId={schoolId}
              academicYearId={academicYearId}
              academicYearName={academicYearName}
              semester={semester}
              classes={classes}
              students={students}
              assessments={assessments}
              scores={scores}
              attitudeObservations={attitudeObservations}
              attendanceSessions={attendanceSessions}
              disciplineRecords={disciplineRecords}
              tahfidzRecords={tahfidzRecords}
              tahfidzTargets={tahfidzTargets}
              habituationRecords={habituationRecords}
              syncItems={syncItems}
              weightConfigs={weightConfigs}
              exemptions={exemptions}
              finalReports={finalReports}
              changeLogs={changeLogs}
              canEdit={canEdit}
              isBootstrappedAdmin={isBootstrappedAdmin}
              isOnline={isOnline}
              actorUid={user?.uid || ''}
              actorName={profile?.displayName || user?.displayName || 'Guru PAI'}
              actorRole={profile?.role || 'guru'}
              onRefresh={loadData}
            />
          )}

          {tab === 'reports' && (
            <GradebookReportsTab
              school={school}
              schoolId={schoolId}
              academicYearId={academicYearId}
              academicYearName={academicYearName}
              semester={semester}
              onSemesterChange={setSemester}
              classes={classes}
              students={students}
              assessments={assessments}
              scores={scores}
              attitudeObservations={attitudeObservations}
              attendanceSessions={attendanceSessions}
              disciplineRecords={disciplineRecords}
              tahfidzRecords={tahfidzRecords}
              tahfidzTargets={tahfidzTargets}
              habituationRecords={habituationRecords}
              syncItems={syncItems}
              weightConfigs={weightConfigs}
              exemptions={exemptions}
              finalReports={finalReports}
              documentArchives={documentArchives}
              canEdit={canEdit}
              isBootstrappedAdmin={isBootstrappedAdmin}
              isOnline={isOnline}
              actorUid={user?.uid || ''}
              actorName={profile?.displayName || user?.displayName || 'Guru PAI'}
              actorRole={profile?.role || 'guru'}
              onRefresh={loadData}
            />
          )}

          {tab === 'import' && (
            <GradeImportWizardTab
              key={importPreset ? `preset-${importPreset.token}` : 'default-import'}
              schoolId={schoolId}
              academicYearId={academicYearId}
              academicYearName={academicYearName}
              semester={semester}
              classes={classes}
              students={students}
              assessments={assessments}
              scores={scores}
              attitudeObservations={attitudeObservations}
              tahfidzRecords={tahfidzRecords}
              disciplineRecords={disciplineRecords}
              habituationRecords={habituationRecords}
              learningObjectives={learningObjectives}
              actorUid={user?.uid || ''}
              actorName={profile?.displayName || user?.displayName || 'Guru PAI'}
              actorRole={profile?.role || 'guru'}
              canEdit={canEdit}
              isOnline={isOnline}
              initialPreset={importPreset}
              onImportComplete={loadData}
              onOpenHistory={() => setTab('history')}
            />
          )}

          {tab === 'manual' && (
            <GradebookManualTab
              schoolId={schoolId}
              academicYearId={academicYearId}
              semester={semester}
              classes={classes}
              students={students}
              disciplineRecords={disciplineRecords}
              habituationRecords={habituationRecords}
              actorUid={user?.uid || ''}
              canEdit={canEdit}
              isOnline={isOnline}
              onRefresh={loadData}
              onNavigate={onNavigate}
            />
          )}

          {tab === 'history' && (
            <GradeImportHistoryTab
              schoolId={schoolId}
              batches={batches}
              actorUid={user?.uid || ''}
              canEdit={canEdit}
              isOnline={isOnline}
              onRefresh={loadData}
            />
          )}
        </>
      )}
    </div>
  );
}
