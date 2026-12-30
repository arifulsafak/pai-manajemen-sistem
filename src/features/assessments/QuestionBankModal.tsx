import React, { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import {
  COGNITIVE_LEVEL_LABELS,
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  ROMAN_GRADE,
} from '../../utils/constants';
import { validateQuestionBankForm } from '../../utils/assessmentUtils';
import type {
  CognitiveLevel,
  DifficultyLevel,
  LearningObjective,
  QuestionBankFormInput,
  QuestionBankItem,
  QuestionType,
} from '../../types';

interface QuestionBankModalProps {
  open: boolean;
  editing: QuestionBankItem | null;
  tps: LearningObjective[];
  onClose: () => void;
  onSubmit: (input: QuestionBankFormInput, linkedTp: LearningObjective) => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function QuestionBankModal({
  open,
  editing,
  tps,
  onClose,
  onSubmit,
}: QuestionBankModalProps) {
  const [form, setForm] = useState<QuestionBankFormInput>({
    learningObjectiveId: '',
    questionType: 'pg',
    cognitiveLevel: 'C2',
    difficulty: 'sedang',
    indicator: '',
    prompt: '',
    options: ['', '', '', ''],
    answerKey: '',
    maxScore: 10,
    sourceReference: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editing) {
      const paddedOptions = [...(editing.options || [])];
      while (paddedOptions.length < 4) paddedOptions.push('');
      setForm({
        learningObjectiveId: editing.learningObjectiveId,
        questionType: editing.questionType,
        cognitiveLevel: editing.cognitiveLevel,
        difficulty: editing.difficulty,
        indicator: editing.indicator,
        prompt: editing.prompt,
        options: paddedOptions.slice(0, 4),
        answerKey: editing.answerKey,
        maxScore: editing.maxScore,
        sourceReference: editing.sourceReference || '',
      });
    } else {
      setForm({
        learningObjectiveId: tps[0]?.id || '',
        questionType: 'pg',
        cognitiveLevel: 'C2',
        difficulty: 'sedang',
        indicator: '',
        prompt: '',
        options: ['', '', '', ''],
        answerKey: '',
        maxScore: 10,
        sourceReference: '',
      });
    }
  }, [open, editing, tps]);

  const linkedTp = tps.find((t) => t.id === form.learningObjectiveId) || null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateQuestionBankForm(form);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    if (!linkedTp) {
      setErrors({ learningObjectiveId: 'TP acuan kisi-kisi tidak ditemukan.' });
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onSubmit(form, linkedTp);
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Gagal menyimpan butir soal.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? 'Edit Soal & Kisi-Kisi' : 'Tambah Soal & Kisi-Kisi'}
      description="Susun indikator kisi-kisi yang tertaut langsung ke TP, elemen PAI, level kognitif (C1–C6), dan kunci jawaban."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.form && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]"
          >
            {errors.form}
          </div>
        )}

        <div>
          <label htmlFor="qbk-tp" className="block text-sm font-medium text-slate-700 mb-1.5">
            TP Acuan Kisi-Kisi
          </label>
          <select
            id="qbk-tp"
            value={form.learningObjectiveId}
            onChange={(e) => setForm((f) => ({ ...f, learningObjectiveId: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          >
            <option value="">-- Pilih TP --</option>
            {tps.map((tp) => (
              <option key={tp.id} value={tp.id}>
                {tp.code} · Kls {ROMAN_GRADE[tp.grade] || tp.grade} ({tp.element}) —{' '}
                {tp.description.slice(0, 60)}
              </option>
            ))}
          </select>
          {errors.learningObjectiveId && (
            <p className="mt-1 text-xs text-[#c44536]">{errors.learningObjectiveId}</p>
          )}
          {linkedTp && (
            <p className="mt-1 text-xs text-slate-500">
              Elemen otomatis: <span className="font-medium text-slate-700">{linkedTp.element}</span> · Fase {linkedTp.phase} · Semester {linkedTp.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label htmlFor="qbk-type" className="block text-sm font-medium text-slate-700 mb-1.5">
              Bentuk Soal
            </label>
            <select
              id="qbk-type"
              value={form.questionType}
              onChange={(e) =>
                setForm((f) => ({ ...f, questionType: e.target.value as QuestionType }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              {Object.entries(QUESTION_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="qbk-cog" className="block text-sm font-medium text-slate-700 mb-1.5">
              Level Kognitif
            </label>
            <select
              id="qbk-cog"
              value={form.cognitiveLevel}
              onChange={(e) =>
                setForm((f) => ({ ...f, cognitiveLevel: e.target.value as CognitiveLevel }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              {Object.entries(COGNITIVE_LEVEL_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="qbk-diff" className="block text-sm font-medium text-slate-700 mb-1.5">
              Kesukaran
            </label>
            <select
              id="qbk-diff"
              value={form.difficulty}
              onChange={(e) =>
                setForm((f) => ({ ...f, difficulty: e.target.value as DifficultyLevel }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              {Object.entries(DIFFICULTY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="qbk-max" className="block text-sm font-medium text-slate-700 mb-1.5">
              Skor Maks
            </label>
            <input
              id="qbk-max"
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
        </div>

        <div>
          <label htmlFor="qbk-ind" className="block text-sm font-medium text-slate-700 mb-1.5">
            Indikator Soal (Kisi-Kisi)
          </label>
          <input
            id="qbk-ind"
            type="text"
            value={form.indicator}
            onChange={(e) => setForm((f) => ({ ...f, indicator: e.target.value }))}
            placeholder="Contoh: Disajikan ilustrasi sikap sehari-hari, peserta didik dapat menentukan perilaku teladan Asmaul Husna."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
          {errors.indicator && <p className="mt-1 text-xs text-[#c44536]">{errors.indicator}</p>}
        </div>

        <div>
          <label htmlFor="qbk-prompt" className="block text-sm font-medium text-slate-700 mb-1.5">
            Rumusan Soal / Instruksi Tugas
          </label>
          <textarea
            id="qbk-prompt"
            rows={3}
            value={form.prompt}
            onChange={(e) => setForm((f) => ({ ...f, prompt: e.target.value }))}
            placeholder="Tuliskan pertanyaan atau instruksi penilaian praktik/proyek."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
          {errors.prompt && <p className="mt-1 text-xs text-[#c44536]">{errors.prompt}</p>}
        </div>

        {form.questionType === 'pg' && (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-xs font-semibold text-slate-700">Opsi Pilihan Ganda</p>
            {OPTION_LETTERS.map((letter, idx) => (
              <div key={letter} className="flex items-center gap-2">
                <span className="w-6 text-xs font-bold text-slate-500 text-center">{letter}.</span>
                <input
                  type="text"
                  value={form.options[idx] || ''}
                  onChange={(e) => {
                    const next = [...form.options];
                    next[idx] = e.target.value;
                    setForm((f) => ({ ...f, options: next }));
                  }}
                  placeholder={`Opsi ${letter}`}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-toska-600 focus:outline-none"
                />
              </div>
            ))}
            {errors.options && <p className="text-xs text-[#c44536]">{errors.options}</p>}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="qbk-key" className="block text-sm font-medium text-slate-700 mb-1.5">
              Kunci Jawaban / Pedoman Penskoran
            </label>
            <input
              id="qbk-key"
              type="text"
              value={form.answerKey}
              onChange={(e) => setForm((f) => ({ ...f, answerKey: e.target.value }))}
              placeholder="Contoh: B / atau kriteria skor ringkas"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="qbk-src" className="block text-sm font-medium text-slate-700 mb-1.5">
              Referensi Sumber (Opsional)
            </label>
            <input
              id="qbk-src"
              type="text"
              value={form.sourceReference}
              onChange={(e) => setForm((f) => ({ ...f, sourceReference: e.target.value }))}
              placeholder="Contoh: Buku Paket PAI Kelas IV Bab 2"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none"
            />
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
            {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Soal'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
