import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '../../components/Modal';
import { ROMAN_GRADE } from '../../utils/constants';
import { gradeToPhase } from '../../utils/studentUtils';
import { validateLearningObjectiveForm } from '../../utils/curriculumUtils';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type {
  CurriculumItem,
  LearningObjective,
  LearningObjectiveFormInput,
  SemesterType,
} from '../../types';

interface LearningObjectiveModalProps {
  open: boolean;
  editingItem: LearningObjective | null;
  curriculumItems: CurriculumItem[];
  existingObjectives: LearningObjective[];
  defaultGrade?: number;
  defaultSemester?: SemesterType;
  onClose: () => void;
  onSubmit: (
    input: LearningObjectiveFormInput,
    element: string,
    editingId?: string
  ) => Promise<void>;
}

const PHASE_GRADES: Record<'A' | 'B' | 'C', number[]> = {
  A: [1, 2],
  B: [3, 4],
  C: [5, 6],
};

export function LearningObjectiveModal({
  open,
  editingItem,
  curriculumItems,
  existingObjectives,
  defaultGrade = 1,
  defaultSemester = 'ganjil',
  onClose,
  onSubmit,
}: LearningObjectiveModalProps) {
  const [form, setForm] = useState<LearningObjectiveFormInput>({
    curriculumItemId: '',
    grade: defaultGrade,
    code: '',
    description: '',
    atpOrder: 1,
    semester: defaultSemester,
    jpAllocation: 3,
    sourceReference: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setForm({
        curriculumItemId: editingItem.curriculumItemId,
        grade: editingItem.grade,
        code: editingItem.code,
        description: editingItem.description,
        atpOrder: editingItem.atpOrder,
        semester: editingItem.semester,
        jpAllocation: editingItem.jpAllocation,
        sourceReference: editingItem.sourceReference || '',
      });
    } else {
      const targetPhase = gradeToPhase(defaultGrade);
      const matchingCp =
        curriculumItems.find((cp) => cp.phase === targetPhase) || curriculumItems[0];
      const nextOrder =
        existingObjectives.filter((tp) => tp.grade === defaultGrade).length + 1;
      setForm({
        curriculumItemId: matchingCp?.id || '',
        grade: matchingCp
          ? PHASE_GRADES[matchingCp.phase].includes(defaultGrade)
            ? defaultGrade
            : PHASE_GRADES[matchingCp.phase][0]
          : defaultGrade,
        code: '',
        description: '',
        atpOrder: nextOrder,
        semester: defaultSemester,
        jpAllocation: 3,
        sourceReference: '',
      });
    }
    setErrors({});
  }, [open, editingItem, curriculumItems, existingObjectives, defaultGrade, defaultSemester]);

  const selectedCp = useMemo(
    () => curriculumItems.find((cp) => cp.id === form.curriculumItemId) || null,
    [curriculumItems, form.curriculumItemId]
  );

  const allowedGrades = selectedCp ? PHASE_GRADES[selectedCp.phase] : [1, 2, 3, 4, 5, 6];

  function handleSelectCp(cpId: string) {
    const cp = curriculumItems.find((item) => item.id === cpId);
    setForm((prev) => {
      const nextGrade =
        cp && !PHASE_GRADES[cp.phase].includes(prev.grade)
          ? PHASE_GRADES[cp.phase][0]
          : prev.grade;
      return { ...prev, curriculumItemId: cpId, grade: nextGrade };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateLearningObjectiveForm(form, existingObjectives, editingItem?.id);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    if (!selectedCp) {
      setErrors({ curriculumItemId: 'CP sumber tidak ditemukan.' });
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onSubmit(form, selectedCp.element, editingItem?.id);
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
      title={
        editingItem
          ? 'Edit Tujuan Pembelajaran (TP / ATP)'
          : 'Tambah Tujuan Pembelajaran (TP / ATP)'
      }
      description="Hubungkan setiap TP ke CP sumber, tetapkan urutan alur (ATP), kelas, semester, dan alokasi JP."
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
          <label htmlFor="tp-cp" className="block text-sm font-medium text-slate-700 mb-1.5">
            CP Sumber (Fase & Elemen)
          </label>
          <select
            id="tp-cp"
            value={form.curriculumItemId}
            onChange={(e) => handleSelectCp(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          >
            <option value="">-- Pilih CP Sumber --</option>
            {curriculumItems.map((cp) => (
              <option key={cp.id} value={cp.id}>
                Fase {cp.phase} · {cp.code} · {cp.element}
              </option>
            ))}
          </select>
          {errors.curriculumItemId && (
            <p className="mt-1 text-xs text-[#c44536]">{errors.curriculumItemId}</p>
          )}
          {selectedCp && (
            <p className="mt-1.5 text-xs text-slate-500 line-clamp-2">
              {selectedCp.cpText}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="tp-grade" className="block text-sm font-medium text-slate-700 mb-1.5">
              Kelas
            </label>
            <select
              id="tp-grade"
              value={form.grade}
              onChange={(e) => setForm((f) => ({ ...f, grade: Number(e.target.value) }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              {allowedGrades.map((g) => (
                <option key={g} value={g}>
                  Kelas {ROMAN_GRADE[g]} (Fase {gradeToPhase(g)})
                </option>
              ))}
            </select>
            {errors.grade && <p className="mt-1 text-xs text-[#c44536]">{errors.grade}</p>}
          </div>

          <div>
            <label htmlFor="tp-semester" className="block text-sm font-medium text-slate-700 mb-1.5">
              Semester
            </label>
            <select
              id="tp-semester"
              value={form.semester}
              onChange={(e) =>
                setForm((f) => ({ ...f, semester: e.target.value as SemesterType }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="ganjil">Ganjil</option>
              <option value="genap">Genap</option>
            </select>
            {errors.semester && <p className="mt-1 text-xs text-[#c44536]">{errors.semester}</p>}
          </div>

          <div>
            <label htmlFor="tp-code" className="block text-sm font-medium text-slate-700 mb-1.5">
              Kode TP
            </label>
            <input
              id="tp-code"
              type="text"
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
              placeholder="Contoh: TP-4.1"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.code && <p className="mt-1 text-xs text-[#c44536]">{errors.code}</p>}
          </div>
        </div>

        <div>
          <label htmlFor="tp-desc" className="block text-sm font-medium text-slate-700 mb-1.5">
            Rumusan Tujuan Pembelajaran
          </label>
          <textarea
            id="tp-desc"
            rows={3}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Rumuskan kompetensi dan lingkup materi sesuai rancangan guru."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
          {errors.description && (
            <p className="mt-1 text-xs text-[#c44536]">{errors.description}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="tp-order" className="block text-sm font-medium text-slate-700 mb-1.5">
              Urutan ATP
            </label>
            <input
              id="tp-order"
              type="number"
              min={1}
              max={200}
              value={form.atpOrder}
              onChange={(e) =>
                setForm((f) => ({ ...f, atpOrder: Number.parseInt(e.target.value || '0', 10) }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.atpOrder && <p className="mt-1 text-xs text-[#c44536]">{errors.atpOrder}</p>}
          </div>

          <div>
            <label htmlFor="tp-jp" className="block text-sm font-medium text-slate-700 mb-1.5">
              Alokasi JP
            </label>
            <input
              id="tp-jp"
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

          <div>
            <label htmlFor="tp-ref" className="block text-sm font-medium text-slate-700 mb-1.5">
              Referensi (Opsional)
            </label>
            <input
              id="tp-ref"
              type="text"
              value={form.sourceReference}
              onChange={(e) => setForm((f) => ({ ...f, sourceReference: e.target.value }))}
              placeholder="Bab/halaman buku atau dokumen"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.sourceReference && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.sourceReference}</p>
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
            {saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan TP'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
