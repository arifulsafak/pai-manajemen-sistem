import { ISO_DATE_PATTERN } from './constants';
import { ATTITUDE_ASPECTS } from './attitudeConstants';
import { QURAN_SURAHS, getSurahMeta, isValidVerseRange } from './quranSurahs';
import { isSummativeAssessment } from './summativeGradeUtils';
import type {
  Assessment,
  AttitudeAspectCode,
  AttitudeObservation,
  AttendanceSession,
  ClassRoom,
  DisciplineRecord,
  GradeImportCategory,
  GradeImportColumnMapping,
  GradeImportPreviewRow,
  HabituationParticipationStatus,
  HabituationRecord,
  Score,
  SemesterType,
  Student,
  TahfidzRecord,
} from '../types';

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 500;

export const GRADE_IMPORT_CATEGORIES: GradeImportCategory[] = [
  'sumatif',
  'praktik',
  'proyek',
  'sikap',
  'kedisiplinan',
  'tahfidz',
  'pembiasaan',
  'rekap_kelas',
];

export const GRADE_IMPORT_ASSESSMENT_CATEGORIES: GradeImportCategory[] = [
  'sumatif',
  'praktik',
  'proyek',
  'rekap_kelas',
];

export const GRADE_IMPORT_CATEGORY_LABELS: Record<GradeImportCategory, string> = {
  sumatif: 'Nilai Sumatif',
  praktik: 'Nilai Praktik / Unjuk Kerja',
  proyek: 'Nilai Proyek / Portofolio',
  sikap: 'Observasi Sikap (KI-1 & KI-2)',
  kedisiplinan: 'Kedisiplinan & Kehadiran',
  tahfidz: 'Tahfidz / Hafalan Surat Pendek',
  pembiasaan: 'Pembiasaan Keagamaan',
  rekap_kelas: 'Rekap Nilai Kelas',
};

export const GRADE_IMPORT_CATEGORY_DESCRIPTIONS: Record<GradeImportCategory, string> = {
  sumatif: 'Ulangan harian, sumatif lingkup materi, STS, atau SAS dari Excel/ChatGPT.',
  praktik: 'Penilaian praktik ibadah, bacaan Al-Qur’an, wudu, salat, atau unjuk kerja.',
  proyek: 'Penilaian proyek, karya poster, atau portofolio peserta didik.',
  sikap: 'Catatan observasi sikap spiritual & sosial (skala 1–4 atau BTD + bukti faktual).',
  kedisiplinan: 'Rekap hadir/sakit/izin/alpha, keterlambatan, dan skor ketertiban (1–4 / BTD).',
  tahfidz: 'Setoran hafalan surah pendek dengan rentang ayat tervalidasi & 5 skor rubrik (1–4).',
  pembiasaan: 'Keaktifan pembiasaan keagamaan (salat Duha, doa pagi, infak, literasi Al-Qur’an).',
  rekap_kelas: 'Rekap nilai akhir akademik kelas dari berkas spreadsheet eksternal.',
};

export const HABITUATION_ACTIVITY_PRESETS = [
  'Doa pagi sebelum belajar',
  'Salat Duha berjamaah',
  'Salat Zuhur berjamaah',
  'Tadarus / murajaah pagi',
  'Infak / sedekah Jumat',
  'Salam, senyum, sapa, sopan, santun (5S)',
  'Kebersihan musala & kelas',
] as const;

export const HABITUATION_STATUS_LABELS: Record<HabituationParticipationStatus, string> = {
  rutin: 'Rutin / Konsisten',
  sering: 'Sering',
  mulai: 'Mulai Mengikuti',
  perlu_bimbingan: 'Perlu Bimbingan',
  btd: 'Belum Ada Data (BTD)',
};

export const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function normalizeTextKey(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function sanitizeIdSegment(raw: string, maxLen = 32): string {
  return (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen) || 'x';
}

export function makeDisciplineDocId(
  academicYearId: string,
  semester: SemesterType,
  studentId: string,
  date: string
): string {
  return `dsc-${sanitizeIdSegment(academicYearId, 24)}-${semester}-${sanitizeIdSegment(studentId, 32)}-${sanitizeIdSegment(date, 10)}`.slice(
    0,
    128
  );
}

export function makeHabituationDocId(
  academicYearId: string,
  semester: SemesterType,
  studentId: string,
  activityName: string,
  date: string
): string {
  const actHash = simpleHexHash(normalizeTextKey(activityName)).slice(0, 8);
  return `hab-${sanitizeIdSegment(academicYearId, 20)}-${semester}-${sanitizeIdSegment(studentId, 28)}-${actHash}-${sanitizeIdSegment(date, 10)}`.slice(
    0,
    128
  );
}

function simpleHexHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function computeSimpleSourceHash(
  fileName: string,
  rows: Record<string, string>[]
): string {
  const sample = `${fileName.trim().toLowerCase()}|${rows.length}|${rows
    .slice(0, 30)
    .map((r) => Object.values(r).join(','))
    .join(';')}`;
  const h1 = simpleHexHash(sample);
  const h2 = simpleHexHash([...sample].reverse().join(''));
  return `fnv-${rows.length}-${h1}${h2}`.slice(0, 120);
}

export function isBtdToken(raw: string): boolean {
  const norm = normalizeTextKey(raw);
  return (
    norm === 'btd' ||
    norm === 'belum ada data' ||
    norm === 'belum teramati' ||
    norm === 'n a' ||
    norm === 'na' ||
    raw.trim() === '-' ||
    raw.trim() === '—'
  );
}

export interface FlexibleNumberResult {
  ok: boolean;
  value: number | null;
  isEmpty: boolean;
  isBtd: boolean;
  error?: string;
}

export function parseFlexibleNumber(raw: unknown): FlexibleNumberResult {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null, isEmpty: true, isBtd: false };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { ok: false, value: null, isEmpty: false, isBtd: false, error: 'Angka tidak valid.' };
    }
    return { ok: true, value: Math.round(raw * 100) / 100, isEmpty: false, isBtd: false };
  }
  const str = String(raw).trim();
  if (!str) {
    return { ok: true, value: null, isEmpty: true, isBtd: false };
  }
  if (isBtdToken(str)) {
    return { ok: true, value: null, isEmpty: false, isBtd: true };
  }
  if (!/^-?\d+([.,]\d+)?$/.test(str)) {
    return {
      ok: false,
      value: null,
      isEmpty: false,
      isBtd: false,
      error: `Format angka tidak valid: "${str}"`,
    };
  }
  const num = Number(str.replace(',', '.'));
  if (!Number.isFinite(num)) {
    return {
      ok: false,
      value: null,
      isEmpty: false,
      isBtd: false,
      error: `Format angka tidak valid: "${str}"`,
    };
  }
  return { ok: true, value: Math.round(num * 100) / 100, isEmpty: false, isBtd: false };
}

export function parseFlexibleInteger(
  raw: unknown,
  min: number,
  max: number
): FlexibleNumberResult {
  const parsed = parseFlexibleNumber(raw);
  if (!parsed.ok || parsed.isEmpty || parsed.isBtd || parsed.value === null) {
    return parsed;
  }
  if (!Number.isInteger(parsed.value)) {
    return {
      ok: false,
      value: null,
      isEmpty: false,
      isBtd: false,
      error: `Harus bilangan bulat (${min}–${max}), diterima "${String(raw).trim()}"`,
    };
  }
  if (parsed.value < min || parsed.value > max) {
    return {
      ok: false,
      value: null,
      isEmpty: false,
      isBtd: false,
      error: `Nilai di luar rentang ${min}–${max} (diterima ${parsed.value})`,
    };
  }
  return parsed;
}

export function normalizeDateString(
  raw: unknown,
  fallbackDate: string
): { ok: boolean; value: string; error?: string } {
  if (raw === null || raw === undefined) {
    return { ok: true, value: fallbackDate };
  }
  const str = String(raw).trim();
  if (!str) {
    return { ok: true, value: fallbackDate };
  }
  if (ISO_DATE_PATTERN.test(str)) {
    return { ok: true, value: str };
  }
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3];
    const m = Number(month);
    const d = Number(day);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { ok: true, value: `${year}-${month}-${day}` };
    }
  }
  if (/^\d{5}$/.test(str)) {
    const serial = Number(str);
    if (serial >= 40000 && serial <= 60000) {
      const utcMs = Math.round((serial - 25569) * 86400 * 1000);
      const iso = new Date(utcMs).toISOString().slice(0, 10);
      if (ISO_DATE_PATTERN.test(iso)) {
        return { ok: true, value: iso };
      }
    }
  }
  return {
    ok: false,
    value: fallbackDate,
    error: `Format tanggal tidak valid: "${str}" (gunakan YYYY-MM-DD atau DD/MM/YYYY).`,
  };
}

export function normalizeSemesterToken(raw: string): SemesterType | null {
  const norm = normalizeTextKey(raw);
  if (!norm) return null;
  if (norm === 'ganjil' || norm === '1' || norm === 'sem 1' || norm === 'semester 1' || norm === 'odd') {
    return 'ganjil';
  }
  if (norm === 'genap' || norm === '2' || norm === 'sem 2' || norm === 'semester 2' || norm === 'even') {
    return 'genap';
  }
  return null;
}

export function resolveAspectCode(raw: string): AttitudeAspectCode | null {
  const norm = normalizeTextKey(raw);
  if (!norm) return null;
  for (const aspect of ATTITUDE_ASPECTS) {
    if (
      normalizeTextKey(aspect.code) === norm ||
      normalizeTextKey(aspect.label) === norm ||
      normalizeTextKey(aspect.shortLabel) === norm
    ) {
      return aspect.code;
    }
  }
  if (norm.includes('ibadah')) return 'ketaatan_beribadah';
  if (norm.includes('syukur')) return 'berperilaku_syukur';
  if (norm.includes('doa')) return 'berdoa';
  if (norm.includes('toleran')) return 'toleransi';
  if (norm.includes('jujur')) return 'jujur';
  if (norm.includes('disiplin')) return 'disiplin';
  if (norm.includes('tanggung')) return 'tanggung_jawab';
  if (norm.includes('santun') || norm.includes('sopan')) return 'santun';
  if (norm.includes('peduli')) return 'peduli';
  if (norm.includes('percaya diri') || norm === 'pd') return 'percaya_diri';
  return null;
}

export function resolveHabituationStatus(raw: string): HabituationParticipationStatus | null {
  const norm = normalizeTextKey(raw);
  if (!norm) return null;
  if (isBtdToken(raw)) return 'btd';
  if (norm.includes('rutin') || norm.includes('konsisten') || norm.includes('membudaya') || norm === '4') {
    return 'rutin';
  }
  if (norm.includes('sering') || norm.includes('bsh') || norm.includes('baik') || norm === '3') {
    return 'sering';
  }
  if (norm.includes('mulai') || norm.includes('kadang') || norm === '2') {
    return 'mulai';
  }
  if (norm.includes('bimbing') || norm.includes('pendamping') || norm.includes('jarang') || norm === '1') {
    return 'perlu_bimbingan';
  }
  return null;
}

export function resolveSurahNumber(raw: string): number | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^\d{1,3}$/.test(trimmed)) {
    const num = Number(trimmed);
    return getSurahMeta(num) ? num : null;
  }
  const leading = trimmed.match(/^(\d{1,3})\s*[.\-:]/);
  if (leading) {
    const num = Number(leading[1]);
    if (getSurahMeta(num)) return num;
  }
  const norm = normalizeTextKey(trimmed)
    .replace(/^q\s*s\s+/, '')
    .replace(/^qs\s+/, '')
    .replace(/^surah\s+/, '')
    .replace(/^surat\s+/, '')
    .trim();
  for (const s of QURAN_SURAHS) {
    const sNorm = normalizeTextKey(s.nameLatin);
    if (sNorm === norm) return s.surahNumber;
    if (sNorm.replace(/\s+/g, '') === norm.replace(/\s+/g, '')) return s.surahNumber;
  }
  return null;
}

const COLUMN_ALIAS_MAP: Record<keyof GradeImportColumnMapping, string[]> = {
  studentId: ['studentid', 'student id', 'id siswa', 'id peserta didik', 'idsiswa'],
  nis: ['nis', 'nomor induk', 'no induk'],
  nisn: ['nisn', 'nomor induk siswa nasional'],
  studentName: ['nama peserta didik', 'nama siswa', 'nama lengkap', 'nama', 'student name', 'full name'],
  className: ['kelas', 'nama kelas', 'class', 'rombel'],
  academicYear: ['tahun pelajaran', 'tahun ajaran', 'ta', 'academic year'],
  semester: ['semester', 'smt'],
  score: ['nilai akhir', 'nilai', 'skor', 'score', 'nilai sumatif', 'nilai praktik', 'nilai proyek', 'nilai kualitas', 'kualitas'],
  date: ['tanggal', 'tgl', 'date', 'tanggal observasi', 'tanggal setoran'],
  aspect: ['aspek sikap', 'aspek', 'kode aspek', 'indikator sikap'],
  indicator: ['indikator', 'butir indikator'],
  evidence: ['bukti faktual', 'bukti perilaku', 'bukti', 'deskripsi kejadian', 'kejadian'],
  surah: ['surah', 'surat', 'nama surah', 'nama surat', 'no surah'],
  startVerse: ['ayat awal', 'ayat mulai', 'mulai ayat', 'start verse'],
  endVerse: ['ayat akhir', 'ayat selesai', 'sampai ayat', 'end verse'],
  fluencyScore: ['kelancaran', 'skor kelancaran', 'lancar'],
  accuracyScore: ['ketepatan hafalan', 'ketepatan', 'skor ketepatan', 'tepat'],
  tajwidScore: ['tajwid', 'skor tajwid'],
  makhrajScore: ['makhraj', 'skor makhraj', 'makhorijul huruf'],
  adabScore: ['adab', 'skor adab'],
  hadir: ['hadir', 'h', 'jumlah hadir'],
  sakit: ['sakit', 's', 'jumlah sakit'],
  izin: ['izin', 'i', 'jumlah izin'],
  alpha: ['alpha', 'alpa', 'a', 'tanpa keterangan'],
  late: ['terlambat', 'telat', 'jumlah terlambat'],
  orderlinessScore: ['ketertiban', 'skor ketertiban', 'tertib'],
  agreementScore: ['kepatuhan', 'kepatuhan kesepakatan', 'kesepakatan kelas', 'skor kepatuhan'],
  activity: ['kegiatan', 'nama kegiatan', 'pembiasaan', 'jenis kegiatan'],
  participation: ['partisipasi', 'status partisipasi', 'keaktifan', 'status'],
  frequency: ['frekuensi', 'jumlah pelaksanaan', 'kali', 'freq'],
  notes: ['catatan', 'keterangan', 'ket', 'notes', 'deskripsi', 'umpan balik'],
};

export function detectColumnMapping(
  headers: string[],
  _category: GradeImportCategory
): GradeImportColumnMapping {
  const mapping: GradeImportColumnMapping = {};
  const normalizedHeaders = headers.map((h) => ({
    raw: h,
    norm: normalizeTextKey(h),
  }));
  const used = new Set<string>();

  for (const [field, aliases] of Object.entries(COLUMN_ALIAS_MAP) as Array<
    [keyof GradeImportColumnMapping, string[]]
  >) {
    for (const alias of aliases) {
      const hit = normalizedHeaders.find((h) => !used.has(h.raw) && h.norm === alias);
      if (hit) {
        mapping[field] = hit.raw;
        used.add(hit.raw);
        break;
      }
    }
  }

  for (const [field, aliases] of Object.entries(COLUMN_ALIAS_MAP) as Array<
    [keyof GradeImportColumnMapping, string[]]
  >) {
    if (mapping[field]) continue;
    for (const alias of aliases) {
      if (alias.length < 4) continue;
      const hit = normalizedHeaders.find((h) => !used.has(h.raw) && h.norm.includes(alias));
      if (hit) {
        mapping[field] = hit.raw;
        used.add(hit.raw);
        break;
      }
    }
  }

  return mapping;
}

export interface MappingFieldSpec {
  key: keyof GradeImportColumnMapping;
  label: string;
  required: boolean;
  hint?: string;
}

export function getExpectedMappingFields(category: GradeImportCategory): MappingFieldSpec[] {
  const identity: MappingFieldSpec[] = [
    { key: 'studentId', label: 'ID Siswa (studentId)', required: false, hint: 'Pencocokan paling akurat' },
    { key: 'nisn', label: 'NISN', required: false },
    { key: 'nis', label: 'NIS', required: false },
    { key: 'studentName', label: 'Nama Peserta Didik', required: false },
    { key: 'className', label: 'Kelas', required: false },
    { key: 'date', label: 'Tanggal', required: false, hint: 'Default tanggal hari ini' },
  ];

  if (GRADE_IMPORT_ASSESSMENT_CATEGORIES.includes(category)) {
    return [
      ...identity,
      { key: 'score', label: 'Nilai / Skor', required: true, hint: 'Mendukung koma desimal (mis. 85,5)' },
      { key: 'notes', label: 'Catatan / Umpan Balik', required: false },
      { key: 'academicYear', label: 'Tahun Pelajaran', required: false },
      { key: 'semester', label: 'Semester', required: false },
    ];
  }

  if (category === 'sikap') {
    return [
      ...identity,
      { key: 'aspect', label: 'Aspek Sikap (KI-1/KI-2)', required: true },
      { key: 'score', label: 'Skor (1–4 atau BTD)', required: true },
      { key: 'indicator', label: 'Indikator', required: false },
      { key: 'evidence', label: 'Bukti Faktual', required: true, hint: 'Wajib untuk skor 1–4' },
      { key: 'notes', label: 'Situasi / Konteks', required: false },
    ];
  }

  if (category === 'tahfidz') {
    return [
      ...identity,
      { key: 'surah', label: 'Surah (No / Nama)', required: true },
      { key: 'startVerse', label: 'Ayat Awal', required: true },
      { key: 'endVerse', label: 'Ayat Akhir', required: true },
      { key: 'fluencyScore', label: 'Kelancaran (1–4)', required: true },
      { key: 'accuracyScore', label: 'Ketepatan (1–4)', required: true },
      { key: 'tajwidScore', label: 'Tajwid (1–4)', required: true },
      { key: 'makhrajScore', label: 'Makhraj (1–4)', required: true },
      { key: 'adabScore', label: 'Adab (1–4)', required: true },
      { key: 'notes', label: 'Catatan Setoran', required: false },
    ];
  }

  if (category === 'kedisiplinan') {
    return [
      ...identity,
      { key: 'hadir', label: 'Hadir', required: false },
      { key: 'sakit', label: 'Sakit', required: false },
      { key: 'izin', label: 'Izin', required: false },
      { key: 'alpha', label: 'Alpha', required: false },
      { key: 'late', label: 'Terlambat', required: false },
      { key: 'orderlinessScore', label: 'Skor Ketertiban (1–4 / BTD)', required: false },
      { key: 'agreementScore', label: 'Skor Kepatuhan (1–4 / BTD)', required: false },
      { key: 'notes', label: 'Catatan Disiplin', required: false },
    ];
  }

  return [
    ...identity,
    { key: 'activity', label: 'Nama Kegiatan Pembiasaan', required: true },
    { key: 'participation', label: 'Status Partisipasi', required: true },
    { key: 'frequency', label: 'Frekuensi', required: false },
    { key: 'score', label: 'Skor Kualitas (1–4 / BTD)', required: false },
    { key: 'notes', label: 'Catatan', required: false },
  ];
}

export interface ValidateGradeImportParams {
  category: GradeImportCategory;
  rows: Record<string, string>[];
  mapping: GradeImportColumnMapping;
  targetClass: ClassRoom;
  academicYearId: string;
  academicYearName: string;
  semester: SemesterType;
  maxScore: number;
  defaultDate: string;
  students: Student[];
  existingScores?: Score[];
  targetAssessmentId?: string;
  existingAttitudeObservations?: AttitudeObservation[];
  existingTahfidzRecords?: TahfidzRecord[];
  existingDisciplineRecords?: DisciplineRecord[];
  existingHabituationRecords?: HabituationRecord[];
}

export interface ValidateGradeImportSummary {
  previewRows: GradeImportPreviewRow[];
  totalRows: number;
  validCount: number;
  warningCount: number;
  duplicateCount: number;
  errorCount: number;
  skippedBlankCount: number;
}

function getCell(raw: Record<string, string>, col?: string): string {
  if (!col || FORBIDDEN_OBJECT_KEYS.has(col)) return '';
  return (raw[col] ?? '').toString().trim();
}

export function validateGradeImportRows(
  params: ValidateGradeImportParams
): ValidateGradeImportSummary {
  const {
    category,
    rows,
    mapping,
    targetClass,
    academicYearName,
    semester,
    maxScore,
    defaultDate,
    students,
    existingScores = [],
    targetAssessmentId = '',
    existingAttitudeObservations = [],
    existingTahfidzRecords = [],
    existingDisciplineRecords = [],
    existingHabituationRecords = [],
  } = params;

  const byId = new Map<string, Student>();
  const byNisn = new Map<string, Student[]>();
  const byNis = new Map<string, Student[]>();
  const byName = new Map<string, Student[]>();

  for (const s of students) {
    byId.set(s.id, s);
    if (s.nisn.trim()) {
      const k = s.nisn.trim();
      byNisn.set(k, [...(byNisn.get(k) || []), s]);
    }
    if (s.nis.trim()) {
      const k = s.nis.trim().toLowerCase();
      byNis.set(k, [...(byNis.get(k) || []), s]);
    }
    const nKey = normalizeTextKey(s.fullName);
    if (nKey) {
      byName.set(nKey, [...(byName.get(nKey) || []), s]);
    }
  }

  const seenKeysInFile = new Set<string>();
  const previewRows: GradeImportPreviewRow[] = [];
  let skippedBlankCount = 0;

  rows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const values = Object.values(raw).map((v) => String(v ?? '').trim());
    if (values.every((v) => v === '')) {
      skippedBlankCount += 1;
      return;
    }

    const messages: string[] = [];
    let hasError = false;
    let hasWarning = false;

    const rawId = getCell(raw, mapping.studentId);
    const rawNisn = getCell(raw, mapping.nisn);
    const rawNis = getCell(raw, mapping.nis);
    const rawName = getCell(raw, mapping.studentName);
    const rawClass = getCell(raw, mapping.className);
    const rawYear = getCell(raw, mapping.academicYear);
    const rawSem = getCell(raw, mapping.semester);
    const rawDate = getCell(raw, mapping.date);
    const notes = getCell(raw, mapping.notes).slice(0, 400);
    const evidence = getCell(raw, mapping.evidence).slice(0, 1000);

    let matchedStudent: Student | null = null;
    let matchMethod: GradeImportPreviewRow['matchMethod'] = 'none';

    if (rawId && byId.has(rawId)) {
      matchedStudent = byId.get(rawId) || null;
      matchMethod = 'studentId';
    } else if (rawNisn && byNisn.has(rawNisn)) {
      const hits = byNisn.get(rawNisn) || [];
      if (hits.length === 1) {
        matchedStudent = hits[0];
        matchMethod = 'nisn';
      } else {
        hasError = true;
        messages.push(`NISN "${rawNisn}" cocok dengan lebih dari satu peserta didik.`);
      }
    } else if (rawNis && byNis.has(rawNis.toLowerCase())) {
      const hits = byNis.get(rawNis.toLowerCase()) || [];
      if (hits.length === 1) {
        matchedStudent = hits[0];
        matchMethod = 'nis';
      } else {
        hasError = true;
        messages.push(`NIS "${rawNis}" cocok dengan lebih dari satu peserta didik.`);
      }
    } else if (rawName) {
      const hits = byName.get(normalizeTextKey(rawName)) || [];
      if (hits.length === 1) {
        matchedStudent = hits[0];
        matchMethod = 'name';
        hasWarning = true;
        messages.push('Dicocokkan berdasarkan nama (disarankan memakai studentId/NISN).');
      } else if (hits.length > 1) {
        const inClass = hits.filter((s) => s.currentClassId === targetClass.id);
        if (inClass.length === 1) {
          matchedStudent = inClass[0];
          matchMethod = 'name';
          hasWarning = true;
          messages.push('Nama ganda lintas kelas; dipilih siswa di kelas sasaran.');
        } else {
          hasError = true;
          messages.push(`Nama "${rawName}" ganda dan tidak memiliki studentId/NISN.`);
        }
      }
    }

    if (!matchedStudent && !hasError) {
      hasError = true;
      const ref = rawName || rawNisn || rawNis || rawId || '(tanpa identitas)';
      messages.push(`Peserta didik tidak ditemukan di master siswa: "${ref}".`);
    }

    if (matchedStudent && matchedStudent.currentClassId !== targetClass.id) {
      hasError = true;
      messages.push(
        `Peserta didik "${matchedStudent.fullName}" tidak terdaftar di kelas ${targetClass.name}.`
      );
    } else if (rawClass && normalizeTextKey(rawClass) !== normalizeTextKey(targetClass.name)) {
      hasWarning = true;
      messages.push(
        `Kolom kelas file ("${rawClass}") berbeda dari kelas sasaran (${targetClass.name}).`
      );
    }

    if (rawYear && rawYear.replace(/\s+/g, '') !== academicYearName.replace(/\s+/g, '')) {
      hasError = true;
      messages.push(
        `Tahun pelajaran file ("${rawYear}") berbeda dari TA aktif (${academicYearName}).`
      );
    }
    if (rawSem) {
      const parsedSem = normalizeSemesterToken(rawSem);
      if (!parsedSem) {
        hasWarning = true;
        messages.push(`Nilai kolom semester ("${rawSem}") tidak dikenali; memakai ${semester}.`);
      } else if (parsedSem !== semester) {
        hasError = true;
        messages.push(`Semester file ("${parsedSem}") berbeda dari semester sasaran (${semester}).`);
      }
    }

    const dateRes = normalizeDateString(rawDate, defaultDate);
    if (!dateRes.ok && dateRes.error) {
      hasError = true;
      messages.push(dateRes.error);
    }
    const parsedDate = dateRes.value;

    let parsedScore: number | null = null;
    let isBtd = false;
    let parsedAspectCode: AttitudeAspectCode | undefined;
    let parsedSurahNumber: number | undefined;
    let parsedStartVerse: number | undefined;
    let parsedEndVerse: number | undefined;
    let parsedTahfidzScores: GradeImportPreviewRow['parsedTahfidzScores'];
    let parsedDiscipline: GradeImportPreviewRow['parsedDiscipline'];
    let parsedHabituation: GradeImportPreviewRow['parsedHabituation'];

    let dedupKey = '';
    let existingDuplicateId: string | undefined;

    if (GRADE_IMPORT_ASSESSMENT_CATEGORIES.includes(category)) {
      const scoreRaw = getCell(raw, mapping.score);
      const numRes = parseFlexibleNumber(scoreRaw);
      if (!numRes.ok) {
        hasError = true;
        messages.push(numRes.error || 'Format nilai tidak valid.');
      } else if (numRes.isEmpty || numRes.isBtd) {
        hasError = true;
        messages.push('Nilai akademik wajib diisi (tidak boleh kosong atau BTD).');
      } else if (numRes.value !== null) {
        if (numRes.value < 0 || numRes.value > maxScore) {
          hasError = true;
          messages.push(`Nilai ${numRes.value} di luar rentang 0–${maxScore}.`);
        } else {
          parsedScore = numRes.value;
        }
      }
      if (matchedStudent) {
        dedupKey = `score:${matchedStudent.id}`;
        if (targetAssessmentId) {
          const hit = existingScores.find(
            (s) => s.assessmentId === targetAssessmentId && s.studentId === matchedStudent!.id
          );
          if (hit) existingDuplicateId = hit.id;
        }
      }
    } else if (category === 'sikap') {
      const aspectRaw = getCell(raw, mapping.aspect);
      const aspectCode = resolveAspectCode(aspectRaw);
      if (!aspectCode) {
        hasError = true;
        messages.push(`Aspek sikap tidak dikenali: "${aspectRaw || '(kosong)'}".`);
      } else {
        parsedAspectCode = aspectCode;
      }

      const scoreRaw = getCell(raw, mapping.score);
      const numRes = parseFlexibleInteger(scoreRaw, 1, 4);
      if (!numRes.ok) {
        hasError = true;
        messages.push(numRes.error || 'Skor sikap harus 1–4 atau BTD.');
      } else if (numRes.isEmpty || numRes.isBtd) {
        isBtd = true;
        parsedScore = null;
      } else {
        parsedScore = numRes.value;
        if (evidence.length < 10) {
          hasError = true;
          messages.push('Skor sikap 1–4 wajib disertai bukti faktual minimal 10 karakter.');
        }
      }

      if (matchedStudent && parsedAspectCode) {
        dedupKey = `att:${matchedStudent.id}:${parsedAspectCode}:${parsedDate}`;
        const hit = existingAttitudeObservations.find(
          (o) =>
            o.studentId === matchedStudent!.id &&
            o.aspectCode === parsedAspectCode &&
            o.observationDate === parsedDate
        );
        if (hit) existingDuplicateId = hit.id;
      }
    } else if (category === 'tahfidz') {
      const surahRaw = getCell(raw, mapping.surah);
      const surahNum = resolveSurahNumber(surahRaw);
      const surahMeta = surahNum ? getSurahMeta(surahNum) : undefined;
      if (!surahNum || !surahMeta) {
        hasError = true;
        messages.push(`Surah tidak valid: "${surahRaw || '(kosong)'}".`);
      } else {
        parsedSurahNumber = surahNum;
      }

      const startRes = parseFlexibleInteger(getCell(raw, mapping.startVerse), 1, 286);
      const endRes = parseFlexibleInteger(getCell(raw, mapping.endVerse), 1, 286);
      if (!startRes.ok || startRes.value === null) {
        hasError = true;
        messages.push(startRes.error || 'Ayat awal wajib diisi bilangan bulat.');
      }
      if (!endRes.ok || endRes.value === null) {
        hasError = true;
        messages.push(endRes.error || 'Ayat akhir wajib diisi bilangan bulat.');
      }
      if (surahMeta && startRes.value !== null && endRes.value !== null) {
        if (!isValidVerseRange(surahMeta.surahNumber, startRes.value, endRes.value)) {
          hasError = true;
          messages.push(
            `Rentang ayat ${startRes.value}–${endRes.value} tidak valid untuk ${surahMeta.nameLatin} (maks ${surahMeta.totalVerses} ayat).`
          );
        } else {
          parsedStartVerse = startRes.value;
          parsedEndVerse = endRes.value;
        }
      }

      const fluency = parseFlexibleInteger(getCell(raw, mapping.fluencyScore), 1, 4);
      const accuracy = parseFlexibleInteger(getCell(raw, mapping.accuracyScore), 1, 4);
      const tajwid = parseFlexibleInteger(getCell(raw, mapping.tajwidScore), 1, 4);
      const makhraj = parseFlexibleInteger(getCell(raw, mapping.makhrajScore), 1, 4);
      const adab = parseFlexibleInteger(getCell(raw, mapping.adabScore), 1, 4);

      const rubricItems: Array<[string, FlexibleNumberResult]> = [
        ['Kelancaran', fluency],
        ['Ketepatan', accuracy],
        ['Tajwid', tajwid],
        ['Makhraj', makhraj],
        ['Adab', adab],
      ];
      let allRubricOk = true;
      for (const [label, res] of rubricItems) {
        if (!res.ok || res.isEmpty || res.isBtd || res.value === null) {
          hasError = true;
          allRubricOk = false;
          messages.push(`Skor ${label} wajib bilangan bulat 1–4.`);
        }
      }
      if (allRubricOk) {
        parsedTahfidzScores = {
          fluency: fluency.value!,
          accuracy: accuracy.value!,
          tajwid: tajwid.value!,
          makhraj: makhraj.value!,
          adab: adab.value!,
        };
        const sum =
          fluency.value! + accuracy.value! + tajwid.value! + makhraj.value! + adab.value!;
        parsedScore = Math.round((sum / 20) * 1000) / 10;
      }

      if (matchedStudent && parsedSurahNumber && parsedStartVerse && parsedEndVerse) {
        dedupKey = `thf:${matchedStudent.id}:${parsedDate}:${parsedSurahNumber}:${parsedStartVerse}-${parsedEndVerse}`;
        const hit = existingTahfidzRecords.find(
          (r) =>
            r.studentId === matchedStudent!.id &&
            r.date === parsedDate &&
            r.surahNumber === parsedSurahNumber &&
            r.startVerse === parsedStartVerse &&
            r.endVerse === parsedEndVerse
        );
        if (hit) existingDuplicateId = hit.id;
      }
    } else if (category === 'kedisiplinan') {
      const parseCount = (col: string | undefined, label: string): number => {
        const res = parseFlexibleInteger(getCell(raw, col), 0, 366);
        if (!res.ok) {
          hasError = true;
          messages.push(`${label}: ${res.error}`);
          return 0;
        }
        return res.value ?? 0;
      };
      const hadir = parseCount(mapping.hadir, 'Hadir');
      const sakit = parseCount(mapping.sakit, 'Sakit');
      const izin = parseCount(mapping.izin, 'Izin');
      const alpha = parseCount(mapping.alpha, 'Alpha');
      const late = parseCount(mapping.late, 'Terlambat');

      const ordRes = parseFlexibleInteger(getCell(raw, mapping.orderlinessScore), 1, 4);
      const agrRes = parseFlexibleInteger(getCell(raw, mapping.agreementScore), 1, 4);
      if (!ordRes.ok) {
        hasError = true;
        messages.push(`Ketertiban: ${ordRes.error}`);
      }
      if (!agrRes.ok) {
        hasError = true;
        messages.push(`Kepatuhan: ${agrRes.error}`);
      }

      parsedDiscipline = {
        hadir,
        sakit,
        izin,
        alpha,
        late,
        orderlinessScore: ordRes.isEmpty || ordRes.isBtd ? null : ordRes.value,
        agreementScore: agrRes.isEmpty || agrRes.isBtd ? null : agrRes.value,
      };
      parsedScore = parsedDiscipline.orderlinessScore;

      if (matchedStudent) {
        dedupKey = `dsc:${matchedStudent.id}:${parsedDate}`;
        const hit = existingDisciplineRecords.find(
          (r) =>
            r.studentId === matchedStudent!.id &&
            r.semester === semester &&
            r.date === parsedDate
        );
        if (hit) existingDuplicateId = hit.id;
      }
    } else if (category === 'pembiasaan') {
      const activityName = getCell(raw, mapping.activity).slice(0, 120);
      if (activityName.length < 2) {
        hasError = true;
        messages.push('Nama kegiatan pembiasaan wajib diisi (min. 2 karakter).');
      }
      const partRaw = getCell(raw, mapping.participation);
      const status = resolveHabituationStatus(partRaw);
      if (!status) {
        hasError = true;
        messages.push(`Status partisipasi tidak dikenali: "${partRaw || '(kosong)'}".`);
      }
      const freqRes = parseFlexibleInteger(getCell(raw, mapping.frequency), 0, 366);
      if (!freqRes.ok) {
        hasError = true;
        messages.push(`Frekuensi: ${freqRes.error}`);
      }
      const qualRes = parseFlexibleInteger(getCell(raw, mapping.score), 1, 4);
      if (!qualRes.ok) {
        hasError = true;
        messages.push(`Skor kualitas: ${qualRes.error}`);
      }

      if (activityName.length >= 2 && status) {
        parsedHabituation = {
          activityName,
          participationStatus: status,
          frequency: freqRes.value ?? 1,
          qualityScore: qualRes.isEmpty || qualRes.isBtd || status === 'btd' ? null : qualRes.value,
        };
        isBtd = status === 'btd';
        parsedScore = parsedHabituation.qualityScore;
      }
      if (matchedStudent && activityName) {
        dedupKey = `hab:${matchedStudent.id}:${normalizeTextKey(activityName)}:${parsedDate}`;
        const hit = existingHabituationRecords.find(
          (r) =>
            r.studentId === matchedStudent!.id &&
            r.semester === semester &&
            r.date === parsedDate &&
            normalizeTextKey(r.activityName) === normalizeTextKey(activityName)
        );
        if (hit) existingDuplicateId = hit.id;
      }
    }

    let isDuplicate = false;
    if (dedupKey) {
      if (seenKeysInFile.has(dedupKey)) {
        isDuplicate = true;
        messages.push('Baris ganda di dalam berkas impor yang sama.');
      } else {
        seenKeysInFile.add(dedupKey);
      }
    }
    if (!isDuplicate && existingDuplicateId) {
      isDuplicate = true;
      messages.push('Data serupa sudah tersimpan di database untuk siswa & konteks ini.');
    }

    let severity: GradeImportPreviewRow['severity'] = 'valid';
    if (hasError) severity = 'error';
    else if (isDuplicate) severity = 'duplicate';
    else if (hasWarning) severity = 'warning';

    previewRows.push({
      rowNumber,
      raw,
      severity,
      matchMethod,
      matchedStudent,
      parsedScore,
      isBtd,
      parsedDate,
      parsedAspectCode,
      parsedSurahNumber,
      parsedStartVerse,
      parsedEndVerse,
      parsedTahfidzScores,
      parsedDiscipline,
      parsedHabituation,
      notes,
      evidence,
      messages,
      existingDuplicateId,
    });
  });

  return {
    previewRows,
    totalRows: previewRows.length,
    validCount: previewRows.filter((r) => r.severity === 'valid').length,
    warningCount: previewRows.filter((r) => r.severity === 'warning').length,
    duplicateCount: previewRows.filter((r) => r.severity === 'duplicate').length,
    errorCount: previewRows.filter((r) => r.severity === 'error').length,
    skippedBlankCount,
  };
}

export interface ClassCompletenessRow {
  classId: string;
  className: string;
  grade: number;
  studentCount: number;
  academicStudents: number;
  academicPct: number;
  attitudeStudents: number;
  attitudePct: number;
  attendanceSessionsCount: number;
  disciplineStudents: number;
  disciplinePct: number;
  tahfidzStudents: number;
  tahfidzPct: number;
  habituationStudents: number;
  habituationPct: number;
  readyStudents: number;
  readyPct: number;
}

export interface GradebookDashboardStats {
  totalStudents: number;
  totalAssessments: number;
  academicPct: number;
  attitudePct: number;
  disciplinePct: number;
  tahfidzPct: number;
  habituationPct: number;
  readyStudents: number;
  readyPct: number;
  needsDataStudents: number;
  classRows: ClassCompletenessRow[];
}

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

export function computeGradebookCompletenessStats(params: {
  classes: ClassRoom[];
  students: Student[];
  assessments: Assessment[];
  scores: Score[];
  attitudeObservations: AttitudeObservation[];
  attendanceSessions: AttendanceSession[];
  tahfidzRecords: TahfidzRecord[];
  disciplineRecords: DisciplineRecord[];
  habituationRecords: HabituationRecord[];
  semester: SemesterType;
  classIdFilter?: string;
}): GradebookDashboardStats {
  const {
    classes,
    students,
    assessments,
    scores,
    attitudeObservations,
    attendanceSessions,
    tahfidzRecords,
    disciplineRecords,
    habituationRecords,
    semester,
    classIdFilter,
  } = params;

  const targetClasses = classIdFilter
    ? classes.filter((c) => c.id === classIdFilter)
    : [...classes].sort((a, b) => a.grade - b.grade || a.name.localeCompare(b.name));

  const summativeAssessmentIds = new Set(
    assessments
      .filter((a) => a.semester === semester && isSummativeAssessment(a))
      .map((a) => a.id)
  );
  const academicSet = new Set(
    scores
      .filter((s) => s.semester === semester && summativeAssessmentIds.has(s.assessmentId))
      .map((s) => s.studentId)
  );
  const attitudeSet = new Set(
    attitudeObservations.filter((o) => o.semester === semester).map((o) => o.studentId)
  );
  const attendanceStudentSet = new Set<string>();
  const sessionsByClass = new Map<string, number>();
  for (const ses of attendanceSessions) {
    if (ses.semester !== semester) continue;
    sessionsByClass.set(ses.classId, (sessionsByClass.get(ses.classId) || 0) + 1);
    for (const sid of Object.keys(ses.records || {})) {
      attendanceStudentSet.add(sid);
    }
  }
  const disciplineSet = new Set(
    disciplineRecords.filter((d) => d.semester === semester).map((d) => d.studentId)
  );
  const tahfidzSet = new Set(
    tahfidzRecords.filter((t) => t.semester === semester).map((t) => t.studentId)
  );
  const habituationSet = new Set(
    habituationRecords.filter((h) => h.semester === semester).map((h) => h.studentId)
  );

  let totalStudents = 0;
  let totalAcad = 0;
  let totalAtt = 0;
  let totalDisc = 0;
  let totalThf = 0;
  let totalHab = 0;
  let totalReady = 0;

  const classRows: ClassCompletenessRow[] = targetClasses.map((cls) => {
    const classStudents = students.filter(
      (s) => s.isActive && s.currentClassId === cls.id
    );
    const n = classStudents.length;
    const acad = classStudents.filter((s) => academicSet.has(s.id)).length;
    const att = classStudents.filter((s) => attitudeSet.has(s.id)).length;
    const disc = classStudents.filter(
      (s) => disciplineSet.has(s.id) || attendanceStudentSet.has(s.id)
    ).length;
    const thf = classStudents.filter((s) => tahfidzSet.has(s.id)).length;
    const hab = classStudents.filter((s) => habituationSet.has(s.id)).length;
    const ready = classStudents.filter(
      (s) =>
        academicSet.has(s.id) &&
        attitudeSet.has(s.id) &&
        (disciplineSet.has(s.id) || attendanceStudentSet.has(s.id)) &&
        tahfidzSet.has(s.id)
    ).length;

    totalStudents += n;
    totalAcad += acad;
    totalAtt += att;
    totalDisc += disc;
    totalThf += thf;
    totalHab += hab;
    totalReady += ready;

    return {
      classId: cls.id,
      className: cls.name,
      grade: cls.grade,
      studentCount: n,
      academicStudents: acad,
      academicPct: pct(acad, n),
      attitudeStudents: att,
      attitudePct: pct(att, n),
      attendanceSessionsCount: sessionsByClass.get(cls.id) || 0,
      disciplineStudents: disc,
      disciplinePct: pct(disc, n),
      tahfidzStudents: thf,
      tahfidzPct: pct(thf, n),
      habituationStudents: hab,
      habituationPct: pct(hab, n),
      readyStudents: ready,
      readyPct: pct(ready, n),
    };
  });

  const scopedAssessments = assessments.filter(
    (a) => a.semester === semester && (!classIdFilter || a.classId === classIdFilter)
  );

  return {
    totalStudents,
    totalAssessments: scopedAssessments.length,
    academicPct: pct(totalAcad, totalStudents),
    attitudePct: pct(totalAtt, totalStudents),
    disciplinePct: pct(totalDisc, totalStudents),
    tahfidzPct: pct(totalThf, totalStudents),
    habituationPct: pct(totalHab, totalStudents),
    readyStudents: totalReady,
    readyPct: pct(totalReady, totalStudents),
    needsDataStudents: Math.max(0, totalStudents - totalReady),
    classRows,
  };
}
