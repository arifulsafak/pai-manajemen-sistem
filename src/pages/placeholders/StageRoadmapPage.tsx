import { ArrowLeft, Layers } from 'lucide-react';
import type { AppRoute } from '../../types';

const MODULE_META: Partial<
  Record<AppRoute, { title: string; stage: string; description: string; items: string[] }>
> = {
  students: {
    title: 'Data Peserta Didik & Riwayat Kelas',
    stage: 'Tahap 2',
    description:
      'Pengelolaan biodata siswa kelas I–VI yang dipisahkan dari riwayat enrollment agar kenaikan kelas tidak menghapus arsip akademik.',
    items: [
      'Tambah, edit, nonaktifkan, dan profil peserta didik',
      'Validasi NISN dan pencegahan duplikasi',
      'Impor & ekspor Excel',
      'Filter kelas I–VI dan pencarian nama',
    ],
  },
  curriculum: {
    title: 'Manajemen Kurikulum, CP, TP & ATP',
    stage: 'Tahap 3',
    description:
      'Konfigurasi kurikulum per tahun ajaran (Kurikulum Merdeka dan opsi kustom) untuk Fase A, B, dan C.',
    items: [
      'Input resmi Capaian Pembelajaran (CP) dan Elemen PAI',
      'Tujuan Pembelajaran (TP) & Alur Tujuan Pembelajaran (ATP)',
      'Pemetaan TP terhadap asesmen',
      'Program Tahunan dan Program Semester',
    ],
  },
  planning: {
    title: 'Perencanaan Pembelajaran & Jadwal',
    stage: 'Tahap 4',
    description:
      'Penyusunan jadwal mengajar kelas I–VI, kalender pembelajaran, modul ajar, dan integrasi nilai karakter.',
    items: [
      'Jadwal harian & distribusi Jam Pelajaran (JP)',
      'Modul Ajar dan diferensiasi pembelajaran',
      'Pembelajaran mendalam & Kurikulum Berbasis Cinta',
    ],
  },
  journals: {
    title: 'Jurnal Mengajar Harian',
    stage: 'Tahap 5',
    description:
      'Catatan pelaksanaan pembelajaran, kehadiran peserta didik, refleksi guru, dan tindak lanjut.',
    items: [
      'Input jurnal per tanggal, kelas, dan pertemuan',
      'Kehadiran peserta didik terhubung ke enrollment',
      'Catatan refleksi dan tindak lanjut',
    ],
  },
  assessments: {
    title: 'Asesmen & Penilaian',
    stage: 'Tahap 6',
    description:
      'Penilaian diagnostik, formatif, sumatif, praktik, proyek, observasi, dan portofolio dengan rentang nilai fleksibel.',
    items: [
      'Bank soal, kisi-kisi, dan rubrik penilaian',
      'Input nilai individu & massal per TP',
      'Rentang nilai fleksibel (termasuk 0–40, 41–70, 71–100)',
      'Remedial, pengayaan, dan ekspor Excel',
    ],
  },
  analysis: {
    title: 'Analisis Hasil Belajar',
    stage: 'Tahap 6',
    description:
      'Visualisasi capaian per kelas, persentase ketercapaian TP, perbandingan antarsemester, dan daftar pendampingan.',
    items: [
      'Grafik nilai dan ketercapaian TP',
      'Identifikasi peserta didik perlu pendampingan',
      'Analisis remedial dan pengayaan',
    ],
  },
  tahfidz: {
    title: 'Jurnal Tahfidz Digital',
    stage: 'Tahap 7',
    description:
      'Program tahfidz terintegrasi berbasis master data Al-Qur’an tervalidasi dengan pencatatan setoran dan murajaah.',
    items: [
      'Target hafalan & rentang ayat fleksibel',
      'Penilaian kelancaran, tajwid, makhraj, dan adab',
      'Riwayat setoran, grafik progres, dan sertifikat tahfidz',
    ],
  },
  administration: {
    title: 'Administrasi Guru & Kegiatan',
    stage: 'Tahap 8',
    description:
      'Pengelolaan agenda, supervisi, PHBI, Program Ramadan, ekstrakurikuler hadrah, dan arsip dokumen.',
    items: [
      'Agenda kegiatan dan catatan supervisi',
      'Program keagamaan, PHBI, dan Ramadan',
      'Arsip dokumen aman di Firebase Storage',
    ],
  },
  reports: {
    title: 'Laporan & Cetak A4',
    stage: 'Tahap 8',
    description:
      'Pembuatan laporan akademik, perkembangan siswa, tahfidz, dan jurnal siap cetak dengan kop resmi sekolah.',
    items: [
      'Ekspor PDF dan Excel',
      'Layout cetak A4 lengkap dengan tanda tangan',
      'Rekap per kelas, semester, dan tahun ajaran',
    ],
  },
};

export function StageRoadmapPage({
  route,
  onBack,
}: {
  route: AppRoute;
  onBack: () => void;
}) {
  const meta = MODULE_META[route];
  if (!meta) return null;

  return (
    <div className="max-w-2xl space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-toska-700 hover:text-toska-800"
      >
        <ArrowLeft className="h-4 w-4" />
        Kembali ke Dashboard
      </button>

      <div className="rounded-2xl border border-slate-200 bg-white p-8">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-toska-50 text-toska-600">
          <Layers className="h-5 w-5" />
        </div>
        <p className="text-xs font-semibold text-toska-700">
          Dijadwalkan pada {meta.stage}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          {meta.title}
        </h1>
        <p className="mt-3 text-sm text-slate-600 leading-relaxed">{meta.description}</p>

        <div className="mt-6 border-t border-slate-100 pt-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">
            Cakupan yang akan dibangun:
          </h2>
          <ul className="space-y-2 text-sm text-slate-600 list-disc pl-5">
            {meta.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
