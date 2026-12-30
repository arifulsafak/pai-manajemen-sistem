import React from 'react';
import type { ClassTahfidzSummary } from '../../utils/tahfidzUtils';

interface ClassProgressChartProps {
  rows: ClassTahfidzSummary[];
}

export function ClassTahfidzChart({ rows }: ClassProgressChartProps) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-slate-500 py-6 text-center">
        Belum ada data kelas untuk ditampilkan.
      </p>
    );
  }

  return (
    <div className="space-y-3" role="list" aria-label="Grafik capaian target tahfidz per kelas">
      {rows.map((row) => {
        const pct = Math.max(0, Math.min(100, row.averageTargetPct));
        const fill = pct >= 80 ? '#0d9488' : pct >= 50 ? '#2563eb' : '#d97706';
        return (
          <div key={row.classId} role="listitem" className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800">
                {row.className}{' '}
                <span className="font-normal text-slate-500">
                  ({row.activeStudentCount}/{row.studentCount} siswa aktif)
                </span>
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {pct}% · Nilai {row.averageScore || '-'}
              </span>
            </div>
            <svg
              viewBox="0 0 100 6"
              preserveAspectRatio="none"
              className="h-2.5 w-full rounded-full overflow-hidden bg-slate-100"
              aria-hidden="true"
            >
              <rect x="0" y="0" width={pct} height="6" rx="3" fill={fill} />
            </svg>
          </div>
        );
      })}
    </div>
  );
}

interface AspectScoresChartProps {
  fluency: number;
  accuracy: number;
  tajwid: number;
  makhraj: number;
  adab: number;
}

export function AspectScoresChart({
  fluency,
  accuracy,
  tajwid,
  makhraj,
  adab,
}: AspectScoresChartProps) {
  const items = [
    { label: 'Kelancaran', value: fluency, color: '#0d9488' },
    { label: 'Ketepatan', value: accuracy, color: '#0f766e' },
    { label: 'Tajwid', value: tajwid, color: '#2563eb' },
    { label: 'Makhraj', value: makhraj, color: '#d97706' },
    { label: 'Adab', value: adab, color: '#149689' },
  ];

  const hasAny = items.some((i) => i.value > 0);
  if (!hasAny) {
    return (
      <p className="text-sm text-slate-500 py-6 text-center">
        Belum ada setoran yang dinilai untuk menampilkan rata-rata aspek.
      </p>
    );
  }

  return (
    <div className="space-y-3" role="list" aria-label="Rata-rata nilai 5 aspek tahfidz">
      {items.map((item) => {
        const pct = Math.max(0, Math.min(100, item.value));
        return (
          <div key={item.label} role="listitem" className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">{item.label}</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {item.value}
              </span>
            </div>
            <svg
              viewBox="0 0 100 6"
              preserveAspectRatio="none"
              className="h-2 w-full rounded-full overflow-hidden bg-slate-100"
              aria-hidden="true"
            >
              <rect x="0" y="0" width={pct} height="6" rx="3" fill={item.color} />
            </svg>
          </div>
        );
      })}
    </div>
  );
}
