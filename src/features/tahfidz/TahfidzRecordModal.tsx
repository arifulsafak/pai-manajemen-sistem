import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Modal } from '../../components/Modal';
import {
  TAHFIDZ_ENTRY_LABELS,
  TAHFIDZ_PASSING_SCORE,
  TAHFIDZ_PREDICATE_LABELS,
  TAHFIDZ_QUICK_NOTES,
  TAHFIDZ_RUBRIC_LEVELS,
  TAHFIDZ_STATUS_LABELS,
} from '../../utils/constants';
import { QURAN_SURAHS, getSurahMeta } from '../../utils/quranSurahs';
import {
  computeLevel4Evaluation,
  getLocalTodayIso,
  score100ToLevel4,
  validateTahfidzRecordForm,
  type TahfidzLevel,
  type TahfidzLevelScores,
} from '../../utils/tahfidzUtils';
import type {
  ClassRoom,
  SemesterType,
  Student,
  TahfidzEntryType,
  TahfidzRecord,
  TahfidzRecordFormInput,
  TahfidzTarget,
} from '../../types';

interface TahfidzRecordModalProps {
  open: boolean;
  editing: TahfidzRecord | null;
  defaultSemester: SemesterType;
  defaultExaminerName: string;
  classes: ClassRoom[];
  students: Student[];
  targets: TahfidzTarget[];
  onClose: () => void;
  onSubmit: (
    input: TahfidzRecordFormInput,
    student: Student,
    classRoom: ClassRoom
  ) => Promise<void>;
}

const RUBRIC_FIELDS: Array<{
  key: keyof TahfidzLevelScores;
  label: string;
  hint: string;
}> = [
  { key: 'fluency', label: 'Kelancaran', hint: 'Lancar tanpa banyak jeda' },
  { key: 'accuracy', label: 'Ketepatan Hafalan', hint: 'Tepat ayat, urutan & harakat' },
  { key: 'tajwid', label: 'Tajwid', hint: 'Mad, ghunnah, idgham, waqaf' },
  { key: 'makhraj', label: 'Makhraj', hint: 'Tempat keluar & sifat huruf' },
  { key: 'adab', label: 'Adab', hint: 'Sikap, fokus & penghormatan' },
];

function levelBtnClass(level: TahfidzLevel, selected: boolean): string {
  if (!selected) return 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
  if (level === 4) return 'border-toska-600 bg-toska-600 text-white';
  if (level === 3) return 'border-blue-600 bg-blue-600 text-white';
  if (level === 2) return 'border-amber-500 bg-amber-500 text-white';
  return 'border-[#c44536] bg-[#c44536] text-white';
}

export function TahfidzRecordModal({
  open,
  editing,
  defaultSemester,
  defaultExaminerName,
  classes,
  students,
  targets,
  onClose,
  onSubmit,
}: TahfidzRecordModalProps) {
  const [classFilter, setClassFilter] = useState<string>('');
  const [levels, setLevels] = useState<TahfidzLevelScores>({
    fluency: 3,
    accuracy: 3,
    tajwid: 3,
    makhraj: 3,
    adab: 4,
  });
  const [form, setForm] = useState<TahfidzRecordFormInput>({
    studentId: '',
    targetId: '',
    semester: defaultSemester,
    date: getLocalTodayIso(),
    entryType: 'setoran',
    surahNumber: 112,
    startVerse: 1,
    endVerse: 4,
    fluencyScore: 75,
    accuracyScore: 75,
    tajwidScore: 75,
    makhrajScore: 75,
    adabScore: 100,
    notes: '',
    examinerName: defaultExaminerName,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editing) {
      setClassFilter(editing.classId);
      const mappedLevels: TahfidzLevelScores = {
        fluency: score100ToLevel4(editing.fluencyScore),
        accuracy: score100ToLevel4(editing.accuracyScore),
        tajwid: score100ToLevel4(editing.tajwidScore),
        makhraj: score100ToLevel4(editing.makhrajScore),
        adab: score100ToLevel4(editing.adabScore),
      };
      setLevels(mappedLevels);
      setForm({
        studentId: editing.studentId,
        targetId: editing.targetId || '',
        semester: editing.semester,
        date: editing.date,
        entryType: editing.entryType,
        surahNumber: editing.surahNumber,
        startVerse: editing.startVerse,
        endVerse: editing.endVerse,
        fluencyScore: editing.fluencyScore,
        accuracyScore: editing.accuracyScore,
        tajwidScore: editing.tajwidScore,
        makhrajScore: editing.makhrajScore,
        adabScore: editing.adabScore,
        notes: editing.notes || '',
        examinerName: editing.examinerName || defaultExaminerName,
      });
    } else {
      const initialClassId = classes[0]?.id || '';
      setClassFilter(initialClassId);
      setLevels({
        fluency: 3,
        accuracy: 3,
        tajwid: 3,
        makhraj: 3,
        adab: 4,
      });
      setForm({
        studentId: '',
        targetId: '',
        semester: defaultSemester,
        date: getLocalTodayIso(),
        entryType: 'setoran',
        surahNumber: 112,
        startVerse: 1,
        endVerse: 4,
        fluencyScore: 75,
        accuracyScore: 75,
        tajwidScore: 75,
        makhrajScore: 75,
        adabScore: 100,
        notes: '',
        examinerName: defaultExaminerName,
      });
    }
  }, [open, editing, defaultSemester, defaultExaminerName, classes]);

  const filteredStudents = useMemo(() => {
    return students
      .filter(
        (s) =>
          s.status === 'active' &&
          (!classFilter || s.currentClassId === classFilter)
      )
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  }, [students, classFilter]);

  const selectedStudent = students.find((s) => s.id === form.studentId) || null;
  const selectedClass = selectedStudent
    ? classes.find((c) => c.id === selectedStudent.currentClassId) || null
    : null;
  const selectedSurah = getSurahMeta(form.surahNumber) || null;

  const matchingTargets = useMemo(() => {
    if (!selectedStudent) return [];
    return targets.filter(
      (t) =>
        (t.scope === 'class' && t.classId === selectedStudent.currentClassId) ||
        (t.scope === 'student' && t.studentId === selectedStudent.id)
    );
  }, [targets, selectedStudent]);

  const evaluation = useMemo(() => computeLevel4Evaluation(levels), [levels]);

  function handleSelectLevel(key: keyof TahfidzLevelScores, value: TahfidzLevel) {
    const nextLevels = { ...levels, [key]: value };
    setLevels(nextLevels);
    const ev = computeLevel4Evaluation(nextLevels);
    setForm((f) => ({
      ...f,
      fluencyScore: ev.scaledScores.fluencyScore,
      accuracyScore: ev.scaledScores.accuracyScore,
      tajwidScore: ev.scaledScores.tajwidScore,
      makhrajScore: ev.scaledScores.makhrajScore,
      adabScore: ev.scaledScores.adabScore,
    }));
  }

  function handleTargetSelect(targetId: string) {
    const tgt = targets.find((t) => t.id === targetId);
    setForm((f) => ({
      ...f,
      targetId,
      surahNumber: tgt ? tgt.surahNumber : f.surahNumber,
      startVerse: tgt ? tgt.startVerse : f.startVerse,
      endVerse: tgt ? tgt.endVerse : f.endVerse,
    }));
  }

  function handleSurahChange(nextNum: number) {
    const meta = getSurahMeta(nextNum);
    setForm((f) => ({
      ...f,
      surahNumber: nextNum,
      startVerse: 1,
      endVerse: meta ? Math.min(meta.totalVerses, 10) : 1,
    }));
  }

  function handleStepVerse(field: 'startVerse' | 'endVerse', delta: number) {
    const maxV = selectedSurah?.totalVerses || 286;
    setForm((f) => {
      if (field === 'startVerse') {
        const next = Math.max(1, Math.min(maxV, (f.startVerse || 1) + delta));
        return { ...f, startVerse: next, endVerse: Math.max(next, f.endVerse) };
      }
      const next = Math.max(1, Math.min(maxV, (f.endVerse || 1) + delta));
      return { ...f, endVerse: next };
    });
  }

  function handleToggleQuickNote(phrase: string) {
    setForm((f) => {
      const trimmed = f.notes.trim();
      if (!trimmed) return { ...f, notes: phrase };
      if (trimmed.includes(phrase)) {
        return {
          ...f,
          notes: trimmed
            .replace(phrase, '')
            .replace(/\s{2,}/g, ' ')
            .replace(/^[;,\s]+|[;,\s]+$/g, ''),
        };
      }
      return { ...f, notes: `${trimmed} ${phrase}`.trim().slice(0, 600) };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateTahfidzRecordForm(form);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    if (!selectedStudent || !selectedClass) {
      setErrors({ studentId: 'Peserta didik atau kelas tidak ditemukan.' });
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onSubmit(form, selectedStudent, selectedClass);
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Gagal menyimpan setoran tahfidz.',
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
      title={editing ? 'Edit Catatan Setoran / Murajaah' : 'Catat Setoran / Murajaah'}
      description="Skor 1–4 untuk 5 komponen (Nilai akhir = jumlah skor / 20 × 100) dengan validasi rentang ayat."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.form && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]"
          >
            {errors.form}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="thf-cls" className="block text-xs font-semibold text-slate-600 mb-1">
              Kelas
            </label>
            <select
              id="thf-cls"
              disabled={Boolean(editing)}
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setForm((f) => ({ ...f, studentId: '', targetId: '' }));
              }}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-toska-600 focus:outline-none disabled:bg-slate-50"
            >
              <option value="">Semua Kelas</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="thf-stu" className="block text-xs font-semibold text-slate-600 mb-1">
              Peserta Didik
            </label>
            <select
              id="thf-stu"
              disabled={Boolean(editing)}
              value={form.studentId}
              onChange={(e) =>
                setForm((f) => ({ ...f, studentId: e.target.value, targetId: '' }))
              }
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-toska-600 focus:outline-none disabled:bg-slate-50"
            >
              <option value="">-- Pilih Peserta Didik --</option>
              {filteredStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} {s.nis ? `(${s.nis})` : ''}
                </option>
              ))}
            </select>
            {errors.studentId && <p className="mt-1 text-xs text-[#c44536]">{errors.studentId}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="thf-date" className="block text-xs font-semibold text-slate-600 mb-1">
              Tanggal
            </label>
            <input
              id="thf-date"
              type="date"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums focus:border-toska-600 focus:outline-none"
            />
            {errors.date && <p className="mt-1 text-xs text-[#c44536]">{errors.date}</p>}
          </div>

          <div>
            <label htmlFor="thf-type" className="block text-xs font-semibold text-slate-600 mb-1">
              Jenis
            </label>
            <select
              id="thf-type"
              value={form.entryType}
              onChange={(e) =>
                setForm((f) => ({ ...f, entryType: e.target.value as TahfidzEntryType }))
              }
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-toska-600 focus:outline-none"
            >
              {Object.entries(TAHFIDZ_ENTRY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="thf-sem" className="block text-xs font-semibold text-slate-600 mb-1">
              Semester
            </label>
            <select
              id="thf-sem"
              value={form.semester}
              onChange={(e) =>
                setForm((f) => ({ ...f, semester: e.target.value as SemesterType }))
              }
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-toska-600 focus:outline-none"
            >
              <option value="ganjil">Ganjil</option>
              <option value="genap">Genap</option>
            </select>
          </div>
        </div>

        {matchingTargets.length > 0 && (
          <div>
            <label htmlFor="thf-tgt" className="block text-xs font-semibold text-slate-600 mb-1">
              Tautkan Target (Opsional)
            </label>
            <select
              id="thf-tgt"
              value={form.targetId}
              onChange={(e) => handleTargetSelect(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-toska-600 focus:outline-none"
            >
              <option value="">-- Rentang Ayat Bebas --</option>
              {matchingTargets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.surahNumber}. {t.surahName} : {t.startVerse}–{t.endVerse}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <label htmlFor="thf-surah" className="block text-xs font-semibold text-slate-600 mb-1">
              Surah (1–114)
            </label>
            <select
              id="thf-surah"
              value={form.surahNumber}
              onChange={(e) => handleSurahChange(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-toska-600 focus:outline-none"
            >
              {QURAN_SURAHS.map((s) => (
                <option key={s.surahNumber} value={s.surahNumber}>
                  {s.surahNumber}. {s.nameLatin} ({s.totalVerses} ayat)
                </option>
              ))}
            </select>
            {errors.surahNumber && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.surahNumber}</p>
            )}
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="thf-start" className="block text-xs font-semibold text-slate-600 mb-1">
              Ayat Awal
            </label>
            <div className="flex items-stretch rounded-xl border border-slate-200 overflow-hidden bg-white">
              <button
                type="button"
                aria-label="Kurangi ayat awal"
                onClick={() => handleStepVerse('startVerse', -1)}
                className="min-h-[44px] w-9 flex items-center justify-center bg-slate-50 border-r border-slate-200"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                id="thf-start"
                type="number"
                inputMode="numeric"
                min={1}
                max={selectedSurah?.totalVerses || 286}
                value={form.startVerse}
                onChange={(e) =>
                  setForm((f) => ({ ...f, startVerse: Number(e.target.value) || 0 }))
                }
                className="w-full min-h-[44px] text-center text-sm font-mono font-bold tabular-nums focus:outline-none"
              />
              <button
                type="button"
                aria-label="Tambah ayat awal"
                onClick={() => handleStepVerse('startVerse', 1)}
                className="min-h-[44px] w-9 flex items-center justify-center bg-slate-50 border-l border-slate-200"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            {errors.startVerse && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.startVerse}</p>
            )}
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="thf-end" className="block text-xs font-semibold text-slate-600 mb-1">
              Ayat Akhir
            </label>
            <div className="flex items-stretch rounded-xl border border-slate-200 overflow-hidden bg-white">
              <button
                type="button"
                aria-label="Kurangi ayat akhir"
                onClick={() => handleStepVerse('endVerse', -1)}
                className="min-h-[44px] w-9 flex items-center justify-center bg-slate-50 border-r border-slate-200"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                id="thf-end"
                type="number"
                inputMode="numeric"
                min={1}
                max={selectedSurah?.totalVerses || 286}
                value={form.endVerse}
                onChange={(e) =>
                  setForm((f) => ({ ...f, endVerse: Number(e.target.value) || 0 }))
                }
                className="w-full min-h-[44px] text-center text-sm font-mono font-bold tabular-nums focus:outline-none"
              />
              <button
                type="button"
                aria-label="Tambah ayat akhir"
                onClick={() => handleStepVerse('endVerse', 1)}
                className="min-h-[44px] w-9 flex items-center justify-center bg-slate-50 border-l border-slate-200"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            {errors.endVerse && <p className="mt-1 text-xs text-[#c44536]">{errors.endVerse}</p>}
          </div>
        </div>

        {/* 5-Component 1–4 Rubric */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Penilaian 5 Komponen (Skor 1–4)
              </h3>
              <p className="text-[11px] text-slate-500">
                Batas lulus minimal {TAHFIDZ_PASSING_SCORE}.
              </p>
            </div>
            <div className="text-right tabular-nums">
              <p className="text-sm font-bold font-mono text-slate-900">
                ({evaluation.totalRawScore}/20) × 100 = {evaluation.finalScore}
              </p>
              <p
                className={`text-xs font-semibold ${
                  evaluation.status === 'lulus' ? 'text-toska-700' : 'text-[#c44536]'
                }`}
              >
                {TAHFIDZ_PREDICATE_LABELS[evaluation.predicate]} ·{' '}
                {TAHFIDZ_STATUS_LABELS[evaluation.status]}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {RUBRIC_FIELDS.map((field) => (
              <div
                key={field.key}
                className="rounded-xl border border-slate-200 bg-white p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="text-xs font-bold text-slate-800">{field.label}</p>
                  <p className="text-[11px] text-slate-400">{field.hint}</p>
                </div>
                <div className="grid grid-cols-4 gap-1.5 sm:w-64">
                  {TAHFIDZ_RUBRIC_LEVELS.map((opt) => {
                    const selected = levels[field.key] === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleSelectLevel(field.key, opt.value)}
                        className={`min-h-[44px] rounded-lg border text-center transition-colors ${levelBtnClass(
                          opt.value,
                          selected
                        )}`}
                      >
                        <span className="block text-sm font-bold font-mono leading-none">
                          {opt.value}
                        </span>
                        <span
                          className={`block text-[9px] font-medium mt-0.5 leading-tight ${
                            selected ? 'text-white/90' : 'text-slate-500'
                          }`}
                        >
                          {opt.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-600">Catatan Cepat</p>
          <div className="flex flex-wrap gap-1.5">
            {TAHFIDZ_QUICK_NOTES.map((phrase) => {
              const active = form.notes.includes(phrase);
              return (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => handleToggleQuickNote(phrase)}
                  className={`min-h-[34px] rounded-lg border px-2.5 text-[11px] font-medium ${
                    active
                      ? 'border-toska-600 bg-toska-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {phrase}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="thf-examiner" className="block text-xs font-semibold text-slate-600 mb-1">
              Nama Penyimak
            </label>
            <input
              id="thf-examiner"
              type="text"
              value={form.examinerName}
              onChange={(e) => setForm((f) => ({ ...f, examinerName: e.target.value }))}
              placeholder="Nama guru PAI / ustadz"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-toska-600 focus:outline-none"
            />
            {errors.examinerName && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.examinerName}</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="thf-notes" className="block text-xs font-semibold text-slate-600 mb-1">
              Catatan Koreksi &amp; Pembinaan
            </label>
            <input
              id="thf-notes"
              type="text"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Catatan tajwid, ayat yang perlu diulang, atau apresiasi."
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-toska-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] rounded-xl bg-toska-600 px-5 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Setoran'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
