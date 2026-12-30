import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '../../components/Modal';
import { ASSESSMENT_TYPE_LABELS, SCORE_STATUS_LABELS } from '../../utils/constants';
import {
  computeScoreOutcome,
  makeScoreDocId,
  validateBulkScoreEntries,
} from '../../utils/assessmentUtils';
import type { Assessment, BulkScoreEntry, Score, Student } from '../../types';

interface BulkScoreModalProps {
  open: boolean;
  assessment: Assessment | null;
  students: Student[];
  existingScores: Score[];
  readOnly?: boolean;
  onClose: () => void;
  onSave: (assessment: Assessment, entries: BulkScoreEntry[]) => Promise<void>;
}

export function BulkScoreModal({
  open,
  assessment,
  students,
  existingScores,
  readOnly = false,
  onClose,
  onSave,
}: BulkScoreModalProps) {
  const [entries, setEntries] = useState<BulkScoreEntry[]>([]);
  const [bulkReason, setBulkReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const classStudents = useMemo(() => {
    if (!assessment) return [];
    return students
      .filter((s) => s.status === 'active' && s.currentClassId === assessment.classId)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [assessment, students]);

  useEffect(() => {
    if (!open || !assessment) return;
    setErrors({});
    setBulkReason('');
    const scoreMap = new Map(existingScores.map((s) => [s.id, s]));
    const rows: BulkScoreEntry[] = classStudents.map((stu) => {
      const prev = scoreMap.get(makeScoreDocId(assessment.id, stu.id));
      return {
        studentId: stu.id,
        studentName: stu.fullName,
        rawScore: prev ? prev.rawScore : 0,
        hasRemedial: prev ? prev.hasRemedial : false,
        remedialScore: prev ? prev.remedialScore : 0,
        remedialNote: prev ? prev.remedialNote : '',
        enrichmentNote: prev ? prev.enrichmentNote : '',
        feedback: prev ? prev.feedback : '',
        reason: '',
      };
    });
    setEntries(rows);
  }, [open, assessment, classStudents, existingScores]);

  function updateEntry(idx: number, patch: Partial<BulkScoreEntry>) {
    setEntries((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!assessment || readOnly) return;
    const prepared = entries.map((row) => ({
      ...row,
      reason: row.reason.trim() || bulkReason.trim(),
    }));
    const check = validateBulkScoreEntries(prepared, assessment.maxScore);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onSave(assessment, prepared);
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Gagal menyimpan daftar nilai.',
      });
    } finally {
      setSaving(false);
    }
  }

  if (!assessment) return null;

  const summary = entries.reduce(
    (acc, row) => {
      const out = computeScoreOutcome(
        row.rawScore,
        row.hasRemedial,
        row.remedialScore,
        assessment.kktpScore,
        assessment.maxScore
      );
      if (out.status === 'pengayaan') acc.pengayaan += 1;
      else if (out.status === 'tuntas') acc.tuntas += 1;
      else acc.remedial += 1;
      acc.sum += out.finalScore;
      return acc;
    },
    { tuntas: 0, pengayaan: 0, remedial: 0, sum: 0 }
  );
  const avg =
    entries.length > 0 ? Math.round((summary.sum / entries.length) * 10) / 10 : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={`Input Nilai Massal — ${assessment.title}`}
      description={`${ASSESSMENT_TYPE_LABELS[assessment.type]} · ${assessment.className} · Skor Maks ${assessment.maxScore} · KKTP ${assessment.kktpScore} · Setiap perubahan tercatat di riwayat nilai.`}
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

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums text-slate-700">
            <span>
              Rata-rata: <strong className="font-mono text-slate-900">{avg}</strong>
            </span>
            <span className="text-toska-700">
              Tuntas: <strong className="font-mono">{summary.tuntas}</strong>
            </span>
            <span className="text-[#2563eb]">
              Pengayaan: <strong className="font-mono">{summary.pengayaan}</strong>
            </span>
            <span className="text-[#c44536]">
              Perlu Remedial: <strong className="font-mono">{summary.remedial}</strong>
            </span>
          </div>
          {!readOnly && (
            <input
              type="text"
              value={bulkReason}
              onChange={(e) => setBulkReason(e.target.value)}
              placeholder="Catatan/alasan perubahan umum (opsional)"
              aria-label="Alasan perubahan umum"
              className="sm:w-64 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-toska-600 focus:outline-none"
            />
          )}
        </div>

        <p className="text-[11px] text-slate-500">
          Aturan KKTP: jika nilai awal di bawah KKTP ({assessment.kktpScore}) dan remedial diaktifkan dengan nilai lebih tinggi, nilai akhir disesuaikan maksimal setara KKTP ({assessment.kktpScore}).
        </p>

        {entries.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            Belum ada peserta didik aktif di {assessment.className}.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Siswa</th>
                  <th className="px-2 py-2.5 w-20">Nilai Awal</th>
                  <th className="px-2 py-2.5 w-16 text-center">Remedial</th>
                  <th className="px-2 py-2.5 w-20">Nilai Rem.</th>
                  <th className="px-2 py-2.5 w-16 text-center">Akhir</th>
                  <th className="px-2 py-2.5 w-28">Status</th>
                  <th className="px-2 py-2.5 min-w-[160px]">Catatan Remedial / Pengayaan</th>
                  <th className="px-2 py-2.5 min-w-[150px]">Umpan Balik</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {entries.map((row, idx) => {
                  const outcome = computeScoreOutcome(
                    row.rawScore,
                    row.hasRemedial,
                    row.remedialScore,
                    assessment.kktpScore,
                    assessment.maxScore
                  );
                  const rowError = errors[row.studentId];
                  const statusTone =
                    outcome.status === 'pengayaan'
                      ? 'text-[#2563eb] font-semibold'
                      : outcome.status === 'tuntas'
                        ? 'text-toska-700 font-semibold'
                        : 'text-[#c44536] font-semibold';
                  return (
                    <tr key={row.studentId} className="align-top">
                      <td className="px-3 py-2">
                        <p className="font-medium text-slate-900 whitespace-nowrap">
                          {idx + 1}. {row.studentName}
                        </p>
                        {rowError && (
                          <p className="text-[11px] text-[#c44536] mt-0.5">{rowError}</p>
                        )}
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          min={0}
                          max={assessment.maxScore}
                          step="0.5"
                          disabled={readOnly}
                          value={row.rawScore}
                          onChange={(e) =>
                            updateEntry(idx, { rawScore: Number(e.target.value) })
                          }
                          aria-label={`Nilai awal ${row.studentName}`}
                          className="w-16 rounded border border-slate-200 px-2 py-1 font-mono tabular-nums focus:border-toska-600 focus:outline-none disabled:bg-slate-50"
                        />
                      </td>
                      <td className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          disabled={readOnly}
                          checked={row.hasRemedial}
                          onChange={(e) =>
                            updateEntry(idx, { hasRemedial: e.target.checked })
                          }
                          aria-label={`Remedial ${row.studentName}`}
                          className="rounded border-slate-300 text-toska-600 focus:ring-toska-600"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          min={0}
                          max={assessment.maxScore}
                          step="0.5"
                          disabled={readOnly || !row.hasRemedial}
                          value={row.hasRemedial ? row.remedialScore : 0}
                          onChange={(e) =>
                            updateEntry(idx, { remedialScore: Number(e.target.value) })
                          }
                          aria-label={`Nilai remedial ${row.studentName}`}
                          className="w-16 rounded border border-slate-200 px-2 py-1 font-mono tabular-nums focus:border-toska-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                        />
                      </td>
                      <td className="px-2 py-2 text-center font-mono font-bold tabular-nums text-slate-900">
                        {outcome.finalScore}
                      </td>
                      <td className={`px-2 py-2 whitespace-nowrap ${statusTone}`}>
                        {SCORE_STATUS_LABELS[outcome.status]}
                      </td>
                      <td className="px-2 py-1.5">
                        {outcome.status === 'pengayaan' ? (
                          <input
                            type="text"
                            disabled={readOnly}
                            value={row.enrichmentNote}
                            onChange={(e) =>
                              updateEntry(idx, { enrichmentNote: e.target.value })
                            }
                            placeholder="Tugas pengayaan..."
                            className="w-full rounded border border-slate-200 px-2 py-1 focus:border-toska-600 focus:outline-none disabled:bg-slate-50"
                          />
                        ) : (
                          <input
                            type="text"
                            disabled={readOnly}
                            value={row.remedialNote}
                            onChange={(e) =>
                              updateEntry(idx, { remedialNote: e.target.value })
                            }
                            placeholder="Catatan pendampingan..."
                            className="w-full rounded border border-slate-200 px-2 py-1 focus:border-toska-600 focus:outline-none disabled:bg-slate-50"
                          />
                        )}
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          disabled={readOnly}
                          value={row.feedback}
                          onChange={(e) => updateEntry(idx, { feedback: e.target.value })}
                          placeholder="Umpan balik guru"
                          className="w-full rounded border border-slate-200 px-2 py-1 focus:border-toska-600 focus:outline-none disabled:bg-slate-50"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {readOnly ? 'Tutup' : 'Batal'}
          </button>
          {!readOnly && entries.length > 0 && (
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60"
            >
              {saving ? 'Menyimpan Nilai...' : 'Simpan Daftar Nilai'}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
