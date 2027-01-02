import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CalendarRange,
  Download,
  ExternalLink,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useToast } from '../../context/ToastContext';
import { listClasses } from '../../repositories/classRepository';
import { recordAuditLog } from '../../repositories/auditLogRepository';
import {
  batchImportCurriculumItems,
  batchImportLearningObjectives,
  batchImportLearningPlans,
  batchImportMaterials,
  createCurriculumItem,
  createLearningObjective,
  createLearningPlan,
  createMaterial,
  deleteCurriculumItem,
  deleteLearningObjective,
  deleteLearningPlan,
  deleteMaterial,
  listCurriculumItems,
  listLearningObjectives,
  listLearningPlans,
  listMaterials,
  updateCurriculumItem,
  updateLearningObjective,
  updateLearningPlan,
  updateMaterial,
} from '../../repositories/curriculumRepository';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import { Modal } from '../../components/Modal';
import { CurriculumItemModal } from '../../features/curriculum/CurriculumItemModal';
import { LearningObjectiveModal } from '../../features/curriculum/LearningObjectiveModal';
import { MaterialModal } from '../../features/curriculum/MaterialModal';
import { LearningPlanModal } from '../../features/curriculum/LearningPlanModal';
import { CurriculumImportModal, type CurriculumImportMode } from '../../features/curriculum/CurriculumImportModal';
import { PAI_ELEMENTS, ROMAN_GRADE } from '../../utils/constants';
import {
  computeJpTotals,
  getSafeHttpUrl,
  type CurriculumImportPreviewRow,
  type LearningPlanImportPreviewRow,
  type MaterialImportPreviewRow,
  type TpImportPreviewRow,
} from '../../utils/curriculumUtils';
import {
  exportCpToExcel,
  exportMaterialsToExcel,
  exportPlansToExcel,
  exportTpToExcel,
} from '../../utils/curriculumExcel';
import { gradeToPhase } from '../../utils/studentUtils';
import type {
  ClassRoom,
  CurriculumItem,
  CurriculumItemFormInput,
  CurriculumPhase,
  LearningObjective,
  LearningObjectiveFormInput,
  LearningPlan,
  LearningPlanFormInput,
  MaterialFormInput,
  MaterialItem,
  PlanType,
  SemesterType,
} from '../../types';

type CurriculumTab = 'cp' | 'tp' | 'materi' | 'prota' | 'prosem';

interface DeleteTarget {
  type: CurriculumTab;
  id: string;
  label: string;
  childNote?: string;
}

const TABS: { id: CurriculumTab; label: string }[] = [
  { id: 'cp', label: 'CP & Elemen' },
  { id: 'tp', label: 'TP & ATP' },
  { id: 'materi', label: 'Materi' },
  { id: 'prota', label: 'Prota' },
  { id: 'prosem', label: 'Prosem' },
];

export function CurriculumPage() {
  const { user, profile, school } = useAuth();
  const { selectedYear } = useAcademicYears();
  const { showToast } = useToast();

  const schoolId = profile?.schoolId || school?.schoolId || '';
  const academicYearId = selectedYear?.id || '';

  const [tab, setTab] = useState<CurriculumTab>('cp');
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [cps, setCps] = useState<CurriculumItem[]>([]);
  const [tps, setTps] = useState<LearningObjective[]>([]);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [plans, setPlans] = useState<LearningPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [phaseFilter, setPhaseFilter] = useState<'all' | CurriculumPhase>('all');
  const [elementFilter, setElementFilter] = useState<string>('all');
  const [gradeFilter, setGradeFilter] = useState<'all' | number>('all');
  const [semesterFilter, setSemesterFilter] = useState<'all' | SemesterType>('all');

  // Modals
  const [cpModalOpen, setCpModalOpen] = useState(false);
  const [editingCp, setEditingCp] = useState<CurriculumItem | null>(null);
  const [tpModalOpen, setTpModalOpen] = useState(false);
  const [editingTp, setEditingTp] = useState<LearningObjective | null>(null);
  const [matModalOpen, setMatModalOpen] = useState(false);
  const [editingMat, setEditingMat] = useState<MaterialItem | null>(null);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planModalType, setPlanModalType] = useState<PlanType>('prota');
  const [editingPlan, setEditingPlan] = useState<LearningPlan | null>(null);
  const [importMode, setImportMode] = useState<CurriculumImportMode | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!schoolId || !academicYearId || !profile?.isActive) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [clsList, cpList, tpList, matList, planList] = await Promise.all([
        listClasses(schoolId),
        listCurriculumItems(schoolId, academicYearId),
        listLearningObjectives(schoolId, academicYearId),
        listMaterials(schoolId, academicYearId),
        listLearningPlans(schoolId, academicYearId),
      ]);
      setClasses(clsList);
      setCps(cpList);
      setTps(tpList);
      setMaterials(matList);
      setPlans(planList);
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [schoolId, academicYearId, profile?.isActive]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const cpMap = useMemo(() => new Map(cps.map((c) => [c.id, c])), [cps]);
  const tpMap = useMemo(() => new Map(tps.map((t) => [t.id, t])), [tps]);
  const jpSummary = useMemo(
    () => computeJpTotals(cps, tps, materials, plans),
    [cps, tps, materials, plans]
  );

  const availableGrades = useMemo(() => {
    const fromClasses = classes.map((c) => c.grade);
    const merged = Array.from(new Set([...fromClasses, 1, 2, 3, 4, 5, 6]));
    return merged.sort((a, b) => a - b);
  }, [classes]);

  const queryText = search.trim().toLowerCase();

  const filteredCps = useMemo(
    () =>
      cps.filter((item) => {
        if (phaseFilter !== 'all' && item.phase !== phaseFilter) return false;
        if (elementFilter !== 'all' && item.element !== elementFilter) return false;
        if (
          queryText &&
          !`${item.code} ${item.element} ${item.cpText} ${item.sourceDocument}`
            .toLowerCase()
            .includes(queryText)
        ) {
          return false;
        }
        return true;
      }),
    [cps, phaseFilter, elementFilter, queryText]
  );

  const filteredTps = useMemo(
    () =>
      tps.filter((tp) => {
        if (phaseFilter !== 'all' && tp.phase !== phaseFilter) return false;
        if (gradeFilter !== 'all' && tp.grade !== gradeFilter) return false;
        if (semesterFilter !== 'all' && tp.semester !== semesterFilter) return false;
        if (elementFilter !== 'all' && tp.element !== elementFilter) return false;
        if (
          queryText &&
          !`${tp.code} ${tp.description} ${tp.element} ${cpMap.get(tp.curriculumItemId)?.code || ''}`
            .toLowerCase()
            .includes(queryText)
        ) {
          return false;
        }
        return true;
      }),
    [tps, phaseFilter, gradeFilter, semesterFilter, elementFilter, queryText, cpMap]
  );

  const filteredMaterials = useMemo(
    () =>
      materials.filter((m) => {
        if (phaseFilter !== 'all' && m.phase !== phaseFilter) return false;
        if (gradeFilter !== 'all' && m.grade !== gradeFilter) return false;
        if (semesterFilter !== 'all' && m.semester !== semesterFilter) return false;
        if (
          queryText &&
          !`${m.title} ${m.summary} ${m.resourceRef || ''} ${tpMap.get(m.learningObjectiveId)?.code || ''}`
            .toLowerCase()
            .includes(queryText)
        ) {
          return false;
        }
        return true;
      }),
    [materials, phaseFilter, gradeFilter, semesterFilter, queryText, tpMap]
  );

  const filteredProta = useMemo(
    () =>
      plans.filter((p) => {
        if (p.planType !== 'prota') return false;
        if (phaseFilter !== 'all' && p.phase !== phaseFilter) return false;
        if (gradeFilter !== 'all' && p.grade !== gradeFilter) return false;
        if (semesterFilter !== 'all' && p.semester !== semesterFilter) return false;
        if (
          queryText &&
          !`${p.materialTitle} ${p.month} ${p.notes || ''} ${tpMap.get(p.learningObjectiveId)?.code || ''}`
            .toLowerCase()
            .includes(queryText)
        ) {
          return false;
        }
        return true;
      }),
    [plans, phaseFilter, gradeFilter, semesterFilter, queryText, tpMap]
  );

  const filteredProsem = useMemo(
    () =>
      plans.filter((p) => {
        if (p.planType !== 'prosem') return false;
        if (phaseFilter !== 'all' && p.phase !== phaseFilter) return false;
        if (gradeFilter !== 'all' && p.grade !== gradeFilter) return false;
        if (semesterFilter !== 'all' && p.semester !== semesterFilter) return false;
        if (
          queryText &&
          !`${p.materialTitle} ${p.month} ${p.weekRange} ${p.notes || ''} ${tpMap.get(p.learningObjectiveId)?.code || ''}`
            .toLowerCase()
            .includes(queryText)
        ) {
          return false;
        }
        return true;
      }),
    [plans, phaseFilter, gradeFilter, semesterFilter, queryText, tpMap]
  );

  async function logAction(action: string, entityType: string, entityId: string, summary: string) {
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

  // Save handlers
  async function handleSaveCp(input: CurriculumItemFormInput, editingId?: string) {
    if (!user) return;
    if (editingId) {
      await updateCurriculumItem(schoolId, editingId, user.uid, input);
      await logAction('UPDATE_CP', 'curriculumItem', editingId, `Memperbarui CP ${input.code} (Fase ${input.phase})`);
      showToast({ type: 'success', title: 'CP diperbarui', description: `${input.code} · Fase ${input.phase}` });
    } else {
      const created = await createCurriculumItem(schoolId, academicYearId, user.uid, input);
      await logAction('CREATE_CP', 'curriculumItem', created.id, `Menambahkan CP ${created.code} (Fase ${created.phase})`);
      showToast({ type: 'success', title: 'CP ditambahkan', description: `${created.code} · ${created.element}` });
    }
    await loadAll();
  }

  async function handleSaveTp(
    input: LearningObjectiveFormInput,
    element: string,
    editingId?: string
  ) {
    if (!user) return;
    if (editingId) {
      await updateLearningObjective(schoolId, editingId, user.uid, input, element);
      await logAction('UPDATE_TP', 'learningObjective', editingId, `Memperbarui TP ${input.code} (Kelas ${ROMAN_GRADE[input.grade]})`);
      showToast({ type: 'success', title: 'TP diperbarui', description: input.code });
    } else {
      const created = await createLearningObjective(schoolId, academicYearId, user.uid, input, element);
      await logAction('CREATE_TP', 'learningObjective', created.id, `Menambahkan TP ${created.code} (Kelas ${ROMAN_GRADE[created.grade]})`);
      showToast({ type: 'success', title: 'TP ditambahkan', description: `${created.code} · ${created.jpAllocation} JP` });
    }
    await loadAll();
  }

  async function handleSaveMaterial(
    input: MaterialFormInput,
    linkedTp: LearningObjective,
    editingId?: string
  ) {
    if (!user) return;
    if (editingId) {
      await updateMaterial(schoolId, editingId, user.uid, input, linkedTp);
      await logAction('UPDATE_MATERIAL', 'material', editingId, `Memperbarui materi: ${input.title}`);
      showToast({ type: 'success', title: 'Materi diperbarui', description: input.title });
    } else {
      const created = await createMaterial(schoolId, academicYearId, user.uid, input, linkedTp);
      await logAction('CREATE_MATERIAL', 'material', created.id, `Menambahkan materi: ${created.title}`);
      showToast({ type: 'success', title: 'Materi ditambahkan', description: created.title });
    }
    await loadAll();
  }

  async function handleSavePlan(
    input: LearningPlanFormInput,
    linkedTp: LearningObjective,
    editingId?: string
  ) {
    if (!user) return;
    const tag = input.planType === 'prota' ? 'Prota' : 'Prosem';
    if (editingId) {
      await updateLearningPlan(schoolId, editingId, user.uid, input, linkedTp);
      await logAction('UPDATE_PLAN', 'learningPlan', editingId, `Memperbarui ${tag}: ${input.materialTitle}`);
      showToast({ type: 'success', title: `${tag} diperbarui`, description: input.materialTitle });
    } else {
      const created = await createLearningPlan(schoolId, academicYearId, user.uid, input, linkedTp);
      await logAction('CREATE_PLAN', 'learningPlan', created.id, `Menambahkan ${tag}: ${created.materialTitle}`);
      showToast({ type: 'success', title: `${tag} ditambahkan`, description: created.materialTitle });
    }
    await loadAll();
  }

  async function handleImportCp(rows: CurriculumImportPreviewRow[]) {
    if (!user) return;
    const count = await batchImportCurriculumItems(schoolId, academicYearId, user.uid, rows);
    await logAction('IMPORT_CP', 'curriculumItem', academicYearId, `Mengimpor ${count} baris CP dari Excel`);
    showToast({ type: 'success', title: 'Impor CP selesai', description: `${count} CP tersimpan.` });
    await loadAll();
  }

  async function handleImportTp(rows: TpImportPreviewRow[]) {
    if (!user) return;
    const count = await batchImportLearningObjectives(schoolId, academicYearId, user.uid, rows);
    await logAction('IMPORT_TP', 'learningObjective', academicYearId, `Mengimpor ${count} baris TP/ATP dari Excel`);
    showToast({ type: 'success', title: 'Impor TP/ATP selesai', description: `${count} TP tersimpan.` });
    await loadAll();
  }

  async function handleImportMaterials(rows: MaterialImportPreviewRow[]) {
    if (!user) return;
    const count = await batchImportMaterials(schoolId, academicYearId, user.uid, rows);
    await logAction('IMPORT_MATERIAL', 'material', academicYearId, `Mengimpor ${count} baris materi dari Excel`);
    showToast({ type: 'success', title: 'Impor Materi selesai', description: `${count} materi tersimpan.` });
    await loadAll();
  }

  async function handleImportPlans(rows: LearningPlanImportPreviewRow[], planType: PlanType) {
    if (!user) return;
    const label = planType === 'prota' ? 'Prota' : 'Prosem';
    const count = await batchImportLearningPlans(schoolId, academicYearId, user.uid, rows);
    await logAction('IMPORT_PLAN', 'learningPlan', academicYearId, `Mengimpor ${count} baris ${label} dari Excel`);
    showToast({ type: 'success', title: `Impor ${label} selesai`, description: `${count} entri ${label} tersimpan.` });
    await loadAll();
  }

  function openImportModal() {
    if ((tab === 'materi' || tab === 'prota' || tab === 'prosem') && tps.length === 0) {
      showToast({
        type: 'warning',
        title: 'Tambahkan TP terlebih dahulu',
        description: 'Impor Materi, Prota, dan Prosem memerlukan Kode TP yang sudah tersimpan.',
      });
      setTab('tp');
      return;
    }
    setImportMode(tab);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'cp') {
        await deleteCurriculumItem(schoolId, deleteTarget.id);
        await logAction('DELETE_CP', 'curriculumItem', deleteTarget.id, `Menghapus CP ${deleteTarget.label}`);
      } else if (deleteTarget.type === 'tp') {
        await deleteLearningObjective(schoolId, deleteTarget.id);
        await logAction('DELETE_TP', 'learningObjective', deleteTarget.id, `Menghapus TP ${deleteTarget.label}`);
      } else if (deleteTarget.type === 'materi') {
        await deleteMaterial(schoolId, deleteTarget.id);
        await logAction('DELETE_MATERIAL', 'material', deleteTarget.id, `Menghapus materi ${deleteTarget.label}`);
      } else {
        await deleteLearningPlan(schoolId, deleteTarget.id);
        await logAction('DELETE_PLAN', 'learningPlan', deleteTarget.id, `Menghapus ${deleteTarget.type.toUpperCase()} ${deleteTarget.label}`);
      }
      showToast({ type: 'info', title: 'Data dihapus', description: deleteTarget.label });
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus data',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setDeleting(false);
    }
  }

  function handleExportActiveTab() {
    const yrLabel = selectedYear?.name || 'ta';
    if (tab === 'cp') {
      exportCpToExcel(filteredCps, yrLabel);
    } else if (tab === 'tp') {
      exportTpToExcel(filteredTps, cps, yrLabel);
    } else if (tab === 'materi') {
      exportMaterialsToExcel(filteredMaterials, tps, yrLabel);
    } else if (tab === 'prota') {
      exportPlansToExcel(filteredProta, tps, 'prota', yrLabel);
    } else {
      exportPlansToExcel(filteredProsem, tps, 'prosem', yrLabel);
    }
  }

  function openAddModal() {
    if (tab === 'cp') {
      setEditingCp(null);
      setCpModalOpen(true);
    } else if (tab === 'tp') {
      if (cps.length === 0) {
        showToast({
          type: 'warning',
          title: 'Tambahkan CP terlebih dahulu',
          description: 'Setiap TP wajib terhubung dengan satu CP sumber.',
        });
        setTab('cp');
        return;
      }
      setEditingTp(null);
      setTpModalOpen(true);
    } else if (tab === 'materi') {
      if (tps.length === 0) {
        showToast({
          type: 'warning',
          title: 'Tambahkan TP terlebih dahulu',
          description: 'Materi perlu terhubung ke Tujuan Pembelajaran (TP).',
        });
        setTab('tp');
        return;
      }
      setEditingMat(null);
      setMatModalOpen(true);
    } else {
      if (tps.length === 0) {
        showToast({
          type: 'warning',
          title: 'Tambahkan TP terlebih dahulu',
          description: 'Prota dan Prosem disusun dari daftar TP/ATP.',
        });
        setTab('tp');
        return;
      }
      setPlanModalType(tab);
      setEditingPlan(null);
      setPlanModalOpen(true);
    }
  }

  function resetFilters() {
    setSearch('');
    setPhaseFilter('all');
    setElementFilter('all');
    setGradeFilter('all');
    setSemesterFilter('all');
  }

  const activeCount =
    tab === 'cp'
      ? filteredCps.length
      : tab === 'tp'
        ? filteredTps.length
        : tab === 'materi'
          ? filteredMaterials.length
          : tab === 'prota'
            ? filteredProta.length
            : filteredProsem.length;

  if (!selectedYear) {
    return (
      <div className="space-y-6">
        <header>
          <p className="text-xs font-medium text-slate-500">Kurikulum PAI · SDN 3 Genteng Wetan</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Kurikulum, CP, TP, ATP, Prota & Prosem
          </h1>
        </header>
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="Belum ada tahun ajaran aktif"
          description="Pilih atau buat tahun ajaran terlebih dahulu pada menu Tahun Ajaran untuk mulai mengelola kurikulum PAI."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            TA {selectedYear.name} · {selectedYear.curriculumType} · Semester{' '}
            {selectedYear.activeSemester === 'ganjil' ? 'Ganjil' : 'Genap'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Kurikulum PAI & Pemetaan JP
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola CP resmi, TP/ATP, materi, Prota, dan Prosem per tahun ajaran tanpa data fiktif.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openImportModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
          >
            <Upload className="h-4 w-4 text-toska-600" />
            Impor Excel
          </button>
          <button
            type="button"
            onClick={handleExportActiveTab}
            disabled={activeCount === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-slate-600" />
            Ekspor
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            {tab === 'cp'
              ? 'Tambah CP'
              : tab === 'tp'
                ? 'Tambah TP'
                : tab === 'materi'
                  ? 'Tambah Materi'
                  : tab === 'prota'
                    ? 'Tambah Prota'
                    : 'Tambah Prosem'}
          </button>
        </div>
      </section>

      {/* Summary KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">CP & Elemen</p>
            <BookOpen className="h-4 w-4 text-toska-600" />
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {cps.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Dokumen resmi tercatat</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">TP & ATP</p>
            <Layers className="h-4 w-4 text-[#2563eb]" />
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {tps.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Total {jpSummary.totalTpJp} JP dipetakan
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Program Tahunan</p>
            <CalendarRange className="h-4 w-4 text-[#d97706]" />
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {jpSummary.totalProtaJp} JP
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {plans.filter((p) => p.planType === 'prota').length} entri · Materi {jpSummary.totalMaterialJp} JP
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Program Semester</p>
            <CalendarDays className="h-4 w-4 text-[#e16152]" />
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {jpSummary.totalProsemJp} JP
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Ganjil {jpSummary.bySemester.ganjil.prosemJp} · Genap {jpSummary.bySemester.genap.prosemJp}
          </p>
        </div>
      </section>

      {/* JP mapping per class overview */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold text-slate-900">
            Pemetaan JP per Kelas (Integrasi Kelas I–VI)
          </h2>
          <p className="text-xs text-slate-500">
            Klik kelas untuk memfilter data TP, Materi, Prota, atau Prosem.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {availableGrades.map((grade) => {
            const info = jpSummary.byGrade[grade] || {
              tpJp: 0,
              protaJp: 0,
              prosemJp: 0,
              tpCount: 0,
            };
            const active = gradeFilter === grade;
            return (
              <button
                key={grade}
                type="button"
                onClick={() => {
                  setGradeFilter((prev) => (prev === grade ? 'all' : grade));
                  if (tab === 'cp') setPhaseFilter(gradeToPhase(grade));
                }}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                  active
                    ? 'border-toska-600 bg-toska-50/70'
                    : 'border-slate-100 bg-slate-50/70 hover:border-toska-200'
                }`}
              >
                <p className="text-xs font-bold text-slate-900">
                  Kelas {ROMAN_GRADE[grade]} · Fase {gradeToPhase(grade)}
                </p>
                <p className="mt-1 text-[11px] text-slate-600 font-mono tabular-nums">
                  {info.tpCount} TP · {info.tpJp} JP
                </p>
                <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                  P {info.protaJp} / S {info.prosemJp}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main tabbed workspace */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-4 sm:px-6 overflow-x-auto">
          <div role="tablist" aria-label="Bagian kurikulum PAI" className="flex items-center gap-1">
            {TABS.map((t) => {
              const isSelected = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setTab(t.id)}
                  className={`relative px-3.5 py-3.5 text-sm font-medium whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'text-toska-700'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                  {isSelected && (
                    <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-t bg-toska-600" />
                  )}
                </button>
              );
            })}
          </div>
          <p className="hidden md:block text-xs text-slate-500 whitespace-nowrap tabular-nums">
            {activeCount} baris ditampilkan
          </p>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 bg-slate-50/50 px-4 sm:px-6 py-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <label htmlFor="curriculum-search" className="sr-only">
              Cari data kurikulum
            </label>
            <input
              id="curriculum-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode, uraian, materi, atau sumber dokumen..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
          </div>

          <select
            aria-label="Filter fase"
            value={phaseFilter}
            onChange={(e) => setPhaseFilter(e.target.value as 'all' | CurriculumPhase)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
          >
            <option value="all">Semua Fase</option>
            <option value="A">Fase A (I–II)</option>
            <option value="B">Fase B (III–IV)</option>
            <option value="C">Fase C (V–VI)</option>
          </select>

          {(tab === 'cp' || tab === 'tp') && (
            <select
              aria-label="Filter elemen PAI"
              value={elementFilter}
              onChange={(e) => setElementFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Semua Elemen</option>
              {PAI_ELEMENTS.map((el) => (
                <option key={el} value={el}>
                  {el}
                </option>
              ))}
            </select>
          )}

          {tab !== 'cp' && (
            <>
              <select
                aria-label="Filter kelas"
                value={gradeFilter}
                onChange={(e) =>
                  setGradeFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
              >
                <option value="all">Semua Kelas</option>
                {availableGrades.map((g) => (
                  <option key={g} value={g}>
                    Kelas {ROMAN_GRADE[g]}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter semester"
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value as 'all' | SemesterType)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
              >
                <option value="all">Semua Semester</option>
                <option value="ganjil">Ganjil</option>
                <option value="genap">Genap</option>
              </select>
            </>
          )}

          {(search ||
            phaseFilter !== 'all' ||
            elementFilter !== 'all' ||
            gradeFilter !== 'all' ||
            semesterFilter !== 'all') && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-toska-700 hover:underline px-2 py-1"
            >
              Reset filter
            </button>
          )}
        </div>

        {/* Tab content */}
        <div className="p-4 sm:p-6">
          {loading ? (
            <TableSkeleton rows={5} />
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadAll()} />
          ) : tab === 'cp' ? (
            filteredCps.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="Belum ada Capaian Pembelajaran (CP)"
                description="Tambahkan CP secara manual atau impor dari Excel menggunakan redaksi dokumen resmi sekolah. Sistem tidak mengisi atau mengarang regulasi secara otomatis."
                actionLabel="Tambah CP Pertama"
                onAction={() => {
                  setEditingCp(null);
                  setCpModalOpen(true);
                }}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <tr>
                      <th className="py-3 pr-4">Kode & Fase</th>
                      <th className="py-3 pr-4">Elemen PAI</th>
                      <th className="py-3 pr-4">Uraian CP</th>
                      <th className="py-3 pr-4">Dokumen Sumber Resmi</th>
                      <th className="py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCps.map((cp) => {
                      const safeUrl = getSafeHttpUrl(cp.sourceUrl);
                      const childCount = tps.filter((t) => t.curriculumItemId === cp.id).length;
                      return (
                        <tr key={cp.id} className="align-top">
                          <td className="py-3.5 pr-4 whitespace-nowrap">
                            <p className="font-mono font-semibold text-slate-900">{cp.code}</p>
                            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                              Fase {cp.phase} · {childCount} TP
                            </p>
                          </td>
                          <td className="py-3.5 pr-4 text-slate-800 whitespace-nowrap">
                            {cp.element}
                          </td>
                          <td className="py-3.5 pr-4 text-slate-700 max-w-md leading-relaxed">
                            <p>{cp.cpText}</p>
                            {cp.notes && (
                              <p className="mt-1 text-xs text-slate-500">Catatan: {cp.notes}</p>
                            )}
                          </td>
                          <td className="py-3.5 pr-4 text-xs text-slate-600 max-w-xs">
                            <p className="font-medium text-slate-800">{cp.sourceDocument}</p>
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-center gap-1 text-toska-700 hover:underline"
                              >
                                Buka dokumen
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </td>
                          <td className="py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCp(cp);
                                  setCpModalOpen(true);
                                }}
                                aria-label={`Edit CP ${cp.code}`}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: 'cp',
                                    id: cp.id,
                                    label: `${cp.code} (${cp.element})`,
                                    childNote:
                                      childCount > 0
                                        ? `${childCount} TP masih merujuk ke CP ini.`
                                        : undefined,
                                  })
                                }
                                aria-label={`Hapus CP ${cp.code}`}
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
            )
          ) : tab === 'tp' ? (
            filteredTps.length === 0 ? (
              <EmptyState
                icon={<Layers className="h-5 w-5" />}
                title="Belum ada Tujuan Pembelajaran (TP / ATP)"
                description={
                  cps.length === 0
                    ? 'Tambahkan CP resmi terlebih dahulu pada tab CP & Elemen sebelum menyusun TP/ATP.'
                    : 'Tambahkan TP secara manual atau impor Excel untuk menyusun urutan ATP dan alokasi JP.'
                }
                actionLabel={cps.length === 0 ? 'Buka Tab CP & Elemen' : 'Tambah TP Pertama'}
                onAction={() => {
                  if (cps.length === 0) setTab('cp');
                  else openAddModal();
                }}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <tr>
                      <th className="py-3 pr-3">Urut</th>
                      <th className="py-3 pr-4">Kode TP & Relasi</th>
                      <th className="py-3 pr-4">Kelas & Semester</th>
                      <th className="py-3 pr-4">Rumusan Tujuan Pembelajaran</th>
                      <th className="py-3 pr-4 text-right">JP</th>
                      <th className="py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTps.map((tp) => {
                      const parentCp = cpMap.get(tp.curriculumItemId);
                      const matCount = materials.filter((m) => m.learningObjectiveId === tp.id).length;
                      const planCount = plans.filter((p) => p.learningObjectiveId === tp.id).length;
                      return (
                        <tr key={tp.id} className="align-top">
                          <td className="py-3.5 pr-3 font-mono tabular-nums text-slate-500">
                            {tp.atpOrder}
                          </td>
                          <td className="py-3.5 pr-4 whitespace-nowrap">
                            <p className="font-mono font-semibold text-slate-900">{tp.code}</p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {parentCp ? parentCp.code : 'CP terhapus'} · {tp.element}
                            </p>
                          </td>
                          <td className="py-3.5 pr-4 whitespace-nowrap text-slate-700">
                            Kelas {ROMAN_GRADE[tp.grade]} ·{' '}
                            {tp.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
                          </td>
                          <td className="py-3.5 pr-4 text-slate-700 max-w-md leading-relaxed">
                            <p>{tp.description}</p>
                            {tp.sourceReference && (
                              <p className="mt-1 text-xs text-slate-500">Ref: {tp.sourceReference}</p>
                            )}
                          </td>
                          <td className="py-3.5 pr-4 text-right font-mono font-semibold tabular-nums text-toska-700 whitespace-nowrap">
                            {tp.jpAllocation} JP
                          </td>
                          <td className="py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTp(tp);
                                  setTpModalOpen(true);
                                }}
                                aria-label={`Edit TP ${tp.code}`}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: 'tp',
                                    id: tp.id,
                                    label: tp.code,
                                    childNote:
                                      matCount > 0 || planCount > 0
                                        ? `${matCount} materi dan ${planCount} entri Prota/Prosem merujuk ke TP ini.`
                                        : undefined,
                                  })
                                }
                                aria-label={`Hapus TP ${tp.code}`}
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
            )
          ) : tab === 'materi' ? (
            filteredMaterials.length === 0 ? (
              <EmptyState
                title="Belum ada materi pembelajaran"
                description="Catat pokok bahasan dan sumber belajar resmi yang terhubung langsung ke TP/ATP, atau impor cepat dari Excel."
                actionLabel="Tambah Materi"
                onAction={openAddModal}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <tr>
                      <th className="py-3 pr-4">Judul Materi & TP</th>
                      <th className="py-3 pr-4">Kelas & Semester</th>
                      <th className="py-3 pr-4">Ringkasan & Sumber</th>
                      <th className="py-3 pr-4 text-right">JP</th>
                      <th className="py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMaterials.map((mat) => {
                      const tp = tpMap.get(mat.learningObjectiveId);
                      const safeUrl = getSafeHttpUrl(mat.resourceUrl);
                      return (
                        <tr key={mat.id} className="align-top">
                          <td className="py-3.5 pr-4">
                            <p className="font-semibold text-slate-900">{mat.title}</p>
                            <p className="text-xs font-mono text-slate-500 mt-0.5">
                              {tp ? tp.code : 'TP terhapus'} · Fase {mat.phase}
                            </p>
                          </td>
                          <td className="py-3.5 pr-4 whitespace-nowrap text-slate-700">
                            Kelas {ROMAN_GRADE[mat.grade]} ·{' '}
                            {mat.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
                          </td>
                          <td className="py-3.5 pr-4 text-slate-600 max-w-md">
                            {mat.summary && <p className="leading-relaxed">{mat.summary}</p>}
                            {mat.resourceRef && (
                              <p className="mt-1 text-xs text-slate-500">Sumber: {mat.resourceRef}</p>
                            )}
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-center gap-1 text-xs text-toska-700 hover:underline"
                              >
                                Tautan sumber
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </td>
                          <td className="py-3.5 pr-4 text-right font-mono font-semibold tabular-nums text-toska-700 whitespace-nowrap">
                            {mat.jpAllocation} JP
                          </td>
                          <td className="py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMat(mat);
                                  setMatModalOpen(true);
                                }}
                                aria-label={`Edit materi ${mat.title}`}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: 'materi',
                                    id: mat.id,
                                    label: mat.title,
                                  })
                                }
                                aria-label={`Hapus materi ${mat.title}`}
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
            )
          ) : (
            (() => {
              const planList = tab === 'prota' ? filteredProta : filteredProsem;
              const isProta = tab === 'prota';
              if (planList.length === 0) {
                return (
                  <EmptyState
                    icon={
                      isProta ? (
                        <CalendarRange className="h-5 w-5" />
                      ) : (
                        <CalendarDays className="h-5 w-5" />
                      )
                    }
                    title={
                      isProta
                        ? 'Belum ada entri Program Tahunan (Prota)'
                        : 'Belum ada entri Program Semester (Prosem)'
                    }
                    description="Distribusikan alokasi JP dari TP/ATP ke dalam jadwal tahunan atau per bulan/pekan, atau impor cepat dari Excel."
                    actionLabel={isProta ? 'Tambah Prota' : 'Tambah Prosem'}
                    onAction={openAddModal}
                  />
                );
              }
              return (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <tr>
                        <th className="py-3 pr-4">Kelas & Semester</th>
                        <th className="py-3 pr-4">Materi / Pokok Bahasan</th>
                        <th className="py-3 pr-4">TP Terkait</th>
                        <th className="py-3 pr-4">Bulan & Pekan</th>
                        <th className="py-3 pr-4 text-right">JP</th>
                        <th className="py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {planList.map((plan) => {
                        const tp = tpMap.get(plan.learningObjectiveId);
                        return (
                          <tr key={plan.id} className="align-top">
                            <td className="py-3.5 pr-4 whitespace-nowrap text-slate-700">
                              Kelas {ROMAN_GRADE[plan.grade]} ·{' '}
                              {plan.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
                            </td>
                            <td className="py-3.5 pr-4">
                              <p className="font-semibold text-slate-900">{plan.materialTitle}</p>
                              {plan.notes && (
                                <p className="mt-1 text-xs text-slate-500">{plan.notes}</p>
                              )}
                            </td>
                            <td className="py-3.5 pr-4 whitespace-nowrap font-mono text-xs text-slate-600">
                              {tp ? tp.code : 'TP terhapus'}
                            </td>
                            <td className="py-3.5 pr-4 whitespace-nowrap text-slate-700">
                              {plan.month || '-'}
                              {plan.weekRange ? ` · ${plan.weekRange}` : ''}
                            </td>
                            <td className="py-3.5 pr-4 text-right font-mono font-semibold tabular-nums text-toska-700 whitespace-nowrap">
                              {plan.jpAllocation} JP
                            </td>
                            <td className="py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPlanModalType(plan.planType);
                                    setEditingPlan(plan);
                                    setPlanModalOpen(true);
                                  }}
                                  aria-label={`Edit ${plan.planType} ${plan.materialTitle}`}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({
                                      type: plan.planType,
                                      id: plan.id,
                                      label: plan.materialTitle,
                                    })
                                  }
                                  aria-label={`Hapus ${plan.planType} ${plan.materialTitle}`}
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
              );
            })()
          )}
        </div>
      </section>

      {/* Modals */}
      <CurriculumItemModal
        open={cpModalOpen}
        editingItem={editingCp}
        existingItems={cps}
        onClose={() => setCpModalOpen(false)}
        onSubmit={handleSaveCp}
      />

      <LearningObjectiveModal
        open={tpModalOpen}
        editingItem={editingTp}
        curriculumItems={cps}
        existingObjectives={tps}
        defaultGrade={gradeFilter === 'all' ? 1 : gradeFilter}
        defaultSemester={
          semesterFilter === 'all' ? selectedYear.activeSemester : semesterFilter
        }
        onClose={() => setTpModalOpen(false)}
        onSubmit={handleSaveTp}
      />

      <MaterialModal
        open={matModalOpen}
        editingItem={editingMat}
        learningObjectives={tps}
        onClose={() => setMatModalOpen(false)}
        onSubmit={handleSaveMaterial}
      />

      <LearningPlanModal
        open={planModalOpen}
        planType={planModalType}
        editingItem={editingPlan}
        learningObjectives={tps}
        materials={materials}
        onClose={() => setPlanModalOpen(false)}
        onSubmit={handleSavePlan}
      />

      <CurriculumImportModal
        open={importMode !== null}
        mode={importMode || 'cp'}
        curriculumItems={cps}
        learningObjectives={tps}
        materials={materials}
        learningPlans={plans}
        onClose={() => setImportMode(null)}
        onImportCp={handleImportCp}
        onImportTp={handleImportTp}
        onImportMaterials={handleImportMaterials}
        onImportPlans={handleImportPlans}
      />

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Konfirmasi Hapus Data"
        description="Tindakan ini akan menghapus entri kurikulum dari Firestore."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            Yakin ingin menghapus{' '}
            <strong className="font-semibold text-slate-900">{deleteTarget?.label}</strong>?
          </p>
          {deleteTarget?.childNote && (
            <div
              className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
              role="alert"
            >
              Perhatian: {deleteTarget.childNote} Pastikan Anda memperbarui relasinya setelah ini.
            </div>
          )}
          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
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
              {deleting ? 'Menghapus...' : 'Ya, Hapus'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
