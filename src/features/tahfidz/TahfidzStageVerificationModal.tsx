import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { getLocalTodayIso } from '../../utils/tahfidzUtils';
import type {
  ClassRoom,
  Student,
  TahfidzProgram,
  TahfidzStageStatus,
  TahfidzStageVerification,
} from '../../types';

interface TahfidzStageVerificationModalProps {
  open: boolean;
  student: Student | null;
  classRoom: ClassRoom | null;
  program: TahfidzProgram | null;
  verifiedVerses: number;
  existing: TahfidzStageVerification | null;
  onClose: () => void;
  onSubmit: (payload: {
    status: TahfidzStageStatus;
    completenessOk: boolean;
    qualityNote: string;
    fluencyNote: string;
    accuracyNote: string;
    tajwidMakhrajNote: string;
    murajaahNote: string;
    decisionNotes: string;
    verifiedDate: string;
  }) => Promise<void>;
}

export function TahfidzStageVerificationModal({
  open,
  student,
  classRoom,
  program,
  verifiedVerses,
  existing,
  onClose,
  onSubmit,
}: TahfidzStageVerificationModalProps) {
  const [status, setStatus] = useState<TahfidzStageStatus>('menunggu_verifikasi');
  const [completenessOk, setCompletenessOk] = useState(false);
  const [qualityNote, setQualityNote] = useState('');
  const [fluencyNote, setFluencyNote] = useState('');
  const [accuracyNote, setAccuracyNote] = useState('');
  const [tajwidMakhrajNote, setTajwidMakhrajNote] = useState('');
  const [murajaahNote, setMurajaahNote] = useState('');
  const [decisionNotes, setDecisionNotes] = useState('');
  const [verifiedDate, setVerifiedDate] = useState(() => getLocalTodayIso());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (existing) {
      setStatus(existing.status);
      setCompletenessOk(existing.completenessOk);
      setQualityNote(existing.qualityNote || '');
      setFluencyNote(existing.fluencyNote || '');
      setAccuracyNote(existing.accuracyNote || '');
      setTajwidMakhrajNote(existing.tajwidMakhrajNote || '');
      setMurajaahNote(existing.murajaahNote || '');
      setDecisionNotes(existing.decisionNotes || '');
      setVerifiedDate(existing.verifiedDate || getLocalTodayIso());
    } else {
      const complete = Boolean(program && verifiedVerses >= program.totalVerses);
      setStatus(complete ? 'menunggu_verifikasi' : 'sedang_menghafal');
      setCompletenessOk(complete);
      setQualityNote('');
      setFluencyNote('');
      setAccuracyNote('');
      setTajwidMakhrajNote('');
      setMurajaahNote('');
      setDecisionNotes('');
      setVerifiedDate(getLocalTodayIso());
    }
  }, [open, existing, program, verifiedVerses]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!verifiedDate.trim()) {
      setError('Tanggal pemeriksaan wajib diisi.');
      return;
    }
    if (status === 'terverifikasi' && !completenessOk) {
      setError('Centang konfirmasi kelengkapan ayat sebelum mengesahkan penyelesaian juz.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit({
        status,
        completenessOk,
        qualityNote,
        fluencyNote,
        accuracyNote,
        tajwidMakhrajNote,
        murajaahNote,
        decisionNotes,
        verifiedDate,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan verifikasi juz.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={`Verifikasi Penyelesaian ${program?.shortLabel || 'Tahap Juz'}`}
      description={
        student && program
          ? `${student.fullName} · ${classRoom?.name || ''} · Progres ayat unik: ${verifiedVerses}/${program.totalVerses} ayat`
          : undefined
      }
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex items-start gap-2 rounded-xl border border-toska-200 bg-toska-50 px-3 py-2.5 text-xs text-toska-900">
          <ShieldCheck className="h-4 w-4 text-toska-700 shrink-0 mt-0.5" />
          <p>
            Kelanjutan ke tahap juz berikutnya (Juz 30 → Juz 29 → Juz 1) hanya terbuka setelah Guru PAI mengesahkan status <strong>Terverifikasi Selesai</strong> — bukan otomatis dari jumlah ayat.
          </p>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#c44536]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="ver-status" className="block text-xs font-semibold text-slate-700 mb-1">
              Keputusan Status Tahap
            </label>
            <select
              id="ver-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as TahfidzStageStatus)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
            >
              <option value="sedang_menghafal">Sedang Menghafal</option>
              <option value="menunggu_verifikasi">Selesai, Menunggu Verifikasi</option>
              <option value="terverifikasi">Terverifikasi Selesai (Disahkan)</option>
              <option value="perlu_penguatan">Perlu Penguatan</option>
            </select>
          </div>
          <div>
            <label htmlFor="ver-date" className="block text-xs font-semibold text-slate-700 mb-1">
              Tanggal Verifikasi
            </label>
            <input
              id="ver-date"
              type="date"
              value={verifiedDate}
              onChange={(e) => setVerifiedDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-toska-600 focus:outline-none"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={completenessOk}
            onChange={(e) => setCompletenessOk(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-toska-600 focus:ring-toska-500"
          />
          <span>
            <strong>Konfirmasi kelengkapan ayat</strong>
            <span className="block text-[11px] text-slate-500">
              Saya telah memeriksa kelengkapan surah &amp; ayat yang wajib pada {program?.name || 'program ini'}.
            </span>
          </span>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="ver-quality" className="block text-xs font-semibold text-slate-700 mb-1">
              Kualitas Hafalan
            </label>
            <input
              id="ver-quality"
              type="text"
              value={qualityNote}
              onChange={(e) => setQualityNote(e.target.value)}
              placeholder="Contoh: Sangat baik dan stabil"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-toska-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="ver-fluency" className="block text-xs font-semibold text-slate-700 mb-1">
              Kelancaran
            </label>
            <input
              id="ver-fluency"
              type="text"
              value={fluencyNote}
              onChange={(e) => setFluencyNote(e.target.value)}
              placeholder="Contoh: Lancar tanpa banyak jeda"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-toska-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="ver-accuracy" className="block text-xs font-semibold text-slate-700 mb-1">
              Ketepatan Ayat
            </label>
            <input
              id="ver-accuracy"
              type="text"
              value={accuracyNote}
              onChange={(e) => setAccuracyNote(e.target.value)}
              placeholder="Contoh: Tepat urutan ayat & surah"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-toska-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="ver-tajwid" className="block text-xs font-semibold text-slate-700 mb-1">
              Tajwid &amp; Makhraj
            </label>
            <input
              id="ver-tajwid"
              type="text"
              value={tajwidMakhrajNote}
              onChange={(e) => setTajwidMakhrajNote(e.target.value)}
              placeholder="Contoh: Mad dan ghunnah tepat"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-toska-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="ver-murajaah" className="block text-xs font-semibold text-slate-700 mb-1">
            Hasil Pengulangan / Murajaah
          </label>
          <input
            id="ver-murajaah"
            type="text"
            value={murajaahNote}
            onChange={(e) => setMurajaahNote(e.target.value)}
            placeholder="Contoh: Lulus uji sambung ayat acak"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-toska-600 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="ver-decision" className="block text-xs font-semibold text-slate-700 mb-1">
            Catatan Pemeriksaan / Keputusan Guru
          </label>
          <textarea
            id="ver-decision"
            rows={2}
            value={decisionNotes}
            onChange={(e) => setDecisionNotes(e.target.value)}
            placeholder="Tulis catatan apresiasi atau tindak lanjut yang perlu diperkuat..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-toska-600 focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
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
            {saving ? 'Menyimpan...' : 'Simpan Verifikasi'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
