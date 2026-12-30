import {
  AlertTriangle,
  ArrowRight,
  BookCheck,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  Home,
  Inbox,
  Printer,
  School,
  Settings2,
  Users,
} from 'lucide-react';
import {
  MUTABAAH_CODE_META,
  MUTABAAH_PHASE_INFO,
  MUTABAAH_SOURCE_LABELS,
  type MutabaahDashboardStats,
} from '../../utils/mutabaahUtils';
import { formatShortDayMonth } from '../../utils/mutabaahRecapUtils';
import type {
  ClassRoom,
  CurriculumPhase,
  MutabaahHomePriorityStats,
  MutabaahObservationSource,
} from '../../types';

interface MutabaahDashboardTabProps {
  stats: MutabaahDashboardStats;
  homePriorities: MutabaahHomePriorityStats;
  classes: ClassRoom[];
  phaseFilter: 'all' | CurriculumPhase;
  classFilter: string;
  pendingOfflineCount: number;
  onPhaseFilterChange: (value: 'all' | CurriculumPhase) => void;
  onClassFilterChange: (value: string) => void;
  onGoToIndicators: () => void;
  onGoToDailyInput: () => void;
  onGoToSchoolHome: () => void;
  onSeedStarters?: () => void;
  seeding: boolean;
  totalIndicatorsInDb: number;
}

export function MutabaahDashboardTab({
  stats,
  homePriorities,
  classes,
  phaseFilter,
  classFilter,
  pendingOfflineCount,
  onPhaseFilterChange,
  onClassFilterChange,
  onGoToIndicators,
  onGoToDailyInput,
  onGoToSchoolHome,
  onSeedStarters,
  seeding,
  totalIndicatorsInDb,
}: MutabaahDashboardTabProps) {
  const totalMonitoredCodes = stats.mandiriCount + stats.bimbinganCount + stats.belumCount;
  const pct = (n: number) =>
    totalMonitoredCodes > 0 ? Math.round((n / totalMonitoredCodes) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* First-run guide when indicators have not been added yet */}
      {totalIndicatorsInDb === 0 && (
        <div className="rounded-2xl border border-toska-200 bg-toska-50/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-toska-900">
              Mulai Pengaturan Indikator Mutaba&apos;ah Fase A, B, dan C
            </h2>
            <p className="text-xs text-toska-900/80 max-w-2xl leading-relaxed">
              Belum ada indikator tersimpan di sekolah ini. Anda dapat memuat 24 indikator standar
              (8 per fase) lalu menyesuaikan, menambah, atau menonaktifkannya kapan saja.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onSeedStarters && (
              <button
                type="button"
                disabled={seeding}
                onClick={onSeedStarters}
                className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
              >
                <BookCheck className="h-4 w-4" />
                {seeding ? 'Memuat...' : 'Muat Indikator Standar'}
              </button>
            )}
            <button
              type="button"
              onClick={onGoToIndicators}
              className="inline-flex items-center gap-1.5 rounded-lg border border-toska-300 bg-white px-3.5 py-2 text-xs font-semibold text-toska-800 hover:bg-toska-50"
            >
              Kelola Manual
            </button>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter fase dashboard"
            value={phaseFilter}
            onChange={(e) => onPhaseFilterChange(e.target.value as 'all' | CurriculumPhase)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
          >
            <option value="all">Semua Fase (A, B, C)</option>
            <option value="A">Fase A (Kelas I &amp; II)</option>
            <option value="B">Fase B (Kelas III &amp; IV)</option>
            <option value="C">Fase C (Kelas V &amp; VI)</option>
          </select>

          <select
            aria-label="Filter kelas dashboard"
            value={classFilter}
            onChange={(e) => onClassFilterChange(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-toska-600 focus:outline-none"
          >
            <option value="all">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · Fase {c.phase}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onGoToSchoolHome}
            className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700"
          >
            <Printer className="h-3.5 w-3.5" />
            Input Kartu Cetak &amp; Verifikasi
          </button>
          <button
            type="button"
            onClick={onGoToDailyInput}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ClipboardEdit className="h-3.5 w-3.5" />
            Input Sekolah
          </button>
        </div>
      </div>

      {/* SECTION 1 (PRIORITY): Monitoring Rumah (Sumber Utama) — Exact 6 ordered metrics */}
      <section className="rounded-2xl border border-toska-200 bg-toska-50/30 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-toska-700">
              Prioritas Utama · Monitoring Rumah
            </p>
            <h2 className="mt-0.5 text-sm font-bold text-slate-900">
              Ringkasan Laporan Rumah Pekan {formatShortDayMonth(homePriorities.weekStart)} –{' '}
              {formatShortDayMonth(homePriorities.weekEnd)}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Monitoring rumah (Kartu Cetak &amp; Portal Orang Tua) menjadi sumber utama. Monitoring sekolah berfungsi sebagai data pendukung.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToSchoolHome}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-toska-300 bg-white px-3 py-1.5 text-xs font-semibold text-toska-800 hover:bg-toska-50"
          >
            Kelola Laporan Rumah <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {/* 1. Laporan rumah yang masuk */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-600">1. Laporan Rumah Masuk</p>
              <Inbox className="h-4 w-4 text-toska-600 shrink-0" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
              {homePriorities.incomingCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
              HP: {homePriorities.portalCount} · Kartu: {homePriorities.printedCardCount}
            </p>
          </div>

          {/* 2. Laporan rumah yang belum diperiksa */}
          <div className="rounded-xl border border-blue-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-blue-800">2. Belum Diperiksa</p>
              <Clock className="h-4 w-4 text-blue-600 shrink-0" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-blue-800">
              {homePriorities.unreviewedCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Menunggu pemeriksaan guru</p>
          </div>

          {/* 3. Laporan rumah yang telah diverifikasi */}
          <div className="rounded-xl border border-toska-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-toska-800">3. Telah Diverifikasi</p>
              <CheckCircle2 className="h-4 w-4 text-toska-600 shrink-0" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-toska-700">
              {homePriorities.verifiedCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Terkunci dari perubahan sepihak</p>
          </div>

          {/* 4. Keluarga yang belum mengirim laporan */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-600">4. Belum Mengirim Laporan</p>
              <Users className="h-4 w-4 text-slate-500 shrink-0" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
              {homePriorities.notSubmittedCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              dari {homePriorities.registeredFamilies} keluarga · Bukan berarti tidak melaksanakan
            </p>
          </div>

          {/* 5. Laporan yang memerlukan klarifikasi */}
          <div className="rounded-xl border border-amber-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-amber-800">5. Perlu Klarifikasi</p>
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-800">
              {homePriorities.needsClarificationCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
              Draf tersimpan: {homePriorities.draftCount}
            </p>
          </div>

          {/* 6. Monitoring sekolah sebagai data pendukung */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-700">6. Monitoring Sekolah</p>
              <School className="h-4 w-4 text-slate-500 shrink-0" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-800">
              {homePriorities.schoolSupportCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Catatan data pendukung pekan ini
            </p>
          </div>
        </div>
      </section>

      {/* Secondary KPI Strip (All Academic Year Summary) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Total Catatan Aktif</p>
            <BookCheck className="h-4 w-4 text-toska-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {stats.totalRecords}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {stats.todayRecords} hari ini
            {pendingOfflineCount > 0 ? ` · ${pendingOfflineCount} antre lokal` : ''}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Siswa Terpantau</p>
            <Users className="h-4 w-4 text-[#2563eb]" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {stats.monitoredStudentCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            dari {stats.activeStudentCount} peserta didik aktif
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Pembiasaan Mandiri (M)</p>
            <CheckCircle2 className="h-4 w-4 text-toska-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-toska-700">
            {stats.mandiriCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            B: {stats.bimbinganCount} · –: {stats.belumCount}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Indikator Aktif</p>
            <Settings2 className="h-4 w-4 text-[#d97706]" />
          </div>
          <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {stats.activeIndicatorsByPhase.A +
              stats.activeIndicatorsByPhase.B +
              stats.activeIndicatorsByPhase.C}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            A:{stats.activeIndicatorsByPhase.A} · B:{stats.activeIndicatorsByPhase.B} · C:
            {stats.activeIndicatorsByPhase.C}
            {stats.inactiveIndicatorCount > 0 ? ` (${stats.inactiveIndicatorCount} nonaktif)` : ''}
          </p>
        </div>
      </div>

      {/* Achievement code breakdown & Location / Channel Source */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Sebaran Kode Pemantauan</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Kode M, B, dan – adalah catatan pembiasaan, bukan nilai angka atau peringkat karakter.
            </p>
          </div>

          <div className="space-y-3">
            {(['M', 'B', 'BELUM'] as const).map((code) => {
              const count =
                code === 'M'
                  ? stats.mandiriCount
                  : code === 'B'
                    ? stats.bimbinganCount
                    : stats.belumCount;
              const share = pct(count);
              return (
                <div key={code} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">
                      {MUTABAAH_CODE_META[code].symbol} — {MUTABAAH_CODE_META[code].label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {count} ({share}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <progress
                      value={count}
                      max={totalMonitoredCodes || 1}
                      className={`block h-2 w-full ${
                        code === 'M'
                          ? 'accent-toska-600'
                          : code === 'B'
                            ? 'accent-amber-500'
                            : 'accent-slate-500'
                      }`}
                      aria-label={MUTABAAH_CODE_META[code].label}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Asal Sumber Data</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Rumah (Portal HP &amp; Kartu Cetak) dipisahkan tegas dari data pendukung Sekolah.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-toska-200 bg-toska-50/40 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-toska-800">
                <Home className="h-3.5 w-3.5 text-toska-600" />
                Rumah (Utama)
              </div>
              <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-toska-900">
                {stats.byLocation.rumah}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <School className="h-3.5 w-3.5 text-slate-500" />
                Sekolah (Pendukung)
              </div>
              <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-800">
                {stats.byLocation.sekolah}
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 px-3.5">
            {(
              [
                'PORTAL_ORANG_TUA',
                'KARTU_CETAK',
                'wali_murid',
                'guru_pai',
                'wali_kelas',
              ] as MutabaahObservationSource[]
            ).map((src) => (
              <div key={src} className="flex items-center justify-between py-2 text-xs">
                <span className="font-medium text-slate-700">{MUTABAAH_SOURCE_LABELS[src]}</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {stats.bySource[src]}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Phase cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(['A', 'B', 'C'] as CurriculumPhase[]).map((phase) => {
          const info = MUTABAAH_PHASE_INFO[phase];
          const pStats = stats.byPhase[phase];
          return (
            <div
              key={phase}
              className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    {info.title} · {info.gradeRange}
                  </h3>
                  <span className="font-mono text-xs font-semibold tabular-nums text-toska-700">
                    {stats.activeIndicatorsByPhase[phase]} ind
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{info.focus}</p>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs tabular-nums text-slate-600">
                <span>
                  {pStats.students} siswa · M:{pStats.mandiri} B:{pStats.bimbingan} –:{pStats.belum}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onPhaseFilterChange(phase);
                    onGoToSchoolHome();
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-toska-700 hover:text-toska-800"
                >
                  Kartu Cetak <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Roadmap Stages 1-4 */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Tahapan Implementasi Mutaba&apos;ah Digital
        </p>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-toska-200 bg-white p-3.5">
            <p className="font-bold text-toska-700">Tahap 1 · Aktif</p>
            <p className="mt-1 text-slate-600">
              Dashboard, pengaturan indikator Fase A–C, input harian HP &amp; daftar kelas, antrean offline.
            </p>
          </div>
          <div className="rounded-xl border border-toska-200 bg-white p-3.5">
            <p className="font-bold text-toska-700">Tahap 2 · Aktif</p>
            <p className="mt-1 text-slate-600">
              Rekap mingguan 7 hari, filter lengkap, riwayat, koreksi pindah kunci, audit trail &amp; soft delete.
            </p>
          </div>
          <div className="rounded-xl border border-toska-200 bg-white p-3.5">
            <p className="font-bold text-toska-700">Tahap 3 · Aktif (Jalur Kartu Cetak)</p>
            <p className="mt-1 text-slate-600">
              Prioritas monitoring rumah, input &amp; cetak kartu mingguan A4, verifikasi/klarifikasi guru. Portal PIN orang tua menunggu backend aman.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="font-bold text-slate-700">Tahap 4 · Terencana</p>
            <p className="mt-1 text-slate-500">
              Refleksi siswa, analisis capaian SKL (SB/C/B/BM), portofolio lintas tahun ajaran, laporan semester A4.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

