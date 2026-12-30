import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '../../components/Modal';
import { ROMAN_GRADE } from '../../utils/constants';
import {
  getMonthOptionsForSemester,
  validateLearningPlanForm,
} from '../../utils/curriculumUtils';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type {
  LearningObjective,
  LearningPlan,
  LearningPlanFormInput,
  MaterialItem,
  PlanType,
} from '../../types';

interface LearningPlanModalProps {
  open: boolean;
  planType: PlanType;
  editingItem: LearningPlan | null;
  learningObjectives: LearningObjective[];
  materials: MaterialItem[];
  onClose: () => void;
  onSubmit: (
    input: LearningPlanFormInput,
    linkedTp: LearningObjective,
    editingId?: string
  ) => Promise<void>;
}

export function LearningPlanModal({
  open,
  planType,
  editingItem,
  learningObjectives,
  materials,
  onClose,
  onSubmit,
}: LearningPlanModalProps) {
  const [form, setForm] = useState<LearningPlanFormInput>({
    planType,
    learningObjectiveId: '',
    materialTitle: '',
    jpAllocation: 3,
    month: '',
    weekRange: '',
    notes: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setForm({
        planType: editingItem.planType,
        learningObjectiveId: editingItem.learningObjectiveId,
        materialTitle: editingItem.materialTitle,
        jpAllocation: editingItem.jpAllocation,
        month: editingItem.month,
        weekRange: editingItem.weekRange,
        notes: editingItem.notes || '',
      });
    } else {
      const firstTp = learningObjectives[0];
      const relatedMat = firstTp
        ? materials.find((m) => m.learningObjectiveId === firstTp.id)
        : undefined;
      const months = firstTp ? getMonthOptionsForSemester(firstTp.semester) : [];
      setForm({
        planType,
        learningObjectiveId: firstTp?.id || '',
        materialTitle: relatedMat?.title || firstTp?.description.slice(0, 80) || '',
        jpAllocation: firstTp?.jpAllocation || 3,
        month: planType === 'prosem' ? months[0] || '' : '',
        weekRange: '',
        notes: '',
      });
    }
    setErrors({});
  }, [open, planType, editingItem, learningObjectives, materials]);

  const linkedTp = useMemo(
    () => learningObjectives.find((tp) => tp.id === form.learningObjectiveId) || null,
    [learningObjectives, form.learningObjectiveId]
  );

  const monthOptions = linkedTp
    ? getMonthOptionsForSemester(linkedTp.semester)
    : [...getMonthOptionsForSemester('ganjil'), ...getMonthOptionsForSemester('genap')];

  const matchingMaterials = useMemo(
    () => materials.filter((m) => m.learningObjectiveId === form.learningObjectiveId),
    [materials, form.learningObjectiveId]
  );

  function handleSelectTp(tpId: string) {
    const tp = learningObjectives.find((item) => item.id === tpId);
    const mat = materials.find((m) => m.learningObjectiveId === tpId);
    const nextMonths = tp ? getMonthOptionsForSemester(tp.semester) : [];
    setForm((prev) => ({
      ...prev,
      learningObjectiveId: tpId,
      materialTitle: mat?.title || prev.materialTitle,
      jpAllocation: tp && tp.jpAllocation > 0 ? tp.jpAllocation : prev.jpAllocation,
      month:
        prev.planType === 'prosem'
          ? nextMonths.includes(prev.month)
            ? prev.month
            : nextMonths[0] || ''
          : prev.month,
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateLearningPlanForm(form);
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

  const labelType = form.planType === 'prota' ? 'Program Tahunan (Prota)' : 'Program Semester (Prosem)';

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editingItem ? `Edit ${labelType}` : `Tambah Entri ${labelType}`}
      description="Distribusikan alokasi JP dari TP/ATP ke dalam jadwal tahunan atau semesteran."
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
          <label htmlFor="plan-tp" className="block text-sm font-medium text-slate-700 mb-1.5">
            Tujuan Pembelajaran (TP)
          </label>
          <select
            id="plan-tp"
            value={form.learningObjectiveId}
            onChange={(e) => handleSelectTp(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          >
            <option value="">-- Pilih TP --</option>
            {learningObjectives.map((tp) => (
              <option key={tp.id} value={tp.id}>
                Kelas {ROMAN_GRADE[tp.grade]} · {tp.semester === 'ganjil' ? 'Ganjil' : 'Genap'} ·{' '}
                {tp.code} ({tp.jpAllocation} JP)
              </option>
            ))}
          </select>
          {errors.learningObjectiveId && (
            <p className="mt-1 text-xs text-[#c44536]">{errors.learningObjectiveId}</p>
          )}
        </div>

        <div>
          <label htmlFor="plan-material" className="block text-sm font-medium text-slate-700 mb-1.5">
            Materi / Pokok Bahasan
          </label>
          <input
            id="plan-material"
            type="text"
            value={form.materialTitle}
            onChange={(e) => setForm((f) => ({ ...f, materialTitle: e.target.value }))}
            placeholder="Judul pokok bahasan atau materi"
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
          {matchingMaterials.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {matchingMaterials.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      materialTitle: m.title,
                      jpAllocation: m.jpAllocation > 0 ? m.jpAllocation : f.jpAllocation,
                    }))
                  }
                  className="text-xs text-toska-700 hover:underline"
                >
                  Pakai: {m.title}
                </button>
              ))}
            </div>
          )}
          {errors.materialTitle && (
            <p className="mt-1 text-xs text-[#c44536]">{errors.materialTitle}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="plan-jp" className="block text-sm font-medium text-slate-700 mb-1.5">
              Alokasi JP
            </label>
            <input
              id="plan-jp"
              type="number"
              min={1}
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
            <label htmlFor="plan-month" className="block text-sm font-medium text-slate-700 mb-1.5">
              Bulan {form.planType === 'prota' ? '(Opsional)' : ''}
            </label>
            <select
              id="plan-month"
              value={form.month}
              onChange={(e) => setForm((f) => ({ ...f, month: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="">-- Pilih Bulan --</option>
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            {errors.month && <p className="mt-1 text-xs text-[#c44536]">{errors.month}</p>}
          </div>

          <div>
            <label htmlFor="plan-week" className="block text-sm font-medium text-slate-700 mb-1.5">
              Rentang Pekan (Opsional)
            </label>
            <input
              id="plan-week"
              type="text"
              value={form.weekRange}
              onChange={(e) => setForm((f) => ({ ...f, weekRange: e.target.value }))}
              placeholder="Contoh: Pekan 1–2"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.weekRange && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.weekRange}</p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="plan-notes" className="block text-sm font-medium text-slate-700 mb-1.5">
            Catatan (Opsional)
          </label>
          <textarea
            id="plan-notes"
            rows={2}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            placeholder="Keterangan kalender akademik, libur, atau asesmen."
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
            {saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan Program'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
