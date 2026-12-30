import React, { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import { CURRICULUM_OPTIONS, FIELD_LIMITS } from '../../utils/constants';
import { validateAcademicYearForm } from '../../utils/validators';
import type {
  AcademicYear,
  AcademicYearFormInput,
  AcademicYearStatus,
  SemesterType,
} from '../../types';

interface AcademicYearModalProps {
  open: boolean;
  editingYear: AcademicYear | null;
  existingYears: AcademicYear[];
  defaultPreset?: Partial<AcademicYearFormInput> | null;
  onClose: () => void;
  onSubmit: (input: AcademicYearFormInput) => Promise<void>;
}

const DEFAULT_FORM: AcademicYearFormInput = {
  name: '',
  startDate: '',
  endDate: '',
  activeSemester: 'ganjil',
  curriculumType: CURRICULUM_OPTIONS[0],
  status: 'inactive',
  notes: '',
};

export function AcademicYearModal({
  open,
  editingYear,
  existingYears,
  defaultPreset,
  onClose,
  onSubmit,
}: AcademicYearModalProps) {
  const [form, setForm] = useState<AcademicYearFormInput>(DEFAULT_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editingYear) {
      setForm({
        name: editingYear.name,
        startDate: editingYear.startDate,
        endDate: editingYear.endDate,
        activeSemester: editingYear.activeSemester,
        curriculumType: editingYear.curriculumType,
        status: editingYear.status,
        notes: editingYear.notes || '',
      });
    } else if (defaultPreset) {
      setForm({
        ...DEFAULT_FORM,
        ...defaultPreset,
      });
    } else {
      const nowYear = new Date().getFullYear();
      const candidateName = `${nowYear}/${nowYear + 1}`;
      const hasGanjil = existingYears.some(
        (yr) => yr.name === candidateName && yr.activeSemester === 'ganjil'
      );
      const hasGenap = existingYears.some(
        (yr) => yr.name === candidateName && yr.activeSemester === 'genap'
      );
      const suggestGenap = hasGanjil && !hasGenap;
      setForm({
        ...DEFAULT_FORM,
        name: candidateName,
        activeSemester: suggestGenap ? 'genap' : 'ganjil',
        startDate: suggestGenap ? `${nowYear + 1}-01-05` : `${nowYear}-07-14`,
        endDate: `${nowYear + 1}-06-20`,
        status: existingYears.length === 0 ? 'active' : 'inactive',
      });
    }
  }, [open, editingYear, existingYears, defaultPreset]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validation = validateAcademicYearForm(form, existingYears, editingYear?.id);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSubmitting(true);
    setErrors({});
    try {
      await onSubmit(form);
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Gagal menyimpan tahun ajaran.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingYear ? 'Edit Tahun Ajaran' : 'Tambah Tahun Ajaran'}
      description="Atur periode akademik, semester aktif, dan kurikulum yang digunakan."
      size="lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.form && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]" role="alert">
            {errors.form}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ay-name" className="block text-sm font-medium text-slate-700 mb-1.5">
              Nama Tahun Ajaran
            </label>
            <input
              id="ay-name"
              type="text"
              placeholder="2026/2027"
              maxLength={FIELD_LIMITS.academicYearName}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.name && <p className="mt-1 text-xs text-[#c44536]">{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="ay-semester" className="block text-sm font-medium text-slate-700 mb-1.5">
              Semester Aktif
            </label>
            <select
              id="ay-semester"
              value={form.activeSemester}
              onChange={(e) =>
                setForm((f) => ({ ...f, activeSemester: e.target.value as SemesterType }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="ganjil">Semester Ganjil</option>
              <option value="genap">Semester Genap</option>
            </select>
          </div>
        </div>

        <p className="text-xs text-slate-500 -mt-1">
          Semester Ganjil dan Genap dapat dibuat terpisah untuk tahun ajaran yang sama.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ay-start" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tanggal Mulai
            </label>
            <input
              id="ay-start"
              type="date"
              value={form.startDate}
              onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.startDate && <p className="mt-1 text-xs text-[#c44536]">{errors.startDate}</p>}
          </div>

          <div>
            <label htmlFor="ay-end" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tanggal Selesai
            </label>
            <input
              id="ay-end"
              type="date"
              value={form.endDate}
              onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.endDate && <p className="mt-1 text-xs text-[#c44536]">{errors.endDate}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ay-curriculum" className="block text-sm font-medium text-slate-700 mb-1.5">
              Kurikulum
            </label>
            <input
              id="ay-curriculum"
              list="curriculum-options-list"
              type="text"
              maxLength={FIELD_LIMITS.curriculumTypeMax}
              value={form.curriculumType}
              onChange={(e) => setForm((f) => ({ ...f, curriculumType: e.target.value }))}
              placeholder="Contoh: Kurikulum Merdeka"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            <datalist id="curriculum-options-list">
              {CURRICULUM_OPTIONS.map((opt) => (
                <option key={opt} value={opt} />
              ))}
            </datalist>
            {errors.curriculumType && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.curriculumType}</p>
            )}
          </div>

          <div>
            <label htmlFor="ay-status" className="block text-sm font-medium text-slate-700 mb-1.5">
              Status Periode
            </label>
            <select
              id="ay-status"
              value={form.status}
              onChange={(e) =>
                setForm((f) => ({ ...f, status: e.target.value as AcademicYearStatus }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
              <option value="archived">Arsip</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="ay-notes" className="block text-sm font-medium text-slate-700 mb-1.5">
            Catatan Kalender Pendidikan (Opsional)
          </label>
          <textarea
            id="ay-notes"
            rows={3}
            maxLength={FIELD_LIMITS.notes}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            placeholder="Catat jadwal penting, pembagian rapor, atau acuan kalender pendidikan daerah."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
          <p className="mt-1 text-xs text-slate-400 text-right tabular-nums">
            {form.notes.length}/{FIELD_LIMITS.notes}
          </p>
          {errors.notes && <p className="mt-1 text-xs text-[#c44536]">{errors.notes}</p>}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Menyimpan...' : editingYear ? 'Simpan Perubahan' : 'Tambah Tahun Ajaran'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
