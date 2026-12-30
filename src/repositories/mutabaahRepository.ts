import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import { generateClientTxId, toMillis } from '../utils/syncLogic';
import {
  STARTER_MUTABAAH_INDICATORS,
  makeMutabaahRecordId,
} from '../utils/mutabaahUtils';
import { formatMutabaahRecordSnapshot } from '../utils/mutabaahRecapUtils';
import type {
  CurriculumPhase,
  MutabaahChangeAction,
  MutabaahChangeLog,
  MutabaahIndicator,
  MutabaahIndicatorCategory,
  MutabaahIndicatorFormInput,
  MutabaahRecord,
  MutabaahRecordFormInput,
  SemesterType,
  UserRole,
} from '../types';

function indicatorsCol(schoolId: string) {
  return `schools/${schoolId}/mutabaahIndicators`;
}

function recordsCol(schoolId: string) {
  return `schools/${schoolId}/mutabaahRecords`;
}

function changeLogsCol(schoolId: string) {
  return `schools/${schoolId}/mutabaahChangeLogs`;
}

export interface MutabaahActorContext {
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
}

// ------------------------------------------------------------------
// 1. Mutaba'ah Indicators (school-scoped, Fase A/B/C)
// ------------------------------------------------------------------
export async function listMutabaahIndicators(
  schoolId: string
): Promise<MutabaahIndicator[]> {
  const path = indicatorsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MutabaahIndicator, 'id'>),
      }))
      .sort((a, b) => {
        if (a.phase !== b.phase) return a.phase.localeCompare(b.phase);
        if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
        return a.label.localeCompare(b.label);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createMutabaahIndicator(
  schoolId: string,
  actorUid: string,
  input: MutabaahIndicatorFormInput,
  options?: { customId?: string; isDefault?: boolean }
): Promise<MutabaahIndicator> {
  const colPath = indicatorsCol(schoolId);
  const id = options?.customId || `mind-${generateClientTxId().slice(0, 12)}`;
  const docPath = `${colPath}/${id}`;
  const docRef = doc(db, colPath, id);

  const payload = {
    schoolId,
    phase: input.phase,
    category: input.category,
    label: input.label.trim().slice(0, 120),
    description: input.description.trim().slice(0, 350),
    defaultLocation: input.defaultLocation,
    isDefault: Boolean(options?.isDefault),
    isActive: input.isActive,
    orderIndex: Math.max(0, Math.min(500, Math.round(input.orderIndex))),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actorUid,
    updatedBy: actorUid,
  };

  try {
    await setDoc(docRef, payload);
    return {
      id,
      ...payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateMutabaahIndicator(
  schoolId: string,
  indicatorId: string,
  actorUid: string,
  input: MutabaahIndicatorFormInput
): Promise<void> {
  const colPath = indicatorsCol(schoolId);
  const docPath = `${colPath}/${indicatorId}`;
  try {
    await updateDoc(doc(db, colPath, indicatorId), {
      phase: input.phase,
      category: input.category,
      label: input.label.trim().slice(0, 120),
      description: input.description.trim().slice(0, 350),
      defaultLocation: input.defaultLocation,
      isActive: input.isActive,
      orderIndex: Math.max(0, Math.min(500, Math.round(input.orderIndex))),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

/**
 * Seeds starter Phase A/B/C indicators ONLY when explicitly requested by user action.
 * Skips indicators whose ID already exists so existing customizations are never overwritten.
 */
export async function seedStarterMutabaahIndicators(
  schoolId: string,
  actorUid: string,
  existingIndicators: MutabaahIndicator[]
): Promise<{ created: number; skipped: number }> {
  const existingIds = new Set(existingIndicators.map((i) => i.id));
  let created = 0;
  let skipped = 0;

  for (const starter of STARTER_MUTABAAH_INDICATORS) {
    if (existingIds.has(starter.id)) {
      skipped += 1;
      continue;
    }
    await createMutabaahIndicator(
      schoolId,
      actorUid,
      {
        phase: starter.phase,
        category: starter.category,
        label: starter.label,
        description: starter.description,
        defaultLocation: starter.defaultLocation,
        isActive: true,
        orderIndex: starter.orderIndex,
      },
      { customId: starter.id, isDefault: true }
    );
    created += 1;
  }

  return { created, skipped };
}

// ------------------------------------------------------------------
// 2. Append-Only Change Logs (Audit Trail)
// ------------------------------------------------------------------
export async function listMutabaahChangeLogs(
  schoolId: string,
  academicYearId: string,
  maxItems = 250
): Promise<MutabaahChangeLog[]> {
  const path = changeLogsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(Math.max(1, Math.min(500, maxItems)))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MutabaahChangeLog, 'id'>),
      }))
      .sort((a, b) => (toMillis(b.createdAt) || 0) - (toMillis(a.createdAt) || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function buildChangeLogPayload(params: {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  recordId: string;
  studentId: string;
  studentName: string;
  classId: string;
  indicatorId: string;
  indicatorLabel: string;
  date: string;
  action: MutabaahChangeAction;
  previousValue: string;
  newValue: string;
  reason: string;
  actor: MutabaahActorContext;
}) {
  return {
    schoolId: params.schoolId,
    academicYearId: params.academicYearId,
    semester: params.semester,
    recordId: params.recordId,
    studentId: params.studentId,
    studentName: params.studentName.trim().slice(0, 150) || 'Peserta Didik',
    classId: params.classId,
    indicatorId: params.indicatorId,
    indicatorLabel: params.indicatorLabel.trim().slice(0, 120) || 'Indikator',
    date: params.date.trim(),
    action: params.action,
    previousValue: params.previousValue.slice(0, 500),
    newValue: params.newValue.slice(0, 500),
    reason: params.reason.trim().slice(0, 250),
    actorUid: params.actor.actorUid,
    actorName: params.actor.actorName.trim().slice(0, 120) || 'Pengguna',
    actorRole: params.actor.actorRole,
    createdAt: serverTimestamp(),
  };
}

// ------------------------------------------------------------------
// 3. Mutaba'ah Daily Records (duplicate-safe, soft-delete, audit trail)
// ------------------------------------------------------------------
export async function listMutabaahRecords(
  schoolId: string,
  academicYearId: string,
  maxItems = 1500
): Promise<MutabaahRecord[]> {
  const path = recordsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(Math.max(1, Math.min(3000, maxItems)))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MutabaahRecord, 'id'>),
      }))
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return (toMillis(b.updatedAt) || 0) - (toMillis(a.updatedAt) || 0);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface MutabaahRecordMeta {
  studentName: string;
  className: string;
  grade: number;
  phase: CurriculumPhase;
  indicatorLabel: string;
  indicatorCategory: MutabaahIndicatorCategory;
  recordedByName: string;
}

export async function saveMutabaahRecord(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: MutabaahRecordFormInput,
  meta: MutabaahRecordMeta,
  options?: {
    customId?: string;
    baseUpdatedAtMs?: number;
    actorRole?: UserRole;
  }
): Promise<{ mode: 'created' | 'updated'; record: MutabaahRecord }> {
  const colPath = recordsCol(schoolId);
  const recordId =
    options?.customId ||
    makeMutabaahRecordId(
      academicYearId,
      input.studentId,
      input.indicatorId,
      input.date,
      input.observationSource
    );
  const docRef = doc(db, colPath, recordId);
  const docPath = `${colPath}/${recordId}`;

  const cleanClassName = meta.className.trim().slice(0, 40) || 'Kelas';
  const cleanStudentName = meta.studentName.trim().slice(0, 150) || 'Peserta Didik';
  const cleanIndicatorLabel = meta.indicatorLabel.trim().slice(0, 120) || 'Indikator';
  const cleanNotes = input.notes.trim().slice(0, 400);
  const cleanRecorder = meta.recordedByName.trim().slice(0, 120) || 'Guru PAI';
  const cleanReason = (input.changeReason || '').trim().slice(0, 250);
  const actor: MutabaahActorContext = {
    actorUid,
    actorName: cleanRecorder,
    actorRole: options?.actorRole || 'guru',
  };

  try {
    const existingSnap = await getDoc(docRef);
    const batch = writeBatch(db);
    const logId = `mcl-${generateClientTxId().slice(0, 16)}`;
    const logRef = doc(db, changeLogsCol(schoolId), logId);

    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as MutabaahRecord;
      if (options?.baseUpdatedAtMs) {
        const remoteMs = toMillis(existingData.updatedAt);
        if (remoteMs && remoteMs > options.baseUpdatedAtMs) {
          throw new Error(
            'Terdeteksi konflik versi: catatan Mutaba’ah ini telah diubah lebih baru di server.'
          );
        }
      }

      const wasDeleted = Boolean(existingData.isDeleted);
      const nextRevision = Math.min(100, (existingData.revisionCount || 1) + 1);
      const updatePayload = {
        semester: input.semester,
        classId: input.classId,
        className: cleanClassName,
        grade: meta.grade,
        phase: meta.phase,
        studentName: cleanStudentName,
        indicatorLabel: cleanIndicatorLabel,
        indicatorCategory: meta.indicatorCategory,
        location: input.location,
        achievementCode: input.achievementCode,
        notes: cleanNotes,
        recordedByName: cleanRecorder,
        revisionCount: nextRevision,
        lastChangeReason:
          cleanReason || (wasDeleted ? 'Pencatatan ulang setelah dibatalkan' : 'Pembaruan catatan harian'),
        isDeleted: false,
        deletedAtIso: '',
        deletedBy: '',
        deletedByName: '',
        deleteReason: '',
        replacedByRecordId: '',
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      };
      batch.update(docRef, updatePayload);
      batch.set(
        logRef,
        buildChangeLogPayload({
          schoolId,
          academicYearId,
          semester: input.semester,
          recordId,
          studentId: existingData.studentId,
          studentName: cleanStudentName,
          classId: input.classId,
          indicatorId: existingData.indicatorId,
          indicatorLabel: cleanIndicatorLabel,
          date: existingData.date,
          action: wasDeleted ? 'restore' : 'edit',
          previousValue: formatMutabaahRecordSnapshot(existingData),
          newValue: formatMutabaahRecordSnapshot({
            date: existingData.date,
            studentName: cleanStudentName,
            indicatorLabel: cleanIndicatorLabel,
            achievementCode: input.achievementCode,
            location: input.location,
            observationSource: existingData.observationSource,
            notes: cleanNotes,
            isDeleted: false,
          }),
          reason: updatePayload.lastChangeReason,
          actor,
        })
      );
      await batch.commit();
      return {
        mode: 'updated',
        record: {
          ...existingData,
          id: recordId,
          ...updatePayload,
          updatedAt: new Date(),
        },
      };
    }

    const createPayload = {
      schoolId,
      academicYearId,
      semester: input.semester,
      classId: input.classId,
      className: cleanClassName,
      grade: meta.grade,
      phase: meta.phase,
      studentId: input.studentId,
      studentName: cleanStudentName,
      date: input.date.trim(),
      indicatorId: input.indicatorId,
      indicatorLabel: cleanIndicatorLabel,
      indicatorCategory: meta.indicatorCategory,
      location: input.location,
      achievementCode: input.achievementCode,
      observationSource: input.observationSource,
      notes: cleanNotes,
      recordedByName: cleanRecorder,
      revisionCount: 1,
      lastChangeReason: cleanReason,
      isDeleted: false,
      deletedAtIso: '',
      deletedBy: '',
      deletedByName: '',
      deleteReason: '',
      replacedByRecordId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actorUid,
      updatedBy: actorUid,
    };
    batch.set(docRef, createPayload);
    batch.set(
      logRef,
      buildChangeLogPayload({
        schoolId,
        academicYearId,
        semester: input.semester,
        recordId,
        studentId: input.studentId,
        studentName: cleanStudentName,
        classId: input.classId,
        indicatorId: input.indicatorId,
        indicatorLabel: cleanIndicatorLabel,
        date: input.date.trim(),
        action: 'create',
        previousValue: '(Belum ada catatan)',
        newValue: formatMutabaahRecordSnapshot({
          date: input.date.trim(),
          studentName: cleanStudentName,
          indicatorLabel: cleanIndicatorLabel,
          achievementCode: input.achievementCode,
          location: input.location,
          observationSource: input.observationSource,
          notes: cleanNotes,
          isDeleted: false,
        }),
        reason: cleanReason || 'Pencatatan baru',
        actor,
      })
    );
    await batch.commit();
    return {
      mode: 'created',
      record: {
        id: recordId,
        ...createPayload,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    };
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('konflik')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

/**
 * Atomically moves/corrects a record whose immutable key field (date, studentId, indicatorId,
 * or observationSource) changed: soft-deletes old record, creates/restores new deterministic record,
 * and appends immutable audit trail entries for both.
 */
export async function correctMutabaahRecordWithKeyMove(params: {
  schoolId: string;
  academicYearId: string;
  oldRecord: MutabaahRecord;
  input: MutabaahRecordFormInput;
  meta: MutabaahRecordMeta;
  actor: MutabaahActorContext;
  reason: string;
  baseUpdatedAtMs?: number;
}): Promise<{ newRecordId: string }> {
  const { schoolId, academicYearId, oldRecord, input, meta, actor, reason, baseUpdatedAtMs } = params;
  const colPath = recordsCol(schoolId);
  const newRecordId = makeMutabaahRecordId(
    academicYearId,
    input.studentId,
    input.indicatorId,
    input.date,
    input.observationSource
  );
  const oldRef = doc(db, colPath, oldRecord.id);
  const newRef = doc(db, colPath, newRecordId);
  const cleanReason = reason.trim().slice(0, 250) || 'Koreksi identitas/tanggal catatan';

  try {
    const [oldSnap, targetSnap] = await Promise.all([getDoc(oldRef), getDoc(newRef)]);
    if (!oldSnap.exists()) {
      throw new Error('Catatan lama tidak ditemukan di server.');
    }
    const oldData = oldSnap.data() as MutabaahRecord;
    if (baseUpdatedAtMs) {
      const remoteMs = toMillis(oldData.updatedAt);
      if (remoteMs && remoteMs > baseUpdatedAtMs) {
        throw new Error('Terdeteksi konflik versi: catatan lama telah diubah lebih baru di server.');
      }
    }
    if (targetSnap.exists()) {
      const tData = targetSnap.data() as MutabaahRecord;
      if (!tData.isDeleted) {
        throw new Error(
          'Duplikat terdeteksi: catatan aktif untuk peserta didik, indikator, tanggal, dan sumber tujuan sudah ada.'
        );
      }
    }

    const batch = writeBatch(db);
    const nowIso = new Date().toISOString();
    const cleanClassName = meta.className.trim().slice(0, 40) || 'Kelas';
    const cleanStudentName = meta.studentName.trim().slice(0, 150) || 'Peserta Didik';
    const cleanIndicatorLabel = meta.indicatorLabel.trim().slice(0, 120) || 'Indikator';
    const cleanNotes = input.notes.trim().slice(0, 400);
    const cleanRecorder = actor.actorName.trim().slice(0, 120) || 'Guru PAI';

    // 1. Soft-delete old record preserving full audit link
    batch.update(oldRef, {
      isDeleted: true,
      deletedAtIso: nowIso,
      deletedBy: actor.actorUid,
      deletedByName: cleanRecorder,
      deleteReason: cleanReason,
      replacedByRecordId: newRecordId,
      lastChangeReason: cleanReason,
      revisionCount: Math.min(100, (oldData.revisionCount || 1) + 1),
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });

    // 2. Create or restore target record
    if (targetSnap.exists()) {
      const tData = targetSnap.data() as MutabaahRecord;
      batch.update(newRef, {
        semester: input.semester,
        classId: input.classId,
        className: cleanClassName,
        grade: meta.grade,
        phase: meta.phase,
        studentName: cleanStudentName,
        indicatorLabel: cleanIndicatorLabel,
        indicatorCategory: meta.indicatorCategory,
        location: input.location,
        achievementCode: input.achievementCode,
        notes: cleanNotes,
        recordedByName: cleanRecorder,
        revisionCount: Math.min(100, (tData.revisionCount || 1) + 1),
        lastChangeReason: cleanReason,
        isDeleted: false,
        deletedAtIso: '',
        deletedBy: '',
        deletedByName: '',
        deleteReason: '',
        replacedByRecordId: '',
        updatedAt: serverTimestamp(),
        updatedBy: actor.actorUid,
      });
    } else {
      batch.set(newRef, {
        schoolId,
        academicYearId,
        semester: input.semester,
        classId: input.classId,
        className: cleanClassName,
        grade: meta.grade,
        phase: meta.phase,
        studentId: input.studentId,
        studentName: cleanStudentName,
        date: input.date.trim(),
        indicatorId: input.indicatorId,
        indicatorLabel: cleanIndicatorLabel,
        indicatorCategory: meta.indicatorCategory,
        location: input.location,
        achievementCode: input.achievementCode,
        observationSource: input.observationSource,
        notes: cleanNotes,
        recordedByName: cleanRecorder,
        revisionCount: 1,
        lastChangeReason: cleanReason,
        isDeleted: false,
        deletedAtIso: '',
        deletedBy: '',
        deletedByName: '',
        deleteReason: '',
        replacedByRecordId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actor.actorUid,
        updatedBy: actor.actorUid,
      });
    }

    const oldSnapshot = formatMutabaahRecordSnapshot(oldData);
    const newSnapshot = formatMutabaahRecordSnapshot({
      date: input.date.trim(),
      studentName: cleanStudentName,
      indicatorLabel: cleanIndicatorLabel,
      achievementCode: input.achievementCode,
      location: input.location,
      observationSource: input.observationSource,
      notes: cleanNotes,
      isDeleted: false,
    });

    // 3. Immutable audit trail for old record (move_correct) & new record (create)
    const oldLogRef = doc(db, changeLogsCol(schoolId), `mcl-${generateClientTxId().slice(0, 16)}`);
    batch.set(
      oldLogRef,
      buildChangeLogPayload({
        schoolId,
        academicYearId,
        semester: oldData.semester,
        recordId: oldRecord.id,
        studentId: oldData.studentId,
        studentName: oldData.studentName,
        classId: oldData.classId,
        indicatorId: oldData.indicatorId,
        indicatorLabel: oldData.indicatorLabel,
        date: oldData.date,
        action: 'move_correct',
        previousValue: oldSnapshot,
        newValue: `Dipindahkan ke ${newSnapshot}`.slice(0, 500),
        reason: cleanReason,
        actor,
      })
    );

    const newLogRef = doc(db, changeLogsCol(schoolId), `mcl-${generateClientTxId().slice(0, 16)}`);
    batch.set(
      newLogRef,
      buildChangeLogPayload({
        schoolId,
        academicYearId,
        semester: input.semester,
        recordId: newRecordId,
        studentId: input.studentId,
        studentName: cleanStudentName,
        classId: input.classId,
        indicatorId: input.indicatorId,
        indicatorLabel: cleanIndicatorLabel,
        date: input.date.trim(),
        action: 'create',
        previousValue: `Koreksi dari ${oldSnapshot}`.slice(0, 500),
        newValue: newSnapshot,
        reason: cleanReason,
        actor,
      })
    );

    await batch.commit();
    return { newRecordId };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.toLowerCase().includes('duplikat') ||
        error.message.toLowerCase().includes('konflik') ||
        error.message.toLowerCase().includes('tidak ditemukan'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `${colPath}/${oldRecord.id}`);
  }
}

export async function softDeleteMutabaahRecord(params: {
  schoolId: string;
  record: MutabaahRecord;
  reason: string;
  actor: MutabaahActorContext;
}): Promise<void> {
  const { schoolId, record, reason, actor } = params;
  const colPath = recordsCol(schoolId);
  const docRef = doc(db, colPath, record.id);
  const cleanReason = reason.trim().slice(0, 250) || 'Dibatalkan oleh guru/admin';
  const cleanActorName = actor.actorName.trim().slice(0, 120) || 'Pengguna';

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) throw new Error('Catatan tidak ditemukan di server.');
    const existingData = snap.data() as MutabaahRecord;
    const batch = writeBatch(db);
    batch.update(docRef, {
      isDeleted: true,
      deletedAtIso: new Date().toISOString(),
      deletedBy: actor.actorUid,
      deletedByName: cleanActorName,
      deleteReason: cleanReason,
      lastChangeReason: cleanReason,
      revisionCount: Math.min(100, (existingData.revisionCount || 1) + 1),
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });
    const logRef = doc(db, changeLogsCol(schoolId), `mcl-${generateClientTxId().slice(0, 16)}`);
    batch.set(
      logRef,
      buildChangeLogPayload({
        schoolId,
        academicYearId: existingData.academicYearId,
        semester: existingData.semester,
        recordId: record.id,
        studentId: existingData.studentId,
        studentName: existingData.studentName,
        classId: existingData.classId,
        indicatorId: existingData.indicatorId,
        indicatorLabel: existingData.indicatorLabel,
        date: existingData.date,
        action: 'soft_delete',
        previousValue: formatMutabaahRecordSnapshot(existingData),
        newValue: 'Dibatalkan secara lunak (riwayat tetap tersimpan)',
        reason: cleanReason,
        actor,
      })
    );
    await batch.commit();
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('tidak ditemukan')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `${colPath}/${record.id}`);
  }
}

export async function restoreMutabaahRecord(params: {
  schoolId: string;
  record: MutabaahRecord;
  reason: string;
  actor: MutabaahActorContext;
}): Promise<void> {
  const { schoolId, record, reason, actor } = params;
  const colPath = recordsCol(schoolId);
  const docRef = doc(db, colPath, record.id);
  const cleanReason = reason.trim().slice(0, 250) || 'Dipulihkan oleh guru/admin';

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) throw new Error('Catatan tidak ditemukan di server.');
    const existingData = snap.data() as MutabaahRecord;
    const batch = writeBatch(db);
    batch.update(docRef, {
      isDeleted: false,
      deletedAtIso: '',
      deletedBy: '',
      deletedByName: '',
      deleteReason: '',
      replacedByRecordId: '',
      lastChangeReason: cleanReason,
      revisionCount: Math.min(100, (existingData.revisionCount || 1) + 1),
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });
    const logRef = doc(db, changeLogsCol(schoolId), `mcl-${generateClientTxId().slice(0, 16)}`);
    batch.set(
      logRef,
      buildChangeLogPayload({
        schoolId,
        academicYearId: existingData.academicYearId,
        semester: existingData.semester,
        recordId: record.id,
        studentId: existingData.studentId,
        studentName: existingData.studentName,
        classId: existingData.classId,
        indicatorId: existingData.indicatorId,
        indicatorLabel: existingData.indicatorLabel,
        date: existingData.date,
        action: 'restore',
        previousValue: formatMutabaahRecordSnapshot({ ...existingData, isDeleted: true }),
        newValue: formatMutabaahRecordSnapshot({ ...existingData, isDeleted: false }),
        reason: cleanReason,
        actor,
      })
    );
    await batch.commit();
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('tidak ditemukan')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `${colPath}/${record.id}`);
  }
}

