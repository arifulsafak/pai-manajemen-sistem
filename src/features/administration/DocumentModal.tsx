import React, { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import {
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_FORMAT_OPTIONS,
  DOCUMENT_STORAGE_LABELS,
} from '../../utils/constants';
import { validateDocumentArchiveForm } from '../../utils/adminReportUtils';
import type {
  DocumentArchive,
  DocumentArchiveFormInput,
  DocumentCategory,
  DocumentSemesterScope,
  DocumentStatus,
  DocumentStorageType,
} from '../../types';

interface DocumentModalProps {
  open: boolean;
  editing: DocumentArchive | null;
  onClose: () => void;
  onSubmit: (input: DocumentArchiveFormInput) => Promise<void>;
}

const DEFAULT_FORM: DocumentArchiveFormInput = {
  title: '',
  category: 'modul_ajar',
  semester: 'ganjil',
  gradeScope: 'Kelas I–VI',
  documentNumber: '',
  documentDate: new Date().toISOString().slice(0, 10),
  storageType: 'external_link',
  fileUrl: '',
  fileFormat: 'PDF',
  status: 'aktif',
  notes: '',
};

export function DocumentModal({
  open,
  editing,
  onClose,
  onSubmit,
}: DocumentModalProps) {
  const [form, setForm] = useState<DocumentArchiveFormInput>(DEFAULT_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setForm({
        title: editing.title,
        category: editing.category,
        semester: editing.semester,
        gradeScope: editing.gradeScope,
        documentNumber: editing.documentNumber || '',
        documentDate: editing.documentDate || '',
        storageType: editing.storageType,
        fileUrl: editing.fileUrl || '',
        fileFormat: editing.fileFormat || 'PDF',
        status: editing.status,
        notes: editing.notes || '',
      });
    } else {
      setForm({ ...DEFAULT_FORM, documentDate: new Date().toISOString().slice(0, 10) });
    }
    setErrors({});
  }, [open, editing]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateDocumentArchiveForm(form);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onSubmit(form);
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Gagal menyimpan arsip dokumen.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? 'Edit Arsip Dokumen' : 'Tambah Arsip Dokumen'}
      description="Simpan metadata dan tautan dokumen resmi (Google Drive / Docs / PDF HTTPS) ramah Spark Plan."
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

        <div>
          <label htmlFor="doc-title" className="block text-sm font-medium text-slate-700 mb-1">
            Judul Dokumen
          </label>
          <input
            id="doc-title"
            type="text"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Contoh: SK Pembagian Tugas Mengajar PAI 2025/2026"
            className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
          {errors.title && <p className="mt-1 text-xs text-[#c44536]">{errors.title}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="doc-category" className="block text-sm font-medium text-slate-700 mb-1">
              Kategori
            </label>
            <select
              id="doc-category"
              value={form.category}
              onChange={(e) =>
                setForm((f) => ({ ...f, category: e.target.value as DocumentCategory }))
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="doc-semester" className="block text-sm font-medium text-slate-700 mb-1">
              Semester / Cakupan Waktu
            </label>
            <select
              id="doc-semester"
              value={form.semester}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  semester: e.target.value as DocumentSemesterScope,
                }))
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="ganjil">Ganjil</option>
              <option value="genap">Genap</option>
              <option value="tahunan">Tahunan</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="doc-grade" className="block text-sm font-medium text-slate-700 mb-1">
              Cakupan Kelas
            </label>
            <input
              id="doc-grade"
              type="text"
              value={form.gradeScope}
              onChange={(e) => setForm((f) => ({ ...f, gradeScope: e.target.value }))}
              placeholder="Kelas I–VI"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            {errors.gradeScope && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.gradeScope}</p>
            )}
          </div>
          <div>
            <label htmlFor="doc-number" className="block text-sm font-medium text-slate-700 mb-1">
              Nomor Dokumen
            </label>
            <input
              id="doc-number"
              type="text"
              value={form.documentNumber}
              onChange={(e) => setForm((f) => ({ ...f, documentNumber: e.target.value }))}
              placeholder="Opsional"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="doc-date" className="block text-sm font-medium text-slate-700 mb-1">
              Tanggal Dokumen
            </label>
            <input
              id="doc-date"
              type="date"
              value={form.documentDate}
              onChange={(e) => setForm((f) => ({ ...f, documentDate: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
            {errors.documentDate && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.documentDate}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="doc-storage" className="block text-sm font-medium text-slate-700 mb-1">
              Metode Penyimpanan
            </label>
            <select
              id="doc-storage"
              value={form.storageType}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  storageType: e.target.value as DocumentStorageType,
                }))
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              {Object.entries(DOCUMENT_STORAGE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="doc-format" className="block text-sm font-medium text-slate-700 mb-1">
              Format Berkas
            </label>
            <select
              id="doc-format"
              value={form.fileFormat}
              onChange={(e) => setForm((f) => ({ ...f, fileFormat: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              {DOCUMENT_FORMAT_OPTIONS.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {fmt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="doc-url" className="block text-sm font-medium text-slate-700 mb-1">
            Tautan Dokumen (HTTPS) {form.storageType === 'external_link' ? '*' : '(Opsional)'}
          </label>
          <input
            id="doc-url"
            type="url"
            value={form.fileUrl}
            onChange={(e) => setForm((f) => ({ ...f, fileUrl: e.target.value }))}
            placeholder="https://drive.google.com/file/d/..."
            className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm"
          />
          {errors.fileUrl && <p className="mt-1 text-xs text-[#c44536]">{errors.fileUrl}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="doc-status" className="block text-sm font-medium text-slate-700 mb-1">
              Status
            </label>
            <select
              id="doc-status"
              value={form.status}
              onChange={(e) =>
                setForm((f) => ({ ...f, status: e.target.value as DocumentStatus }))
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="aktif">Aktif</option>
              <option value="arsip">Arsip</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="doc-notes" className="block text-sm font-medium text-slate-700 mb-1">
              Catatan / Lokasi Lemari Fisik
            </label>
            <input
              id="doc-notes"
              type="text"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Opsional"
              className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Dokumen'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
