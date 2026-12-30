import {
  collection,
  deleteDoc,
  doc,
  getDoc,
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
import { toMillis } from '../utils/syncLogic';
import {
  computeSummaryFromInput,
  makeAttendanceSessionId,
  sanitizeAttendanceRecords,
  sanitizeStudentNotes,
} from '../utils/attendanceUtils';
import type {
  AttendanceSession,
  AttendanceSessionFormInput,
  CurriculumPhase,
} from '../types';

function attendanceColPath(schoolId: string) {
  return `schools/${schoolId}/attendanceSessions`;
}

export async function listAttendanceSessions(
  schoolId: string,
  academicYearId: string
): Promise<AttendanceSession[]> {
  const path = attendanceColPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(400)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AttendanceSession, 'id'>),
      }))
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return a.className.localeCompare(b.className);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SaveAttendanceResult {
  session: AttendanceSession;
  mode: 'created' | 'updated';
}

export async function saveAttendanceSession(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  recordedByName: string,
  input: AttendanceSessionFormInput,
  classRoom: { id: string; name: string; grade: number; phase: CurriculumPhase },
  options?: { baseUpdatedAtMs?: number; customId?: string }
): Promise<SaveAttendanceResult> {
  const colPath = attendanceColPath(schoolId);
  const id =
    options?.customId || makeAttendanceSessionId(academicYearId, classRoom.id, input.date);
  const docPath = `${colPath}/${id}`;
  const docRef = doc(db, colPath, id);

  const records = sanitizeAttendanceRecords(input.records);
  const studentNotes = sanitizeStudentNotes(input.studentNotes, records);
  const summary = computeSummaryFromInput(records);

  try {
    const existingSnap = await getDoc(docRef);
    const cleanLabel = input.sessionLabel.trim().slice(0, 80);
    const cleanNotes = input.notes.trim().slice(0, 400);
    const cleanRecorder = recordedByName.trim().slice(0, 120) || 'Guru PAI';

    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as AttendanceSession;
      if (options?.baseUpdatedAtMs) {
        const remoteMs = toMillis(existingData.updatedAt);
        if (remoteMs && remoteMs > options.baseUpdatedAtMs) {
          throw new Error(
            'Terdeteksi konflik versi: absensi kelas & tanggal ini sudah diperbarui lebih baru di server.'
          );
        }
      }
      const updatePayload = {
        className: classRoom.name,
        grade: classRoom.grade,
        phase: classRoom.phase,
        semester: input.semester,
        sessionLabel: cleanLabel,
        records,
        studentNotes,
        summary,
        notes: cleanNotes,
        recordedByName: cleanRecorder,
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      };
      await updateDoc(docRef, updatePayload);
      return {
        mode: 'updated',
        session: {
          ...existingData,
          id,
          ...updatePayload,
          updatedAt: new Date(),
        },
      };
    }

    const createPayload = {
      schoolId,
      academicYearId,
      date: input.date.trim(),
      classId: classRoom.id,
      className: classRoom.name,
      grade: classRoom.grade,
      phase: classRoom.phase,
      semester: input.semester,
      sessionLabel: cleanLabel,
      records,
      studentNotes,
      summary,
      notes: cleanNotes,
      recordedByName: cleanRecorder,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actorUid,
      updatedBy: actorUid,
    };
    await setDoc(docRef, createPayload);
    return {
      mode: 'created',
      session: {
        id,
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

export async function deleteAttendanceSession(
  schoolId: string,
  sessionId: string
): Promise<void> {
  const path = `${attendanceColPath(schoolId)}/${sessionId}`;
  try {
    await deleteDoc(doc(db, attendanceColPath(schoolId), sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
