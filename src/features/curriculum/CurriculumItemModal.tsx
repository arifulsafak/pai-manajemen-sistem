import React, { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import { PAI_ELEMENTS } from '../../utils/constants';
import { validateCurriculumItemForm } from '../../utils/curriculumUtils';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type {
  CurriculumItem,
  CurriculumItemFormInput,
  CurriculumPhase,
} from '../../types';

interface CurriculumItemModalProps {
  open: boolean;
  editingItem: CurriculumItem | null;
  existingItems: CurriculumItem[];
  onClose: () => void;
  onSubmit: (input: CurriculumItemFormInput, editingId?: string) => Promise<void>;
}

const EMPTY_FORM: CurriculumItemFormInput = {
  phase: 'A',
  element: PAI_ELEMENTS[0],
  code: '',
  cpText: '',
  sourceDocument: '',
  sourceUrl: '',
  notes: '',
};

export function CurriculumItemModal({
  open,
  editingItem,
  existingItems,
  onClose,
  onSubmit,
}: CurriculumItemModalProps) {
  const [form, setForm] = useState<CurriculumItemFormInput>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setForm({
        phase: editingItem.phase,
        element: editingItem.element,
        code: editingItem.code,
        cpText: editingItem.cpText,
        sourceDocument: editingItem.sourceDocument,
        sourceUrl: editingItem.sourceUrl || '',
        notes: editingItem.notes || '',
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setErrors({});
  }, [open, editingItem]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateCurriculumItemForm(form, existingItems, editingItem?.id);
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
      size="lg"
      title={editingItem ? 'Edit Capaian Pembelajaran (CP)' : 'Tambah Capaian Pembelajaran (CP)'}
      description="Salin redaksi CP langsung dari dokumen resmi yang digunakan sekolah. Sistem tidak mengisi atau mengarang teks regulasi."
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="cp-phase" className="block text-sm font-medium text-slate-700 mb-1.5">
              Fase
            </label>
            <select
              id="cp-phase"
              value={form.phase}
              onChange={(e) =>
                setForm((f) => ({ ...f, phase: e.target.value as CurriculumPhase }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="A">Fase A (Kelas I–II)</option>
              <option value="B">Fase B (Kelas III–IV)</option>
              <option value="C">Fase C (Kelas V–VI)</option>
            </select>
            {errors.phase && <p className="mt-1 text-xs text-[#c44536]">{errors.phase}</p>}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="cp-element" className="block text-sm font-medium text-slate-700 mb-1.5">
              Elemen PAI
            </label>
            <select
              id="cp-element"
              value={form.element}
              onChange={(e) => setForm((f) => ({ ...f, element: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              {PAI_ELEMENTS.map((el) => (
                <option key={el} value={el}>
                  {el}
                </option>
              ))}
            </select>
            {errors.element && <p className="mt-1 text-xs text-[#c44536]">{errors.element}</p>}
          </div>
        </div>

        <div>
          <label htmlFor="cp-code" className="block text-sm font-medium text-slate-700 mb-1.5">
            Kode CP
          </label>
          <input
            id="cp-code"
            type="text"
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
            placeholder="Contoh: CP-A-QH"
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
          {errors.code && <p className="mt-1 text-xs text-[#c44536]">{errors.code}</p>}
        </div>

        <div>
          <label htmlFor="cp-text" className="block text-sm font-medium text-slate-700 mb-1.5">
            Uraian Capaian Pembelajaran (Sesuai Dokumen Resmi)
          </label>
          <textarea
            id="cp-text"
            rows={4}
            value={form.cpText}
            onChange={(e) => setForm((f) => ({ ...f, cpText: e.target.value }))}
            placeholder="Masukkan teks CP dari dokumen resmi pemerintah atau kurikulum sekolah."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
          {errors.cpText && <p className="mt-1 text-xs text-[#c44536]">{errors.cpText}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cp-source-doc" className="block text-sm font-medium text-slate-700 mb-1.5">
              Referensi Dokumen Sumber Resmi
            </label>
            <input
              id="cp-source-doc"
              type="text"
              value={form.sourceDocument}
              onChange={(e) => setForm((f) => ({ ...f, sourceDocument: e.target.value }))}
              placeholder="Nama, nomor, atau tahun dokumen resmi"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.sourceDocument && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.sourceDocument}</p>
            )}
          </div>

          <div>
            <label htmlFor="cp-source-url" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tautan Dokumen (Opsional)
            </label>
            <input
              id="cp-source-url"
              type="url"
              value={form.sourceUrl}
              onChange={(e) => setForm((f) => ({ ...f, sourceUrl: e.target.value }))}
              placeholder="https://..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.sourceUrl && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.sourceUrl}</p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="cp-notes" className="block text-sm font-medium text-slate-700 mb-1.5">
            Catatan (Opsional)
          </label>
          <textarea
            id="cp-notes"
            rows={2}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            placeholder="Catatan penyesuaian lokal atau konteks pembelajaran."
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
            {saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan CP'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
