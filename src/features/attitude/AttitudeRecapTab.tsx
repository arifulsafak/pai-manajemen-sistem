import { useState } from 'react';
import {
  FileSpreadsheet,
  Lock,
  Printer,
  Unlock,
  X,
  Edit3,
} from 'lucide-react';
import {
  ATTITUDE_ASPECT_MAP,
  ATTITUDE_CATEGORY_LABELS,
  ATTITUDE_CATEGORY_SHORT,
  SOCIAL_ASPECTS,
  SPIRITUAL_ASPECTS,
} from '../../utils/attitudeConstants';
import {
  formatAttitudeScoreId,
  type AspectRecapCell,
  type StudentAttitudeRecapRow,
} from '../../utils/attitudeUtils';
import type {
  AttitudeAssessmentLock,
  AttitudeObservation,
  AttitudePeriodScope,
  ClassRoom,
} from '../../types';

interface AttitudeRecapTabProps {
  classes: ClassRoom[];
  selectedClassId: string;
  onChangeClassId: (classId: string) => void;
  period: AttitudePeriodScope;
  onChangePeriod: (period: AttitudePeriodScope) => void;
  recap: StudentAttitudeRecapRow[];
  currentLock: AttitudeAssessmentLock | null;
  canEdit: boolean;
  onToggleLock: (lock: boolean, reason?: string) => Promise<void>;
  onPrintClass: () => void;
  onExportExcel: () => void;
  onEditObservation: (obs: AttitudeObservation) => void;
}

export function AttitudeRecapTab({
  classes,
  selectedClassId,
  onChangeClassId,
  period,
  onChangePeriod,
  recap,
  currentLock,
  canEdit,
  onToggleLock,
  onPrintClass,
  onExportExcel,
  onEditObservation,
}: AttitudeRecapTabProps) {
  const [selectedCell, setSelectedCell] = useState<{
    studentName: string;
    cell: AspectRecapCell;
  } | null>(null);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');
  const [lockBusy, setLockBusy] = useState(false);

  const isLocked = Boolean(currentLock?.isLocked);
  const canLockThisPeriod = period === 'ganjil' || period === 'genap';

  async function handleLockClick() {
    if (!canLockThisPeriod) return;
    if (isLocked) {
      setUnlockReason('');
      setUnlockOpen(true);
      return;
    }
    setLockBusy(true);
    try {
      await onToggleLock(true);
    } finally {
      setLockBusy(false);
    }
  }

  async function handleConfirmUnlock() {
    if (unlockReason.trim().length < 5) return;
    setLockBusy(true);
    try {
      await onToggleLock(false, unlockReason.trim());
      setUnlockOpen(false);
      setUnlockReason('');
    } finally {
      setLockBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedClassId}
            onChange={(e) => onChangeClassId(e.target.value)}
            aria-label="Pilih kelas rekap"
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
            aria-label="Pilih periode rekap"
            className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800"
          >
            <option value="ganjil">Semester Ganjil</option>
            <option value="genap">Semester Genap</option>
            <option value="tahunan">Rekap Satu Tahun Pelajaran</option>
          </select>

          {canLockThisPeriod && canEdit && (
            <button
              type="button"
              disabled={lockBusy}
              onClick={() => void handleLockClick()}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                isLocked
                  ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {isLocked ? (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  Buka Kunci Rekap
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Kunci Rekap Semester
                </>
              )}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-toska-600" />
            Ekspor Excel
          </button>
          <button
            type="button"
            onClick={onPrintClass}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-toska-600 px-3.5 text-xs font-semibold text-white hover:bg-toska-700"
          >
            <Printer className="h-4 w-4" />
            Cetak A4 Landscape
          </button>
        </div>
      </div>

      {/* Exact grouped reference table: No. | Nama Siswa | KI-1 (4 cols) | KI-2 (6 cols) */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <p className="text-xs font-semibold text-slate-800">
            Ketuk sel aspek untuk melihat rincian bukti pengamatan faktual.
          </p>
          <p className="text-[11px] text-slate-500">
            Urutan abjad nama siswa · Tanpa pemeringkatan
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                <th
                  rowSpan={2}
                  className="border-b border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-center font-bold text-slate-700 w-12"
                >
                  No.
                </th>
                <th
                  rowSpan={2}
                  className="border-b border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-left font-bold text-slate-700 min-w-[180px]"
                >
                  Nama Siswa
                </th>
                <th
                  colSpan={SPIRITUAL_ASPECTS.length}
                  className="border-b border-r border-slate-200 bg-toska-50 px-2 py-2 text-center font-bold text-toska-900"
                >
                  KI-1: Sikap Spiritual
                </th>
                <th
                  colSpan={SOCIAL_ASPECTS.length}
                  className="border-b border-slate-200 bg-slate-100 px-2 py-2 text-center font-bold text-slate-800"
                >
                  KI-2: Sikap Sosial
                </th>
              </tr>
              <tr>
                {SPIRITUAL_ASPECTS.map((aspect) => (
                  <th
                    key={aspect.code}
                    className="border-b border-r border-slate-200 bg-toska-50/50 px-2 py-2 text-center font-semibold text-slate-700 min-w-[82px]"
                  >
                    {aspect.shortLabel}
                  </th>
                ))}
                {SOCIAL_ASPECTS.map((aspect, idx) => (
                  <th
                    key={aspect.code}
                    className={`border-b ${
                      idx < SOCIAL_ASPECTS.length - 1 ? 'border-r' : ''
                    } border-slate-200 bg-slate-50 px-2 py-2 text-center font-semibold text-slate-700 min-w-[78px]`}
                  >
                    {aspect.shortLabel}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recap.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-8 text-center text-slate-500">
                    Belum ada peserta didik aktif pada kelas ini.
                  </td>
                </tr>
              ) : (
                recap.map((row, idx) => (
                  <tr key={row.studentId} className="hover:bg-slate-50/60">
                    <td className="border-r border-slate-100 px-3 py-2.5 text-center font-mono tabular-nums text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="border-r border-slate-100 px-3 py-2.5 font-semibold text-slate-900">
                      {row.studentName}
                      {row.nis && (
                        <span className="block text-[10px] font-mono font-normal text-slate-400">
                          NIS: {row.nis}
                        </span>
                      )}
                    </td>
                    {[...SPIRITUAL_ASPECTS, ...SOCIAL_ASPECTS].map((aspect, aIdx) => {
                      const cell = row.aspects[aspect.code];
                      const hasData = cell.average !== null;
                      return (
                        <td
                          key={aspect.code}
                          className={`${
                            aIdx < 9 ? 'border-r border-slate-100' : ''
                          } p-1 text-center`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedCell({ studentName: row.studentName, cell })
                            }
                            className={`w-full rounded-lg px-1.5 py-1.5 transition-colors hover:ring-2 hover:ring-toska-500/40 ${
                              !hasData
                                ? 'bg-slate-50 text-slate-400'
                                : cell.category === 'membudaya'
                                ? 'bg-toska-100/70 text-toska-900'
                                : cell.category === 'berkembang'
                                ? 'bg-toska-50 text-toska-800'
                                : cell.category === 'mulai_berkembang'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-red-50 text-[#b43c2e]'
                            }`}
                          >
                            <div className="font-mono font-bold tabular-nums text-xs leading-tight">
                              {formatAttitudeScoreId(cell.average)}
                            </div>
                            <div className="text-[9px] font-medium mt-0.5 leading-none">
                              {hasData
                                ? `${ATTITUDE_CATEGORY_SHORT[cell.category]} (${cell.validCount})`
                                : 'Belum Ada Data'}
                            </div>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/50 text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
          <span>
            <strong>SB</strong>: Membudaya (3,51–4,00)
          </span>
          <span>
            <strong>BSH</strong>: Berkembang Sesuai Harapan (2,51–3,50)
          </span>
          <span>
            <strong>MB</strong>: Mulai Berkembang (1,51–2,50)
          </span>
          <span>
            <strong>PB</strong>: Memerlukan Bimbingan (1,00–1,50)
          </span>
          <span>
            <strong>BTD</strong>: Belum Ada Data (bukan nilai nol)
          </span>
        </div>
      </div>

      {/* Evidence drilldown modal */}
      {selectedCell && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Rincian Bukti Pengamatan"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {selectedCell.studentName} —{' '}
                  {ATTITUDE_ASPECT_MAP[selectedCell.cell.aspectCode]?.label}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Rata-rata:{' '}
                  <strong className="font-mono text-slate-800">
                    {formatAttitudeScoreId(selectedCell.cell.average)}
                  </strong>{' '}
                  · {ATTITUDE_CATEGORY_LABELS[selectedCell.cell.category]} (
                  {selectedCell.cell.validCount} bukti valid, {selectedCell.cell.btdCount}{' '}
                  BTD)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                aria-label="Tutup rincian"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-5 space-y-3">
              {selectedCell.cell.observations.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">
                  Belum ada catatan pengamatan untuk aspek ini pada periode terpilih.
                </p>
              ) : (
                selectedCell.cell.observations.map((obs) => (
                  <div
                    key={obs.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-700">
                        {obs.observationDate}
                      </span>
                      <span
                        className={`font-mono font-bold px-2 py-0.5 rounded-md ${
                          obs.status === 'btd'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-toska-100 text-toska-900'
                        }`}
                      >
                        {obs.status === 'btd' ? 'BTD' : `Skor ${obs.score}`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">{obs.indicatorText}</p>
                    <p className="text-xs text-slate-900">
                      {obs.factualEvidence || (
                        <span className="italic text-slate-400">
                          Belum tersedia kesempatan pengamatan.
                        </span>
                      )}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1">
                      <span>Pengamat: {obs.observerName}</span>
                      {canEdit && !isLocked && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCell(null);
                            onEditObservation(obs);
                          }}
                          className="inline-flex items-center gap-1 text-toska-700 font-semibold hover:underline"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit Catatan
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Unlock confirmation modal */}
      {unlockOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Buka Kunci Rekap"
        >
          <div className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-slate-200 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Buka Kunci Rekap Penilaian Sikap
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Tuliskan alasan pembukaan kunci untuk jejak audit perubahan data.
              </p>
            </div>
            <textarea
              rows={3}
              value={unlockReason}
              onChange={(e) => setUnlockReason(e.target.value)}
              placeholder="Contoh: Menambahkan observasi susulan siswa yang baru kembali dari izin sakit."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnlockOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={lockBusy || unlockReason.trim().length < 5}
                onClick={() => void handleConfirmUnlock()}
                className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {lockBusy ? 'Memproses...' : 'Buka Kunci'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
