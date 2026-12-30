import { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { AcademicYearModal } from '../../features/academicYears/AcademicYearModal';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type { AcademicYear, AcademicYearFormInput, AcademicYearStatus } from '../../types';

const PAGE_SIZE = 8;

const STATUS_LABEL: Record<AcademicYearStatus, string> = {
  active: 'Aktif',
  inactive: 'Nonaktif',
  archived: 'Arsip',
};

export function AcademicYearsPage() {
  const { profile } = useAuth();
  const {
    academicYears,
    loading,
    error,
    reloadYears,
    addAcademicYear,
    editAcademicYear,
    activateYear,
    setYearStatus,
  } = useAcademicYears();

  const isAdmin = profile?.role === 'admin';

  const [queryText, setQueryText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AcademicYearStatus>('all');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingYear, setEditingYear] = useState<AcademicYear | null>(null);
  const [defaultPreset, setDefaultPreset] = useState<Partial<AcademicYearFormInput> | null>(null);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return academicYears.filter((yr) => {
      const matchStatus = statusFilter === 'all' || yr.status === statusFilter;
      const matchQuery =
        !q ||
        yr.name.toLowerCase().includes(q) ||
        yr.activeSemester.toLowerCase().includes(q) ||
        yr.curriculumType.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [academicYears, queryText, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function openCreate() {
    setEditingYear(null);
    setDefaultPreset(null);
    setModalOpen(true);
  }

  function openPairSemester(source: AcademicYear) {
    const nextSemester = source.activeSemester === 'ganjil' ? 'genap' : 'ganjil';
    const [startYrStr, endYrStr] = source.name.split('/');
    const startYr = Number(startYrStr);
    const endYr = Number(endYrStr);
    const startDate =
      nextSemester === 'genap'
        ? `${endYr || new Date().getFullYear()}-01-05`
        : `${startYr || new Date().getFullYear()}-07-14`;
    const endDate =
      nextSemester === 'genap'
        ? `${endYr || new Date().getFullYear()}-06-20`
        : `${startYr || new Date().getFullYear()}-12-20`;

    setEditingYear(null);
    setDefaultPreset({
      name: source.name,
      activeSemester: nextSemester,
      startDate,
      endDate,
      curriculumType: source.curriculumType,
      status: 'inactive',
      notes: '',
    });
    setModalOpen(true);
  }

  function openEdit(year: AcademicYear) {
    setEditingYear(year);
    setDefaultPreset(null);
    setModalOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Manajemen Tahun Ajaran
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola periode tahun ajaran, semester ganjil/genap, kurikulum aktif, dan arsip riwayat.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Tambah Tahun Ajaran
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => {
              setQueryText(e.target.value);
              setPage(1);
            }}
            placeholder="Cari tahun ajaran atau kurikulum..."
            aria-label="Cari tahun ajaran"
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(
            [
              ['all', 'Semua'],
              ['active', 'Aktif'],
              ['inactive', 'Nonaktif'],
              ['archived', 'Arsip'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => {
                setStatusFilter(val);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === val
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {!isAdmin && (
        <p className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-900">
          Mode baca untuk akun Guru PAI. Penambahan dan pengaktifan tahun ajaran dikelola oleh akun Administrator.
        </p>
      )}

      {loading ? (
        <TableSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void reloadYears()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada data tahun ajaran"
          description={
            academicYears.length === 0
              ? 'Tambahkan tahun ajaran pertama SDN 3 Genteng Wetan untuk mengaktifkan kalender dan periode akademik.'
              : 'Tidak ada tahun ajaran yang sesuai dengan filter pencarian.'
          }
          actionLabel={isAdmin && academicYears.length === 0 ? 'Tambah Tahun Ajaran' : undefined}
          onAction={isAdmin && academicYears.length === 0 ? openCreate : undefined}
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-5 py-3.5">Tahun Ajaran</th>
                  <th className="px-5 py-3.5">Semester</th>
                  <th className="px-5 py-3.5">Rentang Tanggal</th>
                  <th className="px-5 py-3.5">Kurikulum</th>
                  <th className="px-5 py-3.5">Status</th>
                  {isAdmin && <th className="px-5 py-3.5 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((yr) => (
                  <tr key={yr.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-5 py-3.5 font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {yr.name}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 capitalize whitespace-nowrap">
                      {yr.activeSemester}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 tabular-nums whitespace-nowrap">
                      {formatIndonesianDate(yr.startDate)} – {formatIndonesianDate(yr.endDate)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">{yr.curriculumType}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          yr.status === 'active'
                            ? 'text-toska-700'
                            : yr.status === 'archived'
                            ? 'text-slate-500'
                            : 'text-[#d97706]'
                        }`}
                      >
                        {STATUS_LABEL[yr.status]}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {!academicYears.some(
                            (other) =>
                              other.name === yr.name &&
                              other.activeSemester !== yr.activeSemester
                          ) && (
                            <button
                              type="button"
                              onClick={() => openPairSemester(yr)}
                              title={`Tambah Semester ${yr.activeSemester === 'ganjil' ? 'Genap' : 'Ganjil'} untuk ${yr.name}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              {yr.activeSemester === 'ganjil' ? 'Genap' : 'Ganjil'}
                            </button>
                          )}
                          {yr.status !== 'active' && yr.status !== 'archived' && (
                            <button
                              type="button"
                              onClick={() => void activateYear(yr)}
                              title={`Aktifkan ${yr.name}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-toska-700 hover:bg-toska-50 transition-colors"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Aktifkan
                            </button>
                          )}
                          {yr.status !== 'archived' && (
                            <button
                              type="button"
                              onClick={() => openEdit(yr)}
                              aria-label={`Edit ${yr.name}`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {yr.status === 'archived' ? (
                            <button
                              type="button"
                              onClick={() => void setYearStatus(yr, 'inactive')}
                              title={`Pulihkan ${yr.name} dari arsip`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Pulihkan
                            </button>
                          ) : (
                            yr.status !== 'active' && (
                              <button
                                type="button"
                                onClick={() => void setYearStatus(yr, 'archived')}
                                aria-label={`Arsipkan ${yr.name}`}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-[#d97706] transition-colors"
                              >
                                <Archive className="h-4 w-4" />
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
              <span className="tabular-nums">
                Halaman {safePage} dari {totalPages} · {filtered.length} periode
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-md border border-slate-200 px-2.5 py-1 disabled:opacity-50 hover:bg-slate-50"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-md border border-slate-200 px-2.5 py-1 disabled:opacity-50 hover:bg-slate-50"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <AcademicYearModal
        open={modalOpen}
        editingYear={editingYear}
        existingYears={academicYears}
        defaultPreset={defaultPreset}
        onClose={() => {
          setModalOpen(false);
          setDefaultPreset(null);
        }}
        onSubmit={(input) =>
          editingYear ? editAcademicYear(editingYear, input) : addAcademicYear(input)
        }
      />
    </div>
  );
}
