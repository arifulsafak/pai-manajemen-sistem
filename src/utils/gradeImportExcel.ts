import * as XLSX from 'xlsx';
import { sanitizeExcelCell } from './studentUtils';
import {
  FORBIDDEN_OBJECT_KEYS,
  GRADE_IMPORT_ASSESSMENT_CATEGORIES,
  GRADE_IMPORT_CATEGORY_LABELS,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
} from './gradeImportUtils';
import type {
  GradeImportBatch,
  GradeImportCategory,
  GradeImportErrorRecord,
  SemesterType,
  Student,
} from '../types';

export interface ParsedSpreadsheetResult {
  fileName: string;
  fileFormat: 'xlsx' | 'xls' | 'csv';
  sheetNames: string[];
  activeSheet: string;
  headers: string[];
  rows: Record<string, string>[];
}

function getFileExtension(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

/**
 * Reads an uploaded .xlsx, .xls, or .csv file safely in browser memory.
 * Rejects .docx/.pdf with clear guidance and guards against prototype pollution.
 */
export async function parseGradeImportFile(file: File): Promise<ParsedSpreadsheetResult> {
  const ext = getFileExtension(file.name);
  if (ext === 'docx' || ext === 'doc' || ext === 'pdf') {
    throw new Error(
      'Berkas Word/PDF tidak diparsing sebagai tabel nilai. Simpan dokumen tersebut di menu Administrasi & Arsip, lalu impor nilai menggunakan format Excel (.xlsx/.xls) atau CSV (.csv).'
    );
  }
  if (ext !== 'xlsx' && ext !== 'xls' && ext !== 'csv') {
    throw new Error(
      `Format berkas ".${ext || 'tidak diketahui'}" belum didukung. Gunakan berkas .xlsx, .xls, atau .csv.`
    );
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error('Ukuran berkas melebihi batas maksimum 5 MB.');
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheetNames = workbook.SheetNames.filter(
    (s) => s.toLowerCase() !== 'panduan'
  );
  const activeSheet = sheetNames[0] || workbook.SheetNames[0];
  if (!activeSheet) {
    throw new Error('Berkas spreadsheet tidak memiliki lembar kerja (sheet).');
  }

  const sheet = workbook.Sheets[activeSheet];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  });

  if (matrix.length === 0) {
    throw new Error('Lembar kerja kosong. Pastikan baris pertama berisi nama kolom.');
  }

  const rawHeaders = (matrix[0] || []).map((cell, idx) => {
    const text = String(cell ?? '').trim();
    return text || `Kolom_${idx + 1}`;
  });
  const headers = rawHeaders.filter((h) => !FORBIDDEN_OBJECT_KEYS.has(h));
  if (headers.length === 0) {
    throw new Error('Baris header tidak valid atau kosong.');
  }

  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    throw new Error(
      `Jumlah baris data (${dataRows.length}) melebihi batas maksimum ${MAX_IMPORT_ROWS} baris per impor. Bagi berkas per kelas agar aman di kuota Firebase.`
    );
  }

  const rows: Record<string, string>[] = dataRows.map((arr) => {
    const obj: Record<string, string> = {};
    rawHeaders.forEach((h, i) => {
      if (FORBIDDEN_OBJECT_KEYS.has(h)) return;
      obj[h] = String(arr[i] ?? '').trim();
    });
    return obj;
  });

  return {
    fileName: file.name,
    fileFormat: ext,
    sheetNames: workbook.SheetNames,
    activeSheet,
    headers,
    rows,
  };
}

function getTemplateColumns(category: GradeImportCategory): {
  headers: string[];
  guide: string[][];
} {
  const base = ['studentId', 'NIS', 'NISN', 'Nama Peserta Didik', 'Kelas', 'Tahun Pelajaran', 'Semester'];
  const baseGuide = [
    ['studentId', 'ID unik sistem — jangan diubah agar pencocokan siswa 100% akurat.'],
    ['NIS / NISN', 'Cadangan identitas apabila studentId kosong.'],
    ['Nama Peserta Didik', 'Nama sesuai master siswa.'],
    ['Kelas / Tahun Pelajaran / Semester', 'Harus sesuai dengan konteks impor yang dipilih.'],
  ];

  if (GRADE_IMPORT_ASSESSMENT_CATEGORIES.includes(category)) {
    return {
      headers: [...base, 'Tanggal', 'Nilai', 'Catatan'],
      guide: [
        ...baseGuide,
        ['Tanggal', 'Format YYYY-MM-DD (mis. 2026-10-15). Kosongkan untuk tanggal hari ini.'],
        ['Nilai', 'Angka 0 sampai Nilai Maksimum asesmen (mendukung koma desimal, mis. 85,5).'],
        ['Catatan', 'Opsional — umpan balik guru atau keterangan.'],
      ],
    };
  }

  if (category === 'sikap') {
    return {
      headers: [...base, 'Tanggal', 'Aspek Sikap', 'Skor', 'Indikator', 'Bukti Faktual', 'Situasi'],
      guide: [
        ...baseGuide,
        ['Aspek Sikap', 'Isi salah satu: Ketaatan Beribadah, Berperilaku Syukur, Berdoa, Toleransi, Jujur, Disiplin, Tanggung Jawab, Santun, Peduli, Percaya Diri.'],
        ['Skor', 'Bilangan bulat 1, 2, 3, 4, atau BTD (Belum Ada Data).'],
        ['Bukti Faktual', 'Wajib minimal 10 karakter jika skor 1–4.'],
        ['Situasi', 'Opsional — konteks pengamatan (mis. salat berjamaah, diskusi kelas).'],
      ],
    };
  }

  if (category === 'tahfidz') {
    return {
      headers: [
        ...base,
        'Tanggal',
        'Surah',
        'Ayat Awal',
        'Ayat Akhir',
        'Kelancaran',
        'Ketepatan',
        'Tajwid',
        'Makhraj',
        'Adab',
        'Catatan',
      ],
      guide: [
        ...baseGuide,
        ['Surah', 'Nomor surah (1–114) atau nama Latin (mis. Al-Ikhlas, An-Nas).'],
        ['Ayat Awal / Ayat Akhir', 'Bilangan bulat sesuai jumlah ayat surah yang dipilih.'],
        ['Kelancaran–Adab', 'Masing-masing bilangan bulat 1–4. Nilai akhir dihitung otomatis: (Jumlah/20)×100.'],
      ],
    };
  }

  if (category === 'kedisiplinan') {
    return {
      headers: [
        ...base,
        'Tanggal',
        'Hadir',
        'Sakit',
        'Izin',
        'Alpha',
        'Terlambat',
        'Ketertiban',
        'Kepatuhan',
        'Catatan',
      ],
      guide: [
        ...baseGuide,
        ['Hadir / Sakit / Izin / Alpha / Terlambat', 'Bilangan bulat >= 0.'],
        ['Ketertiban / Kepatuhan', 'Skor 1–4 atau kosong / BTD bila belum diamati.'],
      ],
    };
  }

  return {
    headers: [
      ...base,
      'Tanggal',
      'Kegiatan',
      'Partisipasi',
      'Frekuensi',
      'Skor Kualitas',
      'Catatan',
    ],
    guide: [
      ...baseGuide,
      ['Kegiatan', 'Mis. Salat Duha berjamaah, Doa pagi, Infak Jumat.'],
      ['Partisipasi', 'Isi: Rutin, Sering, Mulai, Perlu Bimbingan, atau BTD.'],
      ['Frekuensi', 'Jumlah pelaksanaan (bilangan bulat >= 0).'],
      ['Skor Kualitas', 'Opsional — 1–4 atau BTD.'],
    ],
  };
}

export function downloadGradeImportTemplate(params: {
  category: GradeImportCategory;
  students: Student[];
  className: string;
  academicYearName: string;
  semester: SemesterType;
  defaultDate: string;
}): void {
  const { category, students, className, academicYearName, semester, defaultDate } = params;
  const { headers, guide } = getTemplateColumns(category);

  const sortedStudents = [...students].sort((a, b) =>
    a.fullName.localeCompare(b.fullName, 'id')
  );

  const rows: string[][] = [headers];
  for (const s of sortedStudents) {
    const baseCols = [
      sanitizeExcelCell(s.id),
      sanitizeExcelCell(s.nis || ''),
      sanitizeExcelCell(s.nisn || ''),
      sanitizeExcelCell(s.fullName),
      sanitizeExcelCell(className),
      sanitizeExcelCell(academicYearName),
      sanitizeExcelCell(semester === 'ganjil' ? 'Ganjil' : 'Genap'),
    ];
    const extraCount = headers.length - baseCols.length;
    const extras = new Array<string>(extraCount).fill('');
    if (extraCount > 0) extras[0] = defaultDate;
    rows.push([...baseCols, ...extras]);
  }

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.aoa_to_sheet(rows);
  wsData['!cols'] = headers.map((h) => ({ wch: Math.max(14, Math.min(28, h.length + 6)) }));
  XLSX.utils.book_append_sheet(wb, wsData, 'DataNilai');

  const wsGuide = XLSX.utils.aoa_to_sheet([
    ['Template Impor', GRADE_IMPORT_CATEGORY_LABELS[category]],
    ['Kelas', sanitizeExcelCell(className)],
    ['Tahun Pelajaran', sanitizeExcelCell(academicYearName)],
    ['Semester', semester === 'ganjil' ? 'Ganjil' : 'Genap'],
    ['', ''],
    ['Kolom', 'Panduan Pengisian'],
    ...guide.map(([k, v]) => [sanitizeExcelCell(k), sanitizeExcelCell(v)]),
  ]);
  wsGuide['!cols'] = [{ wch: 30 }, { wch: 70 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan');

  const safeClass = className.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  XLSX.writeFile(wb, `template-impor-${category}-${safeClass}-${semester}.xlsx`);
}

export function exportImportErrorsToExcel(
  batch: GradeImportBatch,
  errors: GradeImportErrorRecord[]
): void {
  const rows: (string | number)[][] = [
    ['Baris Excel', 'Tingkat', 'Referensi Siswa', 'Alasan / Pesan Validasi'],
    ...errors.map((e) => [
      e.rowNumber,
      sanitizeExcelCell(e.severity.toUpperCase()),
      sanitizeExcelCell(e.studentRef),
      sanitizeExcelCell(e.reason),
    ]),
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 12 }, { wch: 14 }, { wch: 28 }, { wch: 64 }];
  XLSX.utils.book_append_sheet(wb, ws, 'LaporanValidasi');
  XLSX.writeFile(wb, `error-impor-${batch.id}.xlsx`);
}
