import {
  ISO_DATE_PATTERN,
  NISN_PATTERN,
  NIS_PATTERN,
  STUDENT_FIELD_LIMITS,
} from './constants';
import type {
  ClassFormInput,
  ClassRoom,
  CurriculumPhase,
  ImportPreviewRow,
  Student,
  StudentFormInput,
  StudentGender,
} from '../types';
import type { ValidationResult } from './validators';

export function gradeToPhase(grade: number): CurriculumPhase {
  if (grade <= 2) return 'A';
  if (grade <= 4) return 'B';
  return 'C';
}

export function normalizeClassSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/**
 * Prevents spreadsheet formula injection (CWE-1236) on Excel/CSV exports.
 */
export function sanitizeExcelCell(value: string | number | null | undefined): string {
  const str = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function validateClassForm(
  input: ClassFormInput,
  existingClasses: Pick<ClassRoom, 'id' | 'name'>[],
  editingId?: string
): ValidationResult {
  const errors: Record<string, string> = {};
  const name = input.name.trim();

  if (input.grade < 1 || input.grade > 6 || !Number.isInteger(input.grade)) {
    errors.grade = 'Tingkat kelas harus antara 1 sampai 6.';
  }

  if (name.length < STUDENT_FIELD_LIMITS.classNameMin) {
    errors.name = 'Nama kelas minimal 2 karakter.';
  } else if (name.length > STUDENT_FIELD_LIMITS.classNameMax) {
    errors.name = `Nama kelas maksimal ${STUDENT_FIELD_LIMITS.classNameMax} karakter.`;
  } else {
    const dup = existingClasses.some(
      (c) => c.name.trim().toLowerCase() === name.toLowerCase() && c.id !== editingId
    );
    if (dup) errors.name = `Kelas "${name}" sudah terdaftar.`;
  }

  if (input.homeroomTeacher.trim().length > STUDENT_FIELD_LIMITS.homeroomTeacherMax) {
    errors.homeroomTeacher = `Nama wali kelas maksimal ${STUDENT_FIELD_LIMITS.homeroomTeacherMax} karakter.`;
  }

  if (!Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 100) {
    errors.capacity = 'Kapasitas kelas harus 1–100 siswa.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateStudentForm(
  input: StudentFormInput,
  existingStudents: Pick<Student, 'id' | 'nis' | 'nisn'>[],
  editingId?: string
): ValidationResult {
  const errors: Record<string, string> = {};
  const fullName = input.fullName.trim();
  const nis = input.nis.trim();
  const nisn = input.nisn.trim();

  if (fullName.length < STUDENT_FIELD_LIMITS.fullNameMin) {
    errors.fullName = 'Nama lengkap minimal 2 karakter.';
  } else if (fullName.length > STUDENT_FIELD_LIMITS.fullNameMax) {
    errors.fullName = `Nama lengkap maksimal ${STUDENT_FIELD_LIMITS.fullNameMax} karakter.`;
  }

  if (nis.length > STUDENT_FIELD_LIMITS.nisMax) {
    errors.nis = `NIS maksimal ${STUDENT_FIELD_LIMITS.nisMax} karakter.`;
  } else if (!NIS_PATTERN.test(nis)) {
    errors.nis = 'NIS hanya boleh berisi huruf, angka, tanda hubung, atau garis miring.';
  } else if (nis) {
    const dupNis = existingStudents.some(
      (s) => s.id !== editingId && s.nis.trim().toLowerCase() === nis.toLowerCase()
    );
    if (dupNis) {
      errors.nis = `NIS "${nis}" sudah digunakan oleh peserta didik lain.`;
    }
  }

  if (!NISN_PATTERN.test(nisn)) {
    errors.nisn = 'NISN harus tepat 10 digit angka (atau kosongkan jika belum terbit).';
  } else if (nisn) {
    const dupNisn = existingStudents.some(
      (s) => s.id !== editingId && s.nisn.trim() === nisn
    );
    if (dupNisn) {
      errors.nisn = `NISN "${nisn}" sudah terdaftar di sistem.`;
    }
  }

  if (input.gender !== 'L' && input.gender !== 'P') {
    errors.gender = 'Pilih jenis kelamin (L/P).';
  }

  if (input.birthPlace.trim().length > STUDENT_FIELD_LIMITS.birthPlaceMax) {
    errors.birthPlace = `Tempat lahir maksimal ${STUDENT_FIELD_LIMITS.birthPlaceMax} karakter.`;
  }

  if (input.birthDate.trim() && !ISO_DATE_PATTERN.test(input.birthDate.trim())) {
    errors.birthDate = 'Gunakan format tanggal YYYY-MM-DD.';
  }

  if (!input.currentClassId) {
    errors.currentClassId = 'Kelas wajib dipilih.';
  }

  if (input.guardianName.trim().length > STUDENT_FIELD_LIMITS.guardianNameMax) {
    errors.guardianName = `Nama wali maksimal ${STUDENT_FIELD_LIMITS.guardianNameMax} karakter.`;
  }

  if (input.notes.trim().length > STUDENT_FIELD_LIMITS.notesMax) {
    errors.notes = `Catatan maksimal ${STUDENT_FIELD_LIMITS.notesMax} karakter.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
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

function parseGenderValue(raw: string): StudentGender | '' {
  const v = raw.trim().toLowerCase();
  if (v === 'l' || v === 'lk' || v === 'laki-laki' || v === 'lakilaki' || v === 'pria') {
    return 'L';
  }
  if (v === 'p' || v === 'pr' || v === 'perempuan' || v === 'wanita') {
    return 'P';
  }
  return '';
}

function parseDateString(raw: string): string {
  const v = raw.trim();
  if (!v) return '';
  if (ISO_DATE_PATTERN.test(v)) return v;
  // Support DD/MM/YYYY or DD-MM-YYYY
  const dmy = v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return v;
}

export function matchClassByLabel(
  label: string,
  classes: ClassRoom[]
): ClassRoom | null {
  const norm = label.trim().toLowerCase().replace(/^kelas\s*/i, '').trim();
  if (!norm) return null;

  const romanMap: Record<string, number> = {
    i: 1,
    '1': 1,
    ii: 2,
    '2': 2,
    iii: 3,
    '3': 3,
    iv: 4,
    '4': 4,
    v: 5,
    '5': 5,
    vi: 6,
    '6': 6,
  };

  // Exact class name match first
  const exact = classes.find(
    (c) =>
      c.name.trim().toLowerCase() === label.trim().toLowerCase() ||
      c.id.toLowerCase() === label.trim().toLowerCase()
  );
  if (exact) return exact;

  // Grade fallback match (e.g. "4" or "IV" -> Kelas IV)
  const targetGrade = romanMap[norm];
  if (targetGrade) {
    return classes.find((c) => c.grade === targetGrade) || null;
  }

  return null;
}

/**
 * Validates and builds a preview list from raw Excel JSON rows,
 * detecting duplicates BOTH inside the uploaded file and against existing Firestore records.
 */
export function buildImportPreviewRows(
  rawRows: Record<string, string>[],
  classes: ClassRoom[],
  existingStudents: Pick<Student, 'nis' | 'nisn'>[]
): ImportPreviewRow[] {
  const existingNisn = new Set(
    existingStudents.map((s) => s.nisn.trim()).filter(Boolean)
  );
  const existingNis = new Set(
    existingStudents.map((s) => s.nis.trim().toLowerCase()).filter(Boolean)
  );

  const fileNisnSeen = new Map<string, number>();
  const fileNisSeen = new Map<string, number>();

  return rawRows.map((row, idx) => {
    const rowNumber = idx + 2; // Excel row (1 = header)
    const fullName = pickField(row, ['namalengkap', 'nama', 'namasiswa', 'pesertadidik']);
    const nis = pickField(row, ['nis', 'nomorinduk']);
    const nisnRaw = pickField(row, ['nisn']).replace(/\s+/g, '');
    const nisn = nisnRaw.replace(/^'/, '');
    const genderRaw = pickField(row, ['jk', 'jeniskelamin', 'lp', 'gender']);
    const gender = parseGenderValue(genderRaw);
    const birthPlace = pickField(row, ['tempatlahir', 'tmplahir']);
    const birthDate = parseDateString(pickField(row, ['tanggallahir', 'tgllahir', 'birthdate']));
    const classLabel = pickField(row, ['kelas', 'rombel', 'tingkat']);
    const guardianName = pickField(row, ['namaorangtua', 'namawali', 'orangtua', 'wali']);
    const notes = pickField(row, ['catatan', 'keterangan']);

    const errors: string[] = [];
    const warnings: string[] = [];

    if (fullName.length < STUDENT_FIELD_LIMITS.fullNameMin) {
      errors.push('Nama lengkap wajib diisi (min 2 karakter).');
    } else if (fullName.length > STUDENT_FIELD_LIMITS.fullNameMax) {
      errors.push('Nama lengkap terlalu panjang (maks 150 karakter).');
    }

    if (nis) {
      const key = nis.toLowerCase();
      if (!NIS_PATTERN.test(nis) || nis.length > STUDENT_FIELD_LIMITS.nisMax) {
        errors.push('Format NIS tidak valid.');
      } else if (existingNis.has(key)) {
        errors.push(`NIS "${nis}" sudah ada di database.`);
      } else if (fileNisSeen.has(key)) {
        errors.push(`Duplikat NIS dengan baris ${fileNisSeen.get(key)}.`);
      } else {
        fileNisSeen.set(key, rowNumber);
      }
    }

    if (nisn) {
      if (!NISN_PATTERN.test(nisn)) {
        errors.push('NISN harus 10 digit angka.');
      } else if (existingNisn.has(nisn)) {
        errors.push(`NISN "${nisn}" sudah ada di database.`);
      } else if (fileNisnSeen.has(nisn)) {
        errors.push(`Duplikat NISN dengan baris ${fileNisnSeen.get(nisn)}.`);
      } else {
        fileNisnSeen.set(nisn, rowNumber);
      }
    } else {
      warnings.push('NISN kosong.');
    }

    if (!gender) {
      errors.push('Jenis kelamin harus L atau P.');
    }

    if (birthDate && !ISO_DATE_PATTERN.test(birthDate)) {
      errors.push('Format tanggal lahir tidak valid (gunakan YYYY-MM-DD atau DD/MM/YYYY).');
    }

    const matchedClass = matchClassByLabel(classLabel, classes);
    if (!matchedClass) {
      errors.push(
        classLabel
          ? `Kelas "${classLabel}" tidak ditemukan.`
          : 'Kolom Kelas wajib diisi (I–VI).'
      );
    }

    return {
      rowNumber,
      fullName,
      nis,
      nisn,
      gender,
      birthPlace,
      birthDate,
      className: matchedClass?.name || classLabel,
      matchedClassId: matchedClass?.id || '',
      matchedGrade: matchedClass?.grade || 1,
      guardianName,
      notes,
      valid: errors.length === 0,
      errors,
      warnings,
    };
  });
}
