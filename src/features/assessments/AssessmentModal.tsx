import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Modal } from '../../components/Modal';
import {
  ASSESSMENT_TYPE_LABELS,
  DEFAULT_KKTP_SCORE,
  QUESTION_TYPE_LABELS,
  ROMAN_GRADE,
} from '../../utils/constants';
import { validateAssessmentForm } from '../../utils/assessmentUtils';
import type {
  Assessment,
  AssessmentFormInput,
  AssessmentType,
  ClassRoom,
  LearningObjective,
  QuestionBankItem,
  RubricCriterion,
  SemesterType,
} from '../../types';

interface AssessmentModalProps {
  open: boolean;
  editing: Assessment | null;
  defaultSemester: SemesterType;
  defaultType?: AssessmentType;
  defaultClassId?: string;
  classes: ClassRoom[];
  tps: LearningObjective[];
  questions: QuestionBankItem[];
  onClose: () => void;
  onSubmit: (input: AssessmentFormInput, classRoom: ClassRoom) => Promise<void>;
}

export function AssessmentModal({
  open,
  editing,
  defaultSemester,
  defaultType = 'formatif',
  defaultClassId,
  classes,
  tps,
  questions,
  onClose,
  onSubmit,
}: AssessmentModalProps) {
  const [form, setForm] = useState<AssessmentFormInput>({
    title: '',
    type: 'formatif',
    classId: '',
    semester: defaultSemester,
    learningObjectiveId: '',
    date: new Date().toISOString().slice(0, 10),
    maxScore: 100,
    kktpScore: DEFAULT_KKTP_SCORE,
    weight: 10,
    description: '',
    rubricCriteria: [],
    questionIds: [],
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editing) {
      setForm({
        title: editing.title,
        type: editing.type,
        classId: editing.classId,
        semester: editing.semester,
        learningObjectiveId: editing.learningObjectiveId,
        date: editing.date,
        maxScore: editing.maxScore,
        kktpScore: editing.kktpScore,
        weight: editing.weight,
        description: editing.description,
        rubricCriteria: (editing.rubricCriteria || []).map((r) => ({ ...r })),
        questionIds: [...(editing.questionIds || [])],
      });
    } else {
      setForm({
        title: '',
        type: defaultType,
        classId: defaultClassId || classes[0]?.id || '',
        semester: defaultSemester,
        learningObjectiveId: defaultType === 'sumatif' || defaultType === 'praktik' || defaultType === 'proyek' ? 'umum' : '',
        date: new Date().toISOString().slice(0, 10),
        maxScore: 100,
        kktpScore: DEFAULT_KKTP_SCORE,
        weight: 20,
        description: '',
        rubricCriteria: [],
        questionIds: [],
      });
    }
  }, [open, editing, defaultSemester, defaultType, defaultClassId, classes]);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === form.classId) || null,
    [classes, form.classId]
  );

  const filteredTps = useMemo(() => {
    if (!selectedClass) return tps;
    const byGrade = tps.filter((t) => t.grade === selectedClass.grade);
    return byGrade.length > 0 ? byGrade : tps;
  }, [tps, selectedClass]);

  const matchingQuestions = useMemo(() => {
    return questions.filter((q) => {
      if (form.learningObjectiveId && q.learningObjectiveId === form.learningObjectiveId) {
        return true;
      }
      if (selectedClass && q.grade === selectedClass.grade) return true;
      return form.questionIds.includes(q.id);
    });
  }, [questions, form.learningObjectiveId, selectedClass, form.questionIds]);

  function addRubricRow() {
    if (form.rubricCriteria.length >= 15) return;
    const next: RubricCriterion = {
      id: `rb-${Date.now()}-${form.rubricCriteria.length}`,
      criterion: '',
      maxPoints: 25,
      descriptor: '',
    };
    setForm((f) => ({ ...f, rubricCriteria: [...f.rubricCriteria, next] }));
  }

  function updateRubricRow(idx: number, patch: Partial<RubricCriterion>) {
    setForm((f) => ({
      ...f,
      rubricCriteria: f.rubricCriteria.map((r, i) => (i === idx ? { ...r, ...patch } : r)),
    }));
  }

  function removeRubricRow(idx: number) {
    setForm((f) => ({
      ...f,
      rubricCriteria: f.rubricCriteria.filter((_, i) => i !== idx),
    }));
  }

  function toggleQuestion(questionId: string) {
    setForm((f) => {
      const exists = f.questionIds.includes(questionId);
      return {
        ...f,
        questionIds: exists
          ? f.questionIds.filter((id) => id !== questionId)
          : [...f.questionIds, questionId],
      };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateAssessmentForm(form);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    if (!selectedClass) {
      setErrors({ classId: 'Kelas tidak ditemukan.' });
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onSubmit(form, selectedClass);
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Gagal menyimpan asesmen.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={editing ? 'Edit Asesmen & Rubrik' : 'Buat Asesmen Baru'}
      description="Konfigurasikan jenis asesmen, batas KKTP, bobot nilai, rubrik kriteria, dan tautan butir soal dari bank soal."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {errors.form && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]"
          >
            {errors.form}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="asm-title" className="block text-sm font-medium text-slate-700 mb-1.5">
              Judul Asesmen
            </label>
            <input
              id="asm-title"
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Contoh: Sumatif Lingkup Materi Bab 1"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.title && <p className="mt-1 text-xs text-[#c44536]">{errors.title}</p>}
          </div>

          <div>
            <label htmlFor="asm-type" className="block text-sm font-medium text-slate-700 mb-1.5">
              Jenis Asesmen
            </label>
            <select
              id="asm-type"
              value={form.type}
              onChange={(e) =>
                setForm((f) => ({ ...f, type: e.target.value as AssessmentType }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              {Object.entries(ASSESSMENT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="asm-class" className="block text-sm font-medium text-slate-700 mb-1.5">
              Kelas
            </label>
            <select
              id="asm-class"
              value={form.classId}
              onChange={(e) =>
                setForm((f) => ({ ...f, classId: e.target.value, learningObjectiveId: '' }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              <option value="">-- Pilih Kelas --</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Fase {c.phase})
                </option>
              ))}
            </select>
            {errors.classId && <p className="mt-1 text-xs text-[#c44536]">{errors.classId}</p>}
          </div>

          <div>
            <label htmlFor="asm-sem" className="block text-sm font-medium text-slate-700 mb-1.5">
              Semester
            </label>
            <select
              id="asm-sem"
              value={form.semester}
              onChange={(e) =>
                setForm((f) => ({ ...f, semester: e.target.value as SemesterType }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              <option value="ganjil">Ganjil</option>
              <option value="genap">Genap</option>
            </select>
          </div>

          <div>
            <label htmlFor="asm-date" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tanggal Pelaksanaan
            </label>
            <input
              id="asm-date"
              type="date"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-toska-600 focus:outline-none"
            />
            {errors.date && <p className="mt-1 text-xs text-[#c44536]">{errors.date}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-6">
            <label htmlFor="asm-tp" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tujuan Pembelajaran (TP)
            </label>
            <select
              id="asm-tp"
              value={form.learningObjectiveId}
              onChange={(e) =>
                setForm((f) => ({ ...f, learningObjectiveId: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              <option value="">-- Pilih TP --</option>
              <option value="umum">Umum / Lintas TP (Tanpa TP Khusus)</option>
              {filteredTps.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  {tp.code} (Kls {ROMAN_GRADE[tp.grade] || tp.grade}) — {tp.description.slice(0, 55)}
                </option>
              ))}
            </select>
            {errors.learningObjectiveId && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.learningObjectiveId}</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="asm-max" className="block text-sm font-medium text-slate-700 mb-1.5">
              Skor Maks
            </label>
            <input
              id="asm-max"
              type="number"
              min={1}
              max={100}
              value={form.maxScore}
              onChange={(e) =>
                setForm((f) => ({ ...f, maxScore: Number(e.target.value) || 0 }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-toska-600 focus:outline-none"
            />
            {errors.maxScore && <p className="mt-1 text-xs text-[#c44536]">{errors.maxScore}</p>}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="asm-kktp" className="block text-sm font-medium text-slate-700 mb-1.5">
              KKTP
            </label>
            <input
              id="asm-kktp"
              type="number"
              min={0}
              max={form.maxScore || 100}
              value={form.kktpScore}
              onChange={(e) =>
                setForm((f) => ({ ...f, kktpScore: Number(e.target.value) || 0 }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-toska-600 focus:outline-none"
            />
            {errors.kktpScore && <p className="mt-1 text-xs text-[#c44536]">{errors.kktpScore}</p>}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="asm-weight" className="block text-sm font-medium text-slate-700 mb-1.5">
              Bobot
            </label>
            <input
              id="asm-weight"
              type="number"
              min={1}
              max={100}
              value={form.weight}
              onChange={(e) =>
                setForm((f) => ({ ...f, weight: Number(e.target.value) || 0 }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-toska-600 focus:outline-none"
            />
            {errors.weight && <p className="mt-1 text-xs text-[#c44536]">{errors.weight}</p>}
          </div>
        </div>

        <div>
          <label htmlFor="asm-desc" className="block text-sm font-medium text-slate-700 mb-1.5">
            Deskripsi / Petunjuk Asesmen
          </label>
          <textarea
            id="asm-desc"
            rows={2}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Petunjuk pelaksanaan, media yang digunakan, atau catatan khusus."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none"
          />
        </div>

        {/* Rubric Builder */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Rubrik Penilaian</h3>
              <p className="text-xs text-slate-500">
                Opsional, ideal untuk asesmen praktik, proyek, observasi, dan portofolio.
              </p>
            </div>
            <button
              type="button"
              onClick={addRubricRow}
              disabled={form.rubricCriteria.length >= 15}
              className="inline-flex items-center gap-1 rounded-lg border border-toska-200 bg-white px-3 py-1.5 text-xs font-semibold text-toska-700 hover:bg-toska-50 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Kriteria
            </button>
          </div>
          {errors.rubricCriteria && (
            <p className="text-xs text-[#c44536]">{errors.rubricCriteria}</p>
          )}
          {form.rubricCriteria.length > 0 && (
            <div className="space-y-2">
              {form.rubricCriteria.map((r, idx) => (
                <div
                  key={r.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start rounded-lg border border-slate-200 bg-white p-2.5"
                >
                  <input
                    type="text"
                    value={r.criterion}
                    onChange={(e) => updateRubricRow(idx, { criterion: e.target.value })}
                    placeholder="Nama kriteria"
                    className="sm:col-span-4 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-toska-600 focus:outline-none"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={r.maxPoints}
                    onChange={(e) =>
                      updateRubricRow(idx, { maxPoints: Number(e.target.value) || 0 })
                    }
                    placeholder="Poin"
                    className="sm:col-span-2 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-mono tabular-nums focus:border-toska-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={r.descriptor}
                    onChange={(e) => updateRubricRow(idx, { descriptor: e.target.value })}
                    placeholder="Deskriptor capaian sangat baik"
                    className="sm:col-span-5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-toska-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeRubricRow(idx)}
                    aria-label={`Hapus kriteria ${idx + 1}`}
                    className="sm:col-span-1 flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#e16152]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Link questions from bank soal */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Tautkan Butir Bank Soal ({form.questionIds.length} dipilih)
            </h3>
            <p className="text-xs text-slate-500">
              Pilih soal yang sesuai TP atau tingkat kelas untuk mendokumentasikan kisi-kisi asesmen.
            </p>
          </div>
          {matchingQuestions.length === 0 ? (
            <p className="text-xs text-slate-500">
              Belum ada butir soal untuk kelas/TP ini di Bank Soal.
            </p>
          ) : (
            <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
              {matchingQuestions.map((q) => {
                const checked = form.questionIds.includes(q.id);
                return (
                  <label
                    key={q.id}
                    className="flex items-start gap-2.5 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleQuestion(q.id)}
                      className="mt-0.5 rounded border-slate-300 text-toska-600 focus:ring-toska-600"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold text-slate-800">
                        {QUESTION_TYPE_LABELS[q.questionType]} · {q.cognitiveLevel} · Skor {q.maxScore}
                      </span>
                      <span className="block text-slate-600 truncate">{q.indicator}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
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
            {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Asesmen'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
