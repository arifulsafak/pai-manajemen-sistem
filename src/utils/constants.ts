export const DEFAULT_SCHOOL_ID = 'sdn-3-genteng-wetan';
export const DEFAULT_SCHOOL_NAME = 'SDN 3 Genteng Wetan';
export const DEFAULT_SCHOOL_NPSN = '20525366';
export const SCHOOL_LOGO_URL = '/assets/aistudio/Screenshot_20260730-101728_4694d438.jpg';
export const BOOTSTRAP_ADMIN_EMAIL = 'arifulsafak@gmail.com';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const OPTIONAL_ID_PATTERN = /^[a-zA-Z0-9_-]*$/;
export const NPSN_PATTERN = /^[0-9]{8}$/;
export const ACADEMIC_YEAR_NAME_PATTERN = /^[0-9]{4}\/[0-9]{4}$/;
export const ISO_DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const FIELD_LIMITS = {
  uid: 128,
  email: 200,
  displayNameMin: 2,
  displayNameMax: 120,
  nipMax: 40,
  photoUrlMax: 500,
  schoolId: 80,
  schoolNameMin: 3,
  schoolNameMax: 150,
  npsn: 8,
  educationLevel: 40,
  address: 300,
  personName: 120,
  academicYearName: 9,
  curriculumTypeMin: 2,
  curriculumTypeMax: 80,
  notes: 500,
  taskTitleMin: 3,
  taskTitleMax: 160,
  taskNotes: 400,
  auditSummary: 300,
  clientTxId: 80,
} as const;

export const CURRICULUM_OPTIONS = [
  'Kurikulum Merdeka',
  'Kurikulum Merdeka + Kurikulum Berbasis Cinta',
  'Kurikulum 2013',
  'Konfigurasi Kustom',
] as const;

export const TASK_CATEGORY_LABELS: Record<
  'kurikulum' | 'jurnal' | 'asesmen' | 'tahfidz' | 'administrasi',
  string
> = {
  kurikulum: 'Kurikulum',
  jurnal: 'Jurnal',
  asesmen: 'Asesmen',
  tahfidz: 'Tahfidz',
  administrasi: 'Administrasi',
};

export const NISN_PATTERN = /^([0-9]{10})?$/;
export const NIS_PATTERN = /^[a-zA-Z0-9\-/]*$/;
export const MAX_EXCEL_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_EXCEL_IMPORT_ROWS = 500;

export const STUDENT_FIELD_LIMITS = {
  fullNameMin: 2,
  fullNameMax: 150,
  nisMax: 20,
  nisn: 10,
  birthPlaceMax: 80,
  guardianNameMax: 120,
  notesMax: 400,
  classNameMin: 2,
  classNameMax: 40,
  homeroomTeacherMax: 120,
} as const;

export const DEFAULT_CLASSES_SD = [
  { id: 'kelas-1', grade: 1, name: 'Kelas I', phase: 'A' as const },
  { id: 'kelas-2', grade: 2, name: 'Kelas II', phase: 'A' as const },
  { id: 'kelas-3', grade: 3, name: 'Kelas III', phase: 'B' as const },
  { id: 'kelas-4', grade: 4, name: 'Kelas IV', phase: 'B' as const },
  { id: 'kelas-5', grade: 5, name: 'Kelas V', phase: 'C' as const },
  { id: 'kelas-6', grade: 6, name: 'Kelas VI', phase: 'C' as const },
];

export const ROMAN_GRADE: Record<number, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
  6: 'VI',
};

export const STUDENT_STATUS_LABELS: Record<
  'active' | 'inactive' | 'graduated' | 'transferred',
  string
> = {
  active: 'Aktif',
  inactive: 'Nonaktif',
  graduated: 'Lulus',
  transferred: 'Pindah',
};

export const ENROLLMENT_STATUS_LABELS: Record<
  'active' | 'promoted' | 'retained' | 'graduated' | 'transferred' | 'inactive',
  string
> = {
  active: 'Aktif',
  promoted: 'Naik Kelas',
  retained: 'Tinggal Kelas',
  graduated: 'Lulus',
  transferred: 'Pindah',
  inactive: 'Nonaktif',
};

export const PAI_ELEMENTS = [
  "Al-Qur'an dan Hadis",
  'Akidah',
  'Akhlak',
  'Fikih',
  'Sejarah Peradaban Islam',
] as const;

export const SEMESTER_MONTHS: Record<'ganjil' | 'genap', string[]> = {
  ganjil: ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
  genap: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni'],
};

export const CURRICULUM_LIMITS = {
  codeMax: 30,
  cpTextMin: 5,
  cpTextMax: 2000,
  sourceDocMin: 2,
  sourceDocMax: 200,
  urlMax: 500,
  tpDescMin: 5,
  tpDescMax: 1000,
  materialTitleMin: 2,
  materialTitleMax: 160,
  materialSummaryMax: 1000,
  notesMax: 400,
} as const;

export const EVENT_CATEGORY_LABELS: Record<
  'efektif' | 'asesmen' | 'libur' | 'kegiatan' | 'keagamaan' | 'rapor',
  string
> = {
  efektif: 'Hari Efektif',
  asesmen: 'Asesmen / Ujian',
  libur: 'Hari Libur',
  kegiatan: 'Kegiatan Sekolah',
  keagamaan: 'Kegiatan Keagamaan',
  rapor: 'Rapor / Evaluasi',
};

export const DAY_OF_WEEK_LABELS: Record<number, string> = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
};

export const LESSON_MODULE_STATUS_LABELS: Record<'draft' | 'ready' | 'archived', string> = {
  draft: 'Draf',
  ready: 'Siap Ajar',
  archived: 'Arsip',
};

export const LOVE_CURRICULUM_THEMES = [
  'Cinta Allah dan Rasul-Nya',
  'Cinta Ilmu',
  'Cinta Lingkungan',
  'Cinta Diri dan Sesama Manusia',
  'Cinta Tanah Air',
] as const;

export const TIME_HHMM_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export const ATTENDANCE_LABELS: Record<'H' | 'S' | 'I' | 'A', string> = {
  H: 'Hadir',
  S: 'Sakit',
  I: 'Izin',
  A: 'Alpha',
};

export const ATTENDANCE_SESSION_LABELS = [
  'Pelajaran PAI',
  'Sesi Pagi',
  'Sesi Siang',
  'Jam ke 1–2',
  'Jam ke 3–4',
  'Kegiatan Keagamaan',
] as const;

export const ATTENDANCE_QUICK_NOTES = [
  'Sakit (surat orang tua)',
  'Sakit (kabar WA)',
  'Izin acara keluarga',
  'Izin keperluan mendesak',
  'Tanpa keterangan',
  'Terlambat masuk kelas',
] as const;

export const ASSESSMENT_TYPE_LABELS: Record<
  'diagnostik' | 'formatif' | 'sumatif' | 'praktik' | 'proyek' | 'observasi' | 'portofolio',
  string
> = {
  diagnostik: 'Diagnostik',
  formatif: 'Formatif',
  sumatif: 'Sumatif',
  praktik: 'Praktik',
  proyek: 'Proyek',
  observasi: 'Observasi',
  portofolio: 'Portofolio',
};

export const QUESTION_TYPE_LABELS: Record<
  'pg' | 'isian' | 'uraian' | 'praktik' | 'proyek' | 'lisan',
  string
> = {
  pg: 'Pilihan Ganda',
  isian: 'Isian Singkat',
  uraian: 'Uraian',
  praktik: 'Unjuk Kerja / Praktik',
  proyek: 'Proyek',
  lisan: 'Lisan',
};

export const COGNITIVE_LEVEL_LABELS: Record<'C1' | 'C2' | 'C3' | 'C4' | 'C5' | 'C6', string> = {
  C1: 'C1 Mengingat',
  C2: 'C2 Memahami',
  C3: 'C3 Menerapkan',
  C4: 'C4 Menganalisis',
  C5: 'C5 Mengevaluasi',
  C6: 'C6 Mencipta',
};

export const DIFFICULTY_LABELS: Record<'mudah' | 'sedang' | 'sukar', string> = {
  mudah: 'Mudah',
  sedang: 'Sedang',
  sukar: 'Sukar',
};

export const SCORE_STATUS_LABELS: Record<'tuntas' | 'belum_tuntas' | 'pengayaan', string> = {
  tuntas: 'Tuntas',
  belum_tuntas: 'Perlu Remedial',
  pengayaan: 'Pengayaan',
};

export const DEFAULT_KKTP_SCORE = 75;
export const DEFAULT_ENRICHMENT_BONUS = 15;

export const TAHFIDZ_PASSING_SCORE = 75;

export const TAHFIDZ_ENTRY_LABELS: Record<'setoran' | 'murajaah', string> = {
  setoran: 'Setoran Baru (Ziyadah)',
  murajaah: 'Murajaah',
};

export const TAHFIDZ_PREDICATE_LABELS: Record<
  'mumtaz' | 'jayyid_jiddan' | 'jayyid' | 'maqbul' | 'perlu_bimbingan',
  string
> = {
  mumtaz: 'Mumtaz (Istimewa)',
  jayyid_jiddan: 'Jayyid Jiddan (Sangat Baik)',
  jayyid: 'Jayyid (Baik)',
  maqbul: 'Maqbul (Cukup)',
  perlu_bimbingan: 'Perlu Bimbingan',
};

export const TAHFIDZ_STATUS_LABELS: Record<'lulus' | 'ulang', string> = {
  lulus: 'Lulus',
  ulang: 'Ulang',
};

export const TAHFIDZ_RUBRIC_LEVELS: Array<{
  value: 1 | 2 | 3 | 4;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: 4,
    label: 'Sangat Baik',
    shortLabel: 'Sangat Baik',
    description: 'Lancar dan tepat tanpa koreksi',
  },
  {
    value: 3,
    label: 'Baik',
    shortLabel: 'Baik',
    description: 'Lancar dengan sedikit koreksi',
  },
  {
    value: 2,
    label: 'Perlu Bimbingan',
    shortLabel: 'Bimbingan',
    description: 'Masih perlu arahan & pengulangan',
  },
  {
    value: 1,
    label: 'Perlu Pendampingan Intensif',
    shortLabel: 'Intensif',
    description: 'Belum lancar, pendampingan khusus',
  },
];

export const TAHFIDZ_QUICK_NOTES = [
  'Sangat lancar, pertahankan.',
  'Baik, lanjutkan ayat berikutnya.',
  'Perhatikan panjang-pendek (mad).',
  'Perbaiki tajwid dan ghunnah.',
  'Perbaiki makhraj huruf.',
  'Perlu murajaah di rumah.',
  'Adab dan fokus sangat baik.',
] as const;

export const DOCUMENT_CATEGORY_LABELS: Record<
  | 'kurikulum'
  | 'prota_prosem'
  | 'modul_ajar'
  | 'jadwal'
  | 'jurnal'
  | 'asesmen'
  | 'tahfidz'
  | 'surat_sk'
  | 'laporan'
  | 'lainnya',
  string
> = {
  kurikulum: 'Dokumen Kurikulum (CP/TP/ATP)',
  prota_prosem: 'Prota & Prosem',
  modul_ajar: 'Modul Ajar',
  jadwal: 'Jadwal & Kalender',
  jurnal: 'Jurnal Mengajar',
  asesmen: 'Asesmen & Bank Soal',
  tahfidz: 'Tahfidz & Sertifikat',
  surat_sk: 'Surat / SK Tugas',
  laporan: 'Laporan Akademik',
  lainnya: 'Lainnya',
};

export const DOCUMENT_STORAGE_LABELS: Record<'external_link' | 'physical_archive', string> = {
  external_link: 'Tautan Cloud (Drive/Docs/PDF)',
  physical_archive: 'Arsip Fisik / Lokal',
};

export const DOCUMENT_FORMAT_OPTIONS = ['PDF', 'DOCX', 'XLSX', 'PPTX', 'GDOC', 'GSHEET', 'LAINNYA'] as const;

export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;

