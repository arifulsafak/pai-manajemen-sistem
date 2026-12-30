import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileWarning,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { getLocalTodayIso } from '../../utils/attendanceUtils';
import {
  GRADE_IMPORT_ASSESSMENT_CATEGORIES,
  GRADE_IMPORT_CATEGORIES,
  GRADE_IMPORT_CATEGORY_DESCRIPTIONS,
  GRADE_IMPORT_CATEGORY_LABELS,
  computeSimpleSourceHash,
  detectColumnMapping,
  getExpectedMappingFields,
  validateGradeImportRows,
} from '../../utils/gradeImportUtils';
import {
  downloadGradeImportTemplate,
  exportImportErrorsToExcel,
  parseGradeImportFile,
  type ParsedSpreadsheetResult,
} from '../../utils/gradeImportExcel';
import {
  executeGradeImportBatch,
  type ExecuteGradeImportResult,
} from '../../repositories/gradeImportRepository';
import type {
  Assessment,
  AttitudeObservation,
  ClassRoom,
  DisciplineRecord,
  GradeDuplicatePolicy,
  GradeImportCategory,
  GradeImportColumnMapping,
  HabituationRecord,
  LearningObjective,
  Score,
  SemesterType,
  Student,
  TahfidzRecord,
  UserRole,
} from '../../types';

export interface GradeImportWizardPreset {
  category?: GradeImportCategory;
  classId?: string;
  semester?: SemesterType;
  assessmentId?: string;
  token: number;
}

interface GradeImportWizardTabProps {
  schoolId: string;
  academicYearId: string;
  academicYearName: string;
  semester: SemesterType;
  classes: ClassRoom[];
  students: Student[];
  assessments: Assessment[];
  scores: Score[];
  attitudeObservations: AttitudeObservation[];
  tahfidzRecords: TahfidzRecord[];
  disciplineRecords: DisciplineRecord[];
  habituationRecords: HabituationRecord[];
  learningObjectives: LearningObjective[];
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  canEdit: boolean;
  isOnline: boolean;
  initialPreset?: GradeImportWizardPreset | null;
  onImportComplete: () => Promise<void>;
  onOpenHistory: () => void;
}

const STEPS = [
  'Jenis Nilai',
  'Konteks & Asesmen',
  'Template',
  'Unggah File',
  'Periksa Kolom',
  'Pemetaan Kolom',
  'Validasi & Duplikasi',
  'Pratinjau Data',
  'Konfirmasi Simpan',
  'Hasil Impor',
];

export function GradeImportWizardTab({
  schoolId,
  academicYearId,
  academicYearName,
  semester: initialSemester,
  classes,
  students,
  assessments,
  scores,
  attitudeObservations,
  tahfidzRecords,
  disciplineRecords,
  habituationRecords,
  learningObjectives,
  actorUid,
  actorName,
  actorRole,
  canEdit,
  isOnline,
  initialPreset,
  onImportComplete,
  onOpenHistory,
}: GradeImportWizardTabProps) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.grade - b.grade || a.name.localeCompare(b.name)),
    [classes]
  );

  const [step, setStep] = useState(1);
  const [category, setCategory] = useState<GradeImportCategory>(
    initialPreset?.category || 'sumatif'
  );
  const [semester, setSemester] = useState<SemesterType>(
    initialPreset?.semester || initialSemester
  );
  const [classId, setClassId] = useState<string>(
    initialPreset?.classId || sortedClasses[0]?.id || ''
  );

  // Target assessment (for sumatif, praktik, proyek, rekap_kelas)
  const [assessmentMode, setAssessmentMode] = useState<'new' | 'existing'>(
    initialPreset?.assessmentId ? 'existing' : 'new'
  );
  const [existingAssessmentId, setExistingAssessmentId] = useState(
    initialPreset?.assessmentId || ''
  );
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState(getLocalTodayIso());
  const [newMaxScore, setNewMaxScore] = useState(100);
  const [newKktp, setNewKktp] = useState(75);
  const [newWeight, setNewWeight] = useState(10);
  const [newTpId, setNewTpId] = useState('umum');
  const [sourceNote, setSourceNote] = useState('');

  // File & mapping state
  const [parsedFile, setParsedFile] = useState<ParsedSpreadsheetResult | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [parsing, setParsing] = useState(false);
  const [mapping, setMapping] = useState<GradeImportColumnMapping>({});
  const [duplicatePolicy, setDuplicatePolicy] = useState<GradeDuplicatePolicy>('skip');
  const [previewFilter, setPreviewFilter] = useState<
    'all' | 'valid' | 'warning' | 'duplicate' | 'error'
  >('all');

  // Execution & result
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<ExecuteGradeImportResult | null>(null);

  const targetClass = sortedClasses.find((c) => c.id === classId) || sortedClasses[0] || null;
  const classStudents = useMemo(
    () =>
      targetClass
        ? students.filter((s) => s.isActive && s.currentClassId === targetClass.id)
        : [],
    [students, targetClass]
  );

  const isAssessmentCategory = GRADE_IMPORT_ASSESSMENT_CATEGORIES.includes(category);
  const matchingAssessments = useMemo(
    () =>
      assessments.filter(
        (a) => a.semester === semester && a.classId === (targetClass?.id || '')
      ),
    [assessments, semester, targetClass]
  );
  const selectedExistingAssessment =
    assessmentMode === 'existing'
      ? matchingAssessments.find((a) => a.id === existingAssessmentId) || null
      : null;

  const effectiveMaxScore = selectedExistingAssessment
    ? selectedExistingAssessment.maxScore
    : newMaxScore;

  const expectedFields = useMemo(() => getExpectedMappingFields(category), [category]);

  const classLearningObjectives = useMemo(
    () =>
      targetClass
        ? learningObjectives.filter(
            (tp) => tp.grade === targetClass.grade && tp.semester === semester
          )
        : [],
    [learningObjectives, targetClass, semester]
  );

  const validation = useMemo(() => {
    if (!parsedFile || !targetClass) return null;
    return validateGradeImportRows({
      category,
      rows: parsedFile.rows,
      mapping,
      targetClass,
      academicYearId,
      academicYearName,
      semester,
      maxScore: isAssessmentCategory ? effectiveMaxScore : 4,
      defaultDate: newDate || getLocalTodayIso(),
      students,
      existingScores: scores,
      targetAssessmentId: selectedExistingAssessment?.id || '',
      existingAttitudeObservations: attitudeObservations,
      existingTahfidzRecords: tahfidzRecords,
      existingDisciplineRecords: disciplineRecords,
      existingHabituationRecords: habituationRecords,
    });
  }, [
    parsedFile,
    targetClass,
    category,
    mapping,
    academicYearId,
    academicYearName,
    semester,
    isAssessmentCategory,
    effectiveMaxScore,
    newDate,
    students,
    scores,
    selectedExistingAssessment,
    attitudeObservations,
    tahfidzRecords,
    disciplineRecords,
    habituationRecords,
  ]);

  const filteredPreviewRows = useMemo(() => {
    if (!validation) return [];
    if (previewFilter === 'all') return validation.previewRows;
    return validation.previewRows.filter((r) => r.severity === previewFilter);
  }, [validation, previewFilter]);

  const actionableCount = useMemo(() => {
    if (!validation) return 0;
    return validation.previewRows.filter((r) => {
      if (!r.matchedStudent || r.severity === 'error') return false;
      if (r.severity === 'duplicate' && duplicatePolicy === 'skip') return false;
      return true;
    }).length;
  }, [validation, duplicatePolicy]);

  const missingRequiredMappings = useMemo(() => {
    const missing = expectedFields
      .filter((f) => f.required && !mapping[f.key])
      .map((f) => f.label);
    const hasIdentity = Boolean(
      mapping.studentId || mapping.nisn || mapping.nis || mapping.studentName
    );
    if (!hasIdentity) {
      missing.unshift('Minimal 1 identitas siswa (studentId / NISN / NIS / Nama)');
    }
    return missing;
  }, [expectedFields, mapping]);

  function handleDownloadTemplate() {
    if (!targetClass) return;
    downloadGradeImportTemplate({
      category,
      students: classStudents,
      className: targetClass.name,
      academicYearName,
      semester,
      defaultDate: newDate || getLocalTodayIso(),
    });
    showToast({
      type: 'success',
      title: 'Template berhasil diunduh',
      description: `Template ${GRADE_IMPORT_CATEGORY_LABELS[category]} untuk ${targetClass.name} siap diisi di Excel.`,
    });
  }

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setParsing(true);
    try {
      const parsed = await parseGradeImportFile(file);
      setParsedFile(parsed);
      setMapping(detectColumnMapping(parsed.headers, category));
      setResult(null);
      showToast({
        type: 'success',
        title: 'Berkas terbaca',
        description: `${parsed.rows.length} baris ditemukan di sheet "${parsed.activeSheet}".`,
      });
      setStep(5);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membaca berkas spreadsheet.';
      setUploadError(msg);
      setParsedFile(null);
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleExecuteImport() {
    if (!canEdit) {
      showToast({
        type: 'error',
        title: 'Akses terbatas',
        description: 'Hanya akun Guru PAI atau Admin utama yang dapat menyimpan impor nilai.',
      });
      return;
    }
    if (!isOnline) {
      showToast({
        type: 'warning',
        title: 'Perangkat sedang offline',
        description: 'Hubungkan koneksi internet sebelum menjalankan impor massal ke server.',
      });
      return;
    }
    if (!parsedFile || !targetClass || !validation) return;
    if (actionableCount === 0) {
      showToast({
        type: 'warning',
        title: 'Tidak ada baris yang dapat disimpan',
        description: 'Perbaiki baris error atau ubah kebijakan duplikasi terlebih dahulu.',
      });
      return;
    }

    setSaving(true);
    try {
      const hash = computeSimpleSourceHash(parsedFile.fileName, parsedFile.rows);
      const execRes = await executeGradeImportBatch({
        schoolId,
        academicYearId,
        semester,
        classRoom: targetClass,
        category,
        duplicatePolicy,
        fileName: parsedFile.fileName,
        fileFormat: parsedFile.fileFormat,
        sourceNote,
        sourceHash: hash,
        previewRows: validation.previewRows,
        existingAssessment: selectedExistingAssessment,
        newAssessmentMeta:
          isAssessmentCategory && assessmentMode === 'new'
            ? {
                title:
                  newTitle.trim() ||
                  `${GRADE_IMPORT_CATEGORY_LABELS[category]} - ${targetClass.name}`,
                date: newDate || getLocalTodayIso(),
                maxScore: newMaxScore,
                kktpScore: newKktp,
                weight: newWeight,
                learningObjectiveId: newTpId || 'umum',
                description: sourceNote || `Impor berkas ${parsedFile.fileName}`,
              }
            : undefined,
        existingScores: scores,
        actorUid,
        actorName,
        actorRole,
      });
      setResult(execRes);
      setStep(10);
      await onImportComplete();
      showToast({
        type: execRes.batch.errorRows > 0 ? 'warning' : 'success',
        title:
          execRes.batch.errorRows > 0
            ? 'Impor selesai sebagian'
            : 'Impor nilai berhasil',
        description: `${execRes.batch.importedRows} data baru & ${execRes.batch.updatedRows} data diperbarui tersimpan di server.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan impor',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan server.',
      });
    } finally {
      setSaving(false);
    }
  }

  function handleResetWizard() {
    setStep(1);
    setParsedFile(null);
    setUploadError('');
    setMapping({});
    setResult(null);
    setPreviewFilter('all');
  }

  function canGoNext(): boolean {
    if (step === 2) {
      if (!targetClass) return false;
      if (isAssessmentCategory && assessmentMode === 'existing' && !selectedExistingAssessment) {
        return false;
      }
      if (isAssessmentCategory && assessmentMode === 'new' && newTitle.trim().length < 3) {
        return false;
      }
    }
    if (step === 4 && !parsedFile) return false;
    if (step === 6 && missingRequiredMappings.length > 0) return false;
    if (step === 8 && actionableCount === 0) return false;
    return true;
  }

  if (sortedClasses.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <p className="text-sm font-semibold text-slate-900">
          Master kelas belum tersedia
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Tambahkan kelas dan peserta didik terlebih dahulu di menu Peserta Didik sebelum
          melakukan impor nilai.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Progress Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between gap-2 text-xs mb-2">
          <span className="font-semibold text-toska-800">
            Langkah {step} dari 10: {STEPS[step - 1]}
          </span>
          <span className="font-mono tabular-nums text-slate-500">
            {Math.round((step / 10) * 100)}%
          </span>
        </div>
        <svg
          viewBox="0 0 100 4"
          preserveAspectRatio="none"
          className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden"
          role="img"
          aria-label={`Progres impor langkah ${step} dari 10`}
        >
          <rect
            x="0"
            y="0"
            width={Math.round((step / 10) * 100)}
            height="4"
            rx="2"
            className="fill-toska-600"
          />
        </svg>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {STEPS.map((label, idx) => {
            const num = idx + 1;
            const active = step === num;
            const done = step > num;
            return (
              <button
                key={label}
                type="button"
                disabled={num > step || step === 10}
                onClick={() => num <= step && setStep(num)}
                className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-toska-600 text-white'
                    : done
                    ? 'bg-toska-50 text-toska-800 hover:bg-toska-100'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                }`}
              >
                {num}. {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Offline / RBAC notice */}
      {(!canEdit || !isOnline) && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <div>
            {!canEdit
              ? 'Akun Anda hanya memiliki akses baca. Impor nilai hanya dapat dijalankan oleh Guru PAI atau Admin utama.'
              : 'Perangkat sedang offline. Anda tetap dapat mengunduh template atau memeriksa berkas, namun penyimpanan batch impor membutuhkan koneksi internet aktif.'}
          </div>
        </div>
      )}

      {/* Step Body */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        {/* Step 1: Category */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                1. Pilih Jenis Data yang Akan Diimpor
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Data akan divalidasi dan disimpan langsung ke koleksi resmi PAI Management
                System tanpa membuat tabel duplikat.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {GRADE_IMPORT_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      active
                        ? 'border-toska-600 bg-toska-50 ring-2 ring-toska-600/15'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <p className="text-sm font-bold text-slate-900">
                      {GRADE_IMPORT_CATEGORY_LABELS[cat]}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      {GRADE_IMPORT_CATEGORY_DESCRIPTIONS[cat]}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: Context & Target Assessment */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                2. Tentukan Kelas, Semester & Identitas Penilaian
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Tahun pelajaran aktif: <strong>{academicYearName}</strong> · Jenis impor:{' '}
                <strong>{GRADE_IMPORT_CATEGORY_LABELS[category]}</strong>.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="imp-class" className="block text-xs font-medium text-slate-700 mb-1">
                  Kelas Sasaran
                </label>
                <select
                  id="imp-class"
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setExistingAssessmentId('');
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
                >
                  {sortedClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Fase {c.phase})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {classStudents.length} peserta didik aktif ditemukan di kelas ini.
                </p>
              </div>
              <div>
                <label htmlFor="imp-sem" className="block text-xs font-medium text-slate-700 mb-1">
                  Semester
                </label>
                <select
                  id="imp-sem"
                  value={semester}
                  onChange={(e) => {
                    setSemester(e.target.value as SemesterType);
                    setExistingAssessmentId('');
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
                >
                  <option value="ganjil">Ganjil</option>
                  <option value="genap">Genap</option>
                </select>
              </div>
            </div>

            {isAssessmentCategory && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setAssessmentMode('new')}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
                      assessmentMode === 'new'
                        ? 'bg-toska-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Buat Asesmen Baru
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssessmentMode('existing')}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
                      assessmentMode === 'existing'
                        ? 'bg-toska-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Gunakan Asesmen yang Ada ({matchingAssessments.length})
                  </button>
                </div>

                {assessmentMode === 'new' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label htmlFor="imp-title" className="block text-xs font-medium text-slate-700 mb-1">
                        Judul Penilaian (min. 3 karakter) *
                      </label>
                      <input
                        id="imp-title"
                        type="text"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder={`Contoh: Sumatif Bab 1 - ${targetClass?.name || ''}`}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="imp-date" className="block text-xs font-medium text-slate-700 mb-1">
                        Tanggal Penilaian
                      </label>
                      <input
                        id="imp-date"
                        type="date"
                        value={newDate}
                        onChange={(e) => setNewDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="imp-tp" className="block text-xs font-medium text-slate-700 mb-1">
                        Tautan TP (Opsional)
                      </label>
                      <select
                        id="imp-tp"
                        value={newTpId}
                        onChange={(e) => setNewTpId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
                      >
                        <option value="umum">Umum / Lintas TP</option>
                        {classLearningObjectives.map((tp) => (
                          <option key={tp.id} value={tp.id}>
                            {tp.code} — {tp.description.slice(0, 60)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                      <div>
                        <label htmlFor="imp-max" className="block text-xs font-medium text-slate-700 mb-1">
                          Nilai Maks
                        </label>
                        <input
                          id="imp-max"
                          type="number"
                          min={10}
                          max={100}
                          value={newMaxScore}
                          onChange={(e) => setNewMaxScore(Math.max(10, Math.min(100, Number(e.target.value) || 100)))}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="imp-kktp" className="block text-xs font-medium text-slate-700 mb-1">
                          KKTP
                        </label>
                        <input
                          id="imp-kktp"
                          type="number"
                          min={0}
                          max={100}
                          value={newKktp}
                          onChange={(e) => setNewKktp(Math.max(0, Math.min(100, Number(e.target.value) || 75)))}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="imp-weight" className="block text-xs font-medium text-slate-700 mb-1">
                          Bobot
                        </label>
                        <input
                          id="imp-weight"
                          type="number"
                          min={1}
                          max={100}
                          value={newWeight}
                          onChange={(e) => setNewWeight(Math.max(1, Math.min(100, Number(e.target.value) || 10)))}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="imp-existing-asm" className="block text-xs font-medium text-slate-700 mb-1">
                      Pilih Asesmen Sasaran
                    </label>
                    <select
                      id="imp-existing-asm"
                      value={existingAssessmentId}
                      onChange={(e) => setExistingAssessmentId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
                    >
                      <option value="">-- Pilih asesmen --</option>
                      {matchingAssessments.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title} ({a.type} · Maks {a.maxScore} · {a.date})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div>
              <label htmlFor="imp-note" className="block text-xs font-medium text-slate-700 mb-1">
                Catatan Sumber Berkas (Opsional)
              </label>
              <input
                id="imp-note"
                type="text"
                value={sourceNote}
                onChange={(e) => setSourceNote(e.target.value)}
                maxLength={300}
                placeholder="Mis: Hasil rekap Excel dari koreksi soal ChatGPT / Google Form"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>
          </div>
        )}

        {/* Step 3: Download Template */}
        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                3. Unduh Template Excel Terisi Daftar Siswa
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Template sudah memuat <strong>{classStudents.length} peserta didik</strong> kelas{' '}
                <strong>{targetClass?.name}</strong> lengkap dengan <code className="font-mono">studentId</code>,
                NIS, NISN, serta lembar <strong>Panduan</strong>.
              </p>
            </div>
            <div className="rounded-xl border border-toska-200 bg-toska-50/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900">
                  Template {GRADE_IMPORT_CATEGORY_LABELS[category]} (.xlsx)
                </p>
                <p className="text-xs text-slate-600">
                  Jika Anda sudah memiliki berkas Excel/CSV dari luar aplikasi, Anda bisa langsung
                  lanjut ke Langkah 4.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-toska-600 px-4 py-3 text-sm font-semibold text-white hover:bg-toska-700 shrink-0"
              >
                <Download className="h-4 w-4" />
                Unduh Template
              </button>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 space-y-1.5">
              <p className="font-semibold text-slate-800">Catatan Berkas Word / PDF:</p>
              <p>
                Soal, kisi-kisi, atau rubrik berbentuk <strong>.docx / .pdf</strong> disimpan di
                menu <strong>Administrasi & Arsip</strong>. Pusat impor nilai ini khusus memproses
                tabel terstruktur berformat <strong>.xlsx, .xls, atau .csv</strong>.
              </p>
            </div>
          </div>
        )}

        {/* Step 4: Upload File */}
        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                4. Unggah Berkas Spreadsheet Nilai
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Format yang didukung: <strong>.xlsx, .xls, .csv</strong> (maks. 5 MB dan 500 baris
                per impor agar hemat kuota Firebase).
              </p>
            </div>

            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.docx,.doc,.pdf"
                onChange={(e) => void handleFileSelect(e)}
                className="sr-only"
                id="gb-file-upload"
              />
              <Upload className="h-8 w-8 text-toska-600 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-900">
                {parsing
                  ? 'Membaca isi berkas...'
                  : parsedFile
                  ? `Berkas aktif: ${parsedFile.fileName}`
                  : 'Pilih berkas Excel atau CSV dari perangkat Anda'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Seluruh pembacaan dilakukan lokal di browser sebelum dikirim ke database.
              </p>
              <label
                htmlFor="gb-file-upload"
                className="mt-4 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-toska-600 px-5 py-3 text-sm font-semibold text-white hover:bg-toska-700"
              >
                <FileSpreadsheet className="h-4 w-4" />
                {parsedFile ? 'Ganti Berkas' : 'Pilih Berkas'}
              </label>
            </div>

            {uploadError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
              >
                <FileWarning className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                <span>{uploadError}</span>
              </div>
            )}
          </div>
        )}

        {/* Step 5: Inspect Columns */}
        {step === 5 && parsedFile && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                5. Pemeriksaan Kolom & Sampel Baris
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Berkas <strong>{parsedFile.fileName}</strong> · Sheet{' '}
                <strong>{parsedFile.activeSheet}</strong> ·{' '}
                <strong>{parsedFile.rows.length} baris</strong> ·{' '}
                <strong>{parsedFile.headers.length} kolom</strong>.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {parsedFile.headers.map((h) => (
                <span
                  key={h}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  {h}
                </span>
              ))}
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[600px] text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    {parsedFile.headers.slice(0, 8).map((h) => (
                      <th key={h} className="px-3 py-2 text-left font-semibold text-slate-600">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsedFile.rows.slice(0, 5).map((row, idx) => (
                    <tr key={idx}>
                      {parsedFile.headers.slice(0, 8).map((h) => (
                        <td key={h} className="px-3 py-2 text-slate-700 whitespace-nowrap">
                          {row[h] || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Step 6: Column Mapping */}
        {step === 6 && parsedFile && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                6. Pemetaan Kolom Spreadsheet
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Sistem memetakan kolom otomatis berdasarkan nama header. Sesuaikan jika berbeda.
              </p>
            </div>
            {missingRequiredMappings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                <strong>Kolom wajib belum dipetakan:</strong>{' '}
                {missingRequiredMappings.join(', ')}.
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {expectedFields.map((field) => (
                <div key={field.key} className="rounded-xl border border-slate-200 p-3">
                  <label
                    htmlFor={`map-${field.key}`}
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    {field.label} {field.required && <span className="text-red-600">*</span>}
                  </label>
                  <select
                    id={`map-${field.key}`}
                    value={mapping[field.key] || ''}
                    onChange={(e) =>
                      setMapping((prev) => ({
                        ...prev,
                        [field.key]: e.target.value || undefined,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900"
                  >
                    <option value="">(Tidak dipetakan)</option>
                    {parsedFile.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                  {field.hint && (
                    <p className="mt-1 text-[11px] text-slate-500">{field.hint}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step 7: Validation Summary & Duplicate Policy */}
        {step === 7 && validation && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                7. Ringkasan Validasi & Kebijakan Duplikasi
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Baris kosong dilewati otomatis ({validation.skippedBlankCount} baris kosong).
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                <p className="text-xs font-medium text-emerald-800">Valid</p>
                <p className="text-2xl font-bold font-mono text-emerald-900">
                  {validation.validCount}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                <p className="text-xs font-medium text-amber-800">Peringatan</p>
                <p className="text-2xl font-bold font-mono text-amber-900">
                  {validation.warningCount}
                </p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5">
                <p className="text-xs font-medium text-sky-800">Duplikat</p>
                <p className="text-2xl font-bold font-mono text-sky-900">
                  {validation.duplicateCount}
                </p>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5">
                <p className="text-xs font-medium text-red-800">Error (Ditolak)</p>
                <p className="text-2xl font-bold font-mono text-red-900">
                  {validation.errorCount}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-800">
                Penanganan Baris Duplikat:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      id: 'skip',
                      title: 'Lewati (Aman)',
                      desc: 'Data lama tetap dipertahankan; hanya data baru yang disimpan.',
                    },
                    {
                      id: 'update',
                      title: 'Perbarui Data Lama',
                      desc: 'Timpa nilai yang cocok dan catat perubahan ke riwayat audit.',
                    },
                    {
                      id: 'create_new',
                      title: 'Simpan Sebagai Entri Baru',
                      desc: 'Buat dokumen baru (khusus sikap/tahfidz/disiplin/pembiasaan).',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDuplicatePolicy(opt.id)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      duplicatePolicy === opt.id
                        ? 'border-toska-600 bg-toska-50 ring-2 ring-toska-600/15'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900">{opt.title}</p>
                    <p className="mt-1 text-[11px] text-slate-600">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Step 8: Preview Data */}
        {step === 8 && validation && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  8. Pratinjau Baris Sebelum Disimpan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Akan diproses: <strong>{actionableCount}</strong> baris valid/sesuai kebijakan
                  duplikasi. Baris error tidak akan disimpan.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', `Semua (${validation.totalRows})`],
                    ['valid', `Valid (${validation.validCount})`],
                    ['warning', `Peringatan (${validation.warningCount})`],
                    ['duplicate', `Duplikat (${validation.duplicateCount})`],
                    ['error', `Error (${validation.errorCount})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreviewFilter(key)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                      previewFilter === key
                        ? 'bg-toska-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 max-h-[420px]">
              <table className="w-full min-w-[680px] text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                  <tr className="text-left text-slate-600">
                    <th className="px-3 py-2">Baris</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Peserta Didik</th>
                    <th className="px-3 py-2">Cocok Via</th>
                    <th className="px-3 py-2">Nilai / Ringkasan</th>
                    <th className="px-3 py-2">Pesan Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPreviewRows.map((row) => (
                    <tr key={row.rowNumber} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-mono text-slate-600">{row.rowNumber}</td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 font-semibold ${
                            row.severity === 'valid'
                              ? 'bg-emerald-50 text-emerald-700'
                              : row.severity === 'warning'
                              ? 'bg-amber-50 text-amber-800'
                              : row.severity === 'duplicate'
                              ? 'bg-sky-50 text-sky-800'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {row.severity === 'valid'
                            ? 'Valid'
                            : row.severity === 'warning'
                            ? 'Peringatan'
                            : row.severity === 'duplicate'
                            ? 'Duplikat'
                            : 'Error'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">
                        {row.matchedStudent?.fullName || row.raw.Nama || row.raw['Nama Peserta Didik'] || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{row.matchMethod}</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-slate-800">
                        {row.isBtd
                          ? 'BTD'
                          : row.parsedScore !== null
                          ? row.parsedScore
                          : row.parsedHabituation
                          ? row.parsedHabituation.participationStatus
                          : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 max-w-xs">
                        {row.messages.length > 0 ? row.messages.join(' • ') : 'OK'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Step 9: Confirm Save */}
        {step === 9 && validation && targetClass && parsedFile && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              9. Konfirmasi Simpan ke Database
            </h2>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs text-slate-700">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Jenis Impor</span>
                <span className="font-semibold text-slate-900">
                  {GRADE_IMPORT_CATEGORY_LABELS[category]}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Kelas & Semester</span>
                <span className="font-semibold text-slate-900">
                  {targetClass.name} · TA {academicYearName} ({semester})
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Nama Berkas</span>
                <span className="font-semibold text-slate-900 truncate max-w-[260px]">
                  {parsedFile.fileName}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Kebijakan Duplikasi</span>
                <span className="font-semibold text-slate-900">
                  {duplicatePolicy === 'skip'
                    ? 'Lewati duplikat'
                    : duplicatePolicy === 'update'
                    ? 'Perbarui data lama'
                    : 'Simpan sebagai entri baru'}
                </span>
              </div>
              <div className="flex justify-between gap-4 border-t border-slate-200 pt-2">
                <span className="text-slate-500">Baris Siap Disimpan</span>
                <span className="font-bold font-mono text-toska-700">{actionableCount} baris</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Baris Error (Dicatat ke Log)</span>
                <span className="font-bold font-mono text-red-700">
                  {validation.errorCount} baris
                </span>
              </div>
            </div>
            <button
              type="button"
              disabled={saving || !canEdit || !isOnline || actionableCount === 0}
              onClick={() => void handleExecuteImport()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-toska-600 px-5 py-3.5 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Menyimpan ke Firestore...' : `Konfirmasi & Simpan (${actionableCount} Baris)`}
            </button>
          </div>
        )}

        {/* Step 10: Result */}
        {step === 10 && result && (
          <div className="space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-toska-100 text-toska-700 shrink-0">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Laporan Hasil Impor ({result.batch.status === 'partial' ? 'Sebagian' : 'Selesai'})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  ID Batch: <code className="font-mono">{result.batch.id}</code>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-[11px] text-emerald-700">Data Baru</p>
                <p className="text-2xl font-bold font-mono text-emerald-900">
                  {result.batch.importedRows}
                </p>
              </div>
              <div className="rounded-xl border border-toska-200 bg-toska-50 p-3">
                <p className="text-[11px] text-toska-700">Diperbarui</p>
                <p className="text-2xl font-bold font-mono text-toska-900">
                  {result.batch.updatedRows}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] text-slate-600">Dilewati</p>
                <p className="text-2xl font-bold font-mono text-slate-900">
                  {result.batch.skippedRows}
                </p>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                <p className="text-[11px] text-red-700">Error</p>
                <p className="text-2xl font-bold font-mono text-red-900">
                  {result.batch.errorRows}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {result.errors.length > 0 && (
                <button
                  type="button"
                  onClick={() => exportImportErrorsToExcel(result.batch, result.errors)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4" />
                  Unduh Laporan Error (.xlsx)
                </button>
              )}
              <button
                type="button"
                onClick={onOpenHistory}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Lihat Riwayat Impor
              </button>
              <button
                type="button"
                onClick={handleResetWizard}
                className="inline-flex items-center gap-2 rounded-xl bg-toska-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-toska-700"
              >
                <RotateCcw className="h-4 w-4" />
                Impor Berkas Lain
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Footer Nav */}
      {step < 10 && (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali
          </button>
          {step < 9 && (
            <button
              type="button"
              disabled={!canGoNext()}
              onClick={() => setStep((s) => Math.min(9, s + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-toska-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-40"
            >
              Lanjut
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
