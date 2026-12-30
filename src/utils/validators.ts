import {
  ACADEMIC_YEAR_NAME_PATTERN,
  EMAIL_PATTERN,
  FIELD_LIMITS,
  ID_PATTERN,
  ISO_DATE_PATTERN,
  NPSN_PATTERN,
} from './constants';
import type {
  AcademicYear,
  AcademicYearFormInput,
  AdminTaskFormInput,
  SchoolFormInput,
  SemesterType,
  UserRole,
} from '../types';

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return (
    trimmed.length > 3 &&
    trimmed.length <= FIELD_LIMITS.email &&
    EMAIL_PATTERN.test(trimmed)
  );
}

export function isValidId(id: string): boolean {
  return id.length > 0 && id.length <= FIELD_LIMITS.uid && ID_PATTERN.test(id);
}

export function validateLoginForm(email: string, password: string): ValidationResult {
  const errors: Record<string, string> = {};
  if (!email.trim()) {
    errors.email = 'Alamat email wajib diisi.';
  } else if (!isValidEmail(email)) {
    errors.email = 'Format alamat email tidak valid.';
  }

  if (!password) {
    errors.password = 'Kata sandi wajib diisi.';
  } else if (password.length < 6) {
    errors.password = 'Kata sandi minimal 6 karakter.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateRegisterForm(
  displayName: string,
  email: string,
  password: string,
  confirmPassword: string
): ValidationResult {
  const errors = validateLoginForm(email, password).errors;
  const name = displayName.trim();
  if (!name || name.length < FIELD_LIMITS.displayNameMin) {
    errors.displayName = 'Nama lengkap minimal 2 karakter.';
  } else if (name.length > FIELD_LIMITS.displayNameMax) {
    errors.displayName = `Nama lengkap maksimal ${FIELD_LIMITS.displayNameMax} karakter.`;
  }

  if (password !== confirmPassword) {
    errors.confirmPassword = 'Konfirmasi kata sandi tidak cocok.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateAcademicYearForm(
  input: AcademicYearFormInput,
  existingYears: Pick<AcademicYear, 'id' | 'name' | 'activeSemester'>[],
  editingId?: string
): ValidationResult {
  const errors: Record<string, string> = {};
  const name = input.name.trim();

  if (!ACADEMIC_YEAR_NAME_PATTERN.test(name)) {
    errors.name = 'Gunakan format YYYY/YYYY (contoh: 2025/2026).';
  } else {
    const [startYr, endYr] = name.split('/').map(Number);
    if (endYr !== startYr + 1) {
      errors.name = 'Tahun akhir harus tepat 1 tahun setelah tahun awal.';
    } else {
      const duplicate = existingYears.some(
        (yr) =>
          yr.name === name &&
          yr.activeSemester === input.activeSemester &&
          yr.id !== editingId
      );
      if (duplicate) {
        const semLabel = input.activeSemester === 'ganjil' ? 'Ganjil' : 'Genap';
        errors.name = `Tahun ajaran ${name} Semester ${semLabel} sudah terdaftar.`;
      }
    }
  }

  if (!ISO_DATE_PATTERN.test(input.startDate)) {
    errors.startDate = 'Tanggal mulai wajib diisi (YYYY-MM-DD).';
  }
  if (!ISO_DATE_PATTERN.test(input.endDate)) {
    errors.endDate = 'Tanggal selesai wajib diisi (YYYY-MM-DD).';
  }
  if (
    ISO_DATE_PATTERN.test(input.startDate) &&
    ISO_DATE_PATTERN.test(input.endDate) &&
    input.startDate >= input.endDate
  ) {
    errors.endDate = 'Tanggal selesai harus setelah tanggal mulai.';
  }

  const curriculum = input.curriculumType.trim();
  if (curriculum.length < FIELD_LIMITS.curriculumTypeMin) {
    errors.curriculumType = 'Kurikulum wajib diisi.';
  } else if (curriculum.length > FIELD_LIMITS.curriculumTypeMax) {
    errors.curriculumType = `Kurikulum maksimal ${FIELD_LIMITS.curriculumTypeMax} karakter.`;
  }

  if (input.notes.length > FIELD_LIMITS.notes) {
    errors.notes = `Catatan maksimal ${FIELD_LIMITS.notes} karakter.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateSchoolForm(input: SchoolFormInput): ValidationResult {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const npsn = input.npsn.trim();

  if (name.length < FIELD_LIMITS.schoolNameMin) {
    errors.name = 'Nama sekolah minimal 3 karakter.';
  } else if (name.length > FIELD_LIMITS.schoolNameMax) {
    errors.name = `Nama sekolah maksimal ${FIELD_LIMITS.schoolNameMax} karakter.`;
  }

  if (!NPSN_PATTERN.test(npsn)) {
    errors.npsn = 'NPSN harus terdiri dari tepat 8 digit angka.';
  }

  if (!input.educationLevel.trim() || input.educationLevel.trim().length > FIELD_LIMITS.educationLevel) {
    errors.educationLevel = 'Jenjang pendidikan wajib diisi (maks 40 karakter).';
  }

  if (input.address.trim().length > FIELD_LIMITS.address) {
    errors.address = `Alamat maksimal ${FIELD_LIMITS.address} karakter.`;
  }

  if (input.headmasterName.trim().length > FIELD_LIMITS.personName) {
    errors.headmasterName = `Nama kepala sekolah maksimal ${FIELD_LIMITS.personName} karakter.`;
  }

  if (input.paiTeacherName.trim().length > FIELD_LIMITS.personName) {
    errors.paiTeacherName = `Nama guru PAI maksimal ${FIELD_LIMITS.personName} karakter.`;
  }

  if (input.headmasterNip.trim().length > FIELD_LIMITS.nipMax) {
    errors.headmasterNip = `NIP maksimal ${FIELD_LIMITS.nipMax} karakter.`;
  }

  if (input.paiTeacherNip.trim().length > FIELD_LIMITS.nipMax) {
    errors.paiTeacherNip = `NIP maksimal ${FIELD_LIMITS.nipMax} karakter.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateAdminTaskForm(input: AdminTaskFormInput): ValidationResult {
  const errors: Record<string, string> = {};
  const title = input.title.trim();

  if (title.length < FIELD_LIMITS.taskTitleMin) {
    errors.title = 'Judul tugas minimal 3 karakter.';
  } else if (title.length > FIELD_LIMITS.taskTitleMax) {
    errors.title = `Judul tugas maksimal ${FIELD_LIMITS.taskTitleMax} karakter.`;
  }

  if (!ISO_DATE_PATTERN.test(input.dueDate)) {
    errors.dueDate = 'Batas waktu wajib diisi dengan format tanggal valid.';
  }

  if (input.notes.length > FIELD_LIMITS.taskNotes) {
    errors.notes = `Catatan maksimal ${FIELD_LIMITS.taskNotes} karakter.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function academicYearSlug(name: string, semester?: SemesterType): string {
  const base = `ta-${name.replace('/', '-').replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return semester ? `${base}-${semester}` : base;
}

export function canManageSystemConfig(role: UserRole | undefined): boolean {
  return role === 'admin';
}

export function canEditAcademicScores(role: UserRole | undefined): boolean {
  // Sesuai ketentuan: admin tidak otomatis dapat mengubah nilai akademik
  return role === 'guru';
}
