import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ClipboardEdit,
  Download,
  FileSpreadsheet,
  History,
  Info,
  Pencil,
  Plus,
  Printer,
  Scale,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { EmptyState } from '../../components/StateViews';
import { Modal } from '../../components/Modal';
import { AssessmentModal } from '../assessments/AssessmentModal';
import { BulkScoreModal } from '../assessments/BulkScoreModal';
import { ScoreHistoryModal } from '../assessments/ScoreHistoryModal';
import { ASSESSMENT_TYPE_LABELS, SCORE_STATUS_LABELS } from '../../utils/constants';
import { formatIndonesianDate } from '../../utils/syncLogic';
import { exportSummativeRecapToExcel } from '../../utils/assessmentExcel';
import {
  computeClassSummativeOverview,
  computeEqualWeights,
  computeStudentSummativeSummary,
  computeSummativeTpBreakdown,
  isUnlinkedTpId,
  validateSummativeWeights,
  type StudentSummativeSummaryRow,
} from '../../utils/summativeGradeUtils';
import {
  createAssessment,
  deleteAssessment,
  saveBulkScores,
  updateAssessment,
  updateAssessmentWeights,
} from '../../repositories/assessmentRepository';
import type {
  Assessment,
  AssessmentFormInput,
  BulkScoreEntry,
  ClassRoom,
  GradeImportCategory,
  LearningObjective,
  QuestionBankItem,
  Score,
  ScoreHistory,
  SemesterType,
  Student,
} from '../../types';

type SummativeSubTab = 'assessments' | 'weights' | 'remedial' | 'recap' | 'tp';

interface GradebookSummativeTabProps {
  schoolId: string;
  academicYearId: string;
  academicYearName: string;
  semester: SemesterType;
  onSemesterChange: (s: SemesterType) => void;
  classes: ClassRoom[];
  students: Student[];
  assessments: Assessment[];
  scores: Score[];
  scoreHistory: ScoreHistory[];
  learningObjectives: LearningObjective[];
  questions: QuestionBankItem[];
  actorUid: string;
  actorName: string;
  canEdit: boolean;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onOpenImportPreset: (preset: {
    category: GradeImportCategory;
    classId: string;
    semester: SemesterType;
    assessmentId?: string;
  }) => void;
}

const HISTORY_CHANGE_LABELS: Record<ScoreHistory['changeType'], string> = {
  input: 'Input Awal',
  koreksi: 'Koreksi',
  remedial: 'Remedial',
  pengayaan: 'Pengayaan',
};

function PercentBar({
  pct,
  colorClass,
  label,
}: {
  pct: number;
  colorClass: string;
  label: string;
}) {
  const safe = Math.max(0, Math.min(100, pct));
  return (
    <svg
      viewBox="0 0 100 6"
      preserveAspectRatio="none"
      className="h-2 w-full rounded-full bg-slate-100 overflow-hidden"
      role="img"
      aria-label={label}
    >
      <rect x="0" y="0" width={safe} height="6" rx="3" className={colorClass} />
    </svg>
  );
}

export function GradebookSummativeTab({
  schoolId,
  academicYearId,
  academicYearName,
  semester,
  onSemesterChange,
  classes,
  students,
  assessments,
  scores,
  scoreHistory,
  learningObjectives,
  questions,
  actorUid,
  actorName,
  canEdit,
  isOnline,
  onRefresh,
  onOpenImportPreset,
}: GradebookSummativeTabProps) {
  const { showToast } = useToast();

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.grade - b.grade || a.name.localeCompare(b.name)),
    [classes]
  );

  const [selectedClassId, setSelectedClassId] = useState<string>(sortedClasses[0]?.id || '');
  const [subTab, setSubTab] = useState<SummativeSubTab>('assessments');
  const [searchQuery, setSearchQuery] = useState('');
  const [remedialFilter, setRemedialFilter] = useState<'all' | 'needs' | 'done'>('all');

  // Weight draft map (assessmentId -> integer weight)
  const [weightDraft, setWeightDraft] = useState<Record<string, number>>({});
  const [savingWeights, setSavingWeights] = useState(false);

  // Modals
  const [asmModalOpen, setAsmModalOpen] = useState(false);
  const [editingAsm, setEditingAsm] = useState<Assessment | null>(null);
  const [modalDefaultType, setModalDefaultType] = useState<'sumatif' | 'formatif'>('sumatif');
  const [scoringAsm, setScoringAsm] = useState<Assessment | null>(null);
  const [historyAsm, setHistoryAsm] = useState<Assessment | null>(null);
  const [deletingAsm, setDeletingAsm] = useState<Assessment | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [selectedStudentRow, setSelectedStudentRow] =
    useState<StudentSummativeSummaryRow | null>(null);

  useEffect(() => {
    if (!selectedClassId && sortedClasses.length > 0) {
      setSelectedClassId(sortedClasses[0].id);
    } else if (
      selectedClassId &&
      sortedClasses.length > 0 &&
      !sortedClasses.some((c) => c.id === selectedClassId)
    ) {
      setSelectedClassId(sortedClasses[0].id);
    }
  }, [selectedClassId, sortedClasses]);

  const activeClass = useMemo(
    () => sortedClasses.find((c) => c.id === selectedClassId) || null,
    [sortedClasses, selectedClassId]
  );

  const tpMap = useMemo(
    () => new Map(learningObjectives.map((t) => [t.id, t])),
    [learningObjectives]
  );

  // Core pure summative calculation (strictly excludes formative/diagnostic/observasi/portofolio)
  const summary = useMemo(
    () =>
      computeStudentSummativeSummary(students, assessments, scores, {
        classId: selectedClassId || undefined,
        semester,
      }),
    [students, assessments, scores, selectedClassId, semester]
  );

  const { summativeAssessments, supportingAssessments, rows: allRows } = summary;

  // Keep weight draft synced when summative assessment list changes
  useEffect(() => {
    const next: Record<string, number> = {};
    for (const a of summativeAssessments) {
      next[a.id] = a.weight;
    }
    setWeightDraft(next);
  }, [summativeAssessments]);

  const weightValidation = useMemo(
    () =>
      validateSummativeWeights(
        summativeAssessments.map((a) => ({
          id: a.id,
          title: a.title,
          weight: Number(weightDraft[a.id] ?? a.weight),
        }))
      ),
    [summativeAssessments, weightDraft]
  );

  const hasWeightChanges = useMemo(
    () =>
      summativeAssessments.some(
        (a) => (weightDraft[a.id] ?? a.weight) !== a.weight
      ),
    [summativeAssessments, weightDraft]
  );

  const overview = useMemo(
    () => computeClassSummativeOverview(allRows, summativeAssessments),
    [allRows, summativeAssessments]
  );

  const tpBreakdown = useMemo(
    () => computeSummativeTpBreakdown(learningObjectives, summativeAssessments, scores),
    [learningObjectives, summativeAssessments, scores]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allRows;
    return allRows.filter(
      (r) =>
        r.studentName.toLowerCase().includes(q) ||
        r.nis.toLowerCase().includes(q) ||
        r.nisn.toLowerCase().includes(q)
    );
  }, [allRows, searchQuery]);

  // Map score counts per assessment
  const scoreCountByAsm = useMemo(() => {
    const map = new Map<string, { count: number; remedialNeeded: number; remedialDone: number }>();
    for (const s of scores) {
      const cur = map.get(s.assessmentId) || { count: 0, remedialNeeded: 0, remedialDone: 0 };
      cur.count += 1;
      if (s.status === 'belum_tuntas') cur.remedialNeeded += 1;
      if (s.hasRemedial) cur.remedialDone += 1;
      map.set(s.assessmentId, cur);
    }
    return map;
  }, [scores]);

  // Remedial & history scoped strictly to summative assessments in active class & semester
  const summativeIdSet = useMemo(
    () => new Set(summativeAssessments.map((a) => a.id)),
    [summativeAssessments]
  );
  const summativeAsmMap = useMemo(
    () => new Map(summativeAssessments.map((a) => [a.id, a])),
    [summativeAssessments]
  );

  const remedialItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scores
      .filter((s) => {
        if (!summativeIdSet.has(s.assessmentId)) return false;
        if (remedialFilter === 'needs' && s.status !== 'belum_tuntas') return false;
        if (remedialFilter === 'done' && !s.hasRemedial) return false;
        if (remedialFilter === 'all' && s.status !== 'belum_tuntas' && !s.hasRemedial) {
          return false;
        }
        if (q && !s.studentName.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'belum_tuntas' && b.status !== 'belum_tuntas') return -1;
        if (a.status !== 'belum_tuntas' && b.status === 'belum_tuntas') return 1;
        return a.studentName.localeCompare(b.studentName);
      });
  }, [scores, summativeIdSet, remedialFilter, searchQuery]);

  const scopedHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scoreHistory.filter((h) => {
      if (!summativeIdSet.has(h.assessmentId)) return false;
      if (q && !h.studentName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [scoreHistory, summativeIdSet, searchQuery]);

  const modalHistory = useMemo(() => {
    if (!historyAsm) return [];
    return scoreHistory.filter((h) => h.assessmentId === historyAsm.id);
  }, [historyAsm, scoreHistory]);

  const selectedStudentSupportingScores = useMemo(() => {
    if (!selectedStudentRow) return [];
    const supMap = new Map(supportingAssessments.map((a) => [a.id, a]));
    return scores
      .filter(
        (s) => s.studentId === selectedStudentRow.studentId && supMap.has(s.assessmentId)
      )
      .map((s) => ({ score: s, assessment: supMap.get(s.assessmentId)! }));
  }, [selectedStudentRow, supportingAssessments, scores]);

  const selectedStudentHistory = useMemo(() => {
    if (!selectedStudentRow) return [];
    return scoreHistory.filter(
      (h) =>
        h.studentId === selectedStudentRow.studentId &&
        summativeIdSet.has(h.assessmentId)
    );
  }, [selectedStudentRow, scoreHistory, summativeIdSet]);

  async function handleSaveAssessment(input: AssessmentFormInput, classRoom: ClassRoom) {
    if (!isOnline) {
      throw new Error('Perlu koneksi internet untuk menyimpan definisi asesmen.');
    }
    if (editingAsm) {
      await updateAssessment(schoolId, editingAsm.id, actorUid, input, classRoom);
      showToast({
        type: 'success',
        title: 'Asesmen diperbarui',
        description: `"${input.title}" berhasil disimpan.`,
      });
    } else {
      await createAssessment(schoolId, academicYearId, actorUid, input, classRoom);
      showToast({
        type: 'success',
        title: 'Asesmen ditambahkan',
        description: `"${input.title}" siap digunakan untuk input nilai.`,
      });
    }
    await onRefresh();
  }

  async function handleConfirmDelete() {
    if (!deletingAsm) return;
    if (!isOnline) {
      showToast({
        type: 'error',
        title: 'Offline',
        description: 'Koneksi internet diperlukan untuk menghapus asesmen.',
      });
      return;
    }
    setDeletingBusy(true);
    try {
      await deleteAssessment(schoolId, deletingAsm.id);
      showToast({
        type: 'success',
        title: 'Asesmen dihapus',
        description: `"${deletingAsm.title}" telah dihapus.`,
      });
      setDeletingAsm(null);
      await onRefresh();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setDeletingBusy(false);
    }
  }

  async function handleSaveBulkScores(assessment: Assessment, entries: BulkScoreEntry[]) {
    if (!isOnline) {
      throw new Error('Koneksi internet diperlukan untuk menyimpan nilai ke database.');
    }
    const res = await saveBulkScores(
      schoolId,
      academicYearId,
      assessment,
      entries,
      scores.filter((s) => s.assessmentId === assessment.id),
      actorUid,
      actorName
    );
    showToast({
      type: 'success',
      title: 'Nilai tersimpan',
      description: `${res.createdCount} baru, ${res.updatedCount} diperbarui (${res.skippedCount} tidak berubah).`,
    });
    await onRefresh();
  }

  function handleEqualizeWeights() {
    const equal = computeEqualWeights(summativeAssessments.length);
    const next: Record<string, number> = {};
    summativeAssessments.forEach((a, idx) => {
      next[a.id] = equal[idx] ?? 1;
    });
    setWeightDraft(next);
  }

  async function handleSaveWeights() {
    if (!canEdit) return;
    if (!isOnline) {
      showToast({
        type: 'error',
        title: 'Offline',
        description: 'Koneksi internet diperlukan untuk menyimpan bobot asesmen.',
      });
      return;
    }
    if (!weightValidation.valid) {
      showToast({
        type: 'error',
        title: 'Bobot belum valid',
        description: 'Pastikan seluruh bobot berupa bilangan bulat 1–100.',
      });
      return;
    }
    const updates = summativeAssessments
      .map((a) => ({
        id: a.id,
        weight: Math.round(Number(weightDraft[a.id] ?? a.weight)),
        changed: Math.round(Number(weightDraft[a.id] ?? a.weight)) !== a.weight,
      }))
      .filter((u) => u.changed)
      .map(({ id, weight }) => ({ id, weight }));

    if (updates.length === 0) {
      showToast({
        type: 'info',
        title: 'Tidak ada perubahan',
        description: 'Seluruh bobot sudah sama dengan data tersimpan.',
      });
      return;
    }

    setSavingWeights(true);
    try {
      await updateAssessmentWeights(schoolId, updates, actorUid);
      showToast({
        type: 'success',
        title: 'Bobot berhasil disimpan',
        description: `${updates.length} asesmen sumatif diperbarui. Nilai akhir otomatis dihitung ulang.`,
      });
      await onRefresh();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan bobot',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setSavingWeights(false);
    }
  }

  function handleExportExcel() {
    if (!activeClass) return;
    exportSummativeRecapToExcel({
      rows: allRows,
      summativeAssessments,
      supportingAssessments,
      tpRows: tpBreakdown.tpRows,
      yearName: academicYearName,
      semester,
      classLabel: activeClass.name,
      allScores: scores,
    });
    showToast({
      type: 'success',
      title: 'File Excel diunduh',
      description: `Rekap sumatif ${activeClass.name} siap dibuka.`,
    });
  }

  function resolveImportCategory(type: Assessment['type']): GradeImportCategory {
    if (type === 'praktik') return 'praktik';
    if (type === 'proyek') return 'proyek';
    return 'sumatif';
  }

  function statusBadgeClass(status: 'tuntas' | 'belum_tuntas' | 'pengayaan' | 'belum_dinilai') {
    if (status === 'pengayaan') return 'bg-sky-50 text-sky-700 border-sky-200';
    if (status === 'tuntas') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'belum_tuntas') return 'bg-red-50 text-[#c44536] border-red-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  }

  if (sortedClasses.length === 0) {
    return (
      <EmptyState
        title="Belum ada master kelas"
        description="Tambahkan kelas I–VI terlebih dahulu di menu Peserta Didik sebelum mengelola penilaian akademik sumatif."
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Policy & Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Penilaian Akademik Sumatif (Tahap 2)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hanya asesmen <strong>Sumatif, Praktik, dan Proyek</strong> yang masuk perhitungan nilai
              akademik rapor. Nilai <strong>Formatif, Diagnostik, Observasi, dan Portofolio</strong>{' '}
              disimpan terpisah sebagai data pendukung.
            </p>
          </div>
          {canEdit && activeClass && (
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditingAsm(null);
                  setModalDefaultType('sumatif');
                  setAsmModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700"
              >
                <Plus className="h-4 w-4" />
                Asesmen Sumatif
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenImportPreset({
                    category: 'sumatif',
                    classId: activeClass.id,
                    semester,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-toska-200 bg-toska-50 px-3.5 py-2 text-xs font-semibold text-toska-800 hover:bg-toska-100"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Impor Excel/CSV
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="sum-class-select"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Kelas
            </label>
            <select
              id="sum-class-select"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-toska-600 focus:outline-none"
            >
              {sortedClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Fase {c.phase})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="sum-semester-select"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Semester
            </label>
            <select
              id="sum-semester-select"
              value={semester}
              onChange={(e) => onSemesterChange(e.target.value as SemesterType)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-toska-600 focus:outline-none"
            >
              <option value="ganjil">Semester Ganjil</option>
              <option value="genap">Semester Genap</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="sum-search-input"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Cari Peserta Didik
            </label>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="sum-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nama, NIS, atau NISN..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-sm focus:border-toska-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 print:hidden">
        {(
          [
            {
              id: 'assessments',
              label: `Asesmen & Input (${summativeAssessments.length})`,
              Icon: ClipboardEdit,
            },
            { id: 'weights', label: 'Pengaturan Bobot', Icon: Scale },
            {
              id: 'remedial',
              label: `Remedial & Riwayat (${remedialItems.length})`,
              Icon: History,
            },
            { id: 'recap', label: 'Rekap Siswa & Kelas', Icon: Users },
            { id: 'tp', label: 'Analisis TP', Icon: BarChart3 },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {/* ===================== SUB-TAB 1: ASESMEN & INPUT ===================== */}
      {subTab === 'assessments' && (
        <div className="space-y-5">
          {/* Summative Section */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Asesmen Sumatif — Masuk Nilai Akademik Rapor
                </h3>
                <p className="text-xs text-slate-500">
                  Mencakup jenis Sumatif, Praktik, dan Proyek. Skor dinormalisasi otomatis ke skala
                  0–100 apabila skor maksimal berbeda dari 100.
                </p>
              </div>
              <span className="text-xs font-semibold text-toska-700 bg-toska-50 border border-toska-200 rounded-lg px-2.5 py-1 self-start sm:self-auto">
                Total Bobot: {weightValidation.totalWeight}
              </span>
            </div>

            {summativeAssessments.length === 0 ? (
              <EmptyState
                title="Belum ada asesmen sumatif di kelas ini"
                description="Buat asesmen sumatif, praktik, atau proyek baru, atau impor langsung dari berkas Excel/CSV."
                actionLabel={canEdit ? 'Buat Asesmen Sumatif' : undefined}
                onAction={
                  canEdit
                    ? () => {
                        setEditingAsm(null);
                        setModalDefaultType('sumatif');
                        setAsmModalOpen(true);
                      }
                    : undefined
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {summativeAssessments.map((asm) => {
                  const counts = scoreCountByAsm.get(asm.id) || {
                    count: 0,
                    remedialNeeded: 0,
                    remedialDone: 0,
                  };
                  const tp = isUnlinkedTpId(asm.learningObjectiveId)
                    ? null
                    : tpMap.get(asm.learningObjectiveId) || null;
                  const share =
                    weightValidation.items.find((i) => i.id === asm.id)?.normalizedPct ?? 0;

                  return (
                    <div
                      key={asm.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-sm text-slate-900">{asm.title}</p>
                            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                              {ASSESSMENT_TYPE_LABELS[asm.type]} · {asm.date} · Maks {asm.maxScore}{' '}
                              · KKTP {asm.kktpScore}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-lg bg-toska-100 text-toska-800 px-2 py-0.5 text-[11px] font-bold font-mono tabular-nums">
                            Bobot {asm.weight} ({share}%)
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          TP:{' '}
                          {tp ? (
                            <span className="font-medium text-slate-800">
                              {tp.code} — {tp.description.slice(0, 70)}
                            </span>
                          ) : (
                            <span className="italic text-slate-500">
                              Umum / Lintas TP (tidak tertaut TP spesifik)
                            </span>
                          )}
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1 text-[11px] tabular-nums">
                          <span className="rounded bg-white border border-slate-200 px-2 py-0.5 text-slate-700">
                            {counts.count}/{overview.totalStudents} siswa dinilai
                          </span>
                          {counts.remedialNeeded > 0 && (
                            <span className="rounded bg-red-50 border border-red-200 px-2 py-0.5 text-[#c44536] font-semibold">
                              {counts.remedialNeeded} perlu remedial
                            </span>
                          )}
                          {counts.remedialDone > 0 && (
                            <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-amber-800 font-semibold">
                              {counts.remedialDone} riwayat remedial
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-3">
                        <button
                          type="button"
                          onClick={() => setScoringAsm(asm)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-toska-700"
                        >
                          <ClipboardEdit className="h-3.5 w-3.5" />
                          {canEdit ? 'Input / Edit Nilai' : 'Lihat Nilai'}
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenImportPreset({
                                category: resolveImportCategory(asm.type),
                                classId: asm.classId,
                                semester: asm.semester,
                                assessmentId: asm.id,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                            Impor
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setHistoryAsm(asm)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <History className="h-3.5 w-3.5" />
                          Riwayat
                        </button>
                        {canEdit && (
                          <div className="ml-auto flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Edit asesmen ${asm.title}`}
                              onClick={() => {
                                setEditingAsm(asm);
                                setAsmModalOpen(true);
                              }}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-toska-700"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Hapus asesmen ${asm.title}`}
                              onClick={() => setDeletingAsm(asm)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-[#c44536]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Supporting / Formative Section (Strictly excluded from report-card academic score) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  Data Pendukung — Formatif, Diagnostik, Observasi & Portofolio
                </h3>
                <p className="text-xs text-slate-500">
                  Tidak otomatis masuk ke perhitungan nilai akademik rapor. Digunakan sebagai catatan
                  umpan balik dan pemantauan proses belajar.
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAsm(null);
                    setModalDefaultType('formatif');
                    setAsmModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 self-start sm:self-auto"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Formatif
                </button>
              )}
            </div>

            {supportingAssessments.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Belum ada asesmen formatif/pendukung untuk kelas dan semester ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {supportingAssessments.map((asm) => {
                  const counts = scoreCountByAsm.get(asm.id) || { count: 0 };
                  return (
                    <div
                      key={asm.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 text-xs bg-white"
                    >
                      <div>
                        <p className="font-semibold text-slate-800">{asm.title}</p>
                        <p className="text-slate-500 mt-0.5 tabular-nums">
                          {ASSESSMENT_TYPE_LABELS[asm.type]} · {asm.date} · {counts.count} siswa ·{' '}
                          <span className="text-amber-700 font-medium">Bobot Rapor: 0%</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setScoringAsm(asm)}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
                        >
                          {canEdit ? 'Nilai Pendukung' : 'Lihat'}
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            aria-label={`Edit ${asm.title}`}
                            onClick={() => {
                              setEditingAsm(asm);
                              setAsmModalOpen(true);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 2: PENGATURAN BOBOT ===================== */}
      {subTab === 'weights' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Pengaturan Bobot Antarasesmen Sumatif
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Atur bobot relatif (bilangan bulat 1–100) untuk setiap asesmen sumatif, praktik, dan
                proyek di {activeClass?.name}.
              </p>
            </div>
            {canEdit && summativeAssessments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleEqualizeWeights}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Ratakan Bobot (100%)
                </button>
                <button
                  type="button"
                  disabled={savingWeights || !weightValidation.valid || !hasWeightChanges}
                  onClick={() => void handleSaveWeights()}
                  className="rounded-xl bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
                >
                  {savingWeights ? 'Menyimpan...' : 'Simpan Bobot'}
                </button>
              </div>
            )}
          </div>

          {summativeAssessments.length === 0 ? (
            <EmptyState
              title="Belum ada asesmen sumatif"
              description="Tambahkan minimal satu asesmen sumatif, praktik, atau proyek untuk mengatur pembobotan."
            />
          ) : (
            <>
              <div
                className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2.5 ${
                  weightValidation.isExactHundred
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : weightValidation.valid
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-red-200 bg-red-50 text-[#c44536]'
                }`}
              >
                {weightValidation.isExactHundred ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold tabular-nums">
                    Total Bobot: {weightValidation.totalWeight}
                    {weightValidation.isExactHundred ? ' (Tepat 100%)' : ''}
                  </p>
                  <p className="mt-0.5">
                    {weightValidation.isExactHundred
                      ? 'Proporsi bobot tepat 100. Setiap perubahan akan langsung memperbarui rekap nilai akademik.'
                      : weightValidation.warning ||
                        'Perbaiki nilai bobot yang ditandai merah (wajib bilangan bulat 1–100).'}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {summativeAssessments.map((asm) => {
                  const valItem = weightValidation.items.find((i) => i.id === asm.id);
                  const currentVal = weightDraft[asm.id] ?? asm.weight;
                  const pct = valItem?.normalizedPct ?? 0;
                  return (
                    <div
                      key={asm.id}
                      className="p-4 bg-white flex flex-col sm:flex-row sm:items-center gap-4"
                    >
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {asm.title}
                          </p>
                          <span className="text-xs font-mono font-bold tabular-nums text-toska-700 shrink-0">
                            {pct.toFixed(1)}%
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {ASSESSMENT_TYPE_LABELS[asm.type]} · {asm.date} · Skor Maks {asm.maxScore}{' '}
                          · KKTP {asm.kktpScore}
                        </p>
                        <PercentBar
                          pct={pct}
                          colorClass="fill-toska-600"
                          label={`Kontribusi ${asm.title} ${pct.toFixed(1)} persen`}
                        />
                        {valItem?.error && (
                          <p className="text-xs text-[#c44536]">{valItem.error}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label
                          htmlFor={`w-${asm.id}`}
                          className="text-xs font-medium text-slate-600"
                        >
                          Bobot
                        </label>
                        <input
                          id={`w-${asm.id}`}
                          type="number"
                          min={1}
                          max={100}
                          step={1}
                          disabled={!canEdit}
                          value={currentVal}
                          onChange={(e) =>
                            setWeightDraft((prev) => ({
                              ...prev,
                              [asm.id]: Number(e.target.value),
                            }))
                          }
                          className="w-20 rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono font-bold text-center tabular-nums focus:border-toska-600 focus:outline-none disabled:bg-slate-50"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================== SUB-TAB 3: REMEDIAL & RIWAYAT ===================== */}
      {subTab === 'remedial' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Daftar Remedial & Perlindungan Nilai Awal
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Nilai awal siswa tetap tersimpan utuh saat remedial dilakukan. Nilai akhir otomatis
                  mengikuti aturan batas KKTP asesmen.
                </p>
              </div>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'needs', label: 'Perlu Remedial' },
                    { id: 'done', label: 'Sudah Remedial' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRemedialFilter(f.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      remedialFilter === f.id
                        ? 'bg-toska-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {remedialItems.length === 0 ? (
              <EmptyState
                title="Tidak ada catatan remedial"
                description="Semua nilai sumatif siswa di kelas ini sudah tuntas atau belum ada catatan remedial pada filter terpilih."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Siswa</th>
                      <th className="px-3 py-2.5">Asesmen</th>
                      <th className="px-2 py-2.5 text-center">Nilai Awal</th>
                      <th className="px-2 py-2.5 text-center">Nilai Rem.</th>
                      <th className="px-2 py-2.5 text-center">Nilai Akhir</th>
                      <th className="px-2 py-2.5 text-center">Status</th>
                      <th className="px-3 py-2.5">Catatan</th>
                      <th className="px-3 py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {remedialItems.map((sc) => {
                      const asm = summativeAsmMap.get(sc.assessmentId);
                      return (
                        <tr key={sc.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2.5 font-semibold text-slate-900">
                            {sc.studentName}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {asm?.title || sc.assessmentId}
                            {asm && (
                              <span className="block text-[11px] text-slate-400">
                                KKTP {asm.kktpScore}
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2.5 text-center font-mono tabular-nums text-slate-700">
                            {sc.rawScore}
                          </td>
                          <td className="px-2 py-2.5 text-center font-mono tabular-nums text-amber-700">
                            {sc.hasRemedial ? sc.remedialScore : '-'}
                          </td>
                          <td className="px-2 py-2.5 text-center font-mono font-bold tabular-nums text-slate-900">
                            {sc.finalScore}
                          </td>
                          <td className="px-2 py-2.5 text-center">
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(sc.status)}`}
                            >
                              {SCORE_STATUS_LABELS[sc.status]}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 max-w-[180px] truncate">
                            {sc.remedialNote || sc.lastChangeReason || '-'}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {asm && (
                              <button
                                type="button"
                                onClick={() => setScoringAsm(asm)}
                                className="rounded-lg border border-toska-200 bg-toska-50 px-2.5 py-1 font-semibold text-toska-800 hover:bg-toska-100"
                              >
                                {canEdit ? 'Proses' : 'Lihat'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Audit Log Riwayat Perubahan Nilai Sumatif ({scopedHistory.length})
              </h3>
              <p className="text-xs text-slate-500">
                Append-only — menyimpan jejak nilai awal, koreksi, dan remedial secara permanen.
              </p>
            </div>
            {scopedHistory.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Belum ada riwayat perubahan nilai sumatif untuk kelas ini.
              </p>
            ) : (
              <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                {scopedHistory.slice(0, 80).map((h) => (
                  <div
                    key={h.id}
                    className="px-4 py-2.5 bg-white text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{h.studentName}</span>
                      <span className="text-slate-500">
                        {' '}
                        · {summativeAsmMap.get(h.assessmentId)?.title || 'Asesmen'}
                      </span>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Alasan: {h.reason || '-'} · Oleh {h.actorName}
                      </p>
                    </div>
                    <div className="text-left sm:text-right shrink-0 tabular-nums">
                      <span className="font-semibold text-slate-700">
                        {HISTORY_CHANGE_LABELS[h.changeType]}:{' '}
                        {h.previousScore < 0 ? 'Input Awal' : h.previousScore} →{' '}
                        <strong className="font-mono text-toska-700">{h.newScore}</strong>
                      </span>
                      <p className="text-[11px] text-slate-400">
                        {formatIndonesianDate(h.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 4: REKAP SISWA & KELAS ===================== */}
      {subTab === 'recap' && (
        <div className="space-y-4">
          {/* KPI Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Rata-rata Kelas</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {overview.classAverage !== null ? overview.classAverage.toFixed(1) : '-'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                Min {overview.lowestScore ?? '-'} · Maks {overview.highestScore ?? '-'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Ketuntasan</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-toska-700">
                {overview.passRatePct.toFixed(1)}%
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                {overview.scoredStudents}/{overview.totalStudents} siswa dinilai
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Perlu Remedial</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#c44536]">
                {overview.needsRemedialStudents}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                {overview.hadRemedialScoreCount} skor telah diremedial
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Pengayaan</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-sky-700">
                {overview.pengayaanStudents}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                Tuntas reguler: {overview.tuntasStudents}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Rekap Nilai Akademik Sumatif — {activeClass?.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Skala 0–100 berbobot proporsional. Formatif ditampilkan hanya sebagai jumlah data
                  pendukung (0% bobot rapor).
                </p>
              </div>
              <div className="flex flex-wrap gap-2 print:hidden">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  disabled={allRows.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Excel
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Cetak A4
                </button>
              </div>
            </div>

            {filteredRows.length === 0 ? (
              <EmptyState
                title="Tidak ada peserta didik"
                description="Pastikan kelas memiliki peserta didik aktif atau ubah kata kunci pencarian."
              />
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="space-y-2.5 md:hidden">
                  {filteredRows.map((row, idx) => (
                    <button
                      key={row.studentId}
                      type="button"
                      onClick={() => setSelectedStudentRow(row)}
                      className="w-full text-left rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 space-y-2 hover:border-toska-300"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-sm text-slate-900">
                            {idx + 1}. {row.studentName}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            NIS: {row.nis || '-'} · {row.completedSummativeCount}/
                            {summativeAssessments.length} sumatif
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono text-lg font-bold tabular-nums text-toska-700">
                            {row.weightedAverage !== null ? row.weightedAverage.toFixed(1) : '-'}
                          </p>
                          <span
                            className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${statusBadgeClass(row.overallStatus)}`}
                          >
                            {row.overallStatus === 'belum_dinilai'
                              ? 'Belum Dinilai'
                              : SCORE_STATUS_LABELS[row.overallStatus]}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-600">
                        {row.remedialCompletedCount > 0 && (
                          <span className="rounded bg-amber-50 text-amber-800 px-1.5 py-0.5 font-medium">
                            {row.remedialCompletedCount} remedial (awal:{' '}
                            {row.rawWeightedAverage?.toFixed(1)})
                          </span>
                        )}
                        {row.supportingScoreCount > 0 && (
                          <span className="rounded bg-slate-100 text-slate-600 px-1.5 py-0.5">
                            {row.supportingScoreCount} formatif pendukung
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Desktop Matrix Table */}
                <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Siswa</th>
                        {summativeAssessments.map((asm) => {
                          const share =
                            weightValidation.items.find((i) => i.id === asm.id)?.normalizedPct ?? 0;
                          return (
                            <th key={asm.id} className="px-2.5 py-2.5 text-center min-w-[105px]">
                              <span className="block truncate max-w-[130px] mx-auto" title={asm.title}>
                                {asm.title}
                              </span>
                              <span className="block text-[10px] font-normal text-slate-400">
                                {ASSESSMENT_TYPE_LABELS[asm.type]} · {share}%
                              </span>
                            </th>
                          );
                        })}
                        <th className="px-2.5 py-2.5 text-center">Nilai Awal</th>
                        <th className="px-2.5 py-2.5 text-center">Akademik Akhir</th>
                        <th className="px-2 py-2.5 text-center">Pred.</th>
                        <th className="px-2.5 py-2.5 text-center">Status</th>
                        <th className="px-2.5 py-2.5 text-center">Formatif</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {filteredRows.map((row, idx) => (
                        <tr
                          key={row.studentId}
                          onClick={() => setSelectedStudentRow(row)}
                          className="hover:bg-toska-50/40 cursor-pointer"
                        >
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-slate-900">
                              {idx + 1}. {row.studentName}
                            </p>
                            <p className="text-[11px] text-slate-400 tabular-nums">
                              {row.nis || '-'}
                            </p>
                          </td>
                          {summativeAssessments.map((asm) => {
                            const cell = row.cellsByAssessment[asm.id];
                            if (!cell) {
                              return (
                                <td key={asm.id} className="px-2.5 py-2.5 text-center text-slate-300">
                                  -
                                </td>
                              );
                            }
                            return (
                              <td
                                key={asm.id}
                                className="px-2.5 py-2.5 text-center font-mono tabular-nums"
                              >
                                <span
                                  className={
                                    cell.status === 'belum_tuntas'
                                      ? 'font-bold text-[#c44536]'
                                      : 'font-semibold text-slate-800'
                                  }
                                >
                                  {cell.finalScore}
                                </span>
                                {cell.hasRemedial && (
                                  <span className="block text-[10px] text-amber-700">
                                    awal {cell.rawScore}
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-2.5 py-2.5 text-center font-mono tabular-nums text-slate-500">
                            {row.rawWeightedAverage !== null
                              ? row.rawWeightedAverage.toFixed(1)
                              : '-'}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono font-bold text-sm tabular-nums text-toska-700">
                            {row.weightedAverage !== null ? row.weightedAverage.toFixed(1) : '-'}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-bold text-slate-700">
                            {row.predicate.code}
                          </td>
                          <td className="px-2.5 py-2.5 text-center">
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${statusBadgeClass(row.overallStatus)}`}
                            >
                              {row.overallStatus === 'belum_dinilai'
                                ? 'Belum Dinilai'
                                : SCORE_STATUS_LABELS[row.overallStatus]}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-mono tabular-nums text-slate-500">
                            {row.supportingScoreCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 5: ANALISIS TP ===================== */}
      {subTab === 'tp' && (
        <div className="space-y-4">
          {tpBreakdown.unlinkedSummativeAssessments.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {tpBreakdown.unlinkedSummativeAssessments.length} asesmen sumatif belum tertaut ke
                  TP spesifik ({tpBreakdown.unlinkedScoreCount} nilai).
                </p>
                <p className="mt-0.5">
                  Asesmen bertanda &ldquo;Umum / Lintas TP&rdquo; tetap dihitung dalam nilai akhir
                  akademik rapor, tetapi tidak ditampilkan pada grafik capaian per TP. Anda dapat
                  menautkan TP melalui tombol Edit Asesmen apabila diperlukan.
                </p>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Analisis Ketercapaian Tujuan Pembelajaran (TP)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Dihitung khusus dari asesmen sumatif, praktik, dan proyek yang ditautkan ke TP.
              </p>
            </div>

            {!tpBreakdown.hasLinkedTp ? (
              <EmptyState
                title="Belum ada capaian TP yang tertaut"
                description="Tautkan asesmen sumatif ke Tujuan Pembelajaran (TP) untuk melihat grafik rata-rata dan ketuntasan per TP."
              />
            ) : (
              <div className="space-y-4">
                <div className="space-y-3">
                  {tpBreakdown.tpRows.map((row) => (
                    <div
                      key={row.tpId}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">
                            {row.code} · <span className="font-medium text-slate-600">{row.element}</span>
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">{row.description}</p>
                        </div>
                        <div className="text-left sm:text-right shrink-0 tabular-nums">
                          <p className="font-mono text-base font-bold text-toska-700">
                            {row.averageNormalized.toFixed(1)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Ketuntasan {row.passRatePct.toFixed(1)}%
                          </p>
                        </div>
                      </div>
                      <PercentBar
                        pct={row.passRatePct}
                        colorClass={
                          row.passRatePct >= 80
                            ? 'fill-emerald-500'
                            : row.passRatePct >= 60
                              ? 'fill-amber-500'
                              : 'fill-[#e16152]'
                        }
                        label={`Ketuntasan ${row.code} ${row.passRatePct.toFixed(1)} persen`}
                      />
                      <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 tabular-nums">
                        <span>{row.assessmentCount} asesmen</span>
                        <span>{row.scoreCount} nilai</span>
                        <span className="text-emerald-700 font-medium">
                          {row.tuntasCount} tuntas
                        </span>
                        <span className="text-sky-700 font-medium">
                          {row.pengayaanCount} pengayaan
                        </span>
                        <span className="text-[#c44536] font-medium">
                          {row.remedialCount} remedial
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== STUDENT DETAIL MODAL ===================== */}
      <Modal
        open={Boolean(selectedStudentRow)}
        onClose={() => setSelectedStudentRow(null)}
        size="lg"
        title={selectedStudentRow ? `Rincian Akademik — ${selectedStudentRow.studentName}` : ''}
        description={
          selectedStudentRow
            ? `NIS: ${selectedStudentRow.nis || '-'} · Nilai Akademik Akhir: ${selectedStudentRow.weightedAverage !== null ? selectedStudentRow.weightedAverage.toFixed(1) : '-'} (${selectedStudentRow.predicate.label})`
            : undefined
        }
      >
        {selectedStudentRow && (
          <div className="space-y-4 text-xs">
            <div>
              <h4 className="font-bold text-slate-900 mb-2">
                Nilai Sumatif (Masuk Perhitungan Rapor)
              </h4>
              {summativeAssessments.length === 0 ? (
                <p className="text-slate-500">Belum ada asesmen sumatif.</p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {summativeAssessments.map((asm) => {
                    const cell = selectedStudentRow.cellsByAssessment[asm.id];
                    return (
                      <div key={asm.id} className="p-3 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-800">{asm.title}</p>
                          <p className="text-slate-500">
                            {ASSESSMENT_TYPE_LABELS[asm.type]} · Bobot {asm.weight} · Maks{' '}
                            {asm.maxScore}
                          </p>
                          {cell?.hasRemedial && (
                            <p className="text-amber-700 mt-0.5 tabular-nums">
                              Riwayat Remedial: awal {cell.rawScore} → remedial {cell.remedialScore}{' '}
                              → akhir {cell.finalScore}
                            </p>
                          )}
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <span className="text-sm font-bold text-slate-900">
                            {cell ? cell.finalScore : '-'}
                          </span>
                          {cell && (
                            <span className="block text-[10px] text-slate-500">
                              Skala 100: {cell.normalizedFinalScore.toFixed(1)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <h4 className="font-bold text-slate-800 mb-2">
                Data Pendukung Formatif (Tidak Masuk Rapor)
              </h4>
              {selectedStudentSupportingScores.length === 0 ? (
                <p className="text-slate-500">Belum ada catatan formatif pendukung.</p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {selectedStudentSupportingScores.map(({ score, assessment }) => (
                    <div
                      key={score.id}
                      className="p-3 flex items-center justify-between gap-2 bg-slate-50/50"
                    >
                      <div>
                        <p className="font-medium text-slate-700">{assessment.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {ASSESSMENT_TYPE_LABELS[assessment.type]} · {assessment.date}
                          {score.feedback ? ` · ${score.feedback}` : ''}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-slate-700 tabular-nums">
                        {score.finalScore}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selectedStudentHistory.length > 0 && (
              <div>
                <h4 className="font-bold text-slate-800 mb-2">Riwayat Perubahan Nilai</h4>
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {selectedStudentHistory.map((h) => (
                    <div key={h.id} className="px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-slate-600">
                        {HISTORY_CHANGE_LABELS[h.changeType]} · {h.reason || '-'}
                      </span>
                      <span className="font-mono font-semibold text-toska-700 tabular-nums">
                        {h.previousScore < 0 ? 'Awal' : h.previousScore} → {h.newScore}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedStudentRow(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Reused Existing Modals */}
      <AssessmentModal
        open={asmModalOpen}
        editing={editingAsm}
        defaultSemester={semester}
        defaultType={modalDefaultType}
        defaultClassId={selectedClassId}
        classes={classes}
        tps={learningObjectives}
        questions={questions}
        onClose={() => {
          setAsmModalOpen(false);
          setEditingAsm(null);
        }}
        onSubmit={handleSaveAssessment}
      />

      <BulkScoreModal
        open={Boolean(scoringAsm)}
        assessment={scoringAsm}
        students={students}
        existingScores={scoringAsm ? scores.filter((s) => s.assessmentId === scoringAsm.id) : []}
        readOnly={!canEdit}
        onClose={() => setScoringAsm(null)}
        onSave={handleSaveBulkScores}
      />

      <ScoreHistoryModal
        open={Boolean(historyAsm)}
        title={historyAsm?.title || ''}
        history={modalHistory}
        onClose={() => setHistoryAsm(null)}
      />

      <Modal
        open={Boolean(deletingAsm)}
        onClose={() => {
          if (!deletingBusy) setDeletingAsm(null);
        }}
        size="md"
        title="Hapus Asesmen?"
        description={
          deletingAsm
            ? `Asesmen "${deletingAsm.title}" akan dihapus dari daftar asesmen. Riwayat nilai tetap tersimpan aman di database.`
            : ''
        }
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={deletingBusy}
            onClick={() => setDeletingAsm(null)}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={deletingBusy}
            onClick={() => void handleConfirmDelete()}
            className="rounded-lg bg-[#c44536] px-4 py-2 text-xs font-semibold text-white hover:bg-[#a93a2d] disabled:opacity-50"
          >
            {deletingBusy ? 'Menghapus...' : 'Hapus Asesmen'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
