import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { Modal } from '../../components/Modal';
import {
  downloadCpImportTemplate,
  downloadTpImportTemplate,
  parseCurriculumExcelFile,
} from '../../utils/curriculumExcel';
import {
  buildCpImportPreviewRows,
  buildTpImportPreviewRows,
  type CurriculumImportPreviewRow,
  type TpImportPreviewRow,
} from '../../utils/curriculumUtils';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type { CurriculumItem, LearningObjective } from '../../types';

interface CurriculumImportModalProps {
  open: boolean;
  mode: 'cp' | 'tp';
  curriculumItems: CurriculumItem[];
  learningObjectives: LearningObjective[];
  onClose: () => void;
  onImportCp: (rows: CurriculumImportPreviewRow[]) => Promise<void>;
  onImportTp: (rows: TpImportPreviewRow[]) => Promise<void>;
}

export function CurriculumImportModal({
  open,
  mode,
  curriculumItems,
  learningObjectives,
  onClose,
  onImportCp,
  onImportTp,
}: CurriculumImportModalProps) {
  const [cpRows, setCpRows] = useState<CurriculumImportPreviewRow[]>([]);
  const [tpRows, setTpRows] = useState<TpImportPreviewRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);

  const previewRows = mode === 'cp' ? cpRows : tpRows;
  const validCount = previewRows.filter((r) => r.valid).length;
  const invalidCount = previewRows.length - validCount;

  function resetState() {
    setCpRows([]);
    setTpRows([]);
    setFileName('');
    setError('');
  }

  function handleClose() {
    resetState();
    onClose();
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setFileName(file.name);
    try {
      const raw = await parseCurriculumExcelFile(file);
      if (mode === 'cp') {
        setCpRows(buildCpImportPreviewRows(raw, curriculumItems));
      } else {
        setTpRows(buildTpImportPreviewRows(raw, curriculumItems, learningObjectives));
      }
    } catch (err) {
      setCpRows([]);
      setTpRows([]);
      setError(err instanceof Error ? err.message : 'Gagal membaca berkas Excel.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleConfirmImport() {
    if (validCount === 0) return;
    setImporting(true);
    setError('');
    try {
      if (mode === 'cp') {
        await onImportCp(cpRows);
      } else {
        await onImportTp(tpRows);
      }
      resetState();
      onClose();
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setImporting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      size="lg"
      title={mode === 'cp' ? 'Impor CP & Elemen dari Excel' : 'Impor TP & ATP dari Excel'}
      description="Gunakan template kosong untuk memasukkan data resmi dari berkas sekolah (.xlsx, .xls, atau .csv, maks 5 MB / 500 baris)."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-center gap-3 min-w-0">
            <FileSpreadsheet className="h-5 w-5 text-toska-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">
                1. Unduh Template {mode === 'cp' ? 'CP' : 'TP/ATP'}
              </p>
              <p className="text-xs text-slate-500">
                {mode === 'cp'
                  ? 'Template berisi kolom standar tanpa teks CP fiktif.'
                  : 'Pastikan Kode CP pada berkas sudah tersimpan di tab CP & Elemen.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              mode === 'cp' ? downloadCpImportTemplate() : downloadTpImportTemplate()
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Template
          </button>
        </div>

        <label
          htmlFor="curriculum-excel-input"
          className="flex flex-col items-center justify-center rounded-xl border border-dashed border-toska-300 bg-toska-50/30 px-6 py-7 text-center cursor-pointer hover:bg-toska-50/60 transition-colors"
        >
          <Upload className="h-6 w-6 text-toska-600 mb-2" />
          <span className="text-sm font-semibold text-slate-900">
            {fileName ? `Berkas dipilih: ${fileName}` : '2. Pilih Berkas Excel / CSV'}
          </span>
          <span className="mt-1 text-xs text-slate-500">
            Data akan diperiksa terlebih dahulu sebelum disimpan ke Firestore.
          </span>
          <input
            id="curriculum-excel-input"
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
          />
        </label>

        {error && (
          <div
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]"
            role="alert"
          >
            {error}
          </div>
        )}

        {previewRows.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-600">
              <span>
                Total <strong className="font-mono tabular-nums text-slate-900">{previewRows.length}</strong> baris ·{' '}
                <strong className="font-mono tabular-nums text-toska-700">{validCount} valid</strong> ·{' '}
                <strong className="font-mono tabular-nums text-[#c44536]">{invalidCount} bermasalah</strong>
              </span>
            </div>

            <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Baris</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">Kode</th>
                    <th className="px-3 py-2 font-semibold">
                      {mode === 'cp' ? 'Elemen & Fase' : 'Kelas & Semester'}
                    </th>
                    <th className="px-3 py-2 font-semibold">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mode === 'cp'
                    ? cpRows.map((row) => (
                        <tr key={row.rowNumber} className={row.valid ? '' : 'bg-red-50/40'}>
                          <td className="px-3 py-2 font-mono tabular-nums">{row.rowNumber}</td>
                          <td className="px-3 py-2">
                            {row.valid ? (
                              <CheckCircle2 className="h-4 w-4 text-toska-600" aria-label="Valid" />
                            ) : (
                              <AlertCircle className="h-4 w-4 text-[#e16152]" aria-label="Bermasalah" />
                            )}
                          </td>
                          <td className="px-3 py-2 font-mono">{row.code || '-'}</td>
                          <td className="px-3 py-2">
                            {row.phase ? `Fase ${row.phase}` : '-'} · {row.element || '-'}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {row.errors.length > 0
                              ? row.errors.join(' ')
                              : row.warnings.length > 0
                                ? row.warnings.join(' ')
                                : row.sourceDocument}
                          </td>
                        </tr>
                      ))
                    : tpRows.map((row) => (
                        <tr key={row.rowNumber} className={row.valid ? '' : 'bg-red-50/40'}>
                          <td className="px-3 py-2 font-mono tabular-nums">{row.rowNumber}</td>
                          <td className="px-3 py-2">
                            {row.valid ? (
                              <CheckCircle2 className="h-4 w-4 text-toska-600" aria-label="Valid" />
                            ) : (
                              <AlertCircle className="h-4 w-4 text-[#e16152]" aria-label="Bermasalah" />
                            )}
                          </td>
                          <td className="px-3 py-2 font-mono">{row.code || '-'}</td>
                          <td className="px-3 py-2">
                            {row.grade ? `Kls ${row.grade}` : '-'} · {row.semester || '-'}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {row.errors.length > 0
                              ? row.errors.join(' ')
                              : row.warnings.length > 0
                                ? row.warnings.join(' ')
                                : `${row.jpAllocation} JP · CP ${row.cpCode}`}
                          </td>
                        </tr>
                      ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={validCount === 0 || importing}
            onClick={() => void handleConfirmImport()}
            className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-50"
          >
            {importing ? 'Mengimpor...' : `Impor ${validCount} Baris Valid`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
