import * as XLSX from 'xlsx';
import {
  DAY_OF_WEEK_LABELS,
  EVENT_CATEGORY_LABELS,
  LESSON_MODULE_STATUS_LABELS,
  MAX_EXCEL_IMPORT_BYTES,
  MAX_EXCEL_IMPORT_ROWS,
  ROMAN_GRADE,
} from './constants';
import { sanitizeExcelCell } from './studentUtils';
import { extractYearRangeFromLabel } from './academicEventImportUtils';
import { countEventDays, type GradeJpDistribution } from './planningUtils';
import type {
  AcademicEvent,
  CurriculumItem,
  LearningObjective,
  LessonModule,
  TeachingSchedule,
} from '../types';

function safeFileSlug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'ta';
}

export function exportAcademicEventsToExcel(
  events: AcademicEvent[],
  yearName: string
): void {
  const rows = events.map((ev, idx) => ({
    No: idx + 1,
    Semester: ev.semester === 'ganjil' ? 'Ganjil' : 'Genap',
    Kategori: EVENT_CATEGORY_LABELS[ev.category],
    'Agenda / Kegiatan': sanitizeExcelCell(ev.title),
    'Tanggal Mulai': sanitizeExcelCell(ev.startDate),
    'Tanggal Selesai': sanitizeExcelCell(ev.endDate),
    'Durasi (Hari)': countEventDays(ev.startDate, ev.endDate),
    'Kurangi Jam Efektif': ev.affectsTeaching ? 'Ya' : 'Tidak',
    Catatan: sanitizeExcelCell(ev.notes || ''),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 10 },
    { wch: 20 },
    { wch: 36 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
    { wch: 30 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Kalender Akademik');
  XLSX.writeFile(wb, `kalender-akademik-pai-${safeFileSlug(yearName)}.xlsx`);
}

export function downloadAcademicEventTemplate(yearName: string): void {
  const { startYear, endYear } = extractYearRangeFromLabel(yearName);

  const templateRows = [
    {
      Semester: 'Ganjil',
      Kategori: EVENT_CATEGORY_LABELS.efektif,
      'Agenda / Kegiatan': 'Hari Efektif Awal Semester Ganjil (Contoh)',
      'Tanggal Mulai': `${startYear}-07-13`,
      'Tanggal Selesai': `${startYear}-07-18`,
      'Kurangi Jam Efektif': 'Tidak',
      Catatan: 'Sesuaikan tanggal dengan kalender pendidikan resmi sekolah/dinas.',
    },
    {
      Semester: 'Ganjil',
      Kategori: EVENT_CATEGORY_LABELS.keagamaan,
      'Agenda / Kegiatan': 'Peringatan Maulid Nabi Muhammad SAW (Contoh)',
      'Tanggal Mulai': `${startYear}-08-25`,
      'Tanggal Selesai': `${startYear}-08-25`,
      'Kurangi Jam Efektif': 'Tidak',
      Catatan: 'Kegiatan keagamaan SDN 3 Genteng Wetan.',
    },
    {
      Semester: 'Ganjil',
      Kategori: EVENT_CATEGORY_LABELS.asesmen,
      'Agenda / Kegiatan': 'Asesmen Sumatif Tengah Semester (STS) Ganjil (Contoh)',
      'Tanggal Mulai': `${startYear}-09-21`,
      'Tanggal Selesai': `${startYear}-09-26`,
      'Kurangi Jam Efektif': 'Ya',
      Catatan: 'Ganti atau hapus baris contoh ini sebelum mengunggah.',
    },
    {
      Semester: 'Genap',
      Kategori: EVENT_CATEGORY_LABELS.libur,
      'Agenda / Kegiatan': 'Libur Akhir Tahun Ajaran (Contoh)',
      'Tanggal Mulai': `${endYear}-06-22`,
      'Tanggal Selesai': `${endYear}-06-27`,
      'Kurangi Jam Efektif': 'Ya',
      Catatan: 'Libur semester genap sesuai kalender dinas.',
    },
  ];

  const wsTemplate = XLSX.utils.json_to_sheet(templateRows);
  wsTemplate['!cols'] = [
    { wch: 11 },
    { wch: 22 },
    { wch: 46 },
    { wch: 15 },
    { wch: 15 },
    { wch: 20 },
    { wch: 44 },
  ];

  const guideRows = [
    {
      Kolom: 'Semester',
      Aturan: 'Wajib/Opsional (jika kosong mengikuti semester default pada aplikasi)',
      'Nilai yang Didukung': 'Ganjil, Genap',
    },
    {
      Kolom: 'Kategori',
      Aturan: 'Wajib diisi sesuai salah satu kategori agenda',
      'Nilai yang Didukung': Object.entries(EVENT_CATEGORY_LABELS)
        .map(([key, label]) => `${label} (${key})`)
        .join('; '),
    },
    {
      Kolom: 'Agenda / Kegiatan',
      Aturan: 'Wajib diisi, panjang 3–160 karakter',
      'Nilai yang Didukung': 'Teks bebas tanpa awalan formula (=, +, -, @)',
    },
    {
      Kolom: 'Tanggal Mulai',
      Aturan: 'Wajib diisi dengan tanggal kalender yang valid',
      'Nilai yang Didukung': 'YYYY-MM-DD (disarankan), DD/MM/YYYY, DD-MM-YYYY, atau sel tanggal Excel',
    },
    {
      Kolom: 'Tanggal Selesai',
      Aturan: 'Opsional (jika kosong otomatis sama dengan Tanggal Mulai); tidak boleh < Tanggal Mulai',
      'Nilai yang Didukung': 'YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, atau sel tanggal Excel',
    },
    {
      Kolom: 'Kurangi Jam Efektif',
      Aturan: 'Opsional (jika kosong: Ya untuk Libur/Asesmen/Rapor, Tidak untuk lainnya)',
      'Nilai yang Didukung': 'Ya atau Tidak',
    },
    {
      Kolom: 'Catatan',
      Aturan: 'Opsional, maksimal 400 karakter',
      'Nilai yang Didukung': 'Keterangan tambahan / sumber kalender pendidikan',
    },
    {
      Kolom: 'Penting',
      Aturan: 'Baris contoh pada sheet "Template Kalender" boleh diedit atau dihapus sebelum diunggah',
      'Nilai yang Didukung': `Maksimal ${MAX_EXCEL_IMPORT_ROWS} baris per file (maks 5 MB, .xlsx / .xls / .csv)`,
    },
  ];

  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide['!cols'] = [
    { wch: 22 },
    { wch: 48 },
    { wch: 64 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsTemplate, 'Template Kalender');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk & Kode');
  XLSX.writeFile(wb, `template-kalender-akademik-pai-${safeFileSlug(yearName)}.xlsx`);
}

export async function parseAcademicEventExcelFile(
  file: File
): Promise<Array<Record<string, unknown>>> {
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
  if (workbook.SheetNames.length === 0) {
    throw new Error('Berkas Excel tidak memiliki lembar kerja (sheet).');
  }

  const preferredSheet =
    workbook.SheetNames.find((name) => {
      const lower = name.trim().toLowerCase();
      return lower === 'template kalender' || lower === 'kalender akademik';
    }) || workbook.SheetNames[0];

  const worksheet = workbook.Sheets[preferredSheet];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: '',
    raw: true,
  });

  if (rawRows.length === 0) {
    throw new Error('Tidak ada baris data yang ditemukan pada berkas.');
  }

  const sanitizedRows = rawRows.map((row) => {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(row)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      clean[key] = typeof val === 'string' ? val.trim() : val;
    }
    return clean;
  });

  const nonEmptyCount = sanitizedRows.filter((row) =>
    Object.values(row).some((val) => val !== null && val !== undefined && String(val).trim() !== '')
  ).length;

  if (nonEmptyCount === 0) {
    throw new Error('Tidak ada baris data yang berisi agenda pada berkas.');
  }
  if (nonEmptyCount > MAX_EXCEL_IMPORT_ROWS) {
    throw new Error(
      `Jumlah baris (${nonEmptyCount}) melebihi batas maksimal ${MAX_EXCEL_IMPORT_ROWS} baris per impor.`
    );
  }

  return sanitizedRows;
}

export function exportSchedulesToExcel(
  schedules: TeachingSchedule[],
  distribution: GradeJpDistribution[],
  yearName: string
): void {
  const wb = XLSX.utils.book_new();

  const schedRows = schedules.map((s, idx) => ({
    No: idx + 1,
    Semester: s.semester === 'ganjil' ? 'Ganjil' : 'Genap',
    Hari: DAY_OF_WEEK_LABELS[s.dayOfWeek] || String(s.dayOfWeek),
    'Jam Mulai': sanitizeExcelCell(s.startTime),
    'Jam Selesai': sanitizeExcelCell(s.endTime),
    Kelas: sanitizeExcelCell(s.className),
    Fase: s.phase,
    'Jumlah JP': s.jpCount,
    Ruang: sanitizeExcelCell(s.room || ''),
    Catatan: sanitizeExcelCell(s.notes || ''),
  }));
  const ws1 = XLSX.utils.json_to_sheet(schedRows);
  ws1['!cols'] = [
    { wch: 5 },
    { wch: 10 },
    { wch: 10 },
    { wch: 11 },
    { wch: 11 },
    { wch: 14 },
    { wch: 7 },
    { wch: 10 },
    { wch: 16 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'Jadwal Mengajar');

  const distRows = distribution.map((d) => ({
    Kelas: `Kelas ${ROMAN_GRADE[d.grade] || d.grade}`,
    'Slot Jadwal': d.scheduleSlotCount,
    'JP/Minggu': d.weeklyScheduleJp,
    'JP TP/ATP': d.tpJp,
    'JP Prota': d.protaJp,
    'JP Prosem': d.prosemJp,
    'Jml Modul Ajar': d.moduleCount,
    'JP Modul Ajar': d.moduleJp,
    'Jml Materi': d.materialCount,
  }));
  const ws2 = XLSX.utils.json_to_sheet(distRows);
  ws2['!cols'] = [
    { wch: 12 },
    { wch: 12 },
    { wch: 11 },
    { wch: 11 },
    { wch: 11 },
    { wch: 11 },
    { wch: 14 },
    { wch: 13 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, ws2, 'Distribusi JP');

  XLSX.writeFile(wb, `jadwal-dan-distribusi-jp-pai-${safeFileSlug(yearName)}.xlsx`);
}

export function exportLessonModulesToExcel(
  modules: LessonModule[],
  cps: CurriculumItem[],
  tps: LearningObjective[],
  yearName: string
): void {
  const cpMap = new Map(cps.map((c) => [c.id, c.code]));
  const tpMap = new Map(tps.map((t) => [t.id, t.code]));

  const rows = modules.map((m, idx) => ({
    No: idx + 1,
    Kode: sanitizeExcelCell(m.code),
    'Judul Modul Ajar': sanitizeExcelCell(m.title),
    Status: LESSON_MODULE_STATUS_LABELS[m.status],
    Fase: m.phase,
    Kelas: ROMAN_GRADE[m.grade] || String(m.grade),
    Semester: m.semester === 'ganjil' ? 'Ganjil' : 'Genap',
    'Kode CP': sanitizeExcelCell(cpMap.get(m.curriculumItemId) || ''),
    'Kode TP': sanitizeExcelCell(tpMap.get(m.learningObjectiveId) || ''),
    'Alokasi JP': m.jpAllocation,
    Pertemuan: m.meetingCount,
    'Tujuan Pembelajaran': sanitizeExcelCell(m.learningGoal),
    'Ringkasan Materi': sanitizeExcelCell(m.materialSummary),
    Pendahuluan: sanitizeExcelCell(m.openingActivity),
    Inti: sanitizeExcelCell(m.coreActivity),
    Penutup: sanitizeExcelCell(m.closingActivity),
    Asesmen: sanitizeExcelCell(m.assessmentPlan),
    Diferensiasi: sanitizeExcelCell(m.differentiation),
    'Pembelajaran Mendalam': sanitizeExcelCell(m.deepLearning),
    'Tema KBC': sanitizeExcelCell(m.loveCurriculumThemes.join('; ')),
    'Implementasi KBC': sanitizeExcelCell(m.loveCurriculumNotes),
    Refleksi: sanitizeExcelCell(m.reflection),
    'Dokumen Sumber': sanitizeExcelCell(m.sourceDocument),
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 30 },
    { wch: 11 },
    { wch: 7 },
    { wch: 8 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 10 },
    { wch: 10 },
    { wch: 36 },
    { wch: 32 },
    { wch: 32 },
    { wch: 44 },
    { wch: 32 },
    { wch: 36 },
    { wch: 32 },
    { wch: 36 },
    { wch: 28 },
    { wch: 34 },
    { wch: 30 },
    { wch: 26 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Modul Ajar PAI');
  XLSX.writeFile(wb, `modul-ajar-pai-${safeFileSlug(yearName)}.xlsx`);
}
