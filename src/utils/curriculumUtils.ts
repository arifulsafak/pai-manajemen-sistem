import {
  CURRICULUM_LIMITS,
  PAI_ELEMENTS,
  SEMESTER_MONTHS,
} from './constants';
import { gradeToPhase } from './studentUtils';
import type {
  CurriculumItem,
  CurriculumItemFormInput,
  CurriculumPhase,
  LearningObjective,
  LearningObjectiveFormInput,
  LearningPlan,
  LearningPlanFormInput,
  MaterialFormInput,
  MaterialItem,
  PlanType,
  SemesterType,
} from '../types';
import type { ValidationResult } from './validators';

export interface CurriculumImportPreviewRow {
  rowNumber: number;
  phase: CurriculumPhase | '';
  element: string;
  code: string;
  cpText: string;
  sourceDocument: string;
  sourceUrl: string;
  notes: string;
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface TpImportPreviewRow {
  rowNumber: number;
  cpCode: string;
  matchedCurriculumItemId: string;
  element: string;
  grade: number | null;
  phase: CurriculumPhase | '';
  code: string;
  description: string;
  atpOrder: number;
  semester: SemesterType | '';
  jpAllocation: number;
  sourceReference: string;
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface MaterialImportPreviewRow {
  rowNumber: number;
  tpCode: string;
  matchedLearningObjectiveId: string;
  grade: number | null;
  phase: CurriculumPhase | '';
  semester: SemesterType | '';
  title: string;
  summary: string;
  jpAllocation: number;
  resourceRef: string;
  resourceUrl: string;
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface LearningPlanImportPreviewRow {
  rowNumber: number;
  planType: PlanType;
  tpCode: string;
  matchedLearningObjectiveId: string;
  grade: number | null;
  phase: CurriculumPhase | '';
  semester: SemesterType | '';
  materialTitle: string;
  jpAllocation: number;
  month: string;
  weekRange: string;
  notes: string;
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface JpSummary {
  totalTpJp: number;
  totalMaterialJp: number;
  totalProtaJp: number;
  totalProsemJp: number;
  byGrade: Record<number, { tpJp: number; protaJp: number; prosemJp: number; tpCount: number }>;
  bySemester: Record<SemesterType, { tpJp: number; protaJp: number; prosemJp: number }>;
  byElement: Record<string, { cpCount: number; tpCount: number; tpJp: number }>;
}

/**
 * Validates optional external reference URLs.
 * Empty string is allowed; non-empty values must use http:// or https://
 * to match Firestore Security Rules and prevent javascript: XSS links.
 */
export function isValidOptionalHttpUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value) return true;
  if (value.length > CURRICULUM_LIMITS.urlMax) return false;
  if (!/^https?:\/\/\S+$/i.test(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Safe URL helper for rendering <a href> links. Returns null if unsafe or empty.
 */
export function getSafeHttpUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || !isValidOptionalHttpUrl(trimmed)) return null;
  return trimmed;
}

export function validateCurriculumItemForm(
  input: CurriculumItemFormInput,
  existingItems: Pick<CurriculumItem, 'id' | 'code' | 'phase'>[],
  editingId?: string
): ValidationResult {
  const errors: Record<string, string> = {};
  const element = input.element.trim();
  const code = input.code.trim();
  const cpText = input.cpText.trim();
  const sourceDocument = input.sourceDocument.trim();
  const sourceUrl = input.sourceUrl.trim();
  const notes = input.notes.trim();

  if (!['A', 'B', 'C'].includes(input.phase)) {
    errors.phase = 'Fase harus dipilih (A, B, atau C).';
  }

  if (element.length < 2 || element.length > 60) {
    errors.element = 'Elemen PAI wajib diisi (2–60 karakter).';
  }

  if (code.length < 2 || code.length > CURRICULUM_LIMITS.codeMax) {
    errors.code = `Kode CP wajib diisi (2–${CURRICULUM_LIMITS.codeMax} karakter).`;
  } else {
    const dup = existingItems.some(
      (item) =>
        item.id !== editingId &&
        item.phase === input.phase &&
        item.code.trim().toLowerCase() === code.toLowerCase()
    );
    if (dup) {
      errors.code = `Kode CP "${code}" sudah terdaftar pada Fase ${input.phase}.`;
    }
  }

  if (cpText.length < CURRICULUM_LIMITS.cpTextMin) {
    errors.cpText = `Uraian CP wajib diisi sesuai dokumen resmi (min ${CURRICULUM_LIMITS.cpTextMin} karakter).`;
  } else if (cpText.length > CURRICULUM_LIMITS.cpTextMax) {
    errors.cpText = `Uraian CP maksimal ${CURRICULUM_LIMITS.cpTextMax} karakter.`;
  }

  if (sourceDocument.length < CURRICULUM_LIMITS.sourceDocMin) {
    errors.sourceDocument = 'Referensi dokumen resmi sumber CP wajib diisi.';
  } else if (sourceDocument.length > CURRICULUM_LIMITS.sourceDocMax) {
    errors.sourceDocument = `Referensi dokumen maksimal ${CURRICULUM_LIMITS.sourceDocMax} karakter.`;
  }

  if (sourceUrl && !isValidOptionalHttpUrl(sourceUrl)) {
    errors.sourceUrl = 'Tautan sumber harus berupa URL http:// atau https:// yang valid.';
  }

  if (notes.length > CURRICULUM_LIMITS.notesMax) {
    errors.notes = `Catatan maksimal ${CURRICULUM_LIMITS.notesMax} karakter.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateLearningObjectiveForm(
  input: LearningObjectiveFormInput,
  existingItems: Pick<LearningObjective, 'id' | 'code' | 'grade'>[],
  editingId?: string
): ValidationResult {
  const errors: Record<string, string> = {};
  const code = input.code.trim();
  const description = input.description.trim();
  const sourceReference = input.sourceReference.trim();

  if (!input.curriculumItemId.trim()) {
    errors.curriculumItemId = 'Pilih CP sumber terlebih dahulu.';
  }

  if (!Number.isInteger(input.grade) || input.grade < 1 || input.grade > 6) {
    errors.grade = 'Kelas harus antara 1 sampai 6.';
  }

  if (code.length < 2 || code.length > CURRICULUM_LIMITS.codeMax) {
    errors.code = `Kode TP wajib diisi (2–${CURRICULUM_LIMITS.codeMax} karakter).`;
  } else {
    const dup = existingItems.some(
      (tp) =>
        tp.id !== editingId &&
        tp.grade === input.grade &&
        tp.code.trim().toLowerCase() === code.toLowerCase()
    );
    if (dup) {
      errors.code = `Kode TP "${code}" sudah ada di Kelas ${input.grade}.`;
    }
  }

  if (description.length < CURRICULUM_LIMITS.tpDescMin) {
    errors.description = `Rumusan Tujuan Pembelajaran minimal ${CURRICULUM_LIMITS.tpDescMin} karakter.`;
  } else if (description.length > CURRICULUM_LIMITS.tpDescMax) {
    errors.description = `Rumusan Tujuan Pembelajaran maksimal ${CURRICULUM_LIMITS.tpDescMax} karakter.`;
  }

  if (!Number.isInteger(input.atpOrder) || input.atpOrder < 1 || input.atpOrder > 200) {
    errors.atpOrder = 'Urutan ATP harus bilangan bulat 1–200.';
  }

  if (input.semester !== 'ganjil' && input.semester !== 'genap') {
    errors.semester = 'Semester harus Ganjil atau Genap.';
  }

  if (!Number.isInteger(input.jpAllocation) || input.jpAllocation < 0 || input.jpAllocation > 100) {
    errors.jpAllocation = 'Alokasi JP harus bilangan bulat 0–100.';
  }

  if (sourceReference.length > CURRICULUM_LIMITS.sourceDocMax) {
    errors.sourceReference = `Referensi sumber maksimal ${CURRICULUM_LIMITS.sourceDocMax} karakter.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateMaterialForm(input: MaterialFormInput): ValidationResult {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const summary = input.summary.trim();
  const resourceRef = input.resourceRef.trim();
  const resourceUrl = input.resourceUrl.trim();

  if (!input.learningObjectiveId.trim()) {
    errors.learningObjectiveId = 'Pilih Tujuan Pembelajaran (TP) terkait.';
  }

  if (title.length < CURRICULUM_LIMITS.materialTitleMin) {
    errors.title = `Judul materi minimal ${CURRICULUM_LIMITS.materialTitleMin} karakter.`;
  } else if (title.length > CURRICULUM_LIMITS.materialTitleMax) {
    errors.title = `Judul materi maksimal ${CURRICULUM_LIMITS.materialTitleMax} karakter.`;
  }

  if (summary.length > CURRICULUM_LIMITS.materialSummaryMax) {
    errors.summary = `Ringkasan materi maksimal ${CURRICULUM_LIMITS.materialSummaryMax} karakter.`;
  }

  if (!Number.isInteger(input.jpAllocation) || input.jpAllocation < 0 || input.jpAllocation > 100) {
    errors.jpAllocation = 'Alokasi JP harus bilangan bulat 0–100.';
  }

  if (resourceRef.length > 300) {
    errors.resourceRef = 'Referensi sumber maksimal 300 karakter.';
  }

  if (resourceUrl && !isValidOptionalHttpUrl(resourceUrl)) {
    errors.resourceUrl = 'Tautan sumber harus berupa URL http:// atau https:// yang valid.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateLearningPlanForm(input: LearningPlanFormInput): ValidationResult {
  const errors: Record<string, string> = {};
  const materialTitle = input.materialTitle.trim();
  const month = input.month.trim();
  const weekRange = input.weekRange.trim();
  const notes = input.notes.trim();

  if (input.planType !== 'prota' && input.planType !== 'prosem') {
    errors.planType = 'Jenis program harus Prota atau Prosem.';
  }

  if (!input.learningObjectiveId.trim()) {
    errors.learningObjectiveId = 'Pilih Tujuan Pembelajaran (TP) terlebih dahulu.';
  }

  if (materialTitle.length < 1 || materialTitle.length > CURRICULUM_LIMITS.materialTitleMax) {
    errors.materialTitle = `Judul materi/topik wajib diisi (1–${CURRICULUM_LIMITS.materialTitleMax} karakter).`;
  }

  if (!Number.isInteger(input.jpAllocation) || input.jpAllocation < 1 || input.jpAllocation > 100) {
    errors.jpAllocation = 'Alokasi JP harus bilangan bulat 1–100.';
  }

  if (input.planType === 'prosem' && !month) {
    errors.month = 'Bulan wajib dipilih untuk Program Semester (Prosem).';
  } else if (month.length > 20) {
    errors.month = 'Nama bulan maksimal 20 karakter.';
  }

  if (weekRange.length > 30) {
    errors.weekRange = 'Rentang pekan maksimal 30 karakter.';
  }

  if (notes.length > 300) {
    errors.notes = 'Catatan maksimal 300 karakter.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function computeJpTotals(
  curriculumItems: CurriculumItem[],
  learningObjectives: LearningObjective[],
  materials: MaterialItem[],
  learningPlans: LearningPlan[]
): JpSummary {
  const byGrade: JpSummary['byGrade'] = {};
  for (let g = 1; g <= 6; g += 1) {
    byGrade[g] = { tpJp: 0, protaJp: 0, prosemJp: 0, tpCount: 0 };
  }

  const bySemester: JpSummary['bySemester'] = {
    ganjil: { tpJp: 0, protaJp: 0, prosemJp: 0 },
    genap: { tpJp: 0, protaJp: 0, prosemJp: 0 },
  };

  const byElement: JpSummary['byElement'] = {};
  for (const el of PAI_ELEMENTS) {
    byElement[el] = { cpCount: 0, tpCount: 0, tpJp: 0 };
  }

  for (const cp of curriculumItems) {
    if (!byElement[cp.element]) {
      byElement[cp.element] = { cpCount: 0, tpCount: 0, tpJp: 0 };
    }
    byElement[cp.element].cpCount += 1;
  }

  let totalTpJp = 0;
  for (const tp of learningObjectives) {
    totalTpJp += tp.jpAllocation;
    if (byGrade[tp.grade]) {
      byGrade[tp.grade].tpJp += tp.jpAllocation;
      byGrade[tp.grade].tpCount += 1;
    }
    bySemester[tp.semester].tpJp += tp.jpAllocation;
    if (!byElement[tp.element]) {
      byElement[tp.element] = { cpCount: 0, tpCount: 0, tpJp: 0 };
    }
    byElement[tp.element].tpCount += 1;
    byElement[tp.element].tpJp += tp.jpAllocation;
  }

  const totalMaterialJp = materials.reduce((sum, m) => sum + m.jpAllocation, 0);

  let totalProtaJp = 0;
  let totalProsemJp = 0;
  for (const plan of learningPlans) {
    if (plan.planType === 'prota') {
      totalProtaJp += plan.jpAllocation;
      if (byGrade[plan.grade]) byGrade[plan.grade].protaJp += plan.jpAllocation;
      bySemester[plan.semester].protaJp += plan.jpAllocation;
    } else {
      totalProsemJp += plan.jpAllocation;
      if (byGrade[plan.grade]) byGrade[plan.grade].prosemJp += plan.jpAllocation;
      bySemester[plan.semester].prosemJp += plan.jpAllocation;
    }
  }

  return {
    totalTpJp,
    totalMaterialJp,
    totalProtaJp,
    totalProsemJp,
    byGrade,
    bySemester,
    byElement,
  };
}

export function getMonthOptionsForSemester(semester: SemesterType): string[] {
  return SEMESTER_MONTHS[semester];
}

export function getPlanTypeLabel(planType: PlanType): string {
  return planType === 'prota' ? 'Program Tahunan (Prota)' : 'Program Semester (Prosem)';
}

function normalizeHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function pickField(record: Record<string, string>, aliases: string[]): string {
  const entries = Object.entries(record);
  for (const alias of aliases) {
    const found = entries.find(([k]) => normalizeHeader(k) === alias);
    if (found && found[1] != null) return String(found[1]).trim();
  }
  return '';
}

function parsePhase(raw: string): CurriculumPhase | '' {
  const clean = raw.trim().toUpperCase().replace(/^FASE\s*/i, '');
  if (clean === 'A' || clean === 'B' || clean === 'C') return clean;
  return '';
}

function parseGrade(raw: string): number | null {
  const clean = raw.trim().toLowerCase().replace(/^kelas\s*/i, '');
  const map: Record<string, number> = {
    '1': 1,
    i: 1,
    '2': 2,
    ii: 2,
    '3': 3,
    iii: 3,
    '4': 4,
    iv: 4,
    '5': 5,
    v: 5,
    '6': 6,
    vi: 6,
  };
  return map[clean] ?? null;
}

function parseSemester(raw: string): SemesterType | '' {
  const clean = raw.trim().toLowerCase();
  if (clean === 'ganjil' || clean === '1' || clean === 'gasal' || clean === 's1') return 'ganjil';
  if (clean === 'genap' || clean === '2' || clean === 's2') return 'genap';
  return '';
}

function matchElement(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const norm = normalizeHeader(trimmed);
  const found = PAI_ELEMENTS.find((el) => normalizeHeader(el) === norm);
  return found || trimmed;
}

/**
 * Validates imported CP rows without fabricating missing official text or references.
 */
export function buildCpImportPreviewRows(
  rawRows: Record<string, string>[],
  existingItems: Pick<CurriculumItem, 'code' | 'phase'>[]
): CurriculumImportPreviewRow[] {
  const existingKeys = new Set(
    existingItems.map((i) => `${i.phase}:${i.code.trim().toLowerCase()}`)
  );
  const fileSeen = new Map<string, number>();

  return rawRows.map((row, idx) => {
    const rowNumber = idx + 2;
    const phase = parsePhase(pickField(row, ['fase', 'phase']));
    const element = matchElement(pickField(row, ['elemen', 'elemenpai', 'element']));
    const code = pickField(row, ['kodecp', 'kode', 'code']);
    const cpText = pickField(row, ['uraiancp', 'capaianpembelajaran', 'cp', 'cptext', 'deskripsi']);
    const sourceDocument = pickField(row, [
      'dokumensumber',
      'referensi',
      'referensiresmi',
      'sumber',
      'sourcedocument',
    ]);
    const sourceUrl = pickField(row, ['tautansumber', 'url', 'sourceurl', 'link']);
    const notes = pickField(row, ['catatan', 'keterangan', 'notes']);

    const errors: string[] = [];
    const warnings: string[] = [];

    if (!phase) errors.push('Fase wajib diisi (A, B, atau C).');
    if (element.length < 2 || element.length > 60) {
      errors.push('Elemen PAI wajib diisi (2–60 karakter).');
    } else if (!PAI_ELEMENTS.includes(element as (typeof PAI_ELEMENTS)[number])) {
      warnings.push('Nama elemen berbeda dari 5 elemen standar PAI.');
    }

    if (code.length < 2 || code.length > CURRICULUM_LIMITS.codeMax) {
      errors.push(`Kode CP wajib diisi (2–${CURRICULUM_LIMITS.codeMax} karakter).`);
    } else if (phase) {
      const key = `${phase}:${code.toLowerCase()}`;
      if (existingKeys.has(key)) {
        errors.push(`Kode CP "${code}" di Fase ${phase} sudah ada di database.`);
      } else if (fileSeen.has(key)) {
        errors.push(`Duplikat kode CP dengan baris ${fileSeen.get(key)}.`);
      } else {
        fileSeen.set(key, rowNumber);
      }
    }

    if (cpText.length < CURRICULUM_LIMITS.cpTextMin) {
      errors.push('Uraian CP wajib diisi sesuai dokumen resmi.');
    } else if (cpText.length > CURRICULUM_LIMITS.cpTextMax) {
      errors.push(`Uraian CP maksimal ${CURRICULUM_LIMITS.cpTextMax} karakter.`);
    }

    if (sourceDocument.length < CURRICULUM_LIMITS.sourceDocMin) {
      errors.push('Dokumen sumber resmi wajib dicantumkan.');
    } else if (sourceDocument.length > CURRICULUM_LIMITS.sourceDocMax) {
      errors.push(`Dokumen sumber maksimal ${CURRICULUM_LIMITS.sourceDocMax} karakter.`);
    }

    if (sourceUrl && !isValidOptionalHttpUrl(sourceUrl)) {
      errors.push('Tautan sumber harus diawali http:// atau https://.');
    }

    if (notes.length > CURRICULUM_LIMITS.notesMax) {
      errors.push(`Catatan maksimal ${CURRICULUM_LIMITS.notesMax} karakter.`);
    }

    return {
      rowNumber,
      phase,
      element,
      code,
      cpText,
      sourceDocument,
      sourceUrl,
      notes,
      valid: errors.length === 0,
      errors,
      warnings,
    };
  });
}

/**
 * Validates imported TP/ATP rows linked by CP code to existing CurriculumItem records.
 */
export function buildTpImportPreviewRows(
  rawRows: Record<string, string>[],
  curriculumItems: CurriculumItem[],
  existingTps: Pick<LearningObjective, 'grade' | 'code'>[]
): TpImportPreviewRow[] {
  const existingKeys = new Set(
    existingTps.map((tp) => `${tp.grade}:${tp.code.trim().toLowerCase()}`)
  );
  const fileSeen = new Map<string, number>();

  return rawRows.map((row, idx) => {
    const rowNumber = idx + 2;
    const cpCode = pickField(row, ['kodecp', 'cp', 'cpcode']);
    const grade = parseGrade(pickField(row, ['kelas', 'tingkat', 'grade']));
    const phase = grade ? gradeToPhase(grade) : '';
    const code = pickField(row, ['kodetp', 'kode', 'code']);
    const description = pickField(row, [
      'tujuanpembelajaran',
      'deskripsi',
      'uraiantp',
      'tp',
      'description',
    ]);
    const atpOrderRaw = pickField(row, ['urutanatp', 'urutan', 'atporder', 'noatp']);
    const semester = parseSemester(pickField(row, ['semester', 'smt']));
    const jpRaw = pickField(row, ['jp', 'alokasijp', 'jpallocation']);
    const sourceReference = pickField(row, ['referensi', 'sumber', 'sourcereference']);

    const errors: string[] = [];
    const warnings: string[] = [];

    const matchedCp = grade
      ? curriculumItems.find(
          (cp) =>
            cp.phase === phase &&
            cp.code.trim().toLowerCase() === cpCode.trim().toLowerCase()
        )
      : curriculumItems.find(
          (cp) => cp.code.trim().toLowerCase() === cpCode.trim().toLowerCase()
        );

    if (!grade) {
      errors.push('Kelas wajib diisi (I–VI atau 1–6).');
    }

    if (!cpCode) {
      errors.push('Kode CP sumber wajib diisi.');
    } else if (!matchedCp) {
      errors.push(`Kode CP "${cpCode}" tidak ditemukan${phase ? ` pada Fase ${phase}` : ''}.`);
    }

    if (code.length < 2 || code.length > CURRICULUM_LIMITS.codeMax) {
      errors.push(`Kode TP wajib diisi (2–${CURRICULUM_LIMITS.codeMax} karakter).`);
    } else if (grade) {
      const key = `${grade}:${code.toLowerCase()}`;
      if (existingKeys.has(key)) {
        errors.push(`Kode TP "${code}" di Kelas ${grade} sudah ada di database.`);
      } else if (fileSeen.has(key)) {
        errors.push(`Duplikat kode TP dengan baris ${fileSeen.get(key)}.`);
      } else {
        fileSeen.set(key, rowNumber);
      }
    }

    if (description.length < CURRICULUM_LIMITS.tpDescMin) {
      errors.push('Rumusan TP wajib diisi (minimal 5 karakter).');
    } else if (description.length > CURRICULUM_LIMITS.tpDescMax) {
      errors.push(`Rumusan TP maksimal ${CURRICULUM_LIMITS.tpDescMax} karakter.`);
    }

    const parsedOrder = Number.parseInt(atpOrderRaw || String(idx + 1), 10);
    if (!Number.isInteger(parsedOrder) || parsedOrder < 1 || parsedOrder > 200) {
      errors.push('Urutan ATP harus angka bulat 1–200.');
    } else if (!atpOrderRaw) {
      warnings.push(`Urutan ATP kosong, menggunakan nomor urut ${parsedOrder}.`);
    }

    if (!semester) {
      errors.push('Semester wajib diisi (Ganjil atau Genap).');
    }

    const parsedJp = Number.parseInt(jpRaw || '0', 10);
    if (!Number.isInteger(parsedJp) || parsedJp < 0 || parsedJp > 100) {
      errors.push('Alokasi JP harus angka bulat 0–100.');
    } else if (!jpRaw) {
      warnings.push('Alokasi JP kosong, disetel 0.');
    }

    return {
      rowNumber,
      cpCode,
      matchedCurriculumItemId: matchedCp?.id || '',
      element: matchedCp?.element || '',
      grade,
      phase,
      code,
      description,
      atpOrder: Number.isInteger(parsedOrder) && parsedOrder >= 1 ? parsedOrder : idx + 1,
      semester,
      jpAllocation: Number.isInteger(parsedJp) && parsedJp >= 0 ? parsedJp : 0,
      sourceReference,
      valid: errors.length === 0,
      errors,
      warnings,
    };
  });
}

function findMatchingTpForImport(
  tpCode: string,
  parsedGrade: number | null,
  learningObjectives: LearningObjective[]
): { matched: LearningObjective | undefined; ambiguous: boolean } {
  const normCode = tpCode.trim().toLowerCase();
  if (!normCode) return { matched: undefined, ambiguous: false };

  const codeMatches = learningObjectives.filter(
    (tp) => tp.code.trim().toLowerCase() === normCode
  );
  if (codeMatches.length === 0) {
    return { matched: undefined, ambiguous: false };
  }
  if (parsedGrade != null) {
    const exact = codeMatches.find((tp) => tp.grade === parsedGrade);
    return { matched: exact, ambiguous: false };
  }
  if (codeMatches.length > 1) {
    return { matched: undefined, ambiguous: true };
  }
  return { matched: codeMatches[0], ambiguous: false };
}

/**
 * Validates imported Materi Pembelajaran rows linked by Kode TP to existing LearningObjective records.
 */
export function buildMaterialImportPreviewRows(
  rawRows: Record<string, string>[],
  learningObjectives: LearningObjective[],
  existingMaterials: Pick<MaterialItem, 'learningObjectiveId' | 'title'>[]
): MaterialImportPreviewRow[] {
  const existingKeys = new Set(
    existingMaterials.map(
      (m) => `${m.learningObjectiveId}:${m.title.trim().toLowerCase()}`
    )
  );
  const fileSeen = new Map<string, number>();

  return rawRows.map((row, idx) => {
    const rowNumber = idx + 2;
    const tpCode = pickField(row, ['kodetp', 'tp', 'tpcode', 'kode']);
    const gradeRaw = pickField(row, ['kelas', 'tingkat', 'grade']);
    const parsedGrade = gradeRaw ? parseGrade(gradeRaw) : null;
    const title = pickField(row, ['judulmateri', 'materi', 'judul', 'title', 'pokokbahasan']);
    const summary = pickField(row, ['ringkasan', 'deskripsi', 'uraian', 'summary']);
    const jpRaw = pickField(row, ['alokasijp', 'jp', 'jpallocation']);
    const resourceRef = pickField(row, [
      'referensisumber',
      'referensi',
      'sumber',
      'resourceref',
      'sumberbelajar',
    ]);
    const resourceUrl = pickField(row, ['tautansumber', 'url', 'resourceurl', 'link', 'tautan']);

    const errors: string[] = [];
    const warnings: string[] = [];

    if (gradeRaw && parsedGrade === null) {
      errors.push('Kolom Kelas tidak dikenali (gunakan I–VI atau 1–6).');
    }

    const { matched: matchedTp, ambiguous } = findMatchingTpForImport(
      tpCode,
      parsedGrade,
      learningObjectives
    );

    if (!tpCode) {
      errors.push('Kode TP wajib diisi.');
    } else if (ambiguous) {
      errors.push(`Kode TP "${tpCode}" ditemukan di lebih dari satu kelas; isi kolom Kelas.`);
    } else if (!matchedTp) {
      errors.push(
        `Kode TP "${tpCode}" tidak ditemukan${parsedGrade ? ` di Kelas ${parsedGrade}` : ''}.`
      );
    }

    if (title.length < CURRICULUM_LIMITS.materialTitleMin) {
      errors.push(`Judul materi minimal ${CURRICULUM_LIMITS.materialTitleMin} karakter.`);
    } else if (title.length > CURRICULUM_LIMITS.materialTitleMax) {
      errors.push(`Judul materi maksimal ${CURRICULUM_LIMITS.materialTitleMax} karakter.`);
    } else if (matchedTp) {
      const key = `${matchedTp.id}:${title.toLowerCase()}`;
      if (existingKeys.has(key)) {
        errors.push(`Materi "${title}" pada TP ${matchedTp.code} sudah ada di database.`);
      } else if (fileSeen.has(key)) {
        errors.push(`Duplikat materi pada TP yang sama dengan baris ${fileSeen.get(key)}.`);
      } else {
        fileSeen.set(key, rowNumber);
      }
    }

    if (summary.length > CURRICULUM_LIMITS.materialSummaryMax) {
      errors.push(`Ringkasan maksimal ${CURRICULUM_LIMITS.materialSummaryMax} karakter.`);
    }

    let parsedJp = matchedTp ? matchedTp.jpAllocation : 0;
    if (jpRaw) {
      const n = Number.parseInt(jpRaw, 10);
      if (!Number.isInteger(n) || n < 0 || n > 100) {
        errors.push('Alokasi JP harus angka bulat 0–100.');
        parsedJp = 0;
      } else {
        parsedJp = n;
      }
    } else if (matchedTp) {
      warnings.push(`Alokasi JP kosong, mengikuti JP TP (${matchedTp.jpAllocation} JP).`);
    }

    if (resourceRef.length > 300) {
      errors.push('Referensi sumber maksimal 300 karakter.');
    }

    if (resourceUrl && !isValidOptionalHttpUrl(resourceUrl)) {
      errors.push('Tautan sumber harus diawali http:// atau https://.');
    }

    const semesterRaw = pickField(row, ['semester', 'smt']);
    if (semesterRaw && matchedTp) {
      const parsedSem = parseSemester(semesterRaw);
      if (parsedSem && parsedSem !== matchedTp.semester) {
        warnings.push(
          `Semester di berkas berbeda dengan TP ${matchedTp.code} (mengikuti TP: ${matchedTp.semester === 'ganjil' ? 'Ganjil' : 'Genap'}).`
        );
      }
    }

    return {
      rowNumber,
      tpCode,
      matchedLearningObjectiveId: matchedTp?.id || '',
      grade: matchedTp?.grade ?? parsedGrade,
      phase: matchedTp?.phase ?? '',
      semester: matchedTp?.semester ?? '',
      title,
      summary,
      jpAllocation: parsedJp,
      resourceRef,
      resourceUrl,
      valid: errors.length === 0,
      errors,
      warnings,
    };
  });
}

/**
 * Validates imported Prota or Prosem rows linked by Kode TP to existing LearningObjective records.
 */
export function buildPlanImportPreviewRows(
  rawRows: Record<string, string>[],
  planType: PlanType,
  learningObjectives: LearningObjective[],
  existingPlans: Pick<
    LearningPlan,
    'planType' | 'learningObjectiveId' | 'materialTitle' | 'month' | 'weekRange'
  >[]
): LearningPlanImportPreviewRow[] {
  const existingKeys = new Set(
    existingPlans
      .filter((p) => p.planType === planType)
      .map(
        (p) =>
          `${p.learningObjectiveId}:${p.materialTitle.trim().toLowerCase()}:${p.month.trim().toLowerCase()}:${p.weekRange.trim().toLowerCase()}`
      )
  );
  const fileSeen = new Map<string, number>();

  return rawRows.map((row, idx) => {
    const rowNumber = idx + 2;
    const tpCode = pickField(row, ['kodetp', 'tp', 'tpcode', 'kode']);
    const gradeRaw = pickField(row, ['kelas', 'tingkat', 'grade']);
    const parsedGrade = gradeRaw ? parseGrade(gradeRaw) : null;
    const materialTitle = pickField(row, [
      'materipokokbahasan',
      'pokokbahasan',
      'judulmateri',
      'materi',
      'topik',
      'materialtitle',
      'title',
    ]);
    const jpRaw = pickField(row, ['alokasijp', 'jp', 'jpallocation']);
    const month = pickField(row, ['bulan', 'month']);
    const weekRange = pickField(row, ['rentangpekan', 'pekan', 'minggu', 'weekrange', 'rentangminggu']);
    const notes = pickField(row, ['catatan', 'keterangan', 'notes']);

    const errors: string[] = [];
    const warnings: string[] = [];

    if (gradeRaw && parsedGrade === null) {
      errors.push('Kolom Kelas tidak dikenali (gunakan I–VI atau 1–6).');
    }

    const { matched: matchedTp, ambiguous } = findMatchingTpForImport(
      tpCode,
      parsedGrade,
      learningObjectives
    );

    if (!tpCode) {
      errors.push('Kode TP wajib diisi.');
    } else if (ambiguous) {
      errors.push(`Kode TP "${tpCode}" ditemukan di lebih dari satu kelas; isi kolom Kelas.`);
    } else if (!matchedTp) {
      errors.push(
        `Kode TP "${tpCode}" tidak ditemukan${parsedGrade ? ` di Kelas ${parsedGrade}` : ''}.`
      );
    }

    if (materialTitle.length < 1 || materialTitle.length > CURRICULUM_LIMITS.materialTitleMax) {
      errors.push(
        `Materi/pokok bahasan wajib diisi (1–${CURRICULUM_LIMITS.materialTitleMax} karakter).`
      );
    }

    let parsedJp = 0;
    if (jpRaw) {
      const n = Number.parseInt(jpRaw, 10);
      if (!Number.isInteger(n) || n < 1 || n > 100) {
        errors.push('Alokasi JP harus angka bulat 1–100.');
      } else {
        parsedJp = n;
      }
    } else if (matchedTp && matchedTp.jpAllocation >= 1) {
      parsedJp = Math.min(100, matchedTp.jpAllocation);
      warnings.push(`Alokasi JP kosong, mengikuti JP TP (${parsedJp} JP).`);
    } else {
      errors.push('Alokasi JP wajib diisi (angka bulat 1–100).');
    }

    if (planType === 'prosem' && !month) {
      errors.push('Bulan wajib diisi untuk Program Semester (Prosem).');
    } else if (month.length > 20) {
      errors.push('Nama bulan maksimal 20 karakter.');
    }

    if (weekRange.length > 30) {
      errors.push('Rentang pekan maksimal 30 karakter.');
    }

    if (notes.length > 300) {
      errors.push('Catatan maksimal 300 karakter.');
    }

    if (matchedTp && materialTitle && month.length <= 20 && weekRange.length <= 30) {
      const key = `${matchedTp.id}:${materialTitle.toLowerCase()}:${month.toLowerCase()}:${weekRange.toLowerCase()}`;
      if (existingKeys.has(key)) {
        errors.push(`Entri "${materialTitle}" pada TP ${matchedTp.code} sudah ada di database.`);
      } else if (fileSeen.has(key)) {
        errors.push(`Duplikat entri dengan baris ${fileSeen.get(key)}.`);
      } else {
        fileSeen.set(key, rowNumber);
      }
    }

    return {
      rowNumber,
      planType,
      tpCode,
      matchedLearningObjectiveId: matchedTp?.id || '',
      grade: matchedTp?.grade ?? parsedGrade,
      phase: matchedTp?.phase ?? '',
      semester: matchedTp?.semester ?? '',
      materialTitle,
      jpAllocation: parsedJp,
      month,
      weekRange,
      notes,
      valid: errors.length === 0,
      errors,
      warnings,
    };
  });
}
