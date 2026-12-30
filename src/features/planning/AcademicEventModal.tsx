import React, { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import { EVENT_CATEGORY_LABELS } from '../../utils/constants';
import { countEventDays, validateAcademicEventForm } from '../../utils/planningUtils';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type {
  AcademicEvent,
  AcademicEventCategory,
  AcademicEventFormInput,
  SemesterType,
} from '../../types';

interface AcademicEventModalProps {
  open: boolean;
  editingItem: AcademicEvent | null;
  defaultSemester: SemesterType;
  onClose: () => void;
  onSubmit: (input: AcademicEventFormInput, editingId?: string) => Promise<void>;
}

export function AcademicEventModal({
  open,
  editingItem,
  defaultSemester,
  onClose,
  onSubmit,
}: AcademicEventModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState<AcademicEventFormInput>({
    title: '',
    category: 'efektif',
    semester: defaultSemester,
    startDate: today,
    endDate: today,
    affectsTeaching: false,
    notes: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setForm({
        title: editingItem.title,
        category: editingItem.category,
        semester: editingItem.semester,
        startDate: editingItem.startDate,
        endDate: editingItem.endDate,
        affectsTeaching: editingItem.affectsTeaching,
        notes: editingItem.notes || '',
      });
    } else {
      const now = new Date().toISOString().slice(0, 10);
      setForm({
        title: '',
        category: 'efektif',
        semester: defaultSemester,
        startDate: now,
        endDate: now,
        affectsTeaching: false,
        notes: '',
      });
    }
    setErrors({});
  }, [open, editingItem, defaultSemester]);

  const duration = countEventDays(form.startDate, form.endDate);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateAcademicEventForm(form);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onSubmit(form, editingItem?.id);
      onClose();
    } catch (err) {
      setErrors({ form: getFriendlyFirebaseError(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingItem ? 'Edit Agenda Kalender Akademik' : 'Tambah Agenda Kalender Akademik'}
      description="Masukkan agenda berdasarkan kalender pendidikan resmi sekolah atau dinas terkait."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.form && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]" role="alert">
            {errors.form}
          </div>
        )}

        <div>
          <label htmlFor="ev-title" className="block text-sm font-medium text-slate-700 mb-1.5">
            Judul Agenda / Kegiatan
          </label>
          <input
            id="ev-title"
            type="text"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Contoh: Asesmen Sumatif Tengah Semester"
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
          {errors.title && <p className="mt-1 text-xs text-[#c44536]">{errors.title}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ev-category" className="block text-sm font-medium text-slate-700 mb-1.5">
              Kategori
            </label>
            <select
              id="ev-category"
              value={form.category}
              onChange={(e) => {
                const cat = e.target.value as AcademicEventCategory;
                setForm((f) => ({
                  ...f,
                  category: cat,
                  affectsTeaching: cat === 'libur' ? true : f.affectsTeaching,
                }));
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              {Object.entries(EVENT_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ev-semester" className="block text-sm font-medium text-slate-700 mb-1.5">
              Semester
            </label>
            <select
              id="ev-semester"
              value={form.semester}
              onChange={(e) => setForm((f) => ({ ...f, semester: e.target.value as SemesterType }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="ganjil">Ganjil</option>
              <option value="genap">Genap</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ev-start" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tanggal Mulai
            </label>
            <input
              id="ev-start"
              type="date"
              value={form.startDate}
              onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.startDate && <p className="mt-1 text-xs text-[#c44536]">{errors.startDate}</p>}
          </div>

          <div>
            <label htmlFor="ev-end" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tanggal Selesai
            </label>
            <input
              id="ev-end"
              type="date"
              value={form.endDate}
              onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.endDate && <p className="mt-1 text-xs text-[#c44536]">{errors.endDate}</p>}
          </div>
        </div>

        {duration > 0 && (
          <p className="text-xs text-slate-500 tabular-nums">
            Durasi agenda: <strong className="text-slate-800">{duration} hari kalender</strong>
          </p>
        )}

        <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={form.affectsTeaching}
            onChange={(e) => setForm((f) => ({ ...f, affectsTeaching: e.target.checked }))}
            className="h-4 w-4 rounded border-slate-300 text-toska-600 focus:ring-toska-600"
          />
          Mengurangi jam belajar efektif (tidak ada tatap muka rutin)
        </label>

        <div>
          <label htmlFor="ev-notes" className="block text-sm font-medium text-slate-700 mb-1.5">
            Catatan (Opsional)
          </label>
          <textarea
            id="ev-notes"
            rows={2}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            placeholder="Keterangan tambahan atau sumber kalender pendidikan."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
          {errors.notes && <p className="mt-1 text-xs text-[#c44536]">{errors.notes}</p>}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan Agenda'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
