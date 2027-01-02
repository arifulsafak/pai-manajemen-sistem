import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import { generateClientTxId } from '../utils/syncLogic';
import { normalizeStudentPhotoUrl } from '../utils/studentPhotoUtils';
import type {
  AcademicYear,
  ClassRoom,
  Enrollment,
  EnrollmentStatus,
  ImportPreviewRow,
  Student,
  StudentFormInput,
  StudentStatus,
} from '../types';

function studentsPath(schoolId: string) {
  return `schools/${schoolId}/students`;
}

function enrollmentsPath(schoolId: string) {
  return `schools/${schoolId}/enrollments`;
}

export async function listStudents(schoolId: string): Promise<Student[]> {
  const path = studentsPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      orderBy('currentGrade', 'asc'),
      orderBy('fullName', 'asc'),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Student, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listEnrollmentsForStudent(
  schoolId: string,
  studentId: string
): Promise<Enrollment[]> {
  const path = enrollmentsPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('studentId', '==', studentId),
      orderBy('enrolledAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Enrollment, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listEnrollmentsForYear(
  schoolId: string,
  academicYearId: string
): Promise<Enrollment[]> {
  const path = enrollmentsPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      orderBy('grade', 'asc'),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Enrollment, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createStudentWithEnrollment(params: {
  schoolId: string;
  actorUid: string;
  input: StudentFormInput;
  targetClass: ClassRoom;
  academicYear: AcademicYear | null;
}): Promise<Student> {
  const { schoolId, actorUid, input, targetClass, academicYear } = params;
  const txId = generateClientTxId();
  const studentId = `stu-${txId.slice(0, 12)}`;
  const today = new Date().toISOString().slice(0, 10);

  const studentPayload = {
    schoolId,
    fullName: input.fullName.trim(),
    nis: input.nis.trim(),
    nisn: input.nisn.trim(),
    gender: input.gender,
    birthPlace: input.birthPlace.trim(),
    birthDate: input.birthDate.trim(),
    currentClassId: targetClass.id,
    currentGrade: targetClass.grade,
    isActive: input.status === 'active',
    status: input.status,
    guardianName: input.guardianName.trim(),
    photoURL: normalizeStudentPhotoUrl(input.photoURL),
    notes: input.notes.trim(),
    clientTxId: txId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actorUid,
    updatedBy: actorUid,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, studentsPath(schoolId), studentId), studentPayload);

    if (academicYear) {
      const enrollId = `enr-${studentId}-${academicYear.id}`;
      batch.set(doc(db, enrollmentsPath(schoolId), enrollId), {
        schoolId,
        studentId,
        academicYearId: academicYear.id,
        academicYearName: academicYear.name,
        classId: targetClass.id,
        className: targetClass.name,
        grade: targetClass.grade,
        status: input.status === 'active' ? 'active' : 'inactive',
        enrolledAt: today,
        notes: 'Penempatan awal peserta didik',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actorUid,
        updatedBy: actorUid,
      });
    }

    await batch.commit();
    return {
      id: studentId,
      ...studentPayload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${studentsPath(schoolId)}/${studentId}`);
  }
}

export async function updateStudent(params: {
  schoolId: string;
  actorUid: string;
  studentId: string;
  input: StudentFormInput;
  targetClass: ClassRoom;
}): Promise<void> {
  const { schoolId, actorUid, studentId, input, targetClass } = params;
  const path = `${studentsPath(schoolId)}/${studentId}`;
  try {
    await updateDoc(doc(db, studentsPath(schoolId), studentId), {
      fullName: input.fullName.trim(),
      nis: input.nis.trim(),
      nisn: input.nisn.trim(),
      gender: input.gender,
      birthPlace: input.birthPlace.trim(),
      birthDate: input.birthDate.trim(),
      currentClassId: targetClass.id,
      currentGrade: targetClass.grade,
      isActive: input.status === 'active',
      status: input.status,
      guardianName: input.guardianName.trim(),
      photoURL: normalizeStudentPhotoUrl(input.photoURL),
      notes: input.notes.trim(),
      clientTxId: generateClientTxId(),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setStudentStatus(
  schoolId: string,
  studentId: string,
  actorUid: string,
  status: StudentStatus
): Promise<void> {
  const path = `${studentsPath(schoolId)}/${studentId}`;
  try {
    await updateDoc(doc(db, studentsPath(schoolId), studentId), {
      status,
      isActive: status === 'active',
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Bulk imports validated Excel rows in Firestore batches of <= 200 writes
 * (each student + enrollment = 2 writes, staying comfortably under the 500-op batch limit).
 */
export async function bulkImportStudents(params: {
  schoolId: string;
  actorUid: string;
  rows: ImportPreviewRow[];
  academicYear: AcademicYear | null;
}): Promise<{ imported: number }> {
  const { schoolId, actorUid, rows, academicYear } = params;
  const validRows = rows.filter((r) => r.valid && r.gender);
  if (validRows.length === 0) return { imported: 0 };

  const today = new Date().toISOString().slice(0, 10);
  const CHUNK_SIZE = 150;
  let imported = 0;

  try {
    for (let i = 0; i < validRows.length; i += CHUNK_SIZE) {
      const chunk = validRows.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);

      for (const row of chunk) {
        const txId = generateClientTxId();
        const studentId = `stu-${txId.slice(0, 12)}`;

        batch.set(doc(db, studentsPath(schoolId), studentId), {
          schoolId,
          fullName: row.fullName.trim(),
          nis: row.nis.trim(),
          nisn: row.nisn.trim(),
          gender: row.gender,
          birthPlace: row.birthPlace.trim(),
          birthDate: row.birthDate.trim(),
          currentClassId: row.matchedClassId,
          currentGrade: row.matchedGrade,
          isActive: true,
          status: 'active',
          guardianName: row.guardianName.trim(),
          notes: row.notes.trim(),
          clientTxId: txId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: actorUid,
          updatedBy: actorUid,
        });

        if (academicYear) {
          const enrollId = `enr-${studentId}-${academicYear.id}`;
          batch.set(doc(db, enrollmentsPath(schoolId), enrollId), {
            schoolId,
            studentId,
            academicYearId: academicYear.id,
            academicYearName: academicYear.name,
            classId: row.matchedClassId,
            className: row.className,
            grade: row.matchedGrade,
            status: 'active',
            enrolledAt: today,
            notes: 'Impor Excel',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            createdBy: actorUid,
            updatedBy: actorUid,
          });
        }
      }

      await batch.commit();
      imported += chunk.length;
    }

    return { imported };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, studentsPath(schoolId));
  }
}

/**
 * Promotes, retains, or graduates selected students atomically.
 * Preserves all previous enrollment documents intact so class history is never lost.
 */
export async function promoteStudentsBatch(params: {
  schoolId: string;
  actorUid: string;
  students: Student[];
  targetAcademicYear: AcademicYear;
  targetClass: ClassRoom | null;
  action: 'promote' | 'retain' | 'graduate';
  notes: string;
}): Promise<{ processed: number }> {
  const {
    schoolId,
    actorUid,
    students,
    targetAcademicYear,
    targetClass,
    action,
    notes,
  } = params;

  if (students.length === 0) return { processed: 0 };
  const today = new Date().toISOString().slice(0, 10);

  const oldEnrollStatus: EnrollmentStatus =
    action === 'promote' ? 'promoted' : action === 'retain' ? 'retained' : 'graduated';

  try {
    // Load existing active enrollments so we mark old records cleanly without deleting
    const existingEnrollSnap = await getDocs(
      query(
        collection(db, enrollmentsPath(schoolId)),
        where('schoolId', '==', schoolId),
        where('status', '==', 'active'),
        limit(500)
      )
    );
    const activeByStudent = new Map<string, { id: string; academicYearId: string }[]>();
    for (const d of existingEnrollSnap.docs) {
      const data = d.data() as Enrollment;
      const arr = activeByStudent.get(data.studentId) || [];
      arr.push({ id: d.id, academicYearId: data.academicYearId });
      activeByStudent.set(data.studentId, arr);
    }

    const CHUNK_SIZE = 100;
    let processed = 0;

    for (let i = 0; i < students.length; i += CHUNK_SIZE) {
      const chunk = students.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);

      for (const stu of chunk) {
        // Close previous active enrollments (except if targeting exact same year)
        const prevList = activeByStudent.get(stu.id) || [];
        for (const prev of prevList) {
          if (action === 'graduate' || prev.academicYearId !== targetAcademicYear.id) {
            batch.update(doc(db, enrollmentsPath(schoolId), prev.id), {
              status: oldEnrollStatus,
              notes: notes.trim() || `Status diperbarui: ${oldEnrollStatus}`,
              updatedAt: serverTimestamp(),
              updatedBy: actorUid,
            });
          }
        }

        if (action === 'graduate') {
          batch.update(doc(db, studentsPath(schoolId), stu.id), {
            status: 'graduated',
            isActive: false,
            updatedAt: serverTimestamp(),
            updatedBy: actorUid,
          });
        } else if (targetClass) {
          // Update student's current class pointer
          batch.update(doc(db, studentsPath(schoolId), stu.id), {
            currentClassId: targetClass.id,
            currentGrade: targetClass.grade,
            status: 'active',
            isActive: true,
            updatedAt: serverTimestamp(),
            updatedBy: actorUid,
          });

          // Create or update enrollment document for target academic year
          const enrollId = `enr-${stu.id}-${targetAcademicYear.id}`;
          batch.set(doc(db, enrollmentsPath(schoolId), enrollId), {
            schoolId,
            studentId: stu.id,
            academicYearId: targetAcademicYear.id,
            academicYearName: targetAcademicYear.name,
            classId: targetClass.id,
            className: targetClass.name,
            grade: targetClass.grade,
            status: 'active',
            enrolledAt: today,
            notes:
              notes.trim() ||
              (action === 'promote' ? 'Kenaikan kelas' : 'Tinggal kelas / mengulang'),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            createdBy: actorUid,
            updatedBy: actorUid,
          });
        }
      }

      await batch.commit();
      processed += chunk.length;
    }

    return { processed };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, enrollmentsPath(schoolId));
  }
}
