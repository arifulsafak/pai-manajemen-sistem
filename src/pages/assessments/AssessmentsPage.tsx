import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  History,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useToast } from '../../context/ToastContext';
import { listClasses } from '../../repositories/classRepository';
import { listStudents } from '../../repositories/studentRepository';
import { listLearningObjectives } from '../../repositories/curriculumRepository';
import {
  createAssessment,
  createQuestionBankItem,
  deleteAssessment,
  deleteQuestionBankItem,
  listAssessments,
  listQuestionBank,
  listScoreHistory,
  listScores,
  saveBulkScores,
  updateAssessment,
  updateQuestionBankItem,
} from '../../repositories/assessmentRepository';
import { recordAuditLog } from '../../repositories/auditLogRepository';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import { Modal } from '../../components/Modal';
import { QuestionBankModal } from '../../features/assessments/QuestionBankModal';
import { AssessmentModal } from '../../features/assessments/AssessmentModal';
import { BulkScoreModal } from '../../features/assessments/BulkScoreModal';
import { ScoreHistoryModal } from '../../features/assessments/ScoreHistoryModal';
import {
  ASSESSMENT_TYPE_LABELS,
  BOOTSTRAP_ADMIN_EMAIL,
  COGNITIVE_LEVEL_LABELS,
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  ROMAN_GRADE,
} from '../../utils/constants';
import {
  exportAssessmentScoresToExcel,
  exportQuestionBankToExcel,
} from '../../utils/assessmentExcel';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type {
  Assessment,
  AssessmentFormInput,
  AssessmentType,
  BulkScoreEntry,
  ClassRoom,
  LearningObjective,
  QuestionBankFormInput,
  QuestionBankItem,
  Score,
  ScoreHistory,
  SemesterType,
  Student,
} from '../../types';

type AssessmentTab = 'asesmen' | 'bank-soal' | 'riwayat';

const CHANGE_TYPE_LABELS: Record<ScoreHistory['changeType'], string> = {
  input: 'Input Awal',
  koreksi: 'Koreksi',
  remedial: 'Remedial',
  pengayaan: 'Pengayaan',
};

export function AssessmentsPage() {
  const { user, profile, school } = useAuth();
  const { selectedYear } = useAcademicYears();
  const { showToast } = useToast();

  const schoolId = profile?.schoolId || school?.schoolId || '';
  const academicYearId = selectedYear?.id || '';
  const canEditAcademic =
    user?.email === BOOTSTRAP_ADMIN_EMAIL || profile?.role === 'guru';

  const [tab, setTab] = useState<AssessmentTab>('asesmen');
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [questions, setQuestions] = useState<QuestionBankItem[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [history, setHistory] = useState<ScoreHistory[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [tps, setTps] = useState<LearningObjective[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [semesterFilter, setSemesterFilter] = useState<'all' | SemesterType>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | AssessmentType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);

  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuestionBankItem | null>(null);

  const [scoreModalAssessment, setScoreModalAssessment] = useState<Assessment | null>(null);
  const [historyModalAssessment, setHistoryModalAssessment] = useState<Assessment | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'assessment' | 'question';
    id: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!schoolId || !academicYearId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [aList, qList, scList, hList, cList, sList, tpList] = await Promise.all([
        listAssessments(schoolId, academicYearId),
        listQuestionBank(schoolId, academicYearId),
        listScores(schoolId, academicYearId),
        listScoreHistory(schoolId, academicYearId),
        listClasses(schoolId),
        listStudents(schoolId),
        listLearningObjectives(schoolId, academicYearId),
      ]);
      setAssessments(aList);
      setQuestions(qList);
      setScores(scList);
      setHistory(hList);
      setClasses(cList.sort((a, b) => a.grade - b.grade));
      setStudents(sList);
      setTps(tpList);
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
  const assessmentMap = useMemo(
    () => new Map(assessments.map((a) => [a.id, a])),
    [assessments]
  );

  const scoresByAssessment = useMemo(() => {
    const map = new Map<string, Score[]>();
    for (const s of scores) {
      const arr = map.get(s.assessmentId) || [];
      arr.push(s);
      map.set(s.assessmentId, arr);
    }
    return map;
  }, [scores]);

  const filteredAssessments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assessments.filter((a) => {
      if (semesterFilter !== 'all' && a.semester !== semesterFilter) return false;
      if (classFilter !== 'all' && a.classId !== classFilter) return false;
      if (typeFilter !== 'all' && a.type !== typeFilter) return false;
      if (q) {
        const tpCode = tpMap.get(a.learningObjectiveId)?.code || '';
        const text = `${a.title} ${a.className} ${tpCode} ${ASSESSMENT_TYPE_LABELS[a.type]}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [assessments, semesterFilter, classFilter, typeFilter, searchQuery, tpMap]);

  const filteredQuestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return questions.filter((item) => {
      if (semesterFilter !== 'all' && item.semester !== semesterFilter) return false;
      if (q) {
        const tpCode = tpMap.get(item.learningObjectiveId)?.code || '';
        const text = `${item.indicator} ${item.prompt} ${item.element} ${tpCode}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [questions, semesterFilter, searchQuery, tpMap]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((h) => {
      if (!q) return true;
      const aTitle = assessmentMap.get(h.assessmentId)?.title || '';
      return `${h.studentName} ${h.reason} ${h.actorName} ${aTitle}`.toLowerCase().includes(q);
    });
  }, [history, searchQuery, assessmentMap]);

  const remedialCount = useMemo(
    () => scores.filter((s) => s.status === 'belum_tuntas').length,
    [scores]
  );

  async function handleSaveAssessment(
    input: AssessmentFormInput,
    classRoom: ClassRoom
  ) {
    if (!user || !profile || !schoolId || !academicYearId) return;
    if (editingAssessment) {
      await updateAssessment(schoolId, editingAssessment.id, user.uid, input, classRoom);
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'UPDATE_ASSESSMENT',
        entityType: 'assessment',
        entityId: editingAssessment.id,
        summary: `Memperbarui asesmen ${input.title} (${classRoom.name})`,
      });
      showToast({ type: 'success', title: 'Asesmen diperbarui', description: input.title });
    } else {
      const created = await createAssessment(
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
        action: 'CREATE_ASSESSMENT',
        entityType: 'assessment',
        entityId: created.id,
        summary: `Membuat asesmen ${input.title} (${classRoom.name}, KKTP ${input.kktpScore})`,
      });
      showToast({ type: 'success', title: 'Asesmen ditambahkan', description: input.title });
    }
    await loadData();
  }

  async function handleSaveQuestion(
    input: QuestionBankFormInput,
    linkedTp: LearningObjective
  ) {
    if (!user || !profile || !schoolId || !academicYearId) return;
    if (editingQuestion) {
      await updateQuestionBankItem(schoolId, editingQuestion.id, user.uid, input, linkedTp);
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'UPDATE_QUESTION',
        entityType: 'questionBank',
        entityId: editingQuestion.id,
        summary: `Memperbarui soal kisi-kisi TP ${linkedTp.code}`,
      });
      showToast({ type: 'success', title: 'Soal diperbarui' });
    } else {
      const created = await createQuestionBankItem(
        schoolId,
        academicYearId,
        user.uid,
        input,
        linkedTp
      );
      await recordAuditLog({
        schoolId,
        academicYearId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'CREATE_QUESTION',
        entityType: 'questionBank',
        entityId: created.id,
        summary: `Menambah soal kisi-kisi TP ${linkedTp.code} (${input.cognitiveLevel})`,
      });
      showToast({ type: 'success', title: 'Soal ditambahkan ke Bank Soal' });
    }
    await loadData();
  }

  async function handleSaveBulkScores(
    assessment: Assessment,
    entries: BulkScoreEntry[]
  ) {
    if (!user || !profile || !schoolId || !academicYearId) return;
    const existing = scoresByAssessment.get(assessment.id) || [];
    const result = await saveBulkScores(
      schoolId,
      academicYearId,
      assessment,
      entries,
      existing,
      user.uid,
      profile.displayName
    );
    await recordAuditLog({
      schoolId,
      academicYearId,
      actorUid: user.uid,
      actorName: profile.displayName,
      actorRole: profile.role,
      action: 'BULK_SAVE_SCORES',
      entityType: 'assessment',
      entityId: assessment.id,
      summary: `Input nilai ${assessment.title}: ${result.createdCount} baru, ${result.updatedCount} diubah, ${result.skippedCount} tetap.`,
    });
    showToast({
      type: 'success',
      title: 'Nilai tersimpan',
      description: `${result.createdCount} baru · ${result.updatedCount} diperbarui · ${result.skippedCount} tanpa perubahan`,
    });
    await loadData();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !user || !profile || !schoolId || !academicYearId) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'assessment') {
        await deleteAssessment(schoolId, deleteTarget.id);
        await recordAuditLog({
          schoolId,
          academicYearId,
          actorUid: user.uid,
          actorName: profile.displayName,
          actorRole: profile.role,
          action: 'DELETE_ASSESSMENT',
          entityType: 'assessment',
          entityId: deleteTarget.id,
          summary: `Menghapus asesmen: ${deleteTarget.label}`,
        });
      } else {
        await deleteQuestionBankItem(schoolId, deleteTarget.id);
        await recordAuditLog({
          schoolId,
          academicYearId,
          actorUid: user.uid,
          actorName: profile.displayName,
          actorRole: profile.role,
          action: 'DELETE_QUESTION',
          entityType: 'questionBank',
          entityId: deleteTarget.id,
          summary: `Menghapus butir bank soal: ${deleteTarget.label}`,
        });
      }
      showToast({ type: 'info', title: 'Data dihapus', description: deleteTarget.label });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus',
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
        description="Pilih atau tambahkan tahun ajaran terlebih dahulu untuk mengelola asesmen dan bank soal."
      />
    );
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Tahap 6 · Penilaian & Evaluasi PAI · TA {selectedYear.name}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Asesmen, Bank Soal & Nilai
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola asesmen diagnostik, formatif, sumatif, praktik, proyek, observasi, portofolio, rubrik, bank soal kisi-kisi, KKTP, dan riwayat nilai.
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
          {tab === 'bank-soal' && (
            <button
              type="button"
              disabled={filteredQuestions.length === 0}
              onClick={() =>
                exportQuestionBankToExcel(filteredQuestions, tps, selectedYear.name)
              }
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Ekspor Soal
            </button>
          )}
          {canEditAcademic && tab === 'asesmen' && (
            <button
              type="button"
              onClick={() => {
                setEditingAssessment(null);
                setAssessmentModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700"
            >
              <Plus className="h-4 w-4" />
              Buat Asesmen
            </button>
          )}
          {canEditAcademic && tab === 'bank-soal' && (
            <button
              type="button"
              onClick={() => {
                setEditingQuestion(null);
                setQuestionModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700"
            >
              <Plus className="h-4 w-4" />
              Tambah Soal
            </button>
          )}
        </div>
      </section>

      {!canEditAcademic && (
        <div
          role="note"
          className="print:hidden rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          Mode baca saja: akun admin sekunder tidak otomatis dapat mengubah nilai akademik, asesmen, atau bank soal guru.
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Total Asesmen</p>
            <ClipboardCheck className="h-4 w-4 text-toska-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {assessments.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Semua jenis penilaian</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Bank Soal & Kisi-Kisi</p>
            <BookOpen className="h-4 w-4 text-[#2563eb]" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {questions.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Butir soal tertaut TP</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Nilai Tersimpan</p>
            <FileSpreadsheet className="h-4 w-4 text-toska-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {scores.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">{remedialCount} perlu remedial</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Audit Perubahan Nilai</p>
            <History className="h-4 w-4 text-[#d97706]" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {history.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Catatan permanen</p>
        </div>
      </section>

      {/* Tabs */}
      <div className="print:hidden border-b border-slate-200 flex gap-6 overflow-x-auto">
        {[
          { id: 'asesmen' as const, label: 'Asesmen & Input Nilai' },
          { id: 'bank-soal' as const, label: 'Bank Soal & Kisi-Kisi' },
          { id: 'riwayat' as const, label: 'Riwayat Perubahan Nilai' },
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
      <section className="print:hidden rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              tab === 'asesmen'
                ? 'Cari judul asesmen, kelas, atau kode TP...'
                : tab === 'bank-soal'
                  ? 'Cari indikator, rumusan soal, elemen, atau kode TP...'
                  : 'Cari nama siswa, asesmen, atau alasan perubahan...'
            }
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:border-toska-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
        </div>
        {tab !== 'riwayat' && (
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
        )}
        {tab === 'asesmen' && (
          <>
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
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | AssessmentType)}
              aria-label="Filter jenis asesmen"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Semua Jenis</option>
              {Object.entries(ASSESSMENT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </>
        )}
      </section>

      {/* Content */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-6">
            <TableSkeleton rows={4} />
          </div>
        ) : error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={() => void loadData()} />
          </div>
        ) : tab === 'asesmen' ? (
          filteredAssessments.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Belum ada asesmen"
                description="Buat asesmen pertama lengkap dengan KKTP, bobot nilai, rubrik kriteria, dan tautan bank soal."
                actionLabel={canEditAcademic ? 'Buat Asesmen' : undefined}
                onAction={
                  canEditAcademic
                    ? () => {
                        setEditingAssessment(null);
                        setAssessmentModalOpen(true);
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
                    <th className="px-4 py-3">Asesmen & TP</th>
                    <th className="px-4 py-3 whitespace-nowrap">Jenis</th>
                    <th className="px-4 py-3 whitespace-nowrap">Kelas / Tanggal</th>
                    <th className="px-4 py-3 whitespace-nowrap">KKTP / Bobot</th>
                    <th className="px-4 py-3 whitespace-nowrap">Rubrik / Soal</th>
                    <th className="px-4 py-3 whitespace-nowrap">Nilai Masuk</th>
                    <th className="px-4 py-3 text-right print:hidden">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAssessments.map((a) => {
                    const tp = tpMap.get(a.learningObjectiveId);
                    const scList = scoresByAssessment.get(a.id) || [];
                    const rem = scList.filter((s) => s.status === 'belum_tuntas').length;
                    return (
                      <tr key={a.id} className="align-top hover:bg-slate-50/70">
                        <td className="px-4 py-3.5 min-w-[200px]">
                          <p className="font-semibold text-slate-900">{a.title}</p>
                          <p className="mt-0.5 text-xs text-toska-700 font-medium">
                            {tp ? `${tp.code} · ${tp.element}` : 'TP tidak ditemukan'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-xs font-medium text-slate-700">
                          {ASSESSMENT_TYPE_LABELS[a.type]}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <p className="font-medium text-slate-900">{a.className}</p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {formatIndonesianDate(a.date)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-xs font-mono tabular-nums text-slate-700">
                          KKTP {a.kktpScore}/{a.maxScore}
                          <span className="block text-slate-500">Bobot {a.weight}</span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-600 tabular-nums">
                          {a.rubricCriteria?.length || 0} kriteria
                          <span className="block">{a.questionIds?.length || 0} butir soal</span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-xs tabular-nums">
                          <p className="font-semibold text-slate-900">{scList.length} siswa</p>
                          {rem > 0 && (
                            <p className="text-[#c44536]">{rem} perlu remedial</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap print:hidden">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setScoreModalAssessment(a)}
                              className="rounded-lg bg-toska-50 px-2.5 py-1.5 text-xs font-semibold text-toska-700 hover:bg-toska-100"
                            >
                              {canEditAcademic ? 'Input Nilai' : 'Lihat Nilai'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setHistoryModalAssessment(a)}
                              title="Riwayat perubahan nilai"
                              aria-label={`Riwayat nilai ${a.title}`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                            >
                              <History className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={scList.length === 0}
                              onClick={() =>
                                exportAssessmentScoresToExcel(a, scList, selectedYear.name)
                              }
                              title="Ekspor Excel nilai asesmen"
                              aria-label={`Ekspor nilai ${a.title}`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40"
                            >
                              <Download className="h-4 w-4" />
                            </button>
                            {canEditAcademic && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingAssessment(a);
                                    setAssessmentModalOpen(true);
                                  }}
                                  aria-label={`Edit asesmen ${a.title}`}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-toska-50 hover:text-toska-700"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({
                                      type: 'assessment',
                                      id: a.id,
                                      label: a.title,
                                    })
                                  }
                                  aria-label={`Hapus asesmen ${a.title}`}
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
          )
        ) : tab === 'bank-soal' ? (
          filteredQuestions.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Bank soal masih kosong"
                description="Tambahkan butir soal lengkap dengan indikator kisi-kisi, level kognitif C1–C6, bentuk soal, dan kunci jawaban."
                actionLabel={canEditAcademic ? 'Tambah Soal' : undefined}
                onAction={
                  canEditAcademic
                    ? () => {
                        setEditingQuestion(null);
                        setQuestionModalOpen(true);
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
                    <th className="px-4 py-3 whitespace-nowrap">Kelas / TP</th>
                    <th className="px-4 py-3 whitespace-nowrap">Bentuk / Kognitif</th>
                    <th className="px-4 py-3">Indikator (Kisi-Kisi)</th>
                    <th className="px-4 py-3">Rumusan Soal</th>
                    <th className="px-4 py-3 whitespace-nowrap">Skor</th>
                    {canEditAcademic && (
                      <th className="px-4 py-3 text-right print:hidden">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredQuestions.map((q) => {
                    const tp = tpMap.get(q.learningObjectiveId);
                    return (
                      <tr key={q.id} className="align-top hover:bg-slate-50/70">
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <p className="font-semibold text-slate-900">
                            Kelas {ROMAN_GRADE[q.grade] || q.grade} · Fase {q.phase}
                          </p>
                          <p className="text-xs text-toska-700 font-medium">
                            {tp?.code || '-'} · {q.element}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-700">
                          <p className="font-semibold">{QUESTION_TYPE_LABELS[q.questionType]}</p>
                          <p className="text-slate-500">
                            {COGNITIVE_LEVEL_LABELS[q.cognitiveLevel]} · {DIFFICULTY_LABELS[q.difficulty]}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-700 max-w-[260px]">
                          {q.indicator}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 max-w-[300px]">
                          <p className="line-clamp-3">{q.prompt}</p>
                          {q.answerKey && (
                            <p className="mt-1 text-[11px] text-slate-500">
                              Kunci: <span className="font-medium text-slate-700">{q.answerKey}</span>
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs font-semibold tabular-nums text-slate-900">
                          {q.maxScore}
                        </td>
                        {canEditAcademic && (
                          <td className="px-4 py-3.5 text-right whitespace-nowrap print:hidden">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingQuestion(q);
                                  setQuestionModalOpen(true);
                                }}
                                aria-label="Edit butir soal"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-toska-50 hover:text-toska-700"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: 'question',
                                    id: q.id,
                                    label: q.indicator,
                                  })
                                }
                                aria-label="Hapus butir soal"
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
          )
        ) : filteredHistory.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Belum ada riwayat perubahan nilai"
              description="Setiap input, koreksi, remedial, atau pengayaan nilai akan tercatat secara permanen di sini."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Tanggal</th>
                  <th className="px-4 py-3">Siswa & Asesmen</th>
                  <th className="px-4 py-3 whitespace-nowrap">Jenis</th>
                  <th className="px-4 py-3 whitespace-nowrap">Perubahan Skor</th>
                  <th className="px-4 py-3">Alasan & Aktor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.map((h) => {
                  const asm = assessmentMap.get(h.assessmentId);
                  return (
                    <tr key={h.id} className="align-top text-xs">
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-600">
                        {formatIndonesianDate(h.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{h.studentName}</p>
                        <p className="text-slate-500">{asm?.title || h.assessmentId}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-700">
                        {CHANGE_TYPE_LABELS[h.changeType]}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono tabular-nums">
                        {h.previousScore < 0 ? 'Baru' : h.previousScore} →{' '}
                        <strong className="text-toska-700">{h.newScore}</strong>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <p>{h.reason || '-'}</p>
                        <p className="text-[11px] text-slate-400">Oleh {h.actorName}</p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <QuestionBankModal
        open={questionModalOpen}
        editing={editingQuestion}
        tps={tps}
        onClose={() => setQuestionModalOpen(false)}
        onSubmit={handleSaveQuestion}
      />

      <AssessmentModal
        open={assessmentModalOpen}
        editing={editingAssessment}
        defaultSemester={selectedYear.activeSemester}
        classes={classes}
        tps={tps}
        questions={questions}
        onClose={() => setAssessmentModalOpen(false)}
        onSubmit={handleSaveAssessment}
      />

      <BulkScoreModal
        open={Boolean(scoreModalAssessment)}
        assessment={scoreModalAssessment}
        students={students}
        existingScores={
          scoreModalAssessment
            ? scoresByAssessment.get(scoreModalAssessment.id) || []
            : []
        }
        readOnly={!canEditAcademic}
        onClose={() => setScoreModalAssessment(null)}
        onSave={handleSaveBulkScores}
      />

      <ScoreHistoryModal
        open={Boolean(historyModalAssessment)}
        title={historyModalAssessment?.title || ''}
        history={
          historyModalAssessment
            ? history.filter((h) => h.assessmentId === historyModalAssessment.id)
            : []
        }
        onClose={() => setHistoryModalAssessment(null)}
      />

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Konfirmasi Hapus"
        description={
          deleteTarget?.type === 'assessment'
            ? 'Menghapus asesmen tidak menghapus riwayat nilai yang sudah pernah tercatat.'
            : 'Butir soal ini akan dihapus dari Bank Soal.'
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            Apakah Anda yakin ingin menghapus{' '}
            <span className="font-semibold">{deleteTarget?.label}</span>?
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
              {deleting ? 'Menghapus...' : 'Hapus'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
