import { Printer, X } from 'lucide-react';
import {
  DEFAULT_SCHOOL_NAME,
  DEFAULT_SCHOOL_NPSN,
} from '../../utils/constants';
import { INTEGRATED_REPORT_STATUS_META } from '../../utils/integratedReportUtils';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type { IntegratedReport, School, SemesterType } from '../../types';

export interface IntegratedReportPrintRow {
  studentId: string;
  studentName: string;
  nis: string;
  nisn: string;
  className: string;
  grade: number;
  phase: string;
  academicFinalScore: number | null;
  academicPredicateLabel: string;
  mutabaahSklLabel: string;
  mutabaahDataSufficient: boolean;
  status: IntegratedReport['status'] | 'belum_dibuat';
  publishedAtIso: string;
}

interface IndividualPrintProps {
  mode: 'individual';
  school?: School | null;
  academicYearName: string;
  report: IntegratedReport;
  onClose: () => void;
}

interface ClassRecapPrintProps {
  mode: 'class_recap';
  school?: School | null;
  academicYearName: string;
  semester: SemesterType;
  classNameLabel: string;
  rows: IntegratedReportPrintRow[];
  onClose: () => void;
}

export function IntegratedReportPrintView(
  props: IndividualPrintProps | ClassRecapPrintProps
) {
  const { school, academicYearName, onClose } = props;
  const schoolName = school?.name || DEFAULT_SCHOOL_NAME;
  const schoolNpsn = school?.npsn || DEFAULT_SCHOOL_NPSN;
  const schoolAddress = school?.address || 'Genteng Wetan, Genteng, Banyuwangi';
  const headmasterName = school?.headmasterName || '_______________________';
  const headmasterNip = school?.headmasterNip || '-';
  const teacherName = school?.paiTeacherName || '_______________________';
  const teacherNip = school?.paiTeacherNip || '-';

  const isLandscape = props.mode === 'class_recap';
  const pageRule = isLandscape
    ? '@page { size: A4 landscape; margin: 12mm; }'
    : '@page { size: A4 portrait; margin: 14mm; }';

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 p-4 print:static print:inset-auto print:bg-white print:p-0">
      <style>{`
        @media print {
          ${pageRule}
          body { background: #ffffff !important; }
          .no-print { display: none !important; }
          .print-sheet { box-shadow: none !important; border: none !important; margin: 0 !important; width: 100% !important; max-width: none !important; }
          table { page-break-inside: auto; }
          tr { page-break-inside: avoid; page-break-after: auto; }
          thead { display: table-header-group; }
        }
      `}</style>

      {/* Floating toolbar */}
      <div className="no-print sticky top-0 z-10 mx-auto mb-4 flex max-w-4xl items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div>
          <p className="text-sm font-bold text-slate-900">
            {props.mode === 'individual'
              ? `Pratinjau Cetak Rapor Individual (A4 Portrait) — ${props.report.studentName}`
              : `Pratinjau Rekap Rapor Kelas (A4 Landscape) — ${props.classNameLabel}`}
          </p>
          <p className="text-xs text-slate-500">
            Gunakan tombol Cetak lalu pilih &quot;Simpan sebagai PDF&quot; untuk mengunduh berkas tanpa biaya server.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700"
          >
            <Printer className="h-4 w-4" />
            Cetak / Simpan PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau cetak"
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Print Sheet */}
      <div
        className={`print-sheet mx-auto bg-white text-slate-900 border border-slate-200 rounded-xl shadow-sm p-8 ${
          isLandscape ? 'max-w-[297mm]' : 'max-w-[210mm]'
        }`}
      >
        {/* Kop Sekolah */}
        <header className="border-b-2 border-slate-900 pb-3 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-600">
            Pemerintah Kabupaten Banyuwangi · Dinas Pendidikan
          </p>
          <h1 className="mt-0.5 text-lg font-bold uppercase tracking-wide text-slate-900">
            {schoolName}
          </h1>
          <p className="text-xs text-slate-600">
            NPSN: {schoolNpsn} · {schoolAddress}
          </p>
        </header>

        {props.mode === 'individual' ? (
          <div className="mt-5 space-y-5 text-xs leading-relaxed">
            <div className="text-center">
              <h2 className="text-sm font-bold uppercase tracking-wide">
                Laporan Hasil Belajar &amp; Perkembangan Mutaba&apos;ah PAI
              </h2>
              <p className="text-[11px] text-slate-600">
                Tahun Ajaran {academicYearName} · Semester{' '}
                {props.report.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
              </p>
            </div>

            {/* Identitas Peserta Didik */}
            <table className="w-full border border-slate-300 text-xs">
              <tbody>
                <tr className="border-b border-slate-200">
                  <td className="w-1/4 bg-slate-50 px-3 py-1.5 font-semibold">Nama Peserta Didik</td>
                  <td className="w-1/4 px-3 py-1.5 font-bold">{props.report.studentName}</td>
                  <td className="w-1/4 bg-slate-50 px-3 py-1.5 font-semibold">Kelas / Fase</td>
                  <td className="w-1/4 px-3 py-1.5">
                    {props.report.className} / Fase {props.report.phase}
                  </td>
                </tr>
                <tr>
                  <td className="bg-slate-50 px-3 py-1.5 font-semibold">NIS / NISN</td>
                  <td className="px-3 py-1.5">
                    {props.report.nis || '-'} / {props.report.nisn || '-'}
                  </td>
                  <td className="bg-slate-50 px-3 py-1.5 font-semibold">Status &amp; Versi</td>
                  <td className="px-3 py-1.5">
                    {INTEGRATED_REPORT_STATUS_META[props.report.status].label} · v{props.report.versionNumber}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* BAGIAN A: LAPORAN AKADEMIK PAI */}
            <section className="space-y-2 border border-slate-300 rounded-lg p-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                    A. Laporan Akademik Pendidikan Agama Islam
                  </h3>
                  <p className="text-[10px] text-slate-500">
                    Bersumber dari Tujuan Pembelajaran &amp; asesmen sumatif (terpisah dari Mutaba&apos;ah)
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase text-slate-500">Nilai Akhir</p>
                  <p className="text-xl font-bold text-slate-900">
                    {props.report.academicFinalScore !== null
                      ? props.report.academicFinalScore
                      : '-'}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-600">
                    {props.report.academicPredicateLabel}
                  </p>
                </div>
              </div>

              <div>
                <p className="font-semibold text-slate-800">Deskripsi Capaian Akademik:</p>
                <p className="mt-1 whitespace-pre-line text-slate-700">
                  {props.report.academicDescriptionFinal || props.report.academicDescriptionDraft || '-'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                  <p className="text-[10px] font-bold uppercase text-slate-700">
                    TP yang Telah Dikuasai
                  </p>
                  {props.report.academicMasteredTps.length > 0 ? (
                    <ul className="mt-1 list-disc pl-4 space-y-0.5 text-[11px] text-slate-700">
                      {props.report.academicMasteredTps.map((tp, i) => (
                        <li key={i}>{tp}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">Belum ada data TP yang tuntas.</p>
                  )}
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                  <p className="text-[10px] font-bold uppercase text-slate-700">
                    TP Memerlukan Penguatan
                  </p>
                  {props.report.academicStrengtheningTps.length > 0 ? (
                    <ul className="mt-1 list-disc pl-4 space-y-0.5 text-[11px] text-slate-700">
                      {props.report.academicStrengtheningTps.map((tp, i) => (
                        <li key={i}>{tp}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Tidak ada TP yang memerlukan penguatan khusus.
                    </p>
                  )}
                </div>
              </div>

              {props.report.academicFollowUp && (
                <p className="text-[11px] text-slate-700 pt-1">
                  <strong>Tindak Lanjut Pembelajaran:</strong> {props.report.academicFollowUp}
                </p>
              )}
            </section>

            {/* BAGIAN B: LAPORAN MUTABA'AH */}
            <section className="space-y-2 border border-slate-300 rounded-lg p-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                    B. Laporan Perkembangan Mutaba&apos;ah (Pembiasaan)
                  </h3>
                  <p className="text-[10px] text-slate-500">
                    Disajikan kualitatif &amp; suportif — tidak dikonversi menjadi nilai akademik
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase text-slate-500">Kategori SKL</p>
                  <p className="text-sm font-bold text-slate-900">
                    {props.report.mutabaahSklLabel}
                  </p>
                </div>
              </div>

              {!props.report.mutabaahDataSufficient && props.report.mutabaahDataWarning && (
                <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
                  {props.report.mutabaahDataWarning}
                </p>
              )}

              <div>
                <p className="font-semibold text-slate-800">Ringkasan Perkembangan:</p>
                <p className="mt-1 whitespace-pre-line text-slate-700">
                  {props.report.mutabaahDescriptionFinal || props.report.mutabaahDescriptionDraft || '-'}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-[10px]">
                <div className="rounded border border-slate-200 p-2">
                  <p className="font-bold text-slate-800">Informasi Orang Tua</p>
                  <p className="mt-0.5 text-slate-600">{props.report.mutabaahHomeInfoText || '-'}</p>
                </div>
                <div className="rounded border border-slate-200 p-2">
                  <p className="font-bold text-slate-800">Pengamatan Guru</p>
                  <p className="mt-0.5 text-slate-600">{props.report.mutabaahSchoolObsText || '-'}</p>
                </div>
                <div className="rounded border border-slate-200 p-2">
                  <p className="font-bold text-slate-800">Refleksi Peserta Didik</p>
                  <p className="mt-0.5 text-slate-600">{props.report.mutabaahReflectionText || '-'}</p>
                </div>
              </div>

              <p className="text-[11px] text-slate-700 pt-1">
                <strong>Aspek Terpantau:</strong> {props.report.mutabaahAspectsSummary || '-'}
              </p>
              {props.report.mutabaahStrengtheningAreas && (
                <p className="text-[11px] text-slate-700">
                  <strong>Hal yang Perlu Diperkuat:</strong> {props.report.mutabaahStrengtheningAreas}
                </p>
              )}
              {props.report.mutabaahCoachingRecommendation && (
                <p className="text-[11px] text-slate-700">
                  <strong>Rekomendasi Pembinaan:</strong> {props.report.mutabaahCoachingRecommendation}
                </p>
              )}
            </section>

            {/* Footer Signatures */}
            <div className="pt-4 grid grid-cols-3 gap-4 text-center text-xs">
              <div>
                <p className="text-slate-600">Mengetahui,</p>
                <p className="font-semibold">Kepala Sekolah</p>
                <div className="h-14" />
                <p className="font-bold underline">{headmasterName}</p>
                <p className="text-[10px] text-slate-600">NIP. {headmasterNip}</p>
              </div>
              <div>
                <p className="text-slate-600">Mengetahui,</p>
                <p className="font-semibold">Orang Tua / Wali</p>
                <div className="h-14" />
                <p className="font-bold">_______________________</p>
                <p className="text-[10px] text-slate-600">Tanda tangan</p>
              </div>
              <div>
                <p className="text-slate-600">
                  Banyuwangi,{' '}
                  {props.report.publishedAtIso
                    ? formatIndonesianDate(props.report.publishedAtIso.slice(0, 10))
                    : formatIndonesianDate(new Date().toISOString().slice(0, 10))}
                </p>
                <p className="font-semibold">Guru Pendidikan Agama Islam</p>
                <div className="h-14" />
                <p className="font-bold underline">{teacherName}</p>
                <p className="text-[10px] text-slate-600">NIP. {teacherNip}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4 text-xs">
            <div className="text-center">
              <h2 className="text-sm font-bold uppercase tracking-wide">
                Rekapitulasi Rapor Terpadu PAI (Akademik &amp; Mutaba&apos;ah Terpisah)
              </h2>
              <p className="text-[11px] text-slate-600">
                Kelas: {props.classNameLabel} · Tahun Ajaran {academicYearName} · Semester{' '}
                {props.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
              </p>
            </div>

            <table className="w-full border-collapse border border-slate-400 text-[11px]">
              <thead>
                <tr className="bg-slate-100 text-slate-900">
                  <th className="border border-slate-400 px-2 py-2 text-center w-8">No</th>
                  <th className="border border-slate-400 px-2 py-2 text-left">Nama Peserta Didik</th>
                  <th className="border border-slate-400 px-2 py-2 text-center w-24">NIS / NISN</th>
                  <th className="border border-slate-400 px-2 py-2 text-center w-20">Kelas</th>
                  <th className="border border-slate-400 px-2 py-2 text-center w-24">Nilai Akademik</th>
                  <th className="border border-slate-400 px-2 py-2 text-center w-24">Predikat</th>
                  <th className="border border-slate-400 px-2 py-2 text-center w-36">
                    Kategori SKL Mutaba&apos;ah
                  </th>
                  <th className="border border-slate-400 px-2 py-2 text-center w-24">Status Data</th>
                  <th className="border border-slate-400 px-2 py-2 text-center w-28">Status Rapor</th>
                </tr>
              </thead>
              <tbody>
                {props.rows.map((r, idx) => (
                  <tr key={r.studentId}>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{idx + 1}</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-medium">{r.studentName}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {r.nis || '-'} / {r.nisn || '-'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{r.className}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">
                      {r.academicFinalScore !== null ? r.academicFinalScore : '-'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {r.academicPredicateLabel}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {r.mutabaahSklLabel}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {r.mutabaahDataSufficient ? 'Memadai' : 'Perlu Pengamatan'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {INTEGRATED_REPORT_STATUS_META[r.status].shortLabel}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <p className="text-[10px] text-slate-600 italic">
              Catatan: Nilai Akademik dan Kategori SKL Mutaba&apos;ah ditampilkan dalam kolom terpisah. Mutaba&apos;ah tidak dikonversi menjadi angka rapor akademik.
            </p>

            <div className="pt-4 flex justify-between px-8 text-center text-xs">
              <div>
                <p className="text-slate-600">Mengetahui,</p>
                <p className="font-semibold">Kepala Sekolah</p>
                <div className="h-12" />
                <p className="font-bold underline">{headmasterName}</p>
                <p className="text-[10px] text-slate-600">NIP. {headmasterNip}</p>
              </div>
              <div>
                <p className="text-slate-600">
                  Banyuwangi, {formatIndonesianDate(new Date().toISOString().slice(0, 10))}
                </p>
                <p className="font-semibold">Guru Pendidikan Agama Islam</p>
                <div className="h-12" />
                <p className="font-bold underline">{teacherName}</p>
                <p className="text-[10px] text-slate-600">NIP. {teacherNip}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
