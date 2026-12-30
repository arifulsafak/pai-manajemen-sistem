import { Printer, X } from 'lucide-react';
import {
  DEFAULT_SCHOOL_NAME,
  DEFAULT_SCHOOL_NPSN,
  SCHOOL_LOGO_URL,
} from '../../utils/constants';
import { formatIndonesianDate } from '../../utils/syncLogic';
import { formatWeightSummary, type FinalReportEngineRow, type WeightConfigValues } from '../../utils/finalReportUtils';
import {
  buildStudentSourceTraceability,
  type AnnualStudentRecapRow,
  type FivePillarAnalytics,
  type ReportPeriodScope,
} from '../../utils/gradebookReportUtils';
import type { School } from '../../types';

export type GradebookPrintMode = 'individual' | 'class_semester' | 'annual';

interface GradebookReportPrintViewProps {
  mode: GradebookPrintMode;
  school: School | null;
  academicYearName: string;
  periodScope: ReportPeriodScope;
  classLabel: string;
  teacherFallbackName: string;
  weights: WeightConfigValues;
  configVersion: number;
  analytics: FivePillarAnalytics;
  selectedRow?: FinalReportEngineRow | null;
  semesterRows: FinalReportEngineRow[];
  annualRows: AnnualStudentRecapRow[];
  archiveNumber: string;
  onClose: () => void;
}

function fmtScore(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'BTD';
  return String(Math.round(val * 10) / 10);
}

function statusLabel(status: FinalReportEngineRow['status'] | 'btd'): string {
  switch (status) {
    case 'finalized':
      return 'Final & Terkunci';
    case 'approved':
      return 'Disetujui Guru';
    case 'draft':
      return 'Draf';
    case 'unrecorded':
      return 'Belum Disimpan';
    default:
      return 'BTD';
  }
}

export function GradebookReportPrintView({
  mode,
  school,
  academicYearName,
  periodScope,
  classLabel,
  teacherFallbackName,
  weights,
  configVersion,
  analytics,
  selectedRow,
  semesterRows,
  annualRows,
  archiveNumber,
  onClose,
}: GradebookReportPrintViewProps) {
  const schoolName = school?.name || DEFAULT_SCHOOL_NAME;
  const npsn = school?.npsn || DEFAULT_SCHOOL_NPSN;
  const address =
    school?.address || 'Genteng Wetan, Kec. Genteng, Kab. Banyuwangi, Jawa Timur';
  const headmasterName = school?.headmasterName || '___________________________';
  const headmasterNip = school?.headmasterNip ? `NIP. ${school.headmasterNip}` : 'NIP. -';
  const teacherName = school?.paiTeacherName || teacherFallbackName || 'Guru PAI';
  const teacherNip = school?.paiTeacherNip ? `NIP. ${school.paiTeacherNip}` : 'NIP. -';
  const todayLabel = formatIndonesianDate(new Date());
  const isLandscape = mode !== 'individual';

  const periodTitle =
    periodScope === 'ganjil'
      ? 'Semester Ganjil'
      : periodScope === 'genap'
        ? 'Semester Genap'
        : 'Tahunan (Ganjil & Genap)';

  const trace = selectedRow ? buildStudentSourceTraceability(selectedRow) : null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/65 p-4 print:static print:inset-auto print:overflow-visible print:bg-white print:p-0">
      <div
        className={`mx-auto rounded-2xl border border-slate-200 bg-white shadow-xl print:max-w-none print:rounded-none print:border-0 print:shadow-none ${
          isLandscape ? 'max-w-[1120px]' : 'max-w-[840px]'
        }`}
      >
        {/* Toolbar — hidden on print */}
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div>
            <p className="text-sm font-bold text-slate-900">
              Pratinjau Cetak PDF A4 ({isLandscape ? 'Landscape' : 'Portrait'})
            </p>
            <p className="text-xs text-slate-500">
              Pilih tujuan &ldquo;Save as PDF&rdquo; pada dialog cetak browser. Gunakan skala 100% dan aktifkan grafik latar bila diperlukan.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700"
            >
              <Printer className="h-4 w-4" />
              Cetak / Simpan PDF A4
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau cetak"
              className="rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Body */}
        <article
          className={`print-only-document space-y-5 p-7 text-xs leading-relaxed text-slate-900 sm:p-9 ${
            isLandscape ? 'print-landscape' : ''
          }`}
        >
          {/* Official School Letterhead */}
          <header className="flex items-center gap-4 border-b-2 border-slate-900 pb-3.5 print-avoid-break">
            <img
              src={SCHOOL_LOGO_URL}
              alt={`Logo ${schoolName}`}
              className="h-16 w-16 shrink-0 rounded-full bg-white object-contain"
            />
            <div className="flex-1 pr-12 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-600">
                Pendidikan Agama Islam dan Budi Pekerti
              </p>
              <h1 className="mt-0.5 text-lg font-bold uppercase tracking-tight text-slate-900">
                {schoolName}
              </h1>
              <p className="text-[10px] text-slate-700">
                NPSN: {npsn} • {address}
              </p>
              <p className="mt-0.5 text-[10px] font-medium text-slate-500">
                Nomor Arsip: {archiveNumber}
              </p>
            </div>
          </header>

          {/* Report Title */}
          <div className="text-center print-avoid-break">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
              {mode === 'individual'
                ? 'LAPORAN CAPAIAN HASIL BELAJAR & JEJAK SUMBER NILAI PAI'
                : mode === 'annual'
                  ? 'REKAPITULASI TAHUNAN NILAI PAI INTEGRATED GRADEBOOK'
                  : 'REKAPITULASI KELAS & ANALISIS CAPAIAN PAI INTEGRATED GRADEBOOK'}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Tahun Pelajaran {academicYearName} • {periodTitle} • {classLabel}
            </p>
          </div>

          {/* ================= INDIVIDUAL PORTRAIT REPORT ================= */}
          {mode === 'individual' && selectedRow && trace && (
            <div className="space-y-4">
              {/* Student Identity */}
              <table className="w-full border border-slate-300 text-[11px] print-avoid-break">
                <tbody>
                  <tr className="border-b border-slate-200">
                    <td className="w-36 bg-slate-50 px-3 py-1.5 font-semibold">Nama Peserta Didik</td>
                    <td className="px-3 py-1.5 font-bold">{selectedRow.student.fullName}</td>
                    <td className="w-32 bg-slate-50 px-3 py-1.5 font-semibold">Kelas</td>
                    <td className="w-32 px-3 py-1.5">{selectedRow.className}</td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="bg-slate-50 px-3 py-1.5 font-semibold">NIS / NISN</td>
                    <td className="px-3 py-1.5">
                      {selectedRow.student.nis || '-'} / {selectedRow.student.nisn || '-'}
                    </td>
                    <td className="bg-slate-50 px-3 py-1.5 font-semibold">Status Kunci</td>
                    <td className="px-3 py-1.5 font-semibold">{statusLabel(selectedRow.status)}</td>
                  </tr>
                  <tr>
                    <td className="bg-slate-50 px-3 py-1.5 font-semibold">Konfigurasi Bobot</td>
                    <td className="px-3 py-1.5">{formatWeightSummary(weights)} (v{configVersion})</td>
                    <td className="bg-slate-50 px-3 py-1.5 font-semibold">Kode Verifikasi</td>
                    <td className="px-3 py-1.5 font-mono text-[10px] font-bold">{trace.traceHashCode}</td>
                  </tr>
                </tbody>
              </table>

              {/* Final Score Summary Box */}
              <div className="grid grid-cols-3 gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3 text-center print-avoid-break">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">Nilai Akhir Rapor PAI</p>
                  <p className="mt-0.5 text-2xl font-bold text-slate-900">
                    {fmtScore(selectedRow.calc.finalScore)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">Predikat</p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900">
                    {selectedRow.calc.predicateCode} — {selectedRow.calc.predicateLabel}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">Status KKTP ({weights.kktpThreshold})</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {selectedRow.calc.finalScore === null
                      ? 'Menunggu Data (BTD)'
                      : selectedRow.calc.finalScore >= weights.kktpThreshold
                        ? 'Tercapai'
                        : 'Perlu Penguatan'}
                  </p>
                </div>
              </div>

              {/* 5 Component Source Traceability Table */}
              <div className="print-avoid-break">
                <h3 className="mb-1.5 text-[11px] font-bold uppercase text-slate-800">
                  A. Rincian Komponen &amp; Jejak Sumber Data
                </h3>
                <table className="w-full border-collapse border border-slate-400 text-[10.5px]">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="border border-slate-400 px-2 py-1.5 text-left">Komponen</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-left">Modul Sumber &amp; Bukti</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-center">Skor</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-center">Bobot Awal</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-center">Efektif</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-center">Kontribusi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trace.items.map((item) => (
                      <tr key={item.component}>
                        <td className="border border-slate-400 px-2 py-1.5 font-semibold">
                          {item.label}
                        </td>
                        <td className="border border-slate-400 px-2 py-1.5">
                          <div className="font-medium text-slate-900">
                            {item.sourceModule} ({item.recordCount} bukti)
                          </div>
                          <div className="text-[9.5px] text-slate-600">
                            {item.isExempt
                              ? `Pengecualian disetujui: ${item.exemptionReason}`
                              : item.evidenceSummary}
                          </div>
                        </td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center font-semibold">
                          {item.isExempt ? '—' : fmtScore(item.score)}
                        </td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center">
                          {item.configuredWeight}%
                        </td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center">
                          {item.isExempt ? 'Kecuali' : `${Math.round(item.effectiveWeight * 10) / 10}%`}
                        </td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center font-semibold">
                          {item.isExempt ? '—' : item.contribution !== null ? item.contribution.toFixed(2) : 'BTD'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-1.5 rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-[9.5px] text-slate-700">
                  Rumus: {trace.formulaText}
                </p>
              </div>

              {/* Evidence-based Narrative Description */}
              <div className="print-avoid-break">
                <h3 className="mb-1.5 text-[11px] font-bold uppercase text-slate-800">
                  B. Deskripsi Perkembangan Berbasis Bukti Faktual
                </h3>
                <div className="rounded border border-slate-400 p-3 text-[11px] leading-relaxed text-slate-800">
                  {selectedRow.savedReport?.descriptionApproved || selectedRow.suggestedDescription}
                </div>
                <p className="mt-1 text-[9.5px] text-slate-500">
                  Catatan integritas data: Label &ldquo;BTD&rdquo; berarti Belum Tersedia Data dan tidak pernah dihitung sebagai angka nol.
                  {selectedRow.savedReport?.teacherApprovedByName
                    ? ` Disetujui oleh ${selectedRow.savedReport.teacherApprovedByName} (Revisi #${selectedRow.savedReport.revisionNumber}).`
                    : ' Dokumen ini merupakan pratinjau draf berbasis data faktual tersimpan.'}
                </p>
              </div>
            </div>
          )}

          {/* ================= CLASS / SEMESTER LANDSCAPE REPORT ================= */}
          {mode === 'class_semester' && (
            <div className="space-y-4">
              <div className="grid grid-cols-5 gap-2 text-center print-avoid-break">
                {[
                  { label: 'Rata-rata Akhir', val: fmtScore(analytics.overall.mean) },
                  { label: 'Median', val: fmtScore(analytics.overall.median) },
                  { label: 'Min / Maks', val: `${fmtScore(analytics.overall.min)} / ${fmtScore(analytics.overall.max)}` },
                  { label: 'Ketuntasan KKTP', val: analytics.overall.kktpPassRatePct !== null ? `${analytics.overall.kktpPassRatePct}%` : 'BTD' },
                  { label: 'Status Final', val: `${analytics.completeness.finalizedCount}/${analytics.totalStudents}` },
                ].map((stat) => (
                  <div key={stat.label} className="rounded border border-slate-300 bg-slate-50 p-2">
                    <p className="text-[9.5px] uppercase text-slate-500">{stat.label}</p>
                    <p className="text-sm font-bold text-slate-900">{stat.val}</p>
                  </div>
                ))}
              </div>

              <table className="w-full border-collapse border border-slate-400 text-[10px]">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-400 px-1.5 py-1.5">No</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Nama Peserta Didik</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Kelas</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Akd</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Skp</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Dsp</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Thf</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Pmb</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Akhir</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Pred</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Status</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Kode Jejak</th>
                  </tr>
                </thead>
                <tbody>
                  {semesterRows.map((row, idx) => {
                    const rowTrace = buildStudentSourceTraceability(row);
                    return (
                      <tr key={row.student.id} className="print-avoid-break">
                        <td className="border border-slate-400 px-1.5 py-1 text-center">{idx + 1}</td>
                        <td className="border border-slate-400 px-2 py-1 font-medium">{row.student.fullName}</td>
                        <td className="border border-slate-400 px-1.5 py-1 text-center">{row.className}</td>
                        <td className="border border-slate-400 px-1.5 py-1 text-center">{fmtScore(row.components.academic.score)}</td>
                        <td className="border border-slate-400 px-1.5 py-1 text-center">{fmtScore(row.components.attitude.score)}</td>
                        <td className="border border-slate-400 px-1.5 py-1 text-center">{fmtScore(row.components.discipline.score)}</td>
                        <td className="border border-slate-400 px-1.5 py-1 text-center">{fmtScore(row.components.tahfidz.score)}</td>
                        <td className="border border-slate-400 px-1.5 py-1 text-center">{fmtScore(row.components.habituation.score)}</td>
                        <td className="border border-slate-400 px-1.5 py-1 text-center font-bold">{fmtScore(row.calc.finalScore)}</td>
                        <td className="border border-slate-400 px-1.5 py-1 text-center font-semibold">{row.calc.predicateCode}</td>
                        <td className="border border-slate-400 px-1.5 py-1 text-center">{statusLabel(row.status)}</td>
                        <td className="border border-slate-400 px-1.5 py-1 text-center font-mono text-[9px]">{rowTrace.traceHashCode}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="text-[9.5px] text-slate-500">
                Bobot aktif: {formatWeightSummary(weights)} (v{configVersion}) • KKTP: {weights.kktpThreshold} • BTD = Belum Tersedia Data (tidak dihitung nol).
              </p>
            </div>
          )}

          {/* ================= ANNUAL LANDSCAPE REPORT ================= */}
          {mode === 'annual' && (
            <div className="space-y-4">
              <table className="w-full border-collapse border border-slate-400 text-[10px]">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-400 px-1.5 py-1.5">No</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Nama Peserta Didik</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Kelas</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Ganjil</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Genap</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Rerata Thn</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Pred</th>
                    <th className="border border-slate-400 px-1.5 py-1.5">Tren</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Deskripsi Factual Tahunan</th>
                  </tr>
                </thead>
                <tbody>
                  {annualRows.map((row, idx) => (
                    <tr key={row.student.id} className="print-avoid-break">
                      <td className="border border-slate-400 px-1.5 py-1 text-center">{idx + 1}</td>
                      <td className="border border-slate-400 px-2 py-1 font-medium">{row.student.fullName}</td>
                      <td className="border border-slate-400 px-1.5 py-1 text-center">{row.className}</td>
                      <td className="border border-slate-400 px-1.5 py-1 text-center">{fmtScore(row.ganjilScore)}</td>
                      <td className="border border-slate-400 px-1.5 py-1 text-center">{fmtScore(row.genapScore)}</td>
                      <td className="border border-slate-400 px-1.5 py-1 text-center font-bold">{fmtScore(row.annualAverage)}</td>
                      <td className="border border-slate-400 px-1.5 py-1 text-center font-semibold">{row.annualPredicateCode}</td>
                      <td className="border border-slate-400 px-1.5 py-1 text-center">
                        {row.progressionDelta === null
                          ? '—'
                          : row.progressionDelta > 0
                            ? `+${row.progressionDelta}`
                            : String(row.progressionDelta)}
                      </td>
                      <td className="border border-slate-400 px-2 py-1 text-[9.5px] leading-snug">
                        {row.annualDescription}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Official Signature Footer */}
          <footer className="grid grid-cols-2 gap-8 pt-6 text-center text-[11px] print-avoid-break">
            <div>
              <p>Mengetahui,</p>
              <p className="font-semibold">Kepala {schoolName}</p>
              <div className="h-16" />
              <p className="font-bold underline">{headmasterName}</p>
              <p className="text-[10px] text-slate-600">{headmasterNip}</p>
            </div>
            <div>
              <p>Genteng Wetan, {todayLabel}</p>
              <p className="font-semibold">Guru Pendidikan Agama Islam</p>
              <div className="h-16" />
              <p className="font-bold underline">{teacherName}</p>
              <p className="text-[10px] text-slate-600">{teacherNip}</p>
            </div>
          </footer>
        </article>
      </div>
    </div>
  );
}
