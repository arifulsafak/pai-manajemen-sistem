import { HeartHandshake, Info, Users, ClipboardList, HelpCircle, CheckCircle2 } from 'lucide-react';
import {
  ATTITUDE_ASPECT_MAP,
  ATTITUDE_CATEGORY_LABELS,
  ATTITUDE_DEVELOPMENTAL_PRINCIPLES,
} from '../../utils/attitudeConstants';
import {
  formatAttitudeScoreId,
  type AttitudeDashboardStats,
} from '../../utils/attitudeUtils';
import type { AttitudeCategoryKey } from '../../types';

interface AttitudeDashboardTabProps {
  stats: AttitudeDashboardStats;
  periodLabel: string;
  classLabel: string;
  onQuickInput: () => void;
  onOpenRecap: () => void;
}

function barFill(category: AttitudeCategoryKey): string {
  switch (category) {
    case 'membudaya':
      return '#0f766e';
    case 'berkembang':
      return '#149689';
    case 'mulai_berkembang':
      return '#d97706';
    case 'perlu_bimbingan':
      return '#e16152';
    default:
      return '#cbd5e1';
  }
}

function textTone(category: AttitudeCategoryKey): string {
  switch (category) {
    case 'membudaya':
    case 'berkembang':
      return 'text-toska-700';
    case 'mulai_berkembang':
      return 'text-amber-700';
    case 'perlu_bimbingan':
      return 'text-[#c44536]';
    default:
      return 'text-slate-500';
  }
}

export function AttitudeDashboardTab({
  stats,
  periodLabel,
  classLabel,
  onQuickInput,
  onOpenRecap,
}: AttitudeDashboardTabProps) {
  const spiritualItems = stats.aspectAverages.filter((a) => a.type === 'spiritual');
  const socialItems = stats.aspectAverages.filter((a) => a.type === 'social');

  return (
    <div className="space-y-5">
      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
            <Users className="h-4 w-4 text-toska-600 shrink-0" />
            <span>Total Peserta Didik</span>
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {stats.totalStudents}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">{classLabel}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
            <CheckCircle2 className="h-4 w-4 text-toska-600 shrink-0" />
            <span>Sudah Diamati</span>
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-toska-700">
            {stats.observedStudents}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {stats.insufficientDataStudents} belum ada bukti cukup
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
            <ClipboardList className="h-4 w-4 text-toska-600 shrink-0" />
            <span>Bukti Observasi Valid</span>
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {stats.validObservations}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">{periodLabel}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
            <HelpCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>Belum Ada Data (BTD)</span>
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {stats.btdObservations}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Tidak dihitung sebagai nol</p>
        </div>
      </div>

      {/* Aspect breakdown — strictly no ranking / leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                KI-1: Sikap Spiritual (4 Aspek)
              </h2>
              <p className="text-xs text-slate-500">
                Berdasarkan perilaku yang dapat diamati pada kegiatan sekolah.
              </p>
            </div>
          </div>

          <div className="space-y-3.5">
            {spiritualItems.map((item) => {
              const pct = item.average !== null ? Math.min(100, (item.average / 4) * 100) : 0;
              return (
                <div key={item.aspectCode} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800">{item.label}</span>
                    <span className={`font-mono font-semibold tabular-nums ${textTone(item.category)}`}>
                      {formatAttitudeScoreId(item.average)} · {ATTITUDE_CATEGORY_LABELS[item.category]}
                    </span>
                  </div>
                  <svg
                    viewBox="0 0 100 4"
                    preserveAspectRatio="none"
                    className="h-2.5 w-full rounded-full overflow-hidden bg-slate-100 block"
                    aria-hidden="true"
                  >
                    <rect x={0} y={0} width={pct} height={4} rx={2} fill={barFill(item.category)} />
                  </svg>
                  <p className="text-[11px] text-slate-500">
                    {item.observationCount} bukti valid
                    {item.needsGuidanceCount > 0
                      ? ` · ${item.needsGuidanceCount} siswa perlu penguatan/pembinaan`
                      : ''}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              KI-2: Sikap Sosial (6 Aspek)
            </h2>
            <p className="text-xs text-slate-500">
              Disajikan per aspek secara terpisah tanpa pemeringkatan siswa.
            </p>
          </div>

          <div className="space-y-3.5">
            {socialItems.map((item) => {
              const pct = item.average !== null ? Math.min(100, (item.average / 4) * 100) : 0;
              return (
                <div key={item.aspectCode} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800">{item.label}</span>
                    <span className={`font-mono font-semibold tabular-nums ${textTone(item.category)}`}>
                      {formatAttitudeScoreId(item.average)} · {ATTITUDE_CATEGORY_LABELS[item.category]}
                    </span>
                  </div>
                  <svg
                    viewBox="0 0 100 4"
                    preserveAspectRatio="none"
                    className="h-2.5 w-full rounded-full overflow-hidden bg-slate-100 block"
                    aria-hidden="true"
                  >
                    <rect x={0} y={0} width={pct} height={4} rx={2} fill={barFill(item.category)} />
                  </svg>
                  <p className="text-[11px] text-slate-500">
                    {item.observationCount} bukti valid
                    {item.needsGuidanceCount > 0
                      ? ` · ${item.needsGuidanceCount} siswa perlu penguatan/pembinaan`
                      : ''}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Follow-up & Developmental guidance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-toska-200 bg-toska-50/70 p-5 space-y-3">
          <div className="flex items-center gap-2 text-toska-900">
            <HeartHandshake className="h-5 w-5 text-toska-700 shrink-0" />
            <h2 className="text-sm font-bold">Arah Pembinaan &amp; Tindak Lanjut</h2>
          </div>
          {stats.followUpAspects.length > 0 ? (
            <p className="text-xs text-toska-900 leading-relaxed">
              Berdasarkan bukti pengamatan periode ini, aspek yang memerlukan penguatan pembiasaan kelas meliputi:{' '}
              <strong>
                {stats.followUpAspects
                  .map((code) => ATTITUDE_ASPECT_MAP[code]?.label || code)
                  .join(', ')}
              </strong>
              . Fokuskan tindak lanjut pada keteladanan, penguatan positif, dan pendampingan bertahap sesuai usia.
            </p>
          ) : stats.validObservations > 0 ? (
            <p className="text-xs text-toska-900 leading-relaxed">
              Rata-rata bukti pengamatan pada periode ini berada pada kategori berkembang baik. Lanjutkan observasi berkelanjutan agar seluruh peserta didik memiliki bukti yang memadai.
            </p>
          ) : (
            <p className="text-xs text-toska-900 leading-relaxed">
              Belum ada catatan observasi pada periode ini. Mulai catat perilaku faktual yang benar-benar teramati agar evaluasi bersifat objektif.
            </p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={onQuickInput}
              className="rounded-lg bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700"
            >
              Catat Observasi Baru
            </button>
            <button
              type="button"
              onClick={onOpenRecap}
              className="rounded-lg border border-toska-300 bg-white px-3.5 py-2 text-xs font-semibold text-toska-800 hover:bg-toska-50"
            >
              Lihat Tabel Rekap
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-slate-900">
            <Info className="h-4 w-4 text-toska-600 shrink-0" />
            <h2 className="text-sm font-bold">Prinsip Psikologi Perkembangan Anak</h2>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
            {ATTITUDE_DEVELOPMENTAL_PRINCIPLES.slice(0, 4).map((principle) => (
              <li key={principle}>{principle}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
