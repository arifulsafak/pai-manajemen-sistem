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
  makeAttitudeDescriptionId,
  makeAttitudeLockId,
} from '../utils/attitudeUtils';
import type {
  AttitudeAssessmentLock,
  AttitudeDescription,
  AttitudeDescriptionFormInput,
  AttitudeIndicator,
  AttitudeObservation,
  AttitudeObservationFormInput,
  SemesterType,
} from '../types';

function indicatorsCol(schoolId: string) {
  return `schools/${schoolId}/attitudeIndicators`;
}

function observationsCol(schoolId: string) {
  return `schools/${schoolId}/attitudeObservations`;
}

function assessmentsCol(schoolId: string) {
  return `schools/${schoolId}/attitudeAssessments`;
}

function descriptionsCol(schoolId: string) {
  return `schools/${schoolId}/attitudeDescriptions`;
}

// ------------------------------------------------------------------
// 1. Indicators (customizable overrides & teacher-added indicators)
// ------------------------------------------------------------------
export async function listAttitudeIndicators(
  schoolId: string,
  academicYearId: string
): Promise<AttitudeIndicator[]> {
  const path = indicatorsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AttitudeIndicator, 'id'>),
      }))
      .sort((a, b) => a.orderIndex - b.orderIndex || a.text.localeCompare(b.text));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertAttitudeIndicator(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  payload: {
    id: string;
    aspectType: AttitudeIndicator['aspectType'];
    aspectCode: AttitudeIndicator['aspectCode'];
    text: string;
    isDefault: boolean;
    isActive: boolean;
    orderIndex: number;
  }
): Promise<AttitudeIndicator> {
  const colPath = indicatorsCol(schoolId);
  const docPath = `${colPath}/${payload.id}`;
  const docRef = doc(db, colPath, payload.id);
  const cleanText = payload.text.trim().slice(0, 300);
  const safeOrder = Math.max(0, Math.min(500, Math.round(payload.orderIndex)));

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as AttitudeIndicator;
      const updatePayload = {
        aspectType: payload.aspectType,
        aspectCode: payload.aspectCode,
        text: cleanText,
        isActive: payload.isActive,
        orderIndex: safeOrder,
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      };
      await updateDoc(docRef, updatePayload);
      return {
        ...existingData,
        id: payload.id,
        ...updatePayload,
        updatedAt: new Date(),
      };
    }

    const createPayload = {
      schoolId,
      academicYearId,
      aspectType: payload.aspectType,
      aspectCode: payload.aspectCode,
      text: cleanText,
      isDefault: payload.isDefault,
      isActive: payload.isActive,
      orderIndex: safeOrder,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actorUid,
      updatedBy: actorUid,
    };
    await setDoc(docRef, createPayload);
    return {
      id: payload.id,
      ...createPayload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

// ------------------------------------------------------------------
// 2. Observations (scored or BTD, factual evidence, revision audit)
// ------------------------------------------------------------------
export async function listAttitudeObservations(
  schoolId: string,
  academicYearId: string
): Promise<AttitudeObservation[]> {
  const path = observationsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(1000)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AttitudeObservation, 'id'>),
      }))
      .sort((a, b) => {
        if (a.observationDate !== b.observationDate) {
          return b.observationDate.localeCompare(a.observationDate);
        }
        return (toMillis(b.updatedAt) || 0) - (toMillis(a.updatedAt) || 0);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface AttitudeObsContextMeta {
  studentName: string;
  className: string;
  grade: number;
  indicatorText: string;
  observerName: string;
}

export async function createAttitudeObservation(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: AttitudeObservationFormInput,
  meta: AttitudeObsContextMeta,
  options?: { customId?: string; skipIfExists?: boolean }
): Promise<AttitudeObservation> {
  const colPath = observationsCol(schoolId);
  const docRef = options?.customId
    ? doc(db, colPath, options.customId)
    : doc(collection(db, colPath));
  const docPath = `${colPath}/${docRef.id}`;

  const cleanObserver = meta.observerName.trim().slice(0, 120) || 'Guru PAI';
  const cleanIndicatorText = meta.indicatorText.trim().slice(0, 300);
  const cleanContext = input.context.trim().slice(0, 250);
  const cleanEvidence = input.factualEvidence.trim().slice(0, 1000);
  const cleanReason = (input.changeReason || '').trim().slice(0, 250);
  const safeScore = input.status === 'btd' ? null : input.score;

  try {
    if (options?.customId && options?.skipIfExists) {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        return {
          id: existingSnap.id,
          ...(existingSnap.data() as Omit<AttitudeObservation, 'id'>),
        };
      }
    }

    const createPayload = {
      schoolId,
      academicYearId,
      semester: input.semester,
      classId: input.classId,
      className: meta.className.trim().slice(0, 40),
      grade: meta.grade,
      studentId: input.studentId,
      studentName: meta.studentName.trim().slice(0, 150),
      teacherId: actorUid,
      aspectType: input.aspectType,
      aspectCode: input.aspectCode,
      indicatorId: input.indicatorId,
      indicatorText: cleanIndicatorText,
      observationDate: input.observationDate.trim(),
      observationType: input.observationType,
      context: cleanContext,
      factualEvidence: cleanEvidence,
      score: safeScore,
      status: input.status,
      observerId: actorUid,
      observerName: cleanObserver,
      revisionCount: 1,
      lastChangeReason: cleanReason,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actorUid,
      updatedBy: actorUid,
    };

    await setDoc(docRef, createPayload);
    return {
      id: docRef.id,
      ...createPayload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateAttitudeObservation(
  schoolId: string,
  observationId: string,
  actorUid: string,
  input: AttitudeObservationFormInput,
  meta: AttitudeObsContextMeta,
  baseUpdatedAtMs?: number
): Promise<AttitudeObservation> {
  const colPath = observationsCol(schoolId);
  const docPath = `${colPath}/${observationId}`;
  const docRef = doc(db, colPath, observationId);

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      throw new Error('Catatan observasi sikap tidak ditemukan di server.');
    }
    const existingData = existingSnap.data() as AttitudeObservation;

    if (baseUpdatedAtMs) {
      const remoteMs = toMillis(existingData.updatedAt);
      if (remoteMs && remoteMs > baseUpdatedAtMs) {
        throw new Error(
          'Terdeteksi konflik versi: catatan observasi ini sudah diubah lebih baru di server.'
        );
      }
    }

    const updatePayload = {
      semester: input.semester,
      classId: input.classId,
      className: meta.className.trim().slice(0, 40),
      grade: meta.grade,
      studentName: meta.studentName.trim().slice(0, 150),
      teacherId: actorUid,
      aspectType: input.aspectType,
      aspectCode: input.aspectCode,
      indicatorId: input.indicatorId,
      indicatorText: meta.indicatorText.trim().slice(0, 300),
      observationDate: input.observationDate.trim(),
      observationType: input.observationType,
      context: input.context.trim().slice(0, 250),
      factualEvidence: input.factualEvidence.trim().slice(0, 1000),
      score: input.status === 'btd' ? null : input.score,
      status: input.status,
      observerId: actorUid,
      observerName: meta.observerName.trim().slice(0, 120) || 'Guru PAI',
      revisionCount: (existingData.revisionCount || 1) + 1,
      lastChangeReason: (input.changeReason || 'Perbaikan catatan observasi').trim().slice(0, 250),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    };

    await updateDoc(docRef, updatePayload);
    return {
      ...existingData,
      id: observationId,
      ...updatePayload,
      updatedAt: new Date(),
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.toLowerCase().includes('konflik') ||
        error.message.toLowerCase().includes('tidak ditemukan'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteAttitudeObservation(
  schoolId: string,
  observationId: string
): Promise<void> {
  const path = `${observationsCol(schoolId)}/${observationId}`;
  try {
    await deleteDoc(doc(db, observationsCol(schoolId), observationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// 3. Assessment Recap Lock / Unlock per Class & Semester
// ------------------------------------------------------------------
export async function listAttitudeAssessmentLocks(
  schoolId: string,
  academicYearId: string
): Promise<AttitudeAssessmentLock[]> {
  const path = assessmentsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AttitudeAssessmentLock, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setAttitudeAssessmentLock(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  actorName: string,
  params: {
    semester: SemesterType;
    classId: string;
    className: string;
    isLocked: boolean;
    periodLabel?: string;
    unlockReason?: string;
  }
): Promise<AttitudeAssessmentLock> {
  const colPath = assessmentsCol(schoolId);
  const id = makeAttitudeLockId(academicYearId, params.semester, params.classId);
  const docPath = `${colPath}/${id}`;
  const docRef = doc(db, colPath, id);

  const lockedAtIso = params.isLocked ? new Date().toISOString().slice(0, 40) : '';
  const lockedByName = actorName.trim().slice(0, 120) || 'Guru PAI';
  const periodLabel = (params.periodLabel || '').trim().slice(0, 100);
  const unlockReason = params.isLocked ? '' : (params.unlockReason || '').trim().slice(0, 300);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as AttitudeAssessmentLock;
      const updatePayload = {
        className: params.className.trim().slice(0, 40),
        teacherId: actorUid,
        isLocked: params.isLocked,
        lockedAtIso,
        lockedByName,
        periodLabel,
        unlockReason,
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      };
      await updateDoc(docRef, updatePayload);
      return {
        ...existingData,
        id,
        ...updatePayload,
        updatedAt: new Date(),
      };
    }

    const createPayload = {
      schoolId,
      academicYearId,
      semester: params.semester,
      classId: params.classId,
      className: params.className.trim().slice(0, 40),
      teacherId: actorUid,
      isLocked: params.isLocked,
      lockedAtIso,
      lockedByName,
      periodLabel,
      unlockReason,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actorUid,
      updatedBy: actorUid,
    };
    await setDoc(docRef, createPayload);
    return {
      id,
      ...createPayload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

// ------------------------------------------------------------------
// 4. Narrative Descriptions (teacher-reviewed & approved)
// ------------------------------------------------------------------
export async function listAttitudeDescriptions(
  schoolId: string,
  academicYearId: string
): Promise<AttitudeDescription[]> {
  const path = descriptionsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(600)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AttitudeDescription, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAttitudeDescription(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  actorName: string,
  studentName: string,
  input: AttitudeDescriptionFormInput
): Promise<AttitudeDescription> {
  const colPath = descriptionsCol(schoolId);
  const id = makeAttitudeDescriptionId(academicYearId, input.semester, input.studentId);
  const docPath = `${colPath}/${id}`;
  const docRef = doc(db, colPath, id);

  const spiritualText = input.spiritualText.trim().slice(0, 1500);
  const socialText = input.socialText.trim().slice(0, 1500);
  const combinedText = (
    input.combinedText.trim() || `${spiritualText} ${socialText}`.trim()
  ).slice(0, 2500);
  const approvedByName = input.isApproved
    ? actorName.trim().slice(0, 120) || 'Guru PAI'
    : '';

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as AttitudeDescription;
      const updatePayload = {
        classId: input.classId,
        studentName: studentName.trim().slice(0, 150),
        teacherId: actorUid,
        spiritualText,
        socialText,
        combinedText,
        isApproved: input.isApproved,
        approvedByName,
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      };
      await updateDoc(docRef, updatePayload);
      return {
        ...existingData,
        id,
        ...updatePayload,
        updatedAt: new Date(),
      };
    }

    const createPayload = {
      schoolId,
      academicYearId,
      semester: input.semester,
      classId: input.classId,
      studentId: input.studentId,
      studentName: studentName.trim().slice(0, 150),
      teacherId: actorUid,
      spiritualText,
      socialText,
      combinedText,
      isApproved: input.isApproved,
      approvedByName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actorUid,
      updatedBy: actorUid,
    };
    await setDoc(docRef, createPayload);
    return {
      id,
      ...createPayload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}
