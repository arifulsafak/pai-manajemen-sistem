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
  writeBatch,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import { gradeToPhase } from '../utils/studentUtils';
import { generateClientTxId } from '../utils/syncLogic';
import type {
  CurriculumItem,
  CurriculumItemFormInput,
  CurriculumPhase,
  LearningObjective,
  LearningObjectiveFormInput,
  LearningPlan,
  LearningPlanFormInput,
  MaterialFormInput,
  MaterialItem,
  SemesterType,
} from '../types';
import type {
  CurriculumImportPreviewRow,
  LearningPlanImportPreviewRow,
  MaterialImportPreviewRow,
  TpImportPreviewRow,
} from '../utils/curriculumUtils';

function cpColPath(schoolId: string) {
  return `schools/${schoolId}/curriculumItems`;
}
function tpColPath(schoolId: string) {
  return `schools/${schoolId}/learningObjectives`;
}
function matColPath(schoolId: string) {
  return `schools/${schoolId}/materials`;
}
function planColPath(schoolId: string) {
  return `schools/${schoolId}/learningPlans`;
}

function makeDocId(prefix: string): string {
  return `${prefix}-${generateClientTxId().slice(0, 12)}`;
}

// ------------------------------------------------------------------
// CP & Elemen PAI (curriculumItems)
// ------------------------------------------------------------------
export async function listCurriculumItems(
  schoolId: string,
  academicYearId: string
): Promise<CurriculumItem[]> {
  const path = cpColPath(schoolId);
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
        ...(d.data() as Omit<CurriculumItem, 'id'>),
      }))
      .sort((a, b) => {
        if (a.phase !== b.phase) return a.phase.localeCompare(b.phase);
        if (a.element !== b.element) return a.element.localeCompare(b.element);
        return a.code.localeCompare(b.code);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCurriculumItem(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: CurriculumItemFormInput
): Promise<CurriculumItem> {
  const path = cpColPath(schoolId);
  const id = makeDocId('cp');
  const payload = {
    schoolId,
    academicYearId,
    phase: input.phase,
    element: input.element.trim(),
    code: input.code.trim(),
    cpText: input.cpText.trim(),
    sourceDocument: input.sourceDocument.trim(),
    sourceUrl: input.sourceUrl.trim(),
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

export async function updateCurriculumItem(
  schoolId: string,
  itemId: string,
  actorUid: string,
  input: CurriculumItemFormInput
): Promise<void> {
  const path = `${cpColPath(schoolId)}/${itemId}`;
  try {
    await updateDoc(doc(db, cpColPath(schoolId), itemId), {
      phase: input.phase,
      element: input.element.trim(),
      code: input.code.trim(),
      cpText: input.cpText.trim(),
      sourceDocument: input.sourceDocument.trim(),
      sourceUrl: input.sourceUrl.trim(),
      notes: input.notes.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCurriculumItem(
  schoolId: string,
  itemId: string
): Promise<void> {
  const path = `${cpColPath(schoolId)}/${itemId}`;
  try {
    await deleteDoc(doc(db, cpColPath(schoolId), itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function batchImportCurriculumItems(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  rows: CurriculumImportPreviewRow[]
): Promise<number> {
  const path = cpColPath(schoolId);
  const validRows = rows.filter((r) => r.valid && r.phase);
  if (validRows.length === 0) return 0;

  try {
    const chunkSize = 200;
    for (let i = 0; i < validRows.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = validRows.slice(i, i + chunkSize);
      for (const row of chunk) {
        const id = makeDocId('cp');
        batch.set(doc(db, path, id), {
          schoolId,
          academicYearId,
          phase: row.phase as CurriculumPhase,
          element: row.element.trim(),
          code: row.code.trim(),
          cpText: row.cpText.trim(),
          sourceDocument: row.sourceDocument.trim(),
          sourceUrl: row.sourceUrl.trim(),
          notes: row.notes.trim(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: actorUid,
          updatedBy: actorUid,
        });
      }
      await batch.commit();
    }
    return validRows.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// TP & ATP (learningObjectives)
// ------------------------------------------------------------------
export async function listLearningObjectives(
  schoolId: string,
  academicYearId: string
): Promise<LearningObjective[]> {
  const path = tpColPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LearningObjective, 'id'>),
      }))
      .sort((a, b) => {
        if (a.grade !== b.grade) return a.grade - b.grade;
        if (a.semester !== b.semester) return a.semester.localeCompare(b.semester);
        if (a.atpOrder !== b.atpOrder) return a.atpOrder - b.atpOrder;
        return a.code.localeCompare(b.code);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createLearningObjective(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: LearningObjectiveFormInput,
  element: string
): Promise<LearningObjective> {
  const path = tpColPath(schoolId);
  const id = makeDocId('tp');
  const payload = {
    schoolId,
    academicYearId,
    curriculumItemId: input.curriculumItemId,
    phase: gradeToPhase(input.grade),
    grade: input.grade,
    element: element.trim(),
    code: input.code.trim(),
    description: input.description.trim(),
    atpOrder: input.atpOrder,
    semester: input.semester,
    jpAllocation: input.jpAllocation,
    sourceReference: input.sourceReference.trim(),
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

export async function updateLearningObjective(
  schoolId: string,
  tpId: string,
  actorUid: string,
  input: LearningObjectiveFormInput,
  element: string
): Promise<void> {
  const path = `${tpColPath(schoolId)}/${tpId}`;
  try {
    await updateDoc(doc(db, tpColPath(schoolId), tpId), {
      curriculumItemId: input.curriculumItemId,
      phase: gradeToPhase(input.grade),
      grade: input.grade,
      element: element.trim(),
      code: input.code.trim(),
      description: input.description.trim(),
      atpOrder: input.atpOrder,
      semester: input.semester,
      jpAllocation: input.jpAllocation,
      sourceReference: input.sourceReference.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLearningObjective(
  schoolId: string,
  tpId: string
): Promise<void> {
  const path = `${tpColPath(schoolId)}/${tpId}`;
  try {
    await deleteDoc(doc(db, tpColPath(schoolId), tpId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function batchImportLearningObjectives(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  rows: TpImportPreviewRow[]
): Promise<number> {
  const path = tpColPath(schoolId);
  const validRows = rows.filter(
    (r) => r.valid && r.grade != null && r.phase && r.semester && r.matchedCurriculumItemId
  );
  if (validRows.length === 0) return 0;

  try {
    const chunkSize = 200;
    for (let i = 0; i < validRows.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = validRows.slice(i, i + chunkSize);
      for (const row of chunk) {
        const id = makeDocId('tp');
        batch.set(doc(db, path, id), {
          schoolId,
          academicYearId,
          curriculumItemId: row.matchedCurriculumItemId,
          phase: row.phase as CurriculumPhase,
          grade: row.grade as number,
          element: row.element.trim(),
          code: row.code.trim(),
          description: row.description.trim(),
          atpOrder: row.atpOrder,
          semester: row.semester as SemesterType,
          jpAllocation: row.jpAllocation,
          sourceReference: row.sourceReference.trim(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: actorUid,
          updatedBy: actorUid,
        });
      }
      await batch.commit();
    }
    return validRows.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// Materi Pembelajaran (materials)
// ------------------------------------------------------------------
export async function listMaterials(
  schoolId: string,
  academicYearId: string
): Promise<MaterialItem[]> {
  const path = matColPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MaterialItem, 'id'>),
      }))
      .sort((a, b) => {
        if (a.grade !== b.grade) return a.grade - b.grade;
        if (a.semester !== b.semester) return a.semester.localeCompare(b.semester);
        return a.title.localeCompare(b.title);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createMaterial(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: MaterialFormInput,
  linkedTp: LearningObjective
): Promise<MaterialItem> {
  const path = matColPath(schoolId);
  const id = makeDocId('mat');
  const payload = {
    schoolId,
    academicYearId,
    learningObjectiveId: input.learningObjectiveId,
    phase: linkedTp.phase,
    grade: linkedTp.grade,
    semester: linkedTp.semester,
    title: input.title.trim(),
    summary: input.summary.trim(),
    jpAllocation: input.jpAllocation,
    resourceRef: input.resourceRef.trim(),
    resourceUrl: input.resourceUrl.trim(),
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

export async function updateMaterial(
  schoolId: string,
  materialId: string,
  actorUid: string,
  input: MaterialFormInput,
  linkedTp: LearningObjective
): Promise<void> {
  const path = `${matColPath(schoolId)}/${materialId}`;
  try {
    await updateDoc(doc(db, matColPath(schoolId), materialId), {
      learningObjectiveId: input.learningObjectiveId,
      phase: linkedTp.phase,
      grade: linkedTp.grade,
      semester: linkedTp.semester,
      title: input.title.trim(),
      summary: input.summary.trim(),
      jpAllocation: input.jpAllocation,
      resourceRef: input.resourceRef.trim(),
      resourceUrl: input.resourceUrl.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMaterial(
  schoolId: string,
  materialId: string
): Promise<void> {
  const path = `${matColPath(schoolId)}/${materialId}`;
  try {
    await deleteDoc(doc(db, matColPath(schoolId), materialId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function batchImportMaterials(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  rows: MaterialImportPreviewRow[]
): Promise<number> {
  const path = matColPath(schoolId);
  const validRows = rows.filter(
    (r) =>
      r.valid &&
      r.matchedLearningObjectiveId &&
      r.grade != null &&
      r.phase &&
      r.semester
  );
  if (validRows.length === 0) return 0;

  try {
    const chunkSize = 200;
    for (let i = 0; i < validRows.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = validRows.slice(i, i + chunkSize);
      for (const row of chunk) {
        const id = makeDocId('mat');
        batch.set(doc(db, path, id), {
          schoolId,
          academicYearId,
          learningObjectiveId: row.matchedLearningObjectiveId,
          phase: row.phase as CurriculumPhase,
          grade: row.grade as number,
          semester: row.semester as SemesterType,
          title: row.title.trim(),
          summary: row.summary.trim(),
          jpAllocation: row.jpAllocation,
          resourceRef: row.resourceRef.trim(),
          resourceUrl: row.resourceUrl.trim(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: actorUid,
          updatedBy: actorUid,
        });
      }
      await batch.commit();
    }
    return validRows.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// Prota & Prosem (learningPlans)
// ------------------------------------------------------------------
export async function listLearningPlans(
  schoolId: string,
  academicYearId: string
): Promise<LearningPlan[]> {
  const path = planColPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LearningPlan, 'id'>),
      }))
      .sort((a, b) => {
        if (a.planType !== b.planType) return a.planType.localeCompare(b.planType);
        if (a.grade !== b.grade) return a.grade - b.grade;
        if (a.semester !== b.semester) return a.semester.localeCompare(b.semester);
        return a.materialTitle.localeCompare(b.materialTitle);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createLearningPlan(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: LearningPlanFormInput,
  linkedTp: LearningObjective
): Promise<LearningPlan> {
  const path = planColPath(schoolId);
  const id = makeDocId(input.planType === 'prota' ? 'prota' : 'prosem');
  const payload = {
    schoolId,
    academicYearId,
    planType: input.planType,
    grade: linkedTp.grade,
    phase: linkedTp.phase,
    semester: linkedTp.semester,
    learningObjectiveId: input.learningObjectiveId,
    materialTitle: input.materialTitle.trim(),
    jpAllocation: input.jpAllocation,
    month: input.month.trim(),
    weekRange: input.weekRange.trim(),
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

export async function updateLearningPlan(
  schoolId: string,
  planId: string,
  actorUid: string,
  input: LearningPlanFormInput,
  linkedTp: LearningObjective
): Promise<void> {
  const path = `${planColPath(schoolId)}/${planId}`;
  try {
    await updateDoc(doc(db, planColPath(schoolId), planId), {
      planType: input.planType,
      grade: linkedTp.grade,
      phase: linkedTp.phase,
      semester: linkedTp.semester,
      learningObjectiveId: input.learningObjectiveId,
      materialTitle: input.materialTitle.trim(),
      jpAllocation: input.jpAllocation,
      month: input.month.trim(),
      weekRange: input.weekRange.trim(),
      notes: input.notes.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLearningPlan(
  schoolId: string,
  planId: string
): Promise<void> {
  const path = `${planColPath(schoolId)}/${planId}`;
  try {
    await deleteDoc(doc(db, planColPath(schoolId), planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function batchImportLearningPlans(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  rows: LearningPlanImportPreviewRow[]
): Promise<number> {
  const path = planColPath(schoolId);
  const validRows = rows.filter(
    (r) =>
      r.valid &&
      r.matchedLearningObjectiveId &&
      r.grade != null &&
      r.phase &&
      r.semester
  );
  if (validRows.length === 0) return 0;

  try {
    const chunkSize = 200;
    for (let i = 0; i < validRows.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = validRows.slice(i, i + chunkSize);
      for (const row of chunk) {
        const id = makeDocId(row.planType === 'prota' ? 'prota' : 'prosem');
        batch.set(doc(db, path, id), {
          schoolId,
          academicYearId,
          planType: row.planType,
          grade: row.grade as number,
          phase: row.phase as CurriculumPhase,
          semester: row.semester as SemesterType,
          learningObjectiveId: row.matchedLearningObjectiveId,
          materialTitle: row.materialTitle.trim(),
          jpAllocation: row.jpAllocation,
          month: row.month.trim(),
          weekRange: row.weekRange.trim(),
          notes: row.notes.trim(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: actorUid,
          updatedBy: actorUid,
        });
      }
      await batch.commit();
    }
    return validRows.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
