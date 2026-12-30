import { useMemo, useState } from 'react';
import { Ban, Download, Eye, FileSpreadsheet } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { EmptyState } from '../../components/StateViews';
import { useToast } from '../../context/ToastContext';
import { GRADE_IMPORT_CATEGORY_LABELS } from '../../utils/gradeImportUtils';
import { exportImportErrorsToExcel } from '../../utils/gradeImportExcel';
import {
  cancelGradeImportBatch,
  listGradeImportErrors,
} from '../../repositories/gradeImportRepository';
import { toMillis } from '../../utils/syncLogic';
import type {
  GradeImportBatch,
  GradeImportBatchStatus,
  GradeImportErrorRecord,
} from '../../types';

interface GradeImportHistoryTabProps {
  schoolId: string;
  batches: GradeImportBatch[];
  actorUid: string;
  canEdit: boolean;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
}

function formatDateTimeId(val: unknown): string {
  const ms = toMillis(val);
  if (!ms) return '—';
  return new Date(ms).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function GradeImportHistoryTab({
  schoolId,
  batches,
  actorUid,
  canEdit,
  isOnline,
  onRefresh,
}: GradeImportHistoryTabProps) {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<'all' | GradeImportBatchStatus>('all');
  const [activeBatch, setActiveBatch] = useState<GradeImportBatch | null>(null);
  const [batchErrors, setBatchErrors] = useState<GradeImportErrorRecord[]>([]);
  const [loadingErrors, setLoadingErrors] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return batches;
    return batches.filter((b) => b.status === statusFilter);
  }, [batches, statusFilter]);

  async function handleInspectBatch(batch: GradeImportBatch) {
    setActiveBatch(batch);
    setLoadingErrors(true);
    try {
      const errs = await listGradeImportErrors(schoolId, batch.id);
      setBatchErrors(errs);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal memuat detail error',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan server.',
      });
      setBatchErrors([]);
    } finally {
      setLoadingErrors(false);
    }
  }

  async function handleCancelBatch(batch: GradeImportBatch) {
    if (!canEdit || !isOnline || batch.status === 'cancelled') return;
    setCancellingId(batch.id);
    try {
      await cancelGradeImportBatch(
        schoolId,
        batch.id,
        actorUid,
        `Dibatalkan dari riwayat pada ${new Date().toISOString().slice(0, 10)}`
      );
      await onRefresh();
      showToast({
        type: 'success',
        title: 'Status batch ditandai dibatalkan',
        description:
          'Data nilai yang sudah masuk tidak dihapus otomatis untuk menjaga riwayat audit. Koreksi manual dapat dilakukan di modul terkait.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal memperbarui status batch',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan server.',
      });
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', 'Semua'],
              ['completed', 'Selesai'],
              ['partial', 'Sebagian'],
              ['cancelled', 'Dibatalkan'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatusFilter(k)}
              className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                statusFilter === k
                  ? 'bg-toska-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 font-mono tabular-nums">
          {filtered.length} batch tercatat
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileSpreadsheet className="h-5 w-5" />}
          title="Belum ada riwayat impor"
          description="Setiap impor Excel/CSV yang dijalankan akan tersimpan sebagai batch lengkap dengan log validasi dan jejak audit."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((b) => (
            <div
              key={b.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 truncate">
                    {GRADE_IMPORT_CATEGORY_LABELS[b.category]} · {b.className}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      b.status === 'completed'
                        ? 'bg-emerald-50 text-emerald-700'
                        : b.status === 'partial'
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {b.status === 'completed'
                      ? 'Selesai'
                      : b.status === 'partial'
                      ? 'Sebagian'
                      : 'Dibatalkan'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 truncate">
                  {b.fileName} · {b.semester === 'ganjil' ? 'Ganjil' : 'Genap'} ·{' '}
                  {formatDateTimeId(b.createdAt)}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-500">
                  Total {b.totalRows} · Baru {b.importedRows} · Update {b.updatedRows} · Lewati{' '}
                  {b.skippedRows} · Error {b.errorRows}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleInspectBatch(b)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Detail
                </button>
                {canEdit && b.status !== 'cancelled' && (
                  <button
                    type="button"
                    disabled={!isOnline || cancellingId === b.id}
                    onClick={() => void handleCancelBatch(b)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Tandai Batal
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(activeBatch)}
        onClose={() => setActiveBatch(null)}
        size="lg"
        title={activeBatch ? `Detail Batch ${activeBatch.id}` : 'Detail Batch'}
        description={
          activeBatch
            ? `${GRADE_IMPORT_CATEGORY_LABELS[activeBatch.category]} · ${activeBatch.fileName}`
            : ''
        }
      >
        {activeBatch && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-slate-500">Baru</p>
                <p className="font-mono font-bold text-slate-900">{activeBatch.importedRows}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-slate-500">Diperbarui</p>
                <p className="font-mono font-bold text-slate-900">{activeBatch.updatedRows}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-slate-500">Dilewati</p>
                <p className="font-mono font-bold text-slate-900">{activeBatch.skippedRows}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-slate-500">Error</p>
                <p className="font-mono font-bold text-red-700">{activeBatch.errorRows}</p>
              </div>
            </div>

            {activeBatch.sourceNote && (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <strong>Catatan:</strong> {activeBatch.sourceNote}
              </p>
            )}

            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-800">
                Log Validasi / Error ({batchErrors.length})
              </p>
              {batchErrors.length > 0 && (
                <button
                  type="button"
                  onClick={() => exportImportErrorsToExcel(activeBatch, batchErrors)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Ekspor Error (.xlsx)
                </button>
              )}
            </div>

            {loadingErrors ? (
              <p className="text-xs text-slate-500 py-4 text-center">Memuat log validasi...</p>
            ) : batchErrors.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Tidak ada error, duplikat, atau peringatan pada batch ini.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                {batchErrors.map((err) => (
                  <div key={err.id} className="px-3 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        Baris {err.rowNumber} · {err.studentRef}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          err.severity === 'error'
                            ? 'bg-red-50 text-red-700'
                            : err.severity === 'duplicate'
                            ? 'bg-sky-50 text-sky-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {err.severity}
                      </span>
                    </div>
                    <p className="text-slate-600 mt-0.5">{err.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
