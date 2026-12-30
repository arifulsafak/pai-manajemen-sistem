import type {
  AttitudeAspectCode,
  AttitudeAspectType,
  AttitudeCategoryKey,
  AttitudeObservationType,
  AttitudeScoreValue,
} from '../types';

export interface AttitudeAspectMeta {
  code: AttitudeAspectCode;
  type: AttitudeAspectType;
  label: string;
  shortLabel: string;
  description: string;
}

export const ATTITUDE_ASPECTS: AttitudeAspectMeta[] = [
  // KI-1: Sikap Spiritual (4 aspek)
  {
    code: 'ketaatan_beribadah',
    type: 'spiritual',
    label: 'Ketaatan Beribadah',
    shortLabel: 'Ketaatan Beribadah',
    description: 'Mengikuti kegiatan ibadah dan pembiasaan keagamaan yang dapat diamati di sekolah.',
  },
  {
    code: 'berperilaku_syukur',
    type: 'spiritual',
    label: 'Berperilaku Syukur',
    shortLabel: 'Berperilaku Syukur',
    description: 'Menghargai nikmat, pemberian, bantuan orang lain, dan fasilitas yang dimiliki.',
  },
  {
    code: 'berdoa',
    type: 'spiritual',
    label: 'Berdoa',
    shortLabel: 'Berdoa',
    description: 'Mengikuti, bersikap tertib, dan menghormati kegiatan berdoa bersama.',
  },
  {
    code: 'toleransi',
    type: 'spiritual',
    label: 'Toleransi',
    shortLabel: 'Toleransi',
    description: 'Menghargai perbedaan pendapat, kebiasaan, dan keyakinan dalam keberagaman.',
  },
  // KI-2: Sikap Sosial (6 aspek)
  {
    code: 'jujur',
    type: 'social',
    label: 'Jujur',
    shortLabel: 'Jujur',
    description: 'Menyampaikan informasi sesuai fakta, mengakui kesalahan, dan tidak menyontek.',
  },
  {
    code: 'disiplin',
    type: 'social',
    label: 'Disiplin',
    shortLabel: 'Disiplin',
    description: 'Mengikuti jadwal, mematuhi kesepakatan kelas, dan menyelesaikan tugas tepat waktu.',
  },
  {
    code: 'tanggung_jawab',
    type: 'social',
    label: 'Tanggung Jawab',
    shortLabel: 'Tanggung Jawab',
    description: 'Menyelesaikan kewajiban, menjaga perlengkapan, dan bersedia memperbaiki kesalahan.',
  },
  {
    code: 'santun',
    type: 'social',
    label: 'Santun',
    shortLabel: 'Santun',
    description: 'Berbahasa baik, mengucapkan salam/tolong/terima kasih, serta menghormati sesama.',
  },
  {
    code: 'peduli',
    type: 'social',
    label: 'Peduli',
    shortLabel: 'Peduli',
    description: 'Membantu teman, menjaga kebersihan kelas/lingkungan, dan merawat fasilitas bersama.',
  },
  {
    code: 'percaya_diri',
    type: 'social',
    label: 'Percaya Diri',
    shortLabel: 'Percaya Diri',
    description: 'Berani mencoba, bertanya, atau menyampaikan pendapat melalui berbagai cara yang santun.',
  },
];

export const SPIRITUAL_ASPECTS = ATTITUDE_ASPECTS.filter((a) => a.type === 'spiritual');
export const SOCIAL_ASPECTS = ATTITUDE_ASPECTS.filter((a) => a.type === 'social');

export const ATTITUDE_ASPECT_MAP: Record<AttitudeAspectCode, AttitudeAspectMeta> =
  ATTITUDE_ASPECTS.reduce(
    (acc, item) => {
      acc[item.code] = item;
      return acc;
    },
    {} as Record<AttitudeAspectCode, AttitudeAspectMeta>
  );

export interface DefaultAttitudeIndicatorSeed {
  id: string;
  aspectType: AttitudeAspectType;
  aspectCode: AttitudeAspectCode;
  text: string;
  orderIndex: number;
}

export const DEFAULT_ATTITUDE_INDICATORS: DefaultAttitudeIndicatorSeed[] = [
  // 1. Ketaatan Beribadah
  {
    id: 'ind-ibadah-1',
    aspectType: 'spiritual',
    aspectCode: 'ketaatan_beribadah',
    text: 'Mengikuti kegiatan ibadah atau pembiasaan keagamaan di sekolah sesuai ketentuan.',
    orderIndex: 1,
  },
  {
    id: 'ind-ibadah-2',
    aspectType: 'spiritual',
    aspectCode: 'ketaatan_beribadah',
    text: 'Menunjukkan kesungguhan mengikuti kegiatan salat berjamaah atau pembiasaan keagamaan.',
    orderIndex: 2,
  },
  {
    id: 'ind-ibadah-3',
    aspectType: 'spiritual',
    aspectCode: 'ketaatan_beribadah',
    text: 'Menjaga sikap tertib dan menghormati kegiatan ibadah.',
    orderIndex: 3,
  },
  {
    id: 'ind-ibadah-4',
    aspectType: 'spiritual',
    aspectCode: 'ketaatan_beribadah',
    text: 'Melaksanakan pembiasaan keagamaan dengan semakin mandiri sesuai perkembangan usia.',
    orderIndex: 4,
  },
  // 2. Berperilaku Syukur
  {
    id: 'ind-syukur-1',
    aspectType: 'spiritual',
    aspectCode: 'berperilaku_syukur',
    text: 'Mengucapkan hamdalah ketika memperoleh nikmat atau keberhasilan.',
    orderIndex: 5,
  },
  {
    id: 'ind-syukur-2',
    aspectType: 'spiritual',
    aspectCode: 'berperilaku_syukur',
    text: 'Menghargai pemberian dan bantuan orang lain.',
    orderIndex: 6,
  },
  {
    id: 'ind-syukur-3',
    aspectType: 'spiritual',
    aspectCode: 'berperilaku_syukur',
    text: 'Menjaga fasilitas dan perlengkapan yang dimiliki.',
    orderIndex: 7,
  },
  {
    id: 'ind-syukur-4',
    aspectType: 'spiritual',
    aspectCode: 'berperilaku_syukur',
    text: 'Tidak meremehkan atau mengejek milik orang lain.',
    orderIndex: 8,
  },
  // 3. Berdoa
  {
    id: 'ind-berdoa-1',
    aspectType: 'spiritual',
    aspectCode: 'berdoa',
    text: 'Mengikuti doa sebelum dan sesudah kegiatan.',
    orderIndex: 9,
  },
  {
    id: 'ind-berdoa-2',
    aspectType: 'spiritual',
    aspectCode: 'berdoa',
    text: 'Menunjukkan sikap tertib saat kegiatan berdoa.',
    orderIndex: 10,
  },
  {
    id: 'ind-berdoa-3',
    aspectType: 'spiritual',
    aspectCode: 'berdoa',
    text: 'Berusaha menghafal dan melafalkan doa yang dipelajari.',
    orderIndex: 11,
  },
  {
    id: 'ind-berdoa-4',
    aspectType: 'spiritual',
    aspectCode: 'berdoa',
    text: 'Menghormati teman yang sedang berdoa.',
    orderIndex: 12,
  },
  // 4. Toleransi
  {
    id: 'ind-toleransi-1',
    aspectType: 'spiritual',
    aspectCode: 'toleransi',
    text: 'Menghargai perbedaan pendapat dan kebiasaan teman.',
    orderIndex: 13,
  },
  {
    id: 'ind-toleransi-2',
    aspectType: 'spiritual',
    aspectCode: 'toleransi',
    text: 'Tidak mengejek teman karena perbedaan.',
    orderIndex: 14,
  },
  {
    id: 'ind-toleransi-3',
    aspectType: 'spiritual',
    aspectCode: 'toleransi',
    text: 'Memberikan kesempatan kepada teman untuk menjalankan ibadah sesuai keyakinannya.',
    orderIndex: 15,
  },
  {
    id: 'ind-toleransi-4',
    aspectType: 'spiritual',
    aspectCode: 'toleransi',
    text: 'Menjaga kerukunan dan bekerja sama dalam keberagaman.',
    orderIndex: 16,
  },
  // 5. Jujur
  {
    id: 'ind-jujur-1',
    aspectType: 'social',
    aspectCode: 'jujur',
    text: 'Menyampaikan informasi sesuai keadaan yang diketahui.',
    orderIndex: 17,
  },
  {
    id: 'ind-jujur-2',
    aspectType: 'social',
    aspectCode: 'jujur',
    text: 'Mengakui kesalahan yang dilakukan.',
    orderIndex: 18,
  },
  {
    id: 'ind-jujur-3',
    aspectType: 'social',
    aspectCode: 'jujur',
    text: 'Tidak mengambil barang milik orang lain tanpa izin.',
    orderIndex: 19,
  },
  {
    id: 'ind-jujur-4',
    aspectType: 'social',
    aspectCode: 'jujur',
    text: 'Tidak menyontek atau memanipulasi hasil pekerjaan.',
    orderIndex: 20,
  },
  // 6. Disiplin
  {
    id: 'ind-disiplin-1',
    aspectType: 'social',
    aspectCode: 'disiplin',
    text: 'Datang dan mengikuti kegiatan pembelajaran sesuai jadwal.',
    orderIndex: 21,
  },
  {
    id: 'ind-disiplin-2',
    aspectType: 'social',
    aspectCode: 'disiplin',
    text: 'Mematuhi kesepakatan kelas.',
    orderIndex: 22,
  },
  {
    id: 'ind-disiplin-3',
    aspectType: 'social',
    aspectCode: 'disiplin',
    text: 'Mengumpulkan tugas sesuai waktu yang disepakati.',
    orderIndex: 23,
  },
  {
    id: 'ind-disiplin-4',
    aspectType: 'social',
    aspectCode: 'disiplin',
    text: 'Mengikuti kegiatan dengan tertib.',
    orderIndex: 24,
  },
  // 7. Tanggung Jawab
  {
    id: 'ind-tanggung-1',
    aspectType: 'social',
    aspectCode: 'tanggung_jawab',
    text: 'Menyelesaikan tugas sesuai kemampuan.',
    orderIndex: 25,
  },
  {
    id: 'ind-tanggung-2',
    aspectType: 'social',
    aspectCode: 'tanggung_jawab',
    text: 'Menjaga perlengkapan belajar.',
    orderIndex: 26,
  },
  {
    id: 'ind-tanggung-3',
    aspectType: 'social',
    aspectCode: 'tanggung_jawab',
    text: 'Melaksanakan tugas atau piket yang diberikan.',
    orderIndex: 27,
  },
  {
    id: 'ind-tanggung-4',
    aspectType: 'social',
    aspectCode: 'tanggung_jawab',
    text: 'Bersedia memperbaiki kesalahan dan menyelesaikan kewajiban.',
    orderIndex: 28,
  },
  // 8. Santun
  {
    id: 'ind-santun-1',
    aspectType: 'social',
    aspectCode: 'santun',
    text: 'Berbicara dengan bahasa yang baik.',
    orderIndex: 29,
  },
  {
    id: 'ind-santun-2',
    aspectType: 'social',
    aspectCode: 'santun',
    text: 'Mengucapkan salam, permisi, tolong, dan terima kasih sesuai situasi.',
    orderIndex: 30,
  },
  {
    id: 'ind-santun-3',
    aspectType: 'social',
    aspectCode: 'santun',
    text: 'Menghormati guru, tenaga kependidikan, dan teman.',
    orderIndex: 31,
  },
  {
    id: 'ind-santun-4',
    aspectType: 'social',
    aspectCode: 'santun',
    text: 'Tidak mengejek, menghina, atau berkata kasar.',
    orderIndex: 32,
  },
  // 9. Peduli
  {
    id: 'ind-peduli-1',
    aspectType: 'social',
    aspectCode: 'peduli',
    text: 'Membantu teman yang membutuhkan bantuan.',
    orderIndex: 33,
  },
  {
    id: 'ind-peduli-2',
    aspectType: 'social',
    aspectCode: 'peduli',
    text: 'Menjaga kebersihan kelas dan lingkungan sekolah.',
    orderIndex: 34,
  },
  {
    id: 'ind-peduli-3',
    aspectType: 'social',
    aspectCode: 'peduli',
    text: 'Menjaga fasilitas bersama.',
    orderIndex: 35,
  },
  {
    id: 'ind-peduli-4',
    aspectType: 'social',
    aspectCode: 'peduli',
    text: 'Menunjukkan kepedulian ketika teman mengalami kesulitan.',
    orderIndex: 36,
  },
  // 10. Percaya Diri
  {
    id: 'ind-pd-1',
    aspectType: 'social',
    aspectCode: 'percaya_diri',
    text: 'Bersedia mencoba tugas atau kegiatan baru.',
    orderIndex: 37,
  },
  {
    id: 'ind-pd-2',
    aspectType: 'social',
    aspectCode: 'percaya_diri',
    text: 'Berani menyampaikan pendapat dengan cara yang baik.',
    orderIndex: 38,
  },
  {
    id: 'ind-pd-3',
    aspectType: 'social',
    aspectCode: 'percaya_diri',
    text: 'Bersedia bertanya ketika belum memahami pelajaran.',
    orderIndex: 39,
  },
  {
    id: 'ind-pd-4',
    aspectType: 'social',
    aspectCode: 'percaya_diri',
    text: 'Berani menunjukkan hasil pekerjaan sesuai kemampuan.',
    orderIndex: 40,
  },
  {
    id: 'ind-pd-5',
    aspectType: 'social',
    aspectCode: 'percaya_diri',
    text: 'Mampu menyampaikan kebutuhan atau ketidaksetujuan secara santun.',
    orderIndex: 41,
  },
];

export const ATTITUDE_RUBRIC_LEVELS: Array<{
  score: AttitudeScoreValue | null;
  code: string;
  label: string;
  shortLabel: string;
  description: string;
  rangeLabel: string;
}> = [
  {
    score: 4,
    code: '4',
    label: 'Membudaya / Sangat Berkembang',
    shortLabel: 'Membudaya',
    description:
      'Perilaku tampak konsisten dalam berbagai kesempatan, dilakukan secara mandiri, dan muncul tanpa perlu diingatkan.',
    rangeLabel: '3,51 – 4,00',
  },
  {
    score: 3,
    code: '3',
    label: 'Berkembang Sesuai Harapan',
    shortLabel: 'BSH',
    description:
      'Perilaku sering tampak dan umumnya dilakukan secara mandiri, meskipun sesekali masih membutuhkan pengingat.',
    rangeLabel: '2,51 – 3,50',
  },
  {
    score: 2,
    code: '2',
    label: 'Mulai Berkembang',
    shortLabel: 'Mulai Berkembang',
    description:
      'Perilaku mulai tampak, tetapi belum konsisten dan masih membutuhkan arahan atau penguatan dari guru.',
    rangeLabel: '1,51 – 2,50',
  },
  {
    score: 1,
    code: '1',
    label: 'Memerlukan Bimbingan',
    shortLabel: 'Perlu Bimbingan',
    description:
      'Perilaku belum tampak secara memadai dalam kesempatan pengamatan yang tersedia dan peserta didik masih membutuhkan pendampingan intensif.',
    rangeLabel: '1,00 – 1,50',
  },
  {
    score: null,
    code: 'BTD',
    label: 'Belum Ada Data',
    shortLabel: 'BTD',
    description:
      'Belum tersedia kesempatan pengamatan yang cukup. Status ini bukan nilai nol dan tidak dihitung dalam rata-rata.',
    rangeLabel: 'Tidak dihitung',
  },
];

export const ATTITUDE_CATEGORY_LABELS: Record<AttitudeCategoryKey, string> = {
  membudaya: 'Membudaya / Sangat Berkembang',
  berkembang: 'Berkembang Sesuai Harapan',
  mulai_berkembang: 'Mulai Berkembang',
  perlu_bimbingan: 'Memerlukan Bimbingan',
  btd: 'Belum Ada Data',
};

export const ATTITUDE_CATEGORY_SHORT: Record<AttitudeCategoryKey, string> = {
  membudaya: 'SB',
  berkembang: 'BSH',
  mulai_berkembang: 'MB',
  perlu_bimbingan: 'PB',
  btd: 'BTD',
};

export const ATTITUDE_OBSERVATION_TYPE_LABELS: Record<AttitudeObservationType, string> = {
  observasi_langsung: 'Observasi Langsung Guru',
  pembiasaan: 'Kegiatan Pembiasaan',
  pembelajaran: 'Kegiatan Pembelajaran',
  kelompok: 'Kegiatan Kelompok',
  keagamaan: 'Kegiatan Keagamaan',
  refleksi_diri: 'Refleksi Diri Peserta Didik (Pendukung)',
};

export const ATTITUDE_DEVELOPMENTAL_PRINCIPLES = [
  'Objektif: berdasarkan perilaku nyata yang diamati, bukan mengukur kadar keimanan atau niat hati.',
  'Menghargai perkembangan usia: kemandirian peserta didik kelas I tidak disamakan dengan kelas VI.',
  'Anak pendiam tidak otomatis kurang percaya diri; sediakan cara alternatif (tulisan, kelompok kecil, praktik).',
  'Tidak adanya kesempatan pengamatan dicatat sebagai BTD (Belum Ada Data), bukan skor rendah.',
  'Hindari label menghakimi (misal: nakal, malas, tidak jujur) — fokus pada kejadian faktual dan pembinaan.',
  'Jangan menyimpulkan nilai akhir dari satu kejadian tunggal; amati secara berkelanjutan.',
] as const;

export const ATTITUDE_CONTEXT_PRESETS = [
  'Pembiasaan doa pagi',
  'Salat berjamaah di musala',
  'Kegiatan pembelajaran PAI di kelas',
  'Diskusi / kerja kelompok',
  'Piket kebersihan kelas',
  'Saat jam istirahat / interaksi antar teman',
  'Pengumpulan tugas',
] as const;

export const ATTITUDE_LABELING_TERMS = [
  'nakal',
  'malas',
  'bodoh',
  'pembohong',
  'tidak beriman',
  'tidak bermoral',
  'kurang ajar',
  'buruk sekali',
  'jahat',
  'bandel',
] as const;
