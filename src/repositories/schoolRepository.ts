import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import {
  DEFAULT_SCHOOL_ID,
  DEFAULT_SCHOOL_NAME,
  DEFAULT_SCHOOL_NPSN,
} from '../utils/constants';
import type { School, SchoolFormInput } from '../types';

export async function getSchool(schoolId: string): Promise<School | null> {
  const path = `schools/${schoolId}`;
  try {
    const snap = await getDoc(doc(db, 'schools', schoolId));
    if (!snap.exists()) return null;
    return snap.data() as School;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function initializeDefaultSchool(uid: string): Promise<School> {
  const path = `schools/${DEFAULT_SCHOOL_ID}`;
  const payload = {
    schoolId: DEFAULT_SCHOOL_ID,
    name: DEFAULT_SCHOOL_NAME,
    npsn: DEFAULT_SCHOOL_NPSN,
    educationLevel: 'Sekolah Dasar (SD)',
    address: 'Genteng Wetan, Kec. Genteng, Kab. Banyuwangi, Jawa Timur',
    headmasterName: '',
    headmasterNip: '',
    paiTeacherName: '',
    paiTeacherNip: '',
    activeAcademicYearId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: uid,
    updatedBy: uid,
  };

  try {
    await setDoc(doc(db, 'schools', DEFAULT_SCHOOL_ID), payload);
    return {
      ...payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSchoolIdentity(
  schoolId: string,
  actorUid: string,
  input: SchoolFormInput
): Promise<void> {
  const path = `schools/${schoolId}`;
  try {
    await updateDoc(doc(db, 'schools', schoolId), {
      name: input.name.trim(),
      npsn: input.npsn.trim(),
      educationLevel: input.educationLevel.trim(),
      address: input.address.trim(),
      headmasterName: input.headmasterName.trim(),
      headmasterNip: input.headmasterNip.trim(),
      paiTeacherName: input.paiTeacherName.trim(),
      paiTeacherNip: input.paiTeacherNip.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setSchoolActiveAcademicYear(
  schoolId: string,
  actorUid: string,
  academicYearId: string
): Promise<void> {
  const path = `schools/${schoolId}`;
  try {
    await updateDoc(doc(db, 'schools', schoolId), {
      activeAcademicYearId: academicYearId,
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
