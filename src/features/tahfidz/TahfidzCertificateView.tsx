import React from 'react';
import { Printer, X } from 'lucide-react';
import {
  DEFAULT_SCHOOL_NAME,
  DEFAULT_SCHOOL_NPSN,
  SCHOOL_LOGO_URL,
  TAHFIDZ_PREDICATE_LABELS,
} from '../../utils/constants';
import { getSurahMeta } from '../../utils/quranSurahs';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type { AcademicYear, School } from '../../types';
import type { StudentTahfidzProgress } from '../../utils/tahfidzUtils';

interface TahfidzCertificateViewProps {
  open: boolean;
  progress: StudentTahfidzProgress | null;
  school: School | null;
  academicYear: AcademicYear;
  onClose: () => void;
}

function getOverallPredicate(avg: number) {
  if (avg >= 90) return TAHFIDZ_PREDICATE_LABELS.mumtaz;
  if (avg >= 82) return TAHFIDZ_PREDICATE_LABELS.jayyid_jiddan;
  if (avg >= 75) return TAHFIDZ_PREDICATE_LABELS.jayyid;
  if (avg >= 65) return TAHFIDZ_PREDICATE_LABELS.maqbul;
  return TAHFIDZ_PREDICATE_LABELS.perlu_bimbingan;
}

export function TahfidzCertificateView({
  open,
  progress,
  school,
  academicYear,
  onClose,
}: TahfidzCertificateViewProps) {
  if (!open || !progress) return null;

  const surahNames = progress.surahsTouched
    .map((num) => {
      const m = getSurahMeta(num);
      return m ? `${m.surahNumber}. ${m.nameLatin}` : `Surah ${num}`;
    })
    .join(', ');

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 print:static print:bg-white print:p-0 print:block"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Sertifikat Tahfidz"
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-2xl print:max-w-none print:max-h-none print:shadow-none print:rounded-none print:overflow-visible">
        <div className="print:hidden flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Pratinjau Sertifikat Tahfidz
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700"
            >
              <Printer className="h-4 w-4" />
              Cetak / Simpan PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup sertifikat"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <article className="print-only-document p-8 sm:p-12">
          <div className="border-4 border-double border-toska-800 p-8 sm:p-10 text-center space-y-6 bg-white">
            <div className="space-y-2">
              <img
                src={SCHOOL_LOGO_URL}
                alt={`Logo ${school?.name || DEFAULT_SCHOOL_NAME}`}
                className="mx-auto h-16 w-16 rounded-full object-contain bg-white"
              />
              <p className="text-xs font-semibold tracking-[0.2em] uppercase text-toska-700">
                {school?.name || DEFAULT_SCHOOL_NAME} · NPSN {school?.npsn || DEFAULT_SCHOOL_NPSN}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-toska-900">
                Sertifikat Capaian Tahfidz
              </h1>
              <p className="text-xs text-slate-500">
                Tahun Ajaran {academicYear.name} · Program Pendidikan Agama Islam dan Budi Pekerti
              </p>
            </div>

            <div className="py-2 space-y-2">
              <p className="text-sm text-slate-600">Diberikan dengan penuh penghargaan kepada:</p>
              <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 border-b-2 border-slate-200 inline-block px-6 pb-1">
                {progress.studentName}
              </p>
              <p className="text-sm text-slate-600">
                {progress.className} {progress.nis ? `· NIS ${progress.nis}` : ''}
              </p>
            </div>

            <div className="mx-auto max-w-xl rounded-xl border border-toska-200 bg-toska-50/50 p-5 text-sm text-slate-700 space-y-2">
              <p>
                Telah menunjukkan capaian hafalan Al-Qur&apos;an sebanyak{' '}
                <strong className="font-mono text-toska-900">
                  {progress.passedVerseCount} ayat unik
                </strong>{' '}
                melalui{' '}
                <strong className="font-mono text-toska-900">
                  {progress.setoranCount} setoran baru
                </strong>{' '}
                dan{' '}
                <strong className="font-mono text-toska-900">
                  {progress.murajaahCount} murajaah
                </strong>
                .
              </p>
              {surahNames && (
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Surah yang telah disetorkan lulus:</span>{' '}
                  {surahNames}
                </p>
              )}
              <p className="pt-1 text-sm font-semibold text-toska-900 tabular-nums">
                Nilai Rata-rata: <span className="font-mono">{progress.averageScore}</span> · Predikat:{' '}
                {getOverallPredicate(progress.averageScore)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 pt-8 text-xs text-slate-700">
              <div className="space-y-16">
                <p>
                  Mengetahui,
                  <br />
                  Kepala Sekolah
                </p>
                <div>
                  <p className="font-bold underline">{school?.headmasterName || '________________'}</p>
                  {school?.headmasterNip && (
                    <p className="font-mono text-[11px] text-slate-500">
                      NIP. {school.headmasterNip}
                    </p>
                  )}
                </div>
              </div>
              <div className="space-y-16">
                <p>
                  Genteng Wetan, {formatIndonesianDate(today)}
                  <br />
                  Guru PAI &amp; Pembina Tahfidz
                </p>
                <div>
                  <p className="font-bold underline">{school?.paiTeacherName || '________________'}</p>
                  {school?.paiTeacherNip && (
                    <p className="font-mono text-[11px] text-slate-500">
                      NIP. {school.paiTeacherNip}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
