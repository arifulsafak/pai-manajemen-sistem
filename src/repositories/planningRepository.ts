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
import type {
  AcademicEvent,
  AcademicEventFormInput,
  ClassRoom,
  LearningObjective,
  LessonModule,
  LessonModuleFormInput,
  TeachingSchedule,
  TeachingScheduleFormInput,
} from '../types';

function eventColPath(schoolId: string) {
  return `schools/${schoolId}/academicEvents`;
}
function scheduleColPath(schoolId: string) {
  return `schools/${schoolId}/teachingSchedules`;
}
function moduleColPath(schoolId: string) {
  return `schools/${schoolId}/lessonModules`;
}

function makeDocId(prefix: string): string {
  return `${prefix}-${generateClientTxId().slice(0, 12)}`;
}

// ------------------------------------------------------------------
// Academic Calendar Events
// ------------------------------------------------------------------
export async function listAcademicEvents(
  schoolId: string,
  academicYearId: string
): Promise<AcademicEvent[]> {
  const path = eventColPath(schoolId);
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
        ...(d.data() as Omit<AcademicEvent, 'id'>),
      }))
      .sort((a, b) => {
        if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
        return a.title.localeCompare(b.title);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAcademicEvent(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: AcademicEventFormInput
): Promise<AcademicEvent> {
  const path = eventColPath(schoolId);
  const id = makeDocId('ev');
  const payload = {
    schoolId,
    academicYearId,
    title: input.title.trim(),
    category: input.category,
    semester: input.semester,
    startDate: input.startDate.trim(),
    endDate: input.endDate.trim(),
    affectsTeaching: input.affectsTeaching,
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

export async function updateAcademicEvent(
  schoolId: string,
  eventId: string,
  actorUid: string,
  input: AcademicEventFormInput
): Promise<void> {
  const path = `${eventColPath(schoolId)}/${eventId}`;
  try {
    await updateDoc(doc(db, eventColPath(schoolId), eventId), {
      title: input.title.trim(),
      category: input.category,
      semester: input.semester,
      startDate: input.startDate.trim(),
      endDate: input.endDate.trim(),
      affectsTeaching: input.affectsTeaching,
      notes: input.notes.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAcademicEvent(
  schoolId: string,
  eventId: string
): Promise<void> {
  const path = `${eventColPath(schoolId)}/${eventId}`;
  try {
    await deleteDoc(doc(db, eventColPath(schoolId), eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Teaching Schedules (Kelas I–VI)
// ------------------------------------------------------------------
export async function listTeachingSchedules(
  schoolId: string,
  academicYearId: string
): Promise<TeachingSchedule[]> {
  const path = scheduleColPath(schoolId);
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
        ...(d.data() as Omit<TeachingSchedule, 'id'>),
      }))
      .sort((a, b) => {
        if (a.semester !== b.semester) return a.semester.localeCompare(b.semester);
        if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
        return a.startTime.localeCompare(b.startTime);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTeachingSchedule(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: TeachingScheduleFormInput,
  classRoom: ClassRoom
): Promise<TeachingSchedule> {
  const path = scheduleColPath(schoolId);
  const id = makeDocId('sch');
  const payload = {
    schoolId,
    academicYearId,
    classId: classRoom.id,
    className: classRoom.name,
    grade: classRoom.grade,
    phase: classRoom.phase,
    semester: input.semester,
    dayOfWeek: input.dayOfWeek,
    startTime: input.startTime.trim(),
    endTime: input.endTime.trim(),
    jpCount: input.jpCount,
    room: input.room.trim(),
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

export async function updateTeachingSchedule(
  schoolId: string,
  scheduleId: string,
  actorUid: string,
  input: TeachingScheduleFormInput,
  classRoom: ClassRoom
): Promise<void> {
  const path = `${scheduleColPath(schoolId)}/${scheduleId}`;
  try {
    await updateDoc(doc(db, scheduleColPath(schoolId), scheduleId), {
      classId: classRoom.id,
      className: classRoom.name,
      grade: classRoom.grade,
      phase: classRoom.phase,
      semester: input.semester,
      dayOfWeek: input.dayOfWeek,
      startTime: input.startTime.trim(),
      endTime: input.endTime.trim(),
      jpCount: input.jpCount,
      room: input.room.trim(),
      notes: input.notes.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTeachingSchedule(
  schoolId: string,
  scheduleId: string
): Promise<void> {
  const path = `${scheduleColPath(schoolId)}/${scheduleId}`;
  try {
    await deleteDoc(doc(db, scheduleColPath(schoolId), scheduleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Lesson Modules (Modul Ajar PAI)
// ------------------------------------------------------------------
export async function listLessonModules(
  schoolId: string,
  academicYearId: string
): Promise<LessonModule[]> {
  const path = moduleColPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(250)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LessonModule, 'id'>),
      }))
      .sort((a, b) => {
        if (a.grade !== b.grade) return a.grade - b.grade;
        if (a.semester !== b.semester) return a.semester.localeCompare(b.semester);
        return a.code.localeCompare(b.code);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createLessonModule(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: LessonModuleFormInput,
  linkedTp: LearningObjective
): Promise<LessonModule> {
  const path = moduleColPath(schoolId);
  const id = makeDocId('mod');
  const payload = {
    schoolId,
    academicYearId,
    title: input.title.trim(),
    code: input.code.trim(),
    curriculumItemId: input.curriculumItemId,
    learningObjectiveId: input.learningObjectiveId,
    materialId: input.materialId.trim(),
    classId: input.classId.trim(),
    grade: linkedTp.grade,
    phase: linkedTp.phase,
    semester: linkedTp.semester,
    jpAllocation: input.jpAllocation,
    meetingCount: input.meetingCount,
    status: input.status,
    learningGoal: input.learningGoal.trim(),
    materialSummary: input.materialSummary.trim(),
    prerequisites: input.prerequisites.trim(),
    mediaResources: input.mediaResources.trim(),
    openingActivity: input.openingActivity.trim(),
    coreActivity: input.coreActivity.trim(),
    closingActivity: input.closingActivity.trim(),
    assessmentPlan: input.assessmentPlan.trim(),
    differentiation: input.differentiation.trim(),
    reflection: input.reflection.trim(),
    deepLearning: input.deepLearning.trim(),
    loveCurriculumThemes: input.loveCurriculumThemes.slice(0, 10),
    loveCurriculumNotes: input.loveCurriculumNotes.trim(),
    sourceDocument: input.sourceDocument.trim(),
    sourceUrl: input.sourceUrl.trim(),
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

export async function updateLessonModule(
  schoolId: string,
  moduleId: string,
  actorUid: string,
  input: LessonModuleFormInput,
  linkedTp: LearningObjective
): Promise<void> {
  const path = `${moduleColPath(schoolId)}/${moduleId}`;
  try {
    await updateDoc(doc(db, moduleColPath(schoolId), moduleId), {
      title: input.title.trim(),
      code: input.code.trim(),
      curriculumItemId: input.curriculumItemId,
      learningObjectiveId: input.learningObjectiveId,
      materialId: input.materialId.trim(),
      classId: input.classId.trim(),
      grade: linkedTp.grade,
      phase: linkedTp.phase,
      semester: linkedTp.semester,
      jpAllocation: input.jpAllocation,
      meetingCount: input.meetingCount,
      status: input.status,
      learningGoal: input.learningGoal.trim(),
      materialSummary: input.materialSummary.trim(),
      prerequisites: input.prerequisites.trim(),
      mediaResources: input.mediaResources.trim(),
      openingActivity: input.openingActivity.trim(),
      coreActivity: input.coreActivity.trim(),
      closingActivity: input.closingActivity.trim(),
      assessmentPlan: input.assessmentPlan.trim(),
      differentiation: input.differentiation.trim(),
      reflection: input.reflection.trim(),
      deepLearning: input.deepLearning.trim(),
      loveCurriculumThemes: input.loveCurriculumThemes.slice(0, 10),
      loveCurriculumNotes: input.loveCurriculumNotes.trim(),
      sourceDocument: input.sourceDocument.trim(),
      sourceUrl: input.sourceUrl.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLessonModule(
  schoolId: string,
  moduleId: string
): Promise<void> {
  const path = `${moduleColPath(schoolId)}/${moduleId}`;
  try {
    await deleteDoc(doc(db, moduleColPath(schoolId), moduleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
