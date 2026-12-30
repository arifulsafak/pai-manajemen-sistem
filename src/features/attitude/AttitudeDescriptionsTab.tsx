import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Printer,
  Save,
  Sparkles,
} from 'lucide-react';
import {
  detectLabelingTerms,
  formatAttitudeScoreId,
  generateFactualDescriptionDraft,
  type StudentAttitudeRecapRow,
} from '../../utils/attitudeUtils';
import type {
  AttitudeDescription,
  AttitudeDescriptionFormInput,
  AttitudePeriodScope,
  ClassRoom,
} from '../../types';

interface AttitudeDescriptionsTabProps {
  classes: ClassRoom[];
  selectedClassId: string;
  onChangeClassId: (classId: string) => void;
  period: AttitudePeriodScope;
  onChangePeriod: (period: AttitudePeriodScope) => void;
  recap: StudentAttitudeRecapRow[];
  descriptions: AttitudeDescription[];
  canEdit: boolean;
  onSaveDescription: (
    studentName: string,
    input: AttitudeDescriptionFormInput
  ) => Promise<boolean>;
  onPrintStudent: (row: StudentAttitudeRecapRow, desc: AttitudeDescription | null) => void;
  onExportStudentExcel: (
    row: StudentAttitudeRecapRow,
    desc: AttitudeDescription | null
  ) => void;
}

export function AttitudeDescriptionsTab({
  classes,
  selectedClassId,
  onChangeClassId,
  period,
  onChangePeriod,
  recap,
  descriptions,
  canEdit,
  onSaveDescription,
  onPrintStudent,
  onExportStudentExcel,
}: AttitudeDescriptionsTabProps) {
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [spiritualText, setSpiritualText] = useState('');
  const [socialText, setSocialText] = useState('');
  const [isApproved, setIsApproved] = useState(false);
  const [saving, setSaving] = useState(false);

  const descByStudent = useMemo(
    () =>
      new Map(
        descriptions
          .filter((d) => d.semester === period)
          .map((d) => [d.studentId, d])
      ),
    [descriptions, period]
  );

  useEffect(() => {
    if (!recap.some((r) => r.studentId === selectedStudentId)) {
      setSelectedStudentId(recap[0]?.studentId || '');
    }
  }, [recap, selectedStudentId]);

  const activeRow = useMemo(
    () => recap.find((r) => r.studentId === selectedStudentId) || null,
    [recap, selectedStudentId]
  );

  const activeSaved = activeRow ? descByStudent.get(activeRow.studentId) || null : null;

  useEffect(() => {
    if (!activeRow) {
      setSpiritualText('');
      setSocialText('');
      setIsApproved(false);
      return;
    }
    if (activeSaved) {
      setSpiritualText(activeSaved.spiritualText);
      setSocialText(activeSaved.socialText);
      setIsApproved(activeSaved.isApproved);
    } else {
      setSpiritualText('');
      setSocialText('');
      setIsApproved(false);
    }
  }, [activeRow, activeSaved]);

  const detectedLabels = useMemo(
    () => detectLabelingTerms(`${spiritualText} ${socialText}`),
    [spiritualText, socialText]
  );

  function handleFillDraft() {
    if (!activeRow) return;
    const draft = generateFactualDescriptionDraft(activeRow);
    setSpiritualText(draft.spiritualText);
    setSocialText(draft.socialText);
    setIsApproved(false);
  }

  async function handleSave() {
    if (!activeRow || !canEdit) return;
    setSaving(true);
    try {
      await onSaveDescription(activeRow.studentName, {
        semester: period,
        classId: selectedClassId,
        studentId: activeRow.studentId,
        spiritualText,
        socialText,
        combinedText: `${spiritualText.trim()} ${socialText.trim()}`.trim(),
        isApproved,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center gap-2.5">
        <select
          value={selectedClassId}
          onChange={(e) => onChangeClassId(e.target.value)}
          aria-label="Pilih kelas deskripsi"
          className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800"
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={period}
          onChange={(e) => onChangePeriod(e.target.value as AttitudePeriodScope)}
          aria-label="Pilih periode deskripsi"
          className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800"
        >
          <option value="ganjil">Semester Ganjil</option>
          <option value="genap">Semester Genap</option>
          <option value="tahunan">Satu Tahun Pelajaran</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Student list */}
        <aside className="rounded-2xl border border-slate-200 bg-white overflow-hidden h-fit">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
            <h2 className="text-xs font-bold text-slate-800">
              Daftar Peserta Didik ({recap.length})
            </h2>
          </div>
          <div className="max-h-[480px] overflow-y-auto divide-y divide-slate-100">
            {recap.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">Belum ada peserta didik.</p>
            ) : (
              recap.map((row) => {
                const desc = descByStudent.get(row.studentId);
                const active = row.studentId === selectedStudentId;
                return (
                  <button
                    key={row.studentId}
                    type="button"
                    onClick={() => setSelectedStudentId(row.studentId)}
                    className={`w-full px-4 py-3 text-left transition-colors ${
                      active ? 'bg-toska-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold truncate ${
                          active ? 'text-toska-900' : 'text-slate-900'
                        }`}
                      >
                        {row.studentName}
                      </span>
                      {desc?.isApproved ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-toska-600 shrink-0" />
                      ) : desc ? (
                        <span className="text-[10px] font-semibold text-amber-700 shrink-0">
                          Draf
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5 font-mono">
                      KI-1: {formatAttitudeScoreId(row.spiritualAverage)} · KI-2:{' '}
                      {formatAttitudeScoreId(row.socialAverage)} · {row.totalValidObservations}{' '}
                      bukti
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Description editor */}
        <section className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          {!activeRow ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Pilih peserta didik untuk menyusun atau meninjau deskripsi perkembangan sikap.
            </p>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {activeRow.studentName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeRow.totalValidObservations} bukti valid ·{' '}
                    {activeRow.totalBtdObservations} BTD · Aspek teramati:{' '}
                    {activeRow.observedAspectCount}/10
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={handleFillDraft}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-toska-300 bg-toska-50 px-3 py-2 text-xs font-semibold text-toska-800 hover:bg-toska-100 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Susun Draf dari Bukti
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportStudentExcel(activeRow, activeSaved)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-toska-600" />
                    Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => onPrintStudent(activeRow, activeSaved)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5 text-toska-600" />
                    Cetak Siswa
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="att-desc-spiritual"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Deskripsi KI-1: Sikap Spiritual
                  </label>
                  <textarea
                    id="att-desc-spiritual"
                    rows={4}
                    disabled={!canEdit}
                    value={spiritualText}
                    onChange={(e) => setSpiritualText(e.target.value)}
                    placeholder="Gunakan bahasa positif, faktual, dan berorientasi pembinaan berdasarkan bukti pengamatan..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="att-desc-social"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Deskripsi KI-2: Sikap Sosial
                  </label>
                  <textarea
                    id="att-desc-social"
                    rows={4}
                    disabled={!canEdit}
                    value={socialText}
                    onChange={(e) => setSocialText(e.target.value)}
                    placeholder="Tuliskan kekuatan yang tampak serta area pembiasaan yang perlu penguatan bertahap..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {detectedLabels.length > 0 && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <p>
                    Terdeteksi kata menghakimi: <strong>{detectedLabels.join(', ')}</strong>. Mohon revisi agar deskripsi bersifat membina dan tidak memberi label negatif.
                  </p>
                </div>
              )}

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={isApproved}
                    onChange={(e) => setIsApproved(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-toska-600 focus:ring-toska-600"
                  />
                  Saya telah meninjau dan menyetujui deskripsi ini sebagai guru
                </label>

                <button
                  type="button"
                  disabled={!canEdit || saving}
                  onClick={() => void handleSave()}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-toska-600 px-5 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Menyimpan...' : 'Simpan Deskripsi'}
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Draf otomatis disusun murni dari aspek yang memiliki bukti valid dan tidak pernah mengarang perilaku pada aspek BTD. Guru bertanggung jawab meninjau dan menyetujui naskah akhir.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
