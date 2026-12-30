import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Trash2, Wifi, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useToast } from '../../context/ToastContext';
import { EmptyState } from '../../components/StateViews';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type { OfflineQueueItem, SyncItemStatus } from '../../types';

interface SyncQueuePageProps {
  items: OfflineQueueItem[];
  isSyncing: boolean;
  onSyncNow: () => Promise<{ synced: number; failed: number; conflicts?: number }>;
  onResolveConflict?: (
    txId: string,
    strategy: 'keep_local' | 'discard_local'
  ) => Promise<void>;
  onRemove: (txId: string) => Promise<void>;
  onClearSynced: () => Promise<void>;
}

export function SyncQueuePage({
  items,
  isSyncing,
  onSyncNow,
  onResolveConflict,
  onRemove,
  onClearSynced,
}: SyncQueuePageProps) {
  const { isOnline } = useOnlineStatus();
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<'all' | SyncItemStatus>('all');

  const counts = useMemo(
    () => ({
      all: items.length,
      pending: items.filter((i) => i.status === 'pending').length,
      conflict: items.filter((i) => i.status === 'conflict').length,
      failed: items.filter((i) => i.status === 'failed').length,
      synced: items.filter((i) => i.status === 'synced').length,
    }),
    [items]
  );

  const visibleItems = useMemo(
    () =>
      statusFilter === 'all' ? items : items.filter((i) => i.status === statusFilter),
    [items, statusFilter]
  );

  async function handleSync() {
    const res = await onSyncNow();
    const conflictCount = res.conflicts || 0;
    if (res.synced > 0 || res.failed > 0 || conflictCount > 0) {
      showToast({
        type: res.failed > 0 || conflictCount > 0 ? 'warning' : 'success',
        title: 'Sinkronisasi selesai',
        description: `${res.synced} berhasil, ${conflictCount} konflik, ${res.failed} gagal.`,
      });
    } else {
      showToast({
        type: 'info',
        title: 'Tidak ada antrean tertunda',
        description: 'Semua transaksi lokal sudah tersinkron.',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Status Offline, Sinkronisasi & Konflik
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Antrean transaksi lokal (IndexedDB) dengan pencegahan duplikasi UUID, deteksi konflik versi, dan resolusi manual.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {counts.synced > 0 && (
            <button
              type="button"
              onClick={() => void onClearSynced()}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Bersihkan Selesai
            </button>
          )}
          <button
            type="button"
            disabled={!isOnline || isSyncing}
            onClick={() => void handleSync()}
            className="inline-flex items-center gap-2 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 flex items-center gap-3">
          {isOnline ? (
            <Wifi className="h-5 w-5 text-toska-600 shrink-0" />
          ) : (
            <WifiOff className="h-5 w-5 text-[#d97706] shrink-0" />
          )}
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {isOnline ? 'Terhubung ke Internet' : 'Bekerja dalam Mode Offline'}
            </p>
            <p className="text-xs text-slate-500">
              Cache lokal Firestore aktif untuk pembacaan cepat; mutasi offline diantrekan di IndexedDB dengan UUID idempoten.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 grid grid-cols-4 gap-2 text-center">
          <div>
            <p className="text-lg font-bold font-mono tabular-nums text-[#d97706]">
              {counts.pending}
            </p>
            <p className="text-[11px] text-slate-500">Menunggu</p>
          </div>
          <div>
            <p className="text-lg font-bold font-mono tabular-nums text-[#e16152]">
              {counts.conflict}
            </p>
            <p className="text-[11px] text-slate-500">Konflik</p>
          </div>
          <div>
            <p className="text-lg font-bold font-mono tabular-nums text-[#c44536]">
              {counts.failed}
            </p>
            <p className="text-[11px] text-slate-500">Gagal</p>
          </div>
          <div>
            <p className="text-lg font-bold font-mono tabular-nums text-toska-700">
              {counts.synced}
            </p>
            <p className="text-[11px] text-slate-500">Selesai</p>
          </div>
        </div>
      </div>

      {counts.conflict > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3 text-xs text-amber-900"
        >
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">
              Ditemukan {counts.conflict} konflik versi data.
            </p>
            <p className="mt-0.5">
              Dokumen di server telah diperbarui lebih baru dibanding saat Anda mengedit secara offline. Pilih <strong>Gunakan Server</strong> untuk membuang draf lokal, atau <strong>Timpa ke Server</strong> untuk memaksa menyimpan perubahan lokal Anda.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            ['all', `Semua (${counts.all})`],
            ['pending', `Menunggu (${counts.pending})`],
            ['conflict', `Konflik (${counts.conflict})`],
            ['failed', `Gagal (${counts.failed})`],
            ['synced', `Tersinkron (${counts.synced})`],
          ] as ['all' | SyncItemStatus, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setStatusFilter(key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              statusFilter === key
                ? 'bg-toska-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {visibleItems.length === 0 ? (
        <EmptyState
          title="Tidak ada item pada filter ini"
          description="Seluruh perubahan yang dilakukan sudah tersimpan di Cloud Firestore. Transaksi offline akan otomatis tercatat di sini."
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-5 py-3.5">ID Transaksi</th>
                  <th className="px-5 py-3.5">Entitas</th>
                  <th className="px-5 py-3.5">Operasi</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Dibuat</th>
                  <th className="px-5 py-3.5 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleItems.map((item) => (
                  <tr key={item.clientTxId} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                      {item.clientTxId.slice(0, 13)}…
                    </td>
                    <td className="px-5 py-3.5 text-slate-800">
                      <p className="font-medium">
                        {item.entityType === 'tahfidzRecord'
                          ? 'Setoran Tahfidz'
                          : item.entityType === 'attendanceSession'
                          ? 'Absensi Siswa'
                          : item.entityType === 'attitudeObservation'
                          ? 'Observasi Sikap'
                          : item.entityType === 'mutabaahRecord'
                          ? "Mutaba'ah Digital"
                          : item.entityType === 'academicYear'
                          ? 'Tahun Ajaran'
                          : item.entityType === 'adminTask'
                          ? 'Tugas Administrasi'
                          : 'Identitas Sekolah'}
                      </p>
                      {item.entityType === 'tahfidzRecord' && (
                        <p className="text-xs text-slate-500">
                          {String(item.payload.studentName || '')}
                          {item.payload.surahName ? ` · ${String(item.payload.surahName)}` : ''}
                        </p>
                      )}
                      {item.entityType === 'attitudeObservation' && (
                        <p className="text-xs text-slate-500">
                          {String(item.payload.studentName || '')}
                          {item.payload.className ? ` · ${String(item.payload.className)}` : ''}
                        </p>
                      )}
                      {item.entityType === 'mutabaahRecord' && (
                        <p className="text-xs text-slate-500">
                          {String(item.payload.studentName || '')}
                          {item.payload.indicatorLabel ? ` · ${String(item.payload.indicatorLabel)}` : ''}
                        </p>
                      )}
                      {item.entityType === 'attendanceSession' && (
                        <p className="text-xs text-slate-500">
                          {String(item.payload.className || '')}
                          {typeof item.payload.input === 'object' &&
                          item.payload.input !== null &&
                          'date' in item.payload.input
                            ? ` · ${String((item.payload.input as { date?: unknown }).date || '')}`
                            : ''}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 capitalize">{item.operation}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          item.status === 'synced'
                            ? 'text-toska-700'
                            : item.status === 'conflict'
                            ? 'text-amber-700'
                            : item.status === 'failed'
                            ? 'text-[#c44536]'
                            : 'text-[#d97706]'
                        }`}
                      >
                        {item.status === 'synced' && <CheckCircle2 className="h-3.5 w-3.5" />}
                        {item.status === 'conflict' && <AlertTriangle className="h-3.5 w-3.5" />}
                        {item.status === 'synced'
                          ? 'Tersinkron'
                          : item.status === 'conflict'
                          ? 'Konflik Versi'
                          : item.status === 'failed'
                          ? `Gagal (${item.retries}x)`
                          : 'Menunggu'}
                      </span>
                      {item.errorMessage && (
                        <p className="mt-0.5 text-xs text-[#c44536] max-w-xs">
                          {item.errorMessage}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatIndonesianDate(item.createdAtIso)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {item.status === 'conflict' && onResolveConflict ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isSyncing}
                            onClick={() => void onResolveConflict(item.clientTxId, 'discard_local')}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Gunakan Server
                          </button>
                          <button
                            type="button"
                            disabled={isSyncing || !isOnline}
                            onClick={() => void onResolveConflict(item.clientTxId, 'keep_local')}
                            className="rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                          >
                            Timpa ke Server
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void onRemove(item.clientTxId)}
                          aria-label={`Hapus antrean ${item.clientTxId}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#e16152]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
