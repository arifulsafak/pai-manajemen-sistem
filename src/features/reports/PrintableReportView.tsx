import React from 'react';
import { Printer, X } from 'lucide-react';
import {
  DEFAULT_SCHOOL_NAME,
  DEFAULT_SCHOOL_NPSN,
  DOCUMENT_CATEGORY_LABELS,
  SCHOOL_LOGO_URL,
  SCORE_STATUS_LABELS,
} from '../../utils/constants';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type {
  AcademicYear,
  AdminChecklistItem,
  DocumentArchive,
  School,
  TeachingJournal,
} from '../../types';
import type { ClassRecapRow } from '../../utils/assessmentUtils';
import type { StudentTahfidzProgress } from '../../utils/tahfidzUtils';

export type PrintableReportType =
  | 'akademik'
  | 'jurnal'
  | 'nilai'
  | 'tahfidz'
  | 'administrasi';

interface PrintableReportViewProps {
  reportType: PrintableReportType;
  school: School | null;
  academicYear: AcademicYear | null;
  semesterLabel: string;
  classLabel: string;
  checklist: AdminChecklistItem[];
  journals: TeachingJournal[];
  journalTotals: {
    sessions: number;
    totalJp: number;
    hadir: number;
    sakit: number;
    izin: number;
    alpha: number;
    attendanceRate: number;
  };
  classRecap: ClassRecapRow[];
  tahfidzProgress: StudentTahfidzProgress[];
  documents: DocumentArchive[];
  onClose: () => void;
}

const REPORT_TITLES: Record<PrintableReportType, string> = {
  akademik: 'LAPORAN AKADEMIK PAI TERPADU',
  jurnal: 'LAPORAN JURNAL MENGAJAR & PRESENSI',
  nilai: 'REKAPITULASI NILAI ASESMEN PAI',
  tahfidz: 'LAPORAN PROGRESS TAHFIDZ AL-QUR’AN',
  administrasi: 'LAPORAN KELENGKAPAN ADMINISTRASI & ARSIP GURU',
};

export function PrintableReportView({
  reportType,
  school,
  academicYear,
  semesterLabel,
  classLabel,
  checklist,
  journals,
  journalTotals,
  classRecap,
  tahfidzProgress,
  documents,
  onClose,
}: PrintableReportViewProps) {
  const schoolName = school?.name || DEFAULT_SCHOOL_NAME;
  const npsn = school?.npsn || DEFAULT_SCHOOL_NPSN;
  const todayLabel = formatIndonesianDate(new Date());

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 overflow-y-auto p-4 print:static print:inset-auto print:bg-white print:p-0 print:overflow-visible">
      <div className="mx-auto max-w-[900px] rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden print:rounded-none print:shadow-none print:border-0 print:max-w-none">
        {/* Toolbar (hidden when printing) */}
        <div className="print:hidden flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Pratinjau Cetak / Simpan PDF A4
            </p>
            <p className="text-xs text-slate-500">
              Pilih tujuan &ldquo;Save as PDF&rdquo; pada dialog cetak browser untuk menyimpan dokumen PDF A4.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700"
            >
              <Printer className="h-4 w-4" />
              Cetak / PDF A4
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau cetak"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 document */}
        <div className="print-only-document p-8 sm:p-10 text-slate-900 text-xs leading-relaxed space-y-6">
          {/* Official letterhead */}
          <div className="flex items-center gap-4 border-b-2 border-slate-900 pb-4">
            <img
              src={SCHOOL_LOGO_URL}
              alt={`Logo ${schoolName}`}
              className="h-14 w-14 shrink-0 rounded-full object-contain bg-white"
            />
            <div className="flex-1 text-center pr-14">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-600">
                Pendidikan Agama Islam dan Budi Pekerti
              </p>
              <h1 className="mt-1 text-lg font-bold tracking-tight uppercase">
                {schoolName}
              </h1>
              <p className="text-[11px] text-slate-600">
                NPSN {npsn} {school?.address ? `· ${school.address}` : ''}
              </p>
            </div>
          </div>

          <div className="text-center space-y-1">
            <h2 className="text-sm font-bold uppercase underline underline-offset-4">
              {REPORT_TITLES[reportType]}
            </h2>
            <p className="text-[11px] text-slate-600">
              Tahun Ajaran {academicYear?.name || '—'} · Semester {semesterLabel} · {classLabel}
            </p>
          </div>

          {/* Section: Akademik & Administrasi Checklist */}
          {(reportType === 'akademik' || reportType === 'administrasi') && (
            <section className="space-y-2 print-avoid-break">
              <h3 className="text-xs font-bold uppercase text-slate-800">
                Kelengkapan Administrasi Pembelajaran
              </h3>
              <table className="w-full border-collapse border border-slate-400 text-[11px]">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-400 px-2 py-1.5 w-8 text-center">No</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Komponen</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Keterangan</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-24 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {checklist.map((item, idx) => (
                    <tr key={item.id}>
                      <td className="border border-slate-400 px-2 py-1 text-center tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-400 px-2 py-1 font-medium">
                        {item.label}
                      </td>
                      <td className="border border-slate-400 px-2 py-1">{item.description}</td>
                      <td className="border border-slate-400 px-2 py-1 text-center font-semibold">
                        {item.completed ? 'Lengkap' : 'Belum'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* Section: Journals */}
          {(reportType === 'akademik' || reportType === 'jurnal') && (
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase text-slate-800">
                  Rekap Jurnal Mengajar & Presensi
                </h3>
                <p className="text-[11px] text-slate-600 tabular-nums">
                  {journalTotals.sessions} sesi · {journalTotals.totalJp} JP · Kehadiran {journalTotals.attendanceRate}%
                </p>
              </div>
              {journals.length === 0 ? (
                <p className="italic text-slate-500">Belum ada jurnal mengajar pada filter ini.</p>
              ) : (
                <table className="w-full border-collapse border border-slate-400 text-[10px]">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="border border-slate-400 px-2 py-1 w-7 text-center">No</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">Tanggal</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">Kelas</th>
                      <th className="border border-slate-400 px-2 py-1 w-10 text-center">JP</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">Materi</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">Metode</th>
                      <th className="border border-slate-400 px-2 py-1 text-center">H/S/I/A</th>
                    </tr>
                  </thead>
                  <tbody>
                    {journals.map((j, idx) => (
                      <tr key={j.id}>
                        <td className="border border-slate-400 px-2 py-1 text-center tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 whitespace-nowrap tabular-nums">
                          {j.date}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 whitespace-nowrap">
                          {j.className}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 text-center tabular-nums">
                          {j.jpCount}
                        </td>
                        <td className="border border-slate-400 px-2 py-1">{j.materialTitle}</td>
                        <td className="border border-slate-400 px-2 py-1">{j.method}</td>
                        <td className="border border-slate-400 px-2 py-1 text-center tabular-nums whitespace-nowrap">
                          {j.attendanceSummary.hadir}/{j.attendanceSummary.sakit}/
                          {j.attendanceSummary.izin}/{j.attendanceSummary.alpha}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {/* Section: Grade Recap */}
          {(reportType === 'akademik' || reportType === 'nilai') && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase text-slate-800">
                Rekapitulasi Nilai Peserta Didik
              </h3>
              {classRecap.length === 0 ? (
                <p className="italic text-slate-500">Belum ada data nilai pada filter ini.</p>
              ) : (
                <table className="w-full border-collapse border border-slate-400 text-[10px]">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="border border-slate-400 px-2 py-1 w-7 text-center">No</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">Nama Peserta Didik</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">NIS</th>
                      <th className="border border-slate-400 px-2 py-1 text-center">Asesmen</th>
                      <th className="border border-slate-400 px-2 py-1 text-center">Rata-rata</th>
                      <th className="border border-slate-400 px-2 py-1 text-center">Remedial</th>
                      <th className="border border-slate-400 px-2 py-1 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classRecap.map((r, idx) => (
                      <tr key={r.studentId}>
                        <td className="border border-slate-400 px-2 py-1 text-center tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 font-medium">
                          {r.studentName}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 tabular-nums">
                          {r.nis || '—'}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 text-center tabular-nums">
                          {r.completedCount}/{r.completedCount + r.missingCount}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 text-center font-semibold tabular-nums">
                          {r.completedCount > 0 ? r.weightedAverage : '—'}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 text-center tabular-nums">
                          {r.remedialCount}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 text-center">
                          {r.overallStatus === 'belum_dinilai'
                            ? 'Belum Dinilai'
                            : SCORE_STATUS_LABELS[r.overallStatus]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {/* Section: Tahfidz Progress */}
          {(reportType === 'akademik' || reportType === 'tahfidz') && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase text-slate-800">
                Rekap Progress Tahfidz Digital
              </h3>
              {tahfidzProgress.length === 0 ? (
                <p className="italic text-slate-500">Belum ada data setoran tahfidz pada filter ini.</p>
              ) : (
                <table className="w-full border-collapse border border-slate-400 text-[10px]">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="border border-slate-400 px-2 py-1 w-7 text-center">No</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">Nama Peserta Didik</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">Kelas</th>
                      <th className="border border-slate-400 px-2 py-1 text-center">Ayat Lulus (Unik)</th>
                      <th className="border border-slate-400 px-2 py-1 text-center">Target (%)</th>
                      <th className="border border-slate-400 px-2 py-1 text-center">Setoran/Murajaah</th>
                      <th className="border border-slate-400 px-2 py-1 text-center">Skor 5 Aspek</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tahfidzProgress.map((p, idx) => (
                      <tr key={p.studentId}>
                        <td className="border border-slate-400 px-2 py-1 text-center tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 font-medium">
                          {p.studentName}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 whitespace-nowrap">
                          {p.className}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 text-center tabular-nums">
                          {p.passedVerseCount}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 text-center tabular-nums">
                          {p.targetVerseCount > 0 ? `${p.targetPct}%` : '—'}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 text-center tabular-nums">
                          {p.setoranCount} / {p.murajaahCount}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 text-center font-semibold tabular-nums">
                          {p.averageScore > 0 ? p.averageScore : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {/* Section: Document Archive list */}
          {reportType === 'administrasi' && (
            <section className="space-y-2 print-avoid-break">
              <h3 className="text-xs font-bold uppercase text-slate-800">
                Daftar Arsip Dokumen Guru PAI
              </h3>
              {documents.length === 0 ? (
                <p className="italic text-slate-500">Belum ada arsip dokumen yang terdaftar.</p>
              ) : (
                <table className="w-full border-collapse border border-slate-400 text-[10px]">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="border border-slate-400 px-2 py-1 w-7 text-center">No</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">Judul Dokumen</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">Kategori</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">Nomor</th>
                      <th className="border border-slate-400 px-2 py-1 text-center">Format</th>
                      <th className="border border-slate-400 px-2 py-1 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.map((d, idx) => (
                      <tr key={d.id}>
                        <td className="border border-slate-400 px-2 py-1 text-center tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 font-medium">{d.title}</td>
                        <td className="border border-slate-400 px-2 py-1">
                          {DOCUMENT_CATEGORY_LABELS[d.category]}
                        </td>
                        <td className="border border-slate-400 px-2 py-1">
                          {d.documentNumber || '—'}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 text-center">
                          {d.fileFormat || '—'}
                        </td>
                        <td className="border border-slate-400 px-2 py-1 text-center capitalize">
                          {d.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {/* Official Signature Block */}
          <div className="pt-6 grid grid-cols-2 gap-8 print-avoid-break text-[11px]">
            <div className="text-center">
              <p>Mengetahui,</p>
              <p className="font-semibold">Kepala {schoolName}</p>
              <div className="h-16" />
              <p className="font-bold underline">{school?.headmasterName || '______________________'}</p>
              <p className="text-slate-600 tabular-nums">
                NIP. {school?.headmasterNip || '—'}
              </p>
            </div>
            <div className="text-center">
              <p>Genteng Wetan, {todayLabel}</p>
              <p className="font-semibold">Guru Pendidikan Agama Islam</p>
              <div className="h-16" />
              <p className="font-bold underline">{school?.paiTeacherName || '______________________'}</p>
              <p className="text-slate-600 tabular-nums">
                NIP. {school?.paiTeacherNip || '—'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
