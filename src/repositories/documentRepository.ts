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
import type { DocumentArchive, DocumentArchiveFormInput } from '../types';

function colPath(schoolId: string) {
  return `schools/${schoolId}/documentArchives`;
}

export async function listDocumentArchives(
  schoolId: string,
  academicYearId?: string
): Promise<DocumentArchive[]> {
  const path = colPath(schoolId);
  try {
    const constraints = [where('schoolId', '==', schoolId)];
    if (academicYearId) {
      constraints.push(where('academicYearId', '==', academicYearId));
    }
    const q = query(
      collection(db, path),
      ...constraints,
      orderBy('updatedAt', 'desc'),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<DocumentArchive, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createDocumentArchive(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: DocumentArchiveFormInput
): Promise<DocumentArchive> {
  const path = colPath(schoolId);
  const id = `doc-${generateClientTxId().slice(0, 12)}`;
  const payload = {
    schoolId,
    academicYearId,
    title: input.title.trim(),
    category: input.category,
    semester: input.semester,
    gradeScope: input.gradeScope.trim(),
    documentNumber: input.documentNumber.trim(),
    documentDate: input.documentDate.trim(),
    storageType: input.storageType,
    fileUrl: input.fileUrl.trim(),
    fileFormat: input.fileFormat.trim(),
    status: input.status,
    notes: input.notes.trim(),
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

export async function updateDocumentArchive(
  schoolId: string,
  docId: string,
  actorUid: string,
  input: DocumentArchiveFormInput
): Promise<void> {
  const path = `${colPath(schoolId)}/${docId}`;
  try {
    await updateDoc(doc(db, colPath(schoolId), docId), {
      title: input.title.trim(),
      category: input.category,
      semester: input.semester,
      gradeScope: input.gradeScope.trim(),
      documentNumber: input.documentNumber.trim(),
      documentDate: input.documentDate.trim(),
      storageType: input.storageType,
      fileUrl: input.fileUrl.trim(),
      fileFormat: input.fileFormat.trim(),
      status: input.status,
      notes: input.notes.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDocumentArchive(
  schoolId: string,
  docId: string
): Promise<void> {
  const path = `${colPath(schoolId)}/${docId}`;
  try {
    await deleteDoc(doc(db, colPath(schoolId), docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
