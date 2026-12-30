import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FileSpreadsheet,
  HeartHandshake,
  Layers,
  Upload,
} from 'lucide-react';
import { EmptyState } from '../../components/StateViews';
import { computeGradebookCompletenessStats } from '../../utils/gradeImportUtils';
import type {
  AppRoute,
  Assessment,
  AttitudeObservation,
  AttendanceSession,
  ClassRoom,
  DisciplineRecord,
  GradeImportBatch,
  HabituationRecord,
  Score,
  SemesterType,
  Student,
  TahfidzRecord,
} from '../../types';

interface GradebookDashboardTabProps {
  classes: ClassRoom[];
  students: Student[];
  assessments: Assessment[];
  scores: Score[];
  attitudeObservations: AttitudeObservation[];
  attendanceSessions: AttendanceSession[];
  tahfidzRecords: TahfidzRecord[];
  disciplineRecords: DisciplineRecord[];
  habituationRecords: HabituationRecord[];
  batches: GradeImportBatch[];
  semester: SemesterType;
  onSemesterChange: (s: SemesterType) => void;
  onStartImport: () => void;
  onOpenSummative?: () => void;
  onOpenHistory: () => void;
  onNavigate: (route: AppRoute) => void;
}

function CompletenessBar({
  label,
  pct,
  colorClass,
}: {
  label: string;
  pct: number;
  colorClass: string;
}) {
  const safePct = Math.max(0, Math.min(100, pct));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="font-mono tabular-nums text-slate-600">
          {safePct.toFixed(1)}%
        </span>
      </div>
      <svg
        viewBox="0 0 100 6"
        preserveAspectRatio="none"
        className="h-2 w-full rounded-full bg-slate-100 overflow-hidden"
        role="img"
        aria-label={`${label} ${safePct.toFixed(1)} persen`}
      >
        <rect x="0" y="0" width={safePct} height="6" rx="3" className={colorClass} />
      </svg>
    </div>
  );
}

const ROADMAP_STAGES = [
  { stage: 'Tahap 1', title: 'Pusat Impor Nilai & Kelengkapan', status: 'Selesai' },
  { stage: 'Tahap 2', title: 'Penilaian Akademik Sumatif & Bobot', status: 'Selesai' },
  { stage: 'Tahap 3', title: 'Penilaian Sikap, Presensi & Kedisiplinan', status: 'Selesai' },
  { stage: 'Tahap 4', title: 'Integrasi Tahfidz & Pembiasaan', status: 'Selesai' },
  { stage: 'Tahap 5', title: 'Mesin Pembobotan & Nilai Akhir PAI', status: 'Selesai' },
  { stage: 'Tahap 6', title: 'Laporan, Ekspor, Arsip & Penguncian', status: 'Aktif' },
];

export function GradebookDashboardTab({
  classes,
  students,
  assessments,
  scores,
  attitudeObservations,
  attendanceSessions,
  tahfidzRecords,
  disciplineRecords,
  habituationRecords,
  batches,
  semester,
  onSemesterChange,
  onStartImport,
  onOpenSummative,
  onOpenHistory,
  onNavigate,
}: GradebookDashboardTabProps) {
  const [classIdFilter, setClassIdFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'incomplete'>('all');

  const stats = useMemo(
    () =>
      computeGradebookCompletenessStats({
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
        classIdFilter: classIdFilter || undefined,
      }),
    [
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
    ]
  );

  const filteredClassRows = useMemo(() => {
    if (statusFilter === 'ready') {
      return stats.classRows.filter((r) => r.studentCount > 0 && r.readyPct === 100);
    }
    if (statusFilter === 'incomplete') {
      return stats.classRows.filter((r) => r.readyPct < 100);
    }
    return stats.classRows;
  }, [stats.classRows, statusFilter]);

  const activeBatches = batches.filter(
    (b) => b.semester === semester && b.status !== 'cancelled'
  );

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label
              htmlFor="gb-dash-semester"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Semester
            </label>
            <select
              id="gb-dash-semester"
              value={semester}
              onChange={(e) => onSemesterChange(e.target.value as SemesterType)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="ganjil">Semester Ganjil</option>
              <option value="genap">Semester Genap</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="gb-dash-class"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Kelas
            </label>
            <select
              id="gb-dash-class"
              value={classIdFilter}
              onChange={(e) => setClassIdFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="">Semua Kelas (I–VI)</option>
              {classes
                .slice()
                .sort((a, b) => a.grade - b.grade || a.name.localeCompare(b.name))
                .map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} (Fase {cls.phase})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="gb-dash-status"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Status Kelengkapan
            </label>
            <select
              id="gb-dash-status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'ready' | 'incomplete')
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="all">Semua Kelas</option>
              <option value="incomplete">Perlu Dilengkapi</option>
              <option value="ready">Sudah Lengkap (100%)</option>
            </select>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Peserta Didik Aktif</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {stats.totalStudents}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.totalAssessments} asesmen terdaftar
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Siap Diolah (4 Pilar)</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-toska-700 font-mono tabular-nums">
            {stats.readyStudents}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.readyPct.toFixed(1)}% · {stats.needsDataStudents} belum lengkap
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Kelengkapan Akademik</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {stats.academicPct.toFixed(0)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Sikap {stats.attitudePct.toFixed(0)}% · Tahfidz {stats.tahfidzPct.toFixed(0)}%
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Batch Impor Aktif</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {activeBatches.length}
          </p>
          <button
            type="button"
            onClick={onOpenHistory}
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-toska-700 hover:underline"
          >
            Lihat riwayat impor
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Overall Completeness + Quick Action */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Kelengkapan Sumber Data Nilai PAI
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dihitung langsung dari koleksi asli Asesmen, Penilaian Sikap, Absensi/Disiplin,
              Tahfidz, dan Pembiasaan (Semester {semester === 'ganjil' ? 'Ganjil' : 'Genap'}).
            </p>
          </div>
          <div className="space-y-3.5">
            <CompletenessBar
              label="Nilai Akademik (Sumatif / Praktik / Proyek)"
              pct={stats.academicPct}
              colorClass="fill-toska-600"
            />
            <CompletenessBar
              label="Penilaian Sikap Spiritual & Sosial (KI-1 & KI-2)"
              pct={stats.attitudePct}
              colorClass="fill-emerald-500"
            />
            <CompletenessBar
              label="Kedisiplinan & Kehadiran Siswa"
              pct={stats.disciplinePct}
              colorClass="fill-sky-600"
            />
            <CompletenessBar
              label="Tahfidz / Hafalan Surat Pendek"
              pct={stats.tahfidzPct}
              colorClass="fill-teal-700"
            />
            <CompletenessBar
              label="Pembiasaan Keagamaan (Pendukung)"
              pct={stats.habituationPct}
              colorClass="fill-amber-500"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-toska-200 bg-toska-50/70 p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-toska-600 text-white mb-3">
              <Upload className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              Pusat Impor Excel & CSV
            </h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Punya nilai dari ChatGPT atau Microsoft Excel? Unduh template per kelas, unggah
              berkas, petakan kolom, periksa pratinjau validasi, lalu simpan langsung ke database
              tanpa mengetik ulang.
            </p>
          </div>
          <div className="space-y-2">
            <button
              type="button"
              onClick={onStartImport}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-toska-600 px-4 py-3 text-sm font-semibold text-white hover:bg-toska-700 transition-colors"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Mulai Impor Nilai
            </button>
            <div className="grid grid-cols-2 gap-2">
              {onOpenSummative ? (
                <button
                  type="button"
                  onClick={onOpenSummative}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-toska-200 bg-white px-3 py-2 text-xs font-semibold text-toska-700 hover:bg-toska-50"
                >
                  <ClipboardList className="h-3.5 w-3.5" />
                  Nilai Sumatif
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('assessments')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ClipboardList className="h-3.5 w-3.5" />
                  Asesmen
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('attitude')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <HeartHandshake className="h-3.5 w-3.5" />
                Sikap
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Per-Class Completeness Breakdown */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-bold text-slate-900 mb-3">
          Status Kelengkapan per Kelas
        </h2>
        {filteredClassRows.length === 0 ? (
          <EmptyState
            title="Tidak ada kelas yang sesuai filter"
            description="Ubah filter kelas atau status kelengkapan, atau tambahkan master kelas terlebih dahulu di menu Peserta Didik."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">Kelas</th>
                  <th className="py-2.5 px-2 text-center">Siswa</th>
                  <th className="py-2.5 px-2 text-center">Akademik</th>
                  <th className="py-2.5 px-2 text-center">Sikap</th>
                  <th className="py-2.5 px-2 text-center">Disiplin/Absen</th>
                  <th className="py-2.5 px-2 text-center">Tahfidz</th>
                  <th className="py-2.5 px-2 text-center">Pembiasaan</th>
                  <th className="py-2.5 pl-2 text-right">Siap Diolah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClassRows.map((row) => (
                  <tr key={row.classId} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-3 font-semibold text-slate-900">
                      {row.className}
                    </td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-slate-700">
                      {row.studentCount}
                    </td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-slate-700">
                      {row.academicStudents}/{row.studentCount}{' '}
                      <span className="text-[11px] text-slate-500">({row.academicPct.toFixed(0)}%)</span>
                    </td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-slate-700">
                      {row.attitudeStudents}/{row.studentCount}{' '}
                      <span className="text-[11px] text-slate-500">({row.attitudePct.toFixed(0)}%)</span>
                    </td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-slate-700">
                      {row.disciplineStudents}/{row.studentCount}{' '}
                      <span className="text-[11px] text-slate-500">
                        ({row.attendanceSessionsCount} sesi)
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-slate-700">
                      {row.tahfidzStudents}/{row.studentCount}{' '}
                      <span className="text-[11px] text-slate-500">({row.tahfidzPct.toFixed(0)}%)</span>
                    </td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-slate-700">
                      {row.habituationStudents}/{row.studentCount}
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold ${
                          row.studentCount > 0 && row.readyPct === 100
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {row.studentCount > 0 && row.readyPct === 100 && (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        {row.readyStudents}/{row.studentCount}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Stage 1–6 Roadmap Note */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2 mb-3">
          <Layers className="h-4 w-4 text-toska-700" />
          <h2 className="text-sm font-bold text-slate-900">
            Tahapan Pengembangan PAI Integrated Gradebook
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {ROADMAP_STAGES.map((item) => (
            <div
              key={item.stage}
              className={`rounded-xl border px-3.5 py-2.5 ${
                item.status === 'Aktif'
                  ? 'border-toska-300 bg-toska-50'
                  : item.status === 'Selesai'
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span
                  className={
                    item.status === 'Aktif'
                      ? 'text-toska-800'
                      : item.status === 'Selesai'
                        ? 'text-emerald-800'
                        : 'text-slate-500'
                  }
                >
                  {item.stage}
                </span>
                <span
                  className={
                    item.status === 'Aktif'
                      ? 'text-toska-700'
                      : item.status === 'Selesai'
                        ? 'text-emerald-700'
                        : 'text-slate-400'
                  }
                >
                  {item.status}
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-slate-800">{item.title}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
