import {
  collection,
  doc,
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
import { DEFAULT_CLASSES_SD } from '../utils/constants';
import { gradeToPhase, normalizeClassSlug } from '../utils/studentUtils';
import type { ClassFormInput, ClassRoom } from '../types';

function colPath(schoolId: string) {
  return `schools/${schoolId}/classes`;
}

export async function listClasses(schoolId: string): Promise<ClassRoom[]> {
  const path = colPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      orderBy('grade', 'asc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ClassRoom, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function seedDefaultClasses(
  schoolId: string,
  actorUid: string
): Promise<ClassRoom[]> {
  const path = colPath(schoolId);
  try {
    const existing = await listClasses(schoolId);
    const existingIds = new Set(existing.map((c) => c.id));
    const batch = writeBatch(db);
    let added = 0;

    for (const def of DEFAULT_CLASSES_SD) {
      if (existingIds.has(def.id)) continue;
      batch.set(doc(db, path, def.id), {
        schoolId,
        grade: def.grade,
        name: def.name,
        phase: def.phase,
        homeroomTeacher: '',
        capacity: 32,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actorUid,
        updatedBy: actorUid,
      });
      added += 1;
    }

    if (added > 0) {
      await batch.commit();
    }
    return await listClasses(schoolId);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createClassRoom(
  schoolId: string,
  actorUid: string,
  input: ClassFormInput
): Promise<ClassRoom> {
  const path = colPath(schoolId);
  const id = normalizeClassSlug(input.name) || `kelas-${input.grade}-${Date.now().toString(36)}`;
  const payload = {
    schoolId,
    grade: input.grade,
    name: input.name.trim(),
    phase: gradeToPhase(input.grade),
    homeroomTeacher: input.homeroomTeacher.trim(),
    capacity: input.capacity,
    isActive: input.isActive,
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

export async function updateClassRoom(
  schoolId: string,
  classId: string,
  actorUid: string,
  input: ClassFormInput
): Promise<void> {
  const path = `${colPath(schoolId)}/${classId}`;
  try {
    await updateDoc(doc(db, colPath(schoolId), classId), {
      grade: input.grade,
      name: input.name.trim(),
      phase: gradeToPhase(input.grade),
      homeroomTeacher: input.homeroomTeacher.trim(),
      capacity: input.capacity,
      isActive: input.isActive,
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
