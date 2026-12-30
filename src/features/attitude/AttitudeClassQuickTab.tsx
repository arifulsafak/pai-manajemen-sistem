import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Save, CheckCircle2 } from 'lucide-react';
import {
  ATTITUDE_ASPECTS,
  ATTITUDE_ASPECT_MAP,
  ATTITUDE_OBSERVATION_TYPE_LABELS,
} from '../../utils/attitudeConstants';
import { detectLabelingTerms } from '../../utils/attitudeUtils';
import { getLocalTodayIso } from '../../utils/attendanceUtils';
import type {
  AttitudeAspectCode,
  AttitudeIndicator,
  AttitudeObservationFormInput,
  AttitudeObservationType,
  AttitudeScoreValue,
  ClassRoom,
  SemesterType,
  Student,
} from '../../types';

interface DraftRowState {
  status: 'none' | 'scored' | 'btd';
  score: AttitudeScoreValue | null;
  evidence: string;
}

interface AttitudeClassQuickTabProps {
  semester: SemesterType;
  classes: ClassRoom[];
  students: Student[];
  indicators: AttitudeIndicator[];
  selectedClassId: string;
  onChangeClassId: (classId: string) => void;
  canEdit: boolean;
  isLocked: boolean;
  onBatchSave: (
    entries: Array<{
      input: AttitudeObservationFormInput;
      student: Student;
      classRoom: ClassRoom;
      indicator: AttitudeIndicator;
    }>
  ) => Promise<number>;
}

export function AttitudeClassQuickTab({
  semester,
  classes,
  students,
  indicators,
  selectedClassId,
  onChangeClassId,
  canEdit,
  isLocked,
  onBatchSave,
}: AttitudeClassQuickTabProps) {
  const [aspectCode, setAspectCode] = useState<AttitudeAspectCode>('ketaatan_beribadah');
  const [indicatorId, setIndicatorId] = useState('');
  const [observationDate, setObservationDate] = useState(getLocalTodayIso());
  const [observationType, setObservationType] =
    useState<AttitudeObservationType>('pembiasaan');
  const [context, setContext] = useState('');
  const [drafts, setDrafts] = useState<Record<string, DraftRowState>>({});
  const [saving, setSaving] = useState(false);
  const [validationMessage, setValidationMessage] = useState('');

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.currentClassId === selectedClassId && s.status === 'active')
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [students, selectedClassId]
  );

  const aspectIndicators = useMemo(
    () => indicators.filter((i) => i.aspectCode === aspectCode && i.isActive),
    [indicators, aspectCode]
  );

  useEffect(() => {
    if (!aspectIndicators.some((i) => i.id === indicatorId)) {
      setIndicatorId(aspectIndicators[0]?.id || '');
    }
  }, [aspectIndicators, indicatorId]);

  function updateDraft(studentId: string, patch: Partial<DraftRowState>) {
    setValidationMessage('');
    setDrafts((prev) => {
      const current = prev[studentId] || { status: 'none', score: null, evidence: '' };
      return {
        ...prev,
        [studentId]: { ...current, ...patch },
      };
    });
  }

  function applyBtdToUnmarked() {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const stu of classStudents) {
        const cur = next[stu.id];
        if (!cur || cur.status === 'none') {
          next[stu.id] = { status: 'btd', score: null, evidence: cur?.evidence || '' };
        }
      }
      return next;
    });
  }

  const readyRows = useMemo(() => {
    return classStudents
      .map((stu) => ({ stu, draft: drafts[stu.id] }))
      .filter((item) => item.draft && item.draft.status !== 'none');
  }, [classStudents, drafts]);

  const missingEvidenceCount = readyRows.filter(
    (item) =>
      item.draft!.status === 'scored' && item.draft!.evidence.trim().length < 10
  ).length;

  async function handleSaveAll() {
    if (!canEdit || isLocked) return;
    const classRoom = classes.find((c) => c.id === selectedClassId);
    const indicator =
      aspectIndicators.find((i) => i.id === indicatorId) ||
      indicators.find((i) => i.id === indicatorId);
    if (!classRoom || !indicator) return;

    if (readyRows.length === 0) {
      setValidationMessage('Pilih skor atau BTD minimal untuk satu peserta didik.');
      return;
    }
    if (missingEvidenceCount > 0) {
      setValidationMessage(
        `${missingEvidenceCount} catatan berskor belum memiliki bukti faktual minimal 10 karakter.`
      );
      return;
    }

    const aspectMeta = ATTITUDE_ASPECT_MAP[aspectCode];
    const entries = readyRows.map(({ stu, draft }) => ({
      student: stu,
      classRoom,
      indicator,
      input: {
        semester,
        classId: classRoom.id,
        studentId: stu.id,
        aspectType: aspectMeta.type,
        aspectCode,
        indicatorId: indicator.id,
        observationDate,
        observationType,
        context,
        factualEvidence: draft!.evidence.trim(),
        score: draft!.status === 'btd' ? null : draft!.score,
        status: draft!.status === 'btd' ? 'btd' : 'scored',
        changeReason: '',
      } as AttitudeObservationFormInput,
    }));

    setSaving(true);
    try {
      const savedCount = await onBatchSave(entries);
      if (savedCount > 0) {
        setDrafts({});
        setValidationMessage('');
      }
    } finally {
      setSaving(false);
    }
  }

  const readOnly = !canEdit || isLocked;

  return (
    <div className="space-y-4">
      {/* Shared session parameters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Input Cepat Per Kelas
            </h2>
            <p className="text-xs text-slate-500">
              Catat pengamatan serentak satu aspek. Setiap skor 1–4 wajib disertai bukti faktual singkat.
            </p>
          </div>
          <button
            type="button"
            disabled={readOnly || classStudents.length === 0}
            onClick={applyBtdToUnmarked}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            Tandai Sisa Sebagai BTD
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label
              htmlFor="att-q-class"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Kelas
            </label>
            <select
              id="att-q-class"
              value={selectedClassId}
              onChange={(e) => {
                onChangeClassId(e.target.value);
                setDrafts({});
              }}
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="att-q-date"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Tanggal
            </label>
            <input
              id="att-q-date"
              type="date"
              value={observationDate}
              disabled={readOnly}
              onChange={(e) => setObservationDate(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="att-q-aspect"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Aspek Sikap
            </label>
            <select
              id="att-q-aspect"
              value={aspectCode}
              disabled={readOnly}
              onChange={(e) => setAspectCode(e.target.value as AttitudeAspectCode)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            >
              <optgroup label="KI-1: Spiritual">
                {ATTITUDE_ASPECTS.filter((a) => a.type === 'spiritual').map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="KI-2: Sosial">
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
              htmlFor="att-q-type"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Jenis Pengamatan
            </label>
            <select
              id="att-q-type"
              value={observationType}
              disabled={readOnly}
              onChange={(e) =>
                setObservationType(e.target.value as AttitudeObservationType)
              }
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            >
              {Object.entries(ATTITUDE_OBSERVATION_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="att-q-indicator"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Indikator Perilaku
            </label>
            <select
              id="att-q-indicator"
              value={indicatorId}
              disabled={readOnly}
              onChange={(e) => setIndicatorId(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            >
              {aspectIndicators.map((ind) => (
                <option key={ind.id} value={ind.id}>
                  {ind.text}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="att-q-context"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Situasi / Kegiatan (opsional)
            </label>
            <input
              id="att-q-context"
              type="text"
              value={context}
              disabled={readOnly}
              onChange={(e) => setContext(e.target.value)}
              placeholder="Contoh: Pembiasaan doa pagi sebelum pelajaran"
              className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
            />
          </div>
        </div>
      </div>

      {/* Student rows */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {classStudents.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Belum ada peserta didik aktif di kelas ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {classStudents.map((stu, idx) => {
              const row = drafts[stu.id] || {
                status: 'none' as const,
                score: null,
                evidence: '',
              };
              const needsEvidence =
                row.status === 'scored' && row.evidence.trim().length < 10;
              const labels = detectLabelingTerms(row.evidence);

              return (
                <div key={stu.id} className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {idx + 1}. {stu.fullName}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">
                        NIS: {stu.nis || '-'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {([4, 3, 2, 1] as AttitudeScoreValue[]).map((val) => {
                        const active = row.status === 'scored' && row.score === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            disabled={readOnly}
                            onClick={() =>
                              updateDraft(stu.id, { status: 'scored', score: val })
                            }
                            className={`h-10 w-10 rounded-xl font-mono text-sm font-bold border transition-colors ${
                              active
                                ? 'border-toska-600 bg-toska-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-toska-50'
                            } disabled:opacity-50`}
                          >
                            {val}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() =>
                          updateDraft(stu.id, { status: 'btd', score: null })
                        }
                        className={`h-10 px-3 rounded-xl font-mono text-xs font-bold border transition-colors ${
                          row.status === 'btd'
                            ? 'border-slate-700 bg-slate-700 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        } disabled:opacity-50`}
                      >
                        BTD
                      </button>
                    </div>
                  </div>

                  {row.status !== 'none' && (
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={row.evidence}
                        disabled={readOnly}
                        onChange={(e) =>
                          updateDraft(stu.id, { evidence: e.target.value })
                        }
                        placeholder={
                          row.status === 'scored'
                            ? 'Wajib: tuliskan bukti perilaku faktual minimal 10 karakter...'
                            : 'Opsional: catatan alasan belum ada kesempatan pengamatan...'
                        }
                        className={`w-full h-10 rounded-xl border px-3 text-xs text-slate-900 focus:outline-none ${
                          needsEvidence
                            ? 'border-amber-400 bg-amber-50/40'
                            : 'border-slate-200 bg-slate-50 focus:bg-white focus:border-toska-600'
                        }`}
                      />
                      {labels.length > 0 && (
                        <p className="text-[11px] text-amber-800 flex items-center gap-1">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          Hindari label: <strong>{labels.join(', ')}</strong>. Gunakan uraian perilaku faktual.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sticky summary save bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-600 space-y-0.5">
          <p className="font-semibold text-slate-900 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-toska-600 shrink-0" />
            {readyRows.length} dari {classStudents.length} peserta didik siap disimpan
          </p>
          {validationMessage && (
            <p className="text-[#c44536] font-medium">{validationMessage}</p>
          )}
        </div>
        <button
          type="button"
          disabled={readOnly || saving || readyRows.length === 0}
          onClick={() => void handleSaveAll()}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-toska-600 px-5 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Menyimpan...' : `Simpan ${readyRows.length} Catatan`}
        </button>
      </div>
    </div>
  );
}
