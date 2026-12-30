import * as XLSX from 'xlsx';
import { sanitizeExcelCell } from './studentUtils';
import {
  ATTENDANCE_ATTENTION_LABELS,
  computeAttendanceRate,
  formatYearMonthId,
  type StudentAttendanceRecapRow,
} from './attendanceUtils';
import type { AttendanceSession } from '../types';

export function exportAttendanceRecapToExcel(params: {
  recap: StudentAttendanceRecapRow[];
  className: string;
  academicYearName: string;
  month?: string;
}) {
  const wb = XLSX.utils.book_new();
  const periodLabel = params.month ? formatYearMonthId(params.month) : 'Semua Bulan';

  const rows = params.recap.map((row, idx) => ({
    No: idx + 1,
    Nama_Peserta_Didik: sanitizeExcelCell(row.studentName),
    NIS: sanitizeExcelCell(row.nis || '-'),
    Hadir: row.hadir,
    Sakit: row.sakit,
    Izin: row.izin,
    Alpha: row.alpha,
    Total_Pertemuan: row.total,
    Persentase_Hadir: `${row.percentage}%`,
    Status: sanitizeExcelCell(ATTENDANCE_ATTENTION_LABELS[row.level]),
  }));

  const ws = XLSX.utils.json_to_sheet(
    rows.length > 0
      ? rows
      : [{ No: 0, Keterangan: 'Belum ada data rekap absensi pada periode ini.' }]
  );
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Absensi');

  const safeClass = params.className.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const safePeriod = (params.month || 'semua').replace(/[^a-z0-9-]+/g, '-');
  const safeYear = params.academicYearName.replace(/[^0-9]+/g, '-');
  XLSX.writeFile(wb, `rekap-absensi-${safeClass}-${safePeriod}-${safeYear}.xlsx`);

  return periodLabel;
}

export function exportAttendanceSessionsToExcel(params: {
  sessions: AttendanceSession[];
  academicYearName: string;
}) {
  const wb = XLSX.utils.book_new();
  const rows = params.sessions.map((s, idx) => ({
    No: idx + 1,
    Tanggal: sanitizeExcelCell(s.date),
    Kelas: sanitizeExcelCell(s.className),
    Semester: s.semester === 'ganjil' ? 'Ganjil' : 'Genap',
    Sesi: sanitizeExcelCell(s.sessionLabel || '-'),
    Hadir: s.summary?.hadir ?? 0,
    Sakit: s.summary?.sakit ?? 0,
    Izin: s.summary?.izin ?? 0,
    Alpha: s.summary?.alpha ?? 0,
    Total: s.summary?.total ?? 0,
    Persentase_Hadir: `${computeAttendanceRate(s.summary)}%`,
    Dicatat_Oleh: sanitizeExcelCell(s.recordedByName || '-'),
    Catatan: sanitizeExcelCell(s.notes || '-'),
  }));

  const ws = XLSX.utils.json_to_sheet(
    rows.length > 0
      ? rows
      : [{ No: 0, Keterangan: 'Belum ada sesi absensi tercatat.' }]
  );
  XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Sesi');

  const safeYear = params.academicYearName.replace(/[^0-9]+/g, '-');
  XLSX.writeFile(wb, `riwayat-absensi-${safeYear}.xlsx`);
}
