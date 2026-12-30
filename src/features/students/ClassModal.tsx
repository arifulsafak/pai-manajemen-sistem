import React, { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import { STUDENT_FIELD_LIMITS } from '../../utils/constants';
import { gradeToPhase, validateClassForm } from '../../utils/studentUtils';
import type { ClassFormInput, ClassRoom } from '../../types';

interface ClassModalProps {
  open: boolean;
  editingClass: ClassRoom | null;
  existingClasses: ClassRoom[];
  onClose: () => void;
  onSubmit: (input: ClassFormInput) => Promise<void>;
}

export function ClassModal({
  open,
  editingClass,
  existingClasses,
  onClose,
  onSubmit,
}: ClassModalProps) {
  const [form, setForm] = useState<ClassFormInput>({
    grade: 1,
    name: '',
    homeroomTeacher: '',
    capacity: 32,
    isActive: true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editingClass) {
      setForm({
        grade: editingClass.grade,
        name: editingClass.name,
        homeroomTeacher: editingClass.homeroomTeacher || '',
        capacity: editingClass.capacity || 32,
        isActive: editingClass.isActive,
      });
    } else {
      setForm({
        grade: 1,
        name: '',
        homeroomTeacher: '',
        capacity: 32,
        isActive: true,
      });
    }
  }, [open, editingClass]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateClassForm(form, existingClasses, editingClass?.id);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }

    setSubmitting(true);
    setErrors({});
    try {
      await onSubmit(form);
      onClose();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Gagal menyimpan kelas.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingClass ? 'Edit Kelas' : 'Tambah Rombongan Belajar'}
      description="Fase kurikulum (A/B/C) ditentukan otomatis dari tingkat kelas."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.form && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]" role="alert">
            {errors.form}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cls-grade" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tingkat Kelas
            </label>
            <select
              id="cls-grade"
              value={form.grade}
              onChange={(e) => setForm((f) => ({ ...f, grade: Number(e.target.value) }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              {[1, 2, 3, 4, 5, 6].map((g) => (
                <option key={g} value={g}>
                  Kelas {g} (Fase {gradeToPhase(g)})
                </option>
              ))}
            </select>
            {errors.grade && <p className="mt-1 text-xs text-[#c44536]">{errors.grade}</p>}
          </div>

          <div>
            <label htmlFor="cls-name" className="block text-sm font-medium text-slate-700 mb-1.5">
              Nama Rombel
            </label>
            <input
              id="cls-name"
              type="text"
              maxLength={STUDENT_FIELD_LIMITS.classNameMax}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Contoh: Kelas IV-A"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.name && <p className="mt-1 text-xs text-[#c44536]">{errors.name}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cls-teacher" className="block text-sm font-medium text-slate-700 mb-1.5">
              Wali Kelas (Opsional)
            </label>
            <input
              id="cls-teacher"
              type="text"
              maxLength={STUDENT_FIELD_LIMITS.homeroomTeacherMax}
              value={form.homeroomTeacher}
              onChange={(e) => setForm((f) => ({ ...f, homeroomTeacher: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
          </div>

          <div>
            <label htmlFor="cls-cap" className="block text-sm font-medium text-slate-700 mb-1.5">
              Kapasitas Maksimal
            </label>
            <input
              id="cls-cap"
              type="number"
              min={1}
              max={100}
              value={form.capacity}
              onChange={(e) => setForm((f) => ({ ...f, capacity: Number(e.target.value) }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.capacity && <p className="mt-1 text-xs text-[#c44536]">{errors.capacity}</p>}
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
            className="h-4 w-4 rounded border-slate-300 text-toska-600 focus:ring-toska-600"
          />
          Kelas aktif digunakan pada periode berjalan
        </label>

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
            disabled={submitting}
            className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60"
          >
            {submitting ? 'Menyimpan...' : editingClass ? 'Simpan Kelas' : 'Tambah Kelas'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
