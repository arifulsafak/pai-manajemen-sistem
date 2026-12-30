import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '../../components/Modal';
import {
  LESSON_MODULE_STATUS_LABELS,
  LOVE_CURRICULUM_THEMES,
  ROMAN_GRADE,
} from '../../utils/constants';
import { validateLessonModuleForm } from '../../utils/planningUtils';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type {
  ClassRoom,
  CurriculumItem,
  LearningObjective,
  LessonModule,
  LessonModuleFormInput,
  LessonModuleStatus,
  MaterialItem,
} from '../../types';

interface LessonModuleModalProps {
  open: boolean;
  editingItem: LessonModule | null;
  existingModules: LessonModule[];
  curriculumItems: CurriculumItem[];
  learningObjectives: LearningObjective[];
  materials: MaterialItem[];
  classes: ClassRoom[];
  onClose: () => void;
  onSubmit: (
    input: LessonModuleFormInput,
    linkedTp: LearningObjective,
    editingId?: string
  ) => Promise<void>;
}

const EMPTY_FORM: LessonModuleFormInput = {
  title: '',
  code: '',
  curriculumItemId: '',
  learningObjectiveId: '',
  materialId: '',
  classId: '',
  jpAllocation: 3,
  meetingCount: 1,
  status: 'draft',
  learningGoal: '',
  materialSummary: '',
  prerequisites: '',
  mediaResources: '',
  openingActivity: '',
  coreActivity: '',
  closingActivity: '',
  assessmentPlan: '',
  differentiation: '',
  reflection: '',
  deepLearning: '',
  loveCurriculumThemes: [],
  loveCurriculumNotes: '',
  sourceDocument: '',
  sourceUrl: '',
};

type EditorStep = 'identitas' | 'kegiatan' | 'asesmen' | 'pendalaman';

export function LessonModuleModal({
  open,
  editingItem,
  existingModules,
  curriculumItems,
  learningObjectives,
  materials,
  classes,
  onClose,
  onSubmit,
}: LessonModuleModalProps) {
  const [form, setForm] = useState<LessonModuleFormInput>(EMPTY_FORM);
  const [step, setStep] = useState<EditorStep>('identitas');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep('identitas');
    if (editingItem) {
      setForm({
        title: editingItem.title,
        code: editingItem.code,
        curriculumItemId: editingItem.curriculumItemId,
        learningObjectiveId: editingItem.learningObjectiveId,
        materialId: editingItem.materialId || '',
        classId: editingItem.classId || '',
        jpAllocation: editingItem.jpAllocation,
        meetingCount: editingItem.meetingCount,
        status: editingItem.status,
        learningGoal: editingItem.learningGoal,
        materialSummary: editingItem.materialSummary,
        prerequisites: editingItem.prerequisites,
        mediaResources: editingItem.mediaResources,
        openingActivity: editingItem.openingActivity,
        coreActivity: editingItem.coreActivity,
        closingActivity: editingItem.closingActivity,
        assessmentPlan: editingItem.assessmentPlan,
        differentiation: editingItem.differentiation,
        reflection: editingItem.reflection,
        deepLearning: editingItem.deepLearning,
        loveCurriculumThemes: [...(editingItem.loveCurriculumThemes || [])],
        loveCurriculumNotes: editingItem.loveCurriculumNotes,
        sourceDocument: editingItem.sourceDocument,
        sourceUrl: editingItem.sourceUrl || '',
      });
    } else {
      const firstTp = learningObjectives[0];
      const firstCp = firstTp
        ? curriculumItems.find((c) => c.id === firstTp.curriculumItemId)
        : curriculumItems[0];
      const matchingClass = firstTp
        ? classes.find((c) => c.grade === firstTp.grade)
        : classes[0];
      setForm({
        ...EMPTY_FORM,
        curriculumItemId: firstCp?.id || '',
        learningObjectiveId: firstTp?.id || '',
        classId: matchingClass?.id || '',
        jpAllocation: firstTp && firstTp.jpAllocation > 0 ? firstTp.jpAllocation : 3,
        learningGoal: firstTp?.description || '',
        sourceDocument: firstCp?.sourceDocument || '',
        sourceUrl: firstCp?.sourceUrl || '',
      });
    }
    setErrors({});
  }, [open, editingItem, curriculumItems, learningObjectives, classes]);

  const filteredTps = useMemo(() => {
    if (!form.curriculumItemId) return learningObjectives;
    return learningObjectives.filter((tp) => tp.curriculumItemId === form.curriculumItemId);
  }, [learningObjectives, form.curriculumItemId]);

  const filteredMaterials = useMemo(() => {
    if (!form.learningObjectiveId) return materials;
    return materials.filter((m) => m.learningObjectiveId === form.learningObjectiveId);
  }, [materials, form.learningObjectiveId]);

  const linkedTp = useMemo(
    () => learningObjectives.find((tp) => tp.id === form.learningObjectiveId) || null,
    [learningObjectives, form.learningObjectiveId]
  );

  function handleSelectCp(cpId: string) {
    const cp = curriculumItems.find((c) => c.id === cpId);
    const firstTp = learningObjectives.find((t) => t.curriculumItemId === cpId);
    setForm((prev) => ({
      ...prev,
      curriculumItemId: cpId,
      learningObjectiveId: firstTp?.id || '',
      materialId: '',
      learningGoal: prev.learningGoal || firstTp?.description || '',
      sourceDocument: prev.sourceDocument || cp?.sourceDocument || '',
      sourceUrl: prev.sourceUrl || cp?.sourceUrl || '',
    }));
  }

  function handleSelectTp(tpId: string) {
    const tp = learningObjectives.find((t) => t.id === tpId);
    const cls = tp ? classes.find((c) => c.grade === tp.grade) : undefined;
    setForm((prev) => ({
      ...prev,
      learningObjectiveId: tpId,
      materialId: '',
      classId: cls?.id || prev.classId,
      jpAllocation: tp && tp.jpAllocation > 0 ? tp.jpAllocation : prev.jpAllocation,
      learningGoal: tp?.description || prev.learningGoal,
    }));
  }

  function handleSelectMaterial(matId: string) {
    const mat = materials.find((m) => m.id === matId);
    setForm((prev) => ({
      ...prev,
      materialId: matId,
      materialSummary: mat ? prev.materialSummary || mat.summary : prev.materialSummary,
      title: mat && !prev.title ? mat.title : prev.title,
    }));
  }

  function toggleTheme(theme: string) {
    setForm((prev) => {
      const exists = prev.loveCurriculumThemes.includes(theme);
      return {
        ...prev,
        loveCurriculumThemes: exists
          ? prev.loveCurriculumThemes.filter((t) => t !== theme)
          : [...prev.loveCurriculumThemes, theme],
      };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateLessonModuleForm(form, existingModules, editingItem?.id);
    if (!check.valid) {
      setErrors(check.errors);
      if (
        check.errors.title ||
        check.errors.code ||
        check.errors.curriculumItemId ||
        check.errors.learningObjectiveId ||
        check.errors.jpAllocation ||
        check.errors.meetingCount
      ) {
        setStep('identitas');
      } else if (check.errors.openingActivity || check.errors.coreActivity || check.errors.closingActivity) {
        setStep('kegiatan');
      } else if (check.errors.assessmentPlan || check.errors.differentiation || check.errors.reflection) {
        setStep('asesmen');
      } else {
        setStep('pendalaman');
      }
      return;
    }
    if (!linkedTp) {
      setErrors({ learningObjectiveId: 'TP terkait tidak ditemukan.' });
      setStep('identitas');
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

  const steps: { id: EditorStep; label: string }[] = [
    { id: 'identitas', label: '1. Identitas & TP' },
    { id: 'kegiatan', label: '2. Kegiatan Inti' },
    { id: 'asesmen', label: '3. Asesmen & Refleksi' },
    { id: 'pendalaman', label: '4. Mendalam & KBC' },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editingItem ? 'Edit Modul Ajar PAI' : 'Susun Modul Ajar PAI'}
      description="Terhubung langsung ke CP, TP/ATP, dan materi yang telah Anda simpan. Mendukung Pembelajaran Mendalam dan Kurikulum Berbasis Cinta."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.form && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]" role="alert">
            {errors.form}
          </div>
        )}

        <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 pb-2">
          {steps.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                step === s.id
                  ? 'bg-toska-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {step === 'identitas' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="mod-code" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Kode Modul
                </label>
                <input
                  id="mod-code"
                  type="text"
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="Contoh: MA-4.1"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
                />
                {errors.code && <p className="mt-1 text-xs text-[#c44536]">{errors.code}</p>}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="mod-title" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Judul Modul Ajar
                </label>
                <input
                  id="mod-title"
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Judul modul ajar atau topik pembelajaran"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
                />
                {errors.title && <p className="mt-1 text-xs text-[#c44536]">{errors.title}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="mod-cp" className="block text-sm font-medium text-slate-700 mb-1.5">
                  CP Sumber
                </label>
                <select
                  id="mod-cp"
                  value={form.curriculumItemId}
                  onChange={(e) => handleSelectCp(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
                >
                  <option value="">-- Pilih CP --</option>
                  {curriculumItems.map((cp) => (
                    <option key={cp.id} value={cp.id}>
                      Fase {cp.phase} · {cp.code} · {cp.element}
                    </option>
                  ))}
                </select>
                {errors.curriculumItemId && (
                  <p className="mt-1 text-xs text-[#c44536]">{errors.curriculumItemId}</p>
                )}
              </div>

              <div>
                <label htmlFor="mod-tp" className="block text-sm font-medium text-slate-700 mb-1.5">
                  TP / ATP Terkait
                </label>
                <select
                  id="mod-tp"
                  value={form.learningObjectiveId}
                  onChange={(e) => handleSelectTp(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
                >
                  <option value="">-- Pilih TP --</option>
                  {filteredTps.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      Kls {ROMAN_GRADE[tp.grade]} · {tp.semester === 'ganjil' ? 'Ganjil' : 'Genap'} ·{' '}
                      {tp.code}
                    </option>
                  ))}
                </select>
                {errors.learningObjectiveId && (
                  <p className="mt-1 text-xs text-[#c44536]">{errors.learningObjectiveId}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="mod-mat" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Tautkan Materi (Opsional)
                </label>
                <select
                  id="mod-mat"
                  value={form.materialId}
                  onChange={(e) => handleSelectMaterial(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
                >
                  <option value="">-- Tanpa tautan materi --</option>
                  {filteredMaterials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} ({m.jpAllocation} JP)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mod-jp" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Alokasi JP
                </label>
                <input
                  id="mod-jp"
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
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none"
                />
                {errors.jpAllocation && (
                  <p className="mt-1 text-xs text-[#c44536]">{errors.jpAllocation}</p>
                )}
              </div>

              <div>
                <label htmlFor="mod-meetings" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Pertemuan
                </label>
                <input
                  id="mod-meetings"
                  type="number"
                  min={1}
                  max={20}
                  value={form.meetingCount}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      meetingCount: Number.parseInt(e.target.value || '0', 10),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none"
                />
                {errors.meetingCount && (
                  <p className="mt-1 text-xs text-[#c44536]">{errors.meetingCount}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="mod-class" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Rombel Sasaran (Opsional)
                </label>
                <select
                  id="mod-class"
                  value={form.classId}
                  onChange={(e) => setForm((f) => ({ ...f, classId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
                >
                  <option value="">Semua rombel sesuai tingkat</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Fase {c.phase})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mod-status" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Status Modul
                </label>
                <select
                  id="mod-status"
                  value={form.status}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, status: e.target.value as LessonModuleStatus }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
                >
                  {Object.entries(LESSON_MODULE_STATUS_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="mod-goal" className="block text-sm font-medium text-slate-700 mb-1.5">
                Tujuan Pembelajaran
              </label>
              <textarea
                id="mod-goal"
                rows={3}
                value={form.learningGoal}
                onChange={(e) => setForm((f) => ({ ...f, learningGoal: e.target.value }))}
                placeholder="Terisi otomatis dari TP yang dipilih, dapat disesuaikan."
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="mod-prereq" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Prasyarat / Pemahaman Bermakna
                </label>
                <textarea
                  id="mod-prereq"
                  rows={2}
                  value={form.prerequisites}
                  onChange={(e) => setForm((f) => ({ ...f, prerequisites: e.target.value }))}
                  placeholder="Kompetensi awal & pertanyaan pemantik"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="mod-media" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Media & Sumber Belajar
                </label>
                <textarea
                  id="mod-media"
                  rows={2}
                  value={form.mediaResources}
                  onChange={(e) => setForm((f) => ({ ...f, mediaResources: e.target.value }))}
                  placeholder="Buku siswa, mushaf, LKPD, media visual"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {step === 'kegiatan' && (
          <div className="space-y-4">
            <div>
              <label htmlFor="mod-summary" className="block text-sm font-medium text-slate-700 mb-1.5">
                Ringkasan Materi Pokok
              </label>
              <textarea
                id="mod-summary"
                rows={2}
                value={form.materialSummary}
                onChange={(e) => setForm((f) => ({ ...f, materialSummary: e.target.value }))}
                placeholder="Poin-poin inti materi yang dibahas pada modul ini."
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="mod-open" className="block text-sm font-medium text-slate-700 mb-1.5">
                Kegiatan Pendahuluan
              </label>
              <textarea
                id="mod-open"
                rows={3}
                value={form.openingActivity}
                onChange={(e) => setForm((f) => ({ ...f, openingActivity: e.target.value }))}
                placeholder="Salam, doa, apersepsi, pertanyaan pemantik, dan penyampaian tujuan."
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="mod-core" className="block text-sm font-medium text-slate-700 mb-1.5">
                Kegiatan Inti
              </label>
              <textarea
                id="mod-core"
                rows={5}
                value={form.coreActivity}
                onChange={(e) => setForm((f) => ({ ...f, coreActivity: e.target.value }))}
                placeholder="Langkah memahami, mengaplikasi, dan merefleksi secara aktif."
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="mod-close" className="block text-sm font-medium text-slate-700 mb-1.5">
                Kegiatan Penutup
              </label>
              <textarea
                id="mod-close"
                rows={3}
                value={form.closingActivity}
                onChange={(e) => setForm((f) => ({ ...f, closingActivity: e.target.value }))}
                placeholder="Simpulan bersama, umpan balik, tindak lanjut, dan doa penutup."
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              />
            </div>
          </div>
        )}

        {step === 'asesmen' && (
          <div className="space-y-4">
            <div>
              <label htmlFor="mod-assessment" className="block text-sm font-medium text-slate-700 mb-1.5">
                Rencana Asesmen (Diagnostik, Formatif & Sumatif)
              </label>
              <textarea
                id="mod-assessment"
                rows={4}
                value={form.assessmentPlan}
                onChange={(e) => setForm((f) => ({ ...f, assessmentPlan: e.target.value }))}
                placeholder="Teknik, instrumen, rubrik singkat, serta rencana tindak lanjut (remedial/pengayaan)."
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="mod-diff" className="block text-sm font-medium text-slate-700 mb-1.5">
                Diferensiasi Pembelajaran
              </label>
              <textarea
                id="mod-diff"
                rows={3}
                value={form.differentiation}
                onChange={(e) => setForm((f) => ({ ...f, differentiation: e.target.value }))}
                placeholder="Diferensiasi konten, proses, atau produk sesuai kesiapan dan profil belajar siswa."
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="mod-reflection" className="block text-sm font-medium text-slate-700 mb-1.5">
                Refleksi Guru & Peserta Didik
              </label>
              <textarea
                id="mod-reflection"
                rows={3}
                value={form.reflection}
                onChange={(e) => setForm((f) => ({ ...f, reflection: e.target.value }))}
                placeholder="Pertanyaan refleksi ketercapaian tujuan dan perbaikan pertemuan berikutnya."
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              />
            </div>
          </div>
        )}

        {step === 'pendalaman' && (
          <div className="space-y-4">
            <div>
              <label htmlFor="mod-deep" className="block text-sm font-medium text-slate-700 mb-1.5">
                Pembelajaran Mendalam (Deep Learning)
              </label>
              <textarea
                id="mod-deep"
                rows={3}
                value={form.deepLearning}
                onChange={(e) => setForm((f) => ({ ...f, deepLearning: e.target.value }))}
                placeholder="Rancangan prinsip berkesadaran (mindful), bermakna (meaningful), dan menggembirakan (joyful)."
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              />
            </div>

            <div>
              <p className="block text-sm font-medium text-slate-700 mb-2">
                Kurikulum Berbasis Cinta (Pilih Tema yang Diintegrasikan)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {LOVE_CURRICULUM_THEMES.map((theme) => {
                  const checked = form.loveCurriculumThemes.includes(theme);
                  return (
                    <label
                      key={theme}
                      className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm cursor-pointer transition-colors ${
                        checked
                          ? 'border-toska-600 bg-toska-50/60 text-toska-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTheme(theme)}
                        className="h-4 w-4 rounded border-slate-300 text-toska-600 focus:ring-toska-600"
                      />
                      <span>{theme}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="mod-kbc" className="block text-sm font-medium text-slate-700 mb-1.5">
                Implementasi Kurikulum Berbasis Cinta
              </label>
              <textarea
                id="mod-kbc"
                rows={3}
                value={form.loveCurriculumNotes}
                onChange={(e) => setForm((f) => ({ ...f, loveCurriculumNotes: e.target.value }))}
                placeholder="Pembiasaan kasih sayang, empati, adab, dan keteladanan selama pembelajaran."
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="mod-src" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Referensi Dokumen Resmi (Opsional)
                </label>
                <input
                  id="mod-src"
                  type="text"
                  value={form.sourceDocument}
                  onChange={(e) => setForm((f) => ({ ...f, sourceDocument: e.target.value }))}
                  placeholder="Nama buku teks atau dokumen acuan"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="mod-url" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Tautan Referensi (Opsional)
                </label>
                <input
                  id="mod-url"
                  type="url"
                  value={form.sourceUrl}
                  onChange={(e) => setForm((f) => ({ ...f, sourceUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
                />
                {errors.sourceUrl && (
                  <p className="mt-1 text-xs text-[#c44536]">{errors.sourceUrl}</p>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="flex items-center gap-2">
            {step !== 'identitas' && (
              <button
                type="button"
                onClick={() => {
                  const idx = steps.findIndex((s) => s.id === step);
                  if (idx > 0) setStep(steps[idx - 1].id);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Sebelumnya
              </button>
            )}
            {step !== 'pendalaman' && (
              <button
                type="button"
                onClick={() => {
                  const idx = steps.findIndex((s) => s.id === step);
                  if (idx < steps.length - 1) setStep(steps[idx + 1].id);
                }}
                className="rounded-lg border border-toska-200 bg-toska-50 px-3.5 py-2 text-xs font-medium text-toska-800 hover:bg-toska-100"
              >
                Bagian Berikutnya
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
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
              {saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan Modul Ajar'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
