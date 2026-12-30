import React, { useMemo, useState } from 'react';
import {
  BookCheck,
  Pencil,
  Plus,
  Power,
  Search,
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import { EmptyState } from '../../components/StateViews';
import {
  MUTABAAH_CATEGORY_LABELS,
  MUTABAAH_DEFAULT_LOCATION_LABELS,
  MUTABAAH_PHASE_INFO,
  validateMutabaahIndicatorForm,
} from '../../utils/mutabaahUtils';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type {
  CurriculumPhase,
  MutabaahDefaultLocation,
  MutabaahIndicator,
  MutabaahIndicatorCategory,
  MutabaahIndicatorFormInput,
} from '../../types';

interface MutabaahIndicatorsTabProps {
  indicators: MutabaahIndicator[];
  canManage: boolean;
  seeding: boolean;
  onSeedStarters: () => Promise<void>;
  onCreate: (input: MutabaahIndicatorFormInput) => Promise<void>;
  onUpdate: (indicatorId: string, input: MutabaahIndicatorFormInput) => Promise<void>;
}

const EMPTY_FORM: MutabaahIndicatorFormInput = {
  phase: 'A',
  category: 'ibadah',
  label: '',
  description: '',
  defaultLocation: 'keduanya',
  isActive: true,
  orderIndex: 10,
};

export function MutabaahIndicatorsTab({
  indicators,
  canManage,
  seeding,
  onSeedStarters,
  onCreate,
  onUpdate,
}: MutabaahIndicatorsTabProps) {
  const [phaseFilter, setPhaseFilter] = useState<'all' | CurriculumPhase>('A');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MutabaahIndicatorCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MutabaahIndicator | null>(null);
  const [form, setForm] = useState<MutabaahIndicatorFormInput>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return indicators.filter((ind) => {
      if (phaseFilter !== 'all' && ind.phase !== phaseFilter) return false;
      if (categoryFilter !== 'all' && ind.category !== categoryFilter) return false;
      if (statusFilter === 'active' && !ind.isActive) return false;
      if (statusFilter === 'inactive' && ind.isActive) return false;
      if (
        q &&
        !`${ind.label} ${ind.description} ${MUTABAAH_CATEGORY_LABELS[ind.category]}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [indicators, phaseFilter, categoryFilter, statusFilter, search]);

  const grouped = useMemo(() => {
    const map = new Map<MutabaahIndicatorCategory, MutabaahIndicator[]>();
    for (const item of filtered) {
      const list = map.get(item.category) || [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  function openAddModal() {
    const nextPhase = phaseFilter === 'all' ? 'A' : phaseFilter;
    const samePhaseCount = indicators.filter((i) => i.phase === nextPhase).length;
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      phase: nextPhase,
      orderIndex: (samePhaseCount + 1) * 10,
    });
    setErrors({});
    setModalOpen(true);
  }

  function openEditModal(item: MutabaahIndicator) {
    setEditing(item);
    setForm({
      phase: item.phase,
      category: item.category,
      label: item.label,
      description: item.description,
      defaultLocation: item.defaultLocation,
      isActive: item.isActive,
      orderIndex: item.orderIndex,
    });
    setErrors({});
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateMutabaahIndicatorForm(form);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      if (editing) {
        await onUpdate(editing.id, form);
      } else {
        await onCreate(form);
      }
      setModalOpen(false);
    } catch (err) {
      setErrors({ form: getFriendlyFirebaseError(err) });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(item: MutabaahIndicator) {
    if (!canManage || togglingId) return;
    setTogglingId(item.id);
    try {
      await onUpdate(item.id, {
        phase: item.phase,
        category: item.category,
        label: item.label,
        description: item.description,
        defaultLocation: item.defaultLocation,
        isActive: !item.isActive,
        orderIndex: item.orderIndex,
      });
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Phase selector + primary actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
          {(['all', 'A', 'B', 'C'] as const).map((p) => {
            const active = phaseFilter === p;
            const count =
              p === 'all'
                ? indicators.length
                : indicators.filter((i) => i.phase === p).length;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setPhaseFilter(p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-toska-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p === 'all' ? 'Semua' : `Fase ${p}`} ({count})
              </button>
            );
          })}
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={seeding}
              onClick={() => void onSeedStarters()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <BookCheck className="h-3.5 w-3.5 text-toska-600" />
              {seeding ? 'Memuat...' : 'Muat Indikator Standar'}
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700"
            >
              <Plus className="h-4 w-4" />
              Tambah Indikator
            </button>
          </div>
        )}
      </div>

      {phaseFilter !== 'all' && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
          <strong className="text-slate-900">
            {MUTABAAH_PHASE_INFO[phaseFilter].title} ({MUTABAAH_PHASE_INFO[phaseFilter].gradeRange}):
          </strong>{' '}
          {MUTABAAH_PHASE_INFO[phaseFilter].focus}
        </div>
      )}

      {/* Search & filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="mutabaah-ind-search" className="sr-only">
            Cari indikator
          </label>
          <input
            id="mutabaah-ind-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari indikator atau kelompok pembiasaan..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
        </div>

        <select
          aria-label="Filter kategori indikator"
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as 'all' | MutabaahIndicatorCategory)
          }
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
        >
          <option value="all">Semua Kelompok</option>
          {Object.entries(MUTABAAH_CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter status aktif indikator"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
        >
          <option value="all">Semua Status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </select>
      </div>

      {/* Grouped list */}
      {grouped.length === 0 ? (
        <EmptyState
          icon={<BookCheck className="h-5 w-5" />}
          title="Belum ada indikator pada filter ini"
          description="Muat 24 indikator standar Fase A–C atau tambahkan indikator pembiasaan khusus sesuai kebutuhan SDN 3 Genteng Wetan."
          actionLabel={canManage ? 'Tambah Indikator' : undefined}
          onAction={canManage ? openAddModal : undefined}
        />
      ) : (
        <div className="space-y-4">
          {grouped.map(([category, items]) => (
            <section
              key={category}
              className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
            >
              <header className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
                <h3 className="text-xs font-bold text-slate-800">
                  {MUTABAAH_CATEGORY_LABELS[category]}
                </h3>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {items.length} indikator
                </span>
              </header>
              <ul className="divide-y divide-slate-100">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 ${
                      item.isActive ? '' : 'bg-slate-50/60 opacity-75'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          Fase {item.phase} · #{item.orderIndex}
                        </span>
                        <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                        {!item.isActive && (
                          <span className="text-[11px] font-semibold text-slate-500">
                            (Nonaktif)
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
                      )}
                      <p className="text-[11px] text-slate-500">
                        Lokasi utama: {MUTABAAH_DEFAULT_LOCATION_LABELS[item.defaultLocation]}
                        {item.isDefault ? ' · Standar awal' : ' · Kustom sekolah'}
                      </p>
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={togglingId === item.id}
                          onClick={() => void handleToggleActive(item)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                            item.isActive
                              ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              : 'border-toska-300 bg-toska-50 text-toska-800 hover:bg-toska-100'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {item.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit indikator ${item.label}`}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <p className="text-xs text-slate-500">
        Indikator tidak dihapus permanen agar riwayat catatan Mutaba&apos;ah tahun ajaran sebelumnya tetap utuh. Gunakan tombol Nonaktifkan jika indikator tidak lagi dipakai.
      </p>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Indikator Mutaba\'ah' : 'Tambah Indikator Mutaba\'ah'}
        description="Sesuaikan fokus pembiasaan menurut fase perkembangan peserta didik."
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {errors.form && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]" role="alert">
              {errors.form}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="mind-phase" className="block text-sm font-medium text-slate-700 mb-1.5">
                Fase
              </label>
              <select
                id="mind-phase"
                value={form.phase}
                onChange={(e) => setForm((f) => ({ ...f, phase: e.target.value as CurriculumPhase }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              >
                <option value="A">Fase A (Kelas I &amp; II)</option>
                <option value="B">Fase B (Kelas III &amp; IV)</option>
                <option value="C">Fase C (Kelas V &amp; VI)</option>
              </select>
            </div>

            <div>
              <label htmlFor="mind-category" className="block text-sm font-medium text-slate-700 mb-1.5">
                Kelompok
              </label>
              <select
                id="mind-category"
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({ ...f, category: e.target.value as MutabaahIndicatorCategory }))
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              >
                {Object.entries(MUTABAAH_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="mind-label" className="block text-sm font-medium text-slate-700 mb-1.5">
              Nama Indikator Pembiasaan
            </label>
            <input
              id="mind-label"
              type="text"
              value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
              placeholder="Contoh: Membiasakan salat Dhuha berjamaah"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.label && <p className="mt-1 text-xs text-[#c44536]">{errors.label}</p>}
          </div>

          <div>
            <label htmlFor="mind-desc" className="block text-sm font-medium text-slate-700 mb-1.5">
              Deskripsi Pengamatan (Opsional)
            </label>
            <textarea
              id="mind-desc"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Jelaskan perilaku konkret yang diamati guru/orang tua."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.description && <p className="mt-1 text-xs text-[#c44536]">{errors.description}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="mind-location" className="block text-sm font-medium text-slate-700 mb-1.5">
                Lokasi Utama
              </label>
              <select
                id="mind-location"
                value={form.defaultLocation}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    defaultLocation: e.target.value as MutabaahDefaultLocation,
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              >
                {Object.entries(MUTABAAH_DEFAULT_LOCATION_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mind-order" className="block text-sm font-medium text-slate-700 mb-1.5">
                Urutan Tampil
              </label>
              <input
                id="mind-order"
                type="number"
                min={0}
                max={500}
                value={form.orderIndex}
                onChange={(e) =>
                  setForm((f) => ({ ...f, orderIndex: Number.parseInt(e.target.value, 10) || 0 }))
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none"
              />
              {errors.orderIndex && <p className="mt-1 text-xs text-[#c44536]">{errors.orderIndex}</p>}
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-toska-600 focus:ring-toska-600"
            />
            Aktifkan indikator pada form input harian
          </label>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Indikator'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
