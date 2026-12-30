import * as XLSX from 'xlsx';
import {
  ROMAN_GRADE,
  TAHFIDZ_ENTRY_LABELS,
  TAHFIDZ_PREDICATE_LABELS,
  TAHFIDZ_STATUS_LABELS,
} from './constants';
import { sanitizeExcelCell } from './studentUtils';
import type { StudentTahfidzProgress } from './tahfidzUtils';
import type { TahfidzRecord } from '../types';

function safeFileSlug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'ta';
}

export function exportTahfidzToExcel(
  records: TahfidzRecord[],
  progressRows: StudentTahfidzProgress[],
  yearName: string
): void {
  const wb = XLSX.utils.book_new();

  const recordRows = records.map((r, idx) => ({
    No: idx + 1,
    Tanggal: sanitizeExcelCell(r.date),
    Semester: r.semester === 'ganjil' ? 'Ganjil' : 'Genap',
    Jenis: TAHFIDZ_ENTRY_LABELS[r.entryType],
    'Nama Siswa': sanitizeExcelCell(r.studentName),
    Kelas: sanitizeExcelCell(r.className),
    'No. Surah': r.surahNumber,
    Surah: sanitizeExcelCell(r.surahName),
    'Ayat Mulai': r.startVerse,
    'Ayat Akhir': r.endVerse,
    'Jml Ayat': r.verseCount,
    Kelancaran: r.fluencyScore,
    Ketepatan: r.accuracyScore,
    Tajwid: r.tajwidScore,
    Makhraj: r.makhrajScore,
    Adab: r.adabScore,
    'Rata-rata': r.averageScore,
    Predikat: TAHFIDZ_PREDICATE_LABELS[r.predicate],
    Status: TAHFIDZ_STATUS_LABELS[r.status],
    Penyimak: sanitizeExcelCell(r.examinerName),
    Catatan: sanitizeExcelCell(r.notes),
  }));
  const ws1 = XLSX.utils.json_to_sheet(recordRows);
  ws1['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 9 },
    { wch: 20 },
    { wch: 26 },
    { wch: 11 },
    { wch: 9 },
    { wch: 16 },
    { wch: 10 },
    { wch: 10 },
    { wch: 9 },
    { wch: 11 },
    { wch: 10 },
    { wch: 8 },
    { wch: 9 },
    { wch: 7 },
    { wch: 10 },
    { wch: 22 },
    { wch: 8 },
    { wch: 20 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'Riwayat Setoran');

  const progRows = progressRows.map((p, idx) => ({
    No: idx + 1,
    NIS: sanitizeExcelCell(p.nis),
    'Nama Siswa': sanitizeExcelCell(p.studentName),
    Kelas: `Kelas ${ROMAN_GRADE[p.grade] || p.grade}`,
    'Jml Setoran': p.setoranCount,
    'Jml Murajaah': p.murajaahCount,
    'Ayat Unik Lulus': p.passedVerseCount,
    'Target Ayat': p.targetVerseCount,
    'Target Tercapai': p.coveredTargetVerses,
    'Capaian Target (%)': p.targetPct,
    'Rata-rata Nilai': p.averageScore,
    Kelancaran: p.aspectAverages.fluency,
    Ketepatan: p.aspectAverages.accuracy,
    Tajwid: p.aspectAverages.tajwid,
    Makhraj: p.aspectAverages.makhraj,
    Adab: p.aspectAverages.adab,
    'Setoran Terakhir': sanitizeExcelCell(p.latestDate || '-'),
  }));
  const ws2 = XLSX.utils.json_to_sheet(progRows);
  ws2['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 26 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 15 },
    { wch: 11 },
    { wch: 15 },
    { wch: 18 },
    { wch: 14 },
    { wch: 11 },
    { wch: 10 },
    { wch: 8 },
    { wch: 9 },
    { wch: 7 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws2, 'Progress Siswa');

  XLSX.writeFile(wb, `jurnal-tahfidz-pai-${safeFileSlug(yearName)}.xlsx`);
}
