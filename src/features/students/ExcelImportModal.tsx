import React, { useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Modal } from '../../components/Modal';
import {
  downloadStudentImportTemplate,
  parseExcelStudentFile,
} from '../../utils/excelService';
import { buildImportPreviewRows } from '../../utils/studentUtils';
import type { AcademicYear, ClassRoom, ImportPreviewRow, Student } from '../../types';

interface ExcelImportModalProps {
  open: boolean;
  classes: ClassRoom[];
  existingStudents: Student[];
  academicYear: AcademicYear | null;
  onClose: () => void;
  onConfirmImport: (validRows: ImportPreviewRow[]) => Promise<void>;
}

export function ExcelImportModal({
  open,
  classes,
  existingStudents,
  academicYear,
  onClose,
  onConfirmImport,
}: ExcelImportModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState('');
  const [previewRows, setPreviewRows] = useState<ImportPreviewRow[]>([]);
  const [filterMode, setFilterMode] = useState<'all' | 'valid' | 'invalid'>('all');
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const validCount = useMemo(
    () => previewRows.filter((r) => r.valid).length,
    [previewRows]
  );
  const invalidCount = previewRows.length - validCount;

  const shownRows = useMemo(() => {
    if (filterMode === 'valid') return previewRows.filter((r) => r.valid);
    if (filterMode === 'invalid') return previewRows.filter((r) => !r.valid);
    return previewRows;
  }, [previewRows, filterMode]);

  function resetState() {
    setFileName('');
    setPreviewRows([]);
    setFilterMode('all');
    setParseError(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  function handleClose() {
    resetState();
    onClose();
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setFileName(file.name);

    try {
      const rawRows = await parseExcelStudentFile(file);
      const preview = buildImportPreviewRows(rawRows, classes, existingStudents);
      setPreviewRows(preview);
      setFilterMode('all');
    } catch (err) {
      setPreviewRows([]);
      setParseError(err instanceof Error ? err.message : 'Gagal membaca berkas Excel.');
    }
  }

  async function handleImport() {
    const validRows = previewRows.filter((r) => r.valid);
    if (validRows.length === 0) return;

    setImporting(true);
    setParseError(null);
    try {
      await onConfirmImport(validRows);
      handleClose();
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Gagal mengimpor data siswa.');
    } finally {
      setImporting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Impor Peserta Didik dari Excel"
      description="Pratinjau dan validasi NISN/NIS otomatis dijalankan sebelum data disimpan ke Firestore."
      size="lg"
    >
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-start gap-3">
            <FileSpreadsheet className="h-5 w-5 text-toska-600 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-600 leading-relaxed">
              <p className="font-semibold text-slate-900">Format: .xlsx, .xls, atau .csv (maks 5 MB)</p>
              <p>
                {academicYear
                  ? `Siswa valid akan ditempatkan pada TA ${academicYear.name}.`
                  : 'Tambahkan tahun ajaran aktif terlebih dahulu agar riwayat enrollment ikut tersimpan.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={downloadStudentImportTemplate}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Template
          </button>
        </div>

        <label
          htmlFor="excel-upload"
          className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-toska-500/50 bg-toska-50/40 px-6 py-6 text-center hover:bg-toska-50/70 transition-colors"
        >
          <Upload className="h-6 w-6 text-toska-600" />
          <span className="mt-2 text-sm font-semibold text-slate-900">
            {fileName ? `Berkas: ${fileName}` : 'Pilih berkas Excel peserta didik'}
          </span>
          <span className="mt-0.5 text-xs text-slate-500">
            Klik untuk memilih file (maks 500 baris per unggahan)
          </span>
          <input
            ref={inputRef}
            id="excel-upload"
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
          />
        </label>

        {parseError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]" role="alert">
            {parseError}
          </div>
        )}

        {previewRows.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 tabular-nums">
                <span className="font-semibold text-slate-800">
                  Total: {previewRows.length} baris
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-toska-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {validCount} valid
                </span>
                {invalidCount > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#c44536]">
                    <AlertCircle className="h-3.5 w-3.5" /> {invalidCount} bermasalah
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                {(
                  [
                    ['all', 'Semua'],
                    ['valid', 'Valid'],
                    ['invalid', 'Bermasalah'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFilterMode(mode)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                      filterMode === mode
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Baris</th>
                    <th className="px-3 py-2">Nama Lengkap</th>
                    <th className="px-3 py-2">NIS / NISN</th>
                    <th className="px-3 py-2">JK</th>
                    <th className="px-3 py-2">Kelas</th>
                    <th className="px-3 py-2">Status Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {shownRows.map((row) => (
                    <tr
                      key={row.rowNumber}
                      className={row.valid ? 'bg-white' : 'bg-red-50/40'}
                    >
                      <td className="px-3 py-2 font-mono tabular-nums text-slate-500">
                        {row.rowNumber}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {row.fullName || '—'}
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums text-slate-600">
                        {row.nis || '—'} / {row.nisn || '—'}
                      </td>
                      <td className="px-3 py-2">{row.gender || '—'}</td>
                      <td className="px-3 py-2">{row.className || '—'}</td>
                      <td className="px-3 py-2">
                        {row.valid ? (
                          <span className="text-toska-700 font-medium">
                            Siap impor{row.warnings.length > 0 ? ` (${row.warnings.join(', ')})` : ''}
                          </span>
                        ) : (
                          <span className="text-[#c44536] font-medium">
                            {row.errors.join(' ')}
                          </span>
                        )}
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
            Batal
          </button>
          <button
            type="button"
            disabled={importing || validCount === 0}
            onClick={() => void handleImport()}
            className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60"
          >
            {importing ? 'Mengimpor...' : `Impor ${validCount} Siswa Valid`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
