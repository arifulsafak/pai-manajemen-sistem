import { useMemo, useState } from 'react';
import { Edit3, Search, Trash2, History } from 'lucide-react';
import {
  ATTITUDE_ASPECTS,
  ATTITUDE_ASPECT_MAP,
  ATTITUDE_OBSERVATION_TYPE_LABELS,
} from '../../utils/attitudeConstants';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type {
  AttitudeAspectCode,
  AttitudeObservation,
  ClassRoom,
} from '../../types';

interface AttitudeJournalTabProps {
  observations: AttitudeObservation[];
  classes: ClassRoom[];
  canEdit: boolean;
  isLockedForClass: (classId: string, semester: 'ganjil' | 'genap') => boolean;
  onEdit: (obs: AttitudeObservation) => void;
  onDelete: (obs: AttitudeObservation) => Promise<void>;
}

export function AttitudeJournalTab({
  observations,
  classes,
  canEdit,
  isLockedForClass,
  onEdit,
  onDelete,
}: AttitudeJournalTabProps) {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [aspectFilter, setAspectFilter] = useState<'all' | AttitudeAspectCode>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'scored' | 'btd'>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return observations.filter((obs) => {
      if (classFilter !== 'all' && obs.classId !== classFilter) return false;
      if (aspectFilter !== 'all' && obs.aspectCode !== aspectFilter) return false;
      if (statusFilter !== 'all' && obs.status !== statusFilter) return false;
      if (!q) return true;
      return (
        obs.studentName.toLowerCase().includes(q) ||
        obs.factualEvidence.toLowerCase().includes(q) ||
        obs.context.toLowerCase().includes(q) ||
        obs.indicatorText.toLowerCase().includes(q)
      );
    });
  }, [observations, search, classFilter, aspectFilter, statusFilter]);

  async function handleConfirmDelete(obs: AttitudeObservation) {
    setDeletingId(obs.id);
    try {
      await onDelete(obs);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari siswa, bukti, atau indikator..."
            aria-label="Cari catatan observasi"
            className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
          />
        </div>

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          aria-label="Filter kelas"
          className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
        >
          <option value="all">Semua Kelas</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={aspectFilter}
          onChange={(e) =>
            setAspectFilter(e.target.value as 'all' | AttitudeAspectCode)
          }
          aria-label="Filter aspek sikap"
          className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
        >
          <option value="all">Semua Aspek (KI-1 &amp; KI-2)</option>
          {ATTITUDE_ASPECTS.map((a) => (
            <option key={a.code} value={a.code}>
              {a.type === 'spiritual' ? 'KI-1' : 'KI-2'} · {a.label}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | 'scored' | 'btd')
          }
          aria-label="Filter status data"
          className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
        >
          <option value="all">Semua Status ({observations.length})</option>
          <option value="scored">Berskor (1–4)</option>
          <option value="btd">Belum Ada Data (BTD)</option>
        </select>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Tidak ada catatan observasi yang sesuai filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Tanggal</th>
                  <th className="px-4 py-3 font-semibold">Siswa &amp; Kelas</th>
                  <th className="px-4 py-3 font-semibold">Aspek &amp; Indikator</th>
                  <th className="px-4 py-3 font-semibold min-w-[220px]">Bukti Faktual</th>
                  <th className="px-4 py-3 font-semibold text-center">Skor</th>
                  <th className="px-4 py-3 font-semibold">Pengamat</th>
                  <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((obs) => {
                  const locked = isLockedForClass(obs.classId, obs.semester);
                  return (
                    <tr key={obs.id} className="hover:bg-slate-50/70 align-top">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-mono font-medium text-slate-800">
                          {formatIndonesianDate(obs.observationDate)}
                        </p>
                        <p className="text-[10px] text-slate-500 capitalize">
                          Semester {obs.semester}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{obs.studentName}</p>
                        <p className="text-[11px] text-slate-500">{obs.className}</p>
                      </td>
                      <td className="px-4 py-3 max-w-[220px]">
                        <p className="font-semibold text-slate-800">
                          {obs.aspectType === 'spiritual' ? 'KI-1' : 'KI-2'} ·{' '}
                          {ATTITUDE_ASPECT_MAP[obs.aspectCode]?.label || obs.aspectCode}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                          {obs.indicatorText}
                        </p>
                      </td>
                      <td className="px-4 py-3 max-w-[300px]">
                        <p className="text-slate-800">
                          {obs.factualEvidence || (
                            <span className="italic text-slate-400">
                              Belum ada kesempatan pengamatan.
                            </span>
                          )}
                        </p>
                        {obs.context && (
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            Situasi: {obs.context} ·{' '}
                            {ATTITUDE_OBSERVATION_TYPE_LABELS[obs.observationType]}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-block rounded-lg px-2 py-1 font-mono font-bold text-xs ${
                            obs.status === 'btd'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-toska-50 text-toska-800'
                          }`}
                        >
                          {obs.status === 'btd' || obs.score === null ? 'BTD' : obs.score}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="text-slate-700 font-medium">{obs.observerName}</p>
                        {obs.revisionCount > 1 && (
                          <p
                            className="inline-flex items-center gap-1 text-[10px] text-amber-700 mt-0.5"
                            title={obs.lastChangeReason}
                          >
                            <History className="h-3 w-3" />
                            Revisi {obs.revisionCount}x
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {canEdit && !locked ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEdit(obs)}
                              aria-label={`Edit catatan ${obs.studentName}`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-toska-50 hover:text-toska-700"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === obs.id}
                              onClick={() => void handleConfirmDelete(obs)}
                              aria-label={`Hapus catatan ${obs.studentName}`}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#e16152] disabled:opacity-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400">
                            {locked ? 'Terkunci' : 'Baca saja'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
