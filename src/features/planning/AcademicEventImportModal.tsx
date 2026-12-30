import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import { EVENT_CATEGORY_LABELS } from '../../utils/constants';
import {
  downloadAcademicEventTemplate,
  parseAcademicEventExcelFile,
} from '../../utils/planningExcel';
import {
  buildAcademicEventImportPreview,
  type AcademicEventImportPreviewRow,
  type DuplicatePolicy,
} from '../../utils/academicEventImportUtils';
import {
  createAcademicEvent,
  updateAcademicEvent,
} from '../../repositories/planningRepository';
import { formatIndonesianDate } from '../../utils/syncLogic';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type { AcademicEvent, SemesterType } from '../../types';

export interface AcademicEventImportResult {
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  fileName: string;
}

interface AcademicEventImportModalProps {
  open: boolean;
  schoolId: string;
  academicYearId: string;
  yearName: string;
  actorUid: string;
  existingEvents: AcademicEvent[];
  defaultSemester: SemesterType;
  onClose: () => void;
  onImported: (result: AcademicEventImportResult) => Promise<void>;
}

type PreviewFilter = 'all' | 'valid' | 'duplicate' | 'error';

export function AcademicEventImportModal({
  open,
  schoolId,
  academicYearId,
  yearName,
  actorUid,
  existingEvents,
  defaultSemester,
  onClose,
  onImported,
}: AcademicEventImportModalProps) {
  const [rawRows, setRawRows] = useState<Array<Record<string, unknown>>>([]);
  const [fileName, setFileName] = useState('');
  const [fallbackSemester, setFallbackSemester] = useState<SemesterType>(defaultSemester);
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>('skip');
  const [previewFilter, setPreviewFilter] = useState<PreviewFilter>('all');
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [partialFailureMsg, setPartialFailureMsg] = useState('');

  React.useEffect(() => {
    if (open) {
      setFallbackSemester(defaultSemester);
    }
  }, [open, defaultSemester]);

  const preview = useMemo(() => {
    if (rawRows.length === 0) return null;
    return buildAcademicEventImportPreview(rawRows, existingEvents, fallbackSemester);
  }, [rawRows, existingEvents, fallbackSemester]);

  const rowsToCreate = useMemo(
    () => (preview ? preview.rows.filter((r) => r.status === 'valid') : []),
    [preview]
  );

  const rowsToUpdate = useMemo(
    () =>
      preview && duplicatePolicy === 'update'
        ? preview.rows.filter(
            (r) =>
              r.status === 'duplicate' &&
              r.duplicateSource === 'database' &&
              Boolean(r.existingEventId)
          )
        : [],
    [preview, duplicatePolicy]
  );

  const actionableCount = rowsToCreate.length + rowsToUpdate.length;

  const filteredPreviewRows = useMemo(() => {
    if (!preview) return [];
    if (previewFilter === 'all') return preview.rows;
    return preview.rows.filter((r) => r.status === previewFilter);
  }, [preview, previewFilter]);

  function resetState() {
    setRawRows([]);
    setFileName('');
    setDuplicatePolicy('skip');
    setPreviewFilter('all');
    setDragActive(false);
    setError('');
    setProgress(null);
    setPartialFailureMsg('');
  }

  function handleClose() {
    if (importing) return;
    resetState();
    onClose();
  }

  async function processFile(file: File) {
    setError('');
    setPartialFailureMsg('');
    setProgress(null);
    setPreviewFilter('all');
    setFileName(file.name);
    try {
      const parsed = await parseAcademicEventExcelFile(file);
      setRawRows(parsed);
    } catch (err) {
      setRawRows([]);
      setError(err instanceof Error ? err.message : 'Gagal membaca berkas Excel.');
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await processFile(file);
    e.target.value = '';
  }

  function handleDrop(e: React.DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  }

  async function handleConfirmImport() {
    if (!preview || actionableCount === 0 || importing) return;
    setImporting(true);
    setError('');
    setPartialFailureMsg('');

    const queue: Array<{ mode: 'create' | 'update'; row: AcademicEventImportPreviewRow }> = [
      ...rowsToCreate.map((row) => ({ mode: 'create' as const, row })),
      ...rowsToUpdate.map((row) => ({ mode: 'update' as const, row })),
    ];

    const skippedCount =
      preview.summary.error +
      preview.summary.duplicateFile +
      (duplicatePolicy === 'skip' ? preview.summary.duplicateDb : 0);

    let created = 0;
    let updated = 0;
    let failed = 0;
    let firstErrorMessage = '';

    setProgress({ done: 0, total: queue.length });

    for (let i = 0; i < queue.length; i += 1) {
      const item = queue[i];
      try {
        if (item.mode === 'create') {
          await createAcademicEvent(schoolId, academicYearId, actorUid, item.row.input);
          created += 1;
        } else if (item.row.existingEventId) {
          await updateAcademicEvent(
            schoolId,
            item.row.existingEventId,
            actorUid,
            item.row.input
          );
          updated += 1;
        }
      } catch (err) {
        failed += 1;
        if (!firstErrorMessage) {
          firstErrorMessage = `Baris ${item.row.rowNumber}: ${getFriendlyFirebaseError(err)}`;
        }
      }
      setProgress({ done: i + 1, total: queue.length });
    }

    const result: AcademicEventImportResult = {
      created,
      updated,
      skipped: skippedCount,
      failed,
      fileName,
    };

    try {
      if (created > 0 || updated > 0) {
        await onImported(result);
      }
    } finally {
      setImporting(false);
    }

    if (failed === 0) {
      resetState();
      onClose();
    } else {
      const summaryLine = `${created} ditambahkan, ${updated} diperbarui, ${failed} gagal disimpan.`;
      setPartialFailureMsg(`${summaryLine} ${firstErrorMessage}`);
    }
  }

  function renderStatusLabel(row: AcademicEventImportPreviewRow) {
    if (row.status === 'valid') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-toska-700 whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          Baru
        </span>
      );
    }
    if (row.status === 'duplicate') {
      if (row.duplicateSource === 'database' && duplicatePolicy === 'update') {
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563eb] whitespace-nowrap">
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            Perbarui
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#b45309] whitespace-nowrap">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Duplikat
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#c44536] whitespace-nowrap">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        Error
      </span>
    );
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      size="xl"
      title="Impor Kalender Akademik dari Excel"
      description={`TA ${yearName} · Gunakan templat Excel resmi (.xlsx, .xls, atau .csv, maks 5 MB / 500 baris).`}
    >
      <div className="space-y-4">
        {/* Step 1: Download Template */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-start gap-3 min-w-0">
            <FileSpreadsheet className="h-5 w-5 text-toska-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">
                1. Unduh Templat Excel Kalender Akademik
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Berisi sheet <span className="font-medium">Template Kalender</span> (4 baris contoh) dan{' '}
                <span className="font-medium">Petunjuk & Kode</span>. Edit atau hapus baris contoh sebelum mengunggah.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={() => downloadAcademicEventTemplate(yearName)}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 shrink-0 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-toska-600" />
            Unduh Templat (.xlsx)
          </button>
        </div>

        {/* Step 2: Upload & Options */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <label
            htmlFor="academic-event-excel-input"
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`lg:col-span-2 flex flex-col items-center justify-center rounded-xl border border-dashed px-5 py-6 text-center cursor-pointer transition-colors ${
              dragActive
                ? 'border-toska-600 bg-toska-50'
                : 'border-toska-300 bg-toska-50/30 hover:bg-toska-50/60'
            } ${importing ? 'pointer-events-none opacity-60' : ''}`}
          >
            <Upload className="h-6 w-6 text-toska-600 mb-2" />
            <span className="text-sm font-semibold text-slate-900 break-all">
              {fileName ? `Berkas: ${fileName}` : '2. Pilih atau Tarik Berkas Excel / CSV'}
            </span>
            <span className="mt-1 text-xs text-slate-500">
              {fileName
                ? 'Klik untuk mengganti berkas. Data divalidasi sebelum disimpan.'
                : 'Mendukung format tanggal YYYY-MM-DD, DD/MM/YYYY, atau sel tanggal Excel.'}
            </span>
            <input
              id="academic-event-excel-input"
              type="file"
              accept=".xlsx,.xls,.csv"
              disabled={importing}
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
            />
          </label>

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div>
              <label
                htmlFor="import-default-semester"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Semester Default
              </label>
              <select
                id="import-default-semester"
                disabled={importing}
                value={fallbackSemester}
                onChange={(e) => setFallbackSemester(e.target.value as SemesterType)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-toska-600 focus:outline-none"
              >
                <option value="ganjil">Ganjil</option>
                <option value="genap">Genap</option>
              </select>
              <p className="mt-1 text-[11px] text-slate-500">
                Dipakai jika kolom Semester pada baris kosong.
              </p>
            </div>

            <div>
              <label
                htmlFor="import-duplicate-policy"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Jika Agenda Sudah Ada
              </label>
              <select
                id="import-duplicate-policy"
                disabled={importing}
                value={duplicatePolicy}
                onChange={(e) => setDuplicatePolicy(e.target.value as DuplicatePolicy)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-toska-600 focus:outline-none"
              >
                <option value="skip">Lewati duplikat (aman)</option>
                <option value="update">Perbarui agenda yang cocok</option>
              </select>
              <p className="mt-1 text-[11px] text-slate-500">
                Cocok berdasarkan judul, tanggal mulai, selesai, dan semester.
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]"
            role="alert"
          >
            {error}
          </div>
        )}

        {partialFailureMsg && (
          <div
            className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-[#92400e]"
            role="alert"
          >
            {partialFailureMsg}
          </div>
        )}

        {progress && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span>Menyimpan agenda kalender akademik...</span>
              <span className="font-mono tabular-nums">
                {progress.done} / {progress.total}
              </span>
            </div>
            <progress
              value={progress.done}
              max={progress.total || 1}
              className="h-2 w-full overflow-hidden rounded-full accent-toska-600"
              aria-label="Progres impor kalender akademik"
            />
          </div>
        )}

        {/* Step 3: Preview */}
        {preview && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                  <span className="text-slate-500">Total</span>{' '}
                  <strong className="font-mono tabular-nums text-slate-900">
                    {preview.summary.total}
                  </strong>
                </div>
                <div className="rounded-lg border border-toska-200 bg-toska-50/50 px-3 py-1.5">
                  <span className="text-toska-700">Baru</span>{' '}
                  <strong className="font-mono tabular-nums text-toska-800">
                    {preview.summary.valid}
                  </strong>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-1.5">
                  <span className="text-[#b45309]">Duplikat</span>{' '}
                  <strong className="font-mono tabular-nums text-[#92400e]">
                    {preview.summary.duplicateDb + preview.summary.duplicateFile}
                  </strong>
                </div>
                <div className="rounded-lg border border-red-200 bg-red-50/60 px-3 py-1.5">
                  <span className="text-[#c44536]">Error</span>{' '}
                  <strong className="font-mono tabular-nums text-[#991b1b]">
                    {preview.summary.error}
                  </strong>
                </div>
              </div>

              <select
                aria-label="Filter pratinjau baris"
                value={previewFilter}
                onChange={(e) => setPreviewFilter(e.target.value as PreviewFilter)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-toska-600 focus:outline-none"
              >
                <option value="all">Semua Baris ({preview.summary.total})</option>
                <option value="valid">Siap Ditambahkan ({preview.summary.valid})</option>
                <option value="duplicate">
                  Duplikat ({preview.summary.duplicateDb + preview.summary.duplicateFile})
                </option>
                <option value="error">Bermasalah ({preview.summary.error})</option>
              </select>
            </div>

            {filteredPreviewRows.length === 0 ? (
              <p className="rounded-xl border border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                Tidak ada baris untuk filter yang dipilih.
              </p>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden sm:block max-h-72 overflow-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3 py-2 font-semibold whitespace-nowrap">Baris</th>
                        <th className="px-3 py-2 font-semibold whitespace-nowrap">Status</th>
                        <th className="px-3 py-2 font-semibold whitespace-nowrap">Rentang Tanggal</th>
                        <th className="px-3 py-2 font-semibold">Agenda / Kegiatan</th>
                        <th className="px-3 py-2 font-semibold whitespace-nowrap">Kategori & Smt</th>
                        <th className="px-3 py-2 font-semibold whitespace-nowrap text-right">
                          Kurangi JP
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredPreviewRows.map((row) => (
                        <tr
                          key={row.rowNumber}
                          className={
                            row.status === 'error'
                              ? 'bg-red-50/40 align-top'
                              : row.status === 'duplicate'
                                ? 'bg-amber-50/25 align-top'
                                : 'align-top'
                          }
                        >
                          <td className="px-3 py-2.5 font-mono tabular-nums text-slate-500">
                            {row.rowNumber}
                          </td>
                          <td className="px-3 py-2.5">{renderStatusLabel(row)}</td>
                          <td className="px-3 py-2.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {row.input.startDate ? (
                              <>
                                {formatIndonesianDate(row.input.startDate)}
                                {row.input.endDate && row.input.endDate !== row.input.startDate
                                  ? ` – ${formatIndonesianDate(row.input.endDate)}`
                                  : ''}
                                {row.durationDays > 0 && (
                                  <span className="block text-[11px] text-slate-500">
                                    {row.durationDays} hari
                                  </span>
                                )}
                              </>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-slate-900">
                              {row.rawTitle || <span className="italic text-slate-400">(kosong)</span>}
                            </p>
                            {row.messages.length > 0 ? (
                              <p
                                className={`mt-0.5 text-[11px] ${
                                  row.status === 'error' ? 'text-[#c44536]' : 'text-[#92400e]'
                                }`}
                              >
                                {row.messages.join(' ')}
                              </p>
                            ) : row.input.notes ? (
                              <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">
                                {row.input.notes}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap text-slate-700">
                            {EVENT_CATEGORY_LABELS[row.input.category]} ·{' '}
                            {row.input.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap text-slate-700">
                            {row.input.affectsTeaching ? 'Ya' : 'Tidak'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile cards */}
                <div className="sm:hidden max-h-72 overflow-y-auto space-y-2">
                  {filteredPreviewRows.map((row) => (
                    <div
                      key={row.rowNumber}
                      className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                        row.status === 'error'
                          ? 'border-red-200 bg-red-50/40'
                          : row.status === 'duplicate'
                            ? 'border-amber-200 bg-amber-50/30'
                            : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-slate-500">Baris {row.rowNumber}</span>
                        {renderStatusLabel(row)}
                      </div>
                      <p className="font-semibold text-slate-900">
                        {row.rawTitle || '(judul kosong)'}
                      </p>
                      <p className="font-mono tabular-nums text-slate-600">
                        {row.input.startDate ? formatIndonesianDate(row.input.startDate) : '-'}
                        {row.input.endDate && row.input.endDate !== row.input.startDate
                          ? ` – ${formatIndonesianDate(row.input.endDate)}`
                          : ''}
                        {row.durationDays > 0 ? ` (${row.durationDays} hr)` : ''}
                      </p>
                      <p className="text-slate-600">
                        {EVENT_CATEGORY_LABELS[row.input.category]} ·{' '}
                        {row.input.semester === 'ganjil' ? 'Ganjil' : 'Genap'} · Kurangi JP:{' '}
                        {row.input.affectsTeaching ? 'Ya' : 'Tidak'}
                      </p>
                      {row.messages.length > 0 && (
                        <p
                          className={
                            row.status === 'error' ? 'text-[#c44536]' : 'text-[#92400e]'
                          }
                        >
                          {row.messages.join(' ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <p className="text-xs text-slate-500">
            {preview
              ? actionableCount > 0
                ? `${rowsToCreate.length} baru${rowsToUpdate.length > 0 ? ` · ${rowsToUpdate.length} diperbarui` : ''} akan disimpan.`
                : 'Tidak ada baris valid yang dapat diimpor.'
              : 'Belum ada berkas yang dipilih.'}
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={importing}
              onClick={handleClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={actionableCount === 0 || importing}
              onClick={() => void handleConfirmImport()}
              className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-50"
            >
              {importing
                ? 'Mengimpor...'
                : `Impor ${actionableCount} Agenda`}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
