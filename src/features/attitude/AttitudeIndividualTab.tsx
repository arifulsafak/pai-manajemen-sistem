import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Edit3,
  History,
  Save,
  X,
} from 'lucide-react';
import {
  ATTITUDE_ASPECTS,
  ATTITUDE_ASPECT_MAP,
  ATTITUDE_OBSERVATION_TYPE_LABELS,
  ATTITUDE_RUBRIC_LEVELS,
  ATTITUDE_CONTEXT_PRESETS,
} from '../../utils/attitudeConstants';
import {
  detectLabelingTerms,
  getNextStudentInList,
  validateAttitudeObservationForm,
} from '../../utils/attitudeUtils';
import { getLocalTodayIso } from '../../utils/attendanceUtils';
import type {
  AttitudeAspectCode,
  AttitudeIndicator,
  AttitudeObservation,
  AttitudeObservationFormInput,
  AttitudeObservationType,
  AttitudeScoreValue,
  ClassRoom,
  SemesterType,
  Student,
} from '../../types';

interface AttitudeIndividualTabProps {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classes: ClassRoom[];
  students: Student[];
  indicators: AttitudeIndicator[];
  observations: AttitudeObservation[];
  selectedClassId: string;
  onChangeClassId: (classId: string) => void;
  canEdit: boolean;
  isLocked: boolean;
  editingObservation: AttitudeObservation | null;
  onCancelEdit: () => void;
  onStartEdit: (obs: AttitudeObservation) => void;
  onSave: (
    input: AttitudeObservationFormInput,
    meta: { student: Student; classRoom: ClassRoom; indicator: AttitudeIndicator },
    editingId?: string
  ) => Promise<boolean>;
}

const DRAFT_STORAGE_KEY = 'pai-attitude-individual-draft-v1';

export function AttitudeIndividualTab({
  schoolId,
  academicYearId,
  semester,
  classes,
  students,
  indicators,
  observations,
  selectedClassId,
  onChangeClassId,
  canEdit,
  isLocked,
  editingObservation,
  onCancelEdit,
  onStartEdit,
  onSave,
}: AttitudeIndividualTabProps) {
  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.currentClassId === selectedClassId && s.status === 'active')
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [students, selectedClassId]
  );

  const [studentId, setStudentId] = useState('');
  const [aspectCode, setAspectCode] = useState<AttitudeAspectCode>('ketaatan_beribadah');
  const [indicatorId, setIndicatorId] = useState('');
  const [observationDate, setObservationDate] = useState(getLocalTodayIso());
  const [observationType, setObservationType] =
    useState<AttitudeObservationType>('observasi_langsung');
  const [context, setContext] = useState('');
  const [factualEvidence, setFactualEvidence] = useState('');
  const [score, setScore] = useState<AttitudeScoreValue | null>(3);
  const [status, setStatus] = useState<'scored' | 'btd'>('scored');
  const [changeReason, setChangeReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const aspectIndicators = useMemo(
    () => indicators.filter((i) => i.aspectCode === aspectCode && i.isActive),
    [indicators, aspectCode]
  );

  // Restore saved local draft once when not editing
  useEffect(() => {
    if (editingObservation) return;
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw) as Partial<{
        schoolId: string;
        academicYearId: string;
        aspectCode: AttitudeAspectCode;
        context: string;
        factualEvidence: string;
        observationType: AttitudeObservationType;
      }>;
      if (draft.schoolId === schoolId && draft.academicYearId === academicYearId) {
        if (draft.aspectCode && ATTITUDE_ASPECT_MAP[draft.aspectCode]) {
          setAspectCode(draft.aspectCode);
        }
        if (typeof draft.context === 'string') setContext(draft.context);
        if (typeof draft.factualEvidence === 'string') {
          setFactualEvidence(draft.factualEvidence);
        }
        if (draft.observationType) setObservationType(draft.observationType);
      }
    } catch {
      // Ignore corrupt draft
    }
  }, [schoolId, academicYearId, editingObservation]);

  // Persist lightweight auto-draft
  useEffect(() => {
    if (editingObservation) return;
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          schoolId,
          academicYearId,
          aspectCode,
          context,
          factualEvidence,
          observationType,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    schoolId,
    academicYearId,
    aspectCode,
    context,
    factualEvidence,
    observationType,
    editingObservation,
  ]);

  // Populate form when editing existing observation
  useEffect(() => {
    if (!editingObservation) return;
    onChangeClassId(editingObservation.classId);
    setStudentId(editingObservation.studentId);
    setAspectCode(editingObservation.aspectCode);
    setIndicatorId(editingObservation.indicatorId);
    setObservationDate(editingObservation.observationDate);
    setObservationType(editingObservation.observationType);
    setContext(editingObservation.context || '');
    setFactualEvidence(editingObservation.factualEvidence || '');
    setStatus(editingObservation.status);
    setScore(editingObservation.score);
    setChangeReason('');
    setErrors({});
  }, [editingObservation, onChangeClassId]);

  // Keep studentId valid when class changes
  useEffect(() => {
    if (editingObservation) return;
    if (!classStudents.some((s) => s.id === studentId)) {
      setStudentId(classStudents[0]?.id || '');
    }
  }, [classStudents, studentId, editingObservation]);

  // Keep indicatorId valid when aspect changes
  useEffect(() => {
    if (!aspectIndicators.some((i) => i.id === indicatorId)) {
      setIndicatorId(aspectIndicators[0]?.id || '');
    }
  }, [aspectIndicators, indicatorId]);

  const detectedLabels = useMemo(
    () => detectLabelingTerms(`${context} ${factualEvidence}`),
    [context, factualEvidence]
  );

  const studentHistory = useMemo(
    () =>
      observations
        .filter((o) => o.studentId === studentId)
        .sort((a, b) => b.observationDate.localeCompare(a.observationDate))
        .slice(0, 6),
    [observations, studentId]
  );

  async function handleSubmit(advanceNext: boolean) {
    if (!canEdit || isLocked) return;
    const classRoom = classes.find((c) => c.id === selectedClassId);
    const student = classStudents.find((s) => s.id === studentId) ||
      students.find((s) => s.id === studentId);
    const indicator =
      aspectIndicators.find((i) => i.id === indicatorId) ||
      indicators.find((i) => i.id === indicatorId);

    const aspectMeta = ATTITUDE_ASPECT_MAP[aspectCode];
    const input: AttitudeObservationFormInput = {
      semester: editingObservation?.semester || semester,
      classId: selectedClassId,
      studentId,
      aspectType: aspectMeta.type,
      aspectCode,
      indicatorId,
      observationDate,
      observationType,
      context,
      factualEvidence,
      score: status === 'btd' ? null : score,
      status,
      changeReason: editingObservation ? changeReason : '',
    };

    const validation = validateAttitudeObservationForm(input);
    setErrors(validation.errors);
    if (!validation.valid || !classRoom || !student || !indicator) return;

    setSaving(true);
    try {
      const ok = await onSave(
        input,
        { student, classRoom, indicator },
        editingObservation?.id
      );
      if (ok) {
        setFactualEvidence('');
        setChangeReason('');
        setErrors({});
        try {
          localStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {
          // Ignore
        }
        if (editingObservation) {
          onCancelEdit();
        } else if (advanceNext) {
          const nextStudent = getNextStudentInList(classStudents, studentId);
          if (nextStudent) setStudentId(nextStudent.id);
        }
      }
    } finally {
      setSaving(false);
    }
  }

  const readOnly = !canEdit || isLocked;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {editingObservation
                ? 'Perbarui Catatan Observasi Sikap'
                : 'Input Penilaian Individual'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Catat perilaku nyata yang diamati. Gunakan BTD jika belum ada kesempatan pengamatan.
            </p>
          </div>
          {editingObservation && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" />
              Batal Edit
            </button>
          )}
        </div>

        {/* Class & Student */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="att-ind-class"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Kelas
            </label>
            <select
              id="att-ind-class"
              value={selectedClassId}
              disabled={Boolean(editingObservation)}
              onChange={(e) => onChangeClassId(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none disabled:opacity-60"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} (Fase {cls.phase})
                </option>
              ))}
            </select>
            {errors.classId && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.classId}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="att-ind-student"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Peserta Didik
            </label>
            <select
              id="att-ind-student"
              value={studentId}
              disabled={Boolean(editingObservation) || classStudents.length === 0}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none disabled:opacity-60"
            >
              {classStudents.length === 0 ? (
                <option value="">Belum ada siswa aktif di kelas ini</option>
              ) : (
                classStudents.map((stu) => (
                  <option key={stu.id} value={stu.id}>
                    {stu.fullName} {stu.nis ? `(${stu.nis})` : ''}
                  </option>
                ))
              )}
            </select>
            {errors.studentId && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.studentId}</p>
            )}
          </div>
        </div>

        {/* Date & Observation type */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="att-ind-date"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Tanggal Pengamatan
            </label>
            <input
              id="att-ind-date"
              type="date"
              value={observationDate}
              disabled={readOnly}
              onChange={(e) => setObservationDate(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
            />
            {errors.observationDate && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.observationDate}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="att-ind-type"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Jenis Pengamatan
            </label>
            <select
              id="att-ind-type"
              value={observationType}
              disabled={readOnly}
              onChange={(e) =>
                setObservationType(e.target.value as AttitudeObservationType)
              }
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
            >
              {Object.entries(ATTITUDE_OBSERVATION_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Aspect & Indicator */}
        <div className="space-y-3.5">
          <div>
            <label
              htmlFor="att-ind-aspect"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Aspek Sikap (KI-1 / KI-2)
            </label>
            <select
              id="att-ind-aspect"
              value={aspectCode}
              disabled={readOnly}
              onChange={(e) => setAspectCode(e.target.value as AttitudeAspectCode)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
            >
              <optgroup label="KI-1: Sikap Spiritual">
                {ATTITUDE_ASPECTS.filter((a) => a.type === 'spiritual').map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="KI-2: Sikap Sosial">
                {ATTITUDE_ASPECTS.filter((a) => a.type === 'social').map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div>
            <label
              htmlFor="att-ind-indicator"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Indikator Perilaku yang Diamati
            </label>
            <select
              id="att-ind-indicator"
              value={indicatorId}
              disabled={readOnly}
              onChange={(e) => setIndicatorId(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
            >
              {aspectIndicators.map((ind) => (
                <option key={ind.id} value={ind.id}>
                  {ind.text}
                </option>
              ))}
            </select>
            {errors.indicatorId && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.indicatorId}</p>
            )}
          </div>
        </div>

        {/* Score selector (mobile-first large buttons) */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-700">
            Tingkat Perkembangan yang Teramati
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ATTITUDE_RUBRIC_LEVELS.map((lvl) => {
              const active =
                lvl.score === null
                  ? status === 'btd'
                  : status === 'scored' && score === lvl.score;
              return (
                <button
                  key={lvl.code}
                  type="button"
                  disabled={readOnly}
                  onClick={() => {
                    if (lvl.score === null) {
                      setStatus('btd');
                      setScore(null);
                    } else {
                      setStatus('scored');
                      setScore(lvl.score);
                    }
                  }}
                  className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                    active
                      ? lvl.score === null
                        ? 'border-slate-600 bg-slate-100 text-slate-900'
                        : 'border-toska-600 bg-toska-50 text-toska-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  } disabled:opacity-60`}
                >
                  <span
                    className={`inline-flex h-8 w-10 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                      active
                        ? lvl.score === null
                          ? 'bg-slate-700 text-white'
                          : 'bg-toska-600 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {lvl.code}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold leading-snug">{lvl.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      {lvl.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
          {errors.score && (
            <p className="text-xs text-[#c44536]">{errors.score}</p>
          )}
        </div>

        {/* Context presets + input */}
        <div className="space-y-2">
          <label
            htmlFor="att-ind-context"
            className="block text-xs font-semibold text-slate-700"
          >
            Situasi / Konteks Kegiatan (opsional)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {ATTITUDE_CONTEXT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={readOnly}
                onClick={() => setContext(preset)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-toska-50 hover:border-toska-300"
              >
                {preset}
              </button>
            ))}
          </div>
          <input
            id="att-ind-context"
            type="text"
            value={context}
            disabled={readOnly}
            onChange={(e) => setContext(e.target.value)}
            placeholder="Contoh: Saat salat duha berjamaah di musala"
            className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
          />
        </div>

        {/* Factual Evidence */}
        <div className="space-y-1.5">
          <label
            htmlFor="att-ind-evidence"
            className="block text-xs font-semibold text-slate-700"
          >
            Bukti Perilaku Faktual{' '}
            {status === 'scored' ? (
              <span className="text-[#c44536]">*</span>
            ) : (
              <span className="text-slate-400 font-normal">(opsional untuk BTD)</span>
            )}
          </label>
          <textarea
            id="att-ind-evidence"
            rows={3}
            value={factualEvidence}
            disabled={readOnly}
            onChange={(e) => setFactualEvidence(e.target.value)}
            placeholder="Deskripsikan kejadian yang benar-benar terlihat tanpa label subjektif. Contoh: Merapikan mukena setelah selesai berdoa dan mengingatkan teman dengan sopan."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
          />
          {errors.factualEvidence && (
            <p className="text-xs text-[#c44536]">{errors.factualEvidence}</p>
          )}

          {detectedLabels.length > 0 && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
            >
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <p>
                Terdeteksi kata yang cenderung menghakimi:{' '}
                <strong>{detectedLabels.join(', ')}</strong>. Mohon pertimbangkan mengganti dengan uraian perilaku nyata yang dapat diamati dan bersifat membina.
              </p>
            </div>
          )}
        </div>

        {editingObservation && (
          <div>
            <label
              htmlFor="att-ind-reason"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Alasan Perubahan Catatan
            </label>
            <input
              id="att-ind-reason"
              type="text"
              value={changeReason}
              disabled={readOnly}
              onChange={(e) => setChangeReason(e.target.value)}
              placeholder="Contoh: Klarifikasi konteks observasi setelah berdiskusi dengan wali kelas"
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
            />
          </div>
        )}

        {/* Action buttons */}
        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            disabled={readOnly || saving || !studentId}
            onClick={() => void handleSubmit(false)}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-toska-600 px-4 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving
              ? 'Menyimpan...'
              : editingObservation
              ? 'Simpan Perubahan'
              : 'Simpan'}
          </button>
          {!editingObservation && (
            <button
              type="button"
              disabled={readOnly || saving || !studentId}
              onClick={() => void handleSubmit(true)}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-toska-600 bg-toska-50 px-4 text-sm font-semibold text-toska-800 hover:bg-toska-100 disabled:opacity-50"
            >
              Simpan &amp; Lanjutkan
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Right column: Selected student's recent observations */}
      <aside className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3 h-fit">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-toska-600 shrink-0" />
          <h3 className="text-sm font-bold text-slate-900">
            Riwayat Singkat Siswa
          </h3>
        </div>
        {studentHistory.length === 0 ? (
          <p className="text-xs text-slate-500">
            Belum ada catatan observasi untuk peserta didik ini pada tahun pelajaran aktif.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {studentHistory.map((obs) => (
              <li key={obs.id} className="py-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800 truncate">
                    {ATTITUDE_ASPECT_MAP[obs.aspectCode]?.label || obs.aspectCode}
                  </span>
                  <span
                    className={`font-mono font-bold px-2 py-0.5 rounded-md text-[11px] ${
                      obs.status === 'btd'
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-toska-50 text-toska-700'
                    }`}
                  >
                    {obs.status === 'btd' ? 'BTD' : `Skor ${obs.score}`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 line-clamp-2">
                  {obs.factualEvidence || obs.context || 'Belum ada kesempatan pengamatan.'}
                </p>
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span className="font-mono">{obs.observationDate}</span>
                  {canEdit && !isLocked && (
                    <button
                      type="button"
                      onClick={() => onStartEdit(obs)}
                      className="inline-flex items-center gap-1 text-toska-700 font-medium hover:underline"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 flex items-start gap-2">
          <CheckCircle2 className="h-4 w-4 text-toska-600 shrink-0 mt-0.5" />
          <span>
            Draf catatan otomatis tersimpan di perangkat ini agar tidak hilang saat sinyal terputus.
          </span>
        </div>
      </aside>
    </div>
  );
}
