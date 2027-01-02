import * as XLSX from 'xlsx';
import {
  MAX_EXCEL_IMPORT_BYTES,
  MAX_EXCEL_IMPORT_ROWS,
  ROMAN_GRADE,
} from './constants';
import { sanitizeExcelCell } from './studentUtils';
import type {
  CurriculumItem,
  LearningObjective,
  LearningPlan,
  MaterialItem,
  PlanType,
} from '../types';

export function downloadCpImportTemplate(): void {
  // Structural headers only — intentionally leaves CP text empty so no regulation is fabricated.
  const rows = [
    {
      Fase: 'A',
      'Elemen PAI': "Al-Qur'an dan Hadis",
      'Kode CP': '',
      'Uraian CP': '',
      'Dokumen Sumber': '',
      'Tautan Sumber': '',
      Catatan: '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 8 },
    { wch: 26 },
    { wch: 14 },
    { wch: 52 },
    { wch: 32 },
    { wch: 30 },
    { wch: 24 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template CP');
  XLSX.writeFile(wb, 'template-impor-cp-pai.xlsx');
}

export function downloadTpImportTemplate(): void {
  const rows = [
    {
      'Kode CP': '',
      Kelas: 'IV',
      'Kode TP': '',
      'Tujuan Pembelajaran': '',
      'Urutan ATP': '1',
      Semester: 'Ganjil',
      'Alokasi JP': '3',
      Referensi: '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 50 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 28 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template TP ATP');
  XLSX.writeFile(wb, 'template-impor-tp-atp-pai.xlsx');
}

function appendTpReferenceSheet(
  wb: XLSX.WorkBook,
  tps: LearningObjective[]
): void {
  if (tps.length === 0) return;
  const refRows = tps.map((tp) => ({
    'Kode TP': sanitizeExcelCell(tp.code),
    Kelas: ROMAN_GRADE[tp.grade] || String(tp.grade),
    Fase: tp.phase,
    Semester: tp.semester === 'ganjil' ? 'Ganjil' : 'Genap',
    'Alokasi JP': tp.jpAllocation,
    'Rumusan TP': sanitizeExcelCell(tp.description),
  }));
  const refWs = XLSX.utils.json_to_sheet(refRows);
  refWs['!cols'] = [
    { wch: 14 },
    { wch: 8 },
    { wch: 7 },
    { wch: 10 },
    { wch: 11 },
    { wch: 56 },
  ];
  XLSX.utils.book_append_sheet(wb, refWs, 'Referensi TP');
}

export function downloadMaterialImportTemplate(tps: LearningObjective[] = []): void {
  const sampleTp = tps[0];
  const rows = [
    {
      'Kode TP': sampleTp ? sanitizeExcelCell(sampleTp.code) : '',
      Kelas: sampleTp ? ROMAN_GRADE[sampleTp.grade] || String(sampleTp.grade) : 'IV',
      'Judul Materi': '',
      Ringkasan: '',
      'Alokasi JP': sampleTp ? String(sampleTp.jpAllocation) : '3',
      'Referensi Sumber': '',
      'Tautan Sumber': '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 8 },
    { wch: 32 },
    { wch: 46 },
    { wch: 12 },
    { wch: 28 },
    { wch: 30 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Materi');
  appendTpReferenceSheet(wb, tps);
  XLSX.writeFile(wb, 'template-impor-materi-pai.xlsx');
}

export function downloadPlanImportTemplate(
  planType: PlanType,
  tps: LearningObjective[] = []
): void {
  const sampleTp = tps[0];
  const isProsem = planType === 'prosem';
  const rows = [
    {
      'Kode TP': sampleTp ? sanitizeExcelCell(sampleTp.code) : '',
      Kelas: sampleTp ? ROMAN_GRADE[sampleTp.grade] || String(sampleTp.grade) : 'IV',
      'Materi / Pokok Bahasan': '',
      'Alokasi JP': sampleTp && sampleTp.jpAllocation > 0 ? String(sampleTp.jpAllocation) : '3',
      Bulan: isProsem ? (sampleTp?.semester === 'genap' ? 'Januari' : 'Juli') : '',
      'Rentang Pekan': isProsem ? 'M1-M2' : '',
      Catatan: '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 8 },
    { wch: 36 },
    { wch: 12 },
    { wch: 14 },
    { wch: 16 },
    { wch: 28 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, isProsem ? 'Template Prosem' : 'Template Prota');
  appendTpReferenceSheet(wb, tps);
  XLSX.writeFile(wb, `template-impor-${planType}-pai.xlsx`);
}

export async function parseCurriculumExcelFile(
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

function safeFileSlug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'ta';
}

export function exportCpToExcel(items: CurriculumItem[], yearName: string): void {
  const rows = items.map((item, idx) => ({
    No: idx + 1,
    Fase: item.phase,
    'Elemen PAI': sanitizeExcelCell(item.element),
    'Kode CP': sanitizeExcelCell(item.code),
    'Uraian CP': sanitizeExcelCell(item.cpText),
    'Dokumen Sumber': sanitizeExcelCell(item.sourceDocument),
    'Tautan Sumber': sanitizeExcelCell(item.sourceUrl || ''),
    Catatan: sanitizeExcelCell(item.notes || ''),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 8 },
    { wch: 24 },
    { wch: 14 },
    { wch: 56 },
    { wch: 32 },
    { wch: 30 },
    { wch: 24 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'CP & Elemen PAI');
  XLSX.writeFile(wb, `cp-pai-${safeFileSlug(yearName)}.xlsx`);
}

export function exportTpToExcel(
  tps: LearningObjective[],
  cps: CurriculumItem[],
  yearName: string
): void {
  const cpMap = new Map(cps.map((c) => [c.id, c.code]));
  const rows = tps.map((tp, idx) => ({
    No: idx + 1,
    'Urutan ATP': tp.atpOrder,
    Fase: tp.phase,
    Kelas: ROMAN_GRADE[tp.grade] || String(tp.grade),
    Semester: tp.semester === 'ganjil' ? 'Ganjil' : 'Genap',
    'Kode CP': sanitizeExcelCell(cpMap.get(tp.curriculumItemId) || ''),
    'Elemen PAI': sanitizeExcelCell(tp.element),
    'Kode TP': sanitizeExcelCell(tp.code),
    'Tujuan Pembelajaran': sanitizeExcelCell(tp.description),
    'Alokasi JP': tp.jpAllocation,
    Referensi: sanitizeExcelCell(tp.sourceReference || ''),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 11 },
    { wch: 7 },
    { wch: 8 },
    { wch: 10 },
    { wch: 14 },
    { wch: 22 },
    { wch: 14 },
    { wch: 54 },
    { wch: 11 },
    { wch: 26 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'TP & ATP PAI');
  XLSX.writeFile(wb, `tp-atp-pai-${safeFileSlug(yearName)}.xlsx`);
}

export function exportMaterialsToExcel(
  materials: MaterialItem[],
  tps: LearningObjective[],
  yearName: string
): void {
  const tpMap = new Map(tps.map((t) => [t.id, t.code]));
  const rows = materials.map((mat, idx) => ({
    No: idx + 1,
    Fase: mat.phase,
    Kelas: ROMAN_GRADE[mat.grade] || String(mat.grade),
    Semester: mat.semester === 'ganjil' ? 'Ganjil' : 'Genap',
    'Kode TP': sanitizeExcelCell(tpMap.get(mat.learningObjectiveId) || ''),
    'Judul Materi': sanitizeExcelCell(mat.title),
    Ringkasan: sanitizeExcelCell(mat.summary),
    'Alokasi JP': mat.jpAllocation,
    'Referensi Sumber': sanitizeExcelCell(mat.resourceRef || ''),
    'Tautan Sumber': sanitizeExcelCell(mat.resourceUrl || ''),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 7 },
    { wch: 8 },
    { wch: 10 },
    { wch: 14 },
    { wch: 30 },
    { wch: 46 },
    { wch: 11 },
    { wch: 26 },
    { wch: 28 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Materi PAI');
  XLSX.writeFile(wb, `materi-pai-${safeFileSlug(yearName)}.xlsx`);
}

export function exportPlansToExcel(
  plans: LearningPlan[],
  tps: LearningObjective[],
  planType: PlanType,
  yearName: string
): void {
  const tpMap = new Map(tps.map((t) => [t.id, t.code]));
  const rows = plans.map((plan, idx) => ({
    No: idx + 1,
    Jenis: planType === 'prota' ? 'Prota' : 'Prosem',
    Fase: plan.phase,
    Kelas: ROMAN_GRADE[plan.grade] || String(plan.grade),
    Semester: plan.semester === 'ganjil' ? 'Ganjil' : 'Genap',
    'Kode TP': sanitizeExcelCell(tpMap.get(plan.learningObjectiveId) || ''),
    'Materi / Pokok Bahasan': sanitizeExcelCell(plan.materialTitle),
    'Alokasi JP': plan.jpAllocation,
    Bulan: sanitizeExcelCell(plan.month),
    'Rentang Pekan': sanitizeExcelCell(plan.weekRange),
    Catatan: sanitizeExcelCell(plan.notes || ''),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 9 },
    { wch: 7 },
    { wch: 8 },
    { wch: 10 },
    { wch: 14 },
    { wch: 34 },
    { wch: 11 },
    { wch: 14 },
    { wch: 16 },
    { wch: 26 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, planType === 'prota' ? 'Prota PAI' : 'Prosem PAI');
  XLSX.writeFile(wb, `${planType}-pai-${safeFileSlug(yearName)}.xlsx`);
}
