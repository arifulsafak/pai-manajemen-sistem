import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, UserCheck, UserX } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  adminUpdateUserAccess,
  listSchoolUsers,
} from '../../repositories/userProfileRepository';
import { recordAuditLog } from '../../repositories/auditLogRepository';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import type { UserProfile, UserRole } from '../../types';

export function UsersManagementPage() {
  const { user, profile, school } = useAuth();
  const { showToast } = useToast();

  const schoolId = profile?.schoolId || school?.schoolId || '';
  const isAdmin = profile?.role === 'admin';

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!isAdmin || !schoolId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await listSchoolUsers(schoolId);
      setUsers(list);
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [isAdmin, schoolId]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  async function handleUpdate(target: UserProfile, role: UserRole, isActive: boolean) {
    if (!user || !profile || !schoolId) return;
    if (target.uid === user.uid) {
      showToast({
        type: 'warning',
        title: 'Perubahan dibatasi',
        description: 'Anda tidak dapat mengubah peran atau menonaktifkan akun sendiri.',
      });
      return;
    }

    setBusyUid(target.uid);
    try {
      await adminUpdateUserAccess(target.uid, {
        role,
        isActive,
        displayName: target.displayName,
        nip: target.nip,
      });
      await recordAuditLog({
        schoolId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'UPDATE_USER_ACCESS',
        entityType: 'userProfile',
        entityId: target.uid,
        summary: `Mengubah akses ${target.email} menjadi ${role} (${isActive ? 'aktif' : 'nonaktif'})`,
      });
      await loadUsers();
      showToast({
        type: 'success',
        title: 'Hak akses diperbarui',
        description: `${target.displayName} · ${role} (${isActive ? 'Aktif' : 'Nonaktif'}).`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal memperbarui pengguna',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setBusyUid(null);
    }
  }

  if (!isAdmin) {
    return (
      <ErrorState
        title="Akses terbatas"
        message="Halaman pengelolaan pengguna dan hak akses hanya tersedia untuk akun Administrator."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Pengguna & Hak Akses
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Kelola peran Guru PAI dan Administrator serta aktifkan atau nonaktifkan akses akun.
        </p>
      </div>

      {loading ? (
        <TableSkeleton rows={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadUsers()} />
      ) : users.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" />}
          title="Belum ada pengguna lain"
          description="Pengguna baru yang mendaftar akan muncul di sini dengan status menunggu aktivasi."
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-5 py-3.5">Pengguna</th>
                  <th className="px-5 py-3.5">Peran</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = u.uid === user?.uid;
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">
                          {u.displayName} {isSelf && <span className="text-xs font-normal text-slate-500">(Anda)</span>}
                        </p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <select
                          disabled={isSelf || busyUid === u.uid}
                          aria-label={`Ubah peran ${u.email}`}
                          value={u.role}
                          onChange={(e) =>
                            void handleUpdate(u, e.target.value as UserRole, u.isActive)
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 disabled:bg-slate-50 disabled:text-slate-500"
                        >
                          <option value="guru">Guru PAI</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            u.isActive ? 'text-toska-700' : 'text-[#d97706]'
                          }`}
                        >
                          {u.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {isSelf ? (
                          <span className="text-xs text-slate-400">Terkunci</span>
                        ) : u.isActive ? (
                          <button
                            type="button"
                            disabled={busyUid === u.uid}
                            onClick={() => void handleUpdate(u, u.role, false)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-[#c44536] hover:bg-red-50 disabled:opacity-50"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            Nonaktifkan
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyUid === u.uid}
                            onClick={() => void handleUpdate(u, u.role, true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-toska-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-toska-700 disabled:opacity-50"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            Aktifkan
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
