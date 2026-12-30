import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import { academicYearSlug } from '../utils/validators';
import { generateClientTxId, hasVersionConflict, toMillis } from '../utils/syncLogic';
import type {
  AcademicYear,
  AcademicYearFormInput,
  AcademicYearStatus,
  SemesterType,
} from '../types';

function colPath(schoolId: string) {
  return `schools/${schoolId}/academicYears`;
}

export async function listAcademicYears(schoolId: string): Promise<AcademicYear[]> {
  const path = colPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      orderBy('startDate', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AcademicYear, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAcademicYear(
  schoolId: string,
  actorUid: string,
  input: AcademicYearFormInput,
  clientTxId?: string
): Promise<AcademicYear> {
  const path = colPath(schoolId);
  const id = academicYearSlug(input.name.trim(), input.activeSemester);
  const txId = clientTxId || generateClientTxId();
  const isActive = input.status === 'active';

  const payload = {
    schoolId,
    name: input.name.trim(),
    startDate: input.startDate,
    endDate: input.endDate,
    activeSemester: input.activeSemester,
    curriculumType: input.curriculumType.trim(),
    status: input.status,
    isActive,
    notes: input.notes.trim(),
    clientTxId: txId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actorUid,
    updatedBy: actorUid,
  };

  try {
    if (isActive) {
      // Deactivate any previously active year atomically using batch
      const existing = await listAcademicYears(schoolId);
      const batch = writeBatch(db);
      for (const yr of existing) {
        if (yr.id !== id && yr.isActive) {
          batch.update(doc(db, path, yr.id), {
            status: 'inactive',
            isActive: false,
            updatedAt: serverTimestamp(),
            updatedBy: actorUid,
          });
        }
      }
      batch.set(doc(db, path, id), payload);
      batch.update(doc(db, 'schools', schoolId), {
        activeAcademicYearId: id,
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      });
      await batch.commit();
    } else {
      await setDoc(doc(db, path, id), payload);
    }

    return {
      id,
      ...payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${id}`);
  }
}

export async function updateAcademicYear(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: AcademicYearFormInput,
  baseUpdatedAtMs?: number,
  clientTxId?: string
): Promise<void> {
  const path = `${colPath(schoolId)}/${academicYearId}`;
  try {
    if (baseUpdatedAtMs) {
      const snap = await getDoc(doc(db, colPath(schoolId), academicYearId));
      if (snap.exists()) {
        const remoteMs = toMillis(snap.data().updatedAt);
        if (hasVersionConflict(remoteMs, baseUpdatedAtMs)) {
          throw new Error(
            'Konflik data terdeteksi: tahun ajaran ini baru saja diperbarui dari perangkat lain. Muat ulang data terlebih dahulu.'
          );
        }
      }
    }

    await updateDoc(doc(db, colPath(schoolId), academicYearId), {
      name: input.name.trim(),
      startDate: input.startDate,
      endDate: input.endDate,
      activeSemester: input.activeSemester,
      curriculumType: input.curriculumType.trim(),
      status: input.status,
      isActive: input.status === 'active',
      notes: input.notes.trim(),
      clientTxId: clientTxId || generateClientTxId(),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setActiveAcademicYear(
  schoolId: string,
  targetId: string,
  actorUid: string,
  semester?: SemesterType
): Promise<void> {
  const path = colPath(schoolId);
  try {
    const years = await listAcademicYears(schoolId);
    const batch = writeBatch(db);
    for (const yr of years) {
      if (yr.id === targetId) {
        const updatePayload: Record<string, unknown> = {
          status: 'active' as AcademicYearStatus,
          isActive: true,
          updatedAt: serverTimestamp(),
          updatedBy: actorUid,
        };
        if (semester) {
          updatePayload.activeSemester = semester;
        }
        batch.update(doc(db, path, yr.id), updatePayload);
      } else if (yr.isActive || yr.status === 'active') {
        batch.update(doc(db, path, yr.id), {
          status: 'inactive' as AcademicYearStatus,
          isActive: false,
          updatedAt: serverTimestamp(),
          updatedBy: actorUid,
        });
      }
    }
    batch.update(doc(db, 'schools', schoolId), {
      activeAcademicYearId: targetId,
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function changeAcademicYearStatus(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  status: AcademicYearStatus
): Promise<void> {
  const path = `${colPath(schoolId)}/${academicYearId}`;
  try {
    await updateDoc(doc(db, colPath(schoolId), academicYearId), {
      status,
      isActive: status === 'active',
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
