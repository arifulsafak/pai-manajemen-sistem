import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import { generateClientTxId } from '../utils/syncLogic';
import type { AdminTask, AdminTaskFormInput, AdminTaskStatus } from '../types';

function colPath(schoolId: string) {
  return `schools/${schoolId}/adminTasks`;
}

export async function listAdminTasks(
  schoolId: string,
  academicYearId?: string
): Promise<AdminTask[]> {
  const path = colPath(schoolId);
  try {
    const constraints = [where('schoolId', '==', schoolId)];
    if (academicYearId) {
      constraints.push(where('academicYearId', '==', academicYearId));
    }
    const q = query(
      collection(db, path),
      ...constraints,
      orderBy('dueDate', 'asc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AdminTask, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAdminTask(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: AdminTaskFormInput,
  clientTxId?: string
): Promise<AdminTask> {
  const path = colPath(schoolId);
  const txId = clientTxId || generateClientTxId();
  const id = `task-${txId.slice(0, 12)}`;
  const payload = {
    schoolId,
    academicYearId,
    title: input.title.trim(),
    category: input.category,
    dueDate: input.dueDate,
    status: 'pending' as AdminTaskStatus,
    notes: input.notes.trim(),
    clientTxId: txId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actorUid,
    updatedBy: actorUid,
  };

  try {
    await setDoc(doc(db, path, id), payload);
    return { id, ...payload, createdAt: new Date(), updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${id}`);
  }
}

export async function toggleAdminTaskStatus(
  schoolId: string,
  taskId: string,
  actorUid: string,
  nextStatus: AdminTaskStatus
): Promise<void> {
  const path = `${colPath(schoolId)}/${taskId}`;
  try {
    await updateDoc(doc(db, colPath(schoolId), taskId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminTask(schoolId: string, taskId: string): Promise<void> {
  const path = `${colPath(schoolId)}/${taskId}`;
  try {
    await deleteDoc(doc(db, colPath(schoolId), taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
