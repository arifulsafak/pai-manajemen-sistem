import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearSyncedQueueItems,
  enqueueOfflineTransaction,
  listQueueItems,
  removeQueueItem,
  updateQueueItemStatus,
} from '../services/offlineQueue';
import {
  createAcademicYear,
  updateAcademicYear,
} from '../repositories/academicYearRepository';
import {
  createAdminTask,
  deleteAdminTask,
  toggleAdminTaskStatus,
} from '../repositories/adminTaskRepository';
import { updateSchoolIdentity } from '../repositories/schoolRepository';
import {
  createTahfidzRecord,
  updateTahfidzRecord,
} from '../repositories/tahfidzRepository';
import { saveAttendanceSession } from '../repositories/attendanceRepository';
import {
  createAttitudeObservation,
  updateAttitudeObservation,
} from '../repositories/attitudeRepository';
import { saveMutabaahRecord } from '../repositories/mutabaahRepository';
import { recordAuditLog } from '../repositories/auditLogRepository';
import { useAuth } from '../context/AuthContext';
import { useOnlineStatus } from './useOnlineStatus';
import type {
  AcademicYearFormInput,
  AdminTaskFormInput,
  AdminTaskStatus,
  AttendanceSessionFormInput,
  AttitudeObservationFormInput,
  CurriculumPhase,
  MutabaahIndicatorCategory,
  MutabaahRecordFormInput,
  OfflineQueueItem,
  SchoolFormInput,
  TahfidzRecordFormInput,
} from '../types';

function isConflictError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return msg.includes('konflik') || msg.includes('versi') || msg.includes('lebih baru');
}

export function useSyncQueue() {
  const { user, profile } = useAuth();
  const { isOnline } = useOnlineStatus();
  const [items, setItems] = useState<OfflineQueueItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const syncingRef = useRef(false);

  const refreshQueue = useCallback(async () => {
    const loaded = await listQueueItems();
    setItems(loaded);
    return loaded;
  }, []);

  useEffect(() => {
    void refreshQueue();
  }, [refreshQueue]);

  const enqueue = useCallback(async (item: OfflineQueueItem) => {
    const next = await enqueueOfflineTransaction(item);
    setItems(next);
  }, []);

  const executeItem = useCallback(
    async (item: OfflineQueueItem, forceOverwrite = false) => {
      if (!user) throw new Error('Pengguna belum masuk.');
      if (item.entityType === 'academicYear') {
        const payload = item.payload as unknown as AcademicYearFormInput;
        if (item.operation === 'create') {
          await createAcademicYear(item.schoolId, user.uid, payload, item.clientTxId);
        } else if (item.operation === 'update') {
          await updateAcademicYear(
            item.schoolId,
            item.documentId,
            user.uid,
            payload,
            forceOverwrite ? undefined : item.baseUpdatedAtMs,
            item.clientTxId
          );
        }
      } else if (item.entityType === 'adminTask') {
        if (item.operation === 'create') {
          const p = item.payload as { academicYearId: string; input: AdminTaskFormInput };
          await createAdminTask(item.schoolId, p.academicYearId, user.uid, p.input, item.clientTxId);
        } else if (item.operation === 'update') {
          const p = item.payload as { status: AdminTaskStatus };
          await toggleAdminTaskStatus(item.schoolId, item.documentId, user.uid, p.status);
        } else if (item.operation === 'delete') {
          await deleteAdminTask(item.schoolId, item.documentId);
        }
      } else if (item.entityType === 'school' && item.operation === 'update') {
        const payload = item.payload as unknown as SchoolFormInput;
        await updateSchoolIdentity(item.schoolId, user.uid, payload);
      } else if (item.entityType === 'tahfidzRecord') {
        const p = item.payload as {
          academicYearId: string;
          input: TahfidzRecordFormInput;
          studentName: string;
          classId: string;
          className: string;
          grade: number;
          phase: CurriculumPhase;
          surahName?: string;
        };
        const stuRef = { id: p.input.studentId, fullName: p.studentName };
        const clsRef = {
          id: p.classId,
          name: p.className,
          grade: p.grade,
          phase: p.phase,
        };
        if (item.operation === 'create') {
          const created = await createTahfidzRecord(
            item.schoolId,
            p.academicYearId,
            user.uid,
            p.input,
            stuRef,
            clsRef,
            { customId: item.documentId, skipIfExists: true }
          );
          if (profile) {
            await recordAuditLog({
              schoolId: item.schoolId,
              academicYearId: p.academicYearId,
              actorUid: user.uid,
              actorName: profile.displayName,
              actorRole: profile.role,
              action: 'SYNC_CREATE_TAHFIDZ_RECORD',
              entityType: 'tahfidzRecord',
              entityId: created.id,
              summary: `Sinkronisasi offline ${p.input.entryType} ${p.studentName} (${created.surahName}: ${created.startVerse}-${created.endVerse}, skor ${created.averageScore})`,
            });
          }
        } else if (item.operation === 'update') {
          await updateTahfidzRecord(
            item.schoolId,
            item.documentId,
            user.uid,
            p.input,
            stuRef,
            clsRef,
            forceOverwrite ? undefined : item.baseUpdatedAtMs
          );
          if (profile) {
            await recordAuditLog({
              schoolId: item.schoolId,
              academicYearId: p.academicYearId,
              actorUid: user.uid,
              actorName: profile.displayName,
              actorRole: profile.role,
              action: 'SYNC_UPDATE_TAHFIDZ_RECORD',
              entityType: 'tahfidzRecord',
              entityId: item.documentId,
              summary: `Sinkronisasi edit offline ${p.input.entryType} ${p.studentName} (Surah ${p.input.surahNumber}: ${p.input.startVerse}-${p.input.endVerse})`,
            });
          }
        }
      } else if (item.entityType === 'attendanceSession') {
        const p = item.payload as {
          academicYearId: string;
          input: AttendanceSessionFormInput;
          classId: string;
          className: string;
          grade: number;
          phase: CurriculumPhase;
          recordedByName: string;
        };
        const result = await saveAttendanceSession(
          item.schoolId,
          p.academicYearId,
          user.uid,
          p.recordedByName || profile?.displayName || 'Guru PAI',
          p.input,
          {
            id: p.classId,
            name: p.className,
            grade: p.grade,
            phase: p.phase,
          },
          {
            customId: item.documentId,
            baseUpdatedAtMs: forceOverwrite ? undefined : item.baseUpdatedAtMs,
          }
        );
        if (profile) {
          await recordAuditLog({
            schoolId: item.schoolId,
            academicYearId: p.academicYearId,
            actorUid: user.uid,
            actorName: profile.displayName,
            actorRole: profile.role,
            action:
              result.mode === 'updated'
                ? 'SYNC_UPDATE_ATTENDANCE_SESSION'
                : 'SYNC_CREATE_ATTENDANCE_SESSION',
            entityType: 'attendanceSession',
            entityId: result.session.id,
            summary: `Sinkronisasi offline absensi ${p.className} (${p.input.date}) — H:${result.session.summary.hadir} S:${result.session.summary.sakit} I:${result.session.summary.izin} A:${result.session.summary.alpha}`,
          });
        }
      } else if (item.entityType === 'attitudeObservation') {
        const p = item.payload as {
          academicYearId: string;
          input: AttitudeObservationFormInput;
          studentName: string;
          className: string;
          grade: number;
          indicatorText: string;
          observerName: string;
        };
        const meta = {
          studentName: p.studentName,
          className: p.className,
          grade: p.grade,
          indicatorText: p.indicatorText,
          observerName: p.observerName || profile?.displayName || 'Guru PAI',
        };
        if (item.operation === 'create') {
          const created = await createAttitudeObservation(
            item.schoolId,
            p.academicYearId,
            user.uid,
            p.input,
            meta,
            { customId: item.documentId, skipIfExists: true }
          );
          if (profile) {
            await recordAuditLog({
              schoolId: item.schoolId,
              academicYearId: p.academicYearId,
              actorUid: user.uid,
              actorName: profile.displayName,
              actorRole: profile.role,
              action: 'SYNC_CREATE_ATTITUDE_OBSERVATION',
              entityType: 'attitudeObservation',
              entityId: created.id,
              summary: `Sinkronisasi offline observasi sikap ${p.studentName} (${p.input.aspectCode}, ${p.input.status === 'btd' ? 'BTD' : `skor ${p.input.score}`})`,
            });
          }
        } else if (item.operation === 'update') {
          await updateAttitudeObservation(
            item.schoolId,
            item.documentId,
            user.uid,
            p.input,
            meta,
            forceOverwrite ? undefined : item.baseUpdatedAtMs
          );
          if (profile) {
            await recordAuditLog({
              schoolId: item.schoolId,
              academicYearId: p.academicYearId,
              actorUid: user.uid,
              actorName: profile.displayName,
              actorRole: profile.role,
              action: 'SYNC_UPDATE_ATTITUDE_OBSERVATION',
              entityType: 'attitudeObservation',
              entityId: item.documentId,
              summary: `Sinkronisasi edit offline observasi sikap ${p.studentName} (${p.input.aspectCode})`,
            });
          }
        }
      } else if (item.entityType === 'mutabaahRecord') {
        const p = item.payload as {
          academicYearId: string;
          input: MutabaahRecordFormInput;
          studentName: string;
          className: string;
          grade: number;
          phase: CurriculumPhase;
          indicatorLabel: string;
          indicatorCategory: MutabaahIndicatorCategory;
          recordedByName: string;
        };
        const result = await saveMutabaahRecord(
          item.schoolId,
          p.academicYearId,
          user.uid,
          p.input,
          {
            studentName: p.studentName,
            className: p.className,
            grade: p.grade,
            phase: p.phase,
            indicatorLabel: p.indicatorLabel,
            indicatorCategory: p.indicatorCategory,
            recordedByName: p.recordedByName || profile?.displayName || 'Guru PAI',
          },
          {
            customId: item.documentId,
            baseUpdatedAtMs: forceOverwrite ? undefined : item.baseUpdatedAtMs,
            actorRole: profile?.role || 'guru',
          }
        );
        if (profile) {
          await recordAuditLog({
            schoolId: item.schoolId,
            academicYearId: p.academicYearId,
            actorUid: user.uid,
            actorName: profile.displayName,
            actorRole: profile.role,
            action:
              result.mode === 'updated'
                ? 'SYNC_UPDATE_MUTABAAH_RECORD'
                : 'SYNC_CREATE_MUTABAAH_RECORD',
            entityType: 'mutabaahRecord',
            entityId: result.record.id,
            summary: `Sinkronisasi offline Mutaba'ah ${p.studentName} (${p.indicatorLabel}: ${p.input.achievementCode === 'BELUM' ? '–' : p.input.achievementCode})`,
          });
        }
      }
    },
    [user, profile]
  );

  const syncNow = useCallback(async (): Promise<{
    synced: number;
    failed: number;
    conflicts: number;
  }> => {
    if (!isOnline || !user || !profile?.isActive || syncingRef.current) {
      return { synced: 0, failed: 0, conflicts: 0 };
    }
    syncingRef.current = true;
    setIsSyncing(true);
    let synced = 0;
    let failed = 0;
    let conflicts = 0;

    try {
      const queue = await listQueueItems();
      const pending = queue.filter((i) => i.status === 'pending' || i.status === 'failed');

      for (const item of pending) {
        try {
          await executeItem(item, false);
          await updateQueueItemStatus(item.clientTxId, 'synced');
          synced += 1;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Gagal menyinkronkan data.';
          if (isConflictError(err)) {
            await updateQueueItemStatus(item.clientTxId, 'conflict', message);
            conflicts += 1;
          } else {
            await updateQueueItemStatus(item.clientTxId, 'failed', message);
            failed += 1;
          }
        }
      }
      await refreshQueue();
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }

    return { synced, failed, conflicts };
  }, [isOnline, user, profile, executeItem, refreshQueue]);

  const resolveConflict = useCallback(
    async (clientTxId: string, strategy: 'keep_local' | 'discard_local') => {
      if (strategy === 'discard_local') {
        await removeQueueItem(clientTxId);
        await refreshQueue();
        return;
      }
      const target = items.find((i) => i.clientTxId === clientTxId);
      if (!target || !isOnline || !user) return;
      setIsSyncing(true);
      try {
        await executeItem(target, true);
        await updateQueueItemStatus(clientTxId, 'synced');
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal menimpa data server.';
        await updateQueueItemStatus(clientTxId, 'failed', message);
      } finally {
        setIsSyncing(false);
        await refreshQueue();
      }
    },
    [items, isOnline, user, executeItem, refreshQueue]
  );

  // Automatic background sync when connection returns
  useEffect(() => {
    if (isOnline && items.some((i) => i.status === 'pending')) {
      void syncNow();
    }
  }, [isOnline, items, syncNow]);

  const remove = useCallback(
    async (clientTxId: string) => {
      await removeQueueItem(clientTxId);
      await refreshQueue();
    },
    [refreshQueue]
  );

  const clearSynced = useCallback(async () => {
    await clearSyncedQueueItems();
    await refreshQueue();
  }, [refreshQueue]);

  const pendingCount = items.filter((i) => i.status === 'pending').length;
  const failedCount = items.filter((i) => i.status === 'failed').length;
  const conflictCount = items.filter((i) => i.status === 'conflict').length;

  return {
    items,
    pendingCount,
    failedCount,
    conflictCount,
    isSyncing,
    enqueue,
    syncNow,
    resolveConflict,
    remove,
    clearSynced,
    refreshQueue,
  };
}
