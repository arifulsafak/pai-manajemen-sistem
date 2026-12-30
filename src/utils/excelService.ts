import * as XLSX from 'xlsx';
import {
  MAX_EXCEL_IMPORT_BYTES,
  MAX_EXCEL_IMPORT_ROWS,
  STUDENT_STATUS_LABELS,
} from './constants';
import { sanitizeExcelCell } from './studentUtils';
import type { ClassRoom, Student } from '../types';

export function downloadStudentImportTemplate(): void {
  const sampleRows = [
    {
      'Nama Lengkap': 'Contoh: Ahmad Fauzan',
      NIS: '2401001',
      NISN: '0123456789',
      'Jenis Kelamin': 'L',
      'Tempat Lahir': 'Banyuwangi',
      'Tanggal Lahir': '2016-05-12',
      Kelas: 'Kelas IV',
      'Nama Wali': 'Bapak Fauzan',
      Catatan: 'Hapus baris contoh ini sebelum impor',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [
    { wch: 28 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 18 },
    { wch: 15 },
    { wch: 12 },
    { wch: 22 },
    { wch: 30 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Siswa');
  XLSX.writeFile(wb, 'template-impor-peserta-didik-pai.xlsx');
}

export async function parseExcelStudentFile(
  file: File
): Promise<Record<string, string>[]> {
  const ext = file.name.toLowerCase().split('.').pop() || '';
  if (!['xlsx', 'xls', 'csv'].includes(ext)) {
    throw new Error('Format berkas tidak didukung. Gunakan file .xlsx, .xls, atau .csv.');
  }
  if (file.size === 0) {
    throw new Error('Berkas kosong.');
  }
  if (file.size > MAX_EXCEL_IMPORT_BYTES) {
    throw new Error('Ukuran berkas melebihi batas maksimal 5 MB.');
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Berkas Excel tidak memiliki lembar kerja (sheet).');
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: '',
    raw: false,
  });

  if (rows.length === 0) {
    throw new Error('Tidak ada baris data yang ditemukan pada berkas.');
  }
  if (rows.length > MAX_EXCEL_IMPORT_ROWS) {
    throw new Error(
      `Jumlah baris (${rows.length}) melebihi batas maksimal ${MAX_EXCEL_IMPORT_ROWS} baris per impor.`
    );
  }

  return rows.map((row) => {
    const clean: Record<string, string> = {};
    for (const [key, val] of Object.entries(row)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      clean[key] = String(val ?? '').trim();
    }
    return clean;
  });
}

export function exportStudentsToExcel(
  students: Student[],
  classes: ClassRoom[],
  fileNameSuffix = 'semua'
): void {
  const classMap = new Map(classes.map((c) => [c.id, c.name]));

  const rows = students.map((stu, idx) => ({
    No: idx + 1,
    'Nama Lengkap': sanitizeExcelCell(stu.fullName),
    NIS: sanitizeExcelCell(stu.nis),
    NISN: sanitizeExcelCell(stu.nisn),
    'Jenis Kelamin': stu.gender,
    'Tempat Lahir': sanitizeExcelCell(stu.birthPlace),
    'Tanggal Lahir': sanitizeExcelCell(stu.birthDate),
    Kelas: sanitizeExcelCell(classMap.get(stu.currentClassId) || `Kelas ${stu.currentGrade}`),
    Status: STUDENT_STATUS_LABELS[stu.status],
    'Nama Wali': sanitizeExcelCell(stu.guardianName || ''),
    Catatan: sanitizeExcelCell(stu.notes || ''),
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 18 },
    { wch: 15 },
    { wch: 14 },
    { wch: 12 },
    { wch: 22 },
    { wch: 28 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Peserta Didik');
  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `peserta-didik-sdn3gw-${fileNameSuffix}-${today}.xlsx`);
}
