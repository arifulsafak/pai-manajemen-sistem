import { deduplicateActiveMutabaahRecords } from './mutabaahRecapUtils';
import { isHomeObservationSource } from './mutabaahHomeUtils';
import type {
  ClassRoom,
  FamilyAccount,
  FamilyDashboardChildItem,
  FamilyLink,
  FamilyLinkAction,
  FamilyPinStatus,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahRecord,
  Student,
} from '../types';

export const FAMILY_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{2,29}$/;

export const FAMILY_PIN_STATUS_META: Record<
  FamilyPinStatus,
  { label: string; className: string }
> = {
  not_configured_no_backend: {
    label: 'Belum Aktif (Menunggu Backend)',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  reset_requested: {
    label: 'Reset PIN Diminta',
    className: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  active_server: {
    label: 'Aktif (Server)',
    className: 'bg-toska-50 text-toska-800 border-toska-200',
  },
};

export const FAMILY_LINK_ACTION_LABELS: Record<FamilyLinkAction, string> = {
  create_account: 'Buat Akun Keluarga',
  update_account: 'Ubah Data Wali',
  link_child: 'Hubungkan Anak',
  unlink_child: 'Lepaskan Hubungan Anak',
  transfer_child: 'Pindahkan Wali',
  deactivate_account: 'Nonaktifkan Akun',
  reactivate_account: 'Aktifkan Kembali Akun',
  request_pin_reset: 'Permintaan Reset PIN',
  link_google_email: 'Tautkan Email Google',
};

export const FAMILY_GOOGLE_STATUS_META = {
  connected: {
    label: 'Google Aktif',
    className: 'bg-toska-50 text-toska-800 border-toska-200',
  },
  awaiting_login: {
    label: 'Menunggu Login Google',
    className: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  unlinked: {
    label: 'Belum Ditautkan',
    className: 'bg-slate-50 text-slate-600 border-slate-200',
  },
} as const;

export function normalizeGoogleEmail(raw: string): string {
  return raw.trim().toLowerCase().slice(0, 200);
}

export function isValidGoogleEmail(raw: string): boolean {
  const email = normalizeGoogleEmail(raw);
  if (!email) return true; // optional field
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;
}

export function getFamilyGoogleStatus(
  account: Pick<FamilyAccount, 'linkedGoogleEmail' | 'linkedAuthUid'>
): keyof typeof FAMILY_GOOGLE_STATUS_META {
  if (account.linkedGoogleEmail && account.linkedAuthUid) return 'connected';
  if (account.linkedGoogleEmail) return 'awaiting_login';
  return 'unlinked';
}

export function validateFamilyGoogleEmailChange(params: {
  familyId: string;
  currentEmail?: string;
  nextEmail: string;
  existingAccounts: Array<Pick<FamilyAccount, 'id' | 'isActive' | 'linkedGoogleEmail'>>;
  allowEmpty?: boolean;
}): { valid: boolean; normalizedEmail: string; error?: string; mode: 'link' | 'replace' | 'unlink' } {
  const prev = normalizeGoogleEmail(params.currentEmail || '');
  const next = normalizeGoogleEmail(params.nextEmail || '');

  if (!next) {
    if (params.allowEmpty) {
      return { valid: true, normalizedEmail: '', mode: 'unlink' };
    }
    return {
      valid: false,
      normalizedEmail: '',
      mode: prev ? 'replace' : 'link',
      error: prev ? 'Masukkan email Google baru terlebih dahulu.' : 'Masukkan email Google wali terlebih dahulu.',
    };
  }

  if (!isValidGoogleEmail(next)) {
    return {
      valid: false,
      normalizedEmail: next,
      mode: prev ? 'replace' : 'link',
      error: 'Format email Google wali tidak valid.',
    };
  }

  if (prev && next === prev) {
    return {
      valid: false,
      normalizedEmail: next,
      mode: 'replace',
      error: 'Email Google baru sama dengan email yang sedang aktif.',
    };
  }

  const duplicate = params.existingAccounts.some(
    (acc) =>
      acc.id !== params.familyId &&
      acc.isActive &&
      normalizeGoogleEmail(acc.linkedGoogleEmail || '') === next
  );
  if (duplicate) {
    return {
      valid: false,
      normalizedEmail: next,
      mode: prev ? 'replace' : 'link',
      error: `Email ${next} sudah tertaut ke akun keluarga aktif lain.`,
    };
  }

  return {
    valid: true,
    normalizedEmail: next,
    mode: prev ? 'replace' : 'link',
  };
}

export const DEFAULT_RELATIONSHIP_LABELS = [
  'Orang Tua / Wali',
  'Ayah',
  'Ibu',
  'Wali Keluarga',
  'Kakak / Saudara',
] as const;

export function normalizeFamilyCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9_-]/g, '');
}

function fnv1aHex32(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function makeFamilyAccountId(familyCode: string): string {
  const normalized = normalizeFamilyCode(familyCode);
  const slug = normalized.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'kel';
  const hash = fnv1aHex32(normalized, 0x811c9dc5);
  return `fam-${slug}-${hash}`;
}

export function makeFamilyLinkId(familyId: string, studentId: string): string {
  const h1 = fnv1aHex32(`${familyId}|${studentId}`, 0x811c9dc5);
  const h2 = fnv1aHex32(`${familyId}|${studentId}`, 0x050c5d1f);
  return `flk-${h1}${h2}`;
}

export function generateSuggestedFamilyCode(existingAccounts: FamilyAccount[]): string {
  const used = new Set(existingAccounts.map((a) => normalizeFamilyCode(a.familyCode)));
  for (let n = 1; n <= 9999; n += 1) {
    const candidate = `KEL-${String(n).padStart(3, '0')}`;
    if (!used.has(candidate)) return candidate;
  }
  return `KEL-${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

/**
 * Pure access-control verification guard:
 * Never trust studentId from the frontend alone. A family account may ONLY read/submit
 * data for a student that belongs to the same school, while the family account is active,
 * AND an active FamilyLink binds that exact familyId to that exact studentId.
 */
export function canFamilyAccessStudent(
  account: FamilyAccount | null | undefined,
  links: FamilyLink[],
  targetStudentId: string
): { allowed: boolean; reason?: string } {
  if (!account) {
    return { allowed: false, reason: 'Akun keluarga tidak ditemukan.' };
  }
  if (!account.isActive) {
    return { allowed: false, reason: 'Akun keluarga sedang dinonaktifkan oleh admin.' };
  }
  if (!targetStudentId || !targetStudentId.trim()) {
    return { allowed: false, reason: 'Identitas peserta didik tidak valid.' };
  }
  const hasActiveLink = links.some(
    (link) =>
      link.isActive &&
      link.schoolId === account.schoolId &&
      link.familyId === account.id &&
      link.studentId === targetStudentId
  );
  if (!hasActiveLink || !account.linkedStudentIds.includes(targetStudentId)) {
    return {
      allowed: false,
      reason: 'Akses ditolak: peserta didik tidak terhubung secara sah dengan akun keluarga ini.',
    };
  }
  return { allowed: true };
}

export function findActiveFamilyLinkForStudent(
  links: FamilyLink[],
  studentId: string
): FamilyLink | undefined {
  return links.find((l) => l.isActive && l.studentId === studentId);
}

export function validateCreateFamilyAccountForm(params: {
  familyCode: string;
  guardianName: string;
  contactPhone: string;
  linkedGoogleEmail?: string;
  notes: string;
  selectedStudentIds: string[];
  relationshipLabel: string;
  existingAccounts: FamilyAccount[];
  existingLinks: FamilyLink[];
}): { valid: boolean; errors: Record<string, string>; normalizedCode: string } {
  const {
    familyCode,
    guardianName,
    contactPhone,
    linkedGoogleEmail = '',
    notes,
    selectedStudentIds,
    relationshipLabel,
    existingAccounts,
    existingLinks,
  } = params;

  const errors: Record<string, string> = {};
  const normalizedCode = normalizeFamilyCode(familyCode);

  if (!FAMILY_CODE_REGEX.test(normalizedCode)) {
    errors.familyCode =
      'ID keluarga minimal 3–30 karakter (huruf kapital, angka, tanda - atau _).';
  } else if (
    existingAccounts.some((acc) => normalizeFamilyCode(acc.familyCode) === normalizedCode)
  ) {
    errors.familyCode = `ID keluarga ${normalizedCode} sudah digunakan akun lain.`;
  }

  if (guardianName.trim().length < 2 || guardianName.trim().length > 120) {
    errors.guardianName = 'Nama orang tua/wali wajib 2–120 karakter.';
  }

  const cleanPhone = contactPhone.trim();
  if (cleanPhone.length > 30) {
    errors.contactPhone = 'Nomor kontak maksimal 30 karakter.';
  } else if (cleanPhone && !/^[0-9+\-\s()]{6,30}$/.test(cleanPhone)) {
    errors.contactPhone = 'Format nomor kontak tidak valid.';
  }

  const cleanEmail = normalizeGoogleEmail(linkedGoogleEmail);
  if (cleanEmail && !isValidGoogleEmail(cleanEmail)) {
    errors.linkedGoogleEmail = 'Format email Google wali tidak valid.';
  } else if (
    cleanEmail &&
    existingAccounts.some(
      (acc) => acc.isActive && normalizeGoogleEmail(acc.linkedGoogleEmail || '') === cleanEmail
    )
  ) {
    errors.linkedGoogleEmail = `Email ${cleanEmail} sudah tertaut ke akun keluarga aktif lain.`;
  }

  if (notes.trim().length > 400) {
    errors.notes = 'Catatan maksimal 400 karakter.';
  }

  if (relationshipLabel.trim().length < 2 || relationshipLabel.trim().length > 40) {
    errors.relationshipLabel = 'Hubungan wali wajib 2–40 karakter.';
  }

  const uniqueSelected = Array.from(new Set(selectedStudentIds.filter(Boolean)));
  if (uniqueSelected.length === 0) {
    errors.selectedStudentIds = 'Hubungkan minimal 1 peserta didik ke akun keluarga ini.';
  } else if (uniqueSelected.length > 10) {
    errors.selectedStudentIds = 'Maksimal 10 peserta didik per akun keluarga.';
  } else {
    for (const sid of uniqueSelected) {
      const existingActive = findActiveFamilyLinkForStudent(existingLinks, sid);
      if (existingActive) {
        errors.selectedStudentIds = `${existingActive.studentName} sudah terhubung aktif ke akun ${existingActive.familyCode}. Gunakan fitur Pindahkan Wali jika ingin memindahkan hubungan.`;
        break;
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalizedCode,
  };
}

export function validateTransferChildRequest(params: {
  sourceFamily: FamilyAccount | null;
  targetFamily: FamilyAccount | null;
  studentId: string;
  reason: string;
  existingLinks: FamilyLink[];
}): { valid: boolean; error?: string } {
  const { sourceFamily, targetFamily, studentId, reason, existingLinks } = params;
  if (!sourceFamily || !targetFamily) {
    return { valid: false, error: 'Pilih akun keluarga asal dan tujuan yang valid.' };
  }
  if (sourceFamily.id === targetFamily.id) {
    return { valid: false, error: 'Akun keluarga tujuan harus berbeda dari akun asal.' };
  }
  if (!targetFamily.isActive) {
    return {
      valid: false,
      error: 'Akun keluarga tujuan sedang nonaktif. Aktifkan terlebih dahulu sebelum memindahkan anak.',
    };
  }
  if (targetFamily.linkedStudentIds.length >= 10) {
    return { valid: false, error: 'Akun keluarga tujuan sudah mencapai batas maksimal 10 anak.' };
  }
  const activeLink = existingLinks.find(
    (l) => l.isActive && l.familyId === sourceFamily.id && l.studentId === studentId
  );
  if (!activeLink) {
    return {
      valid: false,
      error: 'Siswa tersebut tidak memiliki hubungan aktif pada akun keluarga asal.',
    };
  }
  if (reason.trim().length < 5) {
    return {
      valid: false,
      error: 'Tuliskan alasan pemindahan hubungan wali minimal 5 karakter.',
    };
  }
  return { valid: true };
}

/**
 * Builds the strictly isolated per-child dashboard view for a single FamilyAccount.
 * Every metric, weekly progress count, report, verification status, and record history
 * belongs exclusively to that child's studentId — zero cross-child mixing.
 */
export function buildFamilyDashboardView(params: {
  account: FamilyAccount;
  links: FamilyLink[];
  students: Student[];
  classes: ClassRoom[];
  indicators: MutabaahIndicator[];
  records: MutabaahRecord[];
  homeReports: MutabaahHomeReport[];
  weekStart: string;
  weekEnd: string;
}): FamilyDashboardChildItem[] {
  const {
    account,
    links,
    students,
    classes,
    indicators,
    records,
    homeReports,
    weekStart,
    weekEnd,
  } = params;

  const studentById = new Map(students.map((s) => [s.id, s]));
  const classById = new Map(classes.map((c) => [c.id, c]));
  const activeLinks = links.filter(
    (l) =>
      l.isActive &&
      l.schoolId === account.schoolId &&
      l.familyId === account.id &&
      account.linkedStudentIds.includes(l.studentId)
  );

  const activeUniqueRecords = deduplicateActiveMutabaahRecords(records);

  return activeLinks
    .map((link): FamilyDashboardChildItem | null => {
      const student = studentById.get(link.studentId);
      if (!student) return null;
      const classRoom = classById.get(student.currentClassId) || null;
      const phase = classRoom?.phase || link.phase;
      const activePhaseIndicators = indicators.filter(
        (ind) => ind.isActive && ind.phase === phase
      );
      const plannedCount = activePhaseIndicators.length * 7;

      // Strict per-student isolation: only home-channel records for THIS studentId
      const isolatedHomeRecords = activeUniqueRecords
        .filter(
          (r) =>
            r.studentId === student.id && isHomeObservationSource(r.observationSource)
        )
        .sort((a, b) => b.date.localeCompare(a.date));

      const weekRecs = isolatedHomeRecords.filter(
        (r) => r.date >= weekStart && r.date <= weekEnd
      );
      // Deduplicate by (indicatorId, date) within this student so empty ≠ BELUM and no double counting
      const slotMap = new Map<string, MutabaahRecord>();
      for (const rec of weekRecs) {
        const key = `${rec.indicatorId}|${rec.date}`;
        if (!slotMap.has(key)) slotMap.set(key, rec);
      }

      let mCount = 0;
      let bCount = 0;
      let belumCount = 0;
      for (const rec of slotMap.values()) {
        if (rec.achievementCode === 'M') mCount += 1;
        else if (rec.achievementCode === 'B') bCount += 1;
        else if (rec.achievementCode === 'BELUM') belumCount += 1;
      }
      const filledCount = mCount + bCount + belumCount;

      const recentReports = homeReports
        .filter((rep) => rep.studentId === student.id)
        .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
      const currentWeekReport =
        recentReports.find((rep) => rep.weekStart === weekStart) || null;

      return {
        student,
        classRoom,
        link,
        currentWeekReport,
        currentWeekFilledCount: filledCount,
        currentWeekPlannedCount: plannedCount,
        currentWeekMandiriCount: mCount,
        currentWeekBimbinganCount: bCount,
        currentWeekBelumCount: belumCount,
        currentWeekEmptyCount: Math.max(0, plannedCount - filledCount),
        recentReports,
        isolatedHomeRecords,
      };
    })
    .filter((item): item is FamilyDashboardChildItem => item !== null)
    .sort((a, b) => {
      if (a.student.currentGrade !== b.student.currentGrade) {
        return a.student.currentGrade - b.student.currentGrade;
      }
      return a.student.fullName.localeCompare(b.student.fullName);
    });
}

export function getActiveFamilyForStudent(
  studentId: string,
  accounts: FamilyAccount[],
  links: FamilyLink[]
): { account: FamilyAccount; link: FamilyLink } | null {
  const link = findActiveFamilyLinkForStudent(links, studentId);
  if (!link) return null;
  const account = accounts.find((a) => a.id === link.familyId);
  if (!account) return null;
  return { account, link };
}
