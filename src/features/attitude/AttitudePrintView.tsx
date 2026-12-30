import { Printer, X } from 'lucide-react';
import {
  DEFAULT_SCHOOL_NAME,
  DEFAULT_SCHOOL_NPSN,
  SCHOOL_LOGO_URL,
} from '../../utils/constants';
import {
  ATTITUDE_ASPECT_MAP,
  ATTITUDE_CATEGORY_LABELS,
  ATTITUDE_CATEGORY_SHORT,
  SOCIAL_ASPECTS,
  SPIRITUAL_ASPECTS,
} from '../../utils/attitudeConstants';
import {
  formatAttitudeScoreId,
  type StudentAttitudeRecapRow,
} from '../../utils/attitudeUtils';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type {
  AcademicYear,
  AttitudeDescription,
  AttitudeObservation,
  AttitudePeriodScope,
  School,
} from '../../types';

interface AttitudePrintViewProps {
  open: boolean;
  mode: 'class' | 'student';
  school: School | null;
  academicYear: AcademicYear;
  teacherName: string;
  teacherNip?: string;
  className: string;
  period: AttitudePeriodScope;
  recap: StudentAttitudeRecapRow[];
  studentRow?: StudentAttitudeRecapRow | null;
  studentObservations?: AttitudeObservation[];
  studentDescription?: AttitudeDescription | null;
  onClose: () => void;
}

function periodLabel(period: AttitudePeriodScope): string {
  if (period === 'ganjil') return 'Semester Ganjil';
  if (period === 'genap') return 'Semester Genap';
  return 'Rekap Satu Tahun Pelajaran';
}

export function AttitudePrintView({
  open,
  mode,
  school,
  academicYear,
  teacherName,
  teacherNip,
  className,
  period,
  recap,
  studentRow = null,
  studentObservations = [],
  studentDescription = null,
  onClose,
}: AttitudePrintViewProps) {
  if (!open) return null;

  const schoolName = school?.name || DEFAULT_SCHOOL_NAME;
  const npsn = school?.npsn || DEFAULT_SCHOOL_NPSN;
  const todayLabel = formatIndonesianDate(new Date());
  const isLandscape = mode === 'class';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 overflow-y-auto p-4 print:static print:inset-auto print:bg-white print:p-0 print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Cetak Penilaian Sikap"
    >
      <div
        className={`mx-auto rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden print:rounded-none print:shadow-none print:border-0 print:max-w-none ${
          isLandscape ? 'max-w-[1160px]' : 'max-w-[860px]'
        }`}
      >
        <div className="print:hidden flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {isLandscape
                ? 'Pratinjau Cetak Rekap Kelas (A4 Landscape)'
                : 'Pratinjau Cetak Laporan Sikap Peserta Didik (A4)'}
            </p>
            <p className="text-xs text-slate-500">
              Pilih &ldquo;Save as PDF&rdquo; pada dialog cetak browser untuk menyimpan dokumen.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700"
            >
              <Printer className="h-4 w-4" />
              Cetak / PDF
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

        <article
          className={`print-only-document p-6 sm:p-8 text-slate-900 text-xs leading-relaxed space-y-5 ${
            isLandscape ? 'print-landscape' : ''
          }`}
        >
          {/* Official letterhead */}
          <header className="flex items-center gap-4 border-b-2 border-slate-900 pb-3.5">
            <img
              src={SCHOOL_LOGO_URL}
              alt={`Logo ${schoolName}`}
              className="h-14 w-14 shrink-0 rounded-full object-contain bg-white"
            />
            <div className="flex-1 text-center pr-14">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-600">
                Pendidikan Agama Islam dan Budi Pekerti
              </p>
              <h1 className="mt-0.5 text-lg font-bold tracking-tight uppercase">
                {schoolName}
              </h1>
              <p className="text-[10px] text-slate-600">
                NPSN {npsn}
                {school?.address ? ` · ${school.address}` : ''}
              </p>
            </div>
          </header>

          {mode === 'class' ? (
            <>
              <div className="text-center space-y-1">
                <h2 className="text-sm font-bold uppercase underline underline-offset-4">
                  PENILAIAN SIKAP SPIRITUAL DAN SOSIAL
                </h2>
                <p className="text-[11px] text-slate-700">
                  Kelas: <strong>{className}</strong> · Periode:{' '}
                  <strong>{periodLabel(period)}</strong> · Tahun Pelajaran:{' '}
                  <strong>{academicYear.name}</strong>
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-500 text-[10px]">
                  <thead className="bg-slate-100">
                    <tr>
                      <th
                        rowSpan={2}
                        className="border border-slate-500 px-1.5 py-1.5 w-8 text-center"
                      >
                        No.
                      </th>
                      <th
                        rowSpan={2}
                        className="border border-slate-500 px-2 py-1.5 text-left min-w-[160px]"
                      >
                        Nama Siswa
                      </th>
                      <th
                        colSpan={SPIRITUAL_ASPECTS.length}
                        className="border border-slate-500 px-1.5 py-1 text-center font-bold bg-toska-50"
                      >
                        KI-1: Sikap Spiritual
                      </th>
                      <th
                        colSpan={SOCIAL_ASPECTS.length}
                        className="border border-slate-500 px-1.5 py-1 text-center font-bold bg-slate-100"
                      >
                        KI-2: Sikap Sosial
                      </th>
                    </tr>
                    <tr>
                      {SPIRITUAL_ASPECTS.map((aspect) => (
                        <th
                          key={aspect.code}
                          className="border border-slate-500 px-1 py-1 text-center font-semibold bg-toska-50/60"
                        >
                          {aspect.shortLabel}
                        </th>
                      ))}
                      {SOCIAL_ASPECTS.map((aspect) => (
                        <th
                          key={aspect.code}
                          className="border border-slate-500 px-1 py-1 text-center font-semibold bg-slate-50"
                        >
                          {aspect.shortLabel}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {recap.length === 0 ? (
                      <tr>
                        <td
                          colSpan={12}
                          className="border border-slate-500 px-3 py-4 text-center text-slate-500"
                        >
                          Belum ada peserta didik pada kelas ini.
                        </td>
                      </tr>
                    ) : (
                      recap.map((row, idx) => (
                        <tr key={row.studentId} className="print-avoid-break">
                          <td className="border border-slate-500 px-1.5 py-1.5 text-center tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-500 px-2 py-1.5 font-medium">
                            {row.studentName}
                          </td>
                          {SPIRITUAL_ASPECTS.map((aspect) => {
                            const cell = row.aspects[aspect.code];
                            return (
                              <td
                                key={aspect.code}
                                className="border border-slate-500 px-1 py-1.5 text-center font-mono tabular-nums"
                              >
                                {cell.average === null ? (
                                  <span className="text-slate-500">BTD</span>
                                ) : (
                                  <div>
                                    <div className="font-semibold">
                                      {formatAttitudeScoreId(cell.average)}
                                    </div>
                                    <div className="text-[8px] font-sans text-slate-600">
                                      {ATTITUDE_CATEGORY_SHORT[cell.category]}
                                    </div>
                                  </div>
                                )}
                              </td>
                            );
                          })}
                          {SOCIAL_ASPECTS.map((aspect) => {
                            const cell = row.aspects[aspect.code];
                            return (
                              <td
                                key={aspect.code}
                                className="border border-slate-500 px-1 py-1.5 text-center font-mono tabular-nums"
                              >
                                {cell.average === null ? (
                                  <span className="text-slate-500">BTD</span>
                                ) : (
                                  <div>
                                    <div className="font-semibold">
                                      {formatAttitudeScoreId(cell.average)}
                                    </div>
                                    <div className="text-[8px] font-sans text-slate-600">
                                      {ATTITUDE_CATEGORY_SHORT[cell.category]}
                                    </div>
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="text-[9.5px] text-slate-600 border border-slate-300 rounded-md p-2.5 bg-slate-50">
                <strong>Keterangan Skala:</strong>{' '}
                SB = Membudaya / Sangat Berkembang (3,51–4,00) · BSH = Berkembang Sesuai Harapan (2,51–3,50) ·
                MB = Mulai Berkembang (1,51–2,50) · PB = Memerlukan Bimbingan (1,00–1,50) ·
                BTD = Belum Ada Data (belum tersedia kesempatan pengamatan yang cukup, tidak dihitung sebagai nol).
              </div>
            </>
          ) : studentRow ? (
            <>
              <div className="text-center space-y-1">
                <h2 className="text-sm font-bold uppercase underline underline-offset-4">
                  LAPORAN PENILAIAN SIKAP SPIRITUAL DAN SOSIAL
                </h2>
                <p className="text-[11px] text-slate-700">
                  {periodLabel(period)} · Tahun Pelajaran {academicYear.name}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-[11px] border border-slate-300 rounded-lg p-3 bg-slate-50">
                <p>
                  <span className="text-slate-500">Nama Peserta Didik:</span>{' '}
                  <strong>{studentRow.studentName}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Kelas:</span> <strong>{className}</strong>
                </p>
                <p>
                  <span className="text-slate-500">NIS:</span>{' '}
                  <strong className="font-mono">{studentRow.nis || '-'}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Mata Pelajaran:</span>{' '}
                  <strong>PAI dan Budi Pekerti</strong>
                </p>
              </div>

              <table className="w-full border-collapse border border-slate-500 text-[10.5px]">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-500 px-2 py-1.5 w-8 text-center">No</th>
                    <th className="border border-slate-500 px-2.5 py-1.5 text-left w-28">Ranah</th>
                    <th className="border border-slate-500 px-2.5 py-1.5 text-left">Aspek</th>
                    <th className="border border-slate-500 px-2 py-1.5 w-16 text-center">Skor</th>
                    <th className="border border-slate-500 px-2.5 py-1.5 text-left">Kategori</th>
                    <th className="border border-slate-500 px-2 py-1.5 w-16 text-center">Bukti</th>
                  </tr>
                </thead>
                <tbody>
                  {[...SPIRITUAL_ASPECTS, ...SOCIAL_ASPECTS].map((meta, idx) => {
                    const cell = studentRow.aspects[meta.code];
                    return (
                      <tr key={meta.code} className="print-avoid-break">
                        <td className="border border-slate-500 px-2 py-1 text-center tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-500 px-2.5 py-1">
                          {meta.type === 'spiritual' ? 'KI-1 Spiritual' : 'KI-2 Sosial'}
                        </td>
                        <td className="border border-slate-500 px-2.5 py-1 font-medium">
                          {meta.label}
                        </td>
                        <td className="border border-slate-500 px-2 py-1 text-center font-mono font-semibold tabular-nums">
                          {formatAttitudeScoreId(cell.average)}
                        </td>
                        <td className="border border-slate-500 px-2.5 py-1">
                          {ATTITUDE_CATEGORY_LABELS[cell.category]}
                        </td>
                        <td className="border border-slate-500 px-2 py-1 text-center tabular-nums">
                          {cell.validCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="space-y-2 border border-slate-300 rounded-lg p-3 print-avoid-break">
                <p className="text-[11px] font-bold uppercase text-slate-800">
                  Deskripsi Perkembangan Sikap
                </p>
                <p className="text-[11px]">
                  <strong>KI-1 Sikap Spiritual:</strong>{' '}
                  {studentDescription?.spiritualText ||
                    'Deskripsi belum disimpan atau disetujui guru.'}
                </p>
                <p className="text-[11px]">
                  <strong>KI-2 Sikap Sosial:</strong>{' '}
                  {studentDescription?.socialText ||
                    'Deskripsi belum disimpan atau disetujui guru.'}
                </p>
              </div>

              {studentObservations.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase text-slate-800">
                    Lampiran Catatan Bukti Pengamatan ({studentObservations.length})
                  </p>
                  <table className="w-full border-collapse border border-slate-400 text-[9.5px]">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="border border-slate-400 px-1.5 py-1 w-20 text-left">Tanggal</th>
                        <th className="border border-slate-400 px-1.5 py-1 w-28 text-left">Aspek</th>
                        <th className="border border-slate-400 px-1.5 py-1 text-left">Bukti Faktual</th>
                        <th className="border border-slate-400 px-1.5 py-1 w-12 text-center">Skor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studentObservations.slice(0, 20).map((obs) => (
                        <tr key={obs.id} className="print-avoid-break">
                          <td className="border border-slate-400 px-1.5 py-1 font-mono whitespace-nowrap">
                            {obs.observationDate}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1">
                            {ATTITUDE_ASPECT_MAP[obs.aspectCode]?.label || obs.aspectCode}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1">
                            {obs.factualEvidence || obs.context || 'Belum ada kesempatan pengamatan.'}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1 text-center font-mono">
                            {obs.status === 'btd' || obs.score === null ? 'BTD' : obs.score}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : null}

          {/* Signature block */}
          <div className="grid grid-cols-2 gap-8 pt-6 text-[11px] print-avoid-break">
            <div className="text-center space-y-12">
              <div>
                <p>Mengetahui,</p>
                <p className="font-semibold">Kepala Sekolah</p>
              </div>
              <div>
                <p className="font-bold underline">
                  {school?.headmasterName || '_______________________'}
                </p>
                <p className="text-slate-600">NIP. {school?.headmasterNip || '—'}</p>
              </div>
            </div>
            <div className="text-center space-y-12">
              <div>
                <p>Genteng Wetan, {todayLabel}</p>
                <p className="font-semibold">Guru PAI &amp; Budi Pekerti</p>
              </div>
              <div>
                <p className="font-bold underline">
                  {teacherName || school?.paiTeacherName || '_______________________'}
                </p>
                <p className="text-slate-600">
                  NIP. {teacherNip || school?.paiTeacherNip || '—'}
                </p>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
