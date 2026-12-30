import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '../../components/Modal';
import { ROMAN_GRADE } from '../../utils/constants';
import { validateMaterialForm } from '../../utils/curriculumUtils';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type {
  LearningObjective,
  MaterialFormInput,
  MaterialItem,
} from '../../types';

interface MaterialModalProps {
  open: boolean;
  editingItem: MaterialItem | null;
  learningObjectives: LearningObjective[];
  onClose: () => void;
  onSubmit: (
    input: MaterialFormInput,
    linkedTp: LearningObjective,
    editingId?: string
  ) => Promise<void>;
}

export function MaterialModal({
  open,
  editingItem,
  learningObjectives,
  onClose,
  onSubmit,
}: MaterialModalProps) {
  const [form, setForm] = useState<MaterialFormInput>({
    learningObjectiveId: '',
    title: '',
    summary: '',
    jpAllocation: 3,
    resourceRef: '',
    resourceUrl: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setForm({
        learningObjectiveId: editingItem.learningObjectiveId,
        title: editingItem.title,
        summary: editingItem.summary,
        jpAllocation: editingItem.jpAllocation,
        resourceRef: editingItem.resourceRef || '',
        resourceUrl: editingItem.resourceUrl || '',
      });
    } else {
      const firstTp = learningObjectives[0];
      setForm({
        learningObjectiveId: firstTp?.id || '',
        title: '',
        summary: '',
        jpAllocation: firstTp?.jpAllocation || 3,
        resourceRef: '',
        resourceUrl: '',
      });
    }
    setErrors({});
  }, [open, editingItem, learningObjectives]);

  const linkedTp = useMemo(
    () => learningObjectives.find((tp) => tp.id === form.learningObjectiveId) || null,
    [learningObjectives, form.learningObjectiveId]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateMaterialForm(form);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    if (!linkedTp) {
      setErrors({ learningObjectiveId: 'TP terkait tidak ditemukan.' });
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onSubmit(form, linkedTp, editingItem?.id);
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
      size="lg"
      title={editingItem ? 'Edit Materi Pembelajaran' : 'Tambah Materi Pembelajaran'}
      description="Materi terhubung langsung ke TP sehingga kelas, fase, dan semester disinkronkan otomatis."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.form && (
          <div
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]"
            role="alert"
          >
            {errors.form}
          </div>
        )}

        <div>
          <label htmlFor="mat-tp" className="block text-sm font-medium text-slate-700 mb-1.5">
            Tujuan Pembelajaran (TP) Terkait
          </label>
          <select
            id="mat-tp"
            value={form.learningObjectiveId}
            onChange={(e) => setForm((f) => ({ ...f, learningObjectiveId: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          >
            <option value="">-- Pilih TP --</option>
            {learningObjectives.map((tp) => (
              <option key={tp.id} value={tp.id}>
                Kelas {ROMAN_GRADE[tp.grade]} · {tp.semester === 'ganjil' ? 'Ganjil' : 'Genap'} ·{' '}
                {tp.code}
              </option>
            ))}
          </select>
          {errors.learningObjectiveId && (
            <p className="mt-1 text-xs text-[#c44536]">{errors.learningObjectiveId}</p>
          )}
          {linkedTp && (
            <p className="mt-1.5 text-xs text-slate-500 line-clamp-2">
              {linkedTp.description}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="sm:col-span-3">
            <label htmlFor="mat-title" className="block text-sm font-medium text-slate-700 mb-1.5">
              Judul Materi / Pokok Bahasan
            </label>
            <input
              id="mat-title"
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Contoh: Teladan Asmaulhusna dalam Keseharian"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.title && <p className="mt-1 text-xs text-[#c44536]">{errors.title}</p>}
          </div>

          <div>
            <label htmlFor="mat-jp" className="block text-sm font-medium text-slate-700 mb-1.5">
              Alokasi JP
            </label>
            <input
              id="mat-jp"
              type="number"
              min={0}
              max={100}
              value={form.jpAllocation}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  jpAllocation: Number.parseInt(e.target.value || '0', 10),
                }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.jpAllocation && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.jpAllocation}</p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="mat-summary" className="block text-sm font-medium text-slate-700 mb-1.5">
            Ringkasan Materi (Opsional)
          </label>
          <textarea
            id="mat-summary"
            rows={3}
            value={form.summary}
            onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
            placeholder="Poin-poin inti materi yang diajarkan."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
          {errors.summary && <p className="mt-1 text-xs text-[#c44536]">{errors.summary}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="mat-ref" className="block text-sm font-medium text-slate-700 mb-1.5">
              Sumber Belajar (Opsional)
            </label>
            <input
              id="mat-ref"
              type="text"
              value={form.resourceRef}
              onChange={(e) => setForm((f) => ({ ...f, resourceRef: e.target.value }))}
              placeholder="Buku teks, bab, atau halaman"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.resourceRef && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.resourceRef}</p>
            )}
          </div>

          <div>
            <label htmlFor="mat-url" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tautan Sumber (Opsional)
            </label>
            <input
              id="mat-url"
              type="url"
              value={form.resourceUrl}
              onChange={(e) => setForm((f) => ({ ...f, resourceUrl: e.target.value }))}
              placeholder="https://..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.resourceUrl && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.resourceUrl}</p>
            )}
          </div>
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
            {saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan Materi'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
