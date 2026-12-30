import { ISO_DATE_PATTERN } from './constants';
import type {
  ClassRoom,
  CurriculumPhase,
  MutabaahAchievementCode,
  MutabaahDefaultLocation,
  MutabaahIndicator,
  MutabaahIndicatorCategory,
  MutabaahIndicatorFormInput,
  MutabaahLocation,
  MutabaahObservationSource,
  MutabaahRecord,
  MutabaahRecordFormInput,
  Student,
} from '../types';
import type { ValidationResult } from './validators';

export const MUTABAAH_PHASE_INFO: Record<
  CurriculumPhase,
  { title: string; gradeRange: string; focus: string }
> = {
  A: {
    title: 'Fase A',
    gradeRange: 'Kelas I & II',
    focus: 'Pembiasaan dasar ibadah, doa harian, wudu, kebersihan, salam, santun, dan empati.',
  },
  B: {
    title: 'Fase B',
    gradeRange: 'Kelas III & IV',
    focus: 'Tajwid dasar, murajaah, kemandirian ibadah, doa/zikir, hormat, tanggung jawab, tolong-menolong.',
  },
  C: {
    title: 'Fase C',
    gradeRange: 'Kelas V & VI',
    focus: 'Pesan ayat, murajaah, kemandirian ibadah, toleransi, anti-perundungan, lingkungan, musyawarah, amanah.',
  },
};

export const MUTABAAH_CATEGORY_LABELS: Record<MutabaahIndicatorCategory, string> = {
  ibadah: 'Ibadah Harian',
  alquran: "Al-Qur'an & Hafalan",
  doa_zikir: 'Doa & Zikir',
  akhlak: 'Akhlak & Adab',
  sosial: 'Kepedulian Sosial',
  lingkungan: 'Kebersihan & Lingkungan',
  kepemimpinan: 'Kepemimpinan & Amanah',
};

export const MUTABAAH_CODE_META: Record<
  MutabaahAchievementCode,
  { symbol: string; label: string; shortLabel: string; description: string }
> = {
  M: {
    symbol: 'M',
    label: 'Mandiri',
    shortLabel: 'Mandiri',
    description: 'Melaksanakan pembiasaan tanpa diingatkan.',
  },
  B: {
    symbol: 'B',
    label: 'Dengan Bimbingan',
    shortLabel: 'Bimbingan',
    description: 'Melaksanakan dengan bimbingan atau setelah diingatkan.',
  },
  BELUM: {
    symbol: '–',
    label: 'Belum Terlaksana',
    shortLabel: 'Belum',
    description: 'Terpantau belum melaksanakan pada hari tersebut (bukan nilai angka).',
  },
};

export const MUTABAAH_SOURCE_LABELS: Record<MutabaahObservationSource, string> = {
  PORTAL_ORANG_TUA: 'Rumah · Portal Orang Tua',
  KARTU_CETAK: 'Rumah · Kartu Cetak',
  wali_murid: 'Wali Murid (Lama)',
  guru_pai: 'Sekolah · Guru PAI',
  wali_kelas: 'Sekolah · Wali Kelas',
};

export const MUTABAAH_LOCATION_LABELS: Record<MutabaahLocation, string> = {
  sekolah: 'Sekolah',
  rumah: 'Rumah',
};

export const MUTABAAH_DEFAULT_LOCATION_LABELS: Record<MutabaahDefaultLocation, string> = {
  keduanya: 'Sekolah & Rumah',
  sekolah: 'Sekolah',
  rumah: 'Rumah',
};

export interface StarterMutabaahIndicator {
  id: string;
  phase: CurriculumPhase;
  category: MutabaahIndicatorCategory;
  label: string;
  description: string;
  defaultLocation: MutabaahDefaultLocation;
  orderIndex: number;
}

export const STARTER_MUTABAAH_INDICATORS: StarterMutabaahIndicator[] = [
  // Fase A — Kelas I & II
  {
    id: 'ind-a-01',
    phase: 'A',
    category: 'alquran',
    label: "Membaca Al-Qur'an / Iqra & surah pendek",
    description: 'Membiasakan membaca Iqra/Al-Qur’an atau mengulang surah pendek bersama guru/orang tua.',
    defaultLocation: 'keduanya',
    orderIndex: 10,
  },
  {
    id: 'ind-a-02',
    phase: 'A',
    category: 'doa_zikir',
    label: 'Membiasakan doa harian',
    description: 'Membaca doa sebelum/sesudah belajar, makan, tidur, atau kegiatan harian.',
    defaultLocation: 'keduanya',
    orderIndex: 20,
  },
  {
    id: 'ind-a-03',
    phase: 'A',
    category: 'ibadah',
    label: 'Praktik wudu dengan tertib',
    description: 'Melaksanakan urutan gerakan wudu dengan tertib dan menjaga air.',
    defaultLocation: 'sekolah',
    orderIndex: 30,
  },
  {
    id: 'ind-a-04',
    phase: 'A',
    category: 'ibadah',
    label: 'Melaksanakan salat fardu',
    description: 'Berlatih melaksanakan salat fardu sesuai jadwal bersama di rumah atau sekolah.',
    defaultLocation: 'rumah',
    orderIndex: 40,
  },
  {
    id: 'ind-a-05',
    phase: 'A',
    category: 'lingkungan',
    label: 'Menjaga kebersihan diri & sekitar',
    description: 'Membuang sampah pada tempatnya, merapikan alat belajar, dan menjaga kebersihan pakaian.',
    defaultLocation: 'keduanya',
    orderIndex: 50,
  },
  {
    id: 'ind-a-06',
    phase: 'A',
    category: 'akhlak',
    label: 'Mengucapkan salam saat bertemu',
    description: 'Membiasakan salam kepada guru, teman, dan orang tua dengan ramah.',
    defaultLocation: 'keduanya',
    orderIndex: 60,
  },
  {
    id: 'ind-a-07',
    phase: 'A',
    category: 'akhlak',
    label: 'Meminta maaf ketika melakukan kesalahan',
    description: 'Bersedia mengakui kesalahan dan mengucapkan maaf dengan baik.',
    defaultLocation: 'keduanya',
    orderIndex: 70,
  },
  {
    id: 'ind-a-08',
    phase: 'A',
    category: 'sosial',
    label: 'Perilaku santun & empati kepada teman',
    description: 'Berbicara sopan, mau berbagi, dan membantu teman yang membutuhkan.',
    defaultLocation: 'keduanya',
    orderIndex: 80,
  },

  // Fase B — Kelas III & IV
  {
    id: 'ind-b-01',
    phase: 'B',
    category: 'alquran',
    label: "Membaca Al-Qur'an dengan tajwid dasar",
    description: 'Memperhatikan panjang pendek (mad), huruf, dan makhraj dasar saat membaca.',
    defaultLocation: 'keduanya',
    orderIndex: 10,
  },
  {
    id: 'ind-b-02',
    phase: 'B',
    category: 'alquran',
    label: 'Murajaah hafalan surah pendek',
    description: 'Mengulang hafalan surah pendek secara terjadwal di sekolah atau rumah.',
    defaultLocation: 'keduanya',
    orderIndex: 20,
  },
  {
    id: 'ind-b-03',
    phase: 'B',
    category: 'ibadah',
    label: 'Melaksanakan ibadah secara lebih mandiri',
    description: 'Menyiapkan perlengkapan salat, wudu, dan mengikuti salat tanpa banyak diingatkan.',
    defaultLocation: 'keduanya',
    orderIndex: 30,
  },
  {
    id: 'ind-b-04',
    phase: 'B',
    category: 'doa_zikir',
    label: 'Membiasakan doa dan zikir',
    description: 'Membaca doa harian dan zikir sederhana setelah salat atau kegiatan belajar.',
    defaultLocation: 'keduanya',
    orderIndex: 40,
  },
  {
    id: 'ind-b-05',
    phase: 'B',
    category: 'akhlak',
    label: 'Menghormati orang tua dan guru',
    description: 'Mendengarkan nasihat, berbicara santun, dan mematuhi arahan baik.',
    defaultLocation: 'keduanya',
    orderIndex: 50,
  },
  {
    id: 'ind-b-06',
    phase: 'B',
    category: 'akhlak',
    label: 'Menunjukkan tanggung jawab tugas & barang',
    description: 'Menyelesaikan tugas tepat waktu dan menjaga perlengkapan milik pribadi maupun kelas.',
    defaultLocation: 'keduanya',
    orderIndex: 60,
  },
  {
    id: 'ind-b-07',
    phase: 'B',
    category: 'sosial',
    label: 'Menolong sesama di kelas atau rumah',
    description: 'Inisiatif membantu teman, anggota keluarga, atau warga sekolah yang memerlukan.',
    defaultLocation: 'keduanya',
    orderIndex: 70,
  },
  {
    id: 'ind-b-08',
    phase: 'B',
    category: 'lingkungan',
    label: 'Menjaga kebersihan & merawat lingkungan',
    description: 'Menjalankan piket kelas, hemat air/listrik, dan menjaga kerapian lingkungan sekitar.',
    defaultLocation: 'keduanya',
    orderIndex: 80,
  },

  // Fase C — Kelas V & VI
  {
    id: 'ind-c-01',
    phase: 'C',
    category: 'alquran',
    label: 'Membaca & memahami pesan pokok ayat',
    description: 'Membaca ayat Al-Qur’an pilihan dan menceritakan nilai kebaikan yang terkandung.',
    defaultLocation: 'keduanya',
    orderIndex: 10,
  },
  {
    id: 'ind-c-02',
    phase: 'C',
    category: 'alquran',
    label: 'Murajaah & penguatan bacaan Al-Qur’an',
    description: 'Menjaga kelancaran, ketepatan tajwid, dan konsistensi tadarus/murajaah.',
    defaultLocation: 'keduanya',
    orderIndex: 20,
  },
  {
    id: 'ind-c-03',
    phase: 'C',
    category: 'ibadah',
    label: 'Menunjukkan kemandirian ibadah harian',
    description: 'Melaksanakan salat fardu, wudu, dan adab ibadah atas kesadaran sendiri.',
    defaultLocation: 'keduanya',
    orderIndex: 30,
  },
  {
    id: 'ind-c-04',
    phase: 'C',
    category: 'sosial',
    label: 'Membiasakan toleransi & menghargai perbedaan',
    description: 'Menghormati teman dengan latar belakang, pendapat, atau kemampuan yang berbeda.',
    defaultLocation: 'keduanya',
    orderIndex: 40,
  },
  {
    id: 'ind-c-05',
    phase: 'C',
    category: 'sosial',
    label: 'Menghindari perundungan & berkata baik',
    description: 'Tidak mengejek, mengucilkan, atau menyakiti teman baik lisan maupun tindakan.',
    defaultLocation: 'keduanya',
    orderIndex: 50,
  },
  {
    id: 'ind-c-06',
    phase: 'C',
    category: 'lingkungan',
    label: 'Peduli kebersihan & kelestarian lingkungan',
    description: 'Berperan aktif menjaga fasilitas sekolah, mengelola sampah, dan peduli lingkungan.',
    defaultLocation: 'keduanya',
    orderIndex: 60,
  },
  {
    id: 'ind-c-07',
    phase: 'C',
    category: 'kepemimpinan',
    label: 'Bermusyawarah & menghargai pendapat',
    description: 'Menyampaikan pendapat secara santun dan menerima keputusan bersama.',
    defaultLocation: 'sekolah',
    orderIndex: 70,
  },
  {
    id: 'ind-c-08',
    phase: 'C',
    category: 'kepemimpinan',
    label: 'Kepemimpinan, amanah & tanggung jawab',
    description: 'Menjalankan amanah peran kelompok/kelas serta menjadi teladan positif bagi adik kelas.',
    defaultLocation: 'keduanya',
    orderIndex: 80,
  },
];

function fnv1aHex32(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function buildMutabaahDuplicateKey(
  academicYearId: string,
  studentId: string,
  indicatorId: string,
  date: string,
  observationSource: MutabaahObservationSource
): string {
  return [
    academicYearId.trim(),
    studentId.trim(),
    indicatorId.trim(),
    date.trim(),
    observationSource.trim(),
  ].join('|');
}

/**
 * Generates a short, deterministic, Firestore-safe ID strictly unique per
 * (academicYearId, studentId, indicatorId, date, observationSource).
 */
export function makeMutabaahRecordId(
  academicYearId: string,
  studentId: string,
  indicatorId: string,
  date: string,
  observationSource: MutabaahObservationSource
): string {
  const key = buildMutabaahDuplicateKey(
    academicYearId,
    studentId,
    indicatorId,
    date,
    observationSource
  );
  const h1 = fnv1aHex32(key, 0x811c9dc5);
  const h2 = fnv1aHex32(key, 0x050c5d1f);
  const compactDate = date.replace(/[^0-9]/g, '').slice(0, 8) || '00000000';
  return `mut-${compactDate}-${h1}${h2}`;
}

export function findDuplicateMutabaahRecord(
  records: MutabaahRecord[],
  candidate: Pick<
    MutabaahRecord,
    'academicYearId' | 'studentId' | 'indicatorId' | 'date' | 'observationSource'
  >,
  editingId?: string
): MutabaahRecord | undefined {
  const key = buildMutabaahDuplicateKey(
    candidate.academicYearId,
    candidate.studentId,
    candidate.indicatorId,
    candidate.date,
    candidate.observationSource
  );
  return records.find((rec) => {
    if (rec.isDeleted) return false;
    if (editingId && rec.id === editingId) return false;
    return (
      buildMutabaahDuplicateKey(
        rec.academicYearId,
        rec.studentId,
        rec.indicatorId,
        rec.date,
        rec.observationSource
      ) === key
    );
  });
}

export function validateMutabaahIndicatorForm(
  input: MutabaahIndicatorFormInput
): ValidationResult {
  const errors: Record<string, string> = {};
  const label = input.label.trim();
  const description = input.description.trim();

  if (!['A', 'B', 'C'].includes(input.phase)) {
    errors.phase = 'Pilih Fase A, B, atau C.';
  }
  if (!(input.category in MUTABAAH_CATEGORY_LABELS)) {
    errors.category = 'Kategori indikator tidak valid.';
  }
  if (label.length < 3 || label.length > 120) {
    errors.label = 'Nama indikator wajib diisi (3–120 karakter).';
  }
  if (description.length > 350) {
    errors.description = 'Deskripsi indikator maksimal 350 karakter.';
  }
  if (!['keduanya', 'sekolah', 'rumah'].includes(input.defaultLocation)) {
    errors.defaultLocation = 'Lokasi pemantauan tidak valid.';
  }
  if (!Number.isInteger(input.orderIndex) || input.orderIndex < 0 || input.orderIndex > 500) {
    errors.orderIndex = 'Urutan harus bilangan bulat 0–500.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateMutabaahRecordForm(
  input: MutabaahRecordFormInput
): ValidationResult {
  const errors: Record<string, string> = {};

  if (input.semester !== 'ganjil' && input.semester !== 'genap') {
    errors.semester = 'Semester harus Ganjil atau Genap.';
  }
  if (!input.classId.trim()) {
    errors.classId = 'Kelas wajib dipilih.';
  }
  if (!input.studentId.trim()) {
    errors.studentId = 'Peserta didik wajib dipilih.';
  }
  if (!ISO_DATE_PATTERN.test(input.date.trim())) {
    errors.date = 'Tanggal harus berformat YYYY-MM-DD.';
  }
  if (!input.indicatorId.trim()) {
    errors.indicatorId = 'Indikator pembiasaan wajib dipilih.';
  }
  if (input.location !== 'sekolah' && input.location !== 'rumah') {
    errors.location = 'Lokasi pemantauan harus Sekolah atau Rumah.';
  }
  if (
    input.achievementCode !== 'M' &&
    input.achievementCode !== 'B' &&
    input.achievementCode !== 'BELUM'
  ) {
    errors.achievementCode = 'Pilih kode capaian M, B, atau Belum Terlaksana (–).';
  }
  if (
    input.observationSource !== 'guru_pai' &&
    input.observationSource !== 'wali_kelas' &&
    input.observationSource !== 'wali_murid' &&
    input.observationSource !== 'KARTU_CETAK' &&
    input.observationSource !== 'PORTAL_ORANG_TUA'
  ) {
    errors.observationSource = 'Sumber pengamatan tidak valid.';
  }
  if (input.notes.trim().length > 400) {
    errors.notes = 'Catatan maksimal 400 karakter.';
  }
  if ((input.changeReason || '').trim().length > 250) {
    errors.changeReason = 'Alasan perubahan maksimal 250 karakter.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export interface MutabaahDailySummary {
  totalExpected: number;
  monitored: number;
  unmonitored: number;
  mandiri: number;
  bimbingan: number;
  belum: number;
}

/**
 * Counts M, B, BELUM (–), and explicitly keeps "belum dipantau" separate from BELUM.
 * Never converts codes into numeric scores (4/3/1).
 */
export function computeMutabaahCounts(
  records: MutabaahRecord[],
  expectedSlots: number
): MutabaahDailySummary {
  let mandiri = 0;
  let bimbingan = 0;
  let belum = 0;

  for (const r of records) {
    if (r.isDeleted) continue;
    if (r.achievementCode === 'M') mandiri += 1;
    else if (r.achievementCode === 'B') bimbingan += 1;
    else if (r.achievementCode === 'BELUM') belum += 1;
  }

  const monitored = mandiri + bimbingan + belum;
  const totalExpected = Math.max(monitored, expectedSlots);
  return {
    totalExpected,
    monitored,
    unmonitored: Math.max(0, totalExpected - monitored),
    mandiri,
    bimbingan,
    belum,
  };
}

export interface MutabaahDashboardStats {
  totalRecords: number;
  todayRecords: number;
  mandiriCount: number;
  bimbinganCount: number;
  belumCount: number;
  monitoredStudentCount: number;
  activeStudentCount: number;
  activeIndicatorsByPhase: Record<CurriculumPhase, number>;
  inactiveIndicatorCount: number;
  byPhase: Record<CurriculumPhase, { records: number; mandiri: number; bimbingan: number; belum: number; students: number }>;
  byLocation: Record<MutabaahLocation, number>;
  bySource: Record<MutabaahObservationSource, number>;
}

export function computeMutabaahDashboardStats(
  records: MutabaahRecord[],
  indicators: MutabaahIndicator[],
  students: Student[],
  classes: ClassRoom[],
  options: { todayIso: string; phaseFilter?: 'all' | CurriculumPhase; classFilter?: string }
): MutabaahDashboardStats {
  const activeClassIds = new Set(classes.filter((c) => c.isActive).map((c) => c.id));
  const phaseByClassId = new Map(classes.map((c) => [c.id, c.phase]));

  const filteredStudents = students.filter((s) => {
    if (s.status !== 'active') return false;
    if (activeClassIds.size > 0 && !activeClassIds.has(s.currentClassId)) return false;
    if (options.classFilter && options.classFilter !== 'all' && s.currentClassId !== options.classFilter) {
      return false;
    }
    if (
      options.phaseFilter &&
      options.phaseFilter !== 'all' &&
      phaseByClassId.get(s.currentClassId) !== options.phaseFilter
    ) {
      return false;
    }
    return true;
  });

  const filteredRecords = records.filter((r) => {
    if (r.isDeleted) return false;
    if (options.classFilter && options.classFilter !== 'all' && r.classId !== options.classFilter) {
      return false;
    }
    if (options.phaseFilter && options.phaseFilter !== 'all' && r.phase !== options.phaseFilter) {
      return false;
    }
    return true;
  });

  const activeIndicatorsByPhase: Record<CurriculumPhase, number> = { A: 0, B: 0, C: 0 };
  let inactiveIndicatorCount = 0;
  for (const ind of indicators) {
    if (ind.isActive) activeIndicatorsByPhase[ind.phase] += 1;
    else inactiveIndicatorCount += 1;
  }

  const phaseStudentSets: Record<CurriculumPhase, Set<string>> = {
    A: new Set(),
    B: new Set(),
    C: new Set(),
  };
  const byPhase: MutabaahDashboardStats['byPhase'] = {
    A: { records: 0, mandiri: 0, bimbingan: 0, belum: 0, students: 0 },
    B: { records: 0, mandiri: 0, bimbingan: 0, belum: 0, students: 0 },
    C: { records: 0, mandiri: 0, bimbingan: 0, belum: 0, students: 0 },
  };
  const byLocation: Record<MutabaahLocation, number> = { sekolah: 0, rumah: 0 };
  const bySource: Record<MutabaahObservationSource, number> = {
    PORTAL_ORANG_TUA: 0,
    KARTU_CETAK: 0,
    wali_murid: 0,
    guru_pai: 0,
    wali_kelas: 0,
  };
  const monitoredStudents = new Set<string>();

  let todayRecords = 0;
  let mandiriCount = 0;
  let bimbinganCount = 0;
  let belumCount = 0;

  for (const rec of filteredRecords) {
    if (rec.date === options.todayIso) todayRecords += 1;
    monitoredStudents.add(rec.studentId);
    phaseStudentSets[rec.phase].add(rec.studentId);
    byPhase[rec.phase].records += 1;
    byLocation[rec.location] += 1;
    bySource[rec.observationSource] += 1;

    if (rec.achievementCode === 'M') {
      mandiriCount += 1;
      byPhase[rec.phase].mandiri += 1;
    } else if (rec.achievementCode === 'B') {
      bimbinganCount += 1;
      byPhase[rec.phase].bimbingan += 1;
    } else {
      belumCount += 1;
      byPhase[rec.phase].belum += 1;
    }
  }

  byPhase.A.students = phaseStudentSets.A.size;
  byPhase.B.students = phaseStudentSets.B.size;
  byPhase.C.students = phaseStudentSets.C.size;

  return {
    totalRecords: filteredRecords.length,
    todayRecords,
    mandiriCount,
    bimbinganCount,
    belumCount,
    monitoredStudentCount: monitoredStudents.size,
    activeStudentCount: filteredStudents.length,
    activeIndicatorsByPhase,
    inactiveIndicatorCount,
    byPhase,
    byLocation,
    bySource,
  };
}
