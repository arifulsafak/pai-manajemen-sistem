import { EVENT_CATEGORY_LABELS, ISO_DATE_PATTERN } from './constants';
import { countEventDays, validateAcademicEventForm } from './planningUtils';
import type {
  AcademicEvent,
  AcademicEventCategory,
  AcademicEventFormInput,
  SemesterType,
} from '../types';

export type AcademicEventImportStatus = 'valid' | 'duplicate' | 'error';

export type DuplicatePolicy = 'skip' | 'update';

export interface AcademicEventImportPreviewRow {
  rowNumber: number;
  status: AcademicEventImportStatus;
  duplicateSource?: 'database' | 'file';
  existingEventId?: string;
  input: AcademicEventFormInput;
  durationDays: number;
  messages: string[];
  rawTitle: string;
}

export interface AcademicEventImportSummary {
  total: number;
  valid: number;
  duplicateDb: number;
  duplicateFile: number;
  error: number;
}

export interface AcademicEventImportPreviewResult {
  rows: AcademicEventImportPreviewRow[];
  summary: AcademicEventImportSummary;
}

const INDONESIAN_MONTHS: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  agust: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatIso(year: number, month: number, day: number): string {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return '';
  }
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return '';
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return '';
  }
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function isValidCalendarIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map((part) => Number.parseInt(part, 10));
  return formatIso(y, m, d) === value;
}

function excelSerialToIso(serial: number): string {
  if (!Number.isFinite(serial)) return '';
  const whole = Math.floor(serial);
  // Excel 1900 leap-year bug: day 60 does not exist; practical dates sit well above 60.
  if (whole < 1 || whole === 60 || whole > 80_000) return '';
  const epochMs = whole < 60 ? Date.UTC(1899, 11, 31) : Date.UTC(1899, 11, 30);
  const dt = new Date(epochMs + whole * 86_400_000);
  return formatIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function normalizeExcelDateToIso(raw: unknown): string {
  if (raw === null || raw === undefined) return '';

  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return '';
    return formatIso(raw.getFullYear(), raw.getMonth() + 1, raw.getDate());
  }

  if (typeof raw === 'number') {
    return excelSerialToIso(raw);
  }

  const text = String(raw).trim();
  if (!text) return '';

  // Pure numeric Excel serial stored as text
  if (/^\d{4,5}(\.\d+)?$/.test(text)) {
    const num = Number.parseFloat(text);
    if (num >= 30_000 && num <= 80_000) {
      return excelSerialToIso(num);
    }
  }

  // ISO-like: YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD (optionally with trailing time)
  const isoMatch = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const year = Number.parseInt(isoMatch[1], 10);
    const month = Number.parseInt(isoMatch[2], 10);
    const day = Number.parseInt(isoMatch[3], 10);
    return formatIso(year, month, day);
  }

  // Local Indonesian format: DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
  const dmyMatch = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const day = Number.parseInt(dmyMatch[1], 10);
    const month = Number.parseInt(dmyMatch[2], 10);
    const year = Number.parseInt(dmyMatch[3], 10);
    return formatIso(year, month, day);
  }

  // Text date with Indonesian/English month name: e.g. "13 Juli 2026" or "17 Agt 2026"
  const wordMatch = text
    .toLowerCase()
    .replace(/,/g, '')
    .match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
  if (wordMatch) {
    const day = Number.parseInt(wordMatch[1], 10);
    const month = INDONESIAN_MONTHS[wordMatch[2]];
    const year = Number.parseInt(wordMatch[3], 10);
    if (month) return formatIso(year, month, day);
  }

  return '';
}

function normalizeToken(raw: unknown): string {
  return String(raw ?? '')
    .replace(/^\uFEFF/, '')
    .toLowerCase()
    .replace(/[_/\\.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeEventCategory(raw: unknown): AcademicEventCategory | null {
  const token = normalizeToken(raw);
  if (!token) return null;

  // Exact keys
  if (
    token === 'efektif' ||
    token === 'asesmen' ||
    token === 'libur' ||
    token === 'kegiatan' ||
    token === 'keagamaan' ||
    token === 'rapor'
  ) {
    return token;
  }

  // Exact Indonesian labels
  for (const [key, label] of Object.entries(EVENT_CATEGORY_LABELS) as [
    AcademicEventCategory,
    string,
  ][]) {
    if (normalizeToken(label) === token) return key;
  }

  // Practical synonyms used in Indonesian school calendars
  if (
    token.includes('libur') ||
    token.includes('cuti bersama')
  ) {
    return 'libur';
  }
  if (
    token.includes('rapor') ||
    token.includes('raport') ||
    token.includes('evaluasi') ||
    token.includes('pengolahan nilai')
  ) {
    return 'rapor';
  }
  if (
    token.includes('asesmen') ||
    token.includes('ujian') ||
    token.includes('sumatif') ||
    token.includes('formatif') ||
    token.includes('penilaian') ||
    /\b(sts|sas|pts|pas|sat|pat|anbk|tka)\b/.test(token)
  ) {
    return 'asesmen';
  }
  if (
    token.includes('keagamaan') ||
    token.includes('maulid') ||
    token.includes('isra') ||
    token.includes('ramadan') ||
    token.includes('ramadhan') ||
    token.includes('idul') ||
    token.includes('pesantren kilat') ||
    token.includes('halal bihalal') ||
    token.includes('qurban') ||
    token.includes('muharram') ||
    token.includes('hijriah') ||
    token.includes('hijriyah') ||
    token.includes('phbi') ||
    token.includes('manasik')
  ) {
    return 'keagamaan';
  }
  if (
    token.includes('efektif') ||
    token.includes('kbm') ||
    token.includes('awal masuk') ||
    token.includes('hari pertama masuk')
  ) {
    return 'efektif';
  }
  if (
    token.includes('kegiatan') ||
    token.includes('mpls') ||
    token.includes('upacara') ||
    token.includes('lomba') ||
    token.includes('class meeting') ||
    token.includes('pramuka') ||
    token.includes('outing')
  ) {
    return 'kegiatan';
  }

  return null;
}

export function normalizeSemester(
  raw: unknown,
  fallback: SemesterType
): SemesterType | null {
  const token = normalizeToken(raw);
  if (!token) return fallback;
  if (
    token === 'ganjil' ||
    token === 'gasal' ||
    token === '1' ||
    token === 'i' ||
    token === 'smt 1' ||
    token === 'semester 1' ||
    token === 'semester ganjil' ||
    token === 'semester i'
  ) {
    return 'ganjil';
  }
  if (
    token === 'genap' ||
    token === '2' ||
    token === 'ii' ||
    token === 'smt 2' ||
    token === 'semester 2' ||
    token === 'semester genap' ||
    token === 'semester ii'
  ) {
    return 'genap';
  }
  return null;
}

export function defaultAffectsTeachingForCategory(
  category: AcademicEventCategory
): boolean {
  return category === 'libur' || category === 'asesmen' || category === 'rapor';
}

export function normalizeAffectsTeaching(
  raw: unknown,
  category: AcademicEventCategory
): { value: boolean; invalid: boolean } {
  if (typeof raw === 'boolean') return { value: raw, invalid: false };
  if (typeof raw === 'number') {
    if (raw === 1) return { value: true, invalid: false };
    if (raw === 0) return { value: false, invalid: false };
    return { value: defaultAffectsTeachingForCategory(category), invalid: true };
  }

  const token = normalizeToken(raw);
  if (!token) {
    return { value: defaultAffectsTeachingForCategory(category), invalid: false };
  }
  if (
    token === 'ya' ||
    token === 'y' ||
    token === 'yes' ||
    token === 'true' ||
    token === '1' ||
    token === 'mengurangi' ||
    token === 'mengurangi jp' ||
    token === 'tidak ada kbm' ||
    token === 'libur'
  ) {
    return { value: true, invalid: false };
  }
  if (
    token === 'tidak' ||
    token === 'tdk' ||
    token === 't' ||
    token === 'no' ||
    token === 'n' ||
    token === 'false' ||
    token === '0' ||
    token === 'tidak mengurangi'
  ) {
    return { value: false, invalid: false };
  }
  return { value: defaultAffectsTeachingForCategory(category), invalid: true };
}

type CanonicalField =
  | 'semester'
  | 'category'
  | 'title'
  | 'startDate'
  | 'endDate'
  | 'affectsTeaching'
  | 'notes';

function mapHeaderToField(header: string): CanonicalField | null {
  const norm = normalizeToken(header);
  if (!norm) return null;

  if (norm === 'semester' || norm === 'smt') return 'semester';
  if (norm === 'kategori' || norm === 'category' || norm === 'jenis' || norm === 'jenis agenda') {
    return 'category';
  }
  if (
    norm === 'agenda kegiatan' ||
    norm === 'agenda' ||
    norm === 'judul' ||
    norm === 'judul agenda' ||
    norm === 'nama kegiatan' ||
    norm === 'kegiatan' ||
    norm === 'title' ||
    norm === 'event'
  ) {
    return 'title';
  }
  if (
    norm === 'tanggal mulai' ||
    norm === 'tgl mulai' ||
    norm === 'mulai' ||
    norm === 'start date' ||
    norm === 'start' ||
    norm === 'tanggal' ||
    norm === 'tgl'
  ) {
    return 'startDate';
  }
  if (
    norm === 'tanggal selesai' ||
    norm === 'tgl selesai' ||
    norm === 'selesai' ||
    norm === 'tanggal akhir' ||
    norm === 'tgl akhir' ||
    norm === 'akhir' ||
    norm === 'end date' ||
    norm === 'end'
  ) {
    return 'endDate';
  }
  if (
    norm === 'kurangi jam efektif' ||
    norm === 'mengurangi jam efektif' ||
    norm === 'kurangi jp' ||
    norm === 'mengurangi jp' ||
    norm === 'kurangi jam' ||
    norm === 'affects teaching' ||
    norm === 'non efektif'
  ) {
    return 'affectsTeaching';
  }
  if (norm === 'catatan' || norm === 'keterangan' || norm === 'notes' || norm === 'note') {
    return 'notes';
  }

  return null;
}

function buildDuplicateKey(
  title: string,
  startDate: string,
  endDate: string,
  semester: SemesterType
): string {
  const normalizedTitle = title.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${normalizedTitle}|${startDate}|${endDate}|${semester}`;
}

export function extractAcademicEventColumns(
  rawRow: Record<string, unknown>
): Partial<Record<CanonicalField, unknown>> {
  const mapped: Partial<Record<CanonicalField, unknown>> = {};
  for (const [key, value] of Object.entries(rawRow)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    const field = mapHeaderToField(key);
    if (!field) continue;
    // Prefer first non-empty alias if duplicate columns exist
    if (mapped[field] === undefined || String(mapped[field] ?? '').trim() === '') {
      mapped[field] = value;
    }
  }
  return mapped;
}

export function buildAcademicEventImportPreview(
  rawRows: Array<Record<string, unknown>>,
  existingEvents: AcademicEvent[],
  defaultSemester: SemesterType
): AcademicEventImportPreviewResult {
  const existingMap = new Map<string, AcademicEvent>();
  for (const ev of existingEvents) {
    existingMap.set(buildDuplicateKey(ev.title, ev.startDate, ev.endDate, ev.semester), ev);
  }

  const seenInFile = new Set<string>();
  const rows: AcademicEventImportPreviewRow[] = [];
  const summary: AcademicEventImportSummary = {
    total: 0,
    valid: 0,
    duplicateDb: 0,
    duplicateFile: 0,
    error: 0,
  };

  rawRows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2; // Excel row 1 is header
    const cols = extractAcademicEventColumns(rawRow);

    const hasAnyValue = Object.values(cols).some(
      (v) => v !== null && v !== undefined && String(v).trim() !== ''
    );
    if (!hasAnyValue) return;

    summary.total += 1;
    const messages: string[] = [];

    const rawTitle = String(cols.title ?? '').trim();
    const rawNotes = String(cols.notes ?? '').trim();

    const parsedSemester = normalizeSemester(cols.semester, defaultSemester);
    const semester: SemesterType = parsedSemester ?? defaultSemester;
    if (!parsedSemester) {
      messages.push(
        `Semester "${String(cols.semester ?? '').trim()}" tidak dikenali (gunakan Ganjil atau Genap).`
      );
    }

    const rawCategoryText = String(cols.category ?? '').trim();
    const parsedCategory = normalizeEventCategory(cols.category);
    const category: AcademicEventCategory = parsedCategory ?? 'kegiatan';
    if (!rawCategoryText) {
      messages.push('Kategori wajib diisi (Hari Efektif, Asesmen / Ujian, Hari Libur, Kegiatan Sekolah, Kegiatan Keagamaan, atau Rapor / Evaluasi).');
    } else if (!parsedCategory) {
      messages.push(`Kategori "${rawCategoryText}" tidak dikenali.`);
    }

    const rawStartText = String(cols.startDate ?? '').trim();
    const startDate = normalizeExcelDateToIso(cols.startDate);
    if (!rawStartText) {
      messages.push('Tanggal mulai wajib diisi.');
    } else if (!startDate) {
      messages.push(`Tanggal mulai "${rawStartText}" tidak valid (gunakan YYYY-MM-DD atau DD/MM/YYYY).`);
    }

    const rawEndText = String(cols.endDate ?? '').trim();
    let endDate = '';
    if (!rawEndText) {
      endDate = startDate;
    } else {
      endDate = normalizeExcelDateToIso(cols.endDate);
      if (!endDate) {
        messages.push(`Tanggal selesai "${rawEndText}" tidak valid (gunakan YYYY-MM-DD atau DD/MM/YYYY).`);
      }
    }

    const affectsParsed = normalizeAffectsTeaching(cols.affectsTeaching, category);
    if (affectsParsed.invalid) {
      messages.push(
        `Kolom Kurangi Jam Efektif "${String(cols.affectsTeaching ?? '').trim()}" tidak dikenali (gunakan Ya atau Tidak).`
      );
    }

    const input: AcademicEventFormInput = {
      title: rawTitle,
      category,
      semester,
      startDate,
      endDate,
      affectsTeaching: affectsParsed.value,
      notes: rawNotes,
    };

    const validation = validateAcademicEventForm(input);
    if (!validation.valid) {
      for (const [field, msg] of Object.entries(validation.errors)) {
        // Avoid duplicating start/end date parse errors already explained above
        if (field === 'startDate' && !startDate) continue;
        if (field === 'endDate' && !endDate) continue;
        if (field === 'category' && !parsedCategory) continue;
        if (field === 'semester' && !parsedSemester) continue;
        messages.push(msg);
      }
    } else if (!isValidCalendarIsoDate(startDate) || !isValidCalendarIsoDate(endDate)) {
      messages.push('Tanggal tidak ada pada kalender.');
    }

    const durationDays =
      startDate && endDate && isValidCalendarIsoDate(startDate) && isValidCalendarIsoDate(endDate)
        ? countEventDays(startDate, endDate)
        : 0;

    if (messages.length > 0) {
      summary.error += 1;
      rows.push({
        rowNumber,
        status: 'error',
        input,
        durationDays,
        messages,
        rawTitle,
      });
      return;
    }

    const dupKey = buildDuplicateKey(input.title, input.startDate, input.endDate, input.semester);
    if (seenInFile.has(dupKey)) {
      summary.duplicateFile += 1;
      rows.push({
        rowNumber,
        status: 'duplicate',
        duplicateSource: 'file',
        input,
        durationDays,
        messages: ['Duplikat dengan baris lain di dalam berkas ini (akan dilewati).'],
        rawTitle,
      });
      return;
    }
    seenInFile.add(dupKey);

    const existing = existingMap.get(dupKey);
    if (existing) {
      summary.duplicateDb += 1;
      rows.push({
        rowNumber,
        status: 'duplicate',
        duplicateSource: 'database',
        existingEventId: existing.id,
        input,
        durationDays,
        messages: ['Sudah terdaftar pada kalender tahun ajaran ini.'],
        rawTitle,
      });
      return;
    }

    summary.valid += 1;
    rows.push({
      rowNumber,
      status: 'valid',
      input,
      durationDays,
      messages: [],
      rawTitle,
    });
  });

  return { rows, summary };
}

export function extractYearRangeFromLabel(yearName: string): {
  startYear: number;
  endYear: number;
} {
  const match = yearName.match(/(\d{4})\s*\/\s*(\d{4})/);
  if (match) {
    const startYear = Number.parseInt(match[1], 10);
    const endYear = Number.parseInt(match[2], 10);
    if (startYear >= 2000 && startYear <= 2099 && endYear >= startYear) {
      return { startYear, endYear };
    }
  }
  const currentYear = new Date().getFullYear();
  return { startYear: currentYear, endYear: currentYear + 1 };
}
