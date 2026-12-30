import React from 'react';
import type { TpAnalyticRow } from '../../utils/assessmentUtils';

interface TpMasteryChartProps {
  rows: TpAnalyticRow[];
}

export function TpMasteryChart({ rows }: TpMasteryChartProps) {
  const activeRows = rows.filter((r) => r.scoreCount > 0).slice(0, 12);

  if (activeRows.length === 0) {
    return (
      <p className="text-sm text-slate-500 py-8 text-center">
        Belum ada data nilai yang cukup untuk menampilkan grafik ketercapaian TP.
      </p>
    );
  }

  return (
    <div className="space-y-3" role="list" aria-label="Grafik ketuntasan per Tujuan Pembelajaran">
      {activeRows.map((row) => {
        const pct = Math.max(0, Math.min(100, row.passRatePct));
        const fill =
          pct >= 80 ? '#0d9488' : pct >= 60 ? '#d97706' : '#e16152';
        return (
          <div key={row.tpId} role="listitem" className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 truncate">
                {row.code} <span className="font-normal text-slate-500">· {row.element}</span>
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 shrink-0">
                {pct}% ({row.tuntasCount + row.pengayaanCount}/{row.scoreCount})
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

interface StatusDistributionChartProps {
  tuntasCount: number;
  pengayaanCount: number;
  remedialCount: number;
}

export function StatusDistributionChart({
  tuntasCount,
  pengayaanCount,
  remedialCount,
}: StatusDistributionChartProps) {
  const total = tuntasCount + pengayaanCount + remedialCount;

  if (total === 0) {
    return (
      <p className="text-sm text-slate-500 py-8 text-center">
        Belum ada distribusi status nilai untuk ditampilkan.
      </p>
    );
  }

  const segments = [
    { label: 'Pengayaan', count: pengayaanCount, color: '#2563eb' },
    { label: 'Tuntas', count: tuntasCount, color: '#0d9488' },
    { label: 'Perlu Remedial', count: remedialCount, color: '#e16152' },
  ];

  let offset = 0;

  return (
    <div className="space-y-5">
      <svg
        viewBox="0 0 100 12"
        preserveAspectRatio="none"
        className="h-5 w-full rounded-lg overflow-hidden bg-slate-100"
        role="img"
        aria-label={`Distribusi nilai: ${pengayaanCount} pengayaan, ${tuntasCount} tuntas, ${remedialCount} perlu remedial`}
      >
        {segments.map((seg) => {
          const width = (seg.count / total) * 100;
          const x = offset;
          offset += width;
          if (width <= 0) return null;
          return (
            <rect
              key={seg.label}
              x={x}
              y="0"
              width={width}
              height="12"
              fill={seg.color}
            />
          );
        })}
      </svg>

      <div className="grid grid-cols-3 gap-3 text-center">
        {segments.map((seg) => {
          const pct = Math.round((seg.count / total) * 1000) / 10;
          return (
            <div
              key={seg.label}
              className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5"
            >
              <div className="flex items-center justify-center gap-1.5 text-xs text-slate-600">
                <svg viewBox="0 0 8 8" className="h-2.5 w-2.5 shrink-0" aria-hidden="true">
                  <circle cx="4" cy="4" r="4" fill={seg.color} />
                </svg>
                <span>{seg.label}</span>
              </div>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
                {seg.count}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-slate-500">{pct}%</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
