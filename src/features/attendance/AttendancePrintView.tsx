import React from 'react';
import { Printer, X } from 'lucide-react';
import {
  ATTENDANCE_LABELS,
  DEFAULT_SCHOOL_NAME,
  DEFAULT_SCHOOL_NPSN,
  SCHOOL_LOGO_URL,
} from '../../utils/constants';
import {
  ATTENDANCE_ATTENTION_LABELS,
  computeAttendanceRate,
  formatYearMonthId,
  type StudentAttendanceRecapRow,
} from '../../utils/attendanceUtils';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type { AcademicYear, AttendanceSession, School, Student } from '../../types';

interface AttendancePrintViewProps {
  open: boolean;
  mode: 'recap' | 'session';
  school: School | null;
  academicYear: AcademicYear;
  className: string;
  month?: string;
  recap?: StudentAttendanceRecapRow[];
  session?: AttendanceSession | null;
  students?: Student[];
  onClose: () => void;
}

export function AttendancePrintView({
  open,
  mode,
  school,
  academicYear,
  className,
  month,
  recap = [],
  session = null,
  students = [],
  onClose,
}: AttendancePrintViewProps) {
  if (!open) return null;

  const schoolName = school?.name || DEFAULT_SCHOOL_NAME;
  const npsn = school?.npsn || DEFAULT_SCHOOL_NPSN;
  const todayLabel = formatIndonesianDate(new Date());
  const periodLabel = month ? formatYearMonthId(month) : `Semester ${academicYear.activeSemester === 'ganjil' ? 'Ganjil' : 'Genap'} / TA ${academicYear.name}`;

  const classStudents = session
    ? students
        .filter((s) => s.currentClassId === session.classId && (s.status === 'active' || session.records[s.id]))
        .sort((a, b) => a.fullName.localeCompare(b.fullName))
    : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 overflow-y-auto p-4 print:static print:inset-auto print:bg-white print:p-0 print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Cetak Absensi"
    >
      <div className="mx-auto max-w-[900px] rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden print:rounded-none print:shadow-none print:border-0 print:max-w-none">
        {/* Toolbar */}
        <div className="print:hidden flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Pratinjau Cetak / Simpan PDF A4
            </p>
            <p className="text-xs text-slate-500">
              Pilih &ldquo;Save as PDF&rdquo; pada dialog cetak browser untuk mengunduh PDF A4.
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

        <article className="print-only-document p-8 sm:p-10 text-slate-900 text-xs leading-relaxed space-y-6">
          {/* Official letterhead */}
          <header className="flex items-center gap-4 border-b-2 border-slate-900 pb-4">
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
          </header>

          {mode === 'recap' ? (
            <>
              <div className="text-center space-y-1">
                <h2 className="text-sm font-bold uppercase underline underline-offset-4">
                  REKAPITULASI KEHADIRAN PESERTA DIDIK
                </h2>
                <p className="text-[11px] text-slate-600">
                  {className} · Periode: {periodLabel} · TA {academicYear.name}
                </p>
              </div>

              <table className="w-full border-collapse border border-slate-400 text-[11px]">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-400 px-2 py-1.5 w-8 text-center">No</th>
                    <th className="border border-slate-400 px-2.5 py-1.5 text-left">Nama Peserta Didik</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-20 text-center">NIS</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-10 text-center">H</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-10 text-center">S</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-10 text-center">I</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-10 text-center">A</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-12 text-center">Total</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-14 text-center">% Hadir</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-24 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recap.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="border border-slate-400 px-3 py-4 text-center text-slate-500">
                        Belum ada data kehadiran pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    recap.map((row, idx) => (
                      <tr key={row.studentId} className="print-avoid-break">
                        <td className="border border-slate-400 px-2 py-1.5 text-center tabular-nums">{idx + 1}</td>
                        <td className="border border-slate-400 px-2.5 py-1.5 font-medium">{row.studentName}</td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center font-mono tabular-nums">{row.nis || '-'}</td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center tabular-nums">{row.hadir}</td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center tabular-nums">{row.sakit}</td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center tabular-nums">{row.izin}</td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center tabular-nums">{row.alpha}</td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center tabular-nums">{row.total}</td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center font-mono tabular-nums">{row.percentage}%</td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center">{ATTENDANCE_ATTENTION_LABELS[row.level]}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </>
          ) : session ? (
            <>
              <div className="text-center space-y-1">
                <h2 className="text-sm font-bold uppercase underline underline-offset-4">
                  DAFTAR HADIR HARIAN PESERTA DIDIK
                </h2>
                <p className="text-[11px] text-slate-600">
                  {session.className} (Fase {session.phase}) · {formatIndonesianDate(session.date)}
                  {session.sessionLabel ? ` · ${session.sessionLabel}` : ''}
                </p>
              </div>

              <div className="grid grid-cols-5 gap-2 text-center border border-slate-300 rounded-lg p-2.5 bg-slate-50">
                <div>
                  <p className="text-[10px] text-slate-500">Hadir</p>
                  <p className="font-bold font-mono text-sm tabular-nums">{session.summary.hadir}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Sakit</p>
                  <p className="font-bold font-mono text-sm tabular-nums">{session.summary.sakit}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Izin</p>
                  <p className="font-bold font-mono text-sm tabular-nums">{session.summary.izin}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Alpha</p>
                  <p className="font-bold font-mono text-sm tabular-nums">{session.summary.alpha}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">% Hadir</p>
                  <p className="font-bold font-mono text-sm tabular-nums">
                    {computeAttendanceRate(session.summary)}%
                  </p>
                </div>
              </div>

              <table className="w-full border-collapse border border-slate-400 text-[11px]">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-400 px-2 py-1.5 w-8 text-center">No</th>
                    <th className="border border-slate-400 px-2.5 py-1.5 text-left">Nama Peserta Didik</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-20 text-center">NIS</th>
                    <th className="border border-slate-400 px-2 py-1.5 w-24 text-center">Status</th>
                    <th className="border border-slate-400 px-2.5 py-1.5 text-left">Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {classStudents.map((stu, idx) => {
                    const code = session.records[stu.id];
                    return (
                      <tr key={stu.id} className="print-avoid-break">
                        <td className="border border-slate-400 px-2 py-1.5 text-center tabular-nums">{idx + 1}</td>
                        <td className="border border-slate-400 px-2.5 py-1.5 font-medium">{stu.fullName}</td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center font-mono tabular-nums">{stu.nis || '-'}</td>
                        <td className="border border-slate-400 px-2 py-1.5 text-center font-semibold">
                          {code ? ATTENDANCE_LABELS[code] : 'Belum Diisi'}
                        </td>
                        <td className="border border-slate-400 px-2.5 py-1.5 text-slate-600">
                          {session.studentNotes?.[stu.id] || '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {session.notes && (
                <p className="text-[11px] text-slate-700">
                  <span className="font-semibold">Catatan Sesi:</span> {session.notes}
                </p>
              )}
            </>
          ) : null}

          {/* Signature footer */}
          <div className="grid grid-cols-2 gap-8 pt-6 text-[11px] print-avoid-break">
            <div className="text-center space-y-12">
              <div>
                <p>Mengetahui,</p>
                <p className="font-semibold">Kepala Sekolah</p>
              </div>
              <div>
                <p className="font-bold underline">{school?.headmasterName || '_______________________'}</p>
                <p className="text-slate-600">NIP. {school?.headmasterNip || '—'}</p>
              </div>
            </div>
            <div className="text-center space-y-12">
              <div>
                <p>Genteng Wetan, {todayLabel}</p>
                <p className="font-semibold">Guru PAI &amp; Budi Pekerti</p>
              </div>
              <div>
                <p className="font-bold underline">{school?.paiTeacherName || '_______________________'}</p>
                <p className="text-slate-600">NIP. {school?.paiTeacherNip || '—'}</p>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
