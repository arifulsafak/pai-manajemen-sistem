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
  tahfidzVerifiedVerseCount?: number;
  tahfidzCompletedSurahCount?: number;
  tahfidzDataAvailable?: boolean;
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
    <div className="fixed inset-0 z-50 overflow-y-auto bg-brand-950/60 p-4 print:static print:inset-auto print:bg-white print:p-0">
      <style>{`
        @media print {
          ${pageRule}
          body { background: #ffffff !important; color: #000000 !important; }
          .no-print { display: none !important; }
          .print-sheet { box-shadow: none !important; border: none !important; margin: 0 !important; width: 100% !important; max-width: none !important; padding: 0 !important; }
          .print-block { break-inside: avoid; page-break-inside: avoid; }
          table { page-break-inside: auto; }
          tr { page-break-inside: avoid; page-break-after: auto; }
          thead { display: table-header-group; }
        }
      `}</style>

      {/* Floating toolbar */}
      <div className="no-print sticky top-0 z-10 mx-auto mb-4 flex max-w-4xl items-center justify-between gap-3 rounded-[var(--fig-radius-lg)] border border-line bg-surface px-4 py-3 shadow-[var(--fig-shadow-md)]">
        <div className="min-w-0">
          <p className="truncate font-display text-sm font-bold text-ink">
            {props.mode === 'individual'
              ? `Pratinjau Cetak Rapor Individual (A4 Portrait) — ${props.report.studentName}`
              : `Pratinjau Rekap Rapor Kelas (A4 Landscape) — ${props.classNameLabel}`}
          </p>
          <p className="text-xs text-ink-muted">
            Tekan Cetak / Simpan PDF lalu pilih &quot;Simpan sebagai PDF&quot; pada dialog cetak peramban.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--fig-radius-md)] bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700 transition-colors"
          >
            <Printer className="h-4 w-4" />
            Cetak / Simpan PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau cetak"
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-[var(--fig-radius-md)] border border-line-strong bg-surface text-ink hover:bg-surface-muted transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Print Sheet — crisp contrast for both Color and B&W printing */}
      <div
        className={`print-sheet mx-auto rounded-[var(--fig-radius-lg)] border border-line bg-surface p-8 text-slate-900 shadow-[var(--fig-shadow-sm)] ${
          isLandscape ? 'max-w-[297mm]' : 'max-w-[210mm]'
        }`}
      >
        {/* Kop Sekolah */}
        <header className="border-b-2 border-slate-900 pb-3 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-600">
            Pemerintah Kabupaten Banyuwangi · Dinas Pendidikan
          </p>
          <h1 className="mt-0.5 font-display text-lg font-bold uppercase tracking-wide text-slate-900">
            {schoolName}
          </h1>
          <p className="text-xs text-slate-700">
            NPSN: {schoolNpsn} · {schoolAddress}
          </p>
        </header>

        {props.mode === 'individual' ? (
          <div className="mt-5 space-y-4 text-xs leading-relaxed">
            <div className="text-center">
              <h2 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
                Laporan Hasil Belajar PAI, Mutaba&apos;ah &amp; Tahfidz
              </h2>
              <p className="text-[11px] text-slate-700">
                Tahun Ajaran {academicYearName} · Semester{' '}
                {props.report.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
              </p>
            </div>

            {/* Identitas Peserta Didik */}
            <table className="print-block w-full border border-slate-400 text-xs">
              <tbody>
                <tr className="border-b border-slate-300">
                  <td className="w-1/4 bg-slate-100 px-3 py-1.5 font-semibold">Nama Peserta Didik</td>
                  <td className="w-1/4 px-3 py-1.5 font-bold">{props.report.studentName}</td>
                  <td className="w-1/4 bg-slate-100 px-3 py-1.5 font-semibold">Kelas / Fase</td>
                  <td className="w-1/4 px-3 py-1.5">
                    {props.report.className} / Fase {props.report.phase}
                  </td>
                </tr>
                <tr>
                  <td className="bg-slate-100 px-3 py-1.5 font-semibold">NIS / NISN</td>
                  <td className="px-3 py-1.5 tabular-nums">
                    {props.report.nis || '-'} / {props.report.nisn || '-'}
                  </td>
                  <td className="bg-slate-100 px-3 py-1.5 font-semibold">Status &amp; Versi</td>
                  <td className="px-3 py-1.5">
                    {INTEGRATED_REPORT_STATUS_META[props.report.status].label} · v{props.report.versionNumber}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* BAGIAN A: LAPORAN AKADEMIK PAI */}
            <section className="print-block space-y-2 rounded-lg border border-slate-400 p-3.5">
              <div className="flex items-center justify-between border-b border-slate-300 pb-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                    A. Laporan Akademik Pendidikan Agama Islam
                  </h3>
                  <p className="text-[10px] text-slate-600">
                    Bersumber dari Tujuan Pembelajaran &amp; asesmen sumatif (terpisah dari Mutaba&apos;ah &amp; Tahfidz)
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase text-slate-600">Nilai Akhir</p>
                  <p className="font-mono text-xl font-bold tabular-nums text-slate-900">
                    {props.report.academicFinalScore !== null
                      ? props.report.academicFinalScore
                      : '-'}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-700">
                    {props.report.academicPredicateLabel}
                  </p>
                </div>
              </div>

              <div>
                <p className="font-semibold text-slate-900">Deskripsi Capaian Akademik:</p>
                <p className="mt-1 whitespace-pre-line text-slate-800">
                  {props.report.academicDescriptionFinal || props.report.academicDescriptionDraft || '-'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="rounded border border-slate-300 bg-slate-50 p-2">
                  <p className="text-[10px] font-bold uppercase text-slate-800">
                    TP yang Telah Dikuasai
                  </p>
                  {props.report.academicMasteredTps.length > 0 ? (
                    <ul className="mt-1 list-disc pl-4 space-y-0.5 text-[10.5px] text-slate-800">
                      {props.report.academicMasteredTps.map((tp, i) => (
                        <li key={i}>{tp}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[10.5px] text-slate-600">Belum ada data TP yang tuntas.</p>
                  )}
                </div>
                <div className="rounded border border-slate-300 bg-slate-50 p-2">
                  <p className="text-[10px] font-bold uppercase text-slate-800">
                    TP Memerlukan Penguatan
                  </p>
                  {props.report.academicStrengtheningTps.length > 0 ? (
                    <ul className="mt-1 list-disc pl-4 space-y-0.5 text-[10.5px] text-slate-800">
                      {props.report.academicStrengtheningTps.map((tp, i) => (
                        <li key={i}>{tp}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[10.5px] text-slate-600">
                      Tidak ada TP yang memerlukan penguatan khusus.
                    </p>
                  )}
                </div>
              </div>

              {props.report.academicFollowUp && (
                <p className="pt-1 text-[11px] text-slate-800">
                  <strong>Tindak Lanjut Pembelajaran:</strong> {props.report.academicFollowUp}
                </p>
              )}
            </section>

            {/* BAGIAN B: LAPORAN MUTABA'AH */}
            <section className="print-block space-y-2 rounded-lg border border-slate-400 p-3.5">
              <div className="flex items-center justify-between border-b border-slate-300 pb-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                    B. Laporan Perkembangan Mutaba&apos;ah (Pembiasaan)
                  </h3>
                  <p className="text-[10px] text-slate-600">
                    Disajikan kualitatif &amp; suportif — tidak dikonversi menjadi nilai akademik
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase text-slate-600">Kategori SKL</p>
                  <p className="text-sm font-bold text-slate-900">
                    {props.report.mutabaahSklLabel}
                  </p>
                </div>
              </div>

              {!props.report.mutabaahDataSufficient && props.report.mutabaahDataWarning && (
                <p className="rounded border border-slate-400 bg-slate-50 px-3 py-1.5 text-[10.5px] text-slate-900">
                  Catatan: {props.report.mutabaahDataWarning}
                </p>
              )}

              <div>
                <p className="font-semibold text-slate-900">Ringkasan Perkembangan:</p>
                <p className="mt-1 whitespace-pre-line text-slate-800">
                  {props.report.mutabaahDescriptionFinal || props.report.mutabaahDescriptionDraft || '-'}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-[10px]">
                <div className="rounded border border-slate-300 p-2">
                  <p className="font-bold text-slate-900">Informasi Orang Tua</p>
                  <p className="mt-0.5 text-slate-700">{props.report.mutabaahHomeInfoText || '-'}</p>
                </div>
                <div className="rounded border border-slate-300 p-2">
                  <p className="font-bold text-slate-900">Pengamatan Guru</p>
                  <p className="mt-0.5 text-slate-700">{props.report.mutabaahSchoolObsText || '-'}</p>
                </div>
                <div className="rounded border border-slate-300 p-2">
                  <p className="font-bold text-slate-900">Refleksi Peserta Didik</p>
                  <p className="mt-0.5 text-slate-700">{props.report.mutabaahReflectionText || '-'}</p>
                </div>
              </div>

              <p className="pt-1 text-[11px] text-slate-800">
                <strong>Aspek Terpantau:</strong> {props.report.mutabaahAspectsSummary || '-'}
              </p>
              {props.report.mutabaahStrengtheningAreas && (
                <p className="text-[11px] text-slate-800">
                  <strong>Hal yang Perlu Diperkuat:</strong> {props.report.mutabaahStrengtheningAreas}
                </p>
              )}
              {props.report.mutabaahCoachingRecommendation && (
                <p className="text-[11px] text-slate-800">
                  <strong>Rekomendasi Pembinaan:</strong> {props.report.mutabaahCoachingRecommendation}
                </p>
              )}
            </section>

            {/* BAGIAN C: LAPORAN TAHFIDZ */}
            <section className="print-block space-y-2 rounded-lg border border-slate-400 p-3.5">
              <div className="flex items-center justify-between border-b border-slate-300 pb-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                    C. Laporan Tahfidz (Hafalan Al-Qur&apos;an)
                  </h3>
                  <p className="text-[10px] text-slate-600">
                    Hanya menghitung ayat terverifikasi lulus — terpisah dari nilai akademik PAI
                  </p>
                </div>
                {typeof props.report.tahfidzDataAvailable === 'boolean' && (
                  <div className="text-right">
                    <p className="text-[10px] uppercase text-slate-600">Ayat Terverifikasi</p>
                    <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
                      {props.report.tahfidzVerifiedVerseCount ?? 0} ayat
                    </p>
                  </div>
                )}
              </div>

              {typeof props.report.tahfidzDataAvailable !== 'boolean' ? (
                <p className="text-[11px] italic text-slate-600">
                  Rapor ini diterbitkan sebelum integrasi ringkasan Tahfidz pada arsip rapor. Lihat riwayat Tahfidz pada Portal Keluarga atau arsip sekolah.
                </p>
              ) : (
                <>
                  <table className="w-full border border-slate-300 text-center text-[10.5px]">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="border border-slate-300 px-2 py-1">Ayat Terverifikasi</th>
                        <th className="border border-slate-300 px-2 py-1">Surah Tuntas</th>
                        <th className="border border-slate-300 px-2 py-1">Setoran Baru</th>
                        <th className="border border-slate-300 px-2 py-1">Murajaah</th>
                        <th className="border border-slate-300 px-2 py-1">Perlu Ulang</th>
                        <th className="border border-slate-300 px-2 py-1">Target Semester</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="tabular-nums font-semibold">
                        <td className="border border-slate-300 px-2 py-1">
                          {props.report.tahfidzVerifiedVerseCount ?? 0}
                        </td>
                        <td className="border border-slate-300 px-2 py-1">
                          {props.report.tahfidzCompletedSurahCount ?? 0}
                        </td>
                        <td className="border border-slate-300 px-2 py-1">
                          {props.report.tahfidzNewSetoranCount ?? 0}
                        </td>
                        <td className="border border-slate-300 px-2 py-1">
                          {props.report.tahfidzMurajaahCount ?? 0}
                        </td>
                        <td className="border border-slate-300 px-2 py-1">
                          {props.report.tahfidzRepeatCount ?? 0}
                        </td>
                        <td className="border border-slate-300 px-2 py-1">
                          {(props.report.tahfidzTargetVerseCount ?? 0) > 0
                            ? `${props.report.tahfidzTargetCoveredCount ?? 0}/${props.report.tahfidzTargetVerseCount}`
                            : '-'}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {(props.report.tahfidzCompletedSurahLabels?.length ?? 0) > 0 && (
                    <p className="text-[11px] text-slate-800">
                      <strong>Surah Tuntas Terverifikasi:</strong>{' '}
                      {props.report.tahfidzCompletedSurahLabels!.join(', ')}
                    </p>
                  )}

                  {props.report.tahfidzQualitySummary && (
                    <p className="text-[11px] text-slate-800">
                      <strong>Kualitas Bacaan:</strong> {props.report.tahfidzQualitySummary}
                    </p>
                  )}

                  <p className="whitespace-pre-line text-[11px] text-slate-800">
                    <strong>Catatan Guru:</strong>{' '}
                    {props.report.tahfidzNotesFinal || props.report.tahfidzNotesDraft || '-'}
                  </p>

                  {props.report.tahfidzRecommendation && (
                    <p className="text-[11px] text-slate-800">
                      <strong>Rekomendasi Pendampingan:</strong> {props.report.tahfidzRecommendation}
                    </p>
                  )}
                </>
              )}
            </section>

            {/* Footer Signatures */}
            <div className="print-block grid grid-cols-3 gap-4 pt-4 text-center text-xs">
              <div>
                <p className="text-slate-700">Mengetahui,</p>
                <p className="font-semibold">Kepala Sekolah</p>
                <div className="h-14" />
                <p className="font-bold underline">{headmasterName}</p>
                <p className="text-[10px] text-slate-600">NIP. {headmasterNip}</p>
              </div>
              <div>
                <p className="text-slate-700">Mengetahui,</p>
                <p className="font-semibold">Orang Tua / Wali</p>
                <div className="h-14" />
                <p className="font-bold">_______________________</p>
                <p className="text-[10px] text-slate-600">Tanda tangan</p>
              </div>
              <div>
                <p className="text-slate-700">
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
              <h2 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
                Rekapitulasi Rapor Terpadu PAI (Akademik, Mutaba&apos;ah &amp; Tahfidz Terpisah)
              </h2>
              <p className="text-[11px] text-slate-700">
                Kelas: {props.classNameLabel} · Tahun Ajaran {academicYearName} · Semester{' '}
                {props.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
              </p>
            </div>

            <table className="w-full border-collapse border border-slate-400 text-[10.5px]">
              <thead>
                <tr className="bg-slate-100 text-slate-900">
                  <th className="border border-slate-400 px-1.5 py-2 text-center w-8">No</th>
                  <th className="border border-slate-400 px-2 py-2 text-left">Nama Peserta Didik</th>
                  <th className="border border-slate-400 px-1.5 py-2 text-center w-24">NIS / NISN</th>
                  <th className="border border-slate-400 px-1.5 py-2 text-center w-16">Kelas</th>
                  <th className="border border-slate-400 px-1.5 py-2 text-center w-16">Akademik</th>
                  <th className="border border-slate-400 px-1.5 py-2 text-center w-20">Predikat</th>
                  <th className="border border-slate-400 px-2 py-2 text-center w-32">
                    SKL Mutaba&apos;ah
                  </th>
                  <th className="border border-slate-400 px-2 py-2 text-center w-24">
                    Tahfidz (Terverifikasi)
                  </th>
                  <th className="border border-slate-400 px-1.5 py-2 text-center w-24">Status Data</th>
                  <th className="border border-slate-400 px-1.5 py-2 text-center w-20">Status</th>
                </tr>
              </thead>
              <tbody>
                {props.rows.map((r, idx) => (
                  <tr key={r.studentId}>
                    <td className="border border-slate-300 px-1.5 py-1.5 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-medium">
                      {r.studentName}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5 text-center tabular-nums">
                      {r.nis || '-'} / {r.nisn || '-'}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5 text-center">
                      {r.className}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5 text-center font-mono font-bold tabular-nums">
                      {r.academicFinalScore !== null ? r.academicFinalScore : '-'}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5 text-center">
                      {r.academicPredicateLabel}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {r.mutabaahSklLabel}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">
                      {typeof r.tahfidzDataAvailable === 'boolean'
                        ? r.tahfidzDataAvailable
                          ? `${r.tahfidzVerifiedVerseCount ?? 0} ay · ${r.tahfidzCompletedSurahCount ?? 0} sr`
                          : 'Belum ada'
                        : '-'}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5 text-center">
                      {r.mutabaahDataSufficient ? 'Memadai' : 'Terbatas'}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5 text-center">
                      {INTEGRATED_REPORT_STATUS_META[r.status].shortLabel}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <p className="text-[10px] italic text-slate-600">
              Catatan: Nilai Akademik, Kategori SKL Mutaba&apos;ah, dan Tahfidz ditampilkan dalam kolom terpisah. Mutaba&apos;ah dan Tahfidz tidak dicampur otomatis ke angka rapor akademik.
            </p>

            <div className="print-block flex justify-between px-8 pt-4 text-center text-xs">
              <div>
                <p className="text-slate-700">Mengetahui,</p>
                <p className="font-semibold">Kepala Sekolah</p>
                <div className="h-12" />
                <p className="font-bold underline">{headmasterName}</p>
                <p className="text-[10px] text-slate-600">NIP. {headmasterNip}</p>
              </div>
              <div>
                <p className="text-slate-700">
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
