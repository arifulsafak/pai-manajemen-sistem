import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import { generateClientTxId } from '../utils/syncLogic';
import { computeAttendanceSummary } from '../utils/assessmentUtils';
import type {
  ClassRoom,
  TeachingJournal,
  TeachingJournalFormInput,
} from '../types';

function journalColPath(schoolId: string) {
  return `schools/${schoolId}/teachingJournals`;
}

function makeDocId(prefix: string): string {
  return `${prefix}-${generateClientTxId().slice(0, 12)}`;
}

export async function listTeachingJournals(
  schoolId: string,
  academicYearId: string
): Promise<TeachingJournal[]> {
  const path = journalColPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<TeachingJournal, 'id'>),
      }))
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return a.className.localeCompare(b.className);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTeachingJournal(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: TeachingJournalFormInput,
  classRoom: ClassRoom
): Promise<TeachingJournal> {
  const path = journalColPath(schoolId);
  const id = makeDocId('jrn');
  const attendanceSummary = computeAttendanceSummary(input.attendanceRecords);
  const payload = {
    schoolId,
    academicYearId,
    date: input.date.trim(),
    classId: classRoom.id,
    className: classRoom.name,
    grade: classRoom.grade,
    phase: classRoom.phase,
    semester: input.semester,
    jpCount: Math.round(input.jpCount),
    learningObjectiveId: input.learningObjectiveId,
    lessonModuleId: input.lessonModuleId.trim(),
    materialTitle: input.materialTitle.trim(),
    method: input.method.trim(),
    activities: input.activities.trim(),
    reflection: input.reflection.trim(),
    followUp: input.followUp.trim(),
    attendanceSummary,
    attendanceRecords: input.attendanceRecords,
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

export async function updateTeachingJournal(
  schoolId: string,
  journalId: string,
  actorUid: string,
  input: TeachingJournalFormInput,
  classRoom: ClassRoom
): Promise<void> {
  const path = `${journalColPath(schoolId)}/${journalId}`;
  const attendanceSummary = computeAttendanceSummary(input.attendanceRecords);
  try {
    await updateDoc(doc(db, journalColPath(schoolId), journalId), {
      date: input.date.trim(),
      classId: classRoom.id,
      className: classRoom.name,
      grade: classRoom.grade,
      phase: classRoom.phase,
      semester: input.semester,
      jpCount: Math.round(input.jpCount),
      learningObjectiveId: input.learningObjectiveId,
      lessonModuleId: input.lessonModuleId.trim(),
      materialTitle: input.materialTitle.trim(),
      method: input.method.trim(),
      activities: input.activities.trim(),
      reflection: input.reflection.trim(),
      followUp: input.followUp.trim(),
      attendanceSummary,
      attendanceRecords: input.attendanceRecords,
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTeachingJournal(
  schoolId: string,
  journalId: string
): Promise<void> {
  const path = `${journalColPath(schoolId)}/${journalId}`;
  try {
    await deleteDoc(doc(db, journalColPath(schoolId), journalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
