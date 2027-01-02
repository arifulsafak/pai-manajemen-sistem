import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search, Sparkles } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { QURAN_SURAHS, formatSurahRange, getSurahMeta } from '../../utils/quranSurahs';
import { validateTahfidzTargetForm } from '../../utils/tahfidzUtils';
import {
  TAHFIDZ_TARGET_KIND_LABELS,
  getDefaultTahfidzPrograms,
  getSurahListForProgram,
  inferProgramIdForRange,
  isTargetActive,
} from '../../utils/tahfidzProgramUtils';
import type { TahfidzBatchTargetItem } from '../../repositories/tahfidzRepository';
import type {
  ClassRoom,
  DocumentSemesterScope,
  SemesterType,
  Student,
  TahfidzProgram,
  TahfidzTarget,
  TahfidzTargetFormInput,
  TahfidzTargetKind,
  TahfidzTargetScope,
} from '../../types';

export interface TahfidzTargetPrefill {
  scope?: TahfidzTargetScope;
  classId?: string;
  studentId?: string;
  semester?: DocumentSemesterScope;
  programId?: string;
  targetKind?: TahfidzTargetKind;
  surahNumber?: number;
  startVerse?: number;
  endVerse?: number;
  isPublished?: boolean;
  isNextMemorization?: boolean;
  guidance?: string;
  periodLabel?: string;
  notes?: string;
  replacesTargetId?: string;
}

interface TahfidzTargetModalProps {
  open: boolean;
  editing: TahfidzTarget | null;
  prefill?: TahfidzTargetPrefill | null;
  defaultSemester: SemesterType;
  classes: ClassRoom[];
  students: Student[];
  programs?: TahfidzProgram[];
  allTargets?: TahfidzTarget[];
  onClose: () => void;
  onSubmit: (
    input: TahfidzTargetFormInput,
    classRoom: ClassRoom,
    student: Student | null
  ) => Promise<void>;
  onSubmitBatch?: (
    baseInput: Omit<TahfidzTargetFormInput, 'surahNumber' | 'startVerse' | 'endVerse'>,
    items: TahfidzBatchTargetItem[],
    classRoom: ClassRoom,
    student: Student | null
  ) => Promise<void>;
}

interface BatchSelection {
  startVerse: number;
  endVerse: number;
}

export function TahfidzTargetModal({
  open,
  editing,
  prefill,
  defaultSemester,
  classes,
  students,
  programs,
  allTargets = [],
  onClose,
  onSubmit,
  onSubmitBatch,
}: TahfidzTargetModalProps) {
  const effectivePrograms = useMemo(
    () => (programs && programs.length > 0 ? programs : getDefaultTahfidzPrograms('')),
    [programs]
  );

  const [entryMode, setEntryMode] = useState<'single' | 'multi'>('single');
  const [multiSearch, setMultiSearch] = useState('');
  const [multiSelected, setMultiSelected] = useState<Record<number, BatchSelection>>({});

  const [form, setForm] = useState<TahfidzTargetFormInput>({
    scope: 'class',
    classId: '',
    studentId: '',
    semester: defaultSemester,
    surahNumber: 114,
    startVerse: 1,
    endVerse: 6,
    dueDate: '',
    notes: '',
    programId: 'juz-30',
    targetKind: 'reguler',
    isPublished: true,
    isNextMemorization: false,
    guidance: '',
    periodLabel: '',
    replacesTargetId: '',
    changeReason: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setMultiSearch('');
    setMultiSelected({});
    if (editing) {
      setEntryMode('single');
      setForm({
        scope: editing.scope,
        classId: editing.classId,
        studentId: editing.studentId || '',
        semester: editing.semester,
        surahNumber: editing.surahNumber,
        startVerse: editing.startVerse,
        endVerse: editing.endVerse,
        dueDate: editing.dueDate || '',
        notes: editing.notes || '',
        programId:
          editing.programId ||
          inferProgramIdForRange(editing.surahNumber, editing.startVerse, editing.endVerse),
        targetKind: editing.targetKind || 'reguler',
        isPublished: editing.isPublished !== false,
        isNextMemorization: Boolean(editing.isNextMemorization),
        guidance: editing.guidance || '',
        periodLabel: editing.periodLabel || '',
        replacesTargetId: editing.replacesTargetId || '',
        changeReason: '',
      });
    } else if (prefill) {
      setEntryMode('single');
      const sNum = prefill.surahNumber ?? 114;
      const meta = getSurahMeta(sNum);
      setForm({
        scope: prefill.scope || 'student',
        classId: prefill.classId || classes[0]?.id || '',
        studentId: prefill.studentId || '',
        semester: prefill.semester || defaultSemester,
        surahNumber: sNum,
        startVerse: prefill.startVerse ?? 1,
        endVerse: prefill.endVerse ?? (meta?.totalVerses || 1),
        dueDate: '',
        notes: prefill.notes || '',
        programId:
          prefill.programId ||
          inferProgramIdForRange(sNum, prefill.startVerse ?? 1, prefill.endVerse ?? 1),
        targetKind: prefill.targetKind || 'reguler',
        isPublished: prefill.isPublished !== false,
        isNextMemorization: Boolean(prefill.isNextMemorization),
        guidance: prefill.guidance || '',
        periodLabel: prefill.periodLabel || '',
        replacesTargetId: prefill.replacesTargetId || '',
        changeReason: 'Penetapan target baru',
      });
    } else {
      setEntryMode('single');
      setForm({
        scope: 'class',
        classId: classes[0]?.id || '',
        studentId: '',
        semester: defaultSemester,
        surahNumber: 114,
        startVerse: 1,
        endVerse: 6,
        dueDate: '',
        notes: '',
        programId: 'juz-30',
        targetKind: 'reguler',
        isPublished: true,
        isNextMemorization: false,
        guidance: '',
        periodLabel: '',
        replacesTargetId: '',
        changeReason: 'Penetapan target baru',
      });
    }
  }, [open, editing, prefill, defaultSemester, classes]);

  const selectedClass = classes.find((c) => c.id === form.classId) || null;
  const selectedSurah = getSurahMeta(form.surahNumber) || null;
  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.status === 'active' && s.currentClassId === form.classId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id')),
    [students, form.classId]
  );

  // Active class targets for optional replacement when targetKind === 'penyesuaian'
  const replaceableClassTargets = useMemo(
    () =>
      allTargets.filter(
        (t) =>
          t.scope === 'class' &&
          t.classId === form.classId &&
          isTargetActive(t) &&
          t.id !== editing?.id
      ),
    [allTargets, form.classId, editing?.id]
  );

  const selectedProgram = useMemo(
    () => effectivePrograms.find((p) => p.id === form.programId) || null,
    [effectivePrograms, form.programId]
  );

  // Show program-ordered surahs first when a specific program is selected; fallback to all 114 for 'all'
  const surahOptions = useMemo(() => {
    if (form.programId === 'all' || !selectedProgram) {
      return QURAN_SURAHS.map((s) => ({
        surahNumber: s.surahNumber,
        label: `${s.surahNumber}. ${s.nameLatin} (${s.totalVerses} ayat · Juz ${s.juzHint})`,
      }));
    }
    const list = getSurahListForProgram(selectedProgram);
    const inProgNums = new Set(list.map((s) => s.surahNumber));
    const options = list.map((s, idx) => ({
      surahNumber: s.surahNumber,
      label: `${idx + 1}. Q.S. ${s.nameLatin} (${s.surahNumber}) · ${s.startVerse}–${s.endVerse}`,
    }));
    // Keep current surah selectable even if outside program
    if (!inProgNums.has(form.surahNumber)) {
      const cur = getSurahMeta(form.surahNumber);
      if (cur) {
        options.unshift({
          surahNumber: cur.surahNumber,
          label: `${cur.surahNumber}. ${cur.nameLatin} (di luar urutan ${selectedProgram.shortLabel})`,
        });
      }
    }
    return options;
  }, [form.programId, selectedProgram, form.surahNumber]);

  function handleProgramChange(nextProgramId: string) {
    if (nextProgramId === 'all') {
      setForm((f) => ({ ...f, programId: 'all' }));
      return;
    }
    const prog = effectivePrograms.find((p) => p.id === nextProgramId);
    const firstSeg = prog?.segments[0];
    if (firstSeg) {
      setForm((f) => ({
        ...f,
        programId: nextProgramId,
        surahNumber: firstSeg.surahNumber,
        startVerse: firstSeg.startVerse,
        endVerse: firstSeg.endVerse,
      }));
    } else {
      setForm((f) => ({ ...f, programId: nextProgramId }));
    }
  }

  function handleSurahChange(nextNum: number) {
    const meta = getSurahMeta(nextNum);
    const seg = selectedProgram?.segments.find((s) => s.surahNumber === nextNum);
    setForm((f) => ({
      ...f,
      surahNumber: nextNum,
      startVerse: seg ? seg.startVerse : 1,
      endVerse: seg ? seg.endVerse : meta ? meta.totalVerses : 1,
    }));
  }

  // Multi-surah list derived from selected program (or all 114 surahs)
  const multiSurahCatalog = useMemo(() => {
    const base =
      form.programId === 'all' || !selectedProgram
        ? QURAN_SURAHS.map((s) => ({
            surahNumber: s.surahNumber,
            nameLatin: s.nameLatin,
            startVerse: 1,
            endVerse: s.totalVerses,
            totalVerses: s.totalVerses,
          }))
        : getSurahListForProgram(selectedProgram).map((s) => ({
            surahNumber: s.surahNumber,
            nameLatin: s.nameLatin,
            startVerse: s.startVerse,
            endVerse: s.endVerse,
            totalVerses: getSurahMeta(s.surahNumber)?.totalVerses || s.endVerse,
          }));
    const q = multiSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (s) => s.nameLatin.toLowerCase().includes(q) || String(s.surahNumber).includes(q)
    );
  }, [form.programId, selectedProgram, multiSearch]);

  // Existing active target surah numbers for the chosen class/student scope (avoid duplicate confusion)
  const existingSurahNums = useMemo(() => {
    const set = new Set<number>();
    for (const t of allTargets) {
      if (!isTargetActive(t)) continue;
      if (t.scope !== form.scope || t.classId !== form.classId) continue;
      if (form.scope === 'student' && (t.studentId || '') !== form.studentId) continue;
      set.add(t.surahNumber);
    }
    return set;
  }, [allTargets, form.scope, form.classId, form.studentId]);

  const multiSelectedItems = useMemo(() => {
    return Object.entries(multiSelected)
      .map(([numStr, range]) => ({
        surahNumber: Number(numStr),
        startVerse: range.startVerse,
        endVerse: range.endVerse,
      }))
      .sort((a, b) => b.surahNumber - a.surahNumber);
  }, [multiSelected]);

  const multiTotalVerses = useMemo(
    () =>
      multiSelectedItems.reduce(
        (sum, item) => sum + (item.endVerse >= item.startVerse ? item.endVerse - item.startVerse + 1 : 0),
        0
      ),
    [multiSelectedItems]
  );

  function toggleMultiSurah(surahNumber: number, defaultStart: number, defaultEnd: number) {
    setMultiSelected((prev) => {
      if (prev[surahNumber]) {
        const next = { ...prev };
        delete next[surahNumber];
        return next;
      }
      return {
        ...prev,
        [surahNumber]: { startVerse: defaultStart, endVerse: defaultEnd },
      };
    });
  }

  function updateMultiRange(surahNumber: number, field: 'startVerse' | 'endVerse', value: number) {
    setMultiSelected((prev) => {
      const cur = prev[surahNumber];
      if (!cur) return prev;
      return {
        ...prev,
        [surahNumber]: { ...cur, [field]: value },
      };
    });
  }

  function selectVisibleMultiSurahs() {
    setMultiSelected((prev) => {
      const next = { ...prev };
      for (const s of multiSurahCatalog) {
        if (!next[s.surahNumber]) {
          next[s.surahNumber] = { startVerse: s.startVerse, endVerse: s.endVerse };
        }
      }
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClass) {
      setErrors({ classId: 'Kelas tidak ditemukan.' });
      return;
    }
    const stu =
      form.scope === 'student'
        ? students.find((s) => s.id === form.studentId) || null
        : null;
    if (form.scope === 'student' && !stu) {
      setErrors({ studentId: 'Peserta didik tidak ditemukan.' });
      return;
    }

    const effectivePeriodLabel =
      (form.periodLabel || '').trim() ||
      (form.semester === 'tahunan' ? '2 Semester (Ganjil & Genap)' : '');

    // Multi-surah batch mode (create only)
    if (!editing && entryMode === 'multi' && onSubmitBatch) {
      if (multiSelectedItems.length === 0) {
        setErrors({ multi: 'Pilih minimal satu surah untuk ditambahkan sebagai target.' });
        return;
      }
      for (const item of multiSelectedItems) {
        const meta = getSurahMeta(item.surahNumber);
        if (
          !meta ||
          !Number.isInteger(item.startVerse) ||
          !Number.isInteger(item.endVerse) ||
          item.startVerse < 1 ||
          item.endVerse < item.startVerse ||
          item.endVerse > meta.totalVerses
        ) {
          setErrors({
            multi: `Rentang ayat untuk Q.S. ${meta?.nameLatin || item.surahNumber} tidak valid (maks ${meta?.totalVerses || '-'} ayat).`,
          });
          return;
        }
      }
      if (form.notes.trim().length > 400) {
        setErrors({ form: 'Catatan maksimal 400 karakter.' });
        return;
      }
      setSaving(true);
      setErrors({});
      try {
        const items: TahfidzBatchTargetItem[] = multiSelectedItems.map((item) => ({
          ...item,
          programId:
            form.programId === 'all'
              ? inferProgramIdForRange(item.surahNumber, item.startVerse, item.endVerse)
              : form.programId,
        }));
        const { surahNumber: _sn, startVerse: _sv, endVerse: _ev, ...baseInput } = form;
        await onSubmitBatch(
          { ...baseInput, periodLabel: effectivePeriodLabel },
          items,
          selectedClass,
          stu
        );
        onClose();
      } catch (err) {
        setErrors({
          form: err instanceof Error ? err.message : 'Gagal menyimpan daftar target hafalan.',
        });
      } finally {
        setSaving(false);
      }
      return;
    }

    const check = validateTahfidzTargetForm(form);
    const extraErrors: Record<string, string> = {};
    if (editing && !(form.changeReason || '').trim()) {
      extraErrors.changeReason = 'Tuliskan alasan perubahan target untuk riwayat audit.';
    }
    if (!check.valid || Object.keys(extraErrors).length > 0) {
      setErrors({ ...check.errors, ...extraErrors });
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      const normalizedProgramId =
        form.programId === 'all'
          ? inferProgramIdForRange(form.surahNumber, form.startVerse, form.endVerse)
          : form.programId;
      await onSubmit(
        {
          ...form,
          programId: normalizedProgramId,
          periodLabel: effectivePeriodLabel,
        },
        selectedClass,
        stu
      );
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Gagal menyimpan target hafalan.',
      });
    } finally {
      setSaving(false);
    }
  }

  const verseCount =
    form.endVerse >= form.startVerse ? form.endVerse - form.startVerse + 1 : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? 'Edit Target Hafalan' : 'Tambah Target Hafalan'}
      description="Tetapkan target fleksibel per kelas atau individual (Juz 30, Juz 29, Juz 1, atau pilihan bebas dari 114 surah). Perubahan selalu menyimpan histori."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {prefill?.surahNumber && !editing && (
          <div className="flex items-start gap-2 rounded-xl border border-toska-200 bg-toska-50 px-3 py-2 text-xs text-toska-900">
            <Sparkles className="h-4 w-4 text-toska-700 shrink-0 mt-0.5" />
            <p>
              Formulir ini diisi awal dari <strong>usulan otomatis / tindakan guru</strong>. Anda bebas mengubah surah, rentang ayat, jenis target, atau petunjuk sebelum menyimpan.
            </p>
          </div>
        )}

        {errors.form && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]"
          >
            {errors.form}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label htmlFor="tgt-scope" className="block text-xs font-semibold text-slate-700 mb-1">
              Cakupan Target
            </label>
            <select
              id="tgt-scope"
              value={form.scope}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  scope: e.target.value as TahfidzTargetScope,
                  studentId: '',
                  targetKind: e.target.value === 'class' ? 'reguler' : f.targetKind || 'tambahan',
                }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              <option value="class">Target Kelas</option>
              <option value="student">Target Individual</option>
            </select>
          </div>

          <div>
            <label htmlFor="tgt-class" className="block text-xs font-semibold text-slate-700 mb-1">
              Kelas
            </label>
            <select
              id="tgt-class"
              value={form.classId}
              onChange={(e) =>
                setForm((f) => ({ ...f, classId: e.target.value, studentId: '' }))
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
            <label htmlFor="tgt-sem" className="block text-xs font-semibold text-slate-700 mb-1">
              Periode / Semester
            </label>
            <select
              id="tgt-sem"
              value={form.semester}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  semester: e.target.value as DocumentSemesterScope,
                }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              <option value="ganjil">Semester Ganjil</option>
              <option value="genap">Semester Genap</option>
              <option value="tahunan">2 Semester (Ganjil &amp; Genap)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="tgt-program" className="block text-xs font-semibold text-slate-700 mb-1">
              Program / Juz
            </label>
            <select
              id="tgt-program"
              value={form.programId || 'juz-30'}
              onChange={(e) => handleProgramChange(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              {effectivePrograms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.stageLabel})
                </option>
              ))}
              <option value="all">Pilih Bebas dari Semua 114 Surah</option>
            </select>
          </div>

          <div>
            <label htmlFor="tgt-kind" className="block text-xs font-semibold text-slate-700 mb-1">
              Jenis Target
            </label>
            <select
              id="tgt-kind"
              value={form.targetKind || 'reguler'}
              onChange={(e) =>
                setForm((f) => ({ ...f, targetKind: e.target.value as TahfidzTargetKind }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              {(Object.keys(TAHFIDZ_TARGET_KIND_LABELS) as TahfidzTargetKind[]).map((k) => (
                <option key={k} value={k}>
                  {TAHFIDZ_TARGET_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {form.scope === 'student' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="tgt-student" className="block text-xs font-semibold text-slate-700 mb-1">
                Peserta Didik
              </label>
              <select
                id="tgt-student"
                value={form.studentId}
                onChange={(e) => setForm((f) => ({ ...f, studentId: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
              >
                <option value="">-- Pilih Peserta Didik --</option>
                {classStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} {s.nis ? `(${s.nis})` : ''}
                  </option>
                ))}
              </select>
              {errors.studentId && <p className="mt-1 text-xs text-[#c44536]">{errors.studentId}</p>}
            </div>

            {form.targetKind === 'penyesuaian' && (
              <div>
                <label htmlFor="tgt-replace" className="block text-xs font-semibold text-slate-700 mb-1">
                  Menyesuaikan Target Kelas (Opsional)
                </label>
                <select
                  id="tgt-replace"
                  value={form.replacesTargetId || ''}
                  onChange={(e) => setForm((f) => ({ ...f, replacesTargetId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
                >
                  <option value="">-- Tidak mengganti spesifik --</option>
                  {replaceableClassTargets.map((ct) => (
                    <option key={ct.id} value={ct.id}>
                      {formatSurahRange(ct.surahNumber, ct.surahName, ct.startVerse, ct.endVerse)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {!editing && onSubmitBatch && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5">
            <button
              type="button"
              onClick={() => setEntryMode('single')}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                entryMode === 'single'
                  ? 'bg-white text-toska-800 shadow-xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Satu Surah
            </button>
            <button
              type="button"
              onClick={() => setEntryMode('multi')}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                entryMode === 'multi'
                  ? 'bg-white text-toska-800 shadow-xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Beberapa Surah (Sekaligus)
            </button>
          </div>
        )}

        {!editing && entryMode === 'multi' ? (
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={multiSearch}
                  onChange={(e) => setMultiSearch(e.target.value)}
                  placeholder="Cari nama atau nomor surah..."
                  className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-toska-600 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={selectVisibleMultiSurahs}
                  className="rounded-lg border border-toska-200 bg-white px-2.5 py-1.5 font-semibold text-toska-700 hover:bg-toska-50"
                >
                  Pilih Semua
                </button>
                <button
                  type="button"
                  onClick={() => setMultiSelected({})}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-600 hover:bg-slate-100"
                >
                  Bersihkan
                </button>
              </div>
            </div>

            <div className="max-h-60 overflow-y-auto divide-y divide-slate-200/80 rounded-lg border border-slate-200 bg-white">
              {multiSurahCatalog.map((s) => {
                const picked = multiSelected[s.surahNumber];
                const alreadyExists = existingSurahNums.has(s.surahNumber);
                return (
                  <div
                    key={s.surahNumber}
                    className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
                      picked ? 'bg-toska-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <label className="flex flex-1 min-w-[180px] items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(picked)}
                        onChange={() =>
                          toggleMultiSurah(s.surahNumber, s.startVerse, s.endVerse)
                        }
                        className="h-4 w-4 rounded border-slate-300 text-toska-600 focus:ring-toska-500"
                      />
                      <span className="font-mono text-slate-400 w-7 shrink-0">
                        {s.surahNumber}.
                      </span>
                      <span className="font-semibold text-slate-900 truncate">
                        Q.S. {s.nameLatin}
                      </span>
                      <span className="text-slate-500 shrink-0">
                        ({s.totalVerses} ayat)
                      </span>
                      {alreadyExists && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 shrink-0">
                          <Check className="h-2.5 w-2.5" />
                          Sudah ada
                        </span>
                      )}
                    </label>
                    {picked && (
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                        <span>Ayat</span>
                        <input
                          type="number"
                          min={1}
                          max={s.totalVerses}
                          aria-label={`Ayat mulai ${s.nameLatin}`}
                          value={picked.startVerse}
                          onChange={(e) =>
                            updateMultiRange(
                              s.surahNumber,
                              'startVerse',
                              Number(e.target.value) || 0
                            )
                          }
                          className="w-14 rounded border border-slate-300 bg-white px-1.5 py-1 text-center font-mono tabular-nums focus:border-toska-600 focus:outline-none"
                        />
                        <span>–</span>
                        <input
                          type="number"
                          min={1}
                          max={s.totalVerses}
                          aria-label={`Ayat akhir ${s.nameLatin}`}
                          value={picked.endVerse}
                          onChange={(e) =>
                            updateMultiRange(
                              s.surahNumber,
                              'endVerse',
                              Number(e.target.value) || 0
                            )
                          }
                          className="w-14 rounded border border-slate-300 bg-white px-1.5 py-1 text-center font-mono tabular-nums focus:border-toska-600 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-slate-600 tabular-nums">
                Terpilih:{' '}
                <strong className="font-mono text-toska-800">
                  {multiSelectedItems.length} surah
                </strong>{' '}
                · Total{' '}
                <strong className="font-mono text-slate-900">{multiTotalVerses} ayat</strong>
              </p>
              {multiSelectedItems.length > 0 && (
                <p className="text-[11px] text-slate-500">
                  Surah yang sudah aktif dengan rentang sama dilewati otomatis.
                </p>
              )}
            </div>
            {errors.multi && <p className="text-xs text-[#c44536]">{errors.multi}</p>}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              <div className="sm:col-span-6">
                <label htmlFor="tgt-surah" className="block text-xs font-semibold text-slate-700 mb-1">
                  Surah {selectedProgram && form.programId !== 'all' ? `(urutan ${selectedProgram.shortLabel})` : '(1–114)'}
                </label>
                <select
                  id="tgt-surah"
                  value={form.surahNumber}
                  onChange={(e) => handleSurahChange(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
                >
                  {surahOptions.map((s) => (
                    <option key={s.surahNumber} value={s.surahNumber}>
                      {s.label}
                    </option>
                  ))}
                </select>
                {errors.surahNumber && (
                  <p className="mt-1 text-xs text-[#c44536]">{errors.surahNumber}</p>
                )}
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="tgt-start" className="block text-xs font-semibold text-slate-700 mb-1">
                  Ayat Mulai
                </label>
                <input
                  id="tgt-start"
                  type="number"
                  min={1}
                  max={selectedSurah?.totalVerses || 286}
                  value={form.startVerse}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, startVerse: Number(e.target.value) || 0 }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-toska-600 focus:outline-none"
                />
                {errors.startVerse && (
                  <p className="mt-1 text-xs text-[#c44536]">{errors.startVerse}</p>
                )}
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="tgt-end" className="block text-xs font-semibold text-slate-700 mb-1">
                  Ayat Akhir
                </label>
                <input
                  id="tgt-end"
                  type="number"
                  min={1}
                  max={selectedSurah?.totalVerses || 286}
                  value={form.endVerse}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, endVerse: Number(e.target.value) || 0 }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-toska-600 focus:outline-none"
                />
                {errors.endVerse && <p className="mt-1 text-xs text-[#c44536]">{errors.endVerse}</p>}
              </div>
            </div>

            <p className="text-xs text-slate-500 tabular-nums">
              Total rentang target: <strong className="font-mono text-slate-800">{verseCount} ayat</strong>{' '}
              {selectedSurah ? `(maksimal ${selectedSurah.totalVerses} ayat · ${selectedSurah.revelationPlace})` : ''}
            </p>
          </>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="tgt-due" className="block text-xs font-semibold text-slate-700 mb-1">
              Tanggal Setoran / Tenggat (Opsional)
            </label>
            <input
              id="tgt-due"
              type="date"
              value={form.dueDate}
              onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-toska-600 focus:outline-none"
            />
            {errors.dueDate && <p className="mt-1 text-xs text-[#c44536]">{errors.dueDate}</p>}
          </div>
          <div>
            <label htmlFor="tgt-period" className="block text-xs font-semibold text-slate-700 mb-1">
              Label Periode (Opsional)
            </label>
            <input
              id="tgt-period"
              type="text"
              value={form.periodLabel || ''}
              onChange={(e) => setForm((f) => ({ ...f, periodLabel: e.target.value }))}
              placeholder={
                form.semester === 'tahunan'
                  ? '2 Semester (Ganjil & Genap)'
                  : 'Contoh: Pekan 2 Januari'
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="tgt-guidance" className="block text-xs font-semibold text-slate-700 mb-1">
            Petunjuk Menghafal untuk Orang Tua (Tampil di Hafalan Berikutnya)
          </label>
          <textarea
            id="tgt-guidance"
            rows={2}
            value={form.guidance || ''}
            onChange={(e) => setForm((f) => ({ ...f, guidance: e.target.value }))}
            placeholder="Contoh: Ulang 5x sebelum tidur dengan suara pelan, perhatikan panjang pendek mad di akhir ayat."
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="tgt-notes" className="block text-xs font-semibold text-slate-700 mb-1">
            Catatan Guru (Opsional)
          </label>
          <input
            id="tgt-notes"
            type="text"
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            placeholder="Contoh: Disetor bertahap tiap Jumat pagi"
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isPublished !== false}
              onChange={(e) => setForm((f) => ({ ...f, isPublished: e.target.checked }))}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-toska-600 focus:ring-toska-500"
            />
            <span>
              <strong>Publikasikan ke Portal Orang Tua</strong>
              <span className="block text-[11px] text-slate-500">
                Jika tidak dicentang, target disimpan sebagai draf internal guru.
              </span>
            </span>
          </label>

          {(editing || entryMode === 'single') && (
            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.isNextMemorization)}
                onChange={(e) => setForm((f) => ({ ...f, isNextMemorization: e.target.checked }))}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-toska-600 focus:ring-toska-500"
              />
              <span>
                <strong>Tandai sebagai Hafalan Berikutnya</strong>
                <span className="block text-[11px] text-slate-500">
                  Ditampilkan sebagai kartu utama di Beranda Portal Orang Tua.
                </span>
              </span>
            </label>
          )}
        </div>

        <div>
          <label htmlFor="tgt-reason" className="block text-xs font-semibold text-slate-700 mb-1">
            Alasan {editing ? 'Perubahan (Wajib)' : 'Penetapan (Opsional)'}
          </label>
          <input
            id="tgt-reason"
            type="text"
            value={form.changeReason || ''}
            onChange={(e) => setForm((f) => ({ ...f, changeReason: e.target.value }))}
            placeholder={
              editing
                ? 'Contoh: Disesuaikan mengikuti perkembangan bacaan peserta didik'
                : 'Contoh: Penetapan target awal semester'
            }
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none"
          />
          {errors.changeReason && (
            <p className="mt-1 text-xs text-[#c44536]">{errors.changeReason}</p>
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
            {saving
              ? 'Menyimpan...'
              : editing
                ? 'Simpan Perubahan'
                : entryMode === 'multi'
                  ? `Simpan ${multiSelectedItems.length} Target Surah`
                  : 'Simpan Target'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
