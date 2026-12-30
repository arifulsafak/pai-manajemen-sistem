import React from 'react';
import { Printer, X } from 'lucide-react';
import {
  DEFAULT_SCHOOL_NAME,
  DEFAULT_SCHOOL_NPSN,
  SCHOOL_LOGO_URL,
  TAHFIDZ_ENTRY_LABELS,
  TAHFIDZ_PREDICATE_LABELS,
  TAHFIDZ_STATUS_LABELS,
} from '../../utils/constants';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type { AcademicYear, School, TahfidzRecord } from '../../types';
import type { StudentTahfidzProgress } from '../../utils/tahfidzUtils';

interface TahfidzStudentReportViewProps {
  open: boolean;
  progress: StudentTahfidzProgress | null;
  records: TahfidzRecord[];
  school: School | null;
  academicYear: AcademicYear;
  onClose: () => void;
}

export function TahfidzStudentReportView({
  open,
  progress,
  records,
  school,
  academicYear,
  onClose,
}: TahfidzStudentReportViewProps) {
  if (!open || !progress) return null;

  const studentRecords = records
    .filter((r) => r.studentId === progress.studentId)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 print:static print:bg-white print:p-0 print:block"
      role="dialog"
      aria-modal="true"
      aria-label="Laporan Progress Tahfidz Siswa"
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-2xl print:max-w-none print:max-h-none print:shadow-none print:rounded-none print:overflow-visible">
        <div className="print:hidden flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Laporan Progress Tahfidz — {progress.studentName}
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
              aria-label="Tutup laporan"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <article className="print-only-document p-8 space-y-6 text-slate-900">
          <header className="flex items-center gap-4 border-b-2 border-slate-900 pb-4">
            <img
              src={SCHOOL_LOGO_URL}
              alt={`Logo ${school?.name || DEFAULT_SCHOOL_NAME}`}
              className="h-14 w-14 shrink-0 rounded-full object-contain bg-white"
            />
            <div className="flex-1 text-center pr-14">
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-600">
                {school?.name || DEFAULT_SCHOOL_NAME} · NPSN {school?.npsn || DEFAULT_SCHOOL_NPSN}
              </p>
              <h1 className="mt-1 text-xl font-bold">
                Laporan Perkembangan Tahfidz Peserta Didik
              </h1>
              <p className="text-xs text-slate-500">
                Tahun Ajaran {academicYear.name}
              </p>
            </div>
          </header>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs rounded-xl border border-slate-200 p-4">
            <div>
              <p className="text-slate-500">Nama Peserta Didik</p>
              <p className="font-bold text-slate-900">{progress.studentName}</p>
            </div>
            <div>
              <p className="text-slate-500">Kelas / NIS</p>
              <p className="font-semibold">
                {progress.className} {progress.nis ? `· ${progress.nis}` : ''}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Ayat Unik Lulus</p>
              <p className="font-mono font-bold tabular-nums text-toska-700">
                {progress.passedVerseCount} ayat
              </p>
            </div>
            <div>
              <p className="text-slate-500">Capaian Target</p>
              <p className="font-mono font-bold tabular-nums">
                {progress.targetVerseCount > 0
                  ? `${progress.targetPct}% (${progress.coveredTargetVerses}/${progress.targetVerseCount})`
                  : 'Belum ada target'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2 text-center text-xs">
            {[
              ['Kelancaran', progress.aspectAverages.fluency],
              ['Ketepatan', progress.aspectAverages.accuracy],
              ['Tajwid', progress.aspectAverages.tajwid],
              ['Makhraj', progress.aspectAverages.makhraj],
              ['Adab', progress.aspectAverages.adab],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-lg border border-slate-200 p-2.5">
                <p className="text-slate-500">{label}</p>
                <p className="mt-0.5 text-base font-bold font-mono tabular-nums">{val}</p>
              </div>
            ))}
          </div>

          <div>
            <h2 className="text-sm font-bold mb-2">Riwayat Setoran &amp; Murajaah</h2>
            {studentRecords.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada setoran tercatat.</p>
            ) : (
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Tanggal</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Jenis</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Surah &amp; Ayat</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">Rata-rata</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Predikat / Status</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {studentRecords.map((r) => (
                    <tr key={r.id} className="print-avoid-break">
                      <td className="border border-slate-300 px-2 py-1.5 whitespace-nowrap tabular-nums">
                        {formatIndonesianDate(r.date)}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 whitespace-nowrap">
                        {TAHFIDZ_ENTRY_LABELS[r.entryType]}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 whitespace-nowrap">
                        {r.surahNumber}. {r.surahName} : {r.startVerse}–{r.endVerse}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono font-semibold tabular-nums">
                        {r.averageScore}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 whitespace-nowrap">
                        {TAHFIDZ_PREDICATE_LABELS[r.predicate]} ({TAHFIDZ_STATUS_LABELS[r.status]})
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">{r.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <footer className="grid grid-cols-2 gap-8 pt-6 text-xs text-center print-avoid-break">
            <div className="space-y-14">
              <p>Orang Tua / Wali</p>
              <p className="font-semibold">_______________________</p>
            </div>
            <div className="space-y-14">
              <p>Guru PAI &amp; Pembina Tahfidz</p>
              <div>
                <p className="font-bold underline">{school?.paiTeacherName || '________________'}</p>
                {school?.paiTeacherNip && (
                  <p className="font-mono text-[11px] text-slate-500">
                    NIP. {school.paiTeacherNip}
                  </p>
                )}
              </div>
            </div>
          </footer>
        </article>
      </div>
    </div>
  );
}
