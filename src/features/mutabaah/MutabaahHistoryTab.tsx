import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  History,
  RotateCcw,
  Search,
} from 'lucide-react';
import { EmptyState } from '../../components/StateViews';
import {
  MUTABAAH_CODE_META,
  MUTABAAH_LOCATION_LABELS,
  MUTABAAH_SOURCE_LABELS,
} from '../../utils/mutabaahUtils';
import {
  MUTABAAH_CHANGE_ACTION_LABELS,
  MUTABAAH_STATUS_META,
  buildMutabaahHistoryList,
  getTodayLocalIso,
  type MutabaahHistoryEntry,
} from '../../utils/mutabaahRecapUtils';
import { formatIndonesianDate, toMillis } from '../../utils/syncLogic';
import type {
  ClassRoom,
  CurriculumPhase,
  MutabaahChangeLog,
  MutabaahHistoryPeriod,
  MutabaahLocation,
  MutabaahObservationSource,
  MutabaahRecord,
  MutabaahRecordStatusLabel,
  OfflineQueueItem,
  SemesterType,
  Student,
} from '../../types';

interface MutabaahHistoryTabProps {
  academicYearId: string;
  classes: ClassRoom[];
  students: Student[];
  records: MutabaahRecord[];
  changeLogs: MutabaahChangeLog[];
  syncItems: OfflineQueueItem[];
  initialStudentFilter?: string;
  onSelectEntry: (entry: MutabaahHistoryEntry) => void;
}

function formatDateTime(value: unknown): string {
  const ms = toMillis(value as never);
  if (!ms) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function MutabaahHistoryTab({
  academicYearId,
  classes,
  students,
  records,
  changeLogs,
  syncItems,
  initialStudentFilter = 'all',
  onSelectEntry,
}: MutabaahHistoryTabProps) {
  const [subView, setSubView] = useState<'records' | 'audit'>('records');
  const [period, setPeriod] = useState<MutabaahHistoryPeriod>('year');
  const [anchorDate, setAnchorDate] = useState<string>(getTodayLocalIso());
  const [semesterFilter, setSemesterFilter] = useState<'all' | SemesterType>('all');
  const [phaseFilter, setPhaseFilter] = useState<'all' | CurriculumPhase>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [studentFilter, setStudentFilter] = useState<string>(initialStudentFilter);
  const [sourceFilter, setSourceFilter] = useState<'all' | MutabaahObservationSource>('all');
  const [locationFilter, setLocationFilter] = useState<'all' | MutabaahLocation>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MutabaahRecordStatusLabel>('all');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [includeDeleted, setIncludeDeleted] = useState(true);

  const visibleStudents = useMemo(
    () =>
      students
        .filter((s) => classFilter === 'all' || s.currentClassId === classFilter)
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [students, classFilter]
  );

  const entries = useMemo(
    () =>
      buildMutabaahHistoryList({
        records,
        syncItems,
        academicYearId,
        semesterFilter,
        phaseFilter,
        classFilter,
        studentFilter,
        sourceFilter,
        locationFilter,
        statusFilter,
        period,
        anchorDate,
        search,
        sortOrder,
        includeDeleted,
      }),
    [
      records,
      syncItems,
      academicYearId,
      semesterFilter,
      phaseFilter,
      classFilter,
      studentFilter,
      sourceFilter,
      locationFilter,
      statusFilter,
      period,
      anchorDate,
      search,
      sortOrder,
      includeDeleted,
    ]
  );

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return changeLogs.filter((log) => {
      if (classFilter !== 'all' && log.classId !== classFilter) return false;
      if (studentFilter !== 'all' && log.studentId !== studentFilter) return false;
      if (
        q &&
        !`${log.studentName} ${log.indicatorLabel} ${log.actorName} ${log.reason} ${log.previousValue} ${log.newValue}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [changeLogs, classFilter, studentFilter, search]);

  function resetFilters() {
    setPeriod('year');
    setAnchorDate(getTodayLocalIso());
    setSemesterFilter('all');
    setPhaseFilter('all');
    setClassFilter('all');
    setStudentFilter('all');
    setSourceFilter('all');
    setLocationFilter('all');
    setStatusFilter('all');
    setSearch('');
    setIncludeDeleted(true);
  }

  return (
    <div className="space-y-4">
      {/* Sub-view switch & sort */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setSubView('records')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              subView === 'records'
                ? 'bg-white text-toska-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Riwayat Catatan ({entries.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('audit')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              subView === 'audit'
                ? 'bg-white text-toska-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Audit Perubahan ({filteredLogs.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {subView === 'records' && (
            <button
              type="button"
              onClick={() => setSortOrder((s) => (s === 'newest' ? 'oldest' : 'newest'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowDownUp className="h-3.5 w-3.5" />
              {sortOrder === 'newest' ? 'Terbaru' : 'Terlama'}
            </button>
          )}
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <label htmlFor="hist-search" className="sr-only">
              Cari riwayat
            </label>
            <input
              id="hist-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari siswa, indikator, catatan..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter kelas riwayat"
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setStudentFilter('all');
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="all">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} (Fase {c.phase})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter peserta didik riwayat"
            value={studentFilter}
            onChange={(e) => setStudentFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="all">Semua Peserta Didik</option>
            {visibleStudents.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} {s.nis ? `(${s.nis})` : ''}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter fase riwayat"
            value={phaseFilter}
            onChange={(e) => setPhaseFilter(e.target.value as 'all' | CurriculumPhase)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="all">Semua Fase</option>
            <option value="A">Fase A</option>
            <option value="B">Fase B</option>
            <option value="C">Fase C</option>
          </select>
        </div>

        {subView === 'records' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-200/70">
            <select
              aria-label="Periode riwayat"
              value={period}
              onChange={(e) => setPeriod(e.target.value as MutabaahHistoryPeriod)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="daily">Harian</option>
              <option value="weekly">Mingguan</option>
              <option value="monthly">Bulanan</option>
              <option value="semester">Semester</option>
              <option value="year">Tahun Ajaran</option>
            </select>

            {(period === 'daily' || period === 'weekly' || period === 'monthly') && (
              <input
                aria-label="Tanggal acuan riwayat"
                type={period === 'monthly' ? 'month' : 'date'}
                value={period === 'monthly' ? anchorDate.slice(0, 7) : anchorDate}
                onChange={(e) =>
                  setAnchorDate(
                    period === 'monthly' ? `${e.target.value}-01` : e.target.value
                  )
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums text-slate-900"
              />
            )}

            <select
              aria-label="Filter semester riwayat"
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value as 'all' | SemesterType)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="all">Semua Semester</option>
              <option value="ganjil">Ganjil</option>
              <option value="genap">Genap</option>
            </select>

            <select
              aria-label="Filter sumber riwayat"
              value={sourceFilter}
              onChange={(e) =>
                setSourceFilter(e.target.value as 'all' | MutabaahObservationSource)
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="all">Semua Sumber</option>
              {Object.entries(MUTABAAH_SOURCE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter lokasi riwayat"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value as 'all' | MutabaahLocation)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="all">Sekolah &amp; Rumah</option>
              {Object.entries(MUTABAAH_LOCATION_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter status catatan"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | MutabaahRecordStatusLabel)
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="all">Semua Status</option>
              {Object.entries(MUTABAAH_STATUS_META).map(([k, meta]) => (
                <option key={k} value={k}>
                  {meta.label}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer px-1">
              <input
                type="checkbox"
                checked={includeDeleted}
                onChange={(e) => setIncludeDeleted(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-toska-600 focus:ring-toska-600"
              />
              Tampilkan catatan dibatalkan
            </label>
          </div>
        )}
      </div>

      {/* Sub-view 1: Record History List */}
      {subView === 'records' &&
        (entries.length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title="Belum ada riwayat Mutaba'ah pada filter ini"
            description="Coba ubah rentang periode, kelas, atau peserta didik."
          />
        ) : (
          <div className="space-y-2.5">
            {entries.map((entry) => {
              const r = entry.record;
              const codeMeta = MUTABAAH_CODE_META[r.achievementCode];
              const statusMeta = MUTABAAH_STATUS_META[entry.status];
              return (
                <button
                  key={`${r.id}-${entry.isLocalOnly ? 'local' : 'srv'}`}
                  type="button"
                  onClick={() => onSelectEntry(entry)}
                  className={`w-full text-left rounded-2xl border bg-white p-4 transition-colors hover:border-toska-300 hover:bg-toska-50/20 space-y-2 ${
                    r.isDeleted ? 'border-slate-200 opacity-75' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-slate-500">
                        {formatIndonesianDate(r.date)} · {r.className} · Fase {r.phase}
                      </p>
                      <h3 className="text-sm font-bold text-slate-900">
                        {r.studentName}{' '}
                        <span className="font-normal text-slate-500">— {r.indicatorLabel}</span>
                      </h3>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border text-sm font-bold ${
                          r.achievementCode === 'M'
                            ? 'border-toska-300 bg-toska-50 text-toska-800'
                            : r.achievementCode === 'B'
                              ? 'border-amber-300 bg-amber-50 text-[#b45309]'
                              : 'border-slate-300 bg-slate-100 text-slate-700'
                        }`}
                      >
                        {codeMeta.symbol}
                      </span>
                      <span
                        className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>
                  </div>

                  {r.notes && (
                    <p className="text-xs text-slate-700 leading-relaxed line-clamp-2">
                      {r.notes}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-slate-500">
                    <span>
                      {MUTABAAH_LOCATION_LABELS[r.location]} ·{' '}
                      {MUTABAAH_SOURCE_LABELS[r.observationSource]} · Pengisi: {r.recordedByName}
                    </span>
                    <span className="font-mono">
                      {entry.isLocalOnly
                        ? 'Antrean perangkat lokal'
                        : formatDateTime(r.updatedAt || r.createdAt)}
                      {r.revisionCount > 1 ? ` · rev ${r.revisionCount}` : ''}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ))}

      {/* Sub-view 2: Immutable Audit Trail */}
      {subView === 'audit' &&
        (filteredLogs.length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title="Belum ada log perubahan tercatat"
            description="Setiap pencatatan, koreksi, pemindahan tanggal/indikator, dan pembatalan lunak otomatis direkam secara permanen di sini."
          />
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
            {filteredLogs.map((log) => (
              <div key={log.id} className="p-4 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {MUTABAAH_CHANGE_ACTION_LABELS[log.action]} · {log.studentName}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {formatDateTime(log.createdAt)}
                  </span>
                </div>
                <p className="text-slate-600">
                  {log.indicatorLabel} ({formatIndonesianDate(log.date)}) · Oleh{' '}
                  <strong>{log.actorName}</strong> ({log.actorRole})
                </p>
                {log.reason && (
                  <p className="text-slate-700">
                    <strong>Alasan:</strong> {log.reason}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
                  <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-slate-600">
                    <span className="font-semibold block text-slate-500">Sebelum</span>
                    {log.previousValue}
                  </div>
                  <div className="rounded-lg bg-toska-50/70 px-2.5 py-1.5 text-toska-900">
                    <span className="font-semibold block text-toska-700">Sesudah</span>
                    {log.newValue}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ))}
    </div>
  );
}
