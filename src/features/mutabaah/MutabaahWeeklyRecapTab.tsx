import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Filter,
  Home,
  Printer,
  RotateCcw,
  School,
  Search,
  Smartphone,
  User,
  Users,
} from 'lucide-react';
import { EmptyState } from '../../components/StateViews';
import {
  MUTABAAH_CATEGORY_LABELS,
  MUTABAAH_CODE_META,
  MUTABAAH_SOURCE_LABELS,
} from '../../utils/mutabaahUtils';
import {
  WEEKDAY_SHORT_LABELS,
  buildClassRecapSummary,
  buildIndicatorRecapSummary,
  buildPeriodRecapSummary,
  buildStudentWeeklyMatrix,
  computeMutabaahSourceSplit,
  formatShortDayMonth,
  getMonthRange,
  getTodayLocalIso,
  getWeekDatesFromAnchor,
  shiftIsoDate,
} from '../../utils/mutabaahRecapUtils';
import { computeMutabaah3ChannelSplit } from '../../utils/mutabaahHomeUtils';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type {
  AcademicYear,
  ClassRoom,
  CurriculumPhase,
  MutabaahIndicator,
  MutabaahObservationSource,
  MutabaahRecord,
  MutabaahWeeklyViewMode,
  SemesterType,
  Student,
} from '../../types';

interface MutabaahWeeklyRecapTabProps {
  academicYears: AcademicYear[];
  selectedYearId: string;
  onSelectYearId: (yearId: string) => void;
  classes: ClassRoom[];
  students: Student[];
  indicators: MutabaahIndicator[];
  records: MutabaahRecord[];
  pendingOfflineCount: number;
  recordsTruncated: boolean;
  onOpenRecord: (record: MutabaahRecord) => void;
  onOpenHistoryForStudent: (studentId: string) => void;
  onGoToDailyInput: () => void;
}

export function MutabaahWeeklyRecapTab({
  academicYears,
  selectedYearId,
  onSelectYearId,
  classes,
  students,
  indicators,
  records,
  pendingOfflineCount,
  recordsTruncated,
  onOpenRecord,
  onOpenHistoryForStudent,
  onGoToDailyInput,
}: MutabaahWeeklyRecapTabProps) {
  const [viewMode, setViewMode] = useState<MutabaahWeeklyViewMode>('student');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const [semesterFilter, setSemesterFilter] = useState<'all' | SemesterType>('all');
  const [phaseFilter, setPhaseFilter] = useState<'all' | CurriculumPhase>('all');
  const [classFilter, setClassFilter] = useState<string>(classes[0]?.id || 'all');
  const [studentFilter, setStudentFilter] = useState<string>('');
  const [sourceFilter, setSourceFilter] = useState<'all' | MutabaahObservationSource>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'monitored' | 'unmonitored' | 'M' | 'B' | 'BELUM' | 'corrected'
  >('all');
  const [weekAnchor, setWeekAnchor] = useState<string>(getTodayLocalIso());
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [startOverride, setStartOverride] = useState<string>('');
  const [endOverride, setEndOverride] = useState<string>('');
  const [plannedDaysCount, setPlannedDaysCount] = useState<6 | 7>(6);
  const [search, setSearch] = useState('');
  const [periodGroupBy, setPeriodGroupBy] = useState<'day' | 'week'>('day');

  const weekDates = useMemo(() => getWeekDatesFromAnchor(weekAnchor), [weekAnchor]);

  const effectiveRange = useMemo(() => {
    if (startOverride && endOverride && startOverride <= endOverride) {
      return { startDate: startOverride, endDate: endOverride, isCustom: true };
    }
    if (monthFilter) {
      const mRange = getMonthRange(monthFilter);
      if (mRange) return { ...mRange, isCustom: true };
    }
    return { startDate: weekDates[0], endDate: weekDates[6], isCustom: false };
  }, [startOverride, endOverride, monthFilter, weekDates]);

  const filteredClasses = useMemo(
    () =>
      classes.filter((c) => {
        if (phaseFilter !== 'all' && c.phase !== phaseFilter) return false;
        return true;
      }),
    [classes, phaseFilter]
  );

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === classFilter) || null,
    [classes, classFilter]
  );

  const scopedStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        if (s.status !== 'active') return false;
        if (classFilter !== 'all' && s.currentClassId !== classFilter) return false;
        if (phaseFilter !== 'all') {
          const cls = classes.find((c) => c.id === s.currentClassId);
          if (cls?.phase !== phaseFilter) return false;
        }
        if (
          q &&
          !`${s.fullName} ${s.nis} ${s.nisn} ${s.id}`.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [students, classFilter, phaseFilter, classes, search]);

  const activeStudent = useMemo(() => {
    if (studentFilter) {
      const found = scopedStudents.find((s) => s.id === studentFilter);
      if (found) return found;
    }
    return scopedStudents[0] || null;
  }, [scopedStudents, studentFilter]);

  const targetPhase: CurriculumPhase | 'all' = useMemo(() => {
    if (viewMode === 'student' && activeStudent) {
      return classes.find((c) => c.id === activeStudent.currentClassId)?.phase || 'A';
    }
    if (selectedClass) return selectedClass.phase;
    return phaseFilter;
  }, [viewMode, activeStudent, classes, selectedClass, phaseFilter]);

  const scopedIndicators = useMemo(() => {
    const q = search.trim().toLowerCase();
    return indicators
      .filter((i) => {
        if (!i.isActive) return false;
        if (targetPhase !== 'all' && i.phase !== targetPhase) return false;
        if (
          viewMode === 'indicator' &&
          q &&
          !`${i.label} ${MUTABAAH_CATEGORY_LABELS[i.category]}`.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.orderIndex - b.orderIndex || a.label.localeCompare(b.label));
  }, [indicators, targetPhase, viewMode, search]);

  const scopedRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (r.isDeleted) return false;
      if (semesterFilter !== 'all' && r.semester !== semesterFilter) return false;
      if (phaseFilter !== 'all' && r.phase !== phaseFilter) return false;
      if (classFilter !== 'all' && r.classId !== classFilter) return false;
      if (sourceFilter !== 'all' && r.observationSource !== sourceFilter) return false;
      if (r.date < effectiveRange.startDate || r.date > effectiveRange.endDate) return false;
      if (statusFilter === 'M' && r.achievementCode !== 'M') return false;
      if (statusFilter === 'B' && r.achievementCode !== 'B') return false;
      if (statusFilter === 'BELUM' && r.achievementCode !== 'BELUM') return false;
      if (statusFilter === 'corrected' && (r.revisionCount || 1) <= 1) return false;
      if (
        q &&
        !`${r.studentName} ${r.studentId} ${r.className} ${r.indicatorLabel} ${r.date}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    records,
    semesterFilter,
    phaseFilter,
    classFilter,
    sourceFilter,
    effectiveRange,
    statusFilter,
    search,
  ]);

  const activeDaysInRange = useMemo(() => {
    if (!effectiveRange.isCustom) return plannedDaysCount;
    const start = new Date(`${effectiveRange.startDate}T12:00:00Z`);
    const end = new Date(`${effectiveRange.endDate}T12:00:00Z`);
    const diffDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
    return Math.min(diffDays, plannedDaysCount === 6 ? Math.ceil((diffDays * 6) / 7) : diffDays);
  }, [effectiveRange, plannedDaysCount]);

  const statsSplit = useMemo(() => {
    const stuCount = viewMode === 'student' ? (activeStudent ? 1 : 0) : scopedStudents.length;
    const indCount = scopedIndicators.length;
    const planned = stuCount * indCount * activeDaysInRange;
    const sourceRecords =
      viewMode === 'student' && activeStudent
        ? scopedRecords.filter((r) => r.studentId === activeStudent.id)
        : scopedRecords;
    return computeMutabaahSourceSplit(sourceRecords, planned);
  }, [viewMode, activeStudent, scopedStudents.length, scopedIndicators.length, activeDaysInRange, scopedRecords]);

  const channelSplit = useMemo(() => {
    const stuCount = viewMode === 'student' ? (activeStudent ? 1 : 0) : scopedStudents.length;
    const indCount = scopedIndicators.length;
    const planned = stuCount * indCount * activeDaysInRange;
    const sourceRecords =
      viewMode === 'student' && activeStudent
        ? scopedRecords.filter((r) => r.studentId === activeStudent.id)
        : scopedRecords;
    return computeMutabaah3ChannelSplit(sourceRecords, planned);
  }, [viewMode, activeStudent, scopedStudents.length, scopedIndicators.length, activeDaysInRange, scopedRecords]);

  const studentMatrixRows = useMemo(() => {
    if (!activeStudent) return [];
    const rows = buildStudentWeeklyMatrix({
      studentId: activeStudent.id,
      weekDates,
      indicators: scopedIndicators,
      records: scopedRecords,
      plannedDaysCount,
      sourceFilter,
    });
    if (statusFilter === 'monitored') {
      return rows.filter((r) => r.mandiri + r.bimbingan + r.belum > 0);
    }
    if (statusFilter === 'unmonitored') {
      return rows.filter((r) => r.mandiri + r.bimbingan + r.belum === 0);
    }
    return rows;
  }, [activeStudent, weekDates, scopedIndicators, scopedRecords, plannedDaysCount, sourceFilter, statusFilter]);

  const classRecap = useMemo(() => {
    const summary = buildClassRecapSummary({
      students: scopedStudents,
      indicatorsCount: scopedIndicators.length,
      daysCount: activeDaysInRange,
      records: scopedRecords,
      startDate: effectiveRange.startDate,
      endDate: effectiveRange.endDate,
      sourceFilter,
    });
    if (statusFilter === 'monitored') {
      return { ...summary, rows: summary.rows.filter((r) => r.hasAnyRecord) };
    }
    if (statusFilter === 'unmonitored') {
      return { ...summary, rows: summary.rows.filter((r) => !r.hasAnyRecord) };
    }
    return summary;
  }, [
    scopedStudents,
    scopedIndicators.length,
    activeDaysInRange,
    scopedRecords,
    effectiveRange,
    sourceFilter,
    statusFilter,
  ]);

  const indicatorRecapRows = useMemo(
    () =>
      buildIndicatorRecapSummary({
        indicators: scopedIndicators,
        records: scopedRecords,
        plannedStudentsCount: scopedStudents.length,
        daysCount: activeDaysInRange,
        startDate: effectiveRange.startDate,
        endDate: effectiveRange.endDate,
        sourceFilter,
      }),
    [scopedIndicators, scopedRecords, scopedStudents.length, activeDaysInRange, effectiveRange, sourceFilter]
  );

  const periodRows = useMemo(
    () =>
      buildPeriodRecapSummary({
        records: scopedRecords,
        startDate: effectiveRange.startDate,
        endDate: effectiveRange.endDate,
        groupBy: periodGroupBy,
        sourceFilter,
      }),
    [scopedRecords, effectiveRange, periodGroupBy, sourceFilter]
  );

  const activeFilterCount = [
    semesterFilter !== 'all',
    phaseFilter !== 'all',
    sourceFilter !== 'all',
    statusFilter !== 'all',
    monthFilter !== '',
    startOverride !== '' || endOverride !== '',
    search.trim() !== '',
  ].filter(Boolean).length;

  function resetFilters() {
    setSemesterFilter('all');
    setPhaseFilter('all');
    setClassFilter(classes[0]?.id || 'all');
    setStudentFilter('');
    setSourceFilter('all');
    setStatusFilter('all');
    setWeekAnchor(getTodayLocalIso());
    setMonthFilter('');
    setStartOverride('');
    setEndOverride('');
    setSearch('');
  }

  return (
    <div className="space-y-5">
      {/* View Mode Switcher & Mobile Filter Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-1">
          {(
            [
              { id: 'student', label: 'Per Siswa', icon: User },
              { id: 'class', label: 'Rekap Kelas', icon: Users },
              { id: 'indicator', label: 'Per Indikator', icon: Filter },
              { id: 'period', label: 'Per Periode', icon: Calendar },
            ] as const
          ).map((m) => {
            const Icon = m.icon;
            const active = viewMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white text-toska-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileFilterOpen((v) => !v)}
            className="sm:hidden inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <Filter className="h-3.5 w-3.5" />
            Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </button>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filter
          </button>
        </div>
      </div>

      {/* Filters Panel */}
      <div
        className={`${
          mobileFilterOpen ? 'block' : 'hidden'
        } sm:block rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3`}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label htmlFor="recap-year" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Tahun Ajaran
            </label>
            <select
              id="recap-year"
              value={selectedYearId}
              onChange={(e) => onSelectYearId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
            >
              {academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  TA {y.name} ({y.activeSemester === 'ganjil' ? 'Ganjil' : 'Genap'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="recap-semester" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Semester
            </label>
            <select
              id="recap-semester"
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value as 'all' | SemesterType)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Semua Semester</option>
              <option value="ganjil">Ganjil</option>
              <option value="genap">Genap</option>
            </select>
          </div>

          <div>
            <label htmlFor="recap-phase" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Fase
            </label>
            <select
              id="recap-phase"
              value={phaseFilter}
              onChange={(e) => {
                setPhaseFilter(e.target.value as 'all' | CurriculumPhase);
                setStudentFilter('');
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Semua Fase (A, B, C)</option>
              <option value="A">Fase A (Kelas I &amp; II)</option>
              <option value="B">Fase B (Kelas III &amp; IV)</option>
              <option value="C">Fase C (Kelas V &amp; VI)</option>
            </select>
          </div>

          <div>
            <label htmlFor="recap-class" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Kelas
            </label>
            <select
              id="recap-class"
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setStudentFilter('');
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Semua Kelas</option>
              {filteredClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Fase {c.phase})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label htmlFor="recap-search" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Cari Cepat
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="recap-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nama, NIS, kelas, indikator..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="recap-source" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Sumber Pengamatan
            </label>
            <select
              id="recap-source"
              value={sourceFilter}
              onChange={(e) =>
                setSourceFilter(e.target.value as 'all' | MutabaahObservationSource)
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Seluruh Sumber</option>
              {Object.entries(MUTABAAH_SOURCE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="recap-status" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Status Pemantauan
            </label>
            <select
              id="recap-status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as
                    | 'all'
                    | 'monitored'
                    | 'unmonitored'
                    | 'M'
                    | 'B'
                    | 'BELUM'
                    | 'corrected'
                )
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
            >
              <option value="all">Semua Status</option>
              <option value="monitored">Sudah Dipantau</option>
              <option value="unmonitored">Belum Dipantau</option>
              <option value="M">Kode M (Mandiri)</option>
              <option value="B">Kode B (Dengan Bimbingan)</option>
              <option value="BELUM">Kode – (Belum Terlaksana)</option>
              <option value="corrected">Dikoreksi (Rev &gt; 1)</option>
            </select>
          </div>

          <div>
            <label htmlFor="recap-planned" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Hari Direncanakan / Pekan
            </label>
            <select
              id="recap-planned"
              value={plannedDaysCount}
              onChange={(e) => setPlannedDaysCount(Number(e.target.value) as 6 | 7)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
            >
              <option value={6}>6 hari (Sen–Sab)</option>
              <option value={7}>7 hari (Sen–Min)</option>
            </select>
          </div>
        </div>

        {/* Week / Month / Custom Date Range controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-200/70">
          <div>
            <label htmlFor="recap-week" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Pilih Pekan (Sen–Min)
            </label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Pekan sebelumnya"
                onClick={() => {
                  setMonthFilter('');
                  setStartOverride('');
                  setEndOverride('');
                  setWeekAnchor((prev) => shiftIsoDate(prev, -7));
                }}
                className="rounded-lg border border-slate-200 bg-white min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-600 hover:bg-slate-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                id="recap-week"
                type="date"
                value={weekAnchor}
                onChange={(e) => {
                  setMonthFilter('');
                  setStartOverride('');
                  setEndOverride('');
                  setWeekAnchor(e.target.value);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm tabular-nums text-slate-900"
              />
              <button
                type="button"
                aria-label="Pekan berikutnya"
                onClick={() => {
                  setMonthFilter('');
                  setStartOverride('');
                  setEndOverride('');
                  setWeekAnchor((prev) => shiftIsoDate(prev, 7));
                }}
                className="rounded-lg border border-slate-200 bg-white min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-600 hover:bg-slate-50"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="recap-month" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Atau Filter Bulan
            </label>
            <input
              id="recap-month"
              type="month"
              value={monthFilter}
              onChange={(e) => {
                setStartOverride('');
                setEndOverride('');
                setMonthFilter(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm tabular-nums text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="recap-start" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Dari Tanggal
            </label>
            <input
              id="recap-start"
              type="date"
              value={startOverride}
              onChange={(e) => {
                setMonthFilter('');
                setStartOverride(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm tabular-nums text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="recap-end" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Sampai Tanggal
            </label>
            <input
              id="recap-end"
              type="date"
              value={endOverride}
              onChange={(e) => {
                setMonthFilter('');
                setEndOverride(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm tabular-nums text-slate-900"
            />
          </div>
        </div>
      </div>

      {/* Honest Offline / Truncation Notices */}
      {(pendingOfflineCount > 0 || recordsTruncated) && (
        <div className="space-y-2">
          {pendingOfflineCount > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                <strong>{pendingOfflineCount} catatan</strong> masih menunggu sinkronisasi lokal dan{' '}
                <strong>belum dihitung</strong> dalam rekap server final ini. Buka tab{' '}
                <strong>Riwayat &amp; Koreksi</strong> untuk meninjaunya.
              </span>
            </div>
          )}
          {recordsTruncated && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900">
              Menampilkan hingga batas pembacaan halaman saat ini untuk menjaga kuota Spark Plan. Persempit filter kelas/periode jika Anda membutuhkan data lebih spesifik.
            </div>
          )}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-medium text-slate-500">Kode M (Mandiri)</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-toska-700">
            {statsSplit.all.mandiri}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-medium text-slate-500">Kode B (Bimbingan)</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#b45309]">
            {statsSplit.all.bimbingan}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-medium text-slate-500">Kode – (Belum)</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-700">
            {statsSplit.all.belum}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-medium text-slate-500">Belum Dipantau</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-500">
            {statsSplit.all.unmonitored}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 rounded-2xl border border-toska-200 bg-toska-50/50 p-4">
          <p className="text-[11px] font-medium text-toska-900">Keterisian Data</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-toska-800">
            {statsSplit.all.completenessPercent}%
          </p>
          <p className="text-[10px] text-toska-800/80 tabular-nums">
            {statsSplit.all.plannedSlots} slot terencana
          </p>
        </div>
      </div>

      {/* School / Home / Combined Breakdown + Completeness Validation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <p className="font-bold text-slate-900">
              Pemisahan 3 Jalur Sumber (Tanpa Hitung Ganda)
            </p>
            <span className="text-[10px] font-medium text-toska-700">
              Prioritas utama: Rumah
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-2.5">
              <p className="inline-flex items-center gap-1 text-blue-800 font-medium text-[11px]">
                <Smartphone className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                Rumah · HP
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-blue-900 tabular-nums">
                {channelSplit.portal.total}
              </p>
              <p className="text-[10px] text-blue-700/80 tabular-nums">
                M:{channelSplit.portal.mandiri} B:{channelSplit.portal.bimbingan} –:{channelSplit.portal.belum}
              </p>
            </div>
            <div className="rounded-xl border border-toska-100 bg-toska-50/40 p-2.5">
              <p className="inline-flex items-center gap-1 text-toska-800 font-medium text-[11px]">
                <Printer className="h-3.5 w-3.5 text-toska-600 shrink-0" />
                Kartu Cetak
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-toska-900 tabular-nums">
                {channelSplit.printedCard.total}
              </p>
              <p className="text-[10px] text-toska-800/80 tabular-nums">
                M:{channelSplit.printedCard.mandiri} B:{channelSplit.printedCard.bimbingan} –:{channelSplit.printedCard.belum}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <p className="inline-flex items-center gap-1 text-slate-600 font-medium text-[11px]">
                <School className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                Sekolah
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                {channelSplit.school.total}
              </p>
              <p className="text-[10px] text-slate-500 tabular-nums">
                M:{channelSplit.school.mandiri} B:{channelSplit.school.bimbingan} –:{channelSplit.school.belum}
              </p>
            </div>
            <div className="rounded-xl border border-toska-200 bg-white p-2.5">
              <p className="inline-flex items-center gap-1 text-slate-900 font-semibold text-[11px]">
                <Home className="h-3.5 w-3.5 text-toska-600 shrink-0" />
                Gabungan
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-toska-900 tabular-nums">
                {channelSplit.combined.uniqueSlots}
              </p>
              <p className="text-[10px] text-slate-600 tabular-nums">
                M:{channelSplit.combined.mandiri} B:{channelSplit.combined.bimbingan} –:{channelSplit.combined.belum}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Sumber asli tetap tercatat. Kode M, B, dan – tidak dikonversi ke nilai akademik angka.
            {channelSplit.legacyWaliMurid > 0
              ? ` Termasuk ${channelSplit.legacyWaliMurid} catatan lama Wali Murid.`
              : ''}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2 text-xs">
          <p className="font-bold text-slate-900">
            Validasi Kelengkapan ({formatShortDayMonth(effectiveRange.startDate)} –{' '}
            {formatShortDayMonth(effectiveRange.endDate)})
          </p>
          <p className="text-slate-700 tabular-nums leading-relaxed">
            <strong>{classRecap.registeredStudents}</strong> peserta didik aktif terdaftar ·{' '}
            <strong className="text-toska-700">{classRecap.monitoredStudents}</strong> memiliki catatan ·{' '}
            <strong className="text-slate-600">{classRecap.unmonitoredStudents}</strong> belum memiliki catatan ·{' '}
            <strong>{classRecap.overallCompletenessPercent}%</strong> keterisian data.
          </p>
          <p className="text-[11px] text-slate-500">
            Peserta didik yang belum memiliki catatan berstatus <strong>belum dipantau</strong> — tidak pernah diasumsikan tidak melaksanakan pembiasaan.
          </p>
        </div>
      </div>

      {/* VIEW 1: PER PESERTA DIDIK (7-DAY MATRIX) */}
      {viewMode === 'student' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <label htmlFor="recap-student-select" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Pilih Peserta Didik
              </label>
              <select
                id="recap-student-select"
                value={activeStudent?.id || ''}
                onChange={(e) => setStudentFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-toska-600 focus:outline-none"
              >
                {scopedStudents.length === 0 ? (
                  <option value="">Tidak ada peserta didik pada filter ini</option>
                ) : (
                  scopedStudents.map((s) => {
                    const cls = classes.find((c) => c.id === s.currentClassId);
                    return (
                      <option key={s.id} value={s.id}>
                        {s.fullName} {s.nis ? `(${s.nis})` : ''} · {cls?.name || ''}
                      </option>
                    );
                  })
                )}
              </select>
            </div>
            {activeStudent && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenHistoryForStudent(activeStudent.id)}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Lihat Riwayat Lengkap
                </button>
              </div>
            )}
          </div>

          {!activeStudent || studentMatrixRows.length === 0 ? (
            <EmptyState
              icon={<User className="h-5 w-5" />}
              title="Belum ada baris indikator untuk ditampilkan"
              description="Pastikan peserta didik aktif tersedia dan indikator Fase A/B/C telah diaktifkan."
              actionLabel="Buka Input Harian"
              onAction={onGoToDailyInput}
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <strong className="text-slate-900">{activeStudent.fullName}</strong>{' '}
                  <span className="text-slate-500">
                    · {classes.find((c) => c.id === activeStudent.currentClassId)?.name} · Fase{' '}
                    {classes.find((c) => c.id === activeStudent.currentClassId)?.phase}
                  </span>
                </div>
                <span className="font-mono text-slate-600">
                  Pekan {formatIndonesianDate(weekDates[0])} – {formatIndonesianDate(weekDates[6])} ·{' '}
                  {sourceFilter === 'all' ? 'Semua Sumber' : MUTABAAH_SOURCE_LABELS[sourceFilter]}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/40 text-slate-600">
                      <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 text-left font-bold min-w-[210px]">
                        Indikator Aktif
                      </th>
                      {weekDates.map((d, i) => (
                        <th key={d} className="px-2 py-3 text-center font-bold min-w-[54px]">
                          <div>{WEEKDAY_SHORT_LABELS[i]}</div>
                          <div className="font-mono text-[10px] font-normal text-slate-400">
                            {formatShortDayMonth(d)}
                          </div>
                        </th>
                      ))}
                      <th className="px-2 py-3 text-center font-bold text-toska-700">M</th>
                      <th className="px-2 py-3 text-center font-bold text-[#b45309]">B</th>
                      <th className="px-2 py-3 text-center font-bold text-slate-700">–</th>
                      <th className="px-2 py-3 text-center font-bold text-slate-400">Kosong</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {studentMatrixRows.map((row) => (
                      <tr key={row.indicator.id} className="hover:bg-slate-50/50">
                        <td className="sticky left-0 z-10 bg-white px-4 py-3 align-middle border-r border-slate-100">
                          <p className="font-semibold text-slate-900 leading-snug">
                            {row.indicator.label}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {MUTABAAH_CATEGORY_LABELS[row.indicator.category]}
                          </p>
                        </td>
                        {row.cells.map((cell) => {
                          const code = cell.achievementCode;
                          return (
                            <td key={cell.date} className="px-1.5 py-2 text-center align-middle">
                              {cell.primaryRecord ? (
                                <button
                                  type="button"
                                  title={`Buka detail (${MUTABAAH_CODE_META[cell.primaryRecord.achievementCode].label})`}
                                  onClick={() => onOpenRecord(cell.primaryRecord!)}
                                  className={`relative inline-flex h-10 w-10 items-center justify-center rounded-xl border text-sm font-bold transition-transform active:scale-95 ${
                                    code === 'M'
                                      ? 'border-toska-300 bg-toska-50 text-toska-800 hover:bg-toska-100'
                                      : code === 'B'
                                        ? 'border-amber-300 bg-amber-50 text-[#b45309] hover:bg-amber-100'
                                        : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                                  }`}
                                >
                                  {MUTABAAH_CODE_META[cell.primaryRecord.achievementCode].symbol}
                                  {cell.hasConflict && (
                                    <span
                                      aria-label="Perbedaan catatan sekolah dan rumah"
                                      className="sr-only"
                                    >
                                      Beda sumber
                                    </span>
                                  )}
                                  {cell.records.length > 1 && (
                                    <span className="absolute -top-1 -right-1 rounded-full bg-blue-600 px-1 text-[9px] font-mono text-white leading-tight">
                                      {cell.records.length}
                                    </span>
                                  )}
                                </button>
                              ) : (
                                <span
                                  aria-label="Belum dipantau"
                                  title="Belum dipantau"
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-dashed border-slate-200 text-slate-300 text-xs"
                                >
                                  ·
                                </span>
                              )}
                            </td>
                          );
                        })}
                        <td className="px-2 py-2 text-center font-mono font-bold tabular-nums text-toska-700">
                          {row.mandiri}
                        </td>
                        <td className="px-2 py-2 text-center font-mono font-bold tabular-nums text-[#b45309]">
                          {row.bimbingan}
                        </td>
                        <td className="px-2 py-2 text-center font-mono font-bold tabular-nums text-slate-700">
                          {row.belum}
                        </td>
                        <td className="px-2 py-2 text-center font-mono tabular-nums text-slate-400">
                          {row.unmonitored}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                <span><strong>M</strong> = Mandiri</span>
                <span><strong>B</strong> = Dengan bimbingan</span>
                <span><strong>–</strong> = Belum terlaksana</span>
                <span><strong>·</strong> = Belum dipantau (kosong, bukan –)</span>
                <span>Ketuk sel berisi kode untuk melihat detail, koreksi, atau audit trail.</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: REKAP KELAS */}
      {viewMode === 'class' && (
        <div className="space-y-3">
          {classRecap.rows.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="Tidak ada peserta didik pada filter ini"
              description="Periksa filter kelas, fase, status pemantauan, atau kata kunci pencarian."
            />
          ) : (
            <>
              {/* Mobile cards */}
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {classRecap.rows.map((row) => (
                  <div
                    key={row.student.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{row.student.fullName}</p>
                        <p className="text-[11px] text-slate-500">
                          {row.student.nis ? `NIS ${row.student.nis}` : 'Tanpa NIS'} ·{' '}
                          {row.hasAnyRecord ? `${row.completenessPercent}% terisi` : 'Belum dipantau'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setStudentFilter(row.student.id);
                          setViewMode('student');
                        }}
                        className="rounded-lg border border-toska-300 bg-toska-50 px-3 py-1.5 text-xs font-semibold text-toska-800"
                      >
                        Detail 7 Hari
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-2 text-center text-xs font-mono tabular-nums">
                      <div className="rounded-lg bg-toska-50 py-1.5 text-toska-800 font-bold">
                        M: {row.mandiri}
                      </div>
                      <div className="rounded-lg bg-amber-50 py-1.5 text-[#b45309] font-bold">
                        B: {row.bimbingan}
                      </div>
                      <div className="rounded-lg bg-slate-100 py-1.5 text-slate-700 font-bold">
                        –: {row.belum}
                      </div>
                      <div className="rounded-lg border border-dashed border-slate-200 py-1.5 text-slate-500">
                        {row.unmonitored}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block rounded-2xl border border-slate-200 bg-white overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                      <th className="px-4 py-3 text-left font-bold">Peserta Didik</th>
                      <th className="px-3 py-3 text-center font-bold text-toska-700">M</th>
                      <th className="px-3 py-3 text-center font-bold text-[#b45309]">B</th>
                      <th className="px-3 py-3 text-center font-bold text-slate-700">–</th>
                      <th className="px-3 py-3 text-center font-bold text-slate-500">Belum Dipantau</th>
                      <th className="px-3 py-3 text-center font-bold">Sekolah / Rumah</th>
                      <th className="px-3 py-3 text-center font-bold">Keterisian</th>
                      <th className="px-4 py-3 text-right font-bold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classRecap.rows.map((row) => (
                      <tr key={row.student.id} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{row.student.fullName}</p>
                          <p className="text-[11px] text-slate-500">
                            {row.student.nis ? `NIS ${row.student.nis}` : 'Tanpa NIS'}
                            {row.correctedCount > 0 ? ` · ${row.correctedCount} dikoreksi` : ''}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-bold text-toska-700 tabular-nums">
                          {row.mandiri}
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-bold text-[#b45309] tabular-nums">
                          {row.bimbingan}
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-bold text-slate-700 tabular-nums">
                          {row.belum}
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-slate-500 tabular-nums">
                          {row.unmonitored}
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-slate-600 tabular-nums">
                          {row.schoolCount} / {row.homeCount}
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-semibold tabular-nums">
                          {row.hasAnyRecord ? (
                            <span className="text-toska-800">{row.completenessPercent}%</span>
                          ) : (
                            <span className="text-slate-400">Belum dipantau</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setStudentFilter(row.student.id);
                              setViewMode('student');
                            }}
                            className="font-semibold text-toska-700 hover:underline"
                          >
                            Matriks
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenHistoryForStudent(row.student.id)}
                            className="font-medium text-slate-600 hover:underline"
                          >
                            Riwayat
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* VIEW 3: PER INDIKATOR */}
      {viewMode === 'indicator' && (
        <div className="space-y-3">
          {indicatorRecapRows.length === 0 ? (
            <EmptyState
              icon={<Filter className="h-5 w-5" />}
              title="Belum ada indikator pada filter ini"
              description="Pilih fase/kelas lain atau periksa kata kunci pencarian."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {indicatorRecapRows.map((row) => (
                <div
                  key={row.indicator.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-slate-500">
                        Fase {row.indicator.phase} · {MUTABAAH_CATEGORY_LABELS[row.indicator.category]}
                      </p>
                      <h3 className="text-sm font-bold text-slate-900">{row.indicator.label}</h3>
                    </div>
                    {row.needsSupport && (
                      <span className="shrink-0 rounded-lg border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        Perlu pendampingan
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center text-xs font-mono tabular-nums">
                    <div className="rounded-lg bg-toska-50 py-1.5 text-toska-800 font-bold">
                      M: {row.mandiri}
                    </div>
                    <div className="rounded-lg bg-amber-50 py-1.5 text-[#b45309] font-bold">
                      B: {row.bimbingan}
                    </div>
                    <div className="rounded-lg bg-slate-100 py-1.5 text-slate-700 font-bold">
                      –: {row.belum}
                    </div>
                    <div className="rounded-lg border border-dashed border-slate-200 py-1.5 text-slate-500">
                      {row.unmonitored}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {row.studentCount} siswa terpantau · {row.filled} catatan aktif
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 4: PER PERIODE */}
      {viewMode === 'period' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-600">
              Menampilkan rekap periode{' '}
              <strong>
                {formatIndonesianDate(effectiveRange.startDate)} –{' '}
                {formatIndonesianDate(effectiveRange.endDate)}
              </strong>
            </p>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPeriodGroupBy('day')}
                className={`rounded-md px-3 py-1 font-semibold ${
                  periodGroupBy === 'day' ? 'bg-white text-toska-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                Per Hari
              </button>
              <button
                type="button"
                onClick={() => setPeriodGroupBy('week')}
                className={`rounded-md px-3 py-1 font-semibold ${
                  periodGroupBy === 'week' ? 'bg-white text-toska-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                Per Pekan
              </button>
            </div>
          </div>

          {periodRows.length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-5 w-5" />}
              title="Belum ada catatan pada rentang periode ini"
              description="Geser pekan, pilih bulan lain, atau mulai pencatatan pada menu Input Harian."
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                    <th className="px-4 py-3 text-left font-bold">Periode</th>
                    <th className="px-3 py-3 text-center font-bold">Siswa</th>
                    <th className="px-3 py-3 text-center font-bold text-toska-700">M</th>
                    <th className="px-3 py-3 text-center font-bold text-[#b45309]">B</th>
                    <th className="px-3 py-3 text-center font-bold text-slate-700">–</th>
                    <th className="px-3 py-3 text-center font-bold">Sekolah / Rumah</th>
                    <th className="px-4 py-3 text-right font-bold">Total Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {periodRows.map((p) => (
                    <tr key={p.periodKey} className="hover:bg-slate-50/50">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {periodGroupBy === 'day' ? formatIndonesianDate(p.startDate) : p.label}
                      </td>
                      <td className="px-3 py-3 text-center font-mono tabular-nums text-slate-700">
                        {p.studentCount}
                      </td>
                      <td className="px-3 py-3 text-center font-mono font-bold tabular-nums text-toska-700">
                        {p.mandiri}
                      </td>
                      <td className="px-3 py-3 text-center font-mono font-bold tabular-nums text-[#b45309]">
                        {p.bimbingan}
                      </td>
                      <td className="px-3 py-3 text-center font-mono font-bold tabular-nums text-slate-700">
                        {p.belum}
                      </td>
                      <td className="px-3 py-3 text-center font-mono tabular-nums text-slate-600">
                        {p.schoolCount} / {p.homeCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-slate-900">
                        {p.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
