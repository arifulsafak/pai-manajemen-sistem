import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Clock,
  Download,
  FileText,
  Layers,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useToast } from '../../context/ToastContext';
import { listClasses } from '../../repositories/classRepository';
import {
  listCurriculumItems,
  listLearningObjectives,
  listLearningPlans,
  listMaterials,
} from '../../repositories/curriculumRepository';
import {
  createAcademicEvent,
  createLessonModule,
  createTeachingSchedule,
  deleteAcademicEvent,
  deleteLessonModule,
  deleteTeachingSchedule,
  listAcademicEvents,
  listLessonModules,
  listTeachingSchedules,
  updateAcademicEvent,
  updateLessonModule,
  updateTeachingSchedule,
} from '../../repositories/planningRepository';
import { recordAuditLog } from '../../repositories/auditLogRepository';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import { Modal } from '../../components/Modal';
import { AcademicEventModal } from '../../features/planning/AcademicEventModal';
import {
  AcademicEventImportModal,
  type AcademicEventImportResult,
} from '../../features/planning/AcademicEventImportModal';
import { TeachingScheduleModal } from '../../features/planning/TeachingScheduleModal';
import { LessonModuleModal } from '../../features/planning/LessonModuleModal';
import { LessonModulePrintView } from '../../features/planning/LessonModulePrintView';
import {
  DAY_OF_WEEK_LABELS,
  EVENT_CATEGORY_LABELS,
  LESSON_MODULE_STATUS_LABELS,
  ROMAN_GRADE,
} from '../../utils/constants';
import {
  computeScheduleJpSummary,
  countEventDays,
  summarizeCalendarEvents,
} from '../../utils/planningUtils';
import {
  exportAcademicEventsToExcel,
  exportLessonModulesToExcel,
  exportSchedulesToExcel,
} from '../../utils/planningExcel';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type {
  AcademicEvent,
  AcademicEventCategory,
  AcademicEventFormInput,
  ClassRoom,
  CurriculumItem,
  LearningObjective,
  LearningPlan,
  LessonModule,
  LessonModuleFormInput,
  LessonModuleStatus,
  MaterialItem,
  SemesterType,
  TeachingSchedule,
  TeachingScheduleFormInput,
} from '../../types';

type PlanningTab = 'kalender' | 'jadwal' | 'distribusi' | 'modul';

interface DeleteTarget {
  type: 'event' | 'schedule' | 'module';
  id: string;
  label: string;
}

const TABS: { id: PlanningTab; label: string }[] = [
  { id: 'kalender', label: 'Kalender Akademik' },
  { id: 'jadwal', label: 'Jadwal Kelas I–VI' },
  { id: 'distribusi', label: 'Pemetaan Materi & JP' },
  { id: 'modul', label: 'Modul Ajar' },
];

export function PlanningPage() {
  const { user, profile, school } = useAuth();
  const { selectedYear } = useAcademicYears();
  const { showToast } = useToast();

  const schoolId = profile?.schoolId || school?.schoolId || '';
  const academicYearId = selectedYear?.id || '';

  const [tab, setTab] = useState<PlanningTab>('kalender');
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [cps, setCps] = useState<CurriculumItem[]>([]);
  const [tps, setTps] = useState<LearningObjective[]>([]);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [plans, setPlans] = useState<LearningPlan[]>([]);
  const [events, setEvents] = useState<AcademicEvent[]>([]);
  const [schedules, setSchedules] = useState<TeachingSchedule[]>([]);
  const [modules, setModules] = useState<LessonModule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [semesterFilter, setSemesterFilter] = useState<'all' | SemesterType>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AcademicEventCategory>('all');
  const [gradeFilter, setGradeFilter] = useState<'all' | number>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | LessonModuleStatus>('all');

  // Modals / views
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [eventImportModalOpen, setEventImportModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AcademicEvent | null>(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<TeachingSchedule | null>(null);
  const [moduleModalOpen, setModuleModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<LessonModule | null>(null);
  const [printModule, setPrintModule] = useState<LessonModule | null>(null);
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
      const [clsList, cpList, tpList, matList, planList, evList, schList, modList] =
        await Promise.all([
          listClasses(schoolId),
          listCurriculumItems(schoolId, academicYearId),
          listLearningObjectives(schoolId, academicYearId),
          listMaterials(schoolId, academicYearId),
          listLearningPlans(schoolId, academicYearId),
          listAcademicEvents(schoolId, academicYearId),
          listTeachingSchedules(schoolId, academicYearId),
          listLessonModules(schoolId, academicYearId),
        ]);
      setClasses(clsList);
      setCps(cpList);
      setTps(tpList);
      setMaterials(matList);
      setPlans(planList);
      setEvents(evList);
      setSchedules(schList);
      setModules(modList);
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

  const eventSummary = useMemo(
    () =>
      summarizeCalendarEvents(
        semesterFilter === 'all' ? events : events.filter((e) => e.semester === semesterFilter)
      ),
    [events, semesterFilter]
  );

  const jpSummary = useMemo(
    () => computeScheduleJpSummary(schedules, tps, materials, plans, modules, semesterFilter),
    [schedules, tps, materials, plans, modules, semesterFilter]
  );

  const queryText = search.trim().toLowerCase();

  const filteredEvents = useMemo(
    () =>
      events.filter((ev) => {
        if (semesterFilter !== 'all' && ev.semester !== semesterFilter) return false;
        if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false;
        if (queryText && !`${ev.title} ${ev.notes || ''}`.toLowerCase().includes(queryText)) {
          return false;
        }
        return true;
      }),
    [events, semesterFilter, categoryFilter, queryText]
  );

  const filteredSchedules = useMemo(
    () =>
      schedules.filter((s) => {
        if (semesterFilter !== 'all' && s.semester !== semesterFilter) return false;
        if (gradeFilter !== 'all' && s.grade !== gradeFilter) return false;
        if (
          queryText &&
          !`${s.className} ${DAY_OF_WEEK_LABELS[s.dayOfWeek]} ${s.room || ''} ${s.notes || ''}`
            .toLowerCase()
            .includes(queryText)
        ) {
          return false;
        }
        return true;
      }),
    [schedules, semesterFilter, gradeFilter, queryText]
  );

  const filteredModules = useMemo(
    () =>
      modules.filter((m) => {
        if (semesterFilter !== 'all' && m.semester !== semesterFilter) return false;
        if (gradeFilter !== 'all' && m.grade !== gradeFilter) return false;
        if (statusFilter !== 'all' && m.status !== statusFilter) return false;
        if (
          queryText &&
          !`${m.code} ${m.title} ${m.learningGoal} ${m.loveCurriculumThemes.join(' ')}`
            .toLowerCase()
            .includes(queryText)
        ) {
          return false;
        }
        return true;
      }),
    [modules, semesterFilter, gradeFilter, statusFilter, queryText]
  );

  const filteredMaterials = useMemo(
    () =>
      materials.filter((m) => {
        if (semesterFilter !== 'all' && m.semester !== semesterFilter) return false;
        if (gradeFilter !== 'all' && m.grade !== gradeFilter) return false;
        if (queryText && !`${m.title} ${m.summary}`.toLowerCase().includes(queryText)) {
          return false;
        }
        return true;
      }),
    [materials, semesterFilter, gradeFilter, queryText]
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

  async function handleSaveEvent(input: AcademicEventFormInput, editingId?: string) {
    if (!user) return;
    if (editingId) {
      await updateAcademicEvent(schoolId, editingId, user.uid, input);
      await logAction('UPDATE_EVENT', 'academicEvent', editingId, `Memperbarui agenda: ${input.title}`);
      showToast({ type: 'success', title: 'Agenda diperbarui', description: input.title });
    } else {
      const created = await createAcademicEvent(schoolId, academicYearId, user.uid, input);
      await logAction('CREATE_EVENT', 'academicEvent', created.id, `Menambahkan agenda: ${created.title}`);
      showToast({ type: 'success', title: 'Agenda ditambahkan', description: created.title });
    }
    await loadAll();
  }

  async function handleCalendarImported(result: AcademicEventImportResult) {
    const parts: string[] = [];
    if (result.created > 0) parts.push(`${result.created} ditambahkan`);
    if (result.updated > 0) parts.push(`${result.updated} diperbarui`);
    if (result.skipped > 0) parts.push(`${result.skipped} dilewati`);
    if (result.failed > 0) parts.push(`${result.failed} gagal`);
    const summaryText = `Impor kalender (${result.fileName}): ${parts.join(', ')}.`;

    await logAction('IMPORT_EVENTS', 'academicEvent', academicYearId, summaryText);
    await loadAll();

    showToast({
      type: result.failed > 0 ? 'warning' : 'success',
      title: result.failed > 0 ? 'Impor selesai sebagian' : 'Kalender akademik diimpor',
      description: parts.join(', '),
    });
  }

  async function handleSaveSchedule(
    input: TeachingScheduleFormInput,
    classRoom: ClassRoom,
    editingId?: string
  ) {
    if (!user) return;
    const summaryLabel = `${classRoom.name} · ${DAY_OF_WEEK_LABELS[input.dayOfWeek]} ${input.startTime}-${input.endTime}`;
    if (editingId) {
      await updateTeachingSchedule(schoolId, editingId, user.uid, input, classRoom);
      await logAction('UPDATE_SCHEDULE', 'teachingSchedule', editingId, `Memperbarui jadwal: ${summaryLabel}`);
      showToast({ type: 'success', title: 'Jadwal diperbarui', description: summaryLabel });
    } else {
      const created = await createTeachingSchedule(schoolId, academicYearId, user.uid, input, classRoom);
      await logAction('CREATE_SCHEDULE', 'teachingSchedule', created.id, `Menambahkan jadwal: ${summaryLabel}`);
      showToast({ type: 'success', title: 'Jadwal ditambahkan', description: summaryLabel });
    }
    await loadAll();
  }

  async function handleSaveModule(
    input: LessonModuleFormInput,
    linkedTp: LearningObjective,
    editingId?: string
  ) {
    if (!user) return;
    if (editingId) {
      await updateLessonModule(schoolId, editingId, user.uid, input, linkedTp);
      await logAction('UPDATE_MODULE', 'lessonModule', editingId, `Memperbarui modul ajar: ${input.code} ${input.title}`);
      showToast({ type: 'success', title: 'Modul ajar diperbarui', description: input.title });
    } else {
      const created = await createLessonModule(schoolId, academicYearId, user.uid, input, linkedTp);
      await logAction('CREATE_MODULE', 'lessonModule', created.id, `Menyusun modul ajar: ${created.code} ${created.title}`);
      showToast({ type: 'success', title: 'Modul ajar disimpan', description: created.title });
    }
    await loadAll();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'event') {
        await deleteAcademicEvent(schoolId, deleteTarget.id);
        await logAction('DELETE_EVENT', 'academicEvent', deleteTarget.id, `Menghapus agenda: ${deleteTarget.label}`);
      } else if (deleteTarget.type === 'schedule') {
        await deleteTeachingSchedule(schoolId, deleteTarget.id);
        await logAction('DELETE_SCHEDULE', 'teachingSchedule', deleteTarget.id, `Menghapus jadwal: ${deleteTarget.label}`);
      } else {
        await deleteLessonModule(schoolId, deleteTarget.id);
        await logAction('DELETE_MODULE', 'lessonModule', deleteTarget.id, `Menghapus modul ajar: ${deleteTarget.label}`);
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

  function handleExport() {
    const yrLabel = selectedYear?.name || 'ta';
    const gradeRows = [1, 2, 3, 4, 5, 6].map((g) => jpSummary.byGrade[g]);
    if (tab === 'kalender') {
      exportAcademicEventsToExcel(filteredEvents, yrLabel);
    } else if (tab === 'jadwal' || tab === 'distribusi') {
      exportSchedulesToExcel(filteredSchedules, gradeRows, yrLabel);
    } else {
      exportLessonModulesToExcel(filteredModules, cps, tps, yrLabel);
    }
  }

  function openAddModal() {
    if (tab === 'kalender') {
      setEditingEvent(null);
      setEventModalOpen(true);
    } else if (tab === 'jadwal' || tab === 'distribusi') {
      if (classes.length === 0) {
        showToast({
          type: 'warning',
          title: 'Data kelas belum tersedia',
          description: 'Tambahkan rombongan belajar terlebih dahulu pada menu Peserta Didik.',
        });
        return;
      }
      setEditingSchedule(null);
      setScheduleModalOpen(true);
    } else {
      if (cps.length === 0 || tps.length === 0) {
        showToast({
          type: 'warning',
          title: 'Data CP/TP belum tersedia',
          description: 'Tambahkan CP dan TP pada menu Kurikulum & TP sebelum menyusun modul ajar.',
        });
        return;
      }
      setEditingModule(null);
      setModuleModalOpen(true);
    }
  }

  if (!selectedYear) {
    return (
      <div className="space-y-6">
        <header>
          <p className="text-xs font-medium text-slate-500">Perencanaan Pembelajaran · SDN 3 Genteng Wetan</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Perencanaan Pembelajaran PAI
          </h1>
        </header>
        <EmptyState
          icon={<Calendar className="h-5 w-5" />}
          title="Belum ada tahun ajaran aktif"
          description="Pilih atau buat tahun ajaran terlebih dahulu pada menu Tahun Ajaran untuk mulai menyusun kalender, jadwal, dan modul ajar."
        />
      </div>
    );
  }

  // Dedicated full-page printable view for a selected Modul Ajar
  if (printModule) {
    return (
      <LessonModulePrintView
        moduleItem={printModule}
        school={school}
        academicYear={selectedYear}
        cp={cpMap.get(printModule.curriculumItemId)}
        tp={tpMap.get(printModule.learningObjectiveId)}
        onBack={() => setPrintModule(null)}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 print:hidden">
        <div>
          <p className="text-xs font-medium text-slate-500">
            TA {selectedYear.name} · {selectedYear.curriculumType} · Semester{' '}
            {selectedYear.activeSemester === 'ganjil' ? 'Ganjil' : 'Genap'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Perencanaan Pembelajaran PAI
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kalender akademik, jadwal kelas I–VI, distribusi JP, dan modul ajar Pembelajaran Mendalam & Kurikulum Berbasis Cinta.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4 text-slate-600" />
            Cetak
          </button>
          {tab === 'kalender' && (
            <button
              type="button"
              onClick={() => setEventImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              <Upload className="h-4 w-4 text-toska-600" />
              Impor Excel
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-slate-600" />
            Ekspor
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700"
          >
            <Plus className="h-4 w-4" />
            {tab === 'kalender'
              ? 'Tambah Agenda'
              : tab === 'modul'
                ? 'Susun Modul Ajar'
                : 'Tambah Jadwal'}
          </button>
        </div>
      </section>

      {/* Print letterhead when printing list tabs */}
      <header className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-600">
          {TABS.find((t) => t.id === tab)?.label} — Pendidikan Agama Islam
        </p>
        <h2 className="text-lg font-bold text-slate-900">
          {school?.name || 'SDN 3 Genteng Wetan'} · NPSN {school?.npsn || '20525366'}
        </h2>
        <p className="text-xs text-slate-600">
          Tahun Ajaran {selectedYear.name} · {selectedYear.curriculumType}
        </p>
      </header>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Agenda Kalender</p>
            <Calendar className="h-4 w-4 text-toska-600" />
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {eventSummary.totalEvents}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {eventSummary.effectiveDays} hr efektif · {eventSummary.nonTeachingDays} hr libur/non-rutin
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Beban Jadwal / Minggu</p>
            <Clock className="h-4 w-4 text-[#2563eb]" />
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {jpSummary.totalWeeklyJp} JP
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {jpSummary.totalSlots} slot kelas I–VI
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Materi Terpetakan</p>
            <Layers className="h-4 w-4 text-[#d97706]" />
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {materials.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {tps.length} TP · {cps.length} CP sumber
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Modul Ajar PAI</p>
            <BookOpen className="h-4 w-4 text-[#e16152]" />
          </div>
          <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {modules.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {modules.filter((m) => m.status === 'ready').length} siap ajar ·{' '}
            {modules.filter((m) => m.status === 'draft').length} draf
          </p>
        </div>
      </section>

      {/* Main Workspace */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden print:border-0 print:rounded-none">
        <div className="print:hidden flex items-center justify-between gap-4 border-b border-slate-200 px-4 sm:px-6 overflow-x-auto">
          <div role="tablist" aria-label="Bagian perencanaan pembelajaran" className="flex items-center gap-1">
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.id)}
                  className={`relative px-3.5 py-3.5 text-sm font-medium whitespace-nowrap transition-colors ${
                    active ? 'text-toska-700' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-t bg-toska-600" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Filter Bar */}
        <div className="print:hidden flex flex-wrap items-center gap-2.5 border-b border-slate-100 bg-slate-50/50 px-4 sm:px-6 py-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <label htmlFor="planning-search" className="sr-only">
              Cari perencanaan
            </label>
            <input
              id="planning-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari agenda, kelas, materi, atau modul ajar..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
          </div>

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

          {tab === 'kalender' && (
            <select
              aria-label="Filter kategori agenda"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | AcademicEventCategory)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Semua Kategori</option>
              {Object.entries(EVENT_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          )}

          {tab !== 'kalender' && (
            <select
              aria-label="Filter kelas"
              value={gradeFilter}
              onChange={(e) =>
                setGradeFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Semua Kelas</option>
              {[1, 2, 3, 4, 5, 6].map((g) => (
                <option key={g} value={g}>
                  Kelas {ROMAN_GRADE[g]}
                </option>
              ))}
            </select>
          )}

          {tab === 'modul' && (
            <select
              aria-label="Filter status modul"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | LessonModuleStatus)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Semua Status</option>
              {Object.entries(LESSON_MODULE_STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 print:p-0">
          {loading ? (
            <TableSkeleton rows={5} />
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadAll()} />
          ) : tab === 'kalender' ? (
            filteredEvents.length === 0 ? (
              <div className="space-y-3">
                <EmptyState
                  icon={<Calendar className="h-5 w-5" />}
                  title="Belum ada agenda kalender akademik"
                  description="Catat hari efektif, asesmen, libur, dan kegiatan keagamaan sesuai kalender resmi sekolah atau dinas, atau impor langsung memakai templat Excel."
                  actionLabel="Tambah Agenda Pertama"
                  onAction={openAddModal}
                />
                <div className="flex justify-center print:hidden">
                  <button
                    type="button"
                    onClick={() => setEventImportModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Upload className="h-4 w-4 text-toska-600" />
                    Impor dari Templat Excel
                  </button>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <tr>
                      <th className="py-3 pr-4">Rentang Tanggal</th>
                      <th className="py-3 pr-4">Agenda / Kegiatan</th>
                      <th className="py-3 pr-4">Kategori & Semester</th>
                      <th className="py-3 pr-4 text-right">Durasi</th>
                      <th className="py-3 text-right print:hidden">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEvents.map((ev) => (
                      <tr key={ev.id} className="align-top">
                        <td className="py-3.5 pr-4 whitespace-nowrap text-xs font-mono tabular-nums text-slate-700">
                          {formatIndonesianDate(ev.startDate)}
                          {ev.endDate !== ev.startDate && ` – ${formatIndonesianDate(ev.endDate)}`}
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="font-semibold text-slate-900">{ev.title}</p>
                          {(ev.affectsTeaching || ev.notes) && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              {ev.affectsTeaching ? 'Mengurangi jam efektif' : ''}
                              {ev.affectsTeaching && ev.notes ? ' · ' : ''}
                              {ev.notes || ''}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 whitespace-nowrap text-slate-700">
                          {EVENT_CATEGORY_LABELS[ev.category]} ·{' '}
                          {ev.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
                        </td>
                        <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {countEventDays(ev.startDate, ev.endDate)} hr
                        </td>
                        <td className="py-3.5 text-right whitespace-nowrap print:hidden">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEvent(ev);
                                setEventModalOpen(true);
                              }}
                              aria-label={`Edit agenda ${ev.title}`}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({ type: 'event', id: ev.id, label: ev.title })
                              }
                              aria-label={`Hapus agenda ${ev.title}`}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#e16152]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : tab === 'jadwal' ? (
            filteredSchedules.length === 0 ? (
              <EmptyState
                icon={<Clock className="h-5 w-5" />}
                title="Belum ada jadwal mengajar PAI"
                description="Atur jadwal tatap muka kelas I–VI per hari dan jam pelajaran dengan pemeriksaan bentrok otomatis."
                actionLabel="Tambah Jadwal Pertama"
                onAction={openAddModal}
              />
            ) : (
              <div className="space-y-5">
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {[1, 2, 3, 4, 5, 6].map((day) => (
                    <div
                      key={day}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                    >
                      <p className="text-xs font-semibold text-slate-700">
                        {DAY_OF_WEEK_LABELS[day]}
                      </p>
                      <p className="mt-1 font-mono text-sm font-bold tabular-nums text-toska-700">
                        {jpSummary.byDay[day] || 0} JP
                      </p>
                    </div>
                  ))}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <tr>
                        <th className="py-3 pr-4">Hari</th>
                        <th className="py-3 pr-4">Waktu</th>
                        <th className="py-3 pr-4">Kelas & Fase</th>
                        <th className="py-3 pr-4">Semester & Ruang</th>
                        <th className="py-3 pr-4 text-right">JP</th>
                        <th className="py-3 text-right print:hidden">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredSchedules.map((s) => (
                        <tr key={s.id} className="align-top">
                          <td className="py-3.5 pr-4 font-semibold text-slate-900 whitespace-nowrap">
                            {DAY_OF_WEEK_LABELS[s.dayOfWeek]}
                          </td>
                          <td className="py-3.5 pr-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {s.startTime}–{s.endTime}
                          </td>
                          <td className="py-3.5 pr-4 whitespace-nowrap text-slate-800">
                            {s.className} · Fase {s.phase}
                          </td>
                          <td className="py-3.5 pr-4 text-xs text-slate-600">
                            {s.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
                            {s.room ? ` · ${s.room}` : ''}
                            {s.notes ? ` · ${s.notes}` : ''}
                          </td>
                          <td className="py-3.5 pr-4 text-right font-mono font-semibold tabular-nums text-toska-700 whitespace-nowrap">
                            {s.jpCount} JP
                          </td>
                          <td className="py-3.5 text-right whitespace-nowrap print:hidden">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSchedule(s);
                                  setScheduleModalOpen(true);
                                }}
                                aria-label={`Edit jadwal ${s.className}`}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: 'schedule',
                                    id: s.id,
                                    label: `${s.className} (${DAY_OF_WEEK_LABELS[s.dayOfWeek]} ${s.startTime})`,
                                  })
                                }
                                aria-label={`Hapus jadwal ${s.className}`}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#e16152]"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          ) : tab === 'distribusi' ? (
            <div className="space-y-6">
              <div>
                <h2 className="text-sm font-bold text-slate-900 mb-3">
                  Rekapitulasi Distribusi JP Kelas I–VI
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <tr>
                        <th className="py-3 pr-4">Kelas</th>
                        <th className="py-3 pr-4 text-right">Jadwal / Minggu</th>
                        <th className="py-3 pr-4 text-right">JP TP / ATP</th>
                        <th className="py-3 pr-4 text-right">JP Prota</th>
                        <th className="py-3 pr-4 text-right">JP Prosem</th>
                        <th className="py-3 pr-4 text-right">Materi</th>
                        <th className="py-3 text-right">Modul Ajar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {[1, 2, 3, 4, 5, 6].map((g) => {
                        const row = jpSummary.byGrade[g];
                        return (
                          <tr key={g}>
                            <td className="py-3 pr-4 font-sans font-semibold text-slate-900">
                              Kelas {ROMAN_GRADE[g]}
                            </td>
                            <td className="py-3 pr-4 text-right text-toska-700 font-semibold">
                              {row.weeklyScheduleJp} JP
                            </td>
                            <td className="py-3 pr-4 text-right text-slate-700">{row.tpJp} JP</td>
                            <td className="py-3 pr-4 text-right text-slate-700">{row.protaJp} JP</td>
                            <td className="py-3 pr-4 text-right text-slate-700">{row.prosemJp} JP</td>
                            <td className="py-3 pr-4 text-right text-slate-700">{row.materialCount}</td>
                            <td className="py-3 text-right text-slate-700">
                              {row.moduleCount} ({row.moduleJp} JP)
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h2 className="text-sm font-bold text-slate-900 mb-3">
                  Pemetaan Materi Terhubung Kurikulum
                </h2>
                {filteredMaterials.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Belum ada materi untuk filter yang dipilih. Tambahkan materi melalui menu Kurikulum & TP.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4">
                    {filteredMaterials.map((m) => {
                      const tp = tpMap.get(m.learningObjectiveId);
                      const modCount = modules.filter((mod) => mod.materialId === m.id).length;
                      return (
                        <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{m.title}</p>
                            <p className="text-xs text-slate-500">
                              Kelas {ROMAN_GRADE[m.grade]} · {m.semester === 'ganjil' ? 'Ganjil' : 'Genap'} ·{' '}
                              {tp ? `TP ${tp.code}` : 'TP tidak ditemukan'} · {modCount} modul ajar
                            </p>
                          </div>
                          <span className="font-mono text-xs font-semibold tabular-nums text-toska-700">
                            {m.jpAllocation} JP
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          ) : filteredModules.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Belum ada Modul Ajar PAI"
              description={
                cps.length === 0 || tps.length === 0
                  ? 'Tambahkan CP dan TP pada menu Kurikulum & TP terlebih dahulu, lalu susun modul ajar di sini.'
                  : 'Susun modul ajar lengkap dengan kegiatan pendahuluan-inti-penutup, asesmen, diferensiasi, pembelajaran mendalam, dan Kurikulum Berbasis Cinta.'
              }
              actionLabel="Susun Modul Ajar Pertama"
              onAction={openAddModal}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredModules.map((mod) => {
                const tp = tpMap.get(mod.learningObjectiveId);
                return (
                  <article
                    key={mod.id}
                    className="print-avoid-break rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-mono text-slate-500 tabular-nums">
                            {mod.code} · Kelas {ROMAN_GRADE[mod.grade]} · Fase {mod.phase} ·{' '}
                            {mod.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
                          </p>
                          <h3 className="mt-0.5 text-base font-bold text-slate-900 leading-snug">
                            {mod.title}
                          </h3>
                        </div>
                        <span className="text-xs font-semibold text-toska-700 whitespace-nowrap">
                          {LESSON_MODULE_STATUS_LABELS[mod.status]}
                        </span>
                      </div>

                      <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                        {mod.learningGoal || 'Tujuan pembelajaran belum diisi.'}
                      </p>

                      <p className="text-xs text-slate-500 tabular-nums">
                        {mod.jpAllocation} JP · {mod.meetingCount} pertemuan
                        {tp ? ` · ${tp.code}` : ''}
                        {mod.loveCurriculumThemes.length > 0
                          ? ` · KBC: ${mod.loveCurriculumThemes.length} tema`
                          : ''}
                      </p>
                    </div>

                    <div className="print:hidden flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() => setPrintModule(mod)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <Printer className="h-3.5 w-3.5 text-toska-600" />
                        Cetak / Pratinjau
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingModule(mod);
                          setModuleModalOpen(true);
                        }}
                        aria-label={`Edit modul ${mod.title}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            type: 'module',
                            id: mod.id,
                            label: `${mod.code} — ${mod.title}`,
                          })
                        }
                        aria-label={`Hapus modul ${mod.title}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#e16152]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Modals */}
      <AcademicEventModal
        open={eventModalOpen}
        editingItem={editingEvent}
        defaultSemester={
          semesterFilter === 'all' ? selectedYear.activeSemester : semesterFilter
        }
        onClose={() => setEventModalOpen(false)}
        onSubmit={handleSaveEvent}
      />

      <AcademicEventImportModal
        open={eventImportModalOpen}
        schoolId={schoolId}
        academicYearId={academicYearId}
        yearName={selectedYear.name}
        actorUid={user?.uid || ''}
        existingEvents={events}
        defaultSemester={
          semesterFilter === 'all' ? selectedYear.activeSemester : semesterFilter
        }
        onClose={() => setEventImportModalOpen(false)}
        onImported={handleCalendarImported}
      />

      <TeachingScheduleModal
        open={scheduleModalOpen}
        editingItem={editingSchedule}
        classes={classes}
        existingSchedules={schedules}
        defaultSemester={
          semesterFilter === 'all' ? selectedYear.activeSemester : semesterFilter
        }
        onClose={() => setScheduleModalOpen(false)}
        onSubmit={handleSaveSchedule}
      />

      <LessonModuleModal
        open={moduleModalOpen}
        editingItem={editingModule}
        existingModules={modules}
        curriculumItems={cps}
        learningObjectives={tps}
        materials={materials}
        classes={classes}
        onClose={() => setModuleModalOpen(false)}
        onSubmit={handleSaveModule}
      />

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Konfirmasi Hapus Data"
        description="Data yang dihapus tidak dapat dikembalikan."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            Yakin ingin menghapus{' '}
            <strong className="font-semibold text-slate-900">{deleteTarget?.label}</strong>?
          </p>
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
