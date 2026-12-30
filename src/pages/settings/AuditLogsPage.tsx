import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { listAuditLogs } from '../../repositories/auditLogRepository';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import { filterAuditLogs } from '../../utils/adminReportUtils';
import { exportAuditLogsToExcel } from '../../utils/reportExcel';
import { DEFAULT_SCHOOL_NAME } from '../../utils/constants';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type { AuditLog } from '../../types';

export function AuditLogsPage() {
  const { profile, school } = useAuth();
  const schoolId = profile?.schoolId || school?.schoolId || '';

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [maxItems, setMaxItems] = useState<number>(100);
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'guru'>('all');

  const load = useCallback(async () => {
    if (!schoolId) return;
    setLoading(true);
    setError(null);
    try {
      const list = await listAuditLogs(schoolId, maxItems);
      setLogs(list);
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [schoolId, maxItems]);

  useEffect(() => {
    void load();
  }, [load]);

  const entityTypes = useMemo(() => {
    const set = new Set(logs.map((l) => l.entityType));
    return Array.from(set).sort();
  }, [logs]);

  const filtered = useMemo(
    () =>
      filterAuditLogs(logs, {
        search,
        entityType: entityFilter,
        role: roleFilter,
      }),
    [logs, search, entityFilter, roleFilter]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Audit Log</h1>
          <p className="mt-1 text-sm text-slate-600">
            Jejak aktivitas append-only yang tidak dapat diubah atau dihapus oleh pengguna.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() =>
              exportAuditLogsToExcel(filtered, school?.name || DEFAULT_SCHOOL_NAME)
            }
            className="inline-flex items-center gap-2 rounded-lg border border-toska-200 bg-toska-50 px-3.5 py-2 text-sm font-semibold text-toska-800 hover:bg-toska-100 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Ekspor Excel
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            Muat Ulang
          </button>
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari ringkasan, pelaku, aksi..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-sm"
          />
        </div>
        <select
          aria-label="Filter entitas"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm"
        >
          <option value="all">Semua Entitas</option>
          {entityTypes.map((et) => (
            <option key={et} value={et}>
              {et}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter peran"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'all' | 'admin' | 'guru')}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm"
        >
          <option value="all">Semua Peran</option>
          <option value="admin">Admin</option>
          <option value="guru">Guru PAI</option>
        </select>
        <select
          aria-label="Batas muat data"
          value={maxItems}
          onChange={(e) => setMaxItems(Number(e.target.value))}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm tabular-nums"
        >
          <option value={50}>50 terbaru</option>
          <option value={100}>100 terbaru</option>
          <option value={250}>250 terbaru</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Tidak ada catatan audit"
          description="Belum ada log aktivitas yang cocok dengan filter pencarian saat ini."
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-5 py-3.5">Aktivitas</th>
                  <th className="px-5 py-3.5">Pelaku</th>
                  <th className="px-5 py-3.5">Entitas</th>
                  <th className="px-5 py-3.5">Tanggal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3.5">
                      <p className="text-slate-900">{log.summary}</p>
                      <p className="font-mono text-[11px] text-slate-400">{log.action}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                      {log.actorName} · {log.actorRole === 'admin' ? 'Admin' : 'Guru'}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {log.entityType}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatIndonesianDate(log.createdAt)}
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
