import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  changeAcademicYearStatus,
  createAcademicYear,
  listAcademicYears,
  setActiveAcademicYear,
  updateAcademicYear,
} from '../repositories/academicYearRepository';
import { recordAuditLog } from '../repositories/auditLogRepository';
import { useAuth } from './AuthContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useToast } from './ToastContext';
import { enqueueOfflineTransaction } from '../services/offlineQueue';
import { getFriendlyFirebaseError } from '../services/errorHandler';
import { academicYearSlug } from '../utils/validators';
import { generateClientTxId, toMillis } from '../utils/syncLogic';
import type {
  AcademicYear,
  AcademicYearFormInput,
  AcademicYearStatus,
  SemesterType,
} from '../types';

interface AcademicYearContextValue {
  academicYears: AcademicYear[];
  selectedYear: AcademicYear | null;
  selectedYearId: string;
  loading: boolean;
  error: string | null;
  selectYear: (id: string) => void;
  reloadYears: () => Promise<void>;
  addAcademicYear: (input: AcademicYearFormInput) => Promise<void>;
  editAcademicYear: (year: AcademicYear, input: AcademicYearFormInput) => Promise<void>;
  activateYear: (year: AcademicYear, semester?: SemesterType) => Promise<void>;
  setYearStatus: (year: AcademicYear, status: AcademicYearStatus) => Promise<void>;
}

const AcademicYearContext = createContext<AcademicYearContextValue | null>(null);

export function AcademicYearProvider({ children }: { children: React.ReactNode }) {
  const { user, profile, school, authReady } = useAuth();
  const { isOnline } = useOnlineStatus();
  const { showToast } = useToast();

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const schoolId = profile?.schoolId || school?.schoolId || '';

  const reloadYears = useCallback(async () => {
    if (!authReady || !user || !profile?.isActive || !schoolId) {
      setAcademicYears([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await listAcademicYears(schoolId);
      setAcademicYears(list);

      setSelectedYearId((prev) => {
        if (prev && list.some((y) => y.id === prev)) return prev;
        const active = list.find((y) => y.isActive) || list[0];
        return active?.id || '';
      });
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [authReady, user, profile?.isActive, schoolId]);

  useEffect(() => {
    void reloadYears();
  }, [reloadYears]);

  const selectedYear =
    academicYears.find((y) => y.id === selectedYearId) ||
    academicYears.find((y) => y.isActive) ||
    academicYears[0] ||
    null;

  const selectYear = useCallback((id: string) => {
    setSelectedYearId(id);
  }, []);

  const addAcademicYear = useCallback(
    async (input: AcademicYearFormInput) => {
      if (!user || !profile || !schoolId) return;
      const clientTxId = generateClientTxId();
      const docId = academicYearSlug(input.name.trim(), input.activeSemester);

      if (!isOnline) {
        await enqueueOfflineTransaction({
          clientTxId,
          entityType: 'academicYear',
          operation: 'create',
          schoolId,
          documentId: docId,
          payload: { ...input },
          status: 'pending',
          createdAtIso: new Date().toISOString(),
          retries: 0,
        });
        showToast({
          type: 'warning',
          title: 'Disimpan ke antrean offline',
          description: `Tahun ajaran ${input.name} Semester ${input.activeSemester === 'ganjil' ? 'Ganjil' : 'Genap'} akan disinkronkan saat koneksi kembali.`,
        });
        return;
      }

      const created = await createAcademicYear(schoolId, user.uid, input, clientTxId);
      await recordAuditLog({
        schoolId,
        academicYearId: created.id,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'CREATE_ACADEMIC_YEAR',
        entityType: 'academicYear',
        entityId: created.id,
        summary: `Menambahkan tahun ajaran ${created.name} (${created.activeSemester})`,
      });
      await reloadYears();
      setSelectedYearId(created.id);
      showToast({
        type: 'success',
        title: 'Tahun ajaran ditambahkan',
        description: `${created.name} Semester ${created.activeSemester === 'ganjil' ? 'Ganjil' : 'Genap'} berhasil disimpan ke database sekolah.`,
      });
    },
    [user, profile, schoolId, isOnline, reloadYears, showToast]
  );

  const editAcademicYear = useCallback(
    async (year: AcademicYear, input: AcademicYearFormInput) => {
      if (!user || !profile || !schoolId) return;
      const clientTxId = generateClientTxId();
      const baseMs = toMillis(year.updatedAt) || undefined;

      if (!isOnline) {
        await enqueueOfflineTransaction({
          clientTxId,
          entityType: 'academicYear',
          operation: 'update',
          schoolId,
          documentId: year.id,
          payload: { ...input },
          baseUpdatedAtMs: baseMs,
          status: 'pending',
          createdAtIso: new Date().toISOString(),
          retries: 0,
        });
        showToast({
          type: 'warning',
          title: 'Perubahan masuk antrean offline',
          description: `Pembaruan ${input.name} akan disinkronkan otomatis saat online.`,
        });
        return;
      }

      await updateAcademicYear(schoolId, year.id, user.uid, input, baseMs, clientTxId);
      await recordAuditLog({
        schoolId,
        academicYearId: year.id,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'UPDATE_ACADEMIC_YEAR',
        entityType: 'academicYear',
        entityId: year.id,
        summary: `Memperbarui tahun ajaran ${input.name} (semester ${input.activeSemester})`,
      });
      await reloadYears();
      showToast({
        type: 'success',
        title: 'Tahun ajaran diperbarui',
        description: `Perubahan pada ${input.name} berhasil disimpan.`,
      });
    },
    [user, profile, schoolId, isOnline, reloadYears, showToast]
  );

  const activateYear = useCallback(
    async (year: AcademicYear, semester?: SemesterType) => {
      if (!user || !profile || !schoolId) return;
      await setActiveAcademicYear(schoolId, year.id, user.uid, semester);
      await recordAuditLog({
        schoolId,
        academicYearId: year.id,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'ACTIVATE_ACADEMIC_YEAR',
        entityType: 'academicYear',
        entityId: year.id,
        summary: `Mengaktifkan tahun ajaran ${year.name}${semester ? ` semester ${semester}` : ''}`,
      });
      await reloadYears();
      setSelectedYearId(year.id);
      showToast({
        type: 'success',
        title: 'Tahun ajaran aktif diperbarui',
        description: `${year.name}${semester ? ` (${semester})` : ''} kini menjadi periode aktif.`,
      });
    },
    [user, profile, schoolId, reloadYears, showToast]
  );

  const setYearStatus = useCallback(
    async (year: AcademicYear, status: AcademicYearStatus) => {
      if (!user || !profile || !schoolId) return;
      await changeAcademicYearStatus(schoolId, year.id, user.uid, status);
      await recordAuditLog({
        schoolId,
        academicYearId: year.id,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'UPDATE_ACADEMIC_YEAR_STATUS',
        entityType: 'academicYear',
        entityId: year.id,
        summary: `Mengubah status tahun ajaran ${year.name} menjadi ${status}`,
      });
      await reloadYears();
      const labelMap: Record<AcademicYearStatus, string> = {
        active: 'Aktif',
        inactive: 'Nonaktif',
        archived: 'Diarsipkan',
      };
      showToast({
        type: 'info',
        title: 'Status tahun ajaran berubah',
        description: `${year.name} sekarang berstatus ${labelMap[status]}.`,
      });
    },
    [user, profile, schoolId, reloadYears, showToast]
  );

  return (
    <AcademicYearContext.Provider
      value={{
        academicYears,
        selectedYear,
        selectedYearId: selectedYear?.id || '',
        loading,
        error,
        selectYear,
        reloadYears,
        addAcademicYear,
        editAcademicYear,
        activateYear,
        setYearStatus,
      }}
    >
      {children}
    </AcademicYearContext.Provider>
  );
}

export function useAcademicYears(): AcademicYearContextValue {
  const ctx = useContext(AcademicYearContext);
  if (!ctx) throw new Error('useAcademicYears must be used within AcademicYearProvider');
  return ctx;
}
