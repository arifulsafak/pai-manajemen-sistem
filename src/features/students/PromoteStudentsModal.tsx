import React, { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import type { AcademicYear, ClassRoom, Student } from '../../types';

interface PromoteStudentsModalProps {
  open: boolean;
  selectedStudents: Student[];
  academicYears: AcademicYear[];
  classes: ClassRoom[];
  currentAcademicYearId: string;
  onClose: () => void;
  onConfirm: (params: {
    action: 'promote' | 'retain' | 'graduate';
    targetAcademicYear: AcademicYear;
    targetClass: ClassRoom | null;
    notes: string;
  }) => Promise<void>;
}

export function PromoteStudentsModal({
  open,
  selectedStudents,
  academicYears,
  classes,
  currentAcademicYearId,
  onClose,
  onConfirm,
}: PromoteStudentsModalProps) {
  const [action, setAction] = useState<'promote' | 'retain' | 'graduate'>('promote');
  const [targetYearId, setTargetYearId] = useState('');
  const [targetClassId, setTargetClassId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setAction('promote');
    setNotes('');
    const otherYear = academicYears.find((y) => y.id !== currentAcademicYearId);
    setTargetYearId(otherYear?.id || academicYears[0]?.id || '');

    const firstGrade = selectedStudents[0]?.currentGrade || 1;
    const nextClass = classes.find((c) => c.grade === Math.min(6, firstGrade + 1)) || classes[0];
    setTargetClassId(nextClass?.id || '');
  }, [open, academicYears, classes, currentAcademicYearId, selectedStudents]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const targetAcademicYear = academicYears.find((y) => y.id === targetYearId);
    if (!targetAcademicYear) {
      setError('Pilih tahun ajaran tujuan terlebih dahulu.');
      return;
    }

    let targetClass: ClassRoom | null = null;
    if (action !== 'graduate') {
      targetClass = classes.find((c) => c.id === targetClassId) || null;
      if (!targetClass) {
        setError('Pilih kelas tujuan terlebih dahulu.');
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    try {
      await onConfirm({ action, targetAcademicYear, targetClass, notes });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses kenaikan kelas.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Kenaikan Kelas & Riwayat Enrollment"
      description={`${selectedStudents.length} peserta didik dipilih. Riwayat kelas sebelumnya tetap tersimpan utuh.`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]" role="alert">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="promo-action" className="block text-sm font-medium text-slate-700 mb-1.5">
            Tindakan Akademik
          </label>
          <select
            id="promo-action"
            value={action}
            onChange={(e) =>
              setAction(e.target.value as 'promote' | 'retain' | 'graduate')
            }
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          >
            <option value="promote">Naik Kelas ke Tahun Ajaran Baru</option>
            <option value="retain">Tinggal Kelas / Mengulang</option>
            <option value="graduate">Lulus (Kelas VI)</option>
          </select>
        </div>

        <div>
          <label htmlFor="promo-year" className="block text-sm font-medium text-slate-700 mb-1.5">
            Tahun Ajaran Tujuan
          </label>
          <select
            id="promo-year"
            value={targetYearId}
            onChange={(e) => setTargetYearId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          >
            {academicYears.map((yr) => (
              <option key={yr.id} value={yr.id}>
                TA {yr.name} ({yr.activeSemester === 'ganjil' ? 'Ganjil' : 'Genap'})
              </option>
            ))}
          </select>
        </div>

        {action !== 'graduate' && (
          <div>
            <label htmlFor="promo-class" className="block text-sm font-medium text-slate-700 mb-1.5">
              Kelas Tujuan
            </label>
            <select
              id="promo-class"
              value={targetClassId}
              onChange={(e) => setTargetClassId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Fase {c.phase})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="promo-notes" className="block text-sm font-medium text-slate-700 mb-1.5">
            Catatan Kenaikan (Opsional)
          </label>
          <input
            id="promo-notes"
            type="text"
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Keputusan rapat kenaikan kelas 2026"
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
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
            disabled={submitting || academicYears.length === 0}
            className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60"
          >
            {submitting ? 'Memproses...' : 'Proses Perubahan Kelas'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
