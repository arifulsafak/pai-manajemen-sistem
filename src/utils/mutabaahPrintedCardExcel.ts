import * as XLSX from 'xlsx';
import { sanitizeExcelCell } from './studentUtils';
import { WEEKDAY_FULL_LABELS, formatShortDayMonth } from './mutabaahRecapUtils';
import {
  PRINTED_CARD_FORBIDDEN_KEYS,
  PRINTED_CARD_MAX_FILE_BYTES,
  PRINTED_CARD_MAX_IMPORT_ROWS,
  selectStudentsForPrintedCardTemplate,
} from './mutabaahPrintedCardImportUtils';
import type { ClassRoom, MutabaahIndicator, Student } from '../types';

export interface ParsedPrintedCardSpreadsheet {
  fileName: string;
  sheetName: string;
  headers: string[];
  rows: Record<string, string>[];
}

function getFileExtension(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function safeFileSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'kelas';
}

/**
 * Generates and downloads an official pre-filled Excel template (.xlsx) for
 * importing weekly printed Mutaba'ah cards (KARTU_CETAK).
 */
export function downloadPrintedCardImportTemplate(params: {
  schoolName: string;
  classRoom: ClassRoom;
  weekDates: string[];
  defaultReceivedDate: string;
  students: Student[];
  indicators: MutabaahIndicator[];
  selectedStudentIds?: string[];
}): string {
  const {
    schoolName,
    classRoom,
    weekDates,
    defaultReceivedDate,
    students,
    indicators,
    selectedStudentIds,
  } = params;

  const classStudents = selectStudentsForPrintedCardTemplate(
    students,
    classRoom.id,
    selectedStudentIds
  );
  const allClassCount = students.filter(
    (s) => s.status === 'active' && s.currentClassId === classRoom.id
  ).length;
  const isSubset =
    Boolean(selectedStudentIds && selectedStudentIds.length > 0) &&
    classStudents.length < allClassCount;

  const phaseIndicators = indicators
    .filter((i) => i.isActive && i.phase === classRoom.phase)
    .sort((a, b) => a.orderIndex - b.orderIndex || a.label.localeCompare(b.label));

  const dayHeaders = weekDates.map((iso, idx) => {
    const label = WEEKDAY_FULL_LABELS[idx] || `Hari ${idx + 1}`;
    return `${label} (${formatShortDayMonth(iso)})`;
  });

  const headers = [
    'studentId',
    'NIS',
    'Nama Peserta Didik',
    'indicatorId',
    'Indikator Pembiasaan',
    ...dayHeaders,
    'No. Kartu',
    'Tanggal Terima (YYYY-MM-DD)',
    'Catatan Singkat',
  ];

  const dataRows: string[][] = [];
  for (const stu of classStudents) {
    phaseIndicators.forEach((ind, indIdx) => {
      dataRows.push([
        stu.id,
        sanitizeExcelCell(stu.nis || ''),
        sanitizeExcelCell(stu.fullName),
        ind.id,
        sanitizeExcelCell(ind.label),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        indIdx === 0 ? defaultReceivedDate : '',
        '',
      ]);
    });
  }

  const sheetData = [headers, ...dataRows];
  const wsInput = XLSX.utils.aoa_to_sheet(sheetData);
  wsInput['!cols'] = [
    { wch: 20 }, // studentId
    { wch: 12 }, // NIS
    { wch: 28 }, // Nama
    { wch: 20 }, // indicatorId
    { wch: 36 }, // Indikator
    ...weekDates.map(() => ({ wch: 16 })),
    { wch: 16 }, // No. Kartu
    { wch: 24 }, // Tanggal Terima
    { wch: 34 }, // Catatan
  ];

  const weekRangeLabel =
    weekDates.length >= 7
      ? `${weekDates[0]} s.d. ${weekDates[6]}`
      : weekDates.join(', ');

  const guideRows = [
    ['PANDUAN IMPOR KARTU MUTABA’AH CETAK (KARTU_CETAK)'],
    ['Satuan Pendidikan', sanitizeExcelCell(schoolName)],
    ['Kelas / Fase', sanitizeExcelCell(`${classRoom.name} / Fase ${classRoom.phase}`)],
    ['Pekan (Senin–Minggu)', weekRangeLabel],
    ['Jumlah Peserta Didik di Template', isSubset ? `${classStudents.length} dari ${allClassCount} murid (pilihan)` : String(classStudents.length)],
    ['Jumlah Indikator Aktif', String(phaseIndicators.length)],
    [''],
    ['ATURAN PENGISIAN KODE HARIAN'],
    ['M', 'Mandiri (dilakukan sendiri tanpa diingatkan)'],
    ['B', 'Dengan Bimbingan / Diingatkan'],
    ['– atau -', 'Belum Terlaksana'],
    ['(kosong)', 'Belum Dipantau — sistem TIDAK akan mengubah sel kosong menjadi Belum Terlaksana'],
    [''],
    ['ATURAN PENTING'],
    ['1. Jangan mengubah kolom', 'studentId dan indicatorId agar pencocokan data 100% akurat.'],
    ['2. Baris kosong boleh dilewati', 'Jika satu anak belum mengumpulkan kartu, biarkan barisnya kosong — sistem otomatis melewatinya.'],
    ['3. Cegah duplikasi', 'Siswa yang laporannya sudah masuk melalui Portal Orang Tua (HP) atau sudah Terverifikasi & Terkunci tidak akan ditimpa.'],
    ['4. Tanggal Terima', 'Isi format YYYY-MM-DD (mis. 2026-12-28) atau DD/MM/YYYY cukup pada baris pertama tiap anak.'],
    ['5. No. Kartu & Catatan', 'Opsional. Cukup isi pada baris pertama tiap peserta didik.'],
  ];

  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 28 }, { wch: 76 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsInput, 'Input Kartu Cetak');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan');

  const weekTag = (weekDates[0] || 'pekan').replace(/[^0-9]/g, '').slice(0, 8);
  const countTag = isSubset ? `-${classStudents.length}-murid` : '';
  const fileName = `template-kartu-cetak-${safeFileSlug(classRoom.name)}${countTag}-${weekTag}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

/**
 * Reads an uploaded .xlsx, .xls, or .csv file safely in browser memory.
 * Ignores the "Panduan" sheet and guards against oversize files and prototype pollution.
 */
export async function parsePrintedCardImportFile(
  file: File
): Promise<ParsedPrintedCardSpreadsheet> {
  const ext = getFileExtension(file.name);
  if (ext === 'docx' || ext === 'doc' || ext === 'pdf') {
    throw new Error(
      'Berkas Word/PDF tidak dapat diimpor sebagai tabel kartu cetak. Gunakan template Excel (.xlsx/.xls) atau CSV (.csv).'
    );
  }
  if (ext !== 'xlsx' && ext !== 'xls' && ext !== 'csv') {
    throw new Error(
      `Format berkas ".${ext || 'tidak diketahui'}" belum didukung. Gunakan berkas .xlsx, .xls, atau .csv.`
    );
  }
  if (file.size > PRINTED_CARD_MAX_FILE_BYTES) {
    throw new Error('Ukuran berkas melebihi batas maksimum 5 MB.');
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const candidateSheets = workbook.SheetNames.filter(
    (s) => s.toLowerCase() !== 'panduan'
  );
  const sheetName = candidateSheets[0] || workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('Berkas spreadsheet tidak memiliki lembar kerja (sheet).');
  }

  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  });

  if (matrix.length === 0) {
    throw new Error('Lembar kerja kosong. Pastikan baris pertama berisi header kolom.');
  }

  const rawHeaders = (matrix[0] || []).map((cell, idx) => {
    const text = String(cell ?? '').trim();
    return text || `Kolom_${idx + 1}`;
  });
  const headers = rawHeaders.filter((h) => !PRINTED_CARD_FORBIDDEN_KEYS.has(h));
  if (headers.length === 0) {
    throw new Error('Baris header tidak valid atau kosong.');
  }

  const dataRows = matrix.slice(1);
  if (dataRows.length > PRINTED_CARD_MAX_IMPORT_ROWS) {
    throw new Error(
      `Jumlah baris data (${dataRows.length}) melebihi batas maksimum ${PRINTED_CARD_MAX_IMPORT_ROWS} baris per impor. Bagi berkas per kelas agar aman di kuota Firebase.`
    );
  }

  const rows: Record<string, string>[] = dataRows.map((arr) => {
    const obj: Record<string, string> = {};
    rawHeaders.forEach((h, i) => {
      if (PRINTED_CARD_FORBIDDEN_KEYS.has(h)) return;
      obj[h] = String(arr[i] ?? '').trim();
    });
    return obj;
  });

  return {
    fileName: file.name,
    sheetName,
    headers,
    rows,
  };
}
